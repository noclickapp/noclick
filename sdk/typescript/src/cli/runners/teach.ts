/**
 * Teach, as the Python CLI's `noclick/_cli/parts/teach.py` is: `noclick docs` and `noclick skill` print the guides
 * and skills as Markdown for an agent's context (no key needed), and `noclick mcp` sets NoClick's MCP server up in
 * every coding agent on the machine (`../mcpClients.ts`).
 */

import { type DocHit, Docs } from "../../docs.ts";
import { NotFound } from "../../errors.ts";
import type { Values } from "../args.ts";
import { FAILED, OK } from "../exits.ts";
import { host } from "../host.ts";
import { Bridge } from "../mcpBridge.ts";
import { type EntryValues, type Result, clients, entryValues, fill, found, install } from "../mcpClients.ts";
import { type Io, printJson } from "../output.ts";
import { signedIn } from "../store.ts";
import { num, on, profileOf, str, table } from "./kit.ts";

const MCP_URL_ENV = "NOCLICK_MCP_URL";
const DEFAULT_MCP_URL = "https://mcp.noclick.com";

async function printDoc(io: Io, id: string): Promise<number> {
  let doc;
  try {
    doc = await Docs.read(id);
  } catch (err) {
    if (!(err instanceof NotFound)) throw err;
    const hits = await Docs.search(id.split(":").slice(-1)[0]!.replace(/-/g, " "), { limit: 5 });
    throw new NotFound(`No doc is called '${id}'.`, {
      nextStep: hits.length ? `Read one of these: ${hits.map((h) => `noclick docs ${h.id}`).join(", ")}` : "List them with: noclick docs",
    });
  }
  io.out(`# ${doc.title}\n\n${doc.text.trim()}`);
  if (doc.sections.length) {
    io.err(`Its sections, one at a time: noclick docs ${doc.sections[0]} (${doc.sections.length} in all: `
      + `${doc.sections.slice(0, 6).join(", ")}${doc.sections.length > 6 ? ", …" : ""})`);
  }
  if (doc.url) io.err(`On the web: ${doc.url}`);
  return OK;
}

function printHits(io: Io, hits: DocHit[], json: boolean, empty: string, how: string): number {
  if (json) {
    printJson(io, hits.map((h) => h.raw));
    return OK;
  }
  table(io, ["ID", "TITLE", "ABOUT"], hits.map((h) => [h.id, h.title, h.snippet.slice(0, 90)]), empty);
  if (hits.length) io.err(how);
  return OK;
}

export async function docs(values: Values, io: Io): Promise<number> {
  const search = str(values, "search");
  const kind = str(values, "kind");
  const json = on(values, "json");
  if (search) {
    return printHits(io, await Docs.search(search, { kind, limit: num(values, "limit") ?? 10 }), json,
      `Nothing found for '${search}'.`, "Read one with: noclick docs <id>");
  }
  const topic = str(values, "topic");
  if (topic) return await printDoc(io, topic);
  return printHits(io, await Docs.search(undefined, { kind: kind ?? "guide" }), json, "No guides.",
    "Read one with: noclick docs <id> (or its name: noclick docs apps). Search them with noclick docs --search <words>; the task playbooks are noclick skill.");
}

export async function skill(values: Values, io: Io): Promise<number> {
  const name = str(values, "name");
  if (name) return await printDoc(io, name.includes(":") ? name : `skill:${name}`);
  return printHits(io, await Docs.search(undefined, { kind: "skill" }), on(values, "json"), "No skills.",
    "Read one with: noclick skill <name> (its id without skill:).");
}


// What each status says in the table.
const DONE: Record<string, string> = {
  added: "added", updated: "updated", unchanged: "already set", would_add: "would add", would_update: "would update",
  failed: "failed",
};

function mcpUrl(): string {
  return host.env[MCP_URL_ENV] || DEFAULT_MCP_URL;
}

/** Whether this CLI runs from a copy a package runner may clear (npx): a client told to start it would lose it. */
function ephemeral(self: string[]): boolean {
  return self.some((part) => part.replaceAll("\\", "/").includes("/_npx/"));
}

async function serve(values: Values): Promise<number> {
  const creds = signedIn(host.env, profileOf(values));
  const bridge = new Bridge(mcpUrl(), creds.key!, (line) => host.writeOut(new TextEncoder().encode(`${line}\n`)),
    host.fetch ?? fetch);
  await bridge.serve(host.lines(() => ""));
  return OK;
}

/** Each client's result: every one on this machine (ChatGPT's steps too), or the one named, found or not. A file two
 *  clients share (VS Code and Copilot CLI) is written once and said so. */
function results(target: string | undefined, values: EntryValues, dryRun: boolean): Result[] {
  const done: Result[] = [];
  const written = new Map<string, string>();
  for (const client of clients()) {
    if (target !== undefined && target !== client.key) continue;
    if (target === undefined && client.sign_in !== "ui" && !found(client)) {
      done.push({ key: client.key, label: client.label, status: "not_found", sign_in: client.sign_in });
      continue;
    }
    const result = install(client, values, dryRun);
    if (result.path && written.has(result.path) && ["unchanged", "would_add", "would_update"].includes(result.status)) {
      Object.assign(result, { status: "unchanged", note: `the same file as ${written.get(result.path)}` });
    } else if (result.path && !written.has(result.path)) written.set(result.path, result.label);
    done.push(result);
  }
  return done;
}

export async function mcp(values: Values, io: Io): Promise<number> {
  const target = str(values, "target");
  if (target === "serve") return await serve(values);
  const url = mcpUrl();
  const creds = on(values, "oauth") ? null : signedIn(host.env, profileOf(values));
  const self = host.self();
  const filled = entryValues(url, creds?.key ?? null, profileOf(values), self, creds?.source === "env");
  const all = results(target, filled, on(values, "dry_run"));
  const failed = all.some((r) => r.status === "failed");
  if (on(values, "json")) {
    printJson(io, { url, clients: all });
    return failed ? FAILED : OK;
  }
  const done = all.filter((r) => r.status !== "not_found" && r.status !== "by_hand");
  table(io, ["CLIENT", "CONFIG", "RESULT"], done.map((r) => [r.label, r.path ?? "", DONE[r.status]! + (r.note ? `: ${r.note}` : "")]),
    "No MCP client NoClick sets up by file is on this machine.");
  const missing = all.filter((r) => r.status === "not_found").map((r) => r.label);
  if (missing.length) io.err(`Not on this machine: ${missing.join(", ")}.`);
  for (const r of all) if (r.status === "by_hand") io.err(`${r.label}, by hand: ${r.steps!.join(" ")}`);
  if (done.some((r) => r.status !== "failed")) {
    io.err(creds
      ? "Each one signs in to NoClick with this CLI's key, written into its config (only you can read the file) or read "
        + "from this CLI as it starts: no browser sign-in, and the key is never printed. Don't print those configs into a "
        + "chat: they hold the key."
      : "Each one signs in to NoClick in a browser the first time it connects.");
  }
  const byKey = new Map(clients().map((c) => [c.key, c]));
  for (const r of done) {
    const loads = byKey.get(r.key)?.loads;
    if ((r.status === "added" || r.status === "updated") && loads) io.err(`${r.label}: ${fill(loads, filled) as string}`);
  }
  if (ephemeral(self) && done.some((r) => r.sign_in === "bridge" && (r.status === "added" || r.status === "updated"))) {
    io.err("This CLI runs from a temporary copy, which Claude starts to reach NoClick: install it to keep "
      + "(npm install -g noclick), then run noclick mcp again.");
  }
  return failed ? FAILED : OK;
}
