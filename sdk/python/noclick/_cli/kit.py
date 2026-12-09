"""What a part of the ``noclick`` command registers its commands with (``register(kit)``)."""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, Sequence


@dataclass
class Kit:
    """``command(group, name, run, summary, auth=, parents=, brief=, calls=)`` adds a command whose ``run(args)``
    returns its exit status; ``group(name, summary, brief=)`` a group of subcommands (``groups`` holds every one by
    name, so a part adds to another's). ``brief`` is the line a list shows (the top screen, a group's screen, Tab
    completion), short enough for an 80-column terminal; the summary is the command's own help. ``calls`` are the API
    calls the command makes, each route with what it's made with (an argument by its name, a flag as itself:
    ``{"POST /v1/humans/owner/email": ["email"]}``): an error's next step naming one of them says this command.
    ``as_json`` and ``user`` are the parents for ``--json`` and ``--user``; ``commands`` is the top level."""

    commands: Any
    command: Callable[..., argparse.ArgumentParser]
    group: Callable[..., Any]
    as_json: argparse.ArgumentParser
    user: argparse.ArgumentParser
    groups: Dict[str, Any] = field(default_factory=dict)


def parts() -> Sequence[Any]:
    """Every part's module, in name order."""
    import importlib
    import pkgutil

    from . import parts as package

    return [importlib.import_module(f"{package.__name__}.{info.name}")
            for info in sorted(pkgutil.iter_modules(package.__path__), key=lambda i: i.name)]
