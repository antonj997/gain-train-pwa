import { transact, readAccount } from "./database";
import {
  type RemoteDoc,
  type Operation,
  type LocalState,
  type RecordDoc,
  validate,
} from "./model";
import { t } from "../i18n";

/** Rows per download page; `syncAccount` stops paging on a shorter page. */
export const PULL_PAGE_SIZE = 200;

export interface Transport {
  push: (op: Operation) => Promise<{ record: RemoteDoc; conflict?: boolean }>;
  pull: (cursor: number) => Promise<RemoteDoc[]>;
}
type ServerError = { code?: unknown; message?: unknown };

// The server raises this when a phone sends an edit for a record it no longer has,
// for example after the database was replaced. Sending it as new re-creates it.
const isMissingOnServer = (error: ServerError) =>
  String(error?.message ?? "").includes("Record missing");

/**
 * Errors the server will repeat for the same operation: validation exceptions
 * (P0001), bad data (class 22) and constraint violations (class 23). Anything
 * else (network, timeouts, auth, rate limits) is retried on the next sync.
 */
function isRejectedByServer(error: unknown) {
  const code = String((error as ServerError)?.code ?? "");
  return code === "P0001" || code.startsWith("22") || code.startsWith("23");
}

/**
 * True when a payload uses something a server without the latest migration
 * (20261112090000) refuses: a set with no load. Such a refusal is not the
 * record's fault, so it is sent again on every sync until the server takes it.
 */
export function needsNewerServer(payload: unknown) {
  const exercises = (payload as { exercises?: unknown } | null)?.exercises;
  return (
    Array.isArray(exercises) &&
    exercises.some(
      (exercise) =>
        Array.isArray((exercise as { sets?: unknown })?.sets) &&
        (exercise as { sets: unknown[] }).sets.some(
          (set) => (set as { load?: unknown } | null)?.load === "none",
        ),
    )
  );
}

/** The server's reason, in words that say what to do about it. */
function rejectionMessage(error: ServerError, payload?: unknown) {
  if (needsNewerServer(payload)) return t("err.serverBehind");
  const message = String(error?.message ?? "");
  if (message === "Invalid record name or size") return t("err.invalidName");
  return message || t("err.serverRejected");
}

const readable = (row: RemoteDoc) => {
  try {
    validate(row.kind, row.payload);
    return true;
  } catch {
    return false;
  }
};

/** JSON with sorted keys: the server's jsonb does not keep key order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
        .map(
          (key) =>
            JSON.stringify(key) +
            ":" +
            canonical((value as Record<string, unknown>)[key]),
        )
        .join(",") +
      "}"
    );
  return JSON.stringify(value) ?? "null";
}

/**
 * True when the server's row holds exactly this content. A "conflict" with an
 * identical row, such as a restored backup the server already has, is no
 * conflict: the local record takes the server's revision instead.
 */
export function sameContent(
  remote: Pick<RemoteDoc, "payload" | "deleted">,
  local: Pick<RemoteDoc, "payload" | "deleted">,
) {
  return (
    remote.deleted === local.deleted &&
    canonical(remote.payload) === canonical(local.payload)
  );
}

function applyRemote(s: LocalState, row: RemoteDoc) {
  const current = s.records[row.id];
  if (
    current?.dirty &&
    row.revision > current.revision &&
    !current.conflict &&
    !s.outbox.some((o) => o.id === row.id) &&
    sameContent(row, current)
  ) {
    current.revision = row.revision;
    current.dirty = false;
    delete current.syncError;
    return;
  }
  if (!current || (!current.dirty && row.revision > current.revision)) {
    s.records[row.id] = {
      ...row,
      localVersion: current?.localVersion ?? 0,
      dirty: false,
    } as RecordDoc;
  } else if (
    current.dirty &&
    row.revision > current.revision &&
    !s.outbox.some((o) => o.id === row.id)
  ) {
    current.conflict = row;
  }
}

/**
 * Sends this account's queued changes, then downloads newer rows. `changed`
 * runs once at the end when anything was stored (also after a failure part
 * way), not once per operation: each call reloads the whole log.
 */
export async function syncAccount(
  account: string,
  transport: Transport,
  changed: () => void,
  active: () => boolean = () => true,
) {
  let touched = false;
  try {
    await run(account, transport, () => (touched = true), active);
  } finally {
    if (touched && active()) changed();
  }
}

/** The next changed record the server has not refused, or undefined. */
const nextToSend = (s: LocalState) =>
  Object.values(s.records).find((r) => r.dirty && !r.conflict && !r.syncError);

async function run(
  account: string,
  transport: Transport,
  changed: () => void,
  active: () => boolean,
) {
  // Every transaction reads and writes the whole log, and most syncs (every 30
  // seconds) have nothing to send: one read tells, and the rest is skipped.
  let known: LocalState | undefined = await readAccount(account);
  // Records the server refused only for being newer than it are tried again
  // once per sync, so they go through as soon as the server is updated.
  if (Object.values(known.records).some((record) => record.retryOnSync))
    known = await transact(account, (s) => {
      for (const record of Object.values(s.records))
        if (record.retryOnSync) {
          delete record.syncError;
          delete record.retryOnSync;
        }
    });
  const waiting = known.outbox.length > 0 || !!nextToSend(known);
  if (waiting) known = undefined;
  for (let i = 0; waiting && i < 100 && active(); i++) {
    let op: Operation | undefined;
    await transact(account, (s) => {
      op = s.outbox[0];
      if (!op) {
        const r = nextToSend(s);
        if (r) {
          op = {
            opId: crypto.randomUUID(),
            id: r.id,
            kind: r.kind,
            payload: structuredClone(r.payload),
            deleted: r.deleted,
            baseRevision: r.revision,
            localVersion: r.localVersion,
          };
          s.outbox.push(op);
        }
      }
    });
    if (!op) break;
    const sent = op;
    let result: Awaited<ReturnType<Transport["push"]>>;
    try {
      result = await transport.push(sent);
    } catch (error) {
      if (!active()) return;
      if (isMissingOnServer(error as ServerError) && sent.baseRevision !== 0) {
        await transact(account, (s) => {
          const queued = s.outbox.find((x) => x.opId === sent.opId);
          if (queued) Object.assign(queued, resend(queued));
          if (s.records[sent.id]) s.records[sent.id].revision = 0;
        });
        continue;
      }
      if (!isRejectedByServer(error)) throw error;
      // Park the record so the rest of the queue keeps syncing. Editing it again,
      // or Retry in Settings, sends it once more.
      await transact(account, (s) => {
        s.outbox = s.outbox.filter((x) => x.opId !== sent.opId);
        const current = s.records[sent.id];
        // Edited while this version was on its way: the newer one is not what
        // the server refused, so it is sent next.
        if (current && current.localVersion === sent.localVersion) {
          current.syncError = rejectionMessage(
            error as ServerError,
            sent.payload,
          );
          if (needsNewerServer(sent.payload) && !sent.deleted)
            current.retryOnSync = true;
          else delete current.retryOnSync;
        }
      });
      changed();
      continue;
    }
    if (!active()) return;
    await transact(account, (s) => {
      const current = s.records[sent.id];
      s.outbox = s.outbox.filter((x) => x.opId !== sent.opId);
      if (!current) return;
      if (result.conflict && !sameContent(result.record, sent)) {
        current.conflict = result.record;
        return;
      }
      current.revision = result.record.revision;
      current.dirty = current.localVersion !== sent.localVersion;
    });
    changed();
  }
  // A per-user server lock orders writes, so the cursor only moves forward.
  while (active()) {
    const state = known ?? (await readAccount(account));
    known = undefined;
    const rows = await transport.pull(state.cursor);
    if (!active()) return;
    if (!rows.length && !Object.values(state.quarantine ?? {}).some(readable))
      break;
    // Rows this version cannot read (e.g. written by a newer app) are kept aside
    // and retried after an update, instead of stopping every later download.
    const accepted = new Set(rows.filter(readable).map((row) => row.id));
    await transact(account, (s) => {
      for (const parked of Object.values(s.quarantine ?? {}))
        if (readable(parked)) {
          applyRemote(s, parked);
          delete s.quarantine![parked.id];
        }
      for (const row of rows) {
        if (accepted.has(row.id)) {
          applyRemote(s, row);
          delete s.quarantine?.[row.id];
        } else (s.quarantine ??= {})[row.id] = row;
        s.cursor = Math.max(s.cursor, row.change_seq);
      }
    });
    if (rows.length) changed();
    if (rows.length < PULL_PAGE_SIZE) break;
  }
}

const resend = (op: Operation): Operation => ({
  ...op,
  opId: crypto.randomUUID(),
  baseRevision: 0,
});
