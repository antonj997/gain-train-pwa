import type { LocalState, RecordDoc } from "./model";

// Every read of the stored log is a fresh copy, so an autosave would hand
// each screen hundreds of new record objects of which one changed, and all
// that is worked out from them would be worked out again. The state the app
// shows therefore keeps the objects it already has (shareRecords), and what
// is worked out per log can be kept for as long as that log is (perLog).

/**
 * True when both are the same version of a record. Its payload never changes
 * without a new local version or a new server revision.
 */
const sameVersion = (a: RecordDoc, b: RecordDoc) =>
  a.kind === b.kind &&
  a.localVersion === b.localVersion &&
  a.revision === b.revision &&
  a.deleted === b.deleted &&
  a.dirty === b.dirty &&
  a.syncError === b.syncError &&
  !a.retryOnSync === !b.retryOnSync &&
  a.conflict?.change_seq === b.conflict?.change_seq &&
  a.conflict?.revision === b.conflict?.revision;

type Records = LocalState["records"];
/** A log as functions take it: by id, or as a list. */
type Log = Records | readonly RecordDoc[];

/** Logs the app shows: replaced when they change, never changed in place. */
const shown = new WeakSet<object>();

/**
 * `next` with the record objects `previous` already had for each unchanged
 * record, and `previous.records` itself when none changed. The state object
 * is always new, so a reload still renders (a new day, a relative time).
 */
export function shareRecords(
  previous: LocalState,
  next: LocalState,
): LocalState {
  const ids = Object.keys(next.records);
  const records: Records = {};
  let same = ids.length === Object.keys(previous.records).length;
  for (const id of ids) {
    const old = previous.records[id];
    const now = next.records[id];
    const keep = !!old && sameVersion(old, now);
    records[id] = keep ? old : now;
    if (!keep) same = false;
  }
  const shared = same ? previous.records : records;
  shown.add(shared);
  return { ...next, records: shared };
}

/**
 * `compute` with its result kept per log, for as long as the log is. Only for
 * a log the app shows (shareRecords, recordList): anything else, such as the
 * state inside a database write, may still change in place and is worked out
 * every time. Callers share the result, so they must not change it.
 */
export function perLog<T>(compute: (records: Log) => T) {
  const kept = new WeakMap<object, { value: T }>();
  return (records: Log): T => {
    if (!shown.has(records)) return compute(records);
    let entry = kept.get(records);
    if (!entry) kept.set(records, (entry = { value: compute(records) }));
    return entry.value;
  };
}

const lists = new WeakMap<object, RecordDoc[]>();
/**
 * The records of a log the app shows, as one list per log, so what is worked
 * out from the list is kept too. Not to be changed in place.
 */
export function recordList(records: Records): RecordDoc[] {
  if (!shown.has(records)) return Object.values(records);
  let list = lists.get(records);
  if (!list) {
    lists.set(records, (list = Object.values(records)));
    shown.add(list);
  }
  return list;
}
