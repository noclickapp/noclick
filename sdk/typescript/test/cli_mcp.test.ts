/** `noclick mcp` as the Python CLI's tests hold it: NoClick set up in every MCP client found, each in its own config
 *  file in a home folder of the test's own; the editor held to the Python CLI's own cases
 *  (`python/tests/fixtures/config_edit_cases.json`); and `noclick mcp serve`, the relay. */

import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";

import { Unreadable, readJson, setJson, setToml, setYaml } from "../src/cli/configEdit.ts";
import { FAILED, OK } from "../src/cli/exits.ts";
import { host } from "../src/cli/host.ts";
import { main } from "../src/cli/main.ts";
import { Bridge, REFUSED_KEY } from "../src/cli/mcpBridge.ts";
import { clients, entry, entryValues } from "../src/cli/mcpClients.ts";
import type { Io } from "../src/cli/output.ts";
import { BASE } from "./helpers.ts";

interface Case {
  name: string; format: "json" | "toml" | "yaml"; text: string; path?: string[]; table?: string[]; mapping?: string;
  key?: string; value: Record<string, unknown>; expected?: string; changed?: boolean; refused?: boolean;
}

const CASES = (JSON.parse(readFileSync(new URL("../../python/tests/fixtures/config_edit_cases.json", import.meta.url), "utf8")) as { cases: Case[] }).cases;
const KEY = "nk_live_test";
const URL_ = "https://mcp.noclick.com";

function edit(c: Case, text: string): [string, boolean] {
  if (c.format === "json") return setJson(text, c.path!, c.key!, c.value);
  if (c.format === "toml") return setToml(text, c.table!, c.value);
  return setYaml(text, c.mapping!, c.key!, c.value);
}

for (const c of CASES) {
  test(`each edit keeps every other byte or refuses: ${c.name}`, () => {
    if (c.refused) {
      assert.throws(() => edit(c, c.text), Unreadable);
      return;
    }
    assert.deepEqual(edit(c, c.text), [c.expected, c.changed]);
    assert.deepEqual(edit(c, c.expected!), [c.expected, false]); // run again, nothing more changes
    if (c.format === "json") {
      let held = readJson(c.expected!) as Record<string, unknown>;
      for (const part of c.path!) held = held[part] as Record<string, unknown>;
      assert.deepEqual(held[c.key!], c.value);
    }
  });
}

function captured(): Io & { stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout, stderr, out: (l) => stdout.push(l), err: (l) => stderr.push(l), write: (d) => stdout.push(new TextDecoder().decode(d)),
    terminal: () => ({ out: false, err: false, columns: 100 }),
  };
}

let home = "";
let bin = "";
const SELF = ["/opt/node/bin/node", "/opt/noclick/dist/cli.js"];

beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), "noclick-mcp-"));
  home = join(root, "home");
  bin = join(root, "bin");
  mkdirSync(home);
  mkdirSync(bin);
  // No client command on PATH and none of the clients' own variables: only what the test makes is there.
  host.env = { HOME: home, PATH: bin, NOCLICK_API_KEY: KEY, NOCLICK_API_URL: BASE, NOCLICK_CONFIG_DIR: join(root, "config"), NOCLICK_KEYCHAIN: "off" };
  host.platform = "linux";
  host.self = () => SELF;
});

const desktop = () => join(home, ".config", "Claude", "claude_desktop_config.json");

test("mcp sets up every client found in its own file and never prints the key", async () => {
  for (const dir of [".codex", ".cursor", ".config/Claude", ".config/zed"]) mkdirSync(join(home, dir), { recursive: true });
  const zed = join(home, ".config", "zed", "settings.json");
  writeFileSync(zed, '// Zed\n{\n  "theme": "One", // mine\n}\n');

  let io = captured();
  assert.equal(await main(["mcp", "--dry-run"], io), OK);
  assert.ok(io.stdout.join("\n").includes("would add") && !existsSync(join(home, ".cursor", "mcp.json")));

  io = captured();
  assert.equal(await main(["mcp"], io), OK);
  const said = [...io.stdout, ...io.stderr].join("\n");
  assert.ok(!said.includes(KEY), said);
  assert.ok(io.stderr.some((l) => l.startsWith("Not on this machine:") && l.includes("Claude Code")));
  assert.ok(io.stderr.some((l) => l.startsWith("ChatGPT, by hand:") && l.includes(URL_)));
  const cursor = JSON.parse(readFileSync(join(home, ".cursor", "mcp.json"), "utf8"));
  assert.deepEqual(cursor.mcpServers.noclick, { url: URL_, headers: { Authorization: `Bearer ${KEY}` } });
  assert.equal(readFileSync(join(home, ".codex", "config.toml"), "utf8"),
    `[mcp_servers.noclick]\nurl = "${URL_}"\nhttp_headers = { Authorization = "Bearer ${KEY}" }\n`);
  assert.ok(readFileSync(zed, "utf8").startsWith('// Zed\n{\n  "theme": "One", // mine\n  "context_servers": {'));
  assert.deepEqual(JSON.parse(readFileSync(desktop(), "utf8")).mcpServers.noclick, {
    command: SELF[0], args: [SELF[1], "mcp", "serve"], env: { NOCLICK_API_KEY: KEY }, // the key came from this shell
  });
  for (const written of [join(home, ".cursor", "mcp.json"), join(home, ".codex", "config.toml"), zed]) {
    assert.equal(statSync(written).mode & 0o777, 0o600, written);
  }

  io = captured();
  assert.equal(await main(["mcp", "--json"], io), OK);
  const states = Object.fromEntries((JSON.parse(io.stdout.join("\n")).clients as { key: string; status: string }[]).map((c) => [c.key, c.status]));
  assert.deepEqual([states.cursor, states.codex, states.zed, states.claude, states["claude-code"], states.chatgpt],
    ["unchanged", "unchanged", "unchanged", "unchanged", "not_found", "by_hand"]);
});

test("mcp --oauth leaves the key out, and a file it can't read alone", async () => {
  mkdirSync(join(home, ".cursor"));
  mkdirSync(join(home, ".codex"));
  writeFileSync(join(home, ".codex", "config.toml"), 'mcp_servers = { github = { url = "g" } }\n');
  const io = captured();
  assert.equal(await main(["mcp", "--oauth"], io), FAILED);
  assert.deepEqual(JSON.parse(readFileSync(join(home, ".cursor", "mcp.json"), "utf8")).mcpServers.noclick, { url: URL_ });
  assert.equal(readFileSync(join(home, ".codex", "config.toml"), "utf8"), 'mcp_servers = { github = { url = "g" } }\n');
  assert.ok(io.stdout.join("\n").includes("failed: its config was left as it was"));
  assert.ok(io.stderr.some((l) => l.includes("signs in to NoClick in a browser")));
});

test("mcp sets Claude Code up through its own command, and says what it refused without the key", async () => {
  const calls = join(bin, "calls.jsonl");
  const claude = join(bin, "claude");
  // It writes only the test's own file, named here: never one read from its environment, which may be this machine's.
  writeFileSync(claude, `#!${process.execPath}
const fs = require("node:fs");
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify(process.argv.slice(2)) + "\\n");
const file = ${JSON.stringify(join(home, ".claude.json"))};
const held = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const [, verb, name, json] = process.argv.slice(2);
if (verb === "add-json") {
  if ((process.env.FAKE_CLAUDE || "").includes("fail")) { console.error("Invalid config: " + json); process.exit(1); }
  (held.mcpServers ??= {})[name] = JSON.parse(json);
} else if (verb === "remove") delete held.mcpServers[name];
fs.writeFileSync(file, JSON.stringify(held, null, 2));
`);
  chmodSync(claude, 0o755);
  let io = captured();
  assert.equal(await main(["mcp", "claude-code"], io), OK, io.stderr.join("\n"));
  const written = JSON.parse(readFileSync(join(home, ".claude.json"), "utf8")).mcpServers.noclick;
  assert.deepEqual(written, { type: "http", url: URL_, headers: { Authorization: `Bearer ${KEY}` } });
  const ran = () => readFileSync(calls, "utf8").trim().split("\n").map((l) => JSON.parse(l) as string[]);
  assert.deepEqual(ran().map((a) => a.slice(0, 4)), [["mcp", "add-json", "noclick", JSON.stringify(written)]]);
  io = captured();
  assert.equal(await main(["mcp", "claude-code"], io), OK);
  assert.ok(io.stdout.join("\n").includes("already set") && ran().length === 1);

  host.env.FAKE_CLAUDE = "fail";
  writeFileSync(join(home, ".claude.json"), '{"mcpServers": {"noclick": {"url": "https://old.example"}}}');
  io = captured();
  assert.equal(await main(["mcp", "claude-code"], io), FAILED);
  const said = [...io.stdout, ...io.stderr].join("\n");
  assert.ok(said.includes("Invalid config") && said.includes("***") && !said.includes(KEY), said);
});

test("every client names a file its format can edit, or steps for a person", () => {
  for (const client of clients()) {
    if (client.sign_in === "ui") {
      assert.ok(client.steps?.join(" ").includes("{url}"), client.key);
      continue;
    }
    assert.ok(client.format && client.at?.length && client.file, client.key);
    const written = JSON.stringify(entry(client.entry!, entryValues(URL_, KEY, "default", SELF, false)));
    assert.ok(written.includes(URL_) || client.sign_in === "bridge", client.key);
    assert.equal(written.includes(KEY), client.sign_in === "header", client.key);
    assert.ok(!/\{(url|key|command|args)\}/.test(written), client.key);
  }
});

test("mcp serve relays each message with the key and the session", async () => {
  const seen: { message: Record<string, unknown>; headers: Headers }[] = [];
  const answers: Record<string, (m: Record<string, unknown>) => Response> = {
    initialize: (m) => new Response(JSON.stringify({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: "2025-06-18", capabilities: {} } }),
      { headers: { "content-type": "application/json", "Mcp-Session-Id": "s_1" } }),
    "notifications/initialized": () => new Response(null, { status: 202 }),
    "tools/call": (m) => new Response(
      'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress","params":{"progress":1}}\n\n'
      + `data: {"jsonrpc":"2.0","id":${String(m.id)},"result":{"content":[]}}\n\n`, { headers: { "content-type": "text/event-stream" } }),
    "tools/list": () => new Response(JSON.stringify({ error: "invalid_token" }), { status: 401, headers: { "content-type": "application/json" } }),
  };
  const fake = (async (_url: string | URL | Request, init: RequestInit = {}) => {
    const message = JSON.parse(String(init.body)) as Record<string, unknown>;
    seen.push({ message, headers: new Headers(init.headers) });
    return answers[String(message.method)]!(message);
  }) as typeof fetch;
  const lines: string[] = [];
  const bridge = new Bridge(URL_, KEY, (line) => lines.push(line), fake);
  await bridge.relay({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
  await bridge.relay({ jsonrpc: "2.0", method: "notifications/initialized" });
  await bridge.relay({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "search" } });
  await bridge.relay({ jsonrpc: "2.0", id: 3, method: "tools/list" });
  const written = lines.map((l) => JSON.parse(l) as Record<string, unknown>);
  assert.deepEqual(written.map((w) => w.id), [1, undefined, 2, 3]);
  assert.equal(written[1]!.method, "notifications/progress");
  assert.deepEqual(written[2]!.result, { content: [] });
  assert.equal((written[3]!.error as { message: string }).message, REFUSED_KEY);
  assert.ok(seen.every((s) => s.headers.get("authorization") === `Bearer ${KEY}`));
  assert.equal(seen[0]!.headers.get("mcp-session-id"), null);
  assert.deepEqual(new Set(seen.slice(1).map((s) => s.headers.get("mcp-session-id"))), new Set(["s_1"]));
  assert.deepEqual(new Set(seen.slice(1).map((s) => s.headers.get("mcp-protocol-version"))), new Set(["2025-06-18"]));
});
