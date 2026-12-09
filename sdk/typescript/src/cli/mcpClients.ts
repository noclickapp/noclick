/**
 * The MCP clients `noclick mcp` sets NoClick up in, as the Python CLI's `noclick/_cli/mcp_clients.py` does, from the
 * one table both read (`python/noclick/_cli/spec/mcp_clients.json`): which are on this machine, where each keeps its
 * user-wide config, and the entry it takes there.
 *
 * Each one signs in with the key this CLI keeps, and the agent running the command never sees it: the CLI writes it
 * into the client's own config file as a header (only you can read the file), or relays the client through
 * `noclick mcp serve` (a client that starts only local servers). A client with no file to write (ChatGPT) gets the
 * steps a person takes. Running it again changes nothing that's already right, and updates what isn't.
 */

import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, isAbsolute, join, relative } from "node:path";

import table from "../../../python/noclick/_cli/spec/mcp_clients.json" with { type: "json" };
import { API_KEY_ENV } from "../client.ts";
import { Unreadable, readJson, same, setJson, setToml, setYaml, tableName } from "./configEdit.ts";
import { host } from "./host.ts";

export const SERVER = "noclick";
/** What an entry carries the key in: left out with --oauth, where each client signs in itself. */
const KEY_FIELDS = new Set(["headers", "http_headers"]);

type PerOs<T> = T | Partial<Record<"darwin" | "win32" | "linux", T>>;

export interface McpClient {
  key: string;
  label: string;
  sign_in: "header" | "bridge" | "ui";
  catalog?: boolean;
  found?: PerOs<string[]>;
  binaries?: string[];
  file?: PerOs<string | string[]>;
  format?: "json" | "toml" | "yaml";
  at?: string[];
  entry?: Record<string, unknown>;
  alt?: { at: string[]; entry: Record<string, unknown> };
  via?: string;
  loads?: string;
  steps?: string[];
  oauth_steps?: string[];
}

export function clients(): McpClient[] {
  return (table as unknown as { clients: McpClient[] }).clients;
}

// --- where things are ----------------------------------------------------------------------------------------------

function home(): string {
  return host.env.HOME || host.env.USERPROFILE || homedir();
}

/** `~`, `${VAR}` and `${VAR:-default}` (the default may itself start with `~`). */
export function expand(text: string): string {
  const filled = text.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (_, name: string, fallback?: string) =>
    host.env[name] || fallback || "");
  return filled === "~" ? home() : filled.startsWith("~/") ? join(home(), filled.slice(2)) : filled;
}

function platform(): "darwin" | "win32" | "linux" {
  return host.platform === "win32" ? "win32" : host.platform === "darwin" ? "darwin" : "linux";
}

function listed(value: PerOs<string | string[]> | undefined): string[] {
  const found = value && typeof value === "object" && !Array.isArray(value) ? value[platform()] : value;
  return found === undefined ? [] : typeof found === "string" ? [found] : [...found];
}

/** `name` on PATH, as `shutil.which` finds it (with Windows' extensions). */
export function onPath(name: string): string | null {
  const extensions = host.platform === "win32" ? ["", ...(host.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";")] : [""];
  for (const dir of (host.env.PATH ?? "").split(delimiter)) {
    for (const extension of extensions) {
      const path = join(dir, name + extension);
      if (dir && existsSync(path) && statSync(path).isFile()) return path;
    }
  }
  return null;
}

/** Whether the client is on this machine: a path its install makes exists, or its command is on PATH. */
export function found(client: McpClient): boolean {
  return listed(client.found).some((p) => existsSync(expand(p))) || (client.binaries ?? []).some((b) => onPath(b));
}

/** Its config file on this OS: of a list, the first that exists, else the first. */
export function configPath(client: McpClient): string | null {
  const paths = listed(client.file).map(expand);
  return paths.find((p) => existsSync(p)) ?? paths[0] ?? null;
}

/** `path` as a person reads it: under the home folder, from `~`. */
export function shown(path: string): string {
  const under = relative(home(), path);
  return under && !under.startsWith("..") && !isAbsolute(under) ? `~/${under.replaceAll("\\", "/")}` : path;
}

// --- the entry -----------------------------------------------------------------------------------------------------

export interface EntryValues {
  url: string;
  /** null leaves the key out (`--oauth`). */
  key: string | null;
  command: string;
  args: string[];
  /** A key this CLI read from the environment rather than its own store, for a bridge's entry. */
  env: Record<string, string> | null;
}

/** What fills the entries; `self` is how a client starts this CLI (`host.self()`). */
export function entryValues(url: string, key: string | null, profile: string, self: string[], fromEnv: boolean): EntryValues {
  return {
    url, key, command: self[0]!, args: [...self.slice(1), ...(profile !== "default" ? ["--profile", profile] : []), "mcp", "serve"],
    env: key && fromEnv ? { [API_KEY_ENV]: key } : null,
  };
}

/** `value` with its placeholders filled: `{url}` and the rest in text, and `"{args}"` (a list) whole. */
export function fill(value: unknown, values: EntryValues): unknown {
  if (Array.isArray(value)) return value.map((v) => fill(v, values));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, values)]));
  }
  if (typeof value !== "string") return value;
  if (value === "{args}") return [...values.args];
  let text = value;
  for (const [name, given] of Object.entries(values)) if (typeof given === "string") text = text.replaceAll(`{${name}}`, given);
  return text;
}

export function entry(template: Record<string, unknown>, values: EntryValues): Record<string, unknown> {
  const filled = fill(template, values) as Record<string, unknown>;
  if (values.key === null) return Object.fromEntries(Object.entries(filled).filter(([k]) => !KEY_FIELDS.has(k)));
  if ("command" in filled && values.env) filled.env = { ...values.env }; // a bridge, its key not in this CLI's store
  return filled;
}

// --- writing -------------------------------------------------------------------------------------------------------

export type Status = "added" | "updated" | "unchanged" | "not_found" | "by_hand" | "failed" | "would_add" | "would_update";

export interface Result {
  key: string;
  label: string;
  status: Status;
  sign_in: string;
  path?: string;
  note?: string;
  steps?: string[];
}

function at(held: unknown, path: readonly string[]): unknown {
  let node = held;
  for (const part of path) node = node !== null && typeof node === "object" && !Array.isArray(node) ? (node as Record<string, unknown>)[part] : undefined;
  return node;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Where in the file the entry goes and what it is: a JSON client's newer shape (`alt`) where the file holds it. */
function place(client: McpClient, text: string, values: EntryValues): [string[], Record<string, unknown>] {
  if (client.alt && text.trim()) {
    const held = at(readJson(text), client.alt.at);
    if (isObject(held) && !("type" in held) && !("url" in held)) return [[...client.alt.at], entry(client.alt.entry, values)];
  }
  return [[...client.at!], entry(client.entry!, values)];
}

function edited(client: McpClient, text: string, path: string[], wanted: Record<string, unknown>): [string, boolean] {
  if (client.format === "json") return setJson(text, path, SERVER, wanted);
  if (client.format === "toml") return setToml(text, [...path, SERVER], wanted);
  return setYaml(text, path[0]!, SERVER, wanted);
}

/** Whether the file has a `noclick` server already. */
function heldEntry(client: McpClient, text: string, path: string[]): boolean {
  if (!text.trim()) return false;
  if (client.format === "toml") return text.split(/\r\n|\r|\n/).some((line) => tableName(line) === [...path, SERVER].join("."));
  if (client.format === "yaml") return new RegExp(`^[ \\t]+${SERVER}\\s*:`, "m").test(text);
  const held = at(readJson(text), path);
  return isObject(held) && SERVER in held;
}

/** `text` into `path` whole (written beside it, then moved over it), the file keeping its mode, or only you reading it
 *  once it holds a key; through a link, the file it links to. */
export function writePrivate(path: string, text: string, secret: boolean): void {
  const real = existsSync(path) ? realpathSync(path) : path;
  mkdirSync(dirname(real), { recursive: true });
  let mode = existsSync(real) ? statSync(real).mode & 0o777 : 0o600;
  if (secret) mode &= 0o700;
  const temporary = `${real}.noclick-new`;
  writeFileSync(temporary, text, { mode });
  renameSync(temporary, real);
  chmodSync(real, mode);
}

function ran(command: string, args: string[], key: string | null): void {
  const done = host.run(command, args);
  if (done === null) throw new Error(`${command} isn't there to run`);
  if (done.status !== 0) {
    const said = (done.stderr || done.stdout).trim().split(/\r?\n/);
    const last = said[said.length - 1] || `exit ${done.status}`;
    throw new Error(`${command.split(/[\\/]/).pop()} ${args.slice(0, 2).join(" ")} failed: ${key ? last.replaceAll(key, "***") : last}`);
  }
}

/** Through the client's own command (`claude mcp`, which edits its file under its own lock while Claude Code runs):
 *  the status, or null where the command isn't on PATH. */
function through(client: McpClient, path: string, wanted: Record<string, unknown>, values: EntryValues, dryRun: boolean): Status | null {
  const command = onPath(client.via!);
  if (!command) return null;
  const current = at(existsSync(path) ? readJson(readFileSync(path, "utf8")) : {}, [...client.at!, SERVER]);
  if (current !== undefined && same(current, wanted)) return "unchanged";
  if (dryRun) return current === undefined ? "would_add" : "would_update";
  if (current !== undefined) ran(command, ["mcp", "remove", SERVER, "--scope", "user"], values.key);
  ran(command, ["mcp", "add-json", SERVER, JSON.stringify(wanted), "--scope", "user"], values.key);
  return current === undefined ? "added" : "updated";
}

/** Set NoClick up in `client`: its entry written (or found right already) in its config file. */
export function install(client: McpClient, values: EntryValues, dryRun: boolean): Result {
  const result: Result = { key: client.key, label: client.label, status: "failed", sign_in: client.sign_in };
  const byHand = client.sign_in === "ui" ? client.steps
    : values.key === null && client.sign_in === "bridge" ? client.oauth_steps : undefined;
  if (byHand) return { ...result, status: "by_hand", steps: byHand.map((step) => fill(step, values) as string) };
  const path = configPath(client);
  if (path === null) return { ...result, note: "NoClick knows no config file for it on this system" };
  result.path = shown(path);
  let text: string;
  let changed: boolean;
  let had: boolean;
  let wanted: Record<string, unknown>;
  try {
    const held = existsSync(path) ? readFileSync(path, "utf8") : "";
    const [where, value] = place(client, held, values);
    wanted = value;
    if (client.via) {
      const status = through(client, path, wanted, values, dryRun);
      if (status !== null) return { ...result, status, note: `through ${client.via} mcp` };
    }
    [text, changed] = edited(client, held, where, wanted);
    had = heldEntry(client, held, where);
  } catch (err) {
    if (err instanceof Unreadable || err instanceof SyntaxError) return { ...result, note: `its config was left as it was: ${err.message}` };
    return { ...result, note: (err as Error).message };
  }
  if (!changed) return { ...result, status: "unchanged" };
  if (dryRun) return { ...result, status: had ? "would_update" : "would_add" };
  try {
    writePrivate(path, text, Boolean(values.key) && JSON.stringify(wanted).includes(values.key!));
  } catch (err) {
    return { ...result, note: (err as Error).message };
  }
  return { ...result, status: had ? "updated" : "added" };
}
