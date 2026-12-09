"""The MCP clients ``noclick mcp`` sets NoClick up in, from the table both CLIs read (``spec/mcp_clients.json``): which
are on this machine, where each keeps its user-wide config, and the entry it takes there.

Each one signs in with the key this CLI keeps, and the agent running the command never sees it: the CLI writes it into
the client's own config file as a header (only you can read the file), or relays the client through ``noclick mcp
serve`` (a client that starts only local servers, which reads the key from this CLI's store). A client with no file to
write (ChatGPT) gets the steps a person takes. Running it again changes nothing that's already right, and updates what
isn't. The npm CLI's ``cli/mcpClients.ts`` does the same from the same table."""

from __future__ import annotations

import json
import os
import re
import shutil
import stat
import subprocess
import sys
from dataclasses import dataclass, field
from functools import lru_cache
from importlib import resources
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from .._client import API_KEY_ENV
from . import config_edit

SERVER = "noclick"
# What an entry carries the key in: left out with --oauth, where each client signs in itself.
KEY_FIELDS = ("headers", "http_headers")


@lru_cache(maxsize=1)
def table() -> Dict[str, Any]:
    return json.loads(resources.files("noclick._cli").joinpath("spec", "mcp_clients.json").read_text(encoding="utf-8"))


def clients() -> List[Dict[str, Any]]:
    return table()["clients"]


def keys() -> List[str]:
    return [c["key"] for c in clients()]


# --- where things are ----------------------------------------------------------------------------------------------

_VAR = re.compile(r"\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}")


def expand(text: str) -> Path:
    """``~``, ``${VAR}`` and ``${VAR:-default}`` (the default may itself start with ``~``)."""
    def var(m: "re.Match[str]") -> str:
        value = os.environ.get(m.group(1))
        return value if value else (m.group(2) or "")

    return Path(os.path.expanduser(_VAR.sub(var, text)))


def _platform() -> str:
    return "win32" if sys.platform == "win32" else "darwin" if sys.platform == "darwin" else "linux"


def _listed(value: Any) -> List[str]:
    found = value.get(_platform()) if isinstance(value, dict) else value
    return [] if found is None else [found] if isinstance(found, str) else list(found)


def found(client: Dict[str, Any]) -> bool:
    """Whether the client is on this machine: a path its install makes exists, or its command is on PATH."""
    return any(expand(p).exists() for p in _listed(client.get("found"))) or any(
        shutil.which(b) for b in client.get("binaries") or ())


def config_path(client: Dict[str, Any]) -> Optional[Path]:
    """Its config file on this OS: of a list, the first that exists, else the first."""
    paths = [expand(p) for p in _listed(client.get("file"))]
    if not paths:
        return None
    return next((p for p in paths if p.exists()), paths[0])


def shown(path: Path) -> str:
    """``path`` as a person reads it: under the home folder, from ``~``."""
    try:
        return "~/" + path.relative_to(Path.home()).as_posix()
    except ValueError:
        return str(path)


# --- the entry -----------------------------------------------------------------------------------------------------


def own_command(profile: str) -> List[str]:
    """How a client starts this CLI: this Python and its package, never a ``noclick`` a PATH may not hold."""
    return [sys.executable, "-m", "noclick", *(["--profile", profile] if profile != "default" else [])]


def entry_values(url: str, key: Optional[str], profile: str, *, from_env: bool = False) -> Dict[str, Any]:
    """What fills the entries: ``key`` None leaves the key out (``--oauth``). A key this CLI read from
    ``NOCLICK_API_KEY`` rather than its own store goes into a bridge's entry too, since the client starting it won't
    have that variable."""
    command = own_command(profile)
    return {"url": url, "key": key, "command": command[0], "args": [*command[1:], "mcp", "serve"],
            "env": {API_KEY_ENV: key} if key and from_env else None}


def fill(value: Any, values: Dict[str, Any]) -> Any:
    """``value`` with its placeholders filled: ``{url}`` and the rest in text, and ``"{args}"`` (a list) whole."""
    if isinstance(value, dict):
        return {k: fill(v, values) for k, v in value.items()}
    if isinstance(value, list):
        return [fill(v, values) for v in value]
    if isinstance(value, str):
        if value == "{args}":
            return list(values["args"])
        for name, given in values.items():
            if isinstance(given, str):
                value = value.replace("{" + name + "}", given)
    return value


def entry(template: Dict[str, Any], values: Dict[str, Any]) -> Dict[str, Any]:
    filled = fill(template, values)
    if values["key"] is None:
        return {k: v for k, v in filled.items() if k not in KEY_FIELDS}
    if "command" in filled and values["env"]:  # a bridge, its key not in this CLI's store
        filled["env"] = dict(values["env"])
    return filled


# --- writing -------------------------------------------------------------------------------------------------------


@dataclass
class Result:
    key: str
    label: str
    status: str  # added, updated, unchanged, not_found, by_hand, failed (would_add, would_update with a dry run)
    sign_in: str
    path: Optional[str] = None
    note: Optional[str] = None
    steps: List[str] = field(default_factory=list)

    def view(self) -> Dict[str, Any]:
        return {k: v for k, v in self.__dict__.items() if v not in (None, [])}


def _at(held: Any, path: List[str]) -> Any:
    for part in path:
        held = held.get(part) if isinstance(held, dict) else None
    return held


def _place(client: Dict[str, Any], text: str, values: Dict[str, Any]) -> Tuple[List[str], Dict[str, Any]]:
    """Where in the file the entry goes and what it is: a JSON client's newer shape (``alt``) where the file holds it."""
    alt = client.get("alt")
    if alt and text.strip():
        held = _at(config_edit.read_json(text), alt["at"])
        if isinstance(held, dict) and "type" not in held and "url" not in held:
            return list(alt["at"]), entry(alt["entry"], values)
    return list(client["at"]), entry(client["entry"], values)


def _edited(client: Dict[str, Any], text: str, at: List[str], wanted: Dict[str, Any]) -> Tuple[str, bool]:
    kind = client["format"]
    if kind == "json":
        return config_edit.set_json(text, at, SERVER, wanted)
    if kind == "toml":
        return config_edit.set_toml(text, [*at, SERVER], wanted)
    if kind == "yaml":
        return config_edit.set_yaml(text, at[0], SERVER, wanted)
    raise ValueError(f"no editor for {kind}")


def held_entry(client: Dict[str, Any], text: str, at: List[str]) -> bool:
    """Whether the file has a ``noclick`` server already."""
    if not text.strip():
        return False
    if client["format"] == "toml":
        name = ".".join([*at, SERVER])
        return any(config_edit._table_name(line) == name for line in text.splitlines())
    if client["format"] == "yaml":
        return re.search(rf"^[ \t]+{SERVER}\s*:", text, re.M) is not None
    held = _at(config_edit.read_json(text), at)
    return isinstance(held, dict) and SERVER in held


def write_private(path: Path, text: str, *, secret: bool) -> None:
    """``text`` into ``path`` whole (written beside it, then moved over it), the file keeping its mode, or only you
    reading it once it holds a key; through a link, the file it links to."""
    real = path.resolve() if path.exists() else path
    real.parent.mkdir(parents=True, exist_ok=True)
    mode = stat.S_IMODE(real.stat().st_mode) if real.exists() else 0o600
    if secret:
        mode &= 0o700
    temporary = real.with_name(real.name + ".noclick-new")
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode)
    with os.fdopen(fd, "w", encoding="utf-8", newline="") as handle:
        handle.write(text)
    os.replace(temporary, real)
    os.chmod(real, mode)


def _run(command: List[str], key: Optional[str]) -> None:
    done = subprocess.run(command, capture_output=True, text=True, timeout=60)
    if done.returncode != 0:
        said = (done.stderr or done.stdout).strip().splitlines()
        last = said[-1] if said else f"exit {done.returncode}"
        raise RuntimeError(f"{Path(command[0]).name} {' '.join(command[1:3])} failed: "
                           + (last.replace(key, "***") if key else last))


def _through(client: Dict[str, Any], path: Path, wanted: Dict[str, Any], values: Dict[str, Any],
             dry_run: bool) -> Optional[str]:
    """Through the client's own command (``claude mcp``, which edits its file under its own lock while Claude Code
    runs): the status, or None where the command isn't on PATH."""
    command = shutil.which(client["via"])
    if not command:
        return None
    current = _at(config_edit.read_json(path.read_text(encoding="utf-8")) if path.is_file() else {},
                  [*client["at"], SERVER])
    if current == wanted:
        return "unchanged"
    if dry_run:
        return "would_add" if current is None else "would_update"
    if current is not None:
        _run([command, "mcp", "remove", SERVER, "--scope", "user"], values["key"])
    _run([command, "mcp", "add-json", SERVER, json.dumps(wanted), "--scope", "user"], values["key"])
    return "added" if current is None else "updated"


def install(client: Dict[str, Any], values: Dict[str, Any], *, dry_run: bool) -> Result:
    """Set NoClick up in ``client``: its entry written (or found right already) in its config file."""
    result = Result(client["key"], client["label"], "", client["sign_in"])
    by_hand = client.get("steps") if client["sign_in"] == "ui" else (
        client.get("oauth_steps") if values["key"] is None and client["sign_in"] == "bridge" else None)
    if by_hand:
        result.status, result.steps = "by_hand", [fill(step, values) for step in by_hand]
        return result
    path = config_path(client)
    if path is None:
        result.status, result.note = "failed", "NoClick knows no config file for it on this system"
        return result
    result.path = shown(path)
    try:
        text = path.read_text(encoding="utf-8") if path.is_file() else ""
        at, wanted = _place(client, text, values)
        if client.get("via"):
            status = _through(client, path, wanted, values, dry_run)
            if status is not None:
                result.status, result.note = status, f"through {client['via']} mcp"
                return result
        edited, changed = _edited(client, text, at, wanted)
        had = held_entry(client, text, at)
    except ValueError as unreadable:  # config_edit.Unreadable, and JSON or text that isn't
        result.status, result.note = "failed", f"its config was left as it was: {unreadable}"
        return result
    except (OSError, RuntimeError, subprocess.SubprocessError) as failed:
        result.status, result.note = "failed", str(failed)
        return result
    if not changed:
        result.status = "unchanged"
    elif dry_run:
        result.status = "would_update" if had else "would_add"
    else:
        try:
            write_private(path, edited, secret=bool(values["key"]) and values["key"] in json.dumps(wanted))
        except OSError as failed:
            result.status, result.note = "failed", str(failed)
            return result
        result.status = "updated" if had else "added"
    return result
