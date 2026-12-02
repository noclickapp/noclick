/**
 * Listeners: scripts NoClick runs that wake an agent when something changes.
 *
 * A listener is one of an agent's triggers (`new Listener(...)`, added with `agent.addTrigger` or an agent's
 * `triggers`); its trigger reads it as `AgentTrigger.listener`. `listeners()` reads all of yours at once, each with its
 * agent, which is what a machine's listeners are:
 *
 *     for (const item of await listeners({ machine: homePc })) {
 *       console.log(item.name, item.agentName, item.status.state, item.status.reason);
 *     }
 */

import { resolveClient } from "./client.ts";
import { asList, asObject, num, parseTime, readScope, refId, str } from "./object.ts";
import type { ApiObject, JsonObject, ReadOptions } from "./object.ts";

/** Where a listener moved from, when and why (its machine was removed, or stopped answering). */
export interface ListenerMove {
  fromMachineId: string | null;
  fromMachine: string | null;
  at: Date | null;
  why: string | null;
}

/** A recurring listener's last run: when, its exit (null: stopped or never started), how long, how many wakes. */
export interface ListenerRun {
  at: Date | null;
  exitCode: number | null;
  durationS: number | null;
  woke: number;
}

/** How often a listener's script may wake its agent: at most `wakes` (1 to 600) in `minutes` (1 to 60). */
export interface ListenerWakeLimit {
  wakes: number;
  minutes: number;
}

/** A machine a listener runs on or is pinned to, and its status (`running`; `offline`: it stopped answering). */
export interface ListenerMachine {
  id: string;
  name: string;
  status: string | null;
}

/**
 * A listener as it stands. `state` is `listening` (`lastWokeAt` says when it last woke its agent), `starting`,
 * `reconnecting` (its script ended and restarts, or its machine stopped answering a moment ago), `waiting` (for a
 * machine: none of yours it can run on runs listeners; it starts by itself on the next), `paused` (its trigger or agent
 * is, its machine is stopped, or your account is out of funds for its runs) or `stopped` (an error, which its `lines`
 * show); `reason` says it in words. `moved` keeps where it last moved from; nothing moves back by itself.
 */
export interface ListenerStatus {
  run: "recurring" | "always_on";
  state: "starting" | "listening" | "reconnecting" | "waiting" | "paused" | "stopped";
  reason: string | null;
  /** Where an always-on one runs now. */
  machine: ListenerMachine | null;
  pinned: boolean;
  pinnedMachine: ListenerMachine | null;
  moved: ListenerMove | null;
  lastWokeAt: Date | null;
  everyMinutes: number | null;
  timeoutS: number | null;
  /** How often its script may wake its agent: its own, else 20 in 5 minutes. */
  wakeLimit: ListenerWakeLimit | null;
  nextRunAt: Date | null;
  lastRun: ListenerRun | null;
  restarts: number;
  /**
   * The last lines it printed, whatever its state (at most 20, each cut at 500 characters, every value it was handed
   * taken out): an always-on one's as its machine last reported them, while it runs too; a recurring one's from its
   * last run, whether it went fine or failed. Null before its first run or its machine's first report.
   */
  lines: string[] | null;
  startedAt: Date | null;
  /** The dict its cursor is kept in (made at its first write). */
  dictId: string | null;
  /** Where its script wakes its agent and keeps its place (with the token it's handed). */
  wakeUrl: string | null;
  cursorUrl: string | null;
  raw: JsonObject;
}

/** One of your listeners, as `listeners()` reads it: its trigger's id, name, agent, definition and status. */
export interface ListenerItem {
  id: string;
  name: string;
  agentId: string;
  agentName: string | null;
  spec: JsonObject;
  status: ListenerStatus;
  createdAt: Date | null;
  raw: JsonObject;
}

function toMachine(raw: unknown): ListenerMachine | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as JsonObject;
  return { id: String(m.id), name: String(m.name), status: str(m.status) };
}

/** @internal A listener's status block, as a trigger and `listeners()` carry it. */
export function toListenerStatus(raw: JsonObject): ListenerStatus {
  const moved = raw.moved && typeof raw.moved === "object" ? (raw.moved as JsonObject) : null;
  const last = raw.last_run && typeof raw.last_run === "object" ? (raw.last_run as JsonObject) : null;
  const limit = raw.wake_limit && typeof raw.wake_limit === "object" ? (raw.wake_limit as JsonObject) : null;
  return {
    run: (str(raw.run) ?? "recurring") as ListenerStatus["run"],
    state: (str(raw.state) ?? "starting") as ListenerStatus["state"],
    reason: str(raw.reason),
    machine: toMachine(raw.machine),
    pinned: raw.pinned === true,
    pinnedMachine: toMachine(raw.pinned_machine),
    moved: moved ? { fromMachineId: str(moved.from_machine_id), fromMachine: str(moved.from_machine),
                     at: parseTime(moved.at), why: str(moved.why) } : null,
    lastWokeAt: parseTime(raw.last_woke_at),
    everyMinutes: num(raw.every_minutes),
    timeoutS: num(raw.timeout_s),
    wakeLimit: limit ? { wakes: num(limit.wakes) ?? 0, minutes: num(limit.minutes) ?? 0 } : null,
    nextRunAt: parseTime(raw.next_run_at),
    lastRun: last ? { at: parseTime(last.at), exitCode: num(last.exit_code), durationS: num(last.duration_s),
                      woke: num(last.woke) ?? 0 } : null,
    restarts: num(raw.restarts) ?? 0,
    lines: Array.isArray(raw.lines) ? (raw.lines as string[]) : null,
    startedAt: parseTime(raw.started_at),
    dictId: str(raw.dict_id),
    wakeUrl: str(raw.wake_url),
    cursorUrl: str(raw.cursor_url),
    raw,
  };
}

/** What `listeners()` takes beside the call's own options. */
export interface ListenersOptions extends ReadOptions {
  /** Only those placed on or pinned to this machine (a `Machine` or its id): what removing it moves. */
  machine?: string | ApiObject;
  /** Only this agent's (an `Agent` or its id). */
  agent?: string | ApiObject;
}

/**
 * Every listener of your agents (a user's own alone, with `user`), each with its agent, where it runs and how it
 * stands. A listener is added, changed, paused and removed as its agent's trigger
 * (`agent.addTrigger(new Listener(...))`).
 */
export async function listeners(options: ListenersOptions = {}): Promise<ListenerItem[]> {
  const { user } = await readScope({ ...options, userFilter: undefined });
  const query = { machine_id: await refId(options.machine), agent_id: await refId(options.agent) };
  const page = await resolveClient(options.client).request("GET", "/v1/listeners", { query, user });
  return asList(page).map((row) => {
    const raw = asObject(row);
    const agent = asObject(raw.agent ?? {});
    return {
      id: String(raw.id), name: String(raw.name ?? ""), agentId: String(agent.id ?? ""), agentName: str(agent.name),
      spec: raw.spec && typeof raw.spec === "object" ? { ...(raw.spec as JsonObject) } : {},
      status: toListenerStatus(raw), createdAt: parseTime(raw.created_at), raw,
    };
  });
}
