/**
 * Connect and run, as the Python CLI's `noclick/_cli/parts/connect.py` does: `noclick connect <app>` (a person connects
 * their account in the browser, which the command opens and waits on) and `noclick run <app>.<operation> --argument
 * value` (one operation of a connected app, no MCP needed; `noclick run <app>` lists what it can do).
 */

import { readFileSync } from "node:fs";

import { Connection, type IntegrationOperation, run as runRef } from "../../connection.ts";
import { InvalidRequest, NeedsConnection, NotFound, OperationExpired, OperationTimeout } from "../../errors.ts";
import { asUser } from "../../scope.ts";
import type { JsonObject } from "../../object.ts";
import { UsageError, type Values } from "../args.ts";
import { openInBrowser } from "../browser.ts";
import { OK, WAITING, WaitingOnPerson } from "../exits.ts";
import { type Io, answer as printAnswer, printJson, withRun } from "../output.ts";
import { num, on, str, table } from "./kit.ts";

/** How long connect waits on the person by default: long enough to sign in, short of an agent's shell timing out. */
const CONNECT_WAIT_S = 300;
/** Global flags that must come before the command's own words. */
const BEFORE = ["--profile", "--color"];

// --- connect ---------------------------------------------------------------------------------------------------

const refOf = (c: Connection) => (c.origin === "api" ? c.name : c.id);
const said = (c: Connection) => `${c.integration}${c.account ? ` as ${c.account}` : ""} (connection ${refOf(c)})`;

async function connectedAlready(app: string, name: string | undefined): Promise<Connection | null> {
  if (name) {
    let found: Connection;
    try {
      found = await Connection.get(name);
    } catch (err) {
      if (err instanceof NotFound) return null;
      throw err;
    }
    if (found.integration !== app) {
      throw new InvalidRequest(`The connection '${name}' is ${found.integration}, not ${app}.`,
        { nextStep: `Name another: noclick connect ${app} --name ${app}-2` });
    }
    return found.connected ? found : null;
  }
  return (await Connection.list({ integration: app })).find((c) => c.connected) ?? null;
}

const checkCommand = (app: string, name: string | undefined) => `noclick connect ${app}${name ? ` --name ${name}` : ""} --check`;

/** What `--json` prints: the app, the connection (its ref, to run through, and its id), where it stands, the link and
 *  how to check it later. */
function state(app: string, name: string | undefined, c: Connection, url: string | null, opened: boolean) {
  return {
    app, connection: refOf(c), id: c.id, status: c.status, account: c.account, connect_url: url, opened,
    check: checkCommand(app, name),
  };
}

function connected(io: Io, app: string, name: string | undefined, c: Connection, url: string | null, opened: boolean,
  json: boolean, already: boolean): number {
  if (json) {
    printJson(io, state(app, name, c, url, opened));
    return OK;
  }
  io.err(already ? `Connected already: ${said(c)}. Another account: noclick connect ${app} --name ${app}-2` : `Connected ${said(c)}.`);
  io.err(`Run its operations: noclick run ${refOf(c)}.<operation> (list them: noclick run ${refOf(c)})`);
  io.out(refOf(c));
  return OK;
}

/** Where the connection stands, opening and waiting on nothing: exit 0 once it's connected, else 3 with its link. */
async function check(io: Io, app: string, name: string | undefined, json: boolean): Promise<number> {
  let c: Connection;
  try {
    c = await Connection.get(name ?? app);
  } catch (err) {
    if (err instanceof NotFound) {
      throw withRun(new NotFound(`No ${app} connection has been started here.`, { nextStep: `Start one: noclick connect ${app}` }),
        [`noclick connect ${app}`]);
    }
    throw err;
  }
  if (c.connected) return connected(io, app, name, c, null, false, json, true);
  const url = c.connectUrl;
  if (json) printJson(io, state(app, name, c, url, false));
  else if (url) {
    io.out(`Not connected yet. Connect ${app}: open this link, or send it to the person who owns the account.`);
    io.out(url);
  } else io.out(`Not connected yet, and its link lapsed: make a new one with noclick connect ${app}.`);
  return WAITING;
}

export async function connect(values: Values, io: Io): Promise<number> {
  const app = String(values.app).trim().toLowerCase();
  const name = str(values, "name");
  const json = on(values, "json");
  const already = await connectedAlready(app, name);
  if (already) return connected(io, app, name, already, null, false, json, true);
  if (on(values, "check")) return await check(io, app, name, json);
  const label = (await Connection.integrationInfo(app)).label || app;
  const reason = str(values, "reason");
  const connection = await Connection.create(name ?? app, { integration: app, reason, allowExisting: true });
  const url = connection.connectUrl ?? (await connection.connectLink({ reason })).url;
  // The link first, whatever happens next: the agent running this may be on a machine no person sees, and passes it
  // on through a channel it has.
  for (const line of [`Connect ${label}: open this link here, or send it to the person who owns the ${label} account.`, url]) {
    if (json) io.err(line);
    else io.out(line);
  }
  const noBrowser = on(values, "no_browser");
  const opened = !noBrowser && openInBrowser(url);
  io.err(opened ? "Opened it in your browser." : noBrowser ? "No browser opened here."
    : "No browser opened: this machine has no desktop. Send the link to the person who owns the account.");
  if (on(values, "no_wait")) {
    if (json) printJson(io, state(app, name, connection, url, opened));
    else io.err(`Check later: ${checkCommand(app, name)}`);
    return OK;
  }
  const timeout = num(values, "timeout") ?? CONNECT_WAIT_S;
  io.err(`Waiting for the account (up to ${timeout}s; check later with ${checkCommand(app, name)})...`);
  try {
    await connection.wait({ timeoutS: timeout });
  } catch (err) {
    if (err instanceof OperationTimeout) {
      throw withRun(new WaitingOnPerson(`Still waiting for someone to connect ${label} at the link.`, {
        link: url, nextStep: `Once it's connected: ${checkCommand(app, name)}`,
      }), [checkCommand(app, name)]);
    }
    if (err instanceof OperationExpired) {
      throw withRun(new WaitingOnPerson(`The link to connect ${label} lapsed before anyone used it.`, {
        link: null, nextStep: `Make a new one: noclick connect ${app}`,
      }), [`noclick connect ${app}`]);
    }
    throw err;
  }
  return connected(io, app, name, connection, url, opened, json, false);
}

// --- run -------------------------------------------------------------------------------------------------------

interface Mine { json?: boolean; describe?: boolean; data?: string; connection?: string; user?: string }

/** The command line's own flags among the words after the operation, and the operation's. */
export function split(words: string[]): { mine: Mine; theirs: string[] } {
  const mine: Mine = {};
  const theirs: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const at = word.indexOf("=");
    const flag = at < 0 ? word : word.slice(0, at);
    let inline = at < 0 ? undefined : word.slice(at + 1);
    if (BEFORE.includes(flag)) {
      throw new UsageError(`${flag} goes before the command: noclick ${flag} <value> run ...`,
        `Move ${flag} to the start of the command line.`);
    }
    if (flag === "--json" || flag === "--describe") mine[flag.slice(2) as "json" | "describe"] = true;
    else if (flag === "--data" || flag === "--connection" || flag === "--user") {
      if (!inline) {
        inline = words[++i];
        if (inline === undefined) throw new UsageError(`${flag} takes a value.`);
      }
      mine[flag.slice(2) as "data" | "connection" | "user"] = inline;
    } else theirs.push(word);
  }
  return { mine, theirs };
}

type Schema = Record<string, unknown>;

/** The JSON types an argument's schema allows (`null` aside), through `anyOf`/`oneOf` and `$ref`. */
function types(schema: Schema, defs: Record<string, Schema>): string[] {
  if (typeof schema.$ref === "string") {
    const found = types(defs[schema.$ref.split("/").pop()!] ?? {}, defs);
    return found.length ? found : ["object"];
  }
  const kinds: string[] = Array.isArray(schema.type) ? [...schema.type as string[]] : typeof schema.type === "string" ? [schema.type] : [];
  for (const key of ["anyOf", "oneOf", "allOf"]) {
    for (const each of (schema[key] as Schema[] | undefined) ?? []) kinds.push(...types(each, defs));
  }
  if (!kinds.length && Array.isArray(schema.enum)) kinds.push("string");
  return [...new Set(kinds)].filter((k) => k && k !== "null");
}

function itemSchema(schema: Schema, defs: Record<string, Schema>): Schema {
  for (const each of [schema, ...((schema.anyOf as Schema[] | undefined) ?? []), ...((schema.oneOf as Schema[] | undefined) ?? [])]) {
    if (each.items && typeof each.items === "object") return each.items as Schema;
    if (typeof each.$ref === "string") {
      const found = itemSchema(defs[each.$ref.split("/").pop()!] ?? {}, defs);
      if (Object.keys(found).length) return found;
    }
  }
  return {};
}

/** `raw` as the type the argument takes: a number, a yes or no, JSON for an object, else the text as it is. */
function scalar(raw: string, kinds: string[], name: string): unknown {
  const has = (k: string) => kinds.includes(k);
  if (has("string") && !["integer", "number", "boolean", "object"].some(has)) return raw;
  if (has("boolean") && ["true", "false", "yes", "no", "1", "0"].includes(raw.toLowerCase())) return ["true", "yes", "1"].includes(raw.toLowerCase());
  if (has("integer") || has("number")) {
    const value = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(value)) return value;
  }
  if (has("object") || !kinds.length) {
    try {
      return JSON.parse(raw);
    } catch {
      if (has("object")) throw new UsageError(`--${name} takes a JSON object, like '{"key": "value"}'.`);
    }
  }
  if (has("string") || !kinds.length) return raw;
  throw new UsageError(`--${name} takes ${kinds.join(" or ")}, not '${raw}'.`);
}

function value(schema: Schema, defs: Record<string, Schema>, raw: string | null, had: unknown, name: string): unknown {
  const kinds = types(schema, defs);
  if (raw === null) {
    if (kinds.includes("boolean")) return true;
    throw new UsageError(`--${name} takes a value.`);
  }
  if (kinds.includes("array")) {
    let given: unknown = null;
    try {
      given = JSON.parse(raw);
    } catch {
      given = null;
    }
    if (Array.isArray(given)) return given;
    const itemKinds = types(itemSchema(schema, defs), defs);
    return [...(Array.isArray(had) ? had : []), scalar(raw, itemKinds.length ? itemKinds : ["string"], name)];
  }
  return scalar(raw, kinds, name);
}

/** `--name value`, `--name=value`, `name=value` and `--flag` alone, as [name, value or null]. */
function pairs(words: string[]): [string, string | null][] {
  const found: [string, string | null][] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    if (word.startsWith("--") && word.length > 2) {
      const at = word.indexOf("=");
      if (at >= 0) found.push([word.slice(2, at), word.slice(at + 1)]);
      else if (i + 1 < words.length && !words[i + 1]!.startsWith("--")) found.push([word.slice(2), words[++i]!]);
      else found.push([word.slice(2), null]);
    } else if (word.includes("=") && !word.startsWith("-")) {
      found.push([word.slice(0, word.indexOf("=")), word.slice(word.indexOf("=") + 1)]);
    } else {
      throw new UsageError(`'${word}' isn't an argument: give each as --name value (or name=value).`,
        "Its arguments: noclick run <app>.<operation> --describe");
    }
  }
  return found;
}

function readData(text: string | undefined): JsonObject {
  if (text === undefined) return {};
  const source = text === "-" ? readFileSync(0, "utf8") : text.startsWith("@") ? readFileSync(text.slice(1), "utf8") : text;
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw new UsageError("--data takes a JSON object: JSON, @file or - for stdin.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new UsageError("--data takes a JSON object of the operation's arguments.");
  return data as JsonObject;
}

/** The operation's arguments: `data` (`--data`), then each `--name value` as the type its schema says. */
export function argumentsOf(ref: string, op: IntegrationOperation, data: JsonObject, words: string[]): JsonObject {
  const schema = (op.parameters ?? {}) as Schema;
  const props = (schema.properties ?? {}) as Record<string, Schema>;
  const defs = (schema.$defs ?? schema.definitions ?? {}) as Record<string, Schema>;
  const given: JsonObject = { ...data };
  for (const [name, raw] of pairs(words)) {
    const key = name in props ? name : name.replace(/-/g, "_");
    if (!(key in props)) {
      const shown = Object.keys(props).map((p) => `--${p}`).join(", ") || "none";
      throw withRun(new UsageError(`${ref} takes no argument --${name}. Its arguments: ${shown}.`,
        `See them with: noclick run ${ref} --describe`), [`noclick run ${ref} --describe`]);
    }
    given[key] = value(props[key]!, defs, raw, given[key], key) as JsonObject[string];
  }
  const missing = ((schema.required as string[] | undefined) ?? []).filter((r) => !(r in given));
  if (missing.length) {
    throw withRun(new UsageError(`${ref} needs ${missing.map((m) => `--${m}`).join(", ")}.`,
      `See its arguments with: noclick run ${ref} --describe`), [`noclick run ${ref} --describe`]);
  }
  return given;
}

/** The connection `name.operation` runs through: `--connection`'s, else the app's one connected account, else a
 *  connection called `name`; null when it's an app with nothing connected (what needs no account runs on NoClick's
 *  key). */
async function connectionFor(name: string, chosen: string | undefined): Promise<Connection | null> {
  if (chosen) return await Connection.get(chosen);
  try {
    return await Connection.forApp(name);
  } catch (err) {
    if (err instanceof InvalidRequest) {
      const refs = (err.details.connections as string[] | undefined) ?? [];
      throw withRun(new InvalidRequest(err.message, { nextStep: "Pick one with --connection <name>.", details: err.details }),
        refs.map((r) => `noclick run ${name}.<operation> --connection ${r}`));
    }
    if (!(err instanceof NeedsConnection)) throw err;
  }
  try {
    return await Connection.get(name);
  } catch (err) {
    if (err instanceof NotFound) return null;
    throw err;
  }
}

/** What reads the app's catalog: the connection, else the app by name (nothing is loaded or created). */
const catalogOf = (name: string, connection: Connection | null) => connection ?? Connection.fromName(name, { integration: name });

async function listOperations(io: Io, name: string, words: string[], json: boolean): Promise<number> {
  const ops = await catalogOf(name, null).operations({ search: words.join(" ") || undefined });
  if (json) {
    printJson(io, ops.map((o) => o.raw));
    return OK;
  }
  table(io, ["OPERATION", "NEEDS ACCOUNT", "WHAT IT DOES"],
    ops.map((o) => [o.name, o.needsAccount, (o.description ?? "").split("\n")[0]!.slice(0, 90)]),
    words.length ? `No ${name} operation matches '${words.join(" ")}'.` : `${name} has no operations.`);
  if (ops.length) {
    io.err(`Run one: noclick run ${name}.${ops[0]!.name} --<argument> <value>. Its arguments: noclick run ${name}.${ops[0]!.name} --describe`);
  }
  return OK;
}

function describe(io: Io, ref: string, op: IntegrationOperation, json: boolean): number {
  if (json) {
    printJson(io, op.raw);
    return OK;
  }
  const schema = (op.parameters ?? {}) as Schema;
  const props = (schema.properties ?? {}) as Record<string, Schema>;
  const defs = (schema.$defs ?? {}) as Record<string, Schema>;
  const required = new Set((schema.required as string[] | undefined) ?? []);
  if (op.description) io.out(op.description.trim());
  table(io, ["ARGUMENT", "TYPE", "REQUIRED", "ABOUT"],
    Object.entries(props).map(([p, s]) => [`--${p}`, types(s, defs).join("/") || "any", required.has(p), String(s.description ?? "").slice(0, 80)]),
    "It takes no arguments.");
  const example = Object.keys(props).filter((p) => required.has(p)).map((p) => `--${p} <${types(props[p]!, defs).join("/") || "value"}>`).join(" ");
  io.err(`Run it: noclick run ${ref} ${example}`.trimEnd() + " (or --data '{...}' with them as JSON)");
  return OK;
}

export async function runOperation(values: Values, io: Io): Promise<number> {
  const { mine, theirs } = split((values.rest as string[] | undefined) ?? []);
  const go = () => run(values, mine, theirs, io);
  return mine.user ? await asUser(mine.user, go) : await go();
}

async function run(values: Values, mine: Mine, theirs: string[], io: Io): Promise<number> {
  const json = on(values, "json") || Boolean(mine.json);
  const ref = String(values.ref).trim();
  const dot = ref.indexOf(".");
  const [name, operation] = dot < 0 ? [ref, ""] : [ref.slice(0, dot), ref.slice(dot + 1)];
  if (!operation) return await listOperations(io, name, theirs, json);
  const connection = await connectionFor(name, mine.connection ?? str(values, "connection"));
  let op: IntegrationOperation;
  try {
    op = await catalogOf(name, connection).operation(operation);
  } catch (err) {
    if (err instanceof NotFound) throw withRun(new NotFound(err.message, { nextStep: `List what it can do: noclick run ${name}` }), [`noclick run ${name}`]);
    throw err;
  }
  if (mine.describe || on(values, "describe")) return describe(io, ref, op, json);
  const given = argumentsOf(ref, op, readData(mine.data ?? str(values, "data")), theirs);
  let result: unknown;
  if (connection) result = await connection.run(operation, given);
  else if (op.needsAccount) {
    throw withRun(new NeedsConnection(`${ref} needs a connected ${name} account, and none is connected here.`, {
      nextStep: `Connect one: noclick connect ${name}`, details: { integration: name },
    }), [`noclick connect ${name}`]);
  } else result = await runRef(`${name}.${operation}`, given);
  printAnswer(io, result, { json });
  return OK;
}
