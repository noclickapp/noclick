"""Editing an MCP client's own config file in place: one server's entry set (added, or replaced where it's there), and
every other byte of the file as it was, comments, order and spacing included. ``noclick mcp`` writes these; a file it
can't read as its format is left alone and said so, never rewritten.

- JSON, with comments and trailing commas as JSONC allows them (VS Code's and Zed's settings, Claude's and Cursor's
  configs): ``set_json``, the entry at a path of object keys.
- TOML (Codex): ``set_toml``, the entry as its own ``[table]``.
- YAML (Hermes): ``set_yaml``, the entry under a top-level block mapping, in block style.

The npm CLI's ``cli/configEdit.ts`` edits the same way, held to these by the same cases."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Tuple


class Unreadable(ValueError):
    """The file isn't the format it should be, or holds the entry's place as something else: it's left as it is."""


# --- JSON (and JSONC) ----------------------------------------------------------------------------------------------


@dataclass
class _Node:
    kind: str  # object, array or scalar
    start: int
    end: int  # one past its last character
    # An object's members: (key, the key's start, the value).
    members: List[Tuple[str, int, "_Node"]] = field(default_factory=list)


class _Reader:
    def __init__(self, text: str) -> None:
        self.text = text
        self.at = 0

    def skip(self) -> None:
        """Past whitespace and comments."""
        text = self.text
        while self.at < len(text):
            char = text[self.at]
            if char in " \t\r\n﻿":
                self.at += 1
            elif text.startswith("//", self.at):
                end = text.find("\n", self.at)
                self.at = len(text) if end < 0 else end + 1
            elif text.startswith("/*", self.at):
                end = text.find("*/", self.at + 2)
                if end < 0:
                    raise Unreadable("a comment that never ends")
                self.at = end + 2
            else:
                return

    def string(self) -> str:
        start = self.at
        self.at += 1
        while self.at < len(self.text):
            char = self.text[self.at]
            if char == "\\":
                self.at += 2
                continue
            self.at += 1
            if char == '"':
                return json.loads(self.text[start:self.at])
        raise Unreadable("a string that never ends")

    def value(self) -> _Node:
        self.skip()
        if self.at >= len(self.text):
            raise Unreadable("it ends where a value should be")
        start, char = self.at, self.text[self.at]
        if char == "{":
            return self._object(start)
        if char == "[":
            return self._array(start)
        if char == '"':
            self.string()
            return _Node("scalar", start, self.at)
        found = re.compile(r"-?[0-9.eE+-]+|true|false|null").match(self.text, self.at)
        if not found:
            raise Unreadable(f"something that isn't JSON at character {self.at}")
        self.at = found.end()
        return _Node("scalar", start, self.at)

    def _object(self, start: int) -> _Node:
        node = _Node("object", start, start)
        self.at += 1
        while True:
            self.skip()
            if self.at >= len(self.text):
                raise Unreadable("an object that never closes")
            if self.text[self.at] == "}":
                self.at += 1
                node.end = self.at
                return node
            if self.text[self.at] != '"':
                raise Unreadable(f"a key that isn't a string at character {self.at}")
            key_at = self.at
            key = self.string()
            self.skip()
            if self.text[self.at:self.at + 1] != ":":
                raise Unreadable(f"no colon after the key {key!r}")
            self.at += 1
            node.members.append((key, key_at, self.value()))
            self.skip()
            if self.text[self.at:self.at + 1] == ",":
                self.at += 1

    def _array(self, start: int) -> _Node:
        self.at += 1
        while True:
            self.skip()
            if self.at >= len(self.text):
                raise Unreadable("a list that never closes")
            if self.text[self.at] == "]":
                self.at += 1
                return _Node("array", start, self.at)
            self.value()
            self.skip()
            if self.text[self.at:self.at + 1] == ",":
                self.at += 1


def _parse(text: str) -> _Node:
    reader = _Reader(text)
    root = reader.value()
    reader.skip()
    if reader.at != len(text):
        raise Unreadable(f"more after the JSON, at character {reader.at}")
    return root


def read_json(text: str) -> Any:
    """The file's value, comments and trailing commas read past (what a client reads)."""
    if not text.strip():
        return {}
    _parse(text)
    stripped = _strip(text)
    return json.loads(stripped)


def _strip(text: str) -> str:
    """``text`` (read already) with its comments and trailing commas taken out, strings untouched."""
    out: List[str] = []
    i = 0
    while i < len(text):
        char = text[i]
        if char == '"':
            end = i + 1
            while end < len(text) and text[end] != '"':
                end += 2 if text[end] == "\\" else 1
            out.append(text[i:end + 1])
            i = end + 1
        elif text.startswith("//", i):
            end = text.find("\n", i)
            i = len(text) if end < 0 else end
        elif text.startswith("/*", i):
            i = text.find("*/", i + 2) + 2
        else:
            if char == ",":
                ahead = _Reader(text)
                ahead.at = i + 1
                ahead.skip()
                if text[ahead.at:ahead.at + 1] in ("}", "]"):  # a trailing comma
                    i += 1
                    continue
            out.append(char)
            i += 1
    return "".join(out).lstrip("﻿")


def _newline(text: str) -> str:
    """The file's own line ending, which what's added keeps."""
    return "\r\n" if "\r\n" in text else "\n"


def _indent_at(text: str, at: int) -> str:
    """The whitespace a line starts with, for the line holding ``at``."""
    line = text.rfind("\n", 0, at) + 1
    return re.match(r"[ \t]*", text[line:]).group(0)  # type: ignore[union-attr]


def _unit(text: str) -> str:
    found = re.search(r"\n([ \t]+)\S", text)
    return found.group(1) if found and found.group(1) else "  "


def _dumped(value: Any, indent: str, unit: str, newline: str) -> str:
    """``value`` as JSON, its lines after the first indented to sit at ``indent``."""
    return json.dumps(value, indent=unit, ensure_ascii=False).replace("\n", newline + indent)


def set_json(text: str, path: Sequence[str], key: str, value: Any) -> Tuple[str, bool]:
    """``text`` with ``value`` as ``key`` in the object at ``path`` (made where it's missing), and whether that
    changed anything."""
    if not text.strip():
        return json.dumps(_nest(path, key, value), indent=2, ensure_ascii=False) + "\n", True
    root = _parse(text)
    if root.kind != "object":
        raise Unreadable("it isn't a JSON object")
    unit = _unit(text)
    node, depth = root, 0
    for part in path:
        found = next((v for k, _, v in node.members if k == part), None)
        if found is None:
            break
        if found.kind != "object":
            raise Unreadable(f"its {'.'.join(path[:depth + 1])} isn't an object")
        node, depth = found, depth + 1
    rest = list(path[depth:])
    if rest:
        return _insert(text, node, rest[0], _nest(rest[1:], key, value), unit), True
    for k, key_at, v in node.members:
        if k == key:
            if json.loads(_strip(text[v.start:v.end])) == value:
                return text, False
            written = _compact(value) if _one_line(text, node) else _dumped(value, _indent_at(text, key_at), unit,
                                                                              _newline(text))
            return text[:v.start] + written + text[v.end:], True
    return _insert(text, node, key, value, unit), True


def _nest(path: Sequence[str], key: str, value: Any) -> Any:
    nested: Any = {key: value}
    for part in reversed(path):
        nested = {part: nested}
    return nested


def _one_line(text: str, node: _Node) -> bool:
    return "\n" not in text[node.start:node.end]


def _compact(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


def _past_line_comment(text: str, at: int) -> int:
    """Past a ``//`` comment that ends the line ``at`` is on, so what's added after it goes on a line of its own."""
    found = re.match(r"[ \t]*//[^\n]*", text[at:])
    return at + found.end() if found else at


def _insert(text: str, node: _Node, key: str, value: Any, unit: str) -> str:
    """``text`` with the member ``key`` added at the end of the object ``node``: on a line of its own, or after the
    last member where the object is all on one line."""
    if node.members:
        _, first_at, _ = node.members[0]
        _, _, last = node.members[-1]
        reader = _Reader(text)
        reader.at = last.end
        reader.skip()
        comma = reader.at if text[reader.at:reader.at + 1] == "," else None
        if _one_line(text, node):
            after = last.end if comma is None else comma + 1
            added = f'{"," if comma is None else ""} {json.dumps(key)}: {_compact(value)}'
            return text[:after] + added + text[after:]
        indent, newline = _indent_at(text, first_at), _newline(text)
        member = f"{newline}{indent}{json.dumps(key)}: {_dumped(value, indent, unit, newline)}"
        if comma is not None:
            after = _past_line_comment(text, comma + 1)
            return text[:after] + member + text[after:]
        after = _past_line_comment(text, last.end)
        return text[:last.end] + "," + text[last.end:after] + member + text[after:]
    close = node.end - 1
    outer = _indent_at(text, node.start)
    indent = outer + unit
    newline = _newline(text)
    member = f"{newline}{indent}{json.dumps(key)}: {_dumped(value, indent, unit, newline)}{newline}{outer}"
    return text[:node.start + 1] + member + text[close:]


# --- TOML ----------------------------------------------------------------------------------------------------------


_HEADER = re.compile(r"^\s*\[\[?\s*([^\]]+?)\s*\]\]?\s*(#.*)?$")


def _toml_key(part: str) -> str:
    return part if re.fullmatch(r"[A-Za-z0-9_-]+", part) else json.dumps(part)


def _toml_value(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return json.dumps(value)
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list):
        return "[" + ", ".join(_toml_value(v) for v in value) + "]"
    if isinstance(value, dict):
        return "{ " + ", ".join(f"{_toml_key(k)} = {_toml_value(v)}" for k, v in value.items()) + " }"
    raise TypeError(f"no TOML for {value!r}")


def _table_name(line: str) -> Optional[str]:
    found = _HEADER.match(line)
    if not found:
        return None
    return ".".join(p.strip().strip('"') for p in re.split(r"\.(?=(?:[^\"]*\"[^\"]*\")*[^\"]*$)", found.group(1)))


def _refuse_inline(lines: Sequence[str], table: Sequence[str]) -> None:
    """A table already written as a key (``mcp_servers = { ... }``, or dotted ``mcp_servers.x = ...``) can't take a
    ``[table]`` of its own: TOML would refuse the file."""
    wanted: Tuple[str, ...] = tuple(table)
    current: Tuple[str, ...] = ()
    for line in lines:
        name = _table_name(line)
        if name is not None:
            current = tuple(name.split("."))
            continue
        found = re.match(r"^\s*([A-Za-z0-9_\"-][^=]*?)\s*=", line)
        if not found or current[:len(wanted)] == wanted:  # the table's own keys: replaced with it
            continue
        full = current + tuple(p.strip().strip('"') for p in found.group(1).split("."))
        if full[:len(wanted)] == wanted[:len(full)]:
            raise Unreadable(f"it writes {'.'.join(full)} as a key, where NoClick would add a "
                             f"[{'.'.join(wanted)}] table")


def _lines(text: str) -> List[str]:
    """``text``'s lines, whatever ends them (the npm CLI splits the same way)."""
    lines = re.split(r"\r\n|\r|\n", text)
    return lines[:-1] if lines and lines[-1] == "" else lines


def _joined(lines: Sequence[str], newline: str) -> str:
    return newline.join(lines) + newline


def set_toml(text: str, table: Sequence[str], value: Dict[str, Any]) -> Tuple[str, bool]:
    """``text`` with the table ``table`` (and any of its own sub-tables) holding exactly ``value``, its other tables
    and lines as they were."""
    name, newline = ".".join(table), _newline(text)
    block = [f"[{'.'.join(_toml_key(p) for p in table)}]"] + [f"{_toml_key(k)} = {_toml_value(v)}"
                                                              for k, v in value.items()]
    lines = _lines(text)
    _refuse_inline(lines, table)
    start = next((i for i, line in enumerate(lines) if _table_name(line) == name), None)
    if start is None:
        if any((_table_name(line) or "").startswith(name + ".") for line in lines):
            raise Unreadable(f"it has [{name}.…] tables but no [{name}]")
        head = text.rstrip("\r\n")
        return (head + newline * 2 if head else "") + _joined(block, newline), True
    end = start + 1
    while end < len(lines):
        found = _table_name(lines[end])
        if found is not None and not found.startswith(name + "."):
            break
        end += 1
    kept = lines[start:end]
    while kept and not kept[-1].strip():
        kept.pop()
    if kept == block:
        return text, False
    trailing = lines[start + len(kept):end]
    return _joined(lines[:start] + block + trailing + lines[end:], newline), True


# --- YAML ----------------------------------------------------------------------------------------------------------


def _yaml_scalar(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return json.dumps(value)
    return json.dumps(value, ensure_ascii=False)  # a double-quoted YAML string


def _yaml_block(key: str, value: Any, indent: str, unit: str) -> List[str]:
    if isinstance(value, dict):
        lines = [f"{indent}{key}:"]
        for k, v in value.items():
            lines.extend(_yaml_block(k, v, indent + unit, unit))
        return lines
    if isinstance(value, list):
        return [f"{indent}{key}:"] + [f"{indent}{unit}- {_yaml_scalar(v)}" for v in value]
    return [f"{indent}{key}: {_yaml_scalar(value)}"]


def _top_key(line: str) -> Optional[str]:
    found = re.match(r"^([A-Za-z0-9_.-]+|\"[^\"]+\"|'[^']+')\s*:(.*)$", line)
    return found.group(1).strip("\"'") if found else None


def set_yaml(text: str, mapping: str, key: str, value: Dict[str, Any]) -> Tuple[str, bool]:
    """``text`` with ``key`` holding ``value`` under the top-level block mapping ``mapping`` (made where it's
    missing), in block style; its other entries and lines as they were."""
    lines, newline = _lines(text), _newline(text)
    top = next((i for i, line in enumerate(lines) if _top_key(line) == mapping), None)
    if top is None:
        head = text.rstrip("\r\n")
        block = [f"{mapping}:"] + _yaml_block(key, value, "  ", "  ")
        return (head + newline * 2 if head else "") + _joined(block, newline), True
    inline = lines[top].split(":", 1)[1].split("#", 1)[0].strip()
    if inline not in ("", "{}"):
        raise Unreadable(f"its {mapping} is written inline")
    heading = re.sub(r"\{\s*\}", "", lines[top], count=1).rstrip() if inline else lines[top]  # {} becomes a block
    end = top + 1
    while end < len(lines) and (not lines[end].strip() or lines[end].startswith((" ", "\t")) or
                                lines[end].lstrip().startswith("#")):
        end += 1
    while end > top + 1 and not lines[end - 1].strip():
        end -= 1
    children = [i for i in range(top + 1, end) if lines[i].strip() and not lines[i].lstrip().startswith("#")]
    indent = re.match(r"[ \t]*", lines[children[0]]).group(0) if children else "  "  # type: ignore[union-attr]
    block = _yaml_block(key, value, indent, indent)
    mine = next((i for i in children if lines[i].startswith(indent) and not lines[i][len(indent)].isspace()
                 and _top_key(lines[i][len(indent):]) == key), None)
    if mine is None:
        return _joined(lines[:top] + [heading] + lines[top + 1:end] + block + lines[end:], newline), True
    stop = mine + 1
    while stop < end and (not lines[stop].strip() or lines[stop].startswith(indent + " ") or
                          lines[stop].startswith(indent + "\t")):
        stop += 1
    while stop > mine + 1 and not lines[stop - 1].strip():
        stop -= 1
    if lines[mine:stop] == block:
        return text, False
    return _joined(lines[:mine] + block + lines[stop:], newline), True
