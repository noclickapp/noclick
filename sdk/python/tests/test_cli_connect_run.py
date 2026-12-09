"""``noclick connect``, ``noclick run`` and ``noclick funds``: what a coding agent runs for its person. Each prints its
link first, opens it in the browser (here a stand-in), and waits on the person; ``run`` takes an operation's arguments
as flags, typed by the operation's own schema. Each runs its real client calls against the mocked API."""

import json

import httpx
import pytest

from noclick._cli import browser, exits
from platform_helpers import body, integration_row, listing, operation, operation_row
from test_cli import home, run  # noqa: F401
from test_connect import CONN as APP_CONN, PENDING as APP_PENDING

# Named connections, as noclick connect makes them (origin api: run through by name).
CONN = {**APP_CONN, "origin": "api"}
PENDING = {**APP_PENDING, "origin": "api"}


@pytest.fixture
def opened(monkeypatch):
    """The pages the command handed the browser."""
    pages = []
    monkeypatch.setattr(browser, "open_url", lambda url: pages.append(url) or True)
    return pages


def test_connect_prints_the_link_first_opens_it_and_waits_for_the_account(home, api, opened, capsys):
    api.get("/v1/connections").respond(json=listing())
    api.get("/v1/integrations/gmail").respond(json=integration_row("gmail"))
    made = api.post("/v1/connections").respond(201, json=PENDING)
    api.get("/v1/connections/con_1").respond(json=CONN)
    api.get("/v1/operations/op_c/wait").respond(json=operation(
        op_id="op_c", kind="credential.connect", status="succeeded", result={"connection": CONN}))
    assert run("connect", "gmail") == exits.OK
    said = capsys.readouterr()
    assert said.out.splitlines()[:2] == [
        "Connect Gmail: open this link here, or send it to the person who owns the Gmail account.",
        "https://noclick.com/c/xyz"]
    assert opened == ["https://noclick.com/c/xyz"] and body(made.calls.last.request)["integration"] == "gmail"
    assert "Opened it in your browser." in said.err and "Connected gmail as ana@gmail.com" in said.err
    assert said.out.splitlines()[-1] == "gmail"  # the connection to run through


def test_connect_without_waiting_says_how_to_check_and_check_exits_by_where_it_stands(home, api, opened, capsys):
    api.get("/v1/connections").respond(json=listing())
    api.get("/v1/integrations/slack").respond(json=integration_row("slack"))
    slack = {**PENDING, "name": "slack", "integration": "slack"}
    api.post("/v1/connections").respond(201, json=slack)
    assert run("connect", "slack", "--no-wait", "--json", "--no-browser") == exits.OK
    said = capsys.readouterr()
    state = json.loads(said.out)
    assert state == {"app": "slack", "connection": "slack", "id": "con_1", "status": "pending", "account": None,
                     "connect_url": "https://noclick.com/c/xyz", "opened": False,
                     "check": "noclick connect slack --check"}
    assert opened == [] and "https://noclick.com/c/xyz" in said.err  # the link before anything else, JSON or not

    checked = api.get("/v1/connections/slack").respond(json=slack)
    assert run("connect", "slack", "--check") == exits.WAITING
    assert "https://noclick.com/c/xyz" in capsys.readouterr().out and opened == []
    api.get("/v1/connections").respond(json=listing({**CONN, "name": "slack", "integration": "slack"}))
    assert run("connect", "slack", "--check") == exits.OK and checked.call_count == 1


SEND = operation_row("send_email_message", description="Send an email.", parameters={
    "type": "object", "required": ["to", "subject"],
    "properties": {"to": {"type": "array", "items": {"type": "string"}}, "subject": {"type": "string"},
                   "body": {"type": "string"}, "max_retries": {"type": "integer"},
                   "html": {"anyOf": [{"type": "boolean"}, {"type": "null"}]}}})


def test_run_lists_describes_and_runs_an_operation_with_flags_typed_by_its_schema(home, api, capsys):
    api.get("/v1/connections").respond(json=listing(CONN))
    api.get("/v1/integrations/gmail/operations").respond(json=listing(SEND))
    assert run("run", "gmail", "send") == exits.OK
    assert "send_email_message" in capsys.readouterr().out
    api.get("/v1/integrations/gmail/operations/send_email_message").respond(json=SEND)
    assert run("run", "gmail.send_email_message", "--describe") == exits.OK
    assert "--to" in capsys.readouterr().out
    ran = api.post("/v1/connections/con_1/operations/send_email_message/run").respond(
        json={"object": "operation_result", "result": {"id": "msg_1"}})
    assert run("run", "gmail.send_email_message", "--to", "ana@acme.test", "--to=bo@acme.test", "subject=Hi",
               "--max-retries", "3", "--html", "--json") == exits.OK
    assert body(ran.calls.last.request)["arguments"] == {
        "to": ["ana@acme.test", "bo@acme.test"], "subject": "Hi", "max_retries": 3, "html": True}
    assert json.loads(capsys.readouterr().out) == {"id": "msg_1"}
    assert run("run", "gmail.send_email_message", "--to", "a@acme.test") == exits.USAGE
    assert "needs --subject" in capsys.readouterr().err
    assert run("run", "gmail.send_email_message", "--cc", "x") == exits.USAGE
    assert "takes no argument --cc" in capsys.readouterr().err and ran.call_count == 1


def test_run_on_noclicks_key_when_the_app_needs_no_account(home, api, capsys):
    api.get("/v1/connections").respond(json=listing())
    api.get("/v1/connections/exa").respond(404, json={"error": {"type": "not_found", "message": "No connection."}})
    search = operation_row("search", needs_account=False, parameters={
        "type": "object", "required": ["query"], "properties": {"query": {"type": "string"}}})
    api.get("/v1/integrations/exa/operations/search").respond(json=search)
    keyless = api.post("/v1/run").respond(json={"object": "run_result", "result": {"results": []}})
    assert run("run", "exa.search", "--query", "invoice tools") == exits.OK
    assert body(keyless.calls.last.request) == {"ref": "exa.search", "arguments": {"query": "invoice tools"}}


CREDITS = {"used": 0, "limit": 5, "period": "month", "balance_usd": 4.0, "credit_usd": 2.0, "pool_user_id": "u_1",
           "effective_tier": "free"}


def test_funds_prints_the_checkout_first_and_waits_for_the_money(home, api, opened, monkeypatch, capsys):
    credits = api.get("/v1/usage/credits").mock(side_effect=[
        httpx.Response(200, json=CREDITS), httpx.Response(200, json={**CREDITS, "balance_usd": 29.0})])
    made = api.post("/v1/account/payment_links").respond(json={
        "kind": "funds", "label": "$25 of funds", "price_usd": 28.75, "amount_usd": 25,
        "url": "https://noclick.com/pay/job_1", "operation_id": "op_pay", "expires_at": None})
    api.get("/v1/operations/op_pay/wait").respond(json=operation(op_id="op_pay", kind="payment", status="succeeded"))
    assert run("funds", "25") == exits.OK
    said = capsys.readouterr()
    assert said.out.splitlines()[:3] == [
        "Balance $4.00: $2.00 of NoClick's credit and $2.00 of funds you added.",
        "Add $25.00 of funds ($28.75 with the plan's fee) at this checkout, no sign-in needed: open it here, or send "
        "it to whoever pays.", "https://noclick.com/pay/job_1"]
    assert opened == ["https://noclick.com/pay/job_1"] and body(made.calls.last.request)["amount_usd"] == 25
    assert "Added $25.00." in said.err and said.out.splitlines()[-1].startswith("Balance $29.00")
    assert credits.call_count == 2


@pytest.mark.parametrize("env, platform, shown", [
    ({"CI": "true"}, "darwin", False), ({}, "darwin", True), ({}, "linux", False),
    ({"DISPLAY": ":0"}, "linux", True), ({"WSL_DISTRO_NAME": "Ubuntu"}, "linux", True), ({"CI": "0"}, "win32", True),
])
def test_a_browser_opens_only_where_someone_may_see_it(monkeypatch, env, platform, shown):
    for name in ("CI", "DISPLAY", "WAYLAND_DISPLAY", "WSL_DISTRO_NAME"):
        monkeypatch.delenv(name, raising=False)
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setattr(browser.sys, "platform", platform)
    monkeypatch.setattr(browser, "_wsl", lambda: "WSL_DISTRO_NAME" in env)
    assert browser.desktop() is shown
