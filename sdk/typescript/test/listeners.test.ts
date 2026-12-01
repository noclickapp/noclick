// Listeners against the mock API: a `Listener` as an agent's trigger (added, read back with its status, changed in
// place, converged from a definition without being added again) and `listeners()`.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import * as nc from "../src/index.ts";
import { json, listing, setup } from "./helpers.ts";

const AGENT = {
  object: "agent", id: "ag_1", name: "scout", model: "openrouter/x", harness: "sdk", instructions: "hi", tools: [],
  user_id: null, workflow_id: "wf_1", parent_id: null, ttl_s: null, expires_at: null, budget_usd_per_month: 50,
  created_at: "2026-12-01T09:00:00Z",
};
const CODE = { "watch.py": "print('watching')" };
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const SPEC = {
  name: "hn", run: "recurring", command: "python3 watch.py", files: { "watch.py": digest(CODE["watch.py"]) },
  every_minutes: 15, timeout_s: 120,
};

function status(fields: Record<string, unknown> = {}) {
  return {
    run: "recurring", state: "listening", reason: null, machine: null, pinned: false, pinned_machine: null, moved: null,
    last_woke_at: "2026-12-01T10:00:00Z", every_minutes: 15, timeout_s: 120, wake_limit: { wakes: 20, minutes: 5 },
    next_run_at: "2026-12-01T10:15:00Z",
    last_run: { at: "2026-12-01T10:00:00Z", exit_code: 0, duration_s: 2.5, woke: 1 }, restarts: 0, lines: null,
    started_at: null, dict_id: "dct_1", wake_url: "https://api.noclick.test/v1/listeners/tr_9/wake",
    cursor_url: "https://api.noclick.test/v1/listeners/tr_9/cursor", ...fields,
  };
}

function trigger(spec: Record<string, unknown>, fields: Record<string, unknown> = {}) {
  return {
    object: "agent_trigger", id: "tr_9", agent_id: "ag_1", kind: "listener", spec, status: "active", url: null,
    next_run: null, last_fired_at: null, error: null, created_at: "2026-12-01T09:00:00Z", state: "live",
    listener: status(fields),
  };
}

test("a listener is recurring or always on, its code files or a repo", () => {
  assert.throws(() => new nc.Listener("hn", { command: "x", files: CODE }), TypeError);
  assert.throws(() => new nc.Listener("hn", { command: "x", files: CODE, everyMinutes: 15, alwaysOn: true }), TypeError);
  assert.throws(() => new nc.Listener("hn", { command: "x", everyMinutes: 15 }), TypeError);
  assert.throws(() => new nc.Listener("hn", { command: "x", files: CODE, everyMinutes: 15, machine: "home-pc" }), TypeError);
});

test("adding one sends its definition and reads its status", async () => {
  const { api } = setup();
  api.on("GET", "/v1/agents/ag_1", json(AGENT));
  const added = api.on("POST", "/v1/agents/ag_1/triggers", json(trigger(SPEC)));
  const made = await nc.Agent.fromId("ag_1").addTrigger(new nc.Listener("hn", {
    everyMinutes: 15, command: "python3 watch.py", files: CODE, secrets: ["hn-key"], message: "New posts.",
  }));
  assert.deepEqual(added.last.body, {
    kind: "listener", name: "hn", run: "recurring", command: "python3 watch.py", files: CODE, secrets: ["hn-key"],
    every_minutes: 15, timeout_s: 120, message: "New posts.",
  });
  assert.equal(made.kind, "listener");
  assert.equal(made.listener?.state, "listening");
  assert.equal(made.listener?.lastRun?.woke, 1);
  assert.deepEqual(made.listener?.wakeLimit, { wakes: 20, minutes: 5 });

  const always = api.on("POST", "/v1/agents/ag_1/triggers", json(trigger({ name: "inbox", run: "always_on" })));
  await nc.Agent.fromId("ag_1").addTrigger(new nc.Listener("inbox", {
    alwaysOn: true, command: "python3 idle.py", repo: "listeners", path: "inbox", machine: "home-pc",
  }));
  assert.deepEqual(always.last.body, {
    kind: "listener", name: "inbox", run: "always_on", command: "python3 idle.py",
    repo: { repo: "listeners", path: "inbox" }, machine: "home-pc",
  });

  // A bursty source says how often it may wake the agent; the status reads it back.
  const bursty = api.on("POST", "/v1/agents/ag_1/triggers", json(trigger(
    { name: "chat", run: "always_on", wake_limit: { wakes: 120, minutes: 1 } },
    { run: "always_on", wake_limit: { wakes: 120, minutes: 1 } })));
  const chat = await nc.Agent.fromId("ag_1").addTrigger(new nc.Listener("chat", {
    alwaysOn: true, command: "python3 chat.py", files: CODE, wakeLimit: { wakes: 120, minutes: 1 },
  }));
  assert.deepEqual(bursty.last.body, {
    kind: "listener", name: "chat", run: "always_on", command: "python3 chat.py", files: CODE,
    wake_limit: { wakes: 120, minutes: 1 },
  });
  assert.deepEqual(chat.listener?.wakeLimit, { wakes: 120, minutes: 1 });
});

test("changing one sends its new definition, and the same code converges to nothing", async () => {
  const { api } = setup();
  api.on("GET", "/v1/agents", json(listing([AGENT])));
  api.on("GET", "/v1/agents/ag_1", json(AGENT));
  api.on("GET", "/v1/agents/ag_1/triggers", json(listing([trigger(SPEC)])));
  const patched = api.on("PATCH", "/v1/agents/ag_1/triggers/tr_9", json(trigger(SPEC)));
  await nc.Agent.fromId("ag_1").updateTrigger("tr_9", {
    listener: new nc.Listener("hn", { everyMinutes: 30, command: "python3 watch.py", files: { "watch.py": "print(2)" } }),
  });
  // Its whole definition: a wake limit left out goes back to the default, one given is sent.
  assert.deepEqual(patched.last.body, {
    secrets: [], wake_limit: null, command: "python3 watch.py", files: { "watch.py": "print(2)" }, every_minutes: 30,
    timeout_s: 120,
  });
  await nc.Agent.fromId("ag_1").updateTrigger("tr_9", {
    listener: new nc.Listener("hn", {
      everyMinutes: 15, command: "python3 watch.py", files: CODE, wakeLimit: { wakes: 60, minutes: 10 },
    }),
  });
  assert.deepEqual(patched.last.body.wake_limit, { wakes: 60, minutes: 10 });

  const post = api.on("POST", "/v1/agents/ag_1/triggers", json({}));
  await nc.Agent.fromName("scout", {
    createIfMissing: true, instructions: "hi",
    triggers: [new nc.Listener("hn", { everyMinutes: 15, command: "python3 watch.py", files: CODE })],
  }).hydrate();
  assert.equal(post.count, 0);
});

test("listeners() reads every listener of the account, by machine", async () => {
  const { api } = setup();
  const route = api.on("GET", "/v1/listeners", json(listing([{
    object: "listener", id: "tr_9", name: "inbox", agent: { id: "ag_1", name: "triage" },
    spec: { name: "inbox", run: "always_on" }, created_at: "2026-12-01T09:00:00Z",
    ...status({
      run: "always_on", state: "reconnecting", machine: { id: "mc_1", name: "home-pc", status: "offline" },
      moved: { from_machine_id: "mc_0", from_machine: "office", at: "2026-12-01T09:30:00Z", why: "office stopped answering" },
    }),
  }])));
  const [item] = await nc.listeners({ machine: "mc_1" });
  assert.equal(route.last.query.get("machine_id"), "mc_1");
  assert.deepEqual([item.name, item.agentName, item.status.state], ["inbox", "triage", "reconnecting"]);
  assert.equal(item.status.moved?.fromMachine, "office");
  assert.deepEqual(item.status.machine, { id: "mc_1", name: "home-pc", status: "offline" });
});
