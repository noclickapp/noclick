"""Connect and run: ``noclick connect <app>`` (a person connects their account in the browser, which the command opens
and waits on) and ``noclick run <app>.<operation> --argument value`` (one operation of a connected app, no MCP
needed; ``noclick run <app>`` lists what it can do)."""

from __future__ import annotations

import argparse
import contextlib
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from ..._scope import as_user
from ...connection import Connection, IntegrationOperation, run as run_ref
from ...exceptions import InvalidRequest, NeedsConnection, NotFound, OperationExpired, OperationTimeout
from .. import browser, exits, output as out
from ..commands import UsageError
from ..exits import WaitingOnPerson

# How long connect waits on the person by default: long enough to sign in, short of an agent's shell timing out.
CONNECT_WAIT_S = 300.0
# The command line's own flags that run takes after the operation too; anything else there is the operation's.
_RUN_FLAGS = ("--json", "--describe", "--data", "--connection", "--user")
# Global flags that must come before the command's own words, which run can't move after the fact.
_BEFORE = ("--profile", "--color")


# --- connect -------------------------------------------------------------------------------------------------------


def _said(connection: Connection) -> str:
    who = f" as {connection.account}" if connection.account else ""
    return f"{connection.integration}{who} (connection {connection.name if connection.origin == 'api' else connection.id})"


def _ref_of(connection: Connection) -> str:
    return connection.name if connection.origin == "api" else connection.id


def _connected_already(app: str, name: Optional[str]) -> Optional[Connection]:
    """The account that's connected already: the named one, or without a name any of the app's."""
    if name:
        try:
            found = Connection.get(name)
        except NotFound:
            return None
        if found.integration != app:
            raise InvalidRequest(f"The connection '{name}' is {found.integration}, not {app}.",
                                 next_step=f"Name another: noclick connect {app} --name {app}-2")
        return found if found.connected else None
    return next((c for c in Connection.list(integration=app) if c.connected), None)


def _link_of(connection: Connection, reason: Optional[str]) -> str:
    """Its open connect link, else a fresh one."""
    return connection.connect_url or connection.connect_link(reason=reason).url


def _check_command(app: str, name: Optional[str]) -> str:
    return f"noclick connect {app}" + (f" --name {name}" if name else "") + " --check"


def _state(app: str, name: Optional[str], connection: Connection, url: Optional[str],
           opened: bool) -> Dict[str, Any]:
    """What ``--json`` prints: the app, the connection (its ref, to run through, and its id), where it stands, the
    link and how to check it later."""
    return {"app": app, "connection": _ref_of(connection), "id": connection.id, "status": connection.status,
            "account": connection.account, "connect_url": url, "opened": opened,
            "check": _check_command(app, name)}


def _connected(app: str, name: Optional[str], connection: Connection, url: Optional[str], opened: bool,
               as_json: bool, *, already: bool) -> int:
    if as_json:
        out.print_json(_state(app, name, connection, url, opened))
        return 0
    if already:
        out.note(f"Connected already: {_said(connection)}. Another account: noclick connect {app} --name {app}-2")
    else:
        out.note(f"Connected {_said(connection)}.")
    out.note(f"Run its operations: noclick run {_ref_of(connection)}.<operation> (list them: noclick run "
             f"{_ref_of(connection)})")
    out.value_last(_ref_of(connection))
    return 0


def _check(app: str, name: Optional[str], as_json: bool) -> int:
    """Where the connection stands, opening and waiting on nothing: exit 0 once it's connected, else 3 with its link."""
    try:
        connection = Connection.get(name or app)
    except NotFound:
        raise out.run(NotFound(f"No {app} connection has been started here.",
                               next_step=f"Start one: noclick connect {app}"), [f"noclick connect {app}"]) from None
    if connection.connected:
        return _connected(app, name, connection, None, False, as_json, already=True)
    url = connection.connect_url
    if as_json:
        out.print_json(_state(app, name, connection, url, False))
    elif url:
        out.line(f"Not connected yet. Connect {app}: open this link, or send it to the person who owns the account.")
        out.line(url)
    else:
        out.line(f"Not connected yet, and its link lapsed: make a new one with noclick connect {app}.")
    return exits.WAITING


def cmd_connect(args: argparse.Namespace) -> int:
    app = args.app.strip().lower()
    already = _connected_already(app, args.name)
    if already is not None:
        return _connected(app, args.name, already, None, False, args.json, already=True)
    if args.check:
        return _check(app, args.name, args.json)
    label = Connection.integration_info(app).label or app
    connection = Connection.create(args.name or app, integration=app, reason=args.reason, allow_existing=True)
    url = _link_of(connection, args.reason)
    # The link first, whatever happens next: the agent running this may be on a machine no person sees, and passes it
    # on through a channel it has.
    said = f"Connect {label}: open this link here, or send it to the person who owns the {label} account."
    for each in (said, url):
        if args.json:
            out.note(each)
        else:
            out.line(each)
    opened = not args.no_browser and browser.open_url(url)
    out.note("Opened it in your browser." if opened else
             "No browser opened here." if args.no_browser else
             "No browser opened: this machine has no desktop. Send the link to the person who owns the account.")
    if args.no_wait:
        if args.json:
            out.print_json(_state(app, args.name, connection, url, opened))
        else:
            out.note(f"Check later: {_check_command(app, args.name)}")
        return 0
    out.note(f"Waiting for the account (up to {args.timeout:g}s; check later with {_check_command(app, args.name)})...")
    try:
        connection.wait(timeout=args.timeout)
    except OperationTimeout:
        raise WaitingOnPerson(f"Still waiting for someone to connect {label} at the link.", link=url,
                              next_step=f"Once it's connected: {_check_command(app, args.name)}",
                              run=[_check_command(app, args.name)]) from None
    except OperationExpired:
        raise WaitingOnPerson(f"The link to connect {label} lapsed before anyone used it.", link=None,
                              next_step=f"Make a new one: noclick connect {app}",
                              run=[f"noclick connect {app}"]) from None
    return _connected(app, args.name, connection, url, opened, args.json, already=False)


# --- run -----------------------------------------------------------------------------------------------------------


def _split(words: Sequence[str]) -> Tuple[Dict[str, Any], List[str]]:
    """The command line's own flags among the words after the operation (``_RUN_FLAGS``), and the operation's."""
    mine: Dict[str, Any] = {}
    theirs: List[str] = []
    i = 0
    while i < len(words):
        word = words[i]
        flag, _, inline = word.partition("=")
        if flag in _BEFORE:
            raise UsageError(f"{flag} goes before the command: noclick {flag} <value> run ...",
                             next_step=f"Move {flag} to the start of the command line.")
        if flag in ("--json", "--describe"):
            mine[flag[2:]] = True
        elif flag in ("--data", "--connection", "--user"):
            if not inline:
                i += 1
                if i >= len(words):
                    raise UsageError(f"{flag} takes a value.")
                inline = words[i]
            mine[flag[2:]] = inline
        else:
            theirs.append(word)
        i += 1
    return mine, theirs


def _types(schema: Dict[str, Any], defs: Dict[str, Any]) -> List[str]:
    """The JSON types an argument's schema allows (``null`` aside), through ``anyOf``/``oneOf`` and ``$ref``."""
    if "$ref" in schema:
        return _types(defs.get(schema["$ref"].rsplit("/", 1)[-1], {}), defs) or ["object"]
    found = schema.get("type")
    kinds = list(found) if isinstance(found, list) else [found] if found else []
    for each in (*schema.get("anyOf", ()), *schema.get("oneOf", ()), *schema.get("allOf", ())):
        kinds.extend(_types(each, defs))
    if not kinds and "enum" in schema:
        kinds.append("string")
    return [k for k in dict.fromkeys(kinds) if k and k != "null"]


def _item_schema(schema: Dict[str, Any], defs: Dict[str, Any]) -> Dict[str, Any]:
    for each in (schema, *schema.get("anyOf", ()), *schema.get("oneOf", ())):
        if isinstance(each.get("items"), dict):
            return each["items"]
        if "$ref" in each:
            found = _item_schema(defs.get(each["$ref"].rsplit("/", 1)[-1], {}), defs)
            if found:
                return found
    return {}


def _scalar(raw: str, kinds: Sequence[str], name: str) -> Any:
    """``raw`` as the type the argument takes: a number, a yes or no, JSON for an object, else the text as it is."""
    if "string" in kinds and not {"integer", "number", "boolean", "object"} & set(kinds):
        return raw
    if "boolean" in kinds and raw.lower() in ("true", "false", "yes", "no", "1", "0"):
        return raw.lower() in ("true", "yes", "1")
    if "integer" in kinds or "number" in kinds:
        try:
            value = float(raw)
            return int(value) if "integer" in kinds and value.is_integer() else value
        except ValueError:
            pass
    if "object" in kinds or not kinds:
        try:
            return json.loads(raw)
        except ValueError:
            if "object" in kinds:
                raise UsageError(f"--{name} takes a JSON object, like '{{\"key\": \"value\"}}'.") from None
    if "string" in kinds or not kinds:
        return raw
    raise UsageError(f"--{name} takes {' or '.join(kinds)}, not {raw!r}.")


def _value(schema: Dict[str, Any], defs: Dict[str, Any], raw: Optional[str], had: Any, name: str) -> Any:
    kinds = _types(schema, defs)
    if raw is None:  # a flag alone
        if "boolean" in kinds:
            return True
        raise UsageError(f"--{name} takes a value.")
    if "array" in kinds:
        try:
            given = json.loads(raw)
        except ValueError:
            given = None
        if isinstance(given, list):
            return given
        item = _scalar(raw, _types(_item_schema(schema, defs), defs) or ["string"], name)
        return [*(had if isinstance(had, list) else []), item]  # each --flag adds one
    return _scalar(raw, kinds, name)


def _pairs(words: Sequence[str]) -> List[Tuple[str, Optional[str]]]:
    """``--name value``, ``--name=value``, ``name=value`` and ``--flag`` alone, as (name, value or None)."""
    found: List[Tuple[str, Optional[str]]] = []
    i = 0
    while i < len(words):
        word = words[i]
        if word.startswith("--") and len(word) > 2:
            name, eq, value = word[2:].partition("=")
            if eq:
                found.append((name, value))
            elif i + 1 < len(words) and not words[i + 1].startswith("--"):
                found.append((name, words[i + 1]))
                i += 1
            else:
                found.append((name, None))
        elif "=" in word and not word.startswith("-"):
            name, _, value = word.partition("=")
            found.append((name, value))
        else:
            raise UsageError(f"{word!r} isn't an argument: give each as --name value (or name=value).",
                             next_step="Its arguments: noclick run <app>.<operation> --describe")
        i += 1
    return found


def _read_data(text: Optional[str]) -> Dict[str, Any]:
    if text is None:
        return {}
    if text == "-":
        import sys

        text = sys.stdin.read()
    elif text.startswith("@"):
        text = Path(text[1:]).read_text()
    try:
        data = json.loads(text)
    except ValueError:
        raise UsageError("--data takes a JSON object: JSON, @file or - for stdin.") from None
    if not isinstance(data, dict):
        raise UsageError("--data takes a JSON object of the operation's arguments.")
    return data


def arguments(ref: str, op: IntegrationOperation, data: Dict[str, Any], words: Sequence[str]) -> Dict[str, Any]:
    """The operation's arguments: ``data`` (``--data``), then each ``--name value`` as the type its schema says."""
    schema = op.parameters or {}
    props: Dict[str, Any] = schema.get("properties") or {}
    defs: Dict[str, Any] = schema.get("$defs") or schema.get("definitions") or {}
    given = dict(data)
    for name, raw in _pairs(words):
        key = name if name in props else name.replace("-", "_")
        if key not in props:
            shown = ", ".join(f"--{p}" for p in props) or "none"
            raise UsageError(f"{ref} takes no argument --{name}. Its arguments: {shown}.",
                             next_step=f"See them with: noclick run {ref} --describe",
                             run=[f"noclick run {ref} --describe"])
        given[key] = _value(props[key], defs, raw, given.get(key), key)
    missing = [r for r in schema.get("required") or () if r not in given]
    if missing:
        raise UsageError(f"{ref} needs {', '.join(f'--{m}' for m in missing)}.",
                         next_step=f"See its arguments with: noclick run {ref} --describe",
                         run=[f"noclick run {ref} --describe"])
    return given


def _connection_for(name: str, chosen: Optional[str]) -> Optional[Connection]:
    """The connection ``name.operation`` runs through: ``--connection``'s, else the app's one connected account, else a
    connection called ``name``; None when it's an app with nothing connected (what needs no account runs on
    NoClick's key)."""
    if chosen:
        return Connection.get(chosen)
    try:
        return Connection.for_app(name)
    except InvalidRequest as several:
        refs = several.details.get("connections") or []
        raise out.run(InvalidRequest(several.message, next_step="Pick one with --connection <name>.",
                                     details=several.details),
                      [f"noclick run {name}.<operation> --connection {r}" for r in refs]) from None
    except NeedsConnection:
        pass
    try:
        return Connection.get(name)
    except NotFound:
        return None


def _list_operations(name: str, words: Sequence[str], as_json: bool) -> int:
    catalog = _catalog(name, None)
    ops = catalog.operations(search=" ".join(words) or None)
    if as_json:
        out.print_json(ops)
        return 0
    out.table(["OPERATION", "NEEDS ACCOUNT", "WHAT IT DOES"],
              [(o.name, o.needs_account, (o.description or "").split("\n", 1)[0][:90]) for o in ops],
              empty=f"No {name} operation matches {' '.join(words)!r}." if words else f"{name} has no operations.")
    if ops:
        out.note(f"Run one: noclick run {name}.{ops[0].name} --<argument> <value>. Its arguments: "
                 f"noclick run {name}.{ops[0].name} --describe")
    return 0


def _catalog(name: str, connection: Optional[Connection]) -> Connection:
    """What reads the app's catalog: the connection, else the app by name (nothing is loaded or created)."""
    return connection if connection is not None else Connection.from_name(name, integration=name)


def _describe(ref: str, op: IntegrationOperation, as_json: bool) -> int:
    if as_json:
        out.print_json(op)
        return 0
    schema = op.parameters or {}
    props: Dict[str, Any] = schema.get("properties") or {}
    defs: Dict[str, Any] = schema.get("$defs") or {}
    required = set(schema.get("required") or ())
    if op.description:
        out.line(op.description.strip())
    out.table(["ARGUMENT", "TYPE", "REQUIRED", "ABOUT"],
              [(f"--{p}", "/".join(_types(s, defs)) or "any", p in required, (s.get("description") or "")[:80])
               for p, s in props.items()], empty="It takes no arguments.")
    example = " ".join(f"--{p} <{'/'.join(_types(props[p], defs)) or 'value'}>" for p in props if p in required)
    out.note(f"Run it: noclick run {ref} {example}".rstrip() + " (or --data '{...}' with them as JSON)")
    return 0


def cmd_run(args: argparse.Namespace) -> int:
    mine, theirs = _split(args.rest or [])
    # --user after the operation acts as the one before it does (main scopes the command by the one before).
    with as_user(mine["user"]) if mine.get("user") else contextlib.nullcontext():
        return _run(args, mine, theirs)


def _run(args: argparse.Namespace, mine: Dict[str, Any], theirs: List[str]) -> int:
    as_json = bool(args.json or mine.get("json"))
    ref = args.ref.strip()
    name, _, operation = ref.partition(".")
    if not operation:
        return _list_operations(name, theirs, as_json)
    connection = _connection_for(name, mine.get("connection") or args.connection)
    try:
        op = _catalog(name, connection).operation(operation)
    except NotFound as missing:
        raise out.run(NotFound(missing.message, next_step=f"List what it can do: noclick run {name}"),
                      [f"noclick run {name}"]) from None
    if mine.get("describe") or args.describe:
        return _describe(ref, op, as_json)
    given = arguments(ref, op, _read_data(mine.get("data") or args.data), theirs)
    if connection is not None:
        result = connection.run(operation, given)
    elif op.needs_account:
        raise out.run(NeedsConnection(f"{ref} needs a connected {name} account, and none is connected here.",
                                      next_step=f"Connect one: noclick connect {name}",
                                      details={"integration": name}), [f"noclick connect {name}"])
    else:
        result = run_ref(f"{name}.{operation}", given)
    out.answer(result, as_json=as_json)
    return 0


def register(kit: Any) -> None:
    connect = kit.command(kit.commands, "connect", cmd_connect,
                          "Connect an account on an app (gmail, slack, github, ...): prints the link where its owner "
                          "connects it, opens it in this machine's browser where there is one, and waits until it's "
                          "connected.", parents=[kit.as_json], brief="Connect an app's account: a link, opened here.")
    connect.add_argument("app", help="The app: its name as noclick run lists it (gmail, slack, github, ...).")
    connect.add_argument("--name", metavar="NAME",
                         help="The connection's name, for a second account of the app (default: the app's name).")
    connect.add_argument("--reason", metavar="TEXT", help="Why, shown on the page where you connect it.")
    connect.add_argument("--no-browser", action="store_true", help="Print the link without opening a browser.")
    connect.add_argument("--no-wait", action="store_true",
                         help="Print the link and return at once; --check says later whether it's connected.")
    connect.add_argument("--check", action="store_true",
                         help="Say whether it's connected yet, opening and waiting on nothing: exit 0 once it is, "
                              "else 3 with its link.")
    connect.add_argument("--timeout", type=float, default=CONNECT_WAIT_S, metavar="SECONDS",
                         help=f"How long to wait for the account (default {CONNECT_WAIT_S:.0f}); then exit 3.")
    run = kit.command(kit.commands, "run", cmd_run,
                      "Run one operation of a connected app, its arguments as flags (--to ana@example.com), or list "
                      "what an app can do: noclick run gmail.",
                      parents=[kit.as_json, kit.user], brief="Run an app's operation, or list them.")
    run.add_argument("ref", metavar="APP[.OPERATION]",
                     help="An app (gmail) or a connection's name, then the operation: gmail.send_email_message. An "
                          "app alone lists its operations; words after it search them.")
    run.add_argument("rest", nargs=argparse.REMAINDER, metavar="--ARGUMENT VALUE",
                     help="The operation's arguments: --name value (or name=value), a flag alone for yes.")
    run.add_argument("--describe", action="store_true", help="Print the operation's arguments instead of running it.")
    run.add_argument("--data", metavar="JSON|@FILE|-",
                     help="Its arguments as a JSON object (JSON, @file or - for stdin); flags add to them.")
    run.add_argument("--connection", metavar="NAME",
                     help="The connection to run it through, where the app has several connected accounts.")
