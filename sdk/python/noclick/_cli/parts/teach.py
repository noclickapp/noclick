"""Teach: ``noclick docs`` and ``noclick skill`` print the guides and skills as Markdown for an agent's context (no
key needed), and ``noclick mcp`` sets NoClick's MCP server up in every coding agent on the machine
(``noclick._cli.mcp_clients``; ``noclick help --json`` lists every command: the shared surface's)."""

from __future__ import annotations

import argparse
import os
import sys
from typing import Any, Dict, List

from ... import cli
from ...docs import Docs
from ...exceptions import NotFound
from .. import exits, mcp_bridge, mcp_clients, output as out

MCP_URL_ENV = "NOCLICK_MCP_URL"
DEFAULT_MCP_URL = "https://mcp.noclick.com"


# --- docs and skills ----------------------------------------------------------


def _print_doc(doc_id: str) -> int:
    try:
        doc = Docs.read(doc_id)
    except NotFound:
        hits = Docs.search(doc_id.split(":", 1)[-1].replace("-", " "), limit=5)
        read = [f"noclick docs {h.id}" for h in hits] or ["noclick docs"]
        raise out.run(NotFound(f"No doc is called {doc_id!r}.",
                               next_step=f"Read one of these: {', '.join(read)}" if hits else "List them with: noclick docs"),
                      read) from None
    out.line(f"# {doc.title}\n\n{doc.text.strip()}")
    if doc.sections:
        out.note(f"Its sections, one at a time: noclick docs {doc.sections[0]} ({len(doc.sections)} in all: "
                 f"{', '.join(doc.sections[:6])}{', …' if len(doc.sections) > 6 else ''})")
    if doc.url:
        out.note(f"On the web: {doc.url}")
    return 0


def _print_hits(hits: List[Any], as_json: bool, *, empty: str, how: str) -> int:
    if as_json:
        out.print_json(hits)
        return 0
    out.table(["ID", "TITLE", "ABOUT"], [(h.id, h.title, h.snippet[:90]) for h in hits], empty=empty)
    if hits:
        out.note(how)
    return 0


def cmd_docs(args: argparse.Namespace) -> int:
    if args.search:
        return _print_hits(Docs.search(args.search, kind=args.kind, limit=args.limit), args.json,
                           empty=f"Nothing found for {args.search!r}.", how="Read one with: noclick docs <id>")
    if args.topic:
        return _print_doc(args.topic)
    return _print_hits(Docs.search(kind=args.kind or "guide"), args.json, empty="No guides.",
                       how="Read one with: noclick docs <id> (or its name: noclick docs apps). Search them with "
                           "noclick docs --search <words>; the task playbooks are noclick skill.")


def cmd_skill(args: argparse.Namespace) -> int:
    if args.name:
        return _print_doc(args.name if ":" in args.name else f"skill:{args.name}")
    return _print_hits(Docs.search(kind="skill"), args.json, empty="No skills.",
                       how="Read one with: noclick skill <name> (its id without skill:).")


# --- MCP ---------------------------------------------------------------------


def _mcp_url() -> str:
    return os.environ.get(MCP_URL_ENV) or DEFAULT_MCP_URL


# What each status says in the table.
_DONE = {"added": "added", "updated": "updated", "unchanged": "already set", "would_add": "would add",
         "would_update": "would update", "failed": "failed"}


def _ephemeral() -> bool:
    """Whether this CLI runs from a copy a package runner may clear (uvx, pipx run): a client told to start it would
    lose it."""
    where = sys.executable.replace("\\", "/")
    return any(part in where for part in ("/uv/archive-", "/.cache/uv/", "/pipx/.cache/"))


def _serve(args: argparse.Namespace) -> int:
    creds = cli._signed_in(args.profile)
    mcp_bridge.Bridge(_mcp_url(), creds.key).serve(sys.stdin)  # type: ignore[arg-type]
    return 0


def _results(args: argparse.Namespace, values: Dict[str, Any]) -> List[mcp_clients.Result]:
    """Each client's result: every one on this machine (ChatGPT's steps too), or the one named, found or not. A file
    two clients share (VS Code and Copilot CLI) is written once and said so."""
    results: List[mcp_clients.Result] = []
    written: Dict[str, str] = {}
    for client in mcp_clients.clients():
        if args.target not in (None, client["key"]):
            continue
        if args.target is None and client["sign_in"] != "ui" and not mcp_clients.found(client):
            results.append(mcp_clients.Result(client["key"], client["label"], "not_found", client["sign_in"]))
            continue
        result = mcp_clients.install(client, values, dry_run=args.dry_run)
        if result.path in written and result.status in ("unchanged", "would_add", "would_update"):
            result.status, result.note = "unchanged", f"the same file as {written[result.path]}"
        elif result.path:
            written.setdefault(result.path, result.label)
        results.append(result)
    return results


def cmd_mcp(args: argparse.Namespace) -> int:
    if args.target == "serve":
        return _serve(args)
    url = _mcp_url()
    creds = None if args.oauth else cli._signed_in(args.profile)
    values = mcp_clients.entry_values(url, creds.key if creds else None, args.profile,
                                      from_env=bool(creds and creds.source == "env"))
    results = _results(args, values)
    failed = any(r.status == "failed" for r in results)
    if args.json:
        out.print_json({"url": url, "clients": [r.view() for r in results]})
        return exits.FAILED if failed else exits.OK
    done = [r for r in results if r.status not in ("not_found", "by_hand")]
    out.table(["CLIENT", "CONFIG", "RESULT"],
              [(r.label, r.path, _DONE[r.status] + (f": {r.note}" if r.note else "")) for r in done],
              empty="No MCP client NoClick sets up by file is on this machine.")
    missing = [r.label for r in results if r.status == "not_found"]
    if missing:
        out.note(f"Not on this machine: {', '.join(missing)}.")
    for r in results:
        if r.status == "by_hand":
            out.note(f"{r.label}, by hand: " + " ".join(r.steps))
    if any(r.status != "failed" for r in done):
        out.note("Each one signs in to NoClick with this CLI's key, written into its config (only you can read the "
                 "file) or read from this CLI as it starts: no browser sign-in, and the key is never printed. Don't "
                 "print those configs into a chat: they hold the key." if creds else
                 "Each one signs in to NoClick in a browser the first time it connects.")
    by_key = {c["key"]: c for c in mcp_clients.clients()}
    for r in done:
        if r.status in ("added", "updated") and by_key[r.key].get("loads"):
            out.note(f"{r.label}: {mcp_clients.fill(by_key[r.key]['loads'], values)}")
    if _ephemeral() and any(r.sign_in == "bridge" and r.status in ("added", "updated") for r in done):
        out.note("This CLI runs from a temporary copy, which Claude starts to reach NoClick: install it to keep "
                 "(uv tool install noclick, or pipx install noclick), then run noclick mcp again.")
    return exits.FAILED if failed else exits.OK


def register(kit: Any) -> None:
    docs = kit.command(kit.commands, "docs", cmd_docs,
                       "Print a guide as Markdown (no key needed), list them, or search every doc.",
                       auth=False, parents=[kit.as_json], brief="Read, list or search NoClick's guides.")
    docs.add_argument("topic", nargs="?", help="A doc's id or a guide's name (apps, databases, cli...).")
    docs.add_argument("--search", metavar="WORDS", help="Search the guides, skills, reference and API.")
    docs.add_argument("--kind", choices=("guide", "skill", "reference", "example", "event", "api"),
                      help="Only this kind of doc.")
    docs.add_argument("--limit", type=int, default=10, help="With --search: at most this many (default 10).")
    skill = kit.command(kit.commands, "skill", cmd_skill,
                        "Print a skill, a task's playbook, as Markdown (no key needed), or list them.",
                        auth=False, parents=[kit.as_json], brief="Print a task's playbook, or list them.")
    skill.add_argument("name", nargs="?", help="The skill's name, like ship-an-app.")
    mcp = kit.command(kit.commands, "mcp", cmd_mcp,
                      "Add NoClick's MCP server to every MCP client on this machine (Claude Code, Codex, Cursor, "
                      "Claude, VS Code, Antigravity and more), user-wide, signed in with this CLI's key: no browser "
                      "sign-in, and the key is never printed. Running it again changes only what isn't right yet.",
                      auth=False, parents=[kit.as_json], brief="Add NoClick to every coding agent on this machine.")
    mcp.add_argument("target", nargs="?", metavar="CLIENT", choices=(*mcp_clients.keys(), "serve"),
                     help=f"Only this client ({', '.join(mcp_clients.keys())}), set up even if it isn't found here. "
                          "serve: a local MCP server relaying to NoClick's with the stored key, for a client that "
                          "starts only local servers (noclick mcp writes it where one needs it).")
    mcp.add_argument("--dry-run", action="store_true", help="Say what it would change, writing nothing.")
    mcp.add_argument("--oauth", action="store_true",
                     help="Leave the key out: each client signs in to NoClick in a browser as it connects.")
    mcp.add_argument("--install", action="store_true", help=argparse.SUPPRESS)  # it writes them now, flag or not
