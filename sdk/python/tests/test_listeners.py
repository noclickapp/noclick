"""Listeners against the mocked API: ``noclick.Listener`` as an agent's trigger (added, read back with its status,
changed in place, converged from a definition without churn) and ``noclick.listeners()``."""

import asyncio
import hashlib

import pytest

import noclick as nc
from platform_helpers import agent_row, body, listing

AGENT = agent_row(id="ag_1", name="scout")
CODE = {"watch.py": "print('watching')"}


def _digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def _status(**extra):
    return {"run": "recurring", "state": "listening", "reason": None, "machine": None, "pinned": False,
            "pinned_machine": None, "moved": None, "last_woke_at": "2026-12-01T10:00:00Z", "every_minutes": 15,
            "timeout_s": 120, "wake_limit": {"wakes": 20, "minutes": 5}, "next_run_at": "2026-12-01T10:15:00Z",
            "last_run": {"at": "2026-12-01T10:00:00Z", "exit_code": 0, "duration_s": 2.5, "woke": 1},
            "restarts": 0, "lines": None, "started_at": None, "dict_id": "dct_1",
            "wake_url": "https://api.noclick.test/v1/listeners/tr_9/wake",
            "cursor_url": "https://api.noclick.test/v1/listeners/tr_9/cursor", **extra}


def _trigger(spec, **status):
    return {"object": "agent_trigger", "id": "tr_9", "agent_id": "ag_1", "kind": "listener", "spec": spec,
            "status": "active", "url": None, "next_run": None, "last_fired_at": None, "error": None,
            "created_at": "2026-12-01T09:00:00Z", "state": "live", "listener": _status(**status)}


SPEC = {"name": "hn", "run": "recurring", "command": "python3 watch.py", "files": {"watch.py": _digest(CODE["watch.py"])},
        "every_minutes": 15, "timeout_s": 120}


def test_a_listener_is_recurring_or_always_on_and_its_code_is_files_or_a_repo():
    with pytest.raises(ValueError):
        nc.Listener("hn", command="x", files=CODE)
    with pytest.raises(ValueError):
        nc.Listener("hn", command="x", files=CODE, every_minutes=15, always_on=True)
    with pytest.raises(ValueError):
        nc.Listener("hn", command="x", every_minutes=15)
    with pytest.raises(ValueError):
        nc.Listener("hn", command="x", files=CODE, every_minutes=15, machine="home-pc")
    assert repr(nc.Listener("hn", command="x", files=CODE, every_minutes=15)) == "Listener('hn', every_minutes=15)"


def test_adding_one_sends_its_definition_and_reads_its_status(api, client):
    api.get("/v1/agents/ag_1").respond(json=AGENT)
    added = api.post("/v1/agents/ag_1/triggers").respond(json=_trigger(SPEC))
    trigger = nc.Agent.from_id("ag_1").add_trigger(
        nc.Listener("hn", every_minutes=15, command="python3 watch.py", files=CODE, secrets=["hn-key"],
                    message="New posts."))
    assert body(added.calls.last.request) == {
        "kind": "listener", "name": "hn", "run": "recurring", "command": "python3 watch.py", "files": CODE,
        "secrets": ["hn-key"], "every_minutes": 15, "timeout_s": 120, "message": "New posts."}
    assert trigger.kind == "listener" and trigger.listener.state == "listening"
    assert trigger.listener.last_run.woke == 1 and trigger.listener.wake_url.endswith("/tr_9/wake")
    assert trigger.listener.wake_limit == {"wakes": 20, "minutes": 5}


def test_an_always_on_one_names_its_repo_and_its_pin(api, client):
    api.get("/v1/agents/ag_1").respond(json=AGENT)
    added = api.post("/v1/agents/ag_1/triggers").respond(json=_trigger({"name": "inbox", "run": "always_on"}))
    nc.Agent.from_id("ag_1").add_trigger(
        nc.Listener("inbox", always_on=True, command="python3 idle.py", repo="listeners", path="inbox",
                    machine="home-pc"))
    assert body(added.calls.last.request) == {
        "kind": "listener", "name": "inbox", "run": "always_on", "command": "python3 idle.py",
        "repo": {"repo": "listeners", "path": "inbox"}, "machine": "home-pc"}


def test_a_bursty_one_says_how_often_it_may_wake_its_agent(api, client):
    api.get("/v1/agents/ag_1").respond(json=AGENT)
    limit = {"wakes": 120, "minutes": 1}
    added = api.post("/v1/agents/ag_1/triggers").respond(
        json=_trigger({"name": "chat", "run": "always_on", "wake_limit": limit}, run="always_on", wake_limit=limit))
    trigger = nc.Agent.from_id("ag_1").add_trigger(
        nc.Listener("chat", always_on=True, command="python3 chat.py", files=CODE, wake_limit=limit))
    assert body(added.calls.last.request) == {
        "kind": "listener", "name": "chat", "run": "always_on", "command": "python3 chat.py", "files": CODE,
        "wake_limit": limit}
    assert trigger.listener.wake_limit == limit and trigger.spec["wake_limit"] == limit


def test_changing_one_sends_its_new_definition_and_a_definition_that_matches_isnt_added_again(api, client):
    api.get("/v1/agents/ag_1").respond(json=AGENT)
    api.get("/v1/agents/ag_1/triggers").respond(json=listing(_trigger(SPEC)))
    patched = api.patch("/v1/agents/ag_1/triggers/tr_9").respond(json=_trigger(SPEC))
    agent = nc.Agent.from_id("ag_1")
    agent.update_trigger("tr_9", listener=nc.Listener("hn", every_minutes=30, command="python3 watch.py",
                                                      files={"watch.py": "print(2)"}))
    # Its whole definition: a wake limit left out goes back to the default, one given is sent.
    assert body(patched.calls.last.request) == {"command": "python3 watch.py", "files": {"watch.py": "print(2)"},
                                                "every_minutes": 30, "timeout_s": 120, "secrets": [],
                                                "wake_limit": None}
    agent.update_trigger("tr_9", listener=nc.Listener("hn", every_minutes=15, command="python3 watch.py", files=CODE,
                                                      wake_limit={"wakes": 60, "minutes": 10}))
    assert body(patched.calls.last.request)["wake_limit"] == {"wakes": 60, "minutes": 10}

    # The same code converges to nothing: its files compared by their digests, never removed and added again.
    created = api.post("/v1/agents/ag_1/triggers")
    removed = api.delete("/v1/agents/ag_1/triggers/tr_9")
    same = nc.Listener("hn", every_minutes=15, command="python3 watch.py", files=CODE)
    assert asyncio.run(agent._converge_triggers("ag_1", [same])) is False
    assert not created.called and not removed.called


def test_every_listener_of_the_account_is_read_by_machine_or_agent(api, client):
    route = api.get("/v1/listeners").respond(json=listing({
        "object": "listener", "id": "tr_9", "name": "inbox", "agent": {"id": "ag_1", "name": "triage"},
        "spec": {"name": "inbox", "run": "always_on"}, "created_at": "2026-12-01T09:00:00Z",
        **_status(run="always_on", state="reconnecting", machine={"id": "mc_1", "name": "home-pc"},
                  moved={"from_machine_id": "mc_0", "from_machine": "office", "at": "2026-12-01T09:30:00Z",
                         "why": "office stopped answering"})}))
    [item] = nc.listeners(machine="mc_1")
    assert route.calls.last.request.url.params["machine_id"] == "mc_1"
    assert (item.name, item.agent_name, item.status.state) == ("inbox", "triage", "reconnecting")
    assert item.status.moved.from_machine == "office" and item.status.machine["name"] == "home-pc"
