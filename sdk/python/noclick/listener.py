"""Listeners: scripts NoClick runs that wake an agent when something changes.

A listener is one of an agent's triggers (``noclick.Listener``, added with ``agent.add_trigger`` or an agent's
``triggers=``); its trigger reads it as ``AgentTrigger.listener``. ``noclick.listeners()`` reads all of yours at once,
each with its agent, which is what a machine's listeners are:

    for item in noclick.listeners(machine=home_pc):
        print(item.name, item.agent_name, item.status.state, item.status.reason)
"""

from __future__ import annotations

from dataclasses import dataclass
from dataclasses import field as dc_field
from typing import Any, Dict, List, Optional

from ._client import Client, resolve_client
from ._object import parse_time, read_scope, ref_id
from ._scope import AMBIENT
from ._sync import synced


@dataclass(frozen=True)
class ListenerMove:
    """Where a listener moved from, when and why (its machine was removed, or stopped answering)."""

    from_machine_id: Optional[str]
    from_machine: Optional[str]
    at: Any
    why: Optional[str]


@dataclass(frozen=True)
class ListenerRun:
    """A recurring listener's last run: when, its exit (None: it was stopped, or never started), how long, and how
    many times it woke its agent."""

    at: Any
    exit_code: Optional[int]
    duration_s: Optional[float]
    woke: int


@dataclass(frozen=True)
class ListenerStatus:
    """A listener as it stands. ``state`` is ``listening`` (``last_woke_at`` says when it last woke its agent),
    ``starting``, ``reconnecting`` (its script ended and restarts, or its machine stopped answering a moment ago),
    ``waiting`` (for a machine: none of yours it can run on runs listeners; it starts by itself on the next),
    ``paused`` (its trigger or agent is, its machine is stopped, or your account is out of funds for its runs) or
    ``stopped`` (an error, which its ``lines`` show); ``reason`` says it in words. ``moved`` keeps where it last moved
    from; nothing moves back by itself."""

    run: str
    state: str
    reason: Optional[str]
    #: Where an always-on one runs now (``{"id", "name", "status"}``; ``offline``: it stopped answering), and the
    #: machine it's pinned to.
    machine: Optional[Dict[str, Any]]
    pinned: bool
    pinned_machine: Optional[Dict[str, Any]]
    moved: Optional[ListenerMove]
    last_woke_at: Any
    every_minutes: Optional[int]
    timeout_s: Optional[int]
    next_run_at: Any
    last_run: Optional[ListenerRun]
    restarts: int
    #: The last lines it printed, whatever its state (at most 20, each cut at 500 characters, every value it was
    #: handed taken out): an always-on one's as its machine last reported them, while it runs too; a recurring one's
    #: from its last run, whether it went fine or failed. None before its first run or its machine's first report.
    lines: Optional[List[str]]
    started_at: Any
    #: The dict its cursor is kept in (made at its first write).
    dict_id: Optional[str]
    #: Where its script wakes its agent and keeps its place (with the token it's handed).
    wake_url: Optional[str]
    cursor_url: Optional[str]
    raw: Dict[str, Any] = dc_field(repr=False)
    #: How often its script may wake its agent, ``{"wakes", "minutes"}``: its own, else 20 in 5 minutes.
    wake_limit: Optional[Dict[str, int]] = None

    @classmethod
    def _from(cls, raw: Dict[str, Any]) -> "ListenerStatus":
        moved, last = raw.get("moved"), raw.get("last_run")
        return cls(
            raw.get("run") or "", raw.get("state") or "", raw.get("reason"), raw.get("machine"),
            raw.get("pinned") is True, raw.get("pinned_machine"),
            ListenerMove(moved.get("from_machine_id"), moved.get("from_machine"), parse_time(moved.get("at")),
                         moved.get("why")) if moved else None,
            parse_time(raw.get("last_woke_at")), raw.get("every_minutes"), raw.get("timeout_s"),
            parse_time(raw.get("next_run_at")),
            ListenerRun(parse_time(last.get("at")), last.get("exit_code"), last.get("duration_s"),
                        int(last.get("woke") or 0)) if last else None,
            int(raw.get("restarts") or 0), raw.get("lines"), parse_time(raw.get("started_at")), raw.get("dict_id"),
            raw.get("wake_url"), raw.get("cursor_url"), raw,
            wake_limit=dict(raw["wake_limit"]) if isinstance(raw.get("wake_limit"), dict) else None,
        )


@dataclass(frozen=True)
class ListenerItem:
    """One of your listeners, as ``noclick.listeners()`` reads it: its trigger's id, its name, its agent, what it was
    defined with (``spec``) and how it stands (``status``)."""

    id: str
    name: str
    agent_id: str
    agent_name: Optional[str]
    spec: Dict[str, Any]
    status: ListenerStatus
    created_at: Any
    raw: Dict[str, Any] = dc_field(repr=False)

    @classmethod
    def _from(cls, raw: Dict[str, Any]) -> "ListenerItem":
        agent = raw.get("agent") or {}
        return cls(raw["id"], raw.get("name") or "", agent.get("id") or "", agent.get("name"),
                   dict(raw.get("spec") or {}), ListenerStatus._from(raw), parse_time(raw.get("created_at")), raw)


@synced
async def listeners(*, machine: Any = None, agent: Any = None, user: Any = AMBIENT,
                    client: Optional[Client] = None) -> List[ListenerItem]:
    """Every listener of your agents (a user's own alone, with ``user=``), each with its agent, where it runs and
    how it stands. ``machine`` (a ``Machine`` or its id) keeps those placed on it or pinned to it, which is what
    removing it moves; ``agent`` (an ``Agent`` or its id) keeps one agent's. A listener is added, changed, paused
    and removed as its agent's trigger (``agent.add_trigger(noclick.Listener(...))``).

    Returns:
        Each listener: its ``name``, ``agent_name``, ``spec`` and ``status`` (``state``, ``reason``, ``machine``,
        ``moved``, ``last_woke_at``, ``last_run``, ``lines``).

    Usage::

        home_pc = noclick.Machine.from_name("home-pc")
        for item in noclick.listeners(machine=home_pc):
            print(item.name, item.agent_name, item.status.state, item.status.reason)
    """
    scope, _ = await read_scope(user, None)
    params = {"machine_id": await ref_id(machine), "agent_id": await ref_id(agent)}
    page = await resolve_client(client).request(
        "GET", "/v1/listeners", params={k: v for k, v in params.items() if v is not None}, user=scope)
    return [ListenerItem._from(row) for row in page["data"]]
