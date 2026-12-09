"""``noclick mcp serve``: a local (stdio) MCP server relaying to NoClick's own, signed in with the key this CLI keeps,
for a client that only starts local servers or can't send a header to a remote one. The key is read where the CLI
keeps it as the client starts the server, never written into the client's config.

NoClick's MCP server is stateless Streamable HTTP: one POST per JSON-RPC message, answered with JSON, an SSE stream of
progress ending in the answer (a tool call), or ``202`` for a notification. So the relay posts each line the client
writes on stdin and writes back each message the server answers, one JSON object a line on stdout, the only thing
written there. ``initialize`` goes first and alone; the session id and protocol version it answers go on every POST
after it. Requests run side by side (a long tool call never holds up a ping), and ``notifications/cancelled`` closes
the stream of the request it names, which cancels it on the server."""

from __future__ import annotations

import json
import sys
import threading
from typing import Any, Dict, Iterable, Iterator, Optional, TextIO

import httpx

from .._version import __version__

SESSION_HEADER = "Mcp-Session-Id"
VERSION_HEADER = "MCP-Protocol-Version"
# JSON-RPC's own codes, and the range implementations use for their own errors.
PARSE_ERROR = -32700
SERVER_ERROR = -32000
REFUSED_KEY = ("NoClick refused the key this CLI keeps: sign in again (noclick setup with a new code, or noclick "
               "login), then restart this client.")


def _events(lines: Iterable[str]) -> Iterator[Any]:
    """The JSON messages of an SSE stream: each event's ``data`` lines, joined."""
    data: list = []
    for line in lines:
        if line == "":
            if data:
                yield json.loads("\n".join(data))
                data = []
        elif line.startswith("data:"):
            data.append(line[5:].lstrip(" "))
    if data:
        yield json.loads("\n".join(data))


def _error(request_id: Any, message: str, code: int = SERVER_ERROR) -> Dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request_id, "error": {"code": code, "message": message}}


def _is_rpc(answer: Any) -> bool:
    if isinstance(answer, list):
        return all(_is_rpc(each) for each in answer)
    return isinstance(answer, dict) and answer.get("jsonrpc") == "2.0"


class Bridge:
    """Relays one client's messages to ``url`` with ``key``. ``http`` and ``out`` are a test's to replace."""

    def __init__(self, url: str, key: str, *, out: TextIO = sys.stdout, http: Optional[httpx.Client] = None) -> None:
        self.url = url
        self._key = key
        self._out = out
        # A tool call may stream for minutes: no read timeout, as the client's own would have none either.
        self._http = http or httpx.Client(timeout=httpx.Timeout(30.0, read=None))
        self._written = threading.Lock()
        self._session: Optional[str] = None
        self._version: Optional[str] = None
        self._streams: Dict[Any, httpx.Response] = {}

    def _headers(self) -> Dict[str, str]:
        headers = {"Authorization": f"Bearer {self._key}", "Accept": "application/json, text/event-stream",
                   "Content-Type": "application/json", "User-Agent": f"noclick-cli/{__version__} (mcp serve)"}
        if self._session:
            headers[SESSION_HEADER] = self._session
        if self._version:
            headers[VERSION_HEADER] = self._version
        return headers

    def write(self, message: Any) -> None:
        with self._written:
            self._out.write(json.dumps(message, separators=(",", ":")) + "\n")
            self._out.flush()

    def relay(self, message: Any) -> None:
        """POST one message and write back what the server answers: nothing for a notification, the answer, or each
        message of its stream. A request the relay can't get answered is answered with an error saying why."""
        request_id = message.get("id") if isinstance(message, dict) and "method" in message else None
        try:
            with self._http.stream("POST", self.url, json=message, headers=self._headers()) as response:
                if isinstance(message, dict) and message.get("method") == "initialize":
                    self._session = response.headers.get(SESSION_HEADER) or self._session
                if response.status_code == 202:
                    return
                if "text/event-stream" in response.headers.get("content-type", ""):
                    self._streams[request_id] = response
                    for each in _events(response.iter_lines()):
                        self.write(each)
                    return
                text = response.read().decode("utf-8", "replace")
                answer = json.loads(text) if text.strip() else None
        except (httpx.HTTPError, ValueError) as failed:
            if request_id is not None:
                self.write(_error(request_id, f"NoClick's MCP server didn't answer: {failed}"))
            return
        finally:
            self._streams.pop(request_id, None)
        if request_id is None and not _is_rpc(answer):  # a notification the server refused: nothing to answer
            return
        if response.status_code == 401:
            answer = _error(request_id, REFUSED_KEY)
        elif not _is_rpc(answer):
            said = (answer or {}).get("error", {}).get("message") if isinstance(answer, dict) else None
            answer = _error(request_id, said or f"NoClick's MCP server answered {response.status_code}.")
        if isinstance(message, dict) and message.get("method") == "initialize" and isinstance(answer, dict):
            self._version = (answer.get("result") or {}).get("protocolVersion") or self._version
        self.write(answer)

    def cancel(self, request_id: Any) -> None:
        streaming = self._streams.get(request_id)
        if streaming is not None:
            streaming.close()

    def serve(self, lines: Iterable[str]) -> None:
        """Relay each line until the client closes stdin: ``initialize`` alone, the rest side by side."""
        for line in lines:
            if not line.strip():
                continue
            try:
                message = json.loads(line)
            except ValueError:
                self.write(_error(None, "Not JSON: each line is one JSON-RPC message.", PARSE_ERROR))
                continue
            if isinstance(message, dict) and message.get("method") == "notifications/cancelled":
                self.cancel((message.get("params") or {}).get("requestId"))
            if isinstance(message, dict) and message.get("method") == "initialize":
                self.relay(message)
            else:
                threading.Thread(target=self.relay, args=(message,), daemon=True).start()
