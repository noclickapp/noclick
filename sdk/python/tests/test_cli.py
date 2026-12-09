"""The `noclick` command: argument parsing and the calls each command makes."""

import io
import contextlib
import json
import os
import re
import stat
import subprocess
import sys
import time
import types

import httpx
import pytest

import noclick as nc
from noclick import cli
from noclick._cli.parts import operate
from noclick._cli.spec import load
from platform_helpers import BASE, USER_ID, agent_row, body, listing, operation, user_row

SHA = "3f2a1c9e8b7d6a5f4e3d2c1b0a9f8e7d6c5b4a39"


class FakeKeyring:
    """Stands in for the OS keychain (the real one is never touched in tests)."""

    class KeyringError(Exception):
        pass

    def __init__(self):
        self.saved = {}
        self.errors = types.SimpleNamespace(KeyringError=self.KeyringError)

    def get_password(self, service, user):
        return self.saved.get((service, user))

    def set_password(self, service, user, password):
        self.saved[(service, user)] = password

    def delete_password(self, service, user):
        del self.saved[(service, user)]


@pytest.fixture
def home(monkeypatch, tmp_path, client):
    """A signed-in shell (NOCLICK_API_KEY) with its own config dir, keychain and clock."""
    monkeypatch.setenv("NOCLICK_API_KEY", "nk_live_test")
    monkeypatch.setenv("NOCLICK_API_URL", BASE)
    monkeypatch.setenv("NOCLICK_CONFIG_DIR", str(tmp_path / "config"))
    monkeypatch.delenv("NOCLICK_PROFILE", raising=False)
    keychain = FakeKeyring()
    monkeypatch.setattr(cli, "_keyring", lambda: keychain)
    monkeypatch.setattr(cli, "POLL_S", 0)
    sleeps = []
    monkeypatch.setattr(cli, "_sleep", sleeps.append)
    return types.SimpleNamespace(keychain=keychain, sleeps=sleeps, config=tmp_path / "config")


def run(*argv):
    return cli.main(list(argv))


def stop_after(calls):
    """A ``_sleep`` that ends a follow loop (as Ctrl-C would) on its ``calls``-th call."""
    seen = []

    def sleep(delay):
        seen.append(delay)
        if len(seen) >= calls:
            raise KeyboardInterrupt

    return sleep


def signed_in_with_login(home, monkeypatch, *, store="keychain", key="nk_live_cli9f2c1a77"):
    monkeypatch.delenv("NOCLICK_API_KEY")
    config = {"profiles": {"default": {
        "api_url": BASE, "store": store, "key_id": "key_7", "key_name": "CLI on ana-mbp",
        "key_prefix": key[:12], "email": "ana@acme.test",
    }}}
    home.config.mkdir(parents=True, exist_ok=True)
    (home.config / "config.json").write_text(json.dumps(config))
    home.keychain.set_password("noclick", "default", key)


# --- parsing -------------------------------------------------------------------------


def test_help_lists_the_commands_by_section_and_the_api_as_one_line(capsys):
    with pytest.raises(SystemExit) as done:
        run("--help")
    assert done.value.code == 0
    out = capsys.readouterr().out
    text = " ".join(out.split())
    for command in ("login Sign in", "logout Revoke", "whoami Show", "agents List", "users List", "bucket List",
                    "wait Wait", "env Set", "webhooks Receive", "db Query", "deploy Ship", "link Tie", "status Everything", "logs Print", "domains Search"):
        assert command in text, command
    sections = [line[:-1] for line in out.splitlines() if line.endswith(":") and not line.startswith(" ")]
    assert sections[:7] == ["Start", "Ship", "Configure", "Connect", "Operate", "Everything else", "Teach"]
    assert out.split("Start:\n")[1].startswith("  signup ")
    assert "<area> <operation>" in out and "agent-conversations" not in out
    assert "\n  settings " not in out and "\n  ops " not in out  # old spellings, which work and are listed nowhere
    assert len(out.splitlines()) < 76
    with pytest.raises(SystemExit):
        run("--help", "--all")
    assert "agent-conversations" in capsys.readouterr().out


def test_noclick_alone_says_what_to_run_first_and_who_you_are(home, monkeypatch, tmp_path, capsys):
    monkeypatch.setenv("NOCLICK_API_KEY", "")
    assert run() == 0
    out = capsys.readouterr().out
    assert "noclick login" in out and "noclick deploy" in out and "noclick docs cli" in out
    assert "noclick ls" in out and "noclick resources" in out
    assert "No account? noclick signup --accept-terms" in out
    assert len(out.splitlines()) <= 20
    signed_in_with_login(home, monkeypatch)
    (tmp_path / ".noclick").mkdir()
    (tmp_path / ".noclick" / "project.json").write_text(json.dumps({"app": "booking"}))
    monkeypatch.chdir(tmp_path)
    assert run() == 0
    out = capsys.readouterr().out
    assert "Signed in as ana@acme.test; this folder is linked to booking." in out
    assert "noclick login" not in out and "noclick signup" not in out


def test_a_mistyped_command_names_the_closest_and_exits_2(capsys):
    for argv, said in ((["deplyo"], "Unknown command 'deplyo'. Did you mean: deploy?"),
                       (["secret", "sett"], "Unknown command 'secret sett'. Did you mean: secret set?"),
                       (["agents", "creat"], "Did you mean: agents create, agents chat?")):
        with pytest.raises(SystemExit) as done:
            run(*argv)
        assert done.value.code == 2
        err = capsys.readouterr().err
        assert said in err and "--help" in err and len(err.splitlines()) == 2, err


def test_a_commands_help_ends_with_its_examples(capsys):
    with pytest.raises(SystemExit):
        run("deploy", "--help")
    examples = next(c["examples"] for c in load().commands if c["path"] == ["deploy"])
    out = capsys.readouterr().out
    assert out.rstrip().endswith("Examples:\n" + "\n".join(f"  {e}" for e in examples))
    # The flags every command takes are said once, under their own heading, with what each does.
    assert "Global flags:\n  --profile NAME " in out and "  -h, --help " in out and "--version" not in out


@pytest.mark.parametrize("argv, run_fn, expected", [
    (["whoami", "--json"], cli.cmd_whoami, {"json": True, "auth": False}),
    (["agents", "list", "--all-users", "--limit", "5"], cli.cmd_agents_list, {"all_users": True, "limit": 5}),
    (["agents", "chat", "support", "--user", "user_42", "-m", "hi"], cli.cmd_agents_chat,
     {"name": "support", "user": "user_42", "message": "hi", "conversation": None}),
    (["users", "create", "user_42", "--email", "ana@acme.test", "--spend-cap", "50"], cli.cmd_users_create,
     {"id": "user_42", "email": "ana@acme.test", "spend_cap": 50.0}),
    (["db", "query", "booking-db", "select ?", "-p", "2", "-p", "x", "--write"], cli.cmd_db_query,
     {"database": "booking-db", "sql": "select ?", "param": ["2", "x"], "write": True}),
    (["bucket", "cp", "-r", "./dist", "public-assets:"], cli.cmd_bucket_cp,
     {"src": "./dist", "dst": "public-assets:", "recursive": True}),
    (["logs", "booking", "-f", "--level", "error"], cli.cmd_logs, {"project": "booking", "follow": True, "level": "error"}),
    (["domains", "buy", "acmebooking.com", "--max-price", "15"], cli.cmd_domains_buy,
     {"name": "acmebooking.com", "max_price": 15.0, "years": None}),
    (["webhooks", "listen", "--forward-to", "http://localhost:3000/hooks", "--events", "operation.*,human.answered"],
     cli.cmd_webhooks_listen, {"events": ["operation.*", "human.answered"], "events_user": None}),
    (["wait", "op_1", "--timeout", "30", "--profile", "staging"], operate.cmd_wait,
     {"operation_id": "op_1", "timeout": 30.0, "profile": "staging"}),
])
def test_parses_every_command(argv, run_fn, expected):
    args = cli.build_parser().parse_args(argv)
    assert args.run is run_fn
    for name, value in expected.items():
        assert getattr(args, name) == value, name


def test_money_needs_a_ceiling(capsys):
    with pytest.raises(SystemExit) as done:
        run("domains", "buy", "acmebooking.com")
    assert done.value.code == 2
    assert "--max-price" in capsys.readouterr().err


def test_module_runs_and_imports_without_a_key():
    env = {k: v for k, v in os.environ.items() if not k.startswith("NOCLICK_")}
    version = subprocess.run([sys.executable, "-m", "noclick", "--version"], capture_output=True, text=True, env=env)
    assert version.returncode == 0 and version.stdout.strip() == f"noclick {nc.__version__}"
    assert "cli" not in nc.__all__


# --- signing in ----------------------------------------------------------------------


def test_commands_need_a_key(home, monkeypatch, api, capsys):
    monkeypatch.delenv("NOCLICK_API_KEY")
    route = api.get("/v1/agents").respond(json=listing())
    assert run("agents", "list") == 1
    err = capsys.readouterr().err
    assert "You're not signed in." in err and "  run: noclick login\n" in err
    assert route.call_count == 0


def test_login_runs_the_device_flow_and_keeps_the_key(home, monkeypatch, api, capsys):
    monkeypatch.delenv("NOCLICK_API_KEY")
    start = api.post("/v1/cli/logins").respond(json={
        "object": "cli_login", "device_code": "dc_secret", "user_code": "WDJB-MJHT",
        "verification_url": "https://noclick.com/dashboard/developers/cli",
        "verification_url_complete": "https://noclick.com/dashboard/developers/cli?code=WDJB-MJHT",
        "expires_at": "2026-09-28T10:15:00Z", "interval_s": 5,
    })
    token = api.post("/v1/cli/logins/token").mock(side_effect=[
        httpx.Response(200, json={"object": "cli_login", "status": "pending", "interval_s": 10}),
        httpx.Response(200, json={
            "object": "cli_login", "status": "approved", "key": "nk_live_cli9f2c1a77", "key_id": "key_7",
            "key_name": "CLI on ana-mbp", "email": "ana@acme.test",
        }),
    ])
    assert run("login", "--no-browser") == 0
    out = capsys.readouterr()
    assert "Open https://noclick.com/dashboard/developers/cli and enter the code WDJB-MJHT" in out.out
    assert "Signed in as ana@acme.test." in out.out
    assert body(start.calls.last.request)["client"] == "noclick-cli"
    assert "authorization" not in start.calls.last.request.headers  # there is no key yet
    assert [body(call.request) for call in token.calls] == [{"device_code": "dc_secret"}] * 2
    assert home.sleeps == [5, 10]  # the server's interval, then the slower one it asked for
    assert home.keychain.get_password("noclick", "default") == "nk_live_cli9f2c1a77"
    saved = json.loads((home.config / "config.json").read_text())["profiles"]["default"]
    assert saved == {"api_url": BASE, "store": "keychain", "key_id": "key_7", "key_name": "CLI on ana-mbp",
                     "key_prefix": "nk_live_cli9", "email": "ana@acme.test"}
    assert "nk_live_cli9f2c1a77" not in (home.config / "config.json").read_text()


def test_login_denied_or_expired_is_an_error(home, monkeypatch, api, capsys):
    monkeypatch.delenv("NOCLICK_API_KEY")
    api.post("/v1/cli/logins").respond(json={"device_code": "dc", "user_code": "A-B", "verification_url": "https://x.test"})
    api.post("/v1/cli/logins/token").respond(410, json={"error": {
        "type": "expired", "message": "The code expired.", "next_step": "Run noclick login again."}})
    assert run("login", "--no-browser") == 1
    assert "The code expired." in capsys.readouterr().err
    assert home.keychain.saved == {}


def test_login_without_a_keychain_keeps_the_key_in_a_private_file_and_says_where(home, monkeypatch, api, capsys):
    """``pip install noclick`` then ``noclick login`` failed for want of a keychain library (2026-11-25): with none,
    or a machine with no keychain behind it, or one that refuses, the key goes in the private file, said so. Asked
    for the keychain by name, a missing one refuses before the browser opens."""
    def missing():
        raise cli.CommandError("No OS keychain library is installed.", next_step="pip install keyring")

    monkeypatch.setattr(cli, "_keyring", missing)
    start = api.post("/v1/cli/logins").respond(json={"device_code": "dc", "user_code": "A-B",
                                                     "verification_url": "https://x.test"})
    api.post("/v1/cli/logins/token").respond(json={"status": "approved", "key": "nk_live_filekey123",
                                                   "key_name": "CLI on box"})
    assert run("login", "--store", "keychain") == 1
    assert "No OS keychain" in capsys.readouterr().err and start.call_count == 0

    monkeypatch.delenv("NOCLICK_API_KEY")
    assert run("login", "--no-browser") == 0
    path = home.config / "credentials.json"
    assert f'The key "CLI on box" is in {path} (only you can read it).' in capsys.readouterr().err
    assert cli.resolve_credentials("default").key == "nk_live_filekey123"
    assert json.loads((home.config / "config.json").read_text())["profiles"]["default"]["store"] == "file"

    refusing = FakeKeyring()
    refusing.set_password = lambda *a: (_ for _ in ()).throw(refusing.KeyringError("no Secret Service"))
    monkeypatch.setattr(cli, "_keyring", lambda: refusing)
    path.unlink()
    assert run("login", "--no-browser") == 0
    assert cli.KEYCHAIN_REFUSED in capsys.readouterr().err
    assert json.loads(path.read_text()) == {"default": "nk_live_filekey123"}


def test_a_windows_logon_with_no_credentials_keeps_the_key_in_the_file_and_says_why(home, monkeypatch, api, capsys):
    """Over SSH, or as a service, Windows' Credential Manager answers 1312 and keyring passes its own error through
    (``pywintypes.error``, not a KeyringError): ``noclick setup`` died with a traceback (2026-11-29). Now the key goes
    in the file, said so, and asked for the keychain by name it says why in plain words."""
    class WindowsError(Exception):  # pywintypes.error, as win32ctypes raises it
        def __init__(self, winerror, funcname, strerror):
            super().__init__(winerror, funcname, strerror)
            self.winerror = winerror

    monkeypatch.setitem(sys.modules, "keyring.backends.Windows",
                        types.SimpleNamespace(pywintypes=types.SimpleNamespace(error=WindowsError)))
    no_session = FakeKeyring()
    no_session.set_password = lambda *a: (_ for _ in ()).throw(
        WindowsError(1312, "CredRead", "A specified logon session does not exist."))
    monkeypatch.setattr(cli, "_keyring", lambda: no_session)
    monkeypatch.delenv("NOCLICK_API_KEY")
    api.post("/v1/setup").respond(json={"key": "nk_live_winkey123", "key_name": "Setup key"})
    assert run("setup", "nc_setup_abc", "--store", "keychain") == 1
    assert f"The OS keychain refused: {cli.NO_LOGON_SESSION}" in capsys.readouterr().err
    assert run("setup", "nc_setup_abc") == 0
    assert cli.KEYCHAIN_REFUSED in capsys.readouterr().err
    assert json.loads((home.config / "credentials.json").read_text()) == {"default": "nk_live_winkey123"}


def test_noclick_keychain_off_keeps_every_key_in_the_file_and_never_asks_the_keychain(home, monkeypatch, api, capsys):
    monkeypatch.delenv("NOCLICK_API_KEY")
    monkeypatch.setenv("NOCLICK_KEYCHAIN", "off")
    monkeypatch.setattr(cli, "_keyring", lambda: pytest.fail("asked the keychain"))
    api.post("/v1/cli/logins").respond(json={"device_code": "dc", "user_code": "A-B", "verification_url": "https://x.test"})
    api.post("/v1/cli/logins/token").respond(json={"status": "approved", "key": "nk_live_filekey123", "key_name": "CLI"})
    assert run("login", "--no-browser") == 0
    assert json.loads((home.config / "config.json").read_text())["profiles"]["default"]["store"] == "file"
    assert run("login", "--store", "keychain") == 1
    assert "The OS keychain is off here (NOCLICK_KEYCHAIN=off)." in capsys.readouterr().err


def test_login_can_keep_the_key_in_a_private_file(home, monkeypatch, api):
    monkeypatch.delenv("NOCLICK_API_KEY")
    api.post("/v1/cli/logins").respond(json={"device_code": "dc", "user_code": "A-B", "verification_url": "https://x.test"})
    api.post("/v1/cli/logins/token").respond(json={"status": "approved", "key": "nk_live_filekey123", "email": "a@b.test"})
    assert run("login", "--store", "file", "--no-browser") == 0
    path = home.config / "credentials.json"
    assert json.loads(path.read_text()) == {"default": "nk_live_filekey123"}
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    assert cli.resolve_credentials("default").key == "nk_live_filekey123"


def test_a_scope_a_key_holds_only_when_named_is_asked_for_by_signing_in_again(home, monkeypatch, api, capsys):
    """``noclick shell --agent`` needs ``agents:terminal``, which a login's key lacks: the refusal says to sign in
    again asking for it, ``login --scope`` asks for it (the page shows it before it's approved), and whoami lists it."""
    refused = {"error": {"type": "permission_denied", "message": "This key lacks the 'agents:terminal' scope.",
                         "next_step": "Create a platform key that includes the 'agents:terminal' scope.",
                         "scope": "agents:terminal", "named_only": True}}
    api.get("/v1/agents").respond(403, json=refused)
    assert run("agents", "list") == 4
    err = capsys.readouterr().err
    assert "Create a platform key" in err and "noclick login --scope" not in err  # NOCLICK_API_KEY is no login

    signed_in_with_login(home, monkeypatch)
    assert run("agents", "list", "--profile", "default") == 4
    err = capsys.readouterr().err
    assert "Sign in again asking for it." in err and "  run: noclick login --scope agents:terminal --profile default\n" in err

    start = api.post("/v1/cli/logins").respond(json={
        "device_code": "dc", "user_code": "A-B", "verification_url": "https://x.test",
        "requested_scopes": ["agents:terminal"]})
    api.post("/v1/cli/logins/token").respond(json={"status": "approved", "key": "nk_live_filekey123"})
    assert run("login", "--no-browser", "--scope", "agents:terminal", "--scope", "agents:terminal") == 0
    assert "It also asks for agents:terminal: approve it only if you meant to." in capsys.readouterr().out
    assert body(start.calls.last.request)["scopes"] == ["agents:terminal"]

    api.get("/v1/status").respond(json=status_of({"id": ACCOUNT_ID, "name": None, "email": "a@b.test",
                                                  "acting_for": None}) | {"caller": {"named_scopes": ["agents:terminal"]}})
    assert run("whoami") == 0
    assert "Scopes   agents:terminal\n" in capsys.readouterr().out
    assert run("whoami", "--json") == 0
    assert json.loads(capsys.readouterr().out)["named_scopes"] == ["agents:terminal"]


ACCOUNT_ID = "6b3f1d2e-4a5c-4e7f-9a1b-2c3d4e5f6a7b"


def status_of(account):
    return {"object": "status", "account": account, "user_id": None}


def test_whoami_names_the_account_the_api_says_the_key_is_in(home, monkeypatch, api, capsys):
    """The account comes from the API, not from what login stored: a key kept for one account (or a
    NOCLICK_API_KEY set for another) names the one it really acts in."""
    status = api.get("/v1/status").respond(json=status_of(
        {"id": ACCOUNT_ID, "name": "Ana Lima", "email": "ana@acme.test", "acting_for": None}))
    assert run("whoami") == 0
    out = capsys.readouterr().out
    assert out.splitlines()[0] == f"Account  Ana Lima, ana@acme.test ({ACCOUNT_ID})"
    assert "nk_live_test…, from NOCLICK_API_KEY" in out and f"API      {BASE}" in out
    assert status.calls.last.request.headers["authorization"] == "Bearer nk_live_test"
    assert "noclick-user" not in status.calls.last.request.headers

    signed_in_with_login(home, monkeypatch)
    api.get("/v1/status").respond(json=status_of(
        {"id": ACCOUNT_ID, "name": None, "email": "ops@acme.test", "acting_for": None}))
    assert run("whoami") == 0
    out = capsys.readouterr().out
    assert f"Account  ops@acme.test ({ACCOUNT_ID})" in out and "ana@acme.test" not in out
    assert "Key      CLI on ana-mbp (nk_live_cli9…), in the OS keychain" in out
    assert status.calls.last.request.headers["authorization"] == "Bearer nk_live_cli9f2c1a77"

    monkeypatch.setenv("NOCLICK_API_KEY", "nk_live_ci00000000")
    assert run("whoami", "--json") == 0
    captured = capsys.readouterr()
    shown = json.loads(captured.out)
    assert shown["source"] == "env" and shown["account"]["email"] == "ops@acme.test"
    assert "overrides the login stored for this profile (ana@acme.test)" in captured.err


def test_whoami_names_the_user_a_key_acts_for_and_never_the_account(home, api, capsys):
    api.get("/v1/status").respond(json=status_of(
        {"id": None, "name": None, "email": None,
         "acting_for": {"id": USER_ID, "name": "Bo Diaz", "email": "bo@acme.test"}}))
    assert run("whoami") == 0
    out = capsys.readouterr().out
    assert out.splitlines()[0] == f"User     {USER_ID} (Bo Diaz, bo@acme.test): the key acts for this user, not the account"
    assert "Account" not in out


def test_whoami_says_which_key_the_api_refused(home, api, capsys):
    api.get("/v1/status").respond(401, json={"error": {
        "type": "unauthenticated", "message": "This API key was revoked.", "next_step": "Run noclick login."}})
    assert run("whoami") == 1
    captured = capsys.readouterr()
    assert "nk_live_test…, from NOCLICK_API_KEY" in captured.out and "Account" not in captured.out
    assert "This key isn't valid: run noclick login." in captured.err and "This API key was revoked." in captured.err


def test_the_stored_key_signs_calls_on_its_own_api(home, monkeypatch, api):
    signed_in_with_login(home, monkeypatch)
    monkeypatch.delenv("NOCLICK_API_URL")
    route = api.get("/v1/users").respond(json=listing())
    assert run("users", "list") == 0
    assert route.calls.last.request.headers["authorization"] == "Bearer nk_live_cli9f2c1a77"


def test_logout_revokes_the_key_then_forgets_it(home, monkeypatch, api, capsys):
    signed_in_with_login(home, monkeypatch)
    revoke = api.delete("/v1/keys/current").respond(204)
    assert run("logout") == 0
    assert revoke.calls.last.request.headers["authorization"] == "Bearer nk_live_cli9f2c1a77"
    assert "Revoked the key \"CLI on ana-mbp\"." in capsys.readouterr().err
    assert home.keychain.saved == {}
    assert json.loads((home.config / "config.json").read_text()) == {"profiles": {}}


def test_logout_forgets_a_key_already_revoked_but_keeps_one_it_could_not_revoke(home, monkeypatch, api, capsys):
    signed_in_with_login(home, monkeypatch)
    api.delete("/v1/keys/current").respond(403, json={"error": {"type": "permission_denied", "message": "No."}})
    assert run("logout") == cli.exits.REFUSED
    assert home.keychain.saved  # kept, so you can retry
    api.delete("/v1/keys/current").respond(401, json={"error": {"type": "unauthenticated", "message": "Revoked."}})
    assert run("logout") == 0
    assert "already revoked" in capsys.readouterr().err and home.keychain.saved == {}


# --- agents, users, operations ------------------------------------------------------


def test_agents_list_prints_a_table_or_json(home, api, capsys):
    route = api.get("/v1/agents").respond(json=listing(agent_row(), agent_row(id="ag_2", name="concierge",
                                                                           user_id=USER_ID)))
    assert run("agents", "list") == 0
    out = capsys.readouterr().out.splitlines()
    assert out[0].split() == ["NAME", "MODEL", "USER", "CREATED", "ID"]
    assert out[1].split()[:3] == ["support", "openrouter/x", "account"]
    assert out[2].split()[:3] == ["concierge", "openrouter/x", USER_ID]
    assert "NoClick-User" not in route.calls.last.request.headers

    assert run("agents", "list", "--all-users", "--json") == 0
    assert route.calls.last.request.url.params["user_id"] == "all"
    assert [a["name"] for a in json.loads(capsys.readouterr().out)] == ["support", "concierge"]

    assert run("agents", "list", "--user", "user_42") == 0
    assert route.calls.last.request.headers["NoClick-User"] == "user_42"


def _reply(text, conversation="conv_1", tools=()):
    return operation("op_m", kind="agent.message", status="succeeded", result={
        "text": text, "conversation": conversation, "tool_calls": [{"tool": t} for t in tools]})


def test_agents_chat_sends_one_message(home, api, capsys):
    api.get("/v1/agents").respond(json=listing(agent_row()))
    send = api.post("/v1/agents/ag_1/messages").respond(202, json=_reply("Lemon cake today.", tools=["search"]))
    assert run("agents", "chat", "support", "-m", "What's on?", "--user", "user_42") == 0
    out = capsys.readouterr()
    assert out.out == "Lemon cake today.\n"
    assert "(search)" in out.err and "continue it with --conversation conv_1" in out.err
    assert body(send.calls.last.request) == {"text": "What's on?"}
    assert send.calls.last.request.headers["NoClick-User"] == "user_42"


def test_agents_chat_as_a_user_prefers_their_own_agent_to_the_accounts(home, api, capsys):
    api.get("/v1/agents").respond(json=listing(agent_row(), agent_row(id="ag_2", user_id="user_42")))
    send = api.post("/v1/agents/ag_2/messages").respond(202, json=_reply("Yours."))
    assert run("agents", "chat", "support", "-m", "hi", "--user", "user_42") == 0
    assert send.call_count == 1 and capsys.readouterr().out == "Yours.\n"
    api.get("/v1/agents").respond(json=listing())
    assert run("agents", "chat", "ghost", "-m", "hi") == 1
    # An expired agent of the name takes no turns: the account's live one answers.
    api.get("/v1/agents").respond(json=listing(agent_row(id="ag_3", user_id="user_42", status="expired"), agent_row()))
    account = api.post("/v1/agents/ag_1/messages").respond(202, json=_reply("The account's."))
    assert run("agents", "chat", "support", "-m", "hi", "--user", "user_42") == 0
    assert account.call_count == 1


def test_agents_chat_keeps_the_thread_across_piped_lines(home, api, monkeypatch, capsys):
    api.get("/v1/agents").respond(json=listing(agent_row()))
    send = api.post("/v1/agents/ag_1/messages").mock(side_effect=[
        httpx.Response(202, json=_reply("Hi Ana.")), httpx.Response(202, json=_reply("Booked.")),
    ])
    monkeypatch.setattr(sys, "stdin", io.StringIO("hello\n\nbook Friday\n/exit\nnever sent\n"))
    assert run("agents", "chat", "support") == 0
    assert [body(c.request) for c in send.calls] == [
        {"text": "hello"}, {"text": "book Friday", "conversation": "conv_1"},
    ]
    assert capsys.readouterr().out == "Hi Ana.\nBooked.\n"


def test_agents_send_uploads_its_files_and_sends_them_in_one_call(home, api, tmp_path, monkeypatch, capsys):
    report = tmp_path / "q3.csv"
    report.write_text("month,total\nJuly,10\n")
    api.get("/v1/agents").respond(json=listing(agent_row()))
    upload = api.post("/v1/agents/ag_1/attachments").respond(201, json={
        "object": "agent_attachment", "id": "att_1", "name": "q3.csv", "mime_type": "text/csv", "size_bytes": 21,
        "url": "https://files.test/q3.csv"})
    send = api.post("/v1/agents/ag_1/messages").respond(202, json=_reply("July was slow."))
    assert run("agents", "send", "support", "What stands out?", "--file", str(report), "--conversation", "desk") == 0
    assert upload.calls.last.request.url.params["name"] == "q3.csv" and upload.calls.last.request.content == \
        report.read_bytes()
    assert body(send.calls.last.request) == {"text": "What stands out?", "conversation": "desk",
                                             "attachments": ["att_1"]}
    assert capsys.readouterr().out == "July was slow.\n"
    # A text too long to type comes from stdin.
    monkeypatch.setattr(sys, "stdin", io.StringIO("the whole brief\n"))
    assert run("agents", "send", "support", "-") == 0
    assert body(send.calls.last.request) == {"text": "the whole brief\n"}


def test_users_list_and_create(home, api, capsys):
    listed = api.get("/v1/users").respond(json=listing(user_row(name="Ana Silva", email="ana@acme.test")))
    assert run("users", "list", "--q", "ana", "--limit", "5") == 0
    assert listed.calls.last.request.url.params["q"] == "ana"
    assert "user_42" in capsys.readouterr().out

    create = api.post("/v1/users").respond(201, json=user_row("globex"))
    assert run("users", "create", "globex", "--name", "Globex", "--spend-cap", "200") == 0
    assert body(create.calls.last.request) == {"id": "globex", "name": "Globex", "spend_cap_usd_per_month": 200.0}
    assert capsys.readouterr().out.strip() == "globex"


def _ended(api, op_id, **fields):
    """An operation that has ended, as both reads of it answer."""
    done = operation(op_id, **fields)
    api.get(f"/v1/operations/{op_id}").respond(json=done)
    api.get(f"/v1/operations/{op_id}/wait").respond(json=done)


def test_wait_prints_the_result_and_ops_wait_is_its_old_spelling(home, api, capsys):
    _ended(api, "op_1", kind="agent.message", status="succeeded", result={"text": "Done.", "conversation": "c"})
    for spelled in (["wait", "op_1"], ["ops", "wait", "op_1"]):
        assert run(*spelled) == 0
        out = capsys.readouterr()
        assert out.out == "Done.\n" and "agent.message succeeded" in out.err

    _ended(api, "op_2", kind="x.y", status="succeeded", result={"n": 1})
    assert run("wait", "op_2", "--json") == 0
    assert json.loads(capsys.readouterr().out)["result"] == {"n": 1}


def test_wait_exit_codes(home, api, capsys):
    _ended(api, "op_f", status="failed", error={"type": "operation_failed", "message": "The build failed."})
    assert run("wait", "op_f") == 1
    assert "error: The build failed." in capsys.readouterr().err

    api.get("/v1/operations/op_r").respond(json=operation("op_r", status="running"))
    assert run("wait", "op_r", "--timeout", "0") == cli.exits.TIMED_OUT


# --- databases and storage ------------------------------------------------------------

DB = {"object": "database", "id": "db_1", "name": "booking-db", "engine": "sqlite", "status": "ready",
      "size_bytes": 1_800_000_000, "table_count": 4, "user_id": None, "created_at": "2026-09-01T10:00:00Z"}


def test_db_query_reads_unless_told_to_write(home, api, capsys):
    lookup = api.get("/v1/databases").respond(json=listing(DB))
    query = api.post("/v1/databases/db_1/query").mock(side_effect=[
        httpx.Response(200, json={"columns": ["id", "guest"], "rows": [{"id": 42, "guest": "Ana"}],
                                  "rows_read": 1, "rows_written": 0, "duration_ms": 3.2}),
        httpx.Response(200, json={"columns": [], "rows": [], "rows_read": 0, "rows_written": 1, "duration_ms": 4}),
    ])
    assert run("db", "query", "booking-db", "select id, guest from bookings where id = ?", "-p", "42") == 0
    assert lookup.calls.last.request.url.params["name"] == "booking-db"
    assert body(query.calls.last.request) == {
        "sql": "select id, guest from bookings where id = ?", "params": [42], "read_only": True}
    out = capsys.readouterr()
    assert out.out.splitlines() == ["id  guest", "42  Ana"] and "1 row (3 ms)" in out.err

    assert run("db", "query", "booking-db", "update bookings set guest = ? where id = 42", "-p", "Bo", "--write") == 0
    assert body(query.calls.last.request) == {"sql": "update bookings set guest = ? where id = 42", "params": ["Bo"]}
    assert "1 row written (4 ms)" in capsys.readouterr().err


def test_db_shell_runs_statements_and_dot_commands(home, api, monkeypatch, capsys):
    api.get("/v1/databases").respond(json=listing(DB))
    api.get("/v1/databases/db_1/schema").respond(json={"data": [{"name": "bookings", "row_count": 18204, "columns": [
        {"name": "id", "type": "integer", "nullable": False, "primary_key": True},
        {"name": "guest", "type": "text", "nullable": True}]}]})
    query = api.post("/v1/databases/db_1/query").mock(side_effect=[
        httpx.Response(400, json={"error": {"type": "invalid_request", "message": "no such table: guests"}}),
        httpx.Response(200, json={"columns": ["n"], "rows": [{"n": 1}], "duration_ms": 1}),
    ])
    monkeypatch.setattr(sys, "stdin", io.StringIO(".tables\n.schema bookings\nselect * from guests;\nselect 1\n as n;\n.quit\n"))
    assert run("db", "shell", "booking-db") == 0
    out = capsys.readouterr()
    assert "bookings  18204" in out.out and "  id  integer primary key" in out.out and "  guest  text" in out.out
    assert "error: no such table: guests" in out.err  # the shell stays open after a SQL error
    assert body(query.calls.last.request) == {"sql": "select 1\n as n;", "read_only": True}


def test_a_service_not_enabled_yet_says_so(home, api, capsys):
    api.get("/v1/databases").respond(409, json={"error": {
        "type": "not_available", "message": "Databases aren't enabled on this deployment yet.",
        "next_step": "Try again once they are."}}, headers={"X-Request-Id": "req_9"})
    assert run("db", "query", "booking-db", "select 1") == 1
    err = capsys.readouterr().err
    assert "error: Databases aren't enabled on this deployment yet." in err and "request id: req_9" in err


BUCKET = {"object": "bucket", "id": "bkt_1", "name": "uploads", "public": False, "size_bytes": 42_100_000_000,
          "object_count": 18204, "user_id": None, "created_at": "2026-09-01T10:00:00Z"}


def _objects(request):
    """GET /objects lists without ``key`` and reads one file with it."""
    params = request.url.params
    if "key" in params:
        return httpx.Response(200, content=b"%PDF-0042")
    return httpx.Response(200, json=listing(
        {"key": "invoices/", "folder": True},
        {"key": "invoices/0042.pdf", "size": 9, "updated_at": "2026-09-27T08:00:00Z"},
    ))


def test_bucket_ls_lists_buckets_then_one_level(home, api, capsys):
    buckets = api.get("/v1/buckets").respond(json=listing(BUCKET))
    objects = api.get("/v1/buckets/bkt_1/objects").mock(side_effect=_objects)
    assert run("bucket", "ls") == 0
    assert "name" not in buckets.calls.last.request.url.params
    assert "uploads  no      42.1 GB  18204" in capsys.readouterr().out

    assert run("bucket", "ls", "uploads/invoices/") == 0
    params = objects.calls.last.request.url.params
    assert (params["prefix"], params["delimiter"]) == ("invoices/", "/")
    out = capsys.readouterr().out.splitlines()
    assert out[1].split() == ["-", "-", "invoices/"] and out[2].split()[-1] == "invoices/0042.pdf"

    assert run("bucket", "ls", "uploads:invoices/", "-r") == 0
    assert "delimiter" not in objects.calls.last.request.url.params


def test_bucket_cp_uploads_and_downloads(home, api, tmp_path, capsys):
    api.get("/v1/buckets").respond(json=listing(BUCKET))
    put = api.put("/v1/buckets/bkt_1/objects").respond(json={"key": "invoices/0042.pdf", "size": 9})
    read = api.get("/v1/buckets/bkt_1/objects").mock(side_effect=_objects)
    pdf = tmp_path / "0042.pdf"
    pdf.write_bytes(b"%PDF-0042")

    assert run("bucket", "cp", str(pdf), "uploads:invoices/") == 0
    params = put.calls.last.request.url.params
    assert (params["key"], params["content_type"]) == ("invoices/0042.pdf", "application/pdf")
    assert put.calls.last.request.content == b"%PDF-0042"

    site = tmp_path / "dist"
    (site / "css").mkdir(parents=True)
    (site / "index.html").write_text("<h1>hi</h1>")
    (site / "css" / "app.css").write_text("h1{}")
    assert run("bucket", "cp", "-r", str(site), "uploads:site") == 0
    assert [c.request.url.params["key"] for c in put.calls[-2:]] == ["site/css/app.css", "site/index.html"]

    out_dir = tmp_path / "down"
    out_dir.mkdir()
    assert run("bucket", "cp", "uploads:invoices/0042.pdf", str(out_dir)) == 0
    assert read.calls.last.request.url.params["key"] == "invoices/0042.pdf"
    assert (out_dir / "0042.pdf").read_bytes() == b"%PDF-0042"


def test_bucket_cp_needs_exactly_one_bucket_side(home, api, capsys):
    route = api.get("/v1/buckets").respond(json=listing(BUCKET))
    assert run("bucket", "cp", "a.txt", "b.txt") == 1
    assert "exactly one side is bucket:key" in capsys.readouterr().err and route.call_count == 0


# --- apps -----------------------------------------------------------------------------

PROJECT = {"object": "project", "id": "prj_1", "name": "booking", "url": "https://booking.noclick.site",
           "repo_id": "repo_1", "production_branch": "main", "user_id": None}
DEPLOYMENT = {"object": "deployment", "id": "dep_1", "project_id": "prj_1", "branch": "main", "commit": SHA,
              "status": "ready", "url": "https://booking.noclick.site", "production": True}


class FakeGit:
    def __init__(self, *, dirty="", branch="main", push_stderr=None):
        self.calls = []
        self.outputs = {"rev-parse --show-toplevel": "/work/booking", "status": dirty, "symbolic-ref": branch,
                        "rev-parse HEAD": SHA}
        self.push_stderr = push_stderr

    def __call__(self, *args, cwd=None, env=None):
        self.calls.append((args, env))
        if args[0] == "push" and self.push_stderr:
            raise cli.CommandError("push failed", details={"stderr": self.push_stderr})
        for prefix, output in self.outputs.items():
            if " ".join(args).startswith(prefix):
                return output
        return ""


WARNED = {**DEPLOYMENT, "warning": "It's live, but https://booking.noclick.site/ answered 404: there's no home page.",
          "next_step": "Publish the folder holding index.html, then deploy again."}


def test_a_wait_on_a_deploy_live_but_failing_its_check_prints_the_warning_and_exits_1(home, api, capsys):
    """The CLI once printed the URL and "Ready" and exited 0 for a site whose / answered 404 (2026-11-19)."""
    # A deploy waited on later says its check as the deploy does.
    _ended(api, "op_d", kind="project.deploy", status="succeeded", result=WARNED)
    assert run("wait", "op_d") == 1
    assert f"next step: {WARNED['next_step']}" in capsys.readouterr().err
    assert run("wait", "op_d", "--json") == 1  # the same exit, whatever it prints
    assert json.loads(capsys.readouterr().out)["result"]["warning"] == WARNED["warning"]

    # A promote (a rollback too) is looked at as a deploy is, and a wait on one reads the same way.
    _ended(api, "op_p", kind="deployment.promote", status="succeeded", result=WARNED)
    assert run("wait", "op_p") == 1
    assert f"warning: {WARNED['warning']}" in capsys.readouterr().err


@pytest.mark.skipif(subprocess.run(["git", "--version"], capture_output=True).returncode != 0, reason="needs git")
def test_a_push_to_a_git_endpoint_that_sends_nothing_gives_up_saying_so(tmp_path, monkeypatch):
    """Real git against a socket that takes the request and never answers: the push ends, never waits on."""
    import socket
    import threading
    import time

    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    listener.listen()
    held = []
    threading.Thread(target=lambda: held.append(listener.accept()), daemon=True).start()
    work = tmp_path / "app"
    work.mkdir()
    for args in (["init", "-q", "-b", "main"], ["-c", "user.email=a@b.c", "-c", "user.name=A", "commit", "-q",
                                                "--allow-empty", "-m", "start"]):
        subprocess.run(["git", *args], cwd=work, check=True)
    monkeypatch.setattr(cli, "GIT_GIVE_UP_S", 2)
    started = time.monotonic()
    try:
        with pytest.raises(cli.CommandError) as gave_up:
            cli._push(str(work), f"http://t:secret@127.0.0.1:{listener.getsockname()[1]}/app.git", "main")
    finally:
        listener.close()
    assert time.monotonic() - started < 30
    assert gave_up.value.message == "The repo's git endpoint sent nothing for 2 seconds, so the push gave up."
    assert gave_up.value.next_step == "Deploy again."


def test_logs_follows_from_the_last_line(home, api, monkeypatch, capsys):
    api.get("/v1/projects").respond(json=listing(PROJECT))
    booking_failed = {"at": "2026-09-28T10:00:00Z", "level": "error", "message": "POST /book 500"}
    logs = api.get("/v1/projects/prj_1/logs").mock(side_effect=[
        httpx.Response(200, json=listing(booking_failed)),
        httpx.Response(200, json=listing(  # read from the last line's time, so it comes back once more
            booking_failed, {"at": "2026-09-28T10:00:02Z", "level": "error", "message": "POST /pay 502"})),
    ])
    monkeypatch.setattr(cli, "_sleep", stop_after(2))
    assert run("logs", "booking", "--follow", "--level", "error") == 0
    first, second = (c.request.url.params for c in logs.calls)
    assert "since" not in first and first["level"] == "error"
    assert second["since"].startswith("2026-09-28T10:00:00")
    lines = capsys.readouterr().out.splitlines()
    assert [line.split("  ", 1)[1] for line in lines] == ["ERROR  POST /book 500", "ERROR  POST /pay 502"]


# --- domains --------------------------------------------------------------------------


def test_domains_search_prints_prices(home, api, capsys):
    search = api.get("/v1/domains/search").respond(json=listing(
        {"name": "acmebooking.com", "available": True, "price_usd": 11.25, "renewal_usd": 12.5, "premium": False},
        {"name": "acmebooking.app", "available": False}))
    assert run("domains", "search", "acmebooking", "--tld", "com", "--tld", "app") == 0
    assert search.calls.last.request.url.params["tlds"] == "com,app"
    out = capsys.readouterr().out.splitlines()
    assert out[1].split() == ["acmebooking.com", "yes", "$11.25", "$12.50", "no"]


def test_domains_buy_for_a_user_registers_it_to_them_and_waits_through_approval(home, api, capsys, tmp_path):
    ana = {"name": "Ana Silva", "email": "ana@example.com", "phone": "+14155550123", "address": "500 Market St",
           "city": "San Francisco", "region": "CA", "postal_code": "94105", "country": "US",
           "agreement_accepted_at": "2026-10-02T09:30:00+00:00"}
    (tmp_path / "ana.json").write_text(json.dumps(ana))
    buy = api.post("/v1/domains").respond(202, json=operation(
        "op_dom", kind="domain.buy", status="awaiting_human", price_usd=14))
    api.get("/v1/operations/op_dom").mock(side_effect=[
        httpx.Response(200, json=operation("op_dom", kind="domain.buy", status="awaiting_human")),
        httpx.Response(200, json=operation("op_dom", kind="domain.buy", status="succeeded", result={"domain": {
            "object": "domain", "id": "dom_1", "name": "anasilva.dev", "status": "active",
            "expires_at": "2027-09-28T10:00:00Z"}}, updated_at="2026-09-28T10:05:00Z")),
    ])
    assert run("domains", "buy", "anasilva.dev", "--max-price", "15", "--user", "user_42",
               "--registrant", str(tmp_path / "ana.json")) == 0
    request = buy.calls.last.request
    assert body(request) == {"name": "anasilva.dev", "max_price_usd": 15.0, "auto_renew": True, "registrant": ana}
    assert request.headers["NoClick-User"] == "user_42"
    out = capsys.readouterr()
    assert out.out == "anasilva.dev\n"
    assert "Waiting for someone to approve the purchase" in out.err and "/pay/" not in out.err
    assert "anasilva.dev is yours (active)" in out.err


def test_domains_buy_for_a_user_without_details_uses_their_registrant_profile(home, api, capsys):
    buy = api.post("/v1/domains").respond(202, json=operation("op_dom", kind="domain.buy", status="running"))
    assert run("domains", "buy", "anasilva.dev", "--max-price", "15", "--user", "user_42", "--no-wait") == 0
    request = buy.calls.last.request
    assert body(request) == {"name": "anasilva.dev", "max_price_usd": 15.0, "auto_renew": True}
    assert request.headers["NoClick-User"] == "user_42"


def test_domains_buy_for_the_account_uses_its_default_registrant(home, api, capsys):
    buy = api.post("/v1/domains").respond(202, json=operation("op_dom", kind="domain.buy", status="running"))
    assert run("domains", "buy", "acmebooking.com", "--max-price", "15", "--years", "2", "--no-wait") == 0
    assert body(buy.calls.last.request) == {"name": "acmebooking.com", "max_price_usd": 15.0, "years": 2,
                                            "auto_renew": True}
    assert capsys.readouterr().out == "op_dom\n"


def test_domains_buy_refused_above_the_ceiling(home, api, capsys):
    api.post("/v1/domains").respond(402, json={"error": {
        "type": "price_exceeded", "message": "acmebooking.com costs $89.00, above your $15.00 ceiling."}})
    assert run("domains", "buy", "acmebooking.com", "--max-price", "15") == cli.exits.REFUSED
    assert "above your $15.00 ceiling" in capsys.readouterr().err


# --- webhooks ----------------------------------------------------------------------


def test_webhooks_listen_forwards_each_event_signed(home, api, monkeypatch, capsys):
    event = {"object": "event", "id": "evt_1", "type": "operation.succeeded", "data": {"id": "op_1"},
             "user_id": None, "created_at": "2026-09-28T10:00:01Z"}
    events = api.get("/v1/events").mock(side_effect=[
        httpx.Response(200, json=listing(event)),
        httpx.Response(200, json=listing(event)),  # `since` is inclusive: the boundary event comes back once more
    ])
    local = api.post("http://localhost:3000/hooks").respond(204)
    monkeypatch.setattr(cli, "_sleep", stop_after(2))
    assert run("webhooks", "listen", "--forward-to", "http://localhost:3000/hooks", "--events", "operation.*",
               "--secret", "nk_whsec_test") == 0
    first, second = (c.request.url.params for c in events.calls)
    assert (first["type"], first["user_id"]) == ("operation.*", "all")
    assert second["since"].startswith("2026-09-28T10:00:01")
    assert local.call_count == 1
    delivered = local.calls.last.request
    got = nc.Webhook.verify(delivered.content, delivered.headers, "nk_whsec_test")
    assert (got.id, got.type) == ("evt_1", "operation.succeeded")
    [line] = capsys.readouterr().out.splitlines()
    assert line.split()[1:] == ["operation.succeeded", "evt_1", "->", "204", "No", "Content"]


def test_webhooks_listen_reports_an_unreachable_receiver(home, api, monkeypatch, capsys):
    events = api.get("/v1/events").respond(json=listing({"object": "event", "id": "evt_2", "type": "human.answered",
                                                         "data": {}, "created_at": "2026-09-28T10:00:01Z"}))
    api.post("http://localhost:3999/hooks").mock(side_effect=httpx.ConnectError("refused"))
    monkeypatch.setattr(cli, "_sleep", stop_after(1))
    assert run("webhooks", "listen", "--forward-to", "http://localhost:3999/hooks", "--user", "user_42") == 0
    assert events.calls.last.request.url.params["user_id"] == "user_42"
    out = capsys.readouterr()
    assert "evt_2  -> failed: ConnectError" in out.out
    assert "Signing secret for this session: nk_whsec_" in out.err


def test_push_and_rejection_with_real_git(tmp_path, monkeypatch):
    for name, value in {"GIT_AUTHOR_NAME": "Ana", "GIT_AUTHOR_EMAIL": "ana@acme.test", "GIT_COMMITTER_NAME": "Ana",
                        "GIT_COMMITTER_EMAIL": "ana@acme.test"}.items():
        monkeypatch.setenv(name, value)
    remote, work, other = tmp_path / "remote.git", tmp_path / "booking", tmp_path / "other"
    subprocess.run(["git", "init", "--bare", "-q", "-b", "main", str(remote)], check=True)
    subprocess.run(["git", "init", "-q", "-b", "main", str(work)], check=True)
    (work / "app.py").write_text("print('v1')\n")
    cli._git("add", ".", cwd=str(work))
    cli._git("commit", "-qm", "v1", cwd=str(work))

    cli._push(str(work), remote.as_uri(), "main")
    assert cli._git("rev-parse", "main", cwd=str(remote)) == cli._git("rev-parse", "HEAD", cwd=str(work))
    assert "remote.git" not in (work / ".git" / "config").read_text()  # the URL was never saved

    subprocess.run(["git", "clone", "-q", remote.as_uri(), str(other)], check=True)
    (other / "sign_in.py").write_text("# committed by an app service\n")
    cli._git("add", ".", cwd=str(other))
    cli._git("commit", "-qm", "Add sign-in", cwd=str(other))
    cli._push(str(other), remote.as_uri(), "main")  # the repo moves on without this checkout
    with pytest.raises(nc.Conflict) as refused:
        cli._push(str(work), remote.as_uri(), "main")
    assert "git merge noclick/main" in refused.value.next_step
    assert cli._git("log", "-1", "--format=%s", "noclick/main", cwd=str(work)) == "Add sign-in"


# --- machines ------------------------------------------------------------------

MACHINE_ID = "3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b40"


class _Tty:
    """A terminal for the CLI's stdin: the slave end of a real PTY."""

    def __init__(self, fd):
        self._fd = fd

    def fileno(self):
        return self._fd

    def isatty(self):
        return True


def test_machines_ssh_opens_the_machines_shell_in_this_terminal(home, api, monkeypatch, capsys):
    import pty
    import threading

    from websockets.sync.server import serve

    seen = {}

    def shell(socket):
        seen["auth"] = json.loads(socket.recv())
        socket.send(json.dumps({"type": "ready", "state": "open", "cols": 100, "rows": 30}))
        seen["typed"] = socket.recv()
        socket.send(b"noclick@support-box:~$ " + seen["typed"])
        socket.send(json.dumps({"type": "state", "state": "exited", "reason": "exited", "exit_code": 3}))
        socket.close(4410, "The shell ended.")

    server = serve(shell, "127.0.0.1", 0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.socket.getsockname()[1]
    api.get("/v1/machines").respond(json=listing({"object": "machine", "id": MACHINE_ID, "name": "support-box",
                                                  "kind": "noclick", "status": "running"}))
    opened = api.post(f"/v1/machines/{MACHINE_ID}/shell").respond(json={
        "object": "machine_shell", "machine_id": MACHINE_ID, "url": f"ws://127.0.0.1:{port}/v1/terminals/attach",
        "token": "tok_1", "token_expires_at": "2026-11-16T10:02:00Z", "idle_limit_s": 900})
    master, slave = pty.openpty()
    monkeypatch.setattr(sys, "stdin", _Tty(slave))
    os.write(master, b"df -h\r")

    def screen():  # the terminal emulator's side reads what the terminal echoes, so its output drains
        try:
            while os.read(master, 4096):
                pass
        except OSError:
            return
    threading.Thread(target=screen, daemon=True).start()
    try:
        assert run("machines", "ssh", "support-box") == 3
    finally:
        server.shutdown()
        os.write(master, b"x\n")  # wakes the CLI's reader (cooked again) on its closed socket, which then ends
        time.sleep(0.2)
        os.close(slave)
        os.close(master)
    assert opened.called and seen["auth"]["token"] == "tok_1" and seen["auth"]["type"] == "auth"
    assert seen["typed"].startswith(b"df -h")
    assert "noclick@support-box:~$ df -h" in capsys.readouterr().out


def test_machines_ssh_renews_its_shell_in_place_when_asked(home, api, monkeypatch, capsys):
    import pty
    import threading

    from websockets.sync.server import serve

    seen = {"other": []}

    def shell(socket):
        seen["auth"] = json.loads(socket.recv())
        socket.send(json.dumps({"type": "ready", "state": "open", "cols": 100, "rows": 30}))
        socket.send(json.dumps({"type": "renew"}))
        while "renew" not in seen:  # what's typed meanwhile still comes in; no answer within seconds fails the test
            message = socket.recv(timeout=5)
            said = json.loads(message) if isinstance(message, str) else {}
            if said.get("type") == "renew":
                seen["renew"] = said
            else:
                seen["other"].append(message)
        socket.send(json.dumps({"type": "renewed"}))
        socket.send(b"still here\r\n")
        socket.send(json.dumps({"type": "state", "state": "exited", "reason": "exited", "exit_code": 0}))
        socket.close(4410, "The shell ended.")

    server = serve(shell, "127.0.0.1", 0)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.socket.getsockname()[1]
    api.get("/v1/machines").respond(json=listing({"object": "machine", "id": MACHINE_ID, "name": "support-box",
                                                  "kind": "noclick", "status": "running"}))
    view = {"object": "machine_shell", "machine_id": MACHINE_ID, "url": f"ws://127.0.0.1:{port}/v1/terminals/attach",
            "token_expires_at": "2026-11-16T10:02:00Z", "idle_limit_s": 900}
    opened = api.post(f"/v1/machines/{MACHINE_ID}/shell").mock(side_effect=[
        httpx.Response(200, json={**view, "token": "tok_1"}), httpx.Response(200, json={**view, "token": "tok_2"})])
    master, slave = pty.openpty()
    monkeypatch.setattr(sys, "stdin", _Tty(slave))

    def screen():
        try:
            while os.read(master, 4096):
                pass
        except OSError:
            return
    threading.Thread(target=screen, daemon=True).start()
    try:
        assert run("machines", "ssh", "support-box") == 0
    finally:
        server.shutdown()
        os.write(master, b"x\n")
        time.sleep(0.2)
        os.close(slave)
        os.close(master)
    assert opened.call_count == 2 and seen["auth"]["token"] == "tok_1" and seen["auth"]["renew"] is True
    assert seen["renew"] == {"type": "renew", "token": "tok_2"}
    assert "still here" in capsys.readouterr().out


def test_machines_ssh_needs_a_terminal(home, api, monkeypatch, capsys):
    api.get("/v1/machines").respond(json=listing({"object": "machine", "id": MACHINE_ID, "name": "support-box"}))
    api.post(f"/v1/machines/{MACHINE_ID}/shell").respond(json={
        "object": "machine_shell", "machine_id": MACHINE_ID, "url": "ws://127.0.0.1:9/x", "token": "t",
        "token_expires_at": None, "idle_limit_s": 900})
    monkeypatch.setattr(sys, "stdin", io.StringIO(""))
    assert run("machines", "ssh", "support-box") == 1
    assert "needs a terminal" in capsys.readouterr().err


# --- estimate --------------------------------------------------------------------------


_ESTIMATE_LINE = {"description": "d", "usage_fields": ["requests"]}
_ESTIMATE = {
    "object": "estimate", "estimated": True, "monthly_usd": 0.29,
    "plan": {"name": "free", "billing": "at_cost"}, "included_usd_per_month": 5.0,
    "items": [{"kind": "project", "label": "App on the edge", "name": "site", "options": {"runtime": "edge"},
               "usage": {"requests": 100000.0}, "assumed": ["framework", "releases"], "monthly_usd": 0.29,
               "lines": [{**_ESTIMATE_LINE, "charge": "front_door", "unit": "million requests", "unit_usd": 1.9,
                          "quantity": 0.1, "usd": 0.19, "assumed": False},
                         {**_ESTIMATE_LINE, "charge": "releases", "unit": "release-month", "unit_usd": 0.02,
                          "quantity": 5, "usd": 0.1, "assumed": True}],
               "not_included": ["The front door's CPU time."]}],
}


def test_estimate_prices_a_file_of_items_as_a_table_or_json(home, api, tmp_path, monkeypatch, capsys):
    route = api.post("/v1/estimates").respond(json=_ESTIMATE)
    items = [{"kind": "project", "name": "site", "usage": {"requests": 100000}}]
    path = tmp_path / "stack.json"
    path.write_text(json.dumps({"items": items}))
    assert run("estimate", str(path)) == 0
    assert body(route.calls.last.request) == {"items": items}
    captured = capsys.readouterr()
    out = captured.out.splitlines()
    assert out[0].split() == ["ITEM", "CHARGE", "QUANTITY", "UNIT", "UNIT", "PRICE", "A", "MONTH"]
    assert out[1].split() == ["site", "front_door", "0.1", "million", "requests", "$1.9", "$0.1900"]
    assert out[2].split() == ["site", "releases", "*", "5", "release-month", "$0.02", "$0.1000"]
    assert "Total: $0.29 a month" in captured.out and "cover" not in captured.out
    assert "Assumed (site): framework, releases" in captured.err
    assert "* a default decided it" in captured.err and "Not included (site)" in captured.err

    monkeypatch.setattr(sys, "stdin", io.StringIO(json.dumps(items)))
    assert run("estimate", "-", "--json") == 0
    assert json.loads(capsys.readouterr().out)["monthly_usd"] == 0.29


def test_estimate_lists_the_kinds_or_says_what_it_needs(home, api, tmp_path, capsys):
    route = api.get("/v1/estimates/kinds").respond(json=listing({
        "object": "estimate_kind", "kind": "bucket", "label": "Bucket", "description": "d", "options": {},
        "usage": [{"name": "storage_gb", "unit": "GB", "description": "d", "default": 1.0, "most": None}],
        "prices": [{"charge": "storage", "description": "d", "unit": "GB-month", "unit_usd": 0.015,
                    "usage_fields": ["storage_gb"]}], "not_included": []}))
    assert run("estimate", "--kinds", "--region", "eu") == 0
    assert route.calls.last.request.url.params["region"] == "eu"
    assert capsys.readouterr().out.splitlines()[1].split() == ["bucket", "storage", "$0.015", "GB-month",
                                                               "storage_gb", "(1)"]
    assert run("estimate") == 1
    assert "Name what to estimate" in capsys.readouterr().err
    path = tmp_path / "bad.json"
    path.write_text("{not json")
    assert run("estimate", str(path)) == 1
    assert "isn't JSON" in capsys.readouterr().err


# --- what a hands-on review found (2026-11-25) ------------------------------------------


class Piped(io.StringIO):
    """A pipe's stdout: what reaches it is only what was flushed, so a line printed and not flushed is held (and lost
    when the command is stopped)."""

    def __init__(self):
        super().__init__()
        self.reached = ""

    def flush(self):
        self.reached = self.getvalue()


def test_what_a_command_prints_as_it_goes_reaches_a_pipe_at_once(home, api, monkeypatch):
    """logs -f, webhooks listen and a piped agents chat printed nothing into a pipe until they ended, and a stopped
    command lost all of it."""
    api.get("/v1/projects").respond(json=listing(PROJECT))
    api.get("/v1/projects/prj_1/logs").respond(json=listing(
        {"at": "2026-09-28T10:00:00Z", "level": "error", "message": "POST /book 500"}))
    piped = Piped()
    monkeypatch.setattr(sys, "stdout", piped)
    monkeypatch.setattr(cli, "_sleep", stop_after(1))
    assert run("logs", "booking", "-f") == 0
    assert piped.reached.endswith("POST /book 500\n")

    event = {"object": "event", "id": "evt_1", "type": "operation.succeeded", "data": {}, "user_id": None,
             "created_at": "2026-09-28T10:00:01Z"}
    api.get("/v1/events").respond(json=listing(event))
    api.post("http://localhost:3000/hooks").respond(204)
    monkeypatch.setattr(cli, "_sleep", stop_after(1))
    assert run("webhooks", "listen", "--forward-to", "http://localhost:3000/hooks") == 0
    assert piped.reached.endswith("evt_1  -> 204 No Content\n")

    api.get("/v1/agents").respond(json=listing(agent_row()))
    api.post("/v1/agents/ag_1/messages").respond(202, json=_reply("Booked."))
    monkeypatch.setattr(sys, "stdin", io.StringIO("book Friday\n"))
    assert run("agents", "chat", "support") == 0
    assert piped.reached.endswith("Booked.\n")


def test_logs_say_how_late_a_line_can_be_and_follow_reads_on_past_a_full_read(home, api, monkeypatch, capsys):
    api.get("/v1/projects").respond(json=listing(PROJECT))
    line = lambda second: {"at": f"2026-09-28T10:00:0{second}Z", "level": "info", "message": f"GET /{second}"}
    logs = api.get("/v1/projects/prj_1/logs").mock(side_effect=[
        httpx.Response(200, json={**listing(), "delay_s": 60}),
        # Followed: a read that came back full is read on from its last line at once, never after a wait.
        httpx.Response(200, json=listing(line(1), line(2))),
        httpx.Response(200, json=listing(line(2), line(3))),
        httpx.Response(200, json=listing(line(3))),
    ])
    assert run("logs", "booking") == 0
    assert "No lines. A line takes up to 60s to show after its request" in capsys.readouterr().err
    monkeypatch.setattr(cli, "_sleep", stop_after(2))
    assert run("logs", "booking", "-f", "--limit", "2") == 0
    assert [c.request.url.params.get("since", "")[:19] for c in logs.calls[1:]] == [
        "", "2026-09-28T10:00:02", "2026-09-28T10:00:03"]
    assert [row.split("  ")[-1].strip() for row in capsys.readouterr().out.splitlines()] == ["GET /1", "GET /2", "GET /3"]


def test_logs_build_prints_a_build_log_and_a_missing_app_is_an_app(home, api, capsys):
    api.get("/v1/projects").respond(json=listing(PROJECT))
    api.get("/v1/projects/prj_1/deployments").respond(json=listing({**DEPLOYMENT, "status": "failed"}))
    api.get("/v1/deployments/dep_1/logs").respond(json=listing(
        {"at": "2026-09-28T10:00:00Z", "level": "warn", "message": 'Set it as one of the app\'s settings, which reach '
                                                                    'the build (app.settings.set("API_URL", "..."))'}))
    assert run("logs", "booking", "--build") == 0
    out = capsys.readouterr()
    assert "Build log of dep_1 (main, 3f2a1c9, failed)" in out.err
    assert out.out == 'WARN   Set it as one of the app\'s settings, which reach the build (noclick env set ' \
                      'API_URL=...)\n'

    api.get("/v1/projects").respond(json=listing())
    assert run("logs", "nccli-worker") == 1
    err = capsys.readouterr().err
    assert "error: No app is named 'nccli-worker'." in err
    assert "next step: Create it with: noclick deploy nccli-worker --create" in err
    assert err.count("noclick deploy nccli-worker --create") == 1  # said once, in the step


@pytest.mark.parametrize("argv, route, answer, said, code", [
    # A write through a read (the API refused the call's arguments: usage): the flag that allows it, not the SDK method.
    (["db", "query", "booking-db", "delete from bookings"], ("POST", "/v1/databases/db_1/query"),
     httpx.Response(400, json={"error": {"type": "invalid_request", "message": "query runs read-only.",
                                         "next_step": "Run statements that write with execute (or batch)."}}),
     "next step: Run it again with --write.", 2),
    (["db", "query", "nope", "select 1"], None, None, "next step: Create it with: noclick db create nope", 1),
    (["bucket", "cp", "uploads:missing.pdf", "."], ("GET", "/v1/buckets/bkt_1/objects"),
     httpx.Response(404, json={"error": {"type": "not_found", "message": "No file at 'missing.pdf'.",
                                         "next_step": "List the bucket's files with GET .../objects."}}),
     "next step: List its files with: noclick bucket ls uploads", 1),
    (["wait", "op_f"], ("GET", "/v1/operations/op_f"),
     httpx.Response(200, json=operation("op_f", kind="project.deploy", status="failed", error={
         "type": "operation_failed", "message": "The build failed.",
         "next_step": "Read its build log: GET /v1/deployments/dep_9/logs?kind=build."})),
     "next step: Read its build log: noclick logs --build --deployment dep_9", 1),
])
def test_a_next_step_names_the_command_that_takes_it(home, api, capsys, argv, route, answer, said, code):
    api.get("/v1/databases").respond(json=listing(DB))
    api.get("/v1/databases", params={"name": "nope"}).respond(json=listing())
    api.get("/v1/buckets").respond(json=listing(BUCKET))
    if route:
        api.request(*route).mock(return_value=answer)
        if route[1].startswith("/v1/operations/"):
            api.get(f"{route[1]}/wait").mock(return_value=answer)
    assert run(*argv) == code
    err = capsys.readouterr().err
    assert said in err
    command = said.split(": ", 2)[-1]
    if command.startswith("noclick "):  # the command it names is said once, whole: in the step, not again as run:
        assert err.count(command) == 1


def test_db_and_bucket_create_and_a_statement_that_defines_reports_no_rows(home, api, capsys):
    priced = api.post("/v1/estimates").respond(json={"object": "estimate", "monthly_usd": 0.5, "lines": [],
                                                     "items": []})
    made = api.post("/v1/databases").respond(201, json=DB)
    assert run("db", "create", "booking-db", "--engine", "postgres") == 0
    assert body(made.calls.last.request) == {"name": "booking-db", "engine": "postgres"}
    assert capsys.readouterr().out == "booking-db\n"
    bucket = api.post("/v1/buckets").respond(201, json=BUCKET)
    assert run("bucket", "create", "uploads", "--public") == 0
    assert body(bucket.calls.last.request) == {"name": "uploads", "public": True}
    assert body(priced.calls[0].request)["items"] == [{"kind": "database", "engine": "postgres"}]
    assert "A bucket costs about $0.50 a month at the usage NoClick assumes." in capsys.readouterr().err
    # What it would cost is said first, and a ceiling under it makes nothing.
    assert run("bucket", "create", "uploads", "--max-usd", "0.1") == cli.exits.REFUSED
    assert bucket.call_count == 1

    api.get("/v1/databases").respond(json=listing(DB))
    api.post("/v1/databases/db_1/query").respond(json={"columns": [], "rows": [], "rows_written": 2,
                                                         "duration_ms": 5})
    assert run("db", "query", "booking-db", "create table notes (id integer)", "--write") == 0
    err = capsys.readouterr().err
    assert "Done (5 ms)." in err and "written" not in err


def test_settings_are_env_under_their_old_spelling(home, api, capsys):
    """``noclick settings`` was ``env`` named twice: its old spellings are env's commands, the app passed as --app."""
    api.get("/v1/projects").respond(json=listing(PROJECT))
    put = api.put("/v1/projects/prj_1/settings/API_URL").respond(json={})
    api.get("/v1/projects/prj_1/settings").respond(json=listing({"name": "API_URL", "value": "https://a.test"}))
    gone = api.delete("/v1/projects/prj_1/settings/API_URL").respond(204)
    assert run("settings", "set", "booking", "API_URL", "https://a.test") == 0
    assert body(put.calls.last.request) == {"value": "https://a.test"}
    assert "Set API_URL = https://a.test on booking." in capsys.readouterr().err
    assert run("settings", "list", "booking") == 0
    assert capsys.readouterr().out.splitlines()[1].split() == ["API_URL", "https://a.test"]
    assert run("settings", "delete", "booking", "API_URL") == 0 and gone.call_count == 1
    assert cli._unaliased(["--profile", "w", "settings", "set", "booking", "A", "b c", "--json"]) == [
        "--profile", "w", "env", "set", "A=b c", "--json", "--app", "booking"]


def test_bucket_cp_of_a_checkout_leaves_its_git_history_out(home, api, tmp_path, capsys):
    api.get("/v1/buckets").respond(json=listing(BUCKET))
    put = api.put("/v1/buckets/bkt_1/objects").respond(json={"key": "k", "size": 1})
    site = tmp_path / "site"
    (site / ".git" / "objects").mkdir(parents=True)
    (site / ".git" / "objects" / "ab").write_text("blob")
    (site / "index.html").write_text("<h1>hi</h1>")
    assert run("bucket", "cp", "-r", str(site), "uploads:site/") == 0
    assert [c.request.url.params["key"] for c in put.calls] == ["site/index.html"]
    assert "Leaving out" in capsys.readouterr().err


def test_agents_list_shows_a_page_and_says_theres_more(home, api, capsys):
    route = api.get("/v1/agents").respond(json=listing(*(agent_row(id=f"ag_{i}", name=f"a{i}") for i in range(3))))
    assert run("agents", "list", "--limit", "2") == 0
    assert route.calls.last.request.url.params["limit"] == "3"
    captured = capsys.readouterr()
    assert len(captured.out.splitlines()) == 3 and "there are more" in captured.err
    assert run("agents", "list") == 0 and route.calls.last.request.url.params["limit"] == "51"


def test_domains_search_says_when_the_name_asked_for_isnt_offered(home, api, capsys):
    api.get("/v1/domains/search").respond(json=listing(
        {"name": "google.ai", "available": True, "price_usd": 199.98, "renewal_usd": 199.98, "premium": False}))
    assert run("domains", "search", "google.com") == 0
    assert "google.com isn't for sale here" in capsys.readouterr().err


def test_estimate_kinds_says_what_a_variant_is_in_a_few_words(home, api, capsys):
    api.get("/v1/estimates/kinds").respond(json=listing({
        "object": "estimate_kind", "kind": "project", "label": "App", "description": "d",
        "options": {"runtime": "container", "region": "us-east", "size": {"cpu": 1.0, "memory": 512}},
        "usage": [], "prices": [{"charge": "instance", "description": "d", "unit": "hour", "unit_usd": 0.05,
                                 "usage_fields": []}], "not_included": []}))
    assert run("estimate", "--kinds") == 0
    row = capsys.readouterr().out.splitlines()[1]
    assert "container, us-east" in row and "{" not in row


def test_an_exit_status_says_whether_it_failed_waits_on_a_person_or_was_refused(home, api, capsys):
    """An agent acts on the status without reading the words: 3 waiting on a person (with where), 4 refused by a
    limit, a price or a policy, 1 anything else that failed."""
    api.post("/v1/domains").respond(402, json={"error": {
        "type": "approval_required", "message": "The purchase waits for the account's owner.",
        "approve_url": "https://noclick.test/approve/ap_1"}})
    assert run("domains", "buy", "acmebooking.com", "--max-price", "15") == cli.exits.WAITING
    err = capsys.readouterr().err
    assert "waiting on a person: The purchase waits" in err and "open: https://noclick.test/approve/ap_1" in err
    api.post("/v1/domains").respond(402, json={"error": {"type": "spend_cap_exceeded", "message": "Cap used up."}})
    assert run("domains", "buy", "acmebooking.com", "--max-price", "15") == cli.exits.REFUSED
    api.post("/v1/domains").respond(500, json={"error": {"type": "server_error", "message": "Broke."}})
    assert run("domains", "buy", "acmebooking.com", "--max-price", "15") == cli.exits.FAILED


# --- how it looks ----------------------------------------------------------------------------------------------------


def test_at_a_terminal_it_is_styled_and_piped_or_told_not_to_it_prints_plain_text(home, api, monkeypatch, capsys):
    from noclick._cli import style
    api.get("/v1/agents").respond(json=listing(agent_row(), agent_row(id="ag_2", name="concierge")))
    api.get("/v1/agents/nope").respond(404, json={"error": {"type": "not_found", "message": "No agent named nope.",
                                                            "next_step": "List agents with GET /v1/agents."}})
    commands = [["agents", "list"], ["--help"], ["deploy", "--help"], ["agents", "get", "nope"], []]

    def shown(*flags):
        printed = []
        for argv in commands:
            try:
                run(*flags, *argv)
            except SystemExit:
                pass
            captured = capsys.readouterr()
            printed.append(captured.out + captured.err)
        return printed

    try:
        piped = shown()
        assert not any("\x1b[" in text for text in piped)
        styled = shown("--color", "always")
        assert all("\x1b[" in text for text in styled)
        assert shown("--color", "never") == piped
        monkeypatch.setenv("NO_COLOR", "1")
        assert style.wanted("auto", type("Tty", (), {"isatty": lambda self: True})(), os.environ) is False
        # Styled, the table is a box and the last line of what a command answers is still the bare value.
        assert "╭" in styled[0] and "│ support" in style.visible(styled[0])
        assert style.visible(styled[3]).startswith("error: No agent named 'nope'.")
        # A status screen keeps its words, its labels dimmed and its status word coloured.
        screen = ["booking  https://booking.noclick.site", "  live        ready 3f2a1c9 on main"]
        shown = style.Style(True).fields(screen)
        assert [style.visible(line) for line in shown] == screen and "\x1b[" in shown[1]
    finally:
        style.configure("never")


@pytest.mark.parametrize("columns", [80, 120])
def test_a_table_fits_the_terminal_cutting_prose_before_ids(columns):
    from noclick._cli.style import Style, visible
    rows = [["dep_" + "8f2a1c9d3e4b5a6f7e8d9c0b1a2f3e4d", "ready", "Bigger buttons on the booking page " * 4]]
    lines = Style(True, width=columns).table(["ID", "STATUS", "MESSAGE"], rows, title="Releases of booking")
    assert all(len(visible(line)) <= columns for line in lines)
    body = visible(lines[4])
    assert rows[0][0] in body and body.rstrip("│ ").endswith("…")
    assert visible(lines[0]).strip() == "Releases of booking"


# --- commands as they're typed ---------------------------------------------------------------------------------------


def _operation_lines():
    """For every area, its list and get operations' commands, as ``noclick describe`` gives them, each path argument
    an id (a name would be read from its list first)."""
    from noclick._cli.commands import example, shadowed
    from noclick._cli.spec import load
    for area, ops in sorted(load().areas().items()):
        for op in ops:
            if (op["command"] == "list" or op["command"] == "get") and not shadowed(op):
                yield op, re.sub(r"<\w+>", "3b9e2c71-4f0d-4a68-9c15-7e2a8d1f6b40", example(op))


@pytest.mark.parametrize("flags", [[], ["--color", "never"]], ids=["bare", "after-a-global-flag"])
def test_every_areas_list_and_get_parse_and_make_their_call(home, api, capsys, flags):
    import shlex
    route = api.route().respond(json={"object": "list", "data": [], "next_cursor": None})
    lines = list(_operation_lines())
    assert {op["area"] for op, _ in lines} >= {"projects", "machines", "databases", "buckets", "domains", "repos"}
    for op, line in lines:
        calls = route.call_count
        assert run(*flags, *shlex.split(line)[1:]) == 0, line
        assert route.call_count == calls + 1 and route.calls.last.request.method == op["method"], line
    capsys.readouterr()


def test_a_command_given_as_one_argument_says_to_pass_its_words_apart(capsys):
    with pytest.raises(SystemExit) as done:
        run("projects list")
    assert done.value.code == 2
    assert "pass its words apart" in capsys.readouterr().err


def test_a_group_alone_shows_its_usage_what_its_for_and_its_commands_by_their_own_names(capsys):
    for group, about, shows in (("agents", "List your agents and talk to them.", ("list", "chat", "move")),
                                ("projects", "", ("list", "get")),
                                ("machines", "Reach your machines.", ("list", "ssh")),
                                ("agents move", "Carry what a coding session chose", ("redeem", "status"))):
        assert run(*group.split()) == 0
        out = capsys.readouterr().out
        lines = out.splitlines()
        assert lines[0] == f"Usage: noclick {group} <command> [OPTIONS]", group
        assert about in out
        named = {line.split()[0] for line in lines if line.startswith("  ") and line.strip()}
        assert set(shows) <= named, (group, named)
        assert lines[-1] == f"Each command says more: noclick {group} <command> --help"
    # The common verbs first; a subgroup is one row, its steps on its own screen.
    assert run("agents", "--help") == 0
    out = capsys.readouterr().out
    assert out.index("Commands:") < out.index("  list ") < out.index("More commands:") < out.index("  move ")
    assert "redeem" not in out


def test_every_help_screen_fits_an_80_column_terminal_and_the_top_one_cuts_no_words(monkeypatch, capsys):
    from noclick._cli import style
    from noclick._cli.spec import load
    from noclick._cli.style import visible
    monkeypatch.setenv("COLUMNS", "80")
    manifest = load().manifest
    screens = [[], *([*g.split()] for g in manifest["groups"]), *(c["path"] for c in manifest["commands"])]
    try:
        for path in screens:
            with contextlib.suppress(SystemExit):
                run("--color", "always", *path, "--help")
            out = capsys.readouterr().out
            wide = [visible(line) for line in out.splitlines() if len(visible(line)) > 80]
            assert not wide, (path, wide)
            if not path:
                assert "…" not in visible(out), visible(out)
    finally:
        style.configure("never")


def test_ls_runs_list_where_a_group_has_no_ls_of_its_own(home, api, capsys):
    agents = api.get("/v1/agents").respond(json=listing(agent_row()))
    projects = api.get("/v1/projects").respond(json=listing())
    assert run("agents", "ls") == 0 and agents.called
    assert run("--color", "never", "projects", "ls") == 0 and projects.called
    # domains has an ls of its own (an app's domains), which stays itself.
    assert cli._unaliased(["domains", "ls"]) == ["domains", "ls"]
    with pytest.raises(SystemExit) as done:
        run("agents", "lsit")
    assert done.value.code == 2 and "Did you mean: agents list" in capsys.readouterr().err


def test_resources_lists_each_kind_the_account_has_with_its_cost(home, api, capsys):
    api.get("/v1/projects").respond(json=listing(
        {"object": "project", "id": "p1", "name": "booking", "url": "https://booking.noclick.site",
         "production": {"status": "ready"}}))
    api.get("/v1/machines").respond(json=listing(
        {"object": "machine", "id": "m1", "name": "build-box", "status": "running", "size": "small",
         "region": "us", "monthly_usd": 12.5}))
    api.get("/v1/databases").respond(json=listing())
    for path in ("/v1/buckets", "/v1/repos", "/v1/domains", "/v1/phone_numbers", "/v1/inboxes", "/v1/volumes"):
        api.get(path).respond(json=listing())
    sandboxes = api.get("/v1/sandboxes").respond(json=listing())
    spend = api.get("/v1/usage").respond(json={"total_usd": 1.84, "groups": [{"id": "p1", "usd": 1.84}]})
    assert run("ls") == 0
    out = capsys.readouterr().out
    assert "Websites (1)" in out and "Machines (1)" in out and "Databases" not in out
    assert "https://booking.noclick.site" in out and "$1.84" in out and "$12.50" in out
    assert sandboxes.calls.last.request.url.params["status"] == "live"
    assert spend.calls.last.request.url.params["group_by"] == "project"
    # Every list is asked for the account's and every user's, as the Resources page reads them.
    assert all(c.request.url.params.get("user_id") == "all" for r in api.routes if r is not spend for c in r.calls)

    assert run("resources", "--kind", "machines", "--json") == 0
    body = json.loads(capsys.readouterr().out)
    assert list(body["kinds"]) == ["machines"] and body["errors"] == {}

    # A kind it can't read (a key without that area's scope) is said, and the rest still answer with exit 0.
    api.get("/v1/machines").respond(403, json={"error": {"type": "permission_denied", "message": "No machines here."}})
    assert run("resources", "--kind", "machines", "--kind", "apps") == 0
    captured = capsys.readouterr()
    assert "Websites (1)" in captured.out and "machines: unread (No machines here.)" in captured.err
    # Reading no kind at all, for one reason, is that reason said once, with its exit code.
    assert run("resources", "--kind", "machines") == cli.exits.REFUSED
    assert capsys.readouterr().err.count("No machines here.") == 1


def test_ls_with_a_key_that_isnt_valid_says_so_once(home, api, capsys):
    api.route(path__startswith="/v1/").respond(401, json={"error": {
        "type": "unauthenticated", "message": "Unknown API key.", "next_step": "Make a new key."}})
    assert run("ls") == cli.exits.FAILED
    err = capsys.readouterr().err
    assert err.startswith("error: This key isn't valid: run noclick login.\n") and err.count("Unknown API key.") == 1
    assert "  run: noclick login\n" in err and "unread" not in err


# --- what a signed-in acceptance run found (2026-11-29) -------------------------------


def _operation_screens():
    """Every generated command's help as its parser draws it (one a curated command shadows left out)."""
    from noclick._cli import commands as generated

    for area, ops in sorted(load().areas().items()):
        group = generated._subparsers_of(generated._subparsers_of(cli.build_parser([area])).choices[area])
        for op in ops if group else ():  # an area a curated command of its own is (status) has none
            parser = group.choices.get(op["command"])
            if parser is not None and parser.get_default("operation_spec") is op:
                yield op, parser.format_help()


def test_every_generated_commands_help_reads_as_a_curated_ones_and_fits_80_columns(monkeypatch):
    from noclick._cli import style
    from noclick._cli.style import visible
    monkeypatch.setenv("COLUMNS", "80")
    style.configure("always")
    seen = 0
    try:
        for op, screen in _operation_screens():
            seen += 1
            lines = [visible(line) for line in screen.splitlines()]
            said = (op["name"], screen)
            assert not [line for line in lines if len(line) > 80], said
            assert "FIELD__" not in screen and "show this help message" not in screen, said
            assert not [line for line in lines if line and not line.strip()], said  # no blank line under an option
            flags = lines[lines.index("Global flags"):]
            assert any(re.fullmatch(r"  -h, --help +Show this help\.", line) for line in flags), said
            assert "-h, --help" not in "\n".join(lines[:lines.index("Global flags")]), said
            # The route it calls is said after its description, never in it.
            called = f"Calls {op['method']} {op['path']} (risk: {op['risk']})."
            assert "".join(called.split()) in "".join("".join(lines).split()), said  # a long route goes on after a /
            assert f"{op['path']}  ({op['risk']})" not in screen, said
    finally:
        style.configure("never")
    assert seen > 800


def test_a_generated_commands_help_names_each_value_in_a_word(home, capsys):
    with contextlib.suppress(SystemExit):
        run("sandboxes", "create", "--help")
    out = capsys.readouterr().out
    assert out.startswith("Usage: noclick sandboxes create [OPTIONS]\n\nStart a Linux sandbox ")
    assert "Create Sandbox" not in out and "(write)\n" not in out.split("Notes:")[0]
    lines = out.splitlines()
    for flag in ("--timeout-s SECONDS ", "--cpu CPU", "--memory-mb MB", "--image {python,node}", "--network JSON ",
                 "--secret-ids VALUE "):
        assert any(line.startswith(f"  {flag}") for line in lines), flag
    with contextlib.suppress(SystemExit):
        run("agents", "create", "--help")
    lines = capsys.readouterr().out.splitlines()
    assert "  --name NAME                   Required." in lines
    assert any(re.fullmatch(r"  --instructions INSTRUCTIONS +Required\.", line) for line in lines)
    assert any(line.startswith("  --docker, --no-docker ") for line in lines)


def test_logs_say_a_requests_status_in_place_of_its_level(home, api, capsys):
    from noclick._cli import style
    api.get("/v1/projects").respond(json=listing(PROJECT))
    at = "2026-09-28T10:00:00Z"
    api.get("/v1/projects/prj_1/logs").respond(json=listing(
        {"at": at, "level": "info", "message": "GET https://site/nope", "status": 404},
        {"at": at, "level": "error", "message": "TypeError: x is undefined", "status": None},
        {"at": at, "level": "error", "message": "GET https://site/a: Threw an uncaught exception", "status": 0},
        {"at": at, "level": "info", "message": "POST https://site/book", "status": 502},
        {"at": at, "level": "warn", "message": "slow query"}))
    assert run("logs", "booking") == 0
    assert [line.split("  ", 1)[1] for line in capsys.readouterr().out.splitlines()] == [
        "404    GET https://site/nope", "ERROR  TypeError: x is undefined",
        "ERROR  GET https://site/a: Threw an uncaught exception", "502    POST https://site/book", "WARN   slow query"]
    try:  # at a terminal, a 4xx in a warning's colour and a 5xx in an error's, as the levels are
        assert run("--color", "always", "logs", "booking") == 0
        lines = capsys.readouterr().out.splitlines()
        assert style.OUT.paint("404", "warn") in lines[0] and style.OUT.paint("ERROR", "error") in lines[1]
        assert style.OUT.paint("502", "error") in lines[3] and style.OUT.paint("WARN", "warn") in lines[4]
    finally:
        style.configure("never")


def test_a_time_too_wide_for_its_column_is_shown_shorter_never_cut(home, api, monkeypatch, capsys):
    from datetime import datetime, timezone
    from noclick._cli import output, style

    now = datetime(2026, 11, 29, 16, 30).astimezone()
    assert output.short_time(datetime(2026, 11, 29, 9, 5).astimezone(), now) == "09:05"
    assert output.short_time(datetime(2026, 3, 4, 10, 0).astimezone(), now) == "Mar 4"
    assert output.short_time(datetime(2025, 11, 28, 10, 0).astimezone(), now) == "2025-11-28"

    made = [datetime.now(timezone.utc), datetime(2025, 3, 4, 10, 0, tzinfo=timezone.utc)]
    api.get("/v1/agents").respond(json=listing(*(agent_row(
        id=f"3f1b2c4d-1111-4222-8333-44445555666{i}", name=f"agent-{i}", model="openrouter/openai/gpt-5.4",
        created_at=at.isoformat()) for i, at in enumerate(made))))
    monkeypatch.setenv("COLUMNS", "80")
    try:
        assert run("--color", "always", "agents", "list") == 0
        rows = [style.visible(line) for line in capsys.readouterr().out.splitlines()][4:6]
    finally:
        style.configure("never")
    cells = [[cell.strip() for cell in row.split("│")[1:-1]] for row in rows]
    assert [row[3] for row in cells] == [output.short_time(at) for at in made]
    assert all(len(style.visible(row)) <= 80 for row in rows)
    # Piped, every time stays whole.
    assert run("agents", "list") == 0
    assert output.cell(made[1]) in capsys.readouterr().out
