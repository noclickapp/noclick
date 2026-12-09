import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { configure } from "../src/client.ts";
import { Conflict, type NoClickError } from "../src/errors.ts";

import { WAIT_WINDOW_S, commandsFor } from "../src/cli/commands.ts";
import { TIMED_OUT, exitCode } from "../src/cli/exits.ts";
import * as link from "../src/cli/link.ts";
import { main, spelledOut } from "../src/cli/main.ts";
import { host } from "../src/cli/host.ts";
import { FAILED, OK, REFUSED, USAGE, WAITING, errorBody } from "../src/cli/output.ts";
import * as spend from "../src/cli/spend.ts";
import type { Io } from "../src/cli/output.ts";
import { load } from "../src/cli/spec.ts";
import { apiError, json, operation, setup } from "./helpers.ts";

WAIT_WINDOW_S.value = 1;
/** An id NoClick made: anything else given where one goes is a name, read from a list first. */
const AGENT = "3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b40";

function captured(): Io & { stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return { stdout, stderr, out: (line) => stdout.push(line), err: (line) => stderr.push(line), write: (data) => stdout.push(new TextDecoder().decode(data)) };
}

const signedIn = { signIn: () => {} };

test("every operation the spec has is a command of its own, but where a curated one has its name", () => {
  const spec = load();
  for (const op of spec.operations) {
    if (spec.shadowed(op)) continue;
    assert.equal(spec.find(op.area, op.command), op);
  }
  assert.ok(spec.curated(["deploy"]) && spec.curated(["api"]) && spec.curated(["help"]));
});

test("a generated command makes its call through the SDK, its useful value last", async () => {
  const { api } = setup();
  const route = api.on("POST", `/v1/agents/${AGENT}/messages`, json({ id: "msg_1", url: "https://noclick.test/m/1" }));
  const io = captured();
  const code = await main(["agents", "messages-create", AGENT, "--text", "hi", "--attachments", "a1",
    "--attachments", "a2", "--data", '{"conversation": "c1", "text": "replaced"}'], io, signedIn);
  assert.equal(code, OK);
  assert.deepEqual(route.calls[0]!.body, { text: "hi", attachments: ["a1", "a2"], conversation: "c1" });
  assert.equal(io.stdout.at(-1), "https://noclick.test/m/1");
});

test("a required field left out is a usage error naming it, before any call", async () => {
  const { api } = setup();
  const route = api.on("POST", "/v1/agents", json({}));
  const io = captured();
  assert.equal(await main(["agents", "create", "--name", "x", "--json"], io, signedIn), USAGE);
  const { error } = JSON.parse(io.stdout.join("\n"));
  assert.match(error.message, /--instructions/);
  assert.equal(error.next_step, "noclick describe agents create");
  assert.equal(route.calls.length, 0);
});

test("an operation it starts is waited on, and one waiting on a person exits 3", async () => {
  const { api } = setup();
  api.on("POST", `/v1/agents/${AGENT}/messages`, json(operation({ id: "op_9", status: "running" }), { status: 202 }));
  api.on("GET", "/v1/operations/op_9/wait",
    json(operation({ id: "op_9", status: "awaiting_human", result: { url: "https://noclick.test/h/1" } })));
  const io = captured();
  assert.equal(await main(["agents", "messages-create", AGENT, "--text", "hi"], io, signedIn), WAITING);
  assert.equal(io.stdout.at(-1), "https://noclick.test/h/1");
});

test("an API refusal exits by what it is and names the command its next step makes", async () => {
  for (const [status, type, code] of [[402, "approval_required", WAITING], [402, "spend_cap_exceeded", REFUSED],
    [400, "invalid_request", USAGE], [404, "not_found", FAILED]] as const) {
    const { api } = setup();
    api.on("GET", `/v1/agents/${AGENT}`, apiError(status, type, "No.", { next_step: "List agents with GET /v1/agents." }));
    const io = captured();
    assert.equal(await main(["agents", "get", AGENT, "--json"], io, signedIn), code, type);
    const { error } = JSON.parse(io.stdout.join("\n"));
    // The route it names is said as the command that makes it.
    assert.equal(error.next_step, "List agents with noclick agents list.");
    assert.deepEqual(error.commands, ["noclick agents list"]);
    const said = captured();
    assert.equal(await main(["agents", "get", AGENT], said, signedIn), code, type);
    // The translated step ends with the command, so it isn't said again as run:.
    assert.ok(said.stderr.includes("  next step: List agents with noclick agents list."), said.stderr.join("\n"));
    assert.ok(!said.stderr.some((line) => line.startsWith("  run:")), said.stderr.join("\n"));
  }
});

test("api calls any route, describe and help need no key", async () => {
  const { api } = setup();
  const route = api.on("PATCH", "/v1/agents/a1", json({ id: "a1", name: "b" }));
  let io = captured();
  assert.equal(await main(["api", "patch", "/v1/agents/a1", "--data", '{"name": "b"}', "-q", "user_id=u1", "--json"], io, signedIn), OK);
  assert.deepEqual(route.calls[0]!.body, { name: "b" });
  assert.equal(route.calls[0]!.query.get("user_id"), "u1");

  io = captured();
  assert.equal(await main(["describe", "POST", "/v1/agents/a1/messages", "--json"], io), OK);
  assert.equal(JSON.parse(io.stdout.join("\n")).example, "noclick agents messages-create <agent_id>");
  io = captured();
  assert.equal(await main(["help", "--json"], io), OK);
  const listed = JSON.parse(io.stdout.join("\n"));
  assert.equal(listed.operations.length, load().operations.length);
  assert.equal(listed.conventions.exit_codes["3"], "waiting on a person");
});

test("a route a next step names is the command that makes it, and nothing is read out of its words", () => {
  const commands = commandsFor(load());
  assert.deepEqual(commands.routes("Read it again: GET /v1/workflows/{id}/approvals/{approval_id}."),
    ["noclick workflows approvals-get <workflow_id> <approval_id>"]);
  assert.deepEqual(commands.routes("Run noclick link x --create makes it (and its repo)."), []);
  assert.equal(commands.forCall("GET", "/v1/domains/search"), "noclick domains search <query>");
  const served = new Conflict("y", { nextStep: "See GET /v1/agents.", details: { run: ["noclick agents list"] } });
  assert.deepEqual(errorBody(served, commands).commands, ["noclick agents list"]);
  assert.deepEqual(commands.routes("Call agents_update with a new name."), ["noclick agents update <agent_id>"]);
  // In its words, each route and operation it names is the command, its query the flags that set it.
  assert.equal(commands.translate("Use an id from GET /v1/machines?limit=5&name=build%20box (a user's are theirs)."),
    "Use an id from noclick machines list --limit 5 --name 'build box' (a user's are theirs).");
  assert.equal(commands.translate("Read the file with GET /v1/sandboxes/sb_1/files."), "Read the file with noclick sandboxes files-read sb_1.");
  assert.equal(commands.translate("Call `agents_update` with a new name."), "Call `noclick agents update <agent_id>` with a new name.");
  assert.equal(commands.translate("Ask again with GET /v1/nothing/here."), "Ask again with noclick api GET /v1/nothing/here.");
});

test("a route a curated command says it makes is said as that command", async () => {
  // An account no person has claimed yet is refused, its next step naming the claim's calls: each is said as
  // noclick claim, which makes them, and a route no curated command makes as its own command.
  const { api } = setup();
  api.on("GET", `/v1/agents/${AGENT}`, apiError(402, "spend_cap_exceeded", "No person has claimed this account yet.", {
    next_step: "Ask for their email and send it to POST /v1/humans/owner/email, then the code they get to "
      + "POST /v1/humans/owner/email/confirm. Or POST /v1/agent_signups/current/claim_link makes a new claim link to give them.",
  }));
  const io = captured();
  assert.equal(await main(["agents", "get", AGENT, "--json"], io, signedIn), REFUSED);
  const { error } = JSON.parse(io.stdout.join("\n"));
  assert.equal(error.next_step, "Ask for their email and send it to noclick claim <email>, then the code they get to "
    + "noclick claim --code <code>. Or noclick agent-signups current-claim-link makes a new claim link to give them.");
  assert.deepEqual(error.commands, ["noclick claim <email>", "noclick claim --code <code>", "noclick agent-signups current-claim-link"]);
  const said = captured();
  assert.equal(await main(["agents", "get", AGENT], said, signedIn), REFUSED);
  assert.ok(said.stderr.join("\n").includes("  run: noclick claim <email>\n  run: noclick claim --code <code>\n"), said.stderr.join("\n"));
  // An operation named for one of them is said so too.
  assert.deepEqual(commandsFor(load()).routes("Call humans_owner_email_confirm with it."), ["noclick claim --code <code>"]);
});

test("a command is named for what it does, and its old name still runs it", async () => {
  const spec = load();
  const named = new Map(spec.operations.map((op) => [op.name, `${op.area} ${op.command}`]));
  assert.equal(named.get("sandboxes_files_list"), "sandboxes files-read");
  assert.equal(named.get("sandboxes_files_replace"), "sandboxes files-write");
  assert.equal(named.get("usage_charges_create"), "usage charges");
  assert.equal(named.get("usage"), "usage summary");
  // Every command it had before keeps running the same operation, though no list shows it.
  const kept = JSON.parse(readFileSync(new URL("../../python/tests/fixtures/cli_names_before.json", import.meta.url), "utf8")) as [string, string, string][];
  assert.ok(kept.length > 800);
  for (const [area, command, name] of kept) assert.equal(spec.find(area, command)?.name, name, `noclick ${area} ${command}`);
  let io = captured();
  assert.equal(await main(["describe", "usage", "charges-create"], io), OK);
  assert.ok(io.stdout[0]!.startsWith("noclick usage charges   (usage_charges_create)"));
  io = captured();
  assert.equal(await main(["usage"], io), OK);
  const listed = io.stdout.join("\n");
  assert.ok(listed.includes("\n  charges ") && !listed.includes("charges-create"));
  io = captured();
  assert.equal(await main(["usage", "chargez"], io), USAGE);
  assert.ok(io.stderr.join("\n").includes("Did you mean: usage charges?"));
});

test("in every area, an argument naming something that has a name takes the name, read from its list", async () => {
  // What the CLI guide promises (noclick machines get build-box): each generated read whose path names things by
  // their ids takes their names instead, each read from its list (its parent's id first).
  const spec = load();
  const named = spec.operations.filter((op) => {
    const path = op.params.filter((p) => p.in === "path");
    return op.method === "GET" && path.length > 0 && path.every((p) => p.lookup) && !spec.shadowed(op)
      && !op.params.some((p) => p.in !== "path" && p.required);
  });
  assert.ok(named.some((op) => op.area === "machines" && op.command === "get") && named.length > 50);
  for (const op of named) {
    const { api } = setup();
    const ids: Record<string, string> = {};
    const words: string[] = [];
    const lists: { route: ReturnType<typeof api.on>; name: string; query?: string }[] = [];
    op.params.filter((p) => p.in === "path").forEach((param, i) => {
      const lookup = param.lookup!;
      const made = `3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b${50 + i}`;
      let listed = spec.named(lookup.list)!.path;
      for (const parent of spec.named(lookup.list)!.params.filter((p) => p.in === "path")) listed = listed.replace(`{${parent.name}}`, ids[parent.name]!);
      const name = `my ${lookup.noun}`;
      const route = api.on("GET", listed, json({ object: "list", data: [{ id: made, name: `${name} 2` }, { id: made, name }], next_cursor: null }));
      lists.push({ route, name, query: lookup.query });
      ids[param.name] = made;
      words.push(name);
    });
    let path = op.path;
    for (const [key, value] of Object.entries(ids)) path = path.replace(`{${key}}`, value);
    const got = api.on("GET", path, json({ object: "thing", id: "found" }));
    const io = captured();
    assert.equal(await main([op.area, op.command, ...words, "--json"], io, signedIn), OK, `${op.area} ${op.command}: ${io.stderr.join(" ")}`);
    assert.equal(got.count, 1, `${op.area} ${op.command}`);
    for (const { route, name, query } of lists) if (query) assert.equal(route.last.query.get(query), name);
    assert.equal(JSON.parse(io.stdout.join("\n")).id, "found");
  }
});

test("a name given for an id is read from its list", async () => {
  const { api } = setup();
  const machine = (id: string, name: string, status = "running") => ({ object: "machine", id, name, status });
  const machines = api.on("GET", "/v1/machines", json({ object: "list", data: [machine(AGENT, "build box"), machine("other", "build box 2")], next_cursor: null }));
  const got = api.on("GET", `/v1/machines/${AGENT}`, json(machine(AGENT, "build box")));
  let io = captured();
  assert.equal(await main(["machines", "get", "build box", "--json"], io, signedIn), OK);
  assert.equal(machines.last.query.get("name"), "build box");
  assert.equal(got.count, 1);
  assert.equal(JSON.parse(io.stdout.join("\n")).id, AGENT);
  // An id goes as it is, read from no list.
  assert.equal(await main(["machines", "get", AGENT], captured(), signedIn), OK);
  assert.equal(machines.count, 1);

  // None by that name: it says so, and how to list them.
  api.on("GET", "/v1/machines", json({ object: "list", data: [], next_cursor: null }));
  io = captured();
  assert.equal(await main(["machines", "get", "nope"], io, signedIn), FAILED);
  assert.ok(io.stderr.some((l) => l.startsWith("error: No machine named 'nope'.")));
  assert.ok(io.stderr.includes("  next step: List them with noclick machines list.") && !io.stderr.some((l) => l.startsWith("  run:")));

  // Two by that name: each is listed, and nothing is called with either.
  const twins = [machine("3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b41", "web"), machine("3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b42", "web", "stopped")];
  api.on("GET", "/v1/machines", json({ object: "list", data: twins, next_cursor: null }));
  io = captured();
  assert.equal(await main(["machines", "delete", "web", "--json"], io, signedIn), USAGE);
  const { error } = JSON.parse(io.stdout.join("\n"));
  assert.equal(error.message, "2 machines are named 'web': 3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b41 (running), 3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b42 (stopped).");
  assert.deepEqual(error.details.matches.map((m: { id: string }) => m.id), twins.map((t) => t.id));

  // A nested argument is read from its parent's list, the parent read first.
  api.on("GET", "/v1/agents", json({ object: "list", data: [{ object: "agent", id: AGENT, name: "helpdesk", former_names: ["support"] }], next_cursor: null }));
  const triggers = api.on("GET", `/v1/agents/${AGENT}/triggers`, json({ object: "list", data: [{ object: "trigger", id: "3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b49", name: "nightly" }], next_cursor: null }));
  const paused = api.on("POST", `/v1/agents/${AGENT}/triggers/3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b49/pause`, json({ object: "trigger", id: "3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b49", status: "paused" }));
  assert.equal(await main(["agents", "triggers-pause", "support", "nightly"], captured(), signedIn), OK);
  assert.equal(triggers.count, 1);
  assert.equal(paused.count, 1);
});

test("an error says what's missing, and an API out of reach, in the command line's words with the command to run", async () => {
  let io = captured();
  const project = (name: string) => ({ object: "list", data: [], name });
  host.fetch = (async (url: string) => new Response(JSON.stringify(project(String(url))), { status: 200 })) as typeof fetch;
  configure({ apiKey: "nk_live_t", baseUrl: "https://api.test", fetch: host.fetch });
  assert.equal(await main(["db", "query", "nope", "select 1"], io, signedIn), 1);
  // The step names the command whole, so it isn't said again as run: (--json still lists it in commands).
  assert.deepEqual(io.stderr, ["error: No database is named 'nope'.", "  next step: Create it with: noclick db create nope"]);
  io = captured();
  const refused = Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
  configure({ apiKey: "nk_live_t", baseUrl: "https://api.noclick.com", fetch: (async () => { throw refused; }) as typeof fetch, maxRetries: 0 });
  assert.equal(await main(["db", "query", "nope", "select 1"], io, signedIn), 1);
  assert.deepEqual(io.stderr, ["error: Can't reach api.noclick.com (connection refused).", "  next step: Check your network, then try again."]);
});

test("old spellings are the commands they now are, as the Python CLI reads them", () => {
  assert.deepEqual(spelledOut(["settings", "set", "booking", "A", "b c", "--json"]), ["env", "set", "A=b c", "--json", "--app", "booking"]);
  assert.deepEqual(spelledOut(["settings", "list", "booking", "--user", "u1"]), ["env", "ls", "--user", "u1", "--app", "booking"]);
  assert.deepEqual(spelledOut(["settings", "delete", "booking", "A", "B"]), ["env", "rm", "A", "B", "--app", "booking"]);
  assert.deepEqual(spelledOut(["ops", "wait", "op_1", "--timeout", "5"]), ["wait", "op_1", "--timeout", "5"]);
});

test("a flag a command doesn't have is said with that command's usage and the closest flag it has", async () => {
  const io = captured();
  assert.equal(await main(["secret", "ls", "--jsn"], io, signedIn), USAGE);
  assert.deepEqual(io.stderr, ["error: noclick secret ls: no flag --jsn; did you mean --json?",
    "  usage: noclick secret ls [OPTIONS]", "  run: noclick secret ls --help"]);
});

test("a command's help says the global flags once, under their own heading, piped as at a terminal", async () => {
  const io = captured();
  assert.equal(await main(["deploy", "--help"], io), OK);
  const out = io.stdout.join("\n");
  assert.ok(out.startsWith("Usage: noclick deploy [OPTIONS] [app]\n"));
  assert.ok(out.includes("Global flags:\n  --profile NAME ") && out.includes("  -h, --help ") && !out.includes("--version"));
  assert.ok(out.includes("Examples:\n  noclick deploy"));
});

test("a generated command answered with a file prints its bytes as they are, or saves them with --output", async () => {
  const { api } = setup();
  const op = load().forCall("GET", "/v1/sandboxes/{sandbox_id}/files")!;
  const words = ["sandboxes", op.command, "sb_1", "--path", "notes.txt"];
  const written: Uint8Array[] = [];
  const io = { ...captured(), write: (data: Uint8Array) => written.push(data) };
  api.on("GET", "/v1/sandboxes/sb_1/files", new Response("two\nlines, no newline at the end", { headers: { "content-type": "text/plain" } }));
  assert.equal(await main(words, io, signedIn), OK);
  assert.equal(new TextDecoder().decode(written[0]), "two\nlines, no newline at the end");
  const picture = new Uint8Array(256).map((_, i) => i);
  api.on("GET", "/v1/sandboxes/sb_1/files", new Response(picture, { headers: { "content-type": "application/octet-stream" } }));
  const saved = join(mkdtempSync(join(tmpdir(), "nc-out-")), "logo.png");
  const io2 = captured();
  assert.equal(await main([...words, "--output", saved], io2, signedIn), OK);
  assert.deepEqual(new Uint8Array(readFileSync(saved)), picture);
  assert.deepEqual(io2.stdout, [saved]);
  api.on("GET", "/v1/sandboxes/sb_1/files", json({ path: "notes.txt" }));
  assert.equal(await main([...words, "--output", saved], captured(), signedIn), OK);
  assert.deepEqual(JSON.parse(readFileSync(saved, "utf8")), { path: "notes.txt" });
});

test("a wait that runs out exits 124 and names the command that picks it up", async () => {
  const { api } = setup();
  api.on("POST", `/v1/agents/${AGENT}/messages`, json(operation({ id: "op_7", status: "running" }), { status: 202 }));
  api.on("GET", "/v1/operations/op_7/wait", json(operation({ id: "op_7", status: "running" })));
  const io = captured();
  assert.equal(await main(["agents", "messages-create", AGENT, "--text", "hi", "--timeout", "0.5", "--json"], io, signedIn), TIMED_OUT);
  assert.deepEqual(JSON.parse(io.stdout.join("\n")).error.commands, ["noclick wait op_7"]);
});

test("a folder is linked once and read from anywhere inside it, never with a key", () => {
  const root = mkdtempSync(join(tmpdir(), "nc-link-"));
  assert.throws(() => link.appName(null, root), (err: Error) => err instanceof link.NotLinked);
  link.write("booking", { appId: "prj_1", root });
  assert.equal(readFileSync(join(root, ".noclick", ".gitignore"), "utf8"), "*\n");
  const inside = join(root, "src", "pages");
  mkdirSync(inside, { recursive: true });
  assert.deepEqual(link.find(inside), { app: "booking", appId: "prj_1", apiUrl: null, path: join(root, ".noclick", "project.json") });
  assert.equal(link.appName(null, inside), "booking");
  assert.equal(link.remove(inside)?.app, "booking");
  assert.equal(existsSync(join(root, ".noclick")), false);
});

test("--max-usd prices first and refuses above the ceiling, exit 4", async () => {
  const { api } = setup();
  api.on("POST", "/v1/estimates", json({ object: "estimate", monthly_usd: 0.42, lines: [], items: [] }));
  const io = captured();
  const items = [{ kind: "live_editing", usage: { hours: 2 } }] as never;
  assert.equal((await spend.check(io, items, 1, { what: "This session", per: "at most" })).monthlyUsd, 0.42);
  assert.ok(io.stderr.includes("This session costs about $0.42 at most (under --max-usd $1.00)."));
  await assert.rejects(spend.check(io, items, 0.1, { what: "This session", per: "at most" }),
    (err: NoClickError) => exitCode(err.type) === REFUSED && /nothing was done/.test(err.message));
});

test("agents send uploads each --file and sends it with the message, then prints the reply", async () => {
  const { api } = setup();
  const path = join(mkdtempSync(join(tmpdir(), "nc-send-")), "q3.csv");
  writeFileSync(path, "month,total\nJuly,10\n");
  api.on("GET", "/v1/agents", json({ object: "list", data: [{ object: "agent", id: "ag_1", name: "support", status: "active", user_id: null }], next_cursor: null }));
  const upload = api.on("POST", "/v1/agents/ag_1/attachments", json({ object: "agent_attachment", id: "att_1", name: "q3.csv", mime_type: "text/csv", size_bytes: 21, url: "https://files.test/q3.csv" }, { status: 201 }));
  const send = api.on("POST", "/v1/agents/ag_1/messages", json(operation({ id: "op_1", kind: "agent.message", status: "succeeded", result: { text: "July was slow.", conversation: "desk", tool_calls: [] } }), { status: 202 }));
  const io = captured();
  assert.equal(await main(["agents", "send", "support", "What stands out?", "--file", path, "--conversation", "desk"], io, signedIn), OK);
  assert.equal(upload.last.query.get("name"), "q3.csv");
  assert.deepEqual(send.last.body, { text: "What stands out?", conversation: "desk", attachments: ["att_1"] });
  assert.deepEqual(io.stdout, ["July was slow."]);
});

test("noclick alone says what to run first, and signed in, who you are and the folder's app", async () => {
  const { host } = await import("../src/cli/host.ts");
  const saved = { env: host.env, cwd: host.cwd };
  const folder = mkdtempSync(join(tmpdir(), "noclick-first-"));
  try {
    host.env = { NOCLICK_CONFIG_DIR: join(folder, "config") };
    host.cwd = () => folder;
    let io = captured();
    assert.equal(await main([], io), OK);
    const out = io.stdout.join("\n");
    assert.ok(out.includes("noclick login") && out.includes("noclick deploy") && out.includes("noclick docs cli"));
    assert.ok(out.split("\n").length <= 20 && out.includes("No account? noclick signup --accept-terms"));
    mkdirSync(join(folder, "config"));
    writeFileSync(join(folder, "config", "config.json"), JSON.stringify({ profiles: { default: { store: "file", email: "ana@acme.test" } } }));
    link.write("booking", { root: folder });
    io = captured();
    assert.equal(await main([], io), OK);
    assert.ok(io.stdout.join("\n").includes("Signed in as ana@acme.test; this folder is linked to booking."));
    assert.ok(!io.stdout.join("\n").includes("noclick login") && !io.stdout.join("\n").includes("noclick signup"));
  } finally {
    Object.assign(host, saved);
  }
});

test("--help lists the commands by section and the API as one line; --all lists every area", async () => {
  let io = captured();
  assert.equal(await main(["--help"], io), OK);
  const lines = io.stdout.join("\n").split("\n");
  const sections = lines.filter((l) => l.endsWith(":") && !l.startsWith(" ")).map((l) => l.slice(0, -1));
  assert.deepEqual(sections.slice(0, 7), ["Start", "Ship", "Configure", "Connect", "Operate", "Everything else", "Teach"]);
  assert.ok(lines.some((l) => l.includes("<area> <operation>")) && !lines.some((l) => l.includes("agent-conversations")));
  io = captured();
  assert.equal(await main(["--help", "--all"], io), OK);
  assert.ok(io.stdout.join("\n").includes("agent-conversations"));
});

test("a mistyped command names the closest ones, as the Python CLI does, and exits 2", async () => {
  for (const [argv, said] of [[["deplyo"], "Unknown command 'deplyo'. Did you mean: deploy?"],
    [["secret", "sett"], "Unknown command 'secret sett'. Did you mean: secret set?"],
    [["agents", "creat"], "Did you mean: agents create, agents chat?"]] as const) {
    const io = captured();
    assert.equal(await main([...argv], io), USAGE);
    assert.equal(io.stderr.length, 1);
    assert.ok(io.stderr[0]!.includes(said) && io.stderr[0]!.includes("--help"), io.stderr[0]);
  }
});

test("a command's help ends with its examples", async () => {
  const io = captured();
  assert.equal(await main(["deploy", "--help"], io), OK);
  const examples = load().curated(["deploy"])!.examples!;
  assert.ok(io.stdout.join("\n").endsWith(["Examples:", ...examples.map((e) => `  ${e}`)].join("\n")));
});

test("at a terminal it is styled; piped, or told not to, it prints plain text", async () => {
  const style = await import("../src/cli/style.ts");
  const terminal = (io: ReturnType<typeof captured>) => Object.assign(io, { terminal: () => ({ out: true, err: true, columns: 100 }) });
  const { api } = setup();
  api.on("GET", "/v1/agents", json({ object: "list", data: [], next_cursor: null }));
  const commands = [["--help"], ["deploy", "--help"], ["agents", "get", "a1"], []];
  const { host } = await import("../src/cli/host.ts");
  const env = host.env;
  host.env = {}; // a terminal of its own: not the CI this runs in
  const shown = async (make: () => ReturnType<typeof captured>, flags: string[] = []) => {
    const printed: string[] = [];
    for (const argv of commands) {
      const io = make();
      await main([...flags, ...argv], io, signedIn);
      printed.push([...io.stdout, ...io.stderr].join("\n"));
    }
    return printed;
  };
  try {
    const piped = await shown(captured);
    assert.ok(piped.every((text) => !text.includes("\x1b[")));
    const styled = await shown(() => terminal(captured()));
    assert.ok(styled.every((text) => text.includes("\x1b[")));
    assert.deepEqual(await shown(() => terminal(captured()), ["--color", "never"]), piped);
    assert.ok(style.visible(styled[2]!).startsWith("error: No agent named 'a1'."));
    const screen = ["booking  https://booking.noclick.site", "  live        ready 3f2a1c9 on main"];
    const fields = new style.Style(true).fields(screen);
    assert.deepEqual(fields.map(style.visible), screen);
    assert.ok(fields[1]!.includes("\x1b["));
    assert.equal(style.wanted("auto", true, { NO_COLOR: "1" }), false);
    assert.equal(style.wanted("auto", true, { CI: "true" }), false);
    assert.equal(style.wanted("always", false, { NO_COLOR: "1" }), true);
  } finally {
    host.env = env;
    style.configure("never", { out: false, err: false }, {}, () => 100);
  }
});

test("output wraps to COLUMNS when it's set, as the Python CLI does, else the terminal's width, else 100", async () => {
  const { terminalColumns } = await import("../src/cli/output.ts");
  assert.equal(terminalColumns({ COLUMNS: "60" }, undefined), 60);
  assert.equal(terminalColumns({ COLUMNS: "60" }, 132), 60);
  assert.equal(terminalColumns({}, 132), 132);
  assert.equal(terminalColumns({}, undefined), 100);
  for (const unusable of ["", "0", "-5", "8.5", "wide"]) assert.equal(terminalColumns({ COLUMNS: unusable }, 90), 90);
});

for (const columns of [80, 120]) {
  test(`a table fits ${columns} columns, cutting prose before ids`, async () => {
    const { Style, visible } = await import("../src/cli/style.ts");
    const id = `dep_${"8f2a1c9d3e4b5a6f7e8d9c0b1a2f3e4d"}`;
    const lines = new Style(true, { columns: () => columns }).table(["ID", "STATUS", "MESSAGE"],
      [[id, "ready", "Bigger buttons on the booking page ".repeat(4)]], "Releases of booking");
    assert.ok(lines.every((line) => visible(line).length <= columns));
    const body = visible(lines[4]!);
    assert.ok(body.includes(id) && body.replace(/[│ ]+$/, "").endsWith("…"));
    assert.equal(visible(lines[0]!).trim(), "Releases of booking");
  });
}

/** Words as a shell splits them, quotes kept together. */
const words = (line: string) => [...line.matchAll(/'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2]!);

test("every area's list and get parse and make their call, with a global flag in front or none", async () => {
  const { configure } = await import("../src/client.ts");
  const { example } = await import("../src/cli/commands.ts");
  const spec = load();
  const calls: string[] = [];
  configure({ apiKey: "nk_live_test", baseUrl: "https://api.noclick.test", maxRetries: 0, fetch: async (input, init) => {
    calls.push(`${init?.method ?? "GET"} ${new URL(String(input)).pathname}`);
    return json({ object: "list", data: [], next_cursor: null });
  } });
  const ops = spec.operations.filter((op) => (op.command === "list" || op.command === "get") && !spec.shadowed(op));
  assert.ok(["projects", "machines", "databases", "buckets", "domains", "repos"].every((a) => ops.some((op) => op.area === a)));
  for (const flags of [[], ["--color", "never"]]) {
    for (const op of ops) {
      const line = example(op, spec).replace(/<\w+>/g, AGENT); // ids: a name is read from its list first
      const io = captured();
      const before = calls.length;
      assert.equal(await main([...flags, ...words(line).slice(1)], io, signedIn), OK, `${line}: ${io.stderr.join(" ")}`);
      assert.equal(calls.length, before + 1, line);
      assert.ok(calls.at(-1)!.startsWith(op.method), line);
    }
  }
});

test("a command given as one argument says to pass its words apart; a group alone shows its usage, what it's for and its commands by their own names", async () => {
  let io = captured();
  assert.equal(await main(["projects list"], io), USAGE);
  assert.ok(io.stderr.join("\n").includes("pass its words apart"));
  const groups: [string, string, string[]][] = [["projects", "", ["list", "get"]], ["agents", "List your agents and talk to them.", ["list", "chat", "move"]],
    ["machines", "Reach your machines.", ["list", "ssh"]], ["agents move", "Carry what a coding session chose", ["redeem", "status"]]];
  for (const [group, about, shows] of groups) {
    io = captured();
    assert.equal(await main(group.split(" "), io), OK);
    const out = io.stdout.join("\n");
    const lines = out.split("\n");
    assert.equal(lines[0], `Usage: noclick ${group} <command> [OPTIONS]`);
    assert.ok(out.includes(about), group);
    const named = new Set(lines.filter((l) => l.startsWith("  ") && l.trim()).map((l) => l.trim().split(/\s+/)[0]));
    for (const name of shows) assert.ok(named.has(name), `${group}: ${name}`);
    assert.equal(lines.at(-1), `Each command says more: noclick ${group} <command> --help`);
  }
  // The common verbs first; a subgroup is one row, its steps on its own screen.
  io = captured();
  assert.equal(await main(["agents", "--help"], io), OK);
  const out = io.stdout.join("\n");
  assert.ok(out.indexOf("Commands:") < out.indexOf("  list ") && out.indexOf("  list ") < out.indexOf("More commands:") && out.indexOf("More commands:") < out.indexOf("  move "));
  assert.ok(!out.includes("redeem"));
});

test("ls runs list where a group has no ls of its own, and noclick ls lists what the account has", async () => {
  const { api } = setup();
  const projects = api.on("GET", "/v1/projects", json({ object: "list", next_cursor: null, data: [
    { object: "project", id: "p1", name: "booking", url: "https://booking.noclick.site", production: { status: "ready" } }] }));
  assert.equal(await main(["--color", "never", "projects", "ls"], captured(), signedIn), OK);
  assert.equal(projects.count, 1);
  api.on("GET", "/v1/machines", json({ object: "list", next_cursor: null, data: [
    { object: "machine", id: "m1", name: "build-box", status: "running", size: "small", region: "us", monthly_usd: 12.5 }] }));
  for (const path of ["/v1/databases", "/v1/buckets", "/v1/repos", "/v1/domains", "/v1/phone_numbers", "/v1/inboxes", "/v1/volumes"]) {
    api.on("GET", path, json({ object: "list", data: [], next_cursor: null }));
  }
  const sandboxes = api.on("GET", "/v1/sandboxes", json({ object: "list", data: [], next_cursor: null }));
  const spend = api.on("GET", "/v1/usage", json({ total_usd: 1.84, groups: [{ id: "p1", usd: 1.84 }] }));
  let io = captured();
  assert.equal(await main(["ls"], io, signedIn), OK);
  const out = io.stdout.join("\n");
  assert.ok(out.includes("Websites (1)") && out.includes("Machines (1)") && !out.includes("Databases"));
  assert.ok(out.includes("https://booking.noclick.site") && out.includes("$1.84") && out.includes("$12.50"));
  assert.equal(sandboxes.last.query.get("status"), "live");
  assert.equal(projects.last.query.get("user_id"), "all");
  assert.equal(spend.last.query.get("group_by"), "project");
  io = captured();
  assert.equal(await main(["resources", "--kind", "machines", "--json"], io, signedIn), OK);
  const body = JSON.parse(io.stdout.join("\n"));
  assert.deepEqual(Object.keys(body.kinds), ["machines"]);
  api.on("GET", "/v1/machines", apiError(403, "permission_denied", "No machines here."));
  io = captured();
  assert.equal(await main(["resources", "--kind", "machines", "--kind", "apps"], io, signedIn), OK);
  assert.ok(io.stdout.join("\n").includes("Websites (1)") && io.stderr.includes("machines: unread (No machines here.)"));
  // Reading no kind at all, for one reason, is that reason said once, with its exit code.
  const once = captured();
  assert.equal(await main(["resources", "--kind", "machines"], once, signedIn), REFUSED);
  assert.equal(once.stderr.filter((l) => l.includes("No machines here.")).length, 1);
});

test("every generated command's help reads as a curated one's and fits 80 columns", async () => {
  const { operationScreen } = await import("../src/cli/commands.ts");
  const { Style, visible } = await import("../src/cli/style.ts");
  const s = new Style(true, { columns: () => 80 });
  for (const op of load().operations) {
    const screen = operationScreen(op, s);
    const lines = screen.split("\n").map(visible);
    assert.deepEqual(lines.filter((line) => line.length > 80), [], op.name);
    assert.ok(!screen.includes("FIELD__") && !screen.includes("<string>"), op.name);
    assert.deepEqual(lines.filter((line) => line && !line.trim()), [], op.name); // no blank line under an option
    const globals = lines.indexOf("Global flags");
    assert.ok(lines.slice(globals).some((line) => /^ {2}-h, --help +Show this help\.$/.test(line)), op.name);
    const called = `Calls ${op.method} ${op.path} (risk: ${op.risk}).`.replace(/\s/g, "");
    assert.ok(lines.join("").replace(/\s/g, "").includes(called), op.name); // a long route goes on after a /
  }
});

test("a generated command's help names each value in a word, as the Python CLI's does", async () => {
  let io = captured();
  assert.equal(await main(["sandboxes", "create", "--help"], io), OK);
  const out = io.stdout.join("\n");
  assert.ok(out.startsWith("Usage: noclick sandboxes create [OPTIONS]\n\nStart a Linux sandbox "), out);
  assert.ok(!out.includes("Create Sandbox") && !out.includes("POST /v1/sandboxes  (write)"));
  for (const flag of ["--timeout-s SECONDS ", "--cpu CPU", "--memory-mb MB", "--image {python,node}", "--network JSON ", "--secret-ids VALUE "]) {
    assert.ok(out.split("\n").some((line) => line.startsWith(`  ${flag}`)), flag);
  }
  io = captured();
  assert.equal(await main(["agents", "create", "--help"], io), OK);
  const lines = io.stdout.join("\n").split("\n");
  assert.ok(lines.includes("  --name NAME                   Required."));
  assert.ok(lines.some((line) => /^ {2}--instructions INSTRUCTIONS +Required\.$/.test(line)));
  assert.ok(lines.some((line) => line.startsWith("  --docker, --no-docker ")));
});

test("a time is shown shorter for a column too narrow for the whole of it", async () => {
  const { shortTime } = await import("../src/cli/runners/kit.ts");
  const now = new Date(2026, 10, 29, 16, 30);
  assert.equal(shortTime(new Date(2026, 10, 29, 9, 5), now), "09:05");
  assert.equal(shortTime(new Date(2026, 2, 4, 10, 0), now), "Mar 4");
  assert.equal(shortTime(new Date(2025, 10, 28, 10, 0), now), "2025-11-28");
});
