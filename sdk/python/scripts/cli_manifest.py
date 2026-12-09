"""Keep the CLI's manifest (noclick/_cli/spec/manifest.json) to the curated commands the Python CLI has.

    python scripts/cli_manifest.py            # exit 1 naming what differs
    python scripts/cli_manifest.py --write    # rewrite it from the parser, keeping each command's examples

The manifest is what both CLIs run from: the TypeScript CLI builds its curated commands' arguments from it, and
``noclick help --json`` lists them. A curated command's arguments, flags and summary are its parser's, and so are the
API calls it says it makes (``calls``, each with the command line making it); its ``examples`` are written in the
manifest by hand.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from noclick import cli  # noqa: E402
from noclick._cli import screens, templates  # noqa: E402

MANIFEST = ROOT / "noclick" / "_cli" / "spec" / "manifest.json"
# Every command's own (the global flags, which every command takes too), said once in the manifest's ``globals``
# rather than on each command.
GLOBAL_DESTS = ("help", "profile", "color")


def _type(action: argparse.Action) -> str:
    if isinstance(action, (argparse._StoreTrueAction, argparse._StoreFalseAction, argparse.BooleanOptionalAction,
                           argparse._VersionAction)):
        return "bool"
    if isinstance(action, argparse._AppendAction):
        return "list"
    if action.type is int:
        return "integer"
    if action.type is float:
        return "number"
    return "string"


def _option(action: argparse.Action) -> Dict[str, Any]:
    longs = [o for o in action.option_strings if o.startswith("--")]
    shorts = [o for o in action.option_strings if not o.startswith("--")]
    found: Dict[str, Any] = {"flag": longs[0] if longs else shorts[0], "dest": action.dest, "type": _type(action)}
    if shorts and longs:
        found["short"] = shorts[0]
    if action.choices:
        found["choices"] = list(action.choices)
    if action.required:
        found["required"] = True
    if action.nargs == "?":  # a value is optional: given alone, the flag is this (``--preview`` for ``--preview ""``)
        found["const"] = action.const
    if action.metavar and not isinstance(action.metavar, tuple):
        found["metavar"] = action.metavar
    if action.help and action.help != argparse.SUPPRESS:
        found["help"] = action.help
    if action.default not in (None, False, [], argparse.SUPPRESS) and found["type"] != "bool":
        found["default"] = action.default  # what it is when not given, as argparse fills it in
    return found


def _argument(action: argparse.Action) -> Dict[str, Any]:
    found: Dict[str, Any] = {"name": action.dest}
    if action.metavar and not isinstance(action.metavar, tuple) and action.metavar != action.dest:
        found["metavar"] = action.metavar.lower()  # what its help calls it (APP for app_ref)
    if action.nargs in ("?", "*", argparse.REMAINDER):
        found["optional"] = True
    if action.nargs in ("+", "*", argparse.REMAINDER):
        found["many"] = True
    if action.nargs == argparse.REMAINDER:  # every word from here on, flags too, as given
        found["rest"] = True
    if action.choices:
        found["choices"] = list(action.choices)
    if action.help and action.help != argparse.SUPPRESS:
        found["help"] = action.help
    return found


def calls_of(parser: argparse.ArgumentParser, path: List[str]) -> List[Dict[str, str]]:
    """The API calls a command says it makes (``kit.command(..., calls=)``), each with the command line making it: an
    argument it's made with as ``<email>``, a flag as ``--code <code>``."""
    found = []
    for route, given in parser.calls.items():
        method, _, call = route.partition(" ")
        words = ["noclick", *path]
        for word in given:
            action = next((a for a in parser._actions
                           if word in a.option_strings or (not a.option_strings and a.dest == word)), None)
            if action is None:
                raise SystemExit(f"noclick {' '.join(path)} says {route} is made with {word}, which it doesn't take")
            value = f"<{(action.metavar or action.dest).lower()}>"
            if not action.option_strings:
                words.append(value)
            else:
                words += [word] if action.nargs == 0 else [word, value]
        found.append({"method": method, "path": call, "usage": " ".join(words)})
    return found


def _description(parser: argparse.ArgumentParser, summary: str) -> Dict[str, str]:
    """A command's own help where it says more than the line lists show (``summary``, its ``brief``)."""
    return {"description": parser.description} if parser.description and parser.description != summary else {}


def groups_of(parser: argparse.ArgumentParser, path: List[str], summary: str = "") -> Dict[str, Dict[str, str]]:
    """Each group by its words (``machines``, ``agents move``): its line in a list (``summary``) and what its screen
    opens with (``description``)."""
    sub = next((a for a in parser._actions if isinstance(a, argparse._SubParsersAction)), None)
    if sub is None:
        return {}
    found = {" ".join(path): {"summary": summary, "description": parser.description or summary}} if path else {}
    helps = {a.dest: a.help or "" for a in sub._choices_actions}
    for name, child in sub.choices.items():
        found.update(groups_of(child, [*path, name], helps.get(name, "")))
    return found


def commands_of(parser: argparse.ArgumentParser, path: List[str], summary: str) -> List[Dict[str, Any]]:
    found: List[Dict[str, Any]] = []
    sub = next((a for a in parser._actions if isinstance(a, argparse._SubParsersAction)), None)
    if sub is not None:
        if path and parser.get_default("run") is not None:  # a group that runs alone too (noclick live)
            found.append({"path": path, "summary": summary, **_description(parser, summary),
                          "auth": bool(parser.get_default("auth")), "args": [],
                          "flags": [_option(a) for a in parser._actions
                                    if a.option_strings and a.dest not in GLOBAL_DESTS]})
        helps = {a.dest: a.help for a in sub._choices_actions}
        for name, child in sub.choices.items():
            found.extend(commands_of(child, [*path, name], helps.get(name) or ""))
        return found
    groups = [[a.dest for a in g._group_actions] for g in parser._mutually_exclusive_groups]
    required = [g.required for g in parser._mutually_exclusive_groups]
    command: Dict[str, Any] = {
        "path": path,
        "summary": summary,
        **_description(parser, summary),
        "auth": bool(parser.get_default("auth")),
        "args": [_argument(a) for a in parser._actions if not a.option_strings and a.help != argparse.SUPPRESS],
        "flags": [_option(a) for a in parser._actions if a.option_strings and a.dest not in GLOBAL_DESTS],
    }
    if groups:
        command["one_of"] = [{"dests": g, "required": r} for g, r in zip(groups, required)]
    if parser.epilog:
        command["notes"] = parser.epilog
    if getattr(parser, "calls", None):
        command["calls"] = calls_of(parser, path)
    return [command]


def manifest(existing: Dict[str, Any]) -> Dict[str, Any]:
    examples = {tuple(c["path"]): c.get("examples") for c in existing.get("commands", [])}
    parser = cli.build_parser(areas=False)
    commands = commands_of(parser, [], "")
    for command in commands:
        if examples.get(tuple(command["path"])):
            command["examples"] = examples[tuple(command["path"])]
    top = next(a for a in parser._actions if isinstance(a, argparse._SubParsersAction))
    tops = {c["path"][0] for c in commands}
    sectioned = [n for _, names in screens.SECTIONS for n in names]
    if sorted(sectioned) != sorted(tops):
        raise SystemExit(f"screens.SECTIONS must name every top-level command once: {sorted(set(tops) ^ set(sectioned))}")
    return {
        "format": 1,
        "globals": [_option(a) for a in parser._actions
                    if a.option_strings and a.dest != "help" and a.help != argparse.SUPPRESS],
        "commands": commands,
        "groups": groups_of(parser, []),
        # noclick init's templates, as the Python CLI writes them (``templates.files_of`` fills in ``{name}``).
        "templates": {name: {"about": t["about"], "files": dict(t["files"])} for name, t in templates.TEMPLATES.items()},
        "screens": screens.manifest({a.dest: a.help or "" for a in top._choices_actions}),
    }


def render(existing: Dict[str, Any]) -> str:
    return json.dumps(manifest(existing), indent=1, ensure_ascii=False) + "\n"


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--write", action="store_true", help="Rewrite the manifest from the parser.")
    args = parser.parse_args(argv)
    existing = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    want = render(existing)
    if args.write:
        MANIFEST.write_text(want)
        return 0
    if not MANIFEST.exists() or MANIFEST.read_text() != want:
        print(f"{MANIFEST.name} isn't the parser's curated commands: run python scripts/cli_manifest.py --write",
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
