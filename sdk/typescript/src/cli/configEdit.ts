/**
 * Editing an MCP client's own config file in place, as the Python CLI's `noclick/_cli/config_edit.py` does (both are
 * held to `python/tests/fixtures/config_edit_cases.json`): one server's entry set (added, or replaced where it's
 * there), and every other byte of the file as it was, comments, order, spacing and line endings included. A file it
 * can't read as its format is left alone (`Unreadable`), never rewritten.
 *
 * - JSON, with comments and trailing commas as JSONC allows them: `setJson`, the entry at a path of object keys.
 * - TOML (Codex): `setToml`, the entry as its own `[table]`.
 * - YAML (Hermes, Goose): `setYaml`, the entry under a top-level block mapping, in block style.
 */

/** The file isn't the format it should be, or holds the entry's place as something else: it's left as it is. */
export class Unreadable extends Error {}

// --- JSON (and JSONC) ----------------------------------------------------------------------------------------------

interface Node {
  kind: "object" | "array" | "scalar";
  start: number;
  /** One past its last character. */
  end: number;
  /** An object's members: [key, the key's start, the value]. */
  members: [string, number, Node][];
}

const SPACE = new Set([" ", "\t", "\r", "\n", "﻿"]);

class Reader {
  at = 0;
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }

  skip(): void {
    const text = this.text;
    while (this.at < text.length) {
      if (SPACE.has(text[this.at]!)) this.at += 1;
      else if (text.startsWith("//", this.at)) {
        const end = text.indexOf("\n", this.at);
        this.at = end < 0 ? text.length : end + 1;
      } else if (text.startsWith("/*", this.at)) {
        const end = text.indexOf("*/", this.at + 2);
        if (end < 0) throw new Unreadable("a comment that never ends");
        this.at = end + 2;
      } else return;
    }
  }

  string(): string {
    const start = this.at;
    this.at += 1;
    while (this.at < this.text.length) {
      const char = this.text[this.at]!;
      if (char === "\\") {
        this.at += 2;
        continue;
      }
      this.at += 1;
      if (char === '"') return JSON.parse(this.text.slice(start, this.at)) as string;
    }
    throw new Unreadable("a string that never ends");
  }

  value(): Node {
    this.skip();
    if (this.at >= this.text.length) throw new Unreadable("it ends where a value should be");
    const start = this.at;
    const char = this.text[this.at];
    if (char === "{") return this.object(start);
    if (char === "[") return this.array(start);
    if (char === '"') {
      this.string();
      return { kind: "scalar", start, end: this.at, members: [] };
    }
    const found = /^(?:-?[0-9.eE+-]+|true|false|null)/.exec(this.text.slice(this.at));
    if (!found) throw new Unreadable(`something that isn't JSON at character ${this.at}`);
    this.at += found[0].length;
    return { kind: "scalar", start, end: this.at, members: [] };
  }

  private object(start: number): Node {
    const node: Node = { kind: "object", start, end: start, members: [] };
    this.at += 1;
    for (;;) {
      this.skip();
      if (this.at >= this.text.length) throw new Unreadable("an object that never closes");
      if (this.text[this.at] === "}") {
        this.at += 1;
        node.end = this.at;
        return node;
      }
      if (this.text[this.at] !== '"') throw new Unreadable(`a key that isn't a string at character ${this.at}`);
      const keyAt = this.at;
      const key = this.string();
      this.skip();
      if (this.text[this.at] !== ":") throw new Unreadable(`no colon after the key '${key}'`);
      this.at += 1;
      node.members.push([key, keyAt, this.value()]);
      this.skip();
      if (this.text[this.at] === ",") this.at += 1;
    }
  }

  private array(start: number): Node {
    this.at += 1;
    for (;;) {
      this.skip();
      if (this.at >= this.text.length) throw new Unreadable("a list that never closes");
      if (this.text[this.at] === "]") {
        this.at += 1;
        return { kind: "array", start, end: this.at, members: [] };
      }
      this.value();
      this.skip();
      if (this.text[this.at] === ",") this.at += 1;
    }
  }
}

function parse(text: string): Node {
  const reader = new Reader(text);
  const root = reader.value();
  reader.skip();
  if (reader.at !== text.length) throw new Unreadable(`more after the JSON, at character ${reader.at}`);
  return root;
}

/** The file's value, comments and trailing commas read past (what a client reads). */
export function readJson(text: string): unknown {
  if (!text.trim()) return {};
  parse(text);
  return JSON.parse(strip(text));
}

/** `text` (read already) with its comments and trailing commas taken out, strings untouched. */
function strip(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const char = text[i]!;
    if (char === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
      out += text.slice(i, end + 1);
      i = end + 1;
    } else if (text.startsWith("//", i)) {
      const end = text.indexOf("\n", i);
      i = end < 0 ? text.length : end;
    } else if (text.startsWith("/*", i)) {
      i = text.indexOf("*/", i + 2) + 2;
    } else {
      if (char === ",") {
        const ahead = new Reader(text);
        ahead.at = i + 1;
        ahead.skip();
        if (text[ahead.at] === "}" || text[ahead.at] === "]") {
          i += 1;
          continue;
        }
      }
      out += char;
      i += 1;
    }
  }
  return out.replace(/^﻿/, "");
}

/** The file's own line ending, which what's added keeps. */
function newlineOf(text: string): string {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

/** The whitespace a line starts with, for the line holding `at`. */
function indentAt(text: string, at: number): string {
  const line = text.lastIndexOf("\n", at - 1) + 1;
  return /^[ \t]*/.exec(text.slice(line))![0];
}

function unitOf(text: string): string {
  const found = /\n([ \t]+)\S/.exec(text);
  return found?.[1] || "  ";
}

/** `value` as JSON, its lines after the first indented to sit at `indent`. */
function dumped(value: unknown, indent: string, unit: string, newline: string): string {
  return JSON.stringify(value, null, unit).replaceAll("\n", newline + indent);
}

/** `value` on one line as Python's `json.dumps` writes it: a space after each `:` and `,`. */
function compact(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(compact).join(", ")}]`;
  if (value !== null && typeof value === "object") {
    return `{${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${compact(v)}`).join(", ")}}`;
  }
  return JSON.stringify(value);
}

function oneLine(text: string, node: Node): boolean {
  return !text.slice(node.start, node.end).includes("\n");
}

/** Past a `//` comment that ends the line `at` is on, so what's added after it goes on a line of its own. */
function pastLineComment(text: string, at: number): number {
  const found = /^[ \t]*\/\/[^\n]*/.exec(text.slice(at));
  return found ? at + found[0].length : at;
}

function nest(path: readonly string[], key: string, value: unknown): unknown {
  let nested: unknown = { [key]: value };
  for (const part of [...path].reverse()) nested = { [part]: nested };
  return nested;
}

/** Whether two JSON values are equal, whatever order their keys are in. */
export function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
  }
  if (a !== null && b !== null && typeof a === "object" && typeof b === "object") {
    const [ka, kb] = [Object.keys(a), Object.keys(b)];
    return ka.length === kb.length
      && ka.every((k) => k in b && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return a === b;
}

/** `text` with the member `key` added at the end of the object `node`: on a line of its own, or after the last
 *  member where the object is all on one line. */
function insert(text: string, node: Node, key: string, value: unknown, unit: string): string {
  const newline = newlineOf(text);
  if (node.members.length) {
    const firstAt = node.members[0]![1];
    const last = node.members[node.members.length - 1]![2];
    const reader = new Reader(text);
    reader.at = last.end;
    reader.skip();
    const comma = text[reader.at] === "," ? reader.at : null;
    if (oneLine(text, node)) {
      const after = comma === null ? last.end : comma + 1;
      return text.slice(0, after) + `${comma === null ? "," : ""} ${JSON.stringify(key)}: ${compact(value)}`
        + text.slice(after);
    }
    const indent = indentAt(text, firstAt);
    const member = `${newline}${indent}${JSON.stringify(key)}: ${dumped(value, indent, unit, newline)}`;
    if (comma !== null) {
      const after = pastLineComment(text, comma + 1);
      return text.slice(0, after) + member + text.slice(after);
    }
    const after = pastLineComment(text, last.end);
    return text.slice(0, last.end) + "," + text.slice(last.end, after) + member + text.slice(after);
  }
  const close = node.end - 1;
  const outer = indentAt(text, node.start);
  const indent = outer + unit;
  const member = `${newline}${indent}${JSON.stringify(key)}: ${dumped(value, indent, unit, newline)}${newline}${outer}`;
  return text.slice(0, node.start + 1) + member + text.slice(close);
}

/** `text` with `value` as `key` in the object at `path` (made where it's missing), and whether that changed
 *  anything. */
export function setJson(text: string, path: readonly string[], key: string, value: unknown): [string, boolean] {
  if (!text.trim()) return [`${JSON.stringify(nest(path, key, value), null, 2)}\n`, true];
  const root = parse(text);
  if (root.kind !== "object") throw new Unreadable("it isn't a JSON object");
  const unit = unitOf(text);
  let node = root;
  let depth = 0;
  for (const part of path) {
    const found = node.members.find(([k]) => k === part)?.[2];
    if (!found) break;
    if (found.kind !== "object") throw new Unreadable(`its ${path.slice(0, depth + 1).join(".")} isn't an object`);
    [node, depth] = [found, depth + 1];
  }
  const rest = path.slice(depth);
  if (rest.length) return [insert(text, node, rest[0]!, nest(rest.slice(1), key, value), unit), true];
  for (const [k, keyAt, v] of node.members) {
    if (k !== key) continue;
    if (same(JSON.parse(strip(text.slice(v.start, v.end))), value)) return [text, false];
    const written = oneLine(text, node) ? compact(value) : dumped(value, indentAt(text, keyAt), unit, newlineOf(text));
    return [text.slice(0, v.start) + written + text.slice(v.end), true];
  }
  return [insert(text, node, key, value, unit), true];
}

// --- TOML ----------------------------------------------------------------------------------------------------------

const HEADER = /^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(#.*)?$/;

function tomlKey(part: string): string {
  return /^[A-Za-z0-9_-]+$/.test(part) ? part : JSON.stringify(part);
}

function tomlValue(value: unknown): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number" || typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(tomlValue).join(", ")}]`;
  if (value !== null && typeof value === "object") {
    return `{ ${Object.entries(value).map(([k, v]) => `${tomlKey(k)} = ${tomlValue(v)}`).join(", ")} }`;
  }
  throw new TypeError(`no TOML for ${String(value)}`);
}

/** A table header's name, its parts joined by dots with their quotes taken off; null for any other line. */
export function tableName(line: string): string | null {
  const found = HEADER.exec(line);
  if (!found) return null;
  return found[1]!.split(/\.(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((p) => p.trim().replace(/^"+|"+$/g, "")).join(".");
}

/** A table already written as a key (`mcp_servers = { ... }`, or dotted `mcp_servers.x = ...`) can't take a
 *  `[table]` of its own: TOML would refuse the file. */
function refuseInline(lines: readonly string[], table: readonly string[]): void {
  let current: string[] = [];
  for (const line of lines) {
    const name = tableName(line);
    if (name !== null) {
      current = name.split(".");
      continue;
    }
    const found = /^\s*([A-Za-z0-9_"-][^=]*?)\s*=/.exec(line);
    if (!found || prefixOf(table, current)) continue; // the table's own keys: replaced with it
    const full = [...current, ...found[1]!.split(".").map((p) => p.trim().replace(/^"+|"+$/g, ""))];
    if (prefixOf(full, table) || prefixOf(table, full)) {
      throw new Unreadable(`it writes ${full.join(".")} as a key, where NoClick would add a [${table.join(".")}] table`);
    }
  }
}

/** Whether `start` begins `whole` (each part equal). */
function prefixOf(start: readonly string[], whole: readonly string[]): boolean {
  return start.length <= whole.length && start.every((part, i) => whole[i] === part);
}

/** `text`'s lines, whatever ends them (the Python CLI splits the same way). */
function linesOf(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

function joined(lines: readonly string[], newline: string): string {
  return lines.join(newline) + newline;
}

function trimEnd(text: string): string {
  return text.replace(/[\r\n]+$/, "");
}

/** `text` with the table `table` (and any of its own sub-tables) holding exactly `value`, its other tables and lines
 *  as they were. */
export function setToml(text: string, table: readonly string[], value: Record<string, unknown>): [string, boolean] {
  const name = table.join(".");
  const newline = newlineOf(text);
  const block = [`[${table.map(tomlKey).join(".")}]`, ...Object.entries(value).map(([k, v]) => `${tomlKey(k)} = ${tomlValue(v)}`)];
  const lines = linesOf(text);
  refuseInline(lines, table);
  const start = lines.findIndex((line) => tableName(line) === name);
  if (start < 0) {
    if (lines.some((line) => (tableName(line) ?? "").startsWith(`${name}.`))) {
      throw new Unreadable(`it has [${name}.…] tables but no [${name}]`);
    }
    const head = trimEnd(text);
    return [(head ? head + newline + newline : "") + joined(block, newline), true];
  }
  let end = start + 1;
  while (end < lines.length) {
    const found = tableName(lines[end]!);
    if (found !== null && !found.startsWith(`${name}.`)) break;
    end += 1;
  }
  const kept = lines.slice(start, end);
  while (kept.length && !kept[kept.length - 1]!.trim()) kept.pop();
  if (kept.length === block.length && kept.every((line, i) => line === block[i])) return [text, false];
  const trailing = lines.slice(start + kept.length, end);
  return [joined([...lines.slice(0, start), ...block, ...trailing, ...lines.slice(end)], newline), true];
}

// --- YAML ----------------------------------------------------------------------------------------------------------

function yamlScalar(value: unknown): string {
  if (typeof value === "boolean") return value ? "true" : "false";
  return JSON.stringify(value); // a number, or a double-quoted YAML string
}

function yamlBlock(key: string, value: unknown, indent: string, unit: string): string[] {
  if (Array.isArray(value)) return [`${indent}${key}:`, ...value.map((v) => `${indent}${unit}- ${yamlScalar(v)}`)];
  if (value !== null && typeof value === "object") {
    return [`${indent}${key}:`, ...Object.entries(value).flatMap(([k, v]) => yamlBlock(k, v, indent + unit, unit))];
  }
  return [`${indent}${key}: ${yamlScalar(value)}`];
}

function topKey(line: string): string | null {
  const found = /^([A-Za-z0-9_.-]+|"[^"]+"|'[^']+')\s*:(.*)$/.exec(line);
  return found ? found[1]!.replace(/^["']+|["']+$/g, "") : null;
}

/** `text` with `key` holding `value` under the top-level block mapping `mapping` (made where it's missing), in block
 *  style; its other entries and lines as they were. */
export function setYaml(text: string, mapping: string, key: string, value: Record<string, unknown>): [string, boolean] {
  const lines = linesOf(text);
  const newline = newlineOf(text);
  const top = lines.findIndex((line) => topKey(line) === mapping);
  if (top < 0) {
    const head = trimEnd(text);
    return [(head ? head + newline + newline : "") + joined([`${mapping}:`, ...yamlBlock(key, value, "  ", "  ")], newline), true];
  }
  const inline = lines[top]!.split(":").slice(1).join(":").split("#")[0]!.trim();
  if (inline !== "" && inline !== "{}") throw new Unreadable(`its ${mapping} is written inline`);
  const heading = inline ? lines[top]!.replace(/\{\s*\}/, "").trimEnd() : lines[top]!; // {} becomes a block
  let end = top + 1;
  while (end < lines.length && (!lines[end]!.trim() || /^[ \t]/.test(lines[end]!) || lines[end]!.trimStart().startsWith("#"))) {
    end += 1;
  }
  while (end > top + 1 && !lines[end - 1]!.trim()) end -= 1;
  const children: number[] = [];
  for (let i = top + 1; i < end; i += 1) {
    if (lines[i]!.trim() && !lines[i]!.trimStart().startsWith("#")) children.push(i);
  }
  const indent = children.length ? /^[ \t]*/.exec(lines[children[0]!]!)![0] : "  ";
  const block = yamlBlock(key, value, indent, indent);
  const mine = children.find((i) => lines[i]!.startsWith(indent) && !/\s/.test(lines[i]![indent.length] ?? " ")
    && topKey(lines[i]!.slice(indent.length)) === key);
  if (mine === undefined) {
    return [joined([...lines.slice(0, top), heading, ...lines.slice(top + 1, end), ...block, ...lines.slice(end)], newline), true];
  }
  let stop = mine + 1;
  while (stop < end && (!lines[stop]!.trim() || lines[stop]!.startsWith(`${indent} `) || lines[stop]!.startsWith(`${indent}\t`))) {
    stop += 1;
  }
  while (stop > mine + 1 && !lines[stop - 1]!.trim()) stop -= 1;
  const held = lines.slice(mine, stop);
  if (held.length === block.length && held.every((line, i) => line === block[i])) return [text, false];
  return [joined([...lines.slice(0, mine), ...block, ...lines.slice(stop)], newline), true];
}
