import { createContext, useContext } from "react";
import type {
  Kind,
  Library,
  LocalState,
  Payload,
  RecordDoc,
  Workout,
} from "@/data/model";
import type { StartedWorkout } from "@/data/workout-start";
import type { CopyResult, ImportResult } from "@/data/actions";
import type { SyncHealth } from "@/lib/sync-health";

export type Data = {
  state: LocalState;
  ready: boolean;
  error: string;
  online: boolean;
  save: (
    id: string,
    kind: Kind,
    payload: Payload,
    deleted?: boolean,
  ) => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;
  restoreWorkout: (id: string) => Promise<void>;
  startWorkout: (
    id: string,
    payload: Workout,
    replace?: StartedWorkout[],
  ) => Promise<void>;
  sync: () => Promise<void>;
  resolve: (id: string, mine: boolean) => Promise<void>;
  /** Sends changes the server refused once more, e.g. after an app update. */
  retryRejected: () => Promise<void>;
  /** Adds backup records this log lacks; first downloads what the server has. */
  importRecords: (records: RecordDoc[]) => Promise<ImportResult>;
  /** Copies the phone-only log into the signed-in account. */
  copyPhoneLog: () => Promise<CopyResult>;
  /** Saves the account's library settings (hidden exercises, groups). */
  saveLibrary: (library: Library) => Promise<void>;
};
export const DataContext = createContext<Data | null>(null);

/**
 * How the sync is doing. Apart from the log: it changes twice every sync
 * (each 30 seconds and after every edit), and only the few places that show
 * it should render then, not every screen.
 */
export type SyncStatus = { syncing: boolean; syncHealth: SyncHealth };
export const SyncStatusContext = createContext<SyncStatus | null>(null);

export function useSyncStatus() {
  const context = useContext(SyncStatusContext);
  if (!context) throw Error("Data provider missing");
  return context;
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) throw Error("Data provider missing");
  return context;
}
