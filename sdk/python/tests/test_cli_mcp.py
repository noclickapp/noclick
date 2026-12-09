"""``noclick mcp``: NoClick set up in every MCP client found on the machine, each in its own config file, in a home
folder of the test's own (never this machine's); the editor that keeps every other byte of those files (the npm CLI is
held to the same cases); and ``noclick mcp serve``, the relay a client that starts only local servers runs."""

import io
import json
import re
import stat
import sys
from pathlib import Path

import httpx
import pytest

from noclick._cli import config_edit, exits, mcp_clients
from noclick._cli.mcp_bridge import Bridge, REFUSED_KEY
from test_cli import home, run  # noqa: F401

CASES = json.loads((Path(__file__).parent / "fixtures" / "config_edit_cases.json").read_text())["cases"]
KEY = "nk_live_test"  # the key test_cli's home signs in with
URL = "https://mcp.noclick.com"


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_each_edit_keeps_every_other_byte_or_refuses(case):
    def edit(text):
        if case["format"] == "json":
            return config_edit.set_json(text, case["path"], case["key"], case["value"])
        if case["format"] == "toml":
            return config_edit.set_toml(text, case["table"], case["value"])
        return config_edit.set_yaml(text, case["mapping"], case["key"], case["value"])

    if case.get("refused"):
        with pytest.raises(config_edit.Unreadable):
            edit(case["text"])
        return
    assert edit(case["text"]) == (case["expected"], case["changed"])
    assert edit(case["expected"]) == (case["expected"], False)  # run again, nothing more changes
    if case["format"] == "json":
        held = config_edit.read_json(case["expected"])  # what the client reads
        for part in case["path"]:
            held = held[part]
        assert held[case["key"]] == case["value"]


@pytest.fixture
def machine(home, monkeypatch, tmp_path):
    """A home folder of the test's own, with no client command on PATH and none of the clients' own variables."""
    folder = tmp_path / "home"
    folder.mkdir()
    monkeypatch.setenv("HOME", str(folder))
    monkeypatch.setenv("USERPROFILE", str(folder))
    for name in ("XDG_CONFIG_HOME", "APPDATA", "CODEX_HOME", "CLAUDE_CONFIG_DIR", "COPILOT_HOME", "HERMES_HOME",
                 "OPENCLAW_CONFIG_PATH", "CLINE_MCP_SETTINGS_PATH", "NOCLICK_MCP_URL"):
        monkeypatch.delenv(name, raising=False)
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    monkeypatch.setenv("PATH", str(bin_dir))
    return folder


def _desktop_config(home_dir: Path) -> Path:
    if sys.platform == "darwin":
        return home_dir / "Library" / "Application Support" / "Claude" / "claude_desktop_config.json"
    return home_dir / ".config" / "Claude" / "claude_desktop_config.json"


def test_mcp_sets_up_every_client_found_and_never_prints_the_key(machine, capsys):
    (machine / ".codex").mkdir()
    (machine / ".cursor").mkdir()
    _desktop_config(machine).parent.mkdir(parents=True)
    zed = machine / ".config" / "zed" / "settings.json"
    zed.parent.mkdir(parents=True)
    zed.write_text('// Zed\n{\n  "theme": "One", // mine\n}\n')

    assert run("mcp", "--dry-run") == exits.OK
    said = capsys.readouterr()
    assert "would add" in said.out and not (machine / ".cursor" / "mcp.json").exists()

    assert run("mcp") == exits.OK
    said = capsys.readouterr()
    assert KEY not in said.out + said.err
    assert "Not on this machine:" in said.err and "Claude Code" in said.err  # none of its files, no claude on PATH
    assert "ChatGPT, by hand:" in said.err and URL in said.err
    cursor = json.loads((machine / ".cursor" / "mcp.json").read_text())
    assert cursor["mcpServers"]["noclick"] == {"url": URL, "headers": {"Authorization": f"Bearer {KEY}"}}
    codex = (machine / ".codex" / "config.toml").read_text()
    assert codex == f'[mcp_servers.noclick]\nurl = "{URL}"\nhttp_headers = {{ Authorization = "Bearer {KEY}" }}\n'
    assert zed.read_text().startswith('// Zed\n{\n  "theme": "One", // mine\n  "context_servers": {')
    desktop = json.loads(_desktop_config(machine).read_text())["mcpServers"]["noclick"]
    assert desktop == {"command": sys.executable, "args": ["-m", "noclick", "mcp", "serve"], "env": {
        "NOCLICK_API_KEY": KEY}}  # this shell's key came from the environment, which Claude won't have
    for written in (machine / ".cursor" / "mcp.json", machine / ".codex" / "config.toml", zed):
        assert stat.S_IMODE(written.stat().st_mode) == 0o600, written

    before = {p: p.read_text() for p in machine.rglob("*") if p.is_file()}
    assert run("mcp", "--json") == exits.OK
    clients = {c["key"]: c for c in json.loads(capsys.readouterr().out)["clients"]}
    assert {clients[k]["status"] for k in ("cursor", "codex", "zed", "claude")} == {"unchanged"}
    assert clients["claude-code"]["status"] == "not_found" and clients["chatgpt"]["status"] == "by_hand"
    assert {p: p.read_text() for p in machine.rglob("*") if p.is_file()} == before

    (machine / ".cursor" / "mcp.json").write_text('{"mcpServers": {"noclick": {"url": "https://old.example"}}}')
    assert run("mcp", "cursor") == exits.OK
    assert "updated" in capsys.readouterr().out
    assert json.loads((machine / ".cursor" / "mcp.json").read_text())["mcpServers"]["noclick"]["url"] == URL


def test_mcp_oauth_leaves_the_key_out_and_a_file_it_cant_read_alone(machine, capsys):
    (machine / ".cursor").mkdir()
    (machine / ".codex").mkdir()
    (machine / ".codex" / "config.toml").write_text('mcp_servers = { github = { url = "g" } }\n')
    assert run("mcp", "--oauth") == exits.FAILED
    said = capsys.readouterr()
    assert json.loads((machine / ".cursor" / "mcp.json").read_text())["mcpServers"]["noclick"] == {"url": URL}
    assert (machine / ".codex" / "config.toml").read_text() == 'mcp_servers = { github = { url = "g" } }\n'
    assert "failed: its config was left as it was" in said.out and "signs in to NoClick in a browser" in said.err


def test_mcp_sets_claude_code_up_through_its_own_command(machine, tmp_path, monkeypatch, capsys):
    """Claude Code rewrites ~/.claude.json as it runs, so its own ``claude mcp`` writes the entry; what it prints on
    a failure is said without the key."""
    calls = tmp_path / "calls.jsonl"
    claude = tmp_path / "bin" / "claude"
    # It writes only the test's own file, named here: never one read from its environment, which may be this machine's.
    claude.write_text(f"""#!{sys.executable}
import json, os, sys
open({str(calls)!r}, "a").write(json.dumps(sys.argv[1:]) + "\\n")
path = {str(machine / ".claude.json")!r}
held = json.load(open(path)) if os.path.exists(path) else {{}}
if sys.argv[1:3] == ["mcp", "add-json"]:
    if "fail" in os.environ.get("FAKE_CLAUDE", ""):
        print("Invalid config: " + sys.argv[4], file=sys.stderr)
        sys.exit(1)
    held.setdefault("mcpServers", {{}})[sys.argv[3]] = json.loads(sys.argv[4])
elif sys.argv[1:3] == ["mcp", "remove"]:
    held["mcpServers"].pop(sys.argv[3])
json.dump(held, open(path, "w"), indent=2)
""")
    claude.chmod(0o755)
    assert run("mcp", "claude-code") == exits.OK
    entry = json.loads((machine / ".claude.json").read_text())["mcpServers"]["noclick"]
    assert entry == {"type": "http", "url": URL, "headers": {"Authorization": f"Bearer {KEY}"}}
    assert [json.loads(line)[:4] for line in calls.read_text().splitlines()] == [
        ["mcp", "add-json", "noclick", json.dumps(entry)]]
    assert run("mcp", "claude-code") == exits.OK and "already set" in capsys.readouterr().out
    assert len(calls.read_text().splitlines()) == 1  # nothing to change: claude isn't run

    monkeypatch.setenv("FAKE_CLAUDE", "fail")
    (machine / ".claude.json").write_text('{"mcpServers": {"noclick": {"url": "https://old.example"}}}')
    assert run("mcp", "claude-code") == exits.FAILED
    said = capsys.readouterr()
    assert "Invalid config" in said.out and KEY not in said.out + said.err and "***" in said.out


def _server(answers):
    """A fake of NoClick's MCP server: each POST answered by ``answers[method]``, the requests kept."""
    seen = []

    def handle(request):
        message = json.loads(request.content)
        seen.append((message, dict(request.headers)))
        return answers[message.get("method")](message)

    return seen, httpx.Client(transport=httpx.MockTransport(handle))


def test_mcp_serve_relays_each_message_with_the_key_and_the_session():
    seen, http = _server({
        "initialize": lambda m: httpx.Response(200, headers={"Mcp-Session-Id": "s_1"}, json={
            "jsonrpc": "2.0", "id": m["id"], "result": {"protocolVersion": "2025-06-18", "capabilities": {}}}),
        "notifications/initialized": lambda m: httpx.Response(202),
        "tools/call": lambda m: httpx.Response(200, headers={"content-type": "text/event-stream"}, content=(
            'event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress","params":{"progress":1}}\n\n'
            f'data: {{"jsonrpc":"2.0","id":{m["id"]},"result":{{"content":[]}}}}\n\n').encode()),
        "tools/list": lambda m: httpx.Response(401, json={"error": "invalid_token"}),
    })
    out = io.StringIO()
    bridge = Bridge(URL, KEY, out=out, http=http)
    bridge.relay({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
    bridge.relay({"jsonrpc": "2.0", "method": "notifications/initialized"})
    bridge.relay({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "search"}})
    bridge.relay({"jsonrpc": "2.0", "id": 3, "method": "tools/list"})
    written = [json.loads(line) for line in out.getvalue().splitlines()]
    assert [w.get("id") for w in written] == [1, None, 2, 3]  # the notification's progress, in its stream's order
    assert written[1]["method"] == "notifications/progress" and written[2]["result"] == {"content": []}
    assert written[3]["error"]["message"] == REFUSED_KEY
    headers = [h for _, h in seen]
    assert all(h["authorization"] == f"Bearer {KEY}" for h in headers)
    assert "mcp-session-id" not in headers[0] and {h["mcp-session-id"] for h in headers[1:]} == {"s_1"}
    assert {h["mcp-protocol-version"] for h in headers[1:]} == {"2025-06-18"}


def test_every_client_names_a_file_its_format_can_edit_or_steps_for_a_person():
    for client in mcp_clients.clients():
        if client["sign_in"] == "ui":
            assert client["steps"] and "{url}" in " ".join(client["steps"]), client["key"]
            continue
        assert client["format"] in ("json", "toml", "yaml") and client["at"] and client["file"], client["key"]
        written = json.dumps(mcp_clients.entry(client["entry"], mcp_clients.entry_values(URL, KEY, "default")))
        assert URL in written or client["sign_in"] == "bridge", client["key"]
        assert (KEY in written) == (client["sign_in"] == "header"), client["key"]
        assert not re.search(r"\{(url|key|command|args)\}", written), client["key"]
