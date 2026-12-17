import { window as browserWindow } from "@rbx/core-lib/browser";

const HISTORY_SESSION_FIELDS = {
  robloxSearchSessions: ["omniSearchSessionId", "top", "games"],
  sharedSession: ["sharedSessionId"],
} as const;

type HistorySessionStateKey = keyof typeof HISTORY_SESSION_FIELDS;

type HistorySessionFields<StateKey extends HistorySessionStateKey> =
  (typeof HISTORY_SESSION_FIELDS)[StateKey];

type SessionIds<Fields extends readonly string[]> = Readonly<Record<Fields[number], string>>;

type RestoredSessionIds<Fields extends readonly string[]> = Readonly<Partial<SessionIds<Fields>>>;

type HistoryState<StateKey extends string, Fields extends readonly string[]> = Readonly<{
  [Key in StateKey]: RestoredSessionIds<Fields>;
}>;

type HistorySessionStore<StateKey extends string, Fields extends readonly string[]> = Readonly<{
  read: () => RestoredSessionIds<Fields> | undefined;
  save: (sessions: SessionIds<Fields>) => void;
  getHistoryState: () => HistoryState<StateKey, Fields> | null;
}>;

const HISTORY_SESSION_STATE_KEYS = Object.keys(HISTORY_SESSION_FIELDS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readHistoryState(): Record<string, unknown> | undefined {
  try {
    const state: unknown = browserWindow?.history.state;
    return isRecord(state) ? state : undefined;
  } catch {
    return undefined;
  }
}

function restoreHistorySessionGroups(savedGroups: Record<string, unknown>): void {
  if (Object.keys(savedGroups).length === 0 || browserWindow === undefined) {
    return;
  }
  try {
    const next = readHistoryState();
    browserWindow.history.replaceState(next ? { ...next, ...savedGroups } : savedGroups, "");
  } catch {
    // Sessions remain usable when history persistence is unavailable.
  }
}

/**
 * Runs a history update that replaces `history.state` (history v4 push/replace)
 * and puts the registered session groups back on the new state. Groups the
 * entry did not have are left unset.
 */
export function preserveHistorySessionGroups(updateHistory: () => void): void {
  const current = readHistoryState();
  const savedGroups: Record<string, unknown> = {};
  HISTORY_SESSION_STATE_KEYS.forEach(key => {
    const group = current?.[key];
    if (isRecord(group)) {
      savedGroups[key] = group;
    }
  });

  try {
    updateHistory();
  } finally {
    restoreHistorySessionGroups(savedGroups);
  }
}

export function createHistorySessionStore<const StateKey extends HistorySessionStateKey>(
  stateKey: StateKey,
): HistorySessionStore<StateKey, HistorySessionFields<StateKey>>;
export function createHistorySessionStore(
  stateKey: HistorySessionStateKey,
): HistorySessionStore<string, readonly string[]> {
  const fields = HISTORY_SESSION_FIELDS[stateKey];

  const read = (): RestoredSessionIds<readonly string[]> | undefined => {
    try {
      const state: unknown = browserWindow?.history.state;
      if (!isRecord(state)) {
        return undefined;
      }

      const saved = state[stateKey];
      if (!isRecord(saved)) {
        return undefined;
      }

      const sessions: Record<string, string> = {};
      fields.forEach(field => {
        const value = saved[field];
        if (typeof value === "string" && value !== "") {
          sessions[field] = value;
        }
      });
      return sessions;
    } catch {
      return undefined;
    }
  };

  const save = (sessions: SessionIds<readonly string[]>): void => {
    try {
      if (browserWindow === undefined) {
        return;
      }

      const state = browserWindow.history.state as unknown;
      const nextState = isRecord(state)
        ? { ...state, [stateKey]: sessions }
        : { [stateKey]: sessions };
      browserWindow.history.replaceState(nextState, "");
    } catch {
      // Sessions remain usable when history persistence is unavailable.
    }
  };

  const getHistoryState = (): HistoryState<string, readonly string[]> | null => {
    const sessions = read();
    if (sessions === undefined) {
      return null;
    }

    return { [stateKey]: sessions };
  };

  return { read, save, getHistoryState };
}
