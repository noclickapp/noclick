/**
 * `noclick mcp serve`, as the Python CLI's `noclick/_cli/mcp_bridge.py` is: a local (stdio) MCP server relaying to
 * NoClick's own, signed in with the key this CLI keeps, for a client that only starts local servers. The key is read
 * where the CLI keeps it as the client starts the server.
 *
 * NoClick's MCP server is stateless Streamable HTTP: one POST per JSON-RPC message, answered with JSON, an SSE stream
 * of progress ending in the answer (a tool call), or `202` for a notification. So the relay posts each line the client
 * writes on stdin and writes back each message the server answers, one JSON object a line on stdout, the only thing
 * written there. `initialize` goes first and alone; the session id and protocol version it answers go on every POST
 * after it. Requests run side by side, and `notifications/cancelled` stops the request it names.
 */

import { VERSION } from "../version.ts";

export const SESSION_HEADER = "Mcp-Session-Id";
export const VERSION_HEADER = "MCP-Protocol-Version";
const PARSE_ERROR = -32700;
const SERVER_ERROR = -32000;
export const REFUSED_KEY = "NoClick refused the key this CLI keeps: sign in again (noclick setup with a new code, or "
  + "noclick login), then restart this client.";

type Message = Record<string, unknown>;

function rpcError(id: unknown, message: string, code = SERVER_ERROR): Message {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function isRpc(answer: unknown): boolean {
  if (Array.isArray(answer)) return answer.every(isRpc);
  return answer !== null && typeof answer === "object" && (answer as Message).jsonrpc === "2.0";
}

/** The JSON messages of an SSE stream as they arrive: each event's `data` lines, joined. */
async function* events(body: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const decoder = new TextDecoder();
  let buffered = "";
  let data: string[] = [];
  const line = function* (text: string): Generator<unknown> {
    if (text === "") {
      if (data.length) yield JSON.parse(data.join("\n"));
      data = [];
    } else if (text.startsWith("data:")) data.push(text.slice(5).replace(/^ /, ""));
  };
  const reader = body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    let end: number;
    while ((end = buffered.search(/\r\n|\r|\n/)) >= 0) {
      const text = buffered.slice(0, end);
      buffered = buffered.slice(end + (buffered.startsWith("\r\n", end) ? 2 : 1));
      yield* line(text);
    }
  }
  if (buffered) yield* line(buffered);
  yield* line("");
}

/** Relays one client's messages to `url` with `key`, writing each answer with `write` (one line, no newline). */
export class Bridge {
  private session: string | null = null;
  private version: string | null = null;
  private readonly running = new Map<unknown, AbortController>();
  private readonly every = new Set<AbortController>();
  private readonly url: string;
  private readonly key: string;
  private readonly write: (line: string) => void;
  private readonly fetching: typeof fetch;

  constructor(url: string, key: string, write: (line: string) => void, fetching: typeof fetch = fetch) {
    this.url = url;
    this.key = key;
    this.write = write;
    this.fetching = fetching;
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.key}`, Accept: "application/json, text/event-stream", "Content-Type": "application/json",
      "User-Agent": `noclick-cli/${VERSION} (mcp serve)`,
      ...(this.session ? { [SESSION_HEADER]: this.session } : {}), ...(this.version ? { [VERSION_HEADER]: this.version } : {}),
    };
  }

  private send(message: unknown): void {
    this.write(JSON.stringify(message));
  }

  /** POST one message and write back what the server answers: nothing for a notification, the answer, or each message
   *  of its stream. A request the relay can't get answered is answered with an error saying why. */
  async relay(message: unknown): Promise<void> {
    const asked = message !== null && typeof message === "object" && !Array.isArray(message) ? message as Message : null;
    const id = asked && "method" in asked ? asked.id : undefined;
    const initializing = asked?.method === "initialize";
    const stop = new AbortController();
    this.every.add(stop);
    if (id !== undefined) this.running.set(id, stop);
    let answer: unknown;
    let status: number;
    try {
      const response = await this.fetching(this.url, { method: "POST", body: JSON.stringify(message), headers: this.headers(), signal: stop.signal });
      status = response.status;
      if (initializing) this.session = response.headers.get(SESSION_HEADER) ?? this.session;
      if (status === 202) return;
      if ((response.headers.get("content-type") ?? "").includes("text/event-stream") && response.body) {
        for await (const each of events(response.body)) this.send(each);
        return;
      }
      const text = await response.text();
      answer = text.trim() ? JSON.parse(text) : null;
    } catch (err) {
      if (id !== undefined && !stop.signal.aborted) this.send(rpcError(id, `NoClick's MCP server didn't answer: ${(err as Error).message}`));
      return;
    } finally {
      this.every.delete(stop);
      if (id !== undefined) this.running.delete(id);
    }
    if (id === undefined && !isRpc(answer)) return; // a notification the server refused: nothing to answer
    if (status === 401) answer = rpcError(id, REFUSED_KEY);
    else if (!isRpc(answer)) {
      const said = (answer as { error?: { message?: string } } | null)?.error?.message;
      answer = rpcError(id, said || `NoClick's MCP server answered ${status}.`);
    }
    if (initializing && answer && typeof answer === "object") {
      this.version = ((answer as Message).result as { protocolVersion?: string } | undefined)?.protocolVersion ?? this.version;
    }
    this.send(answer);
  }

  cancel(id: unknown): void {
    this.running.get(id)?.abort();
  }

  /** Relay each line until the client closes stdin: `initialize` alone, the rest side by side. */
  async serve(lines: AsyncIterable<string>): Promise<void> {
    const pending = new Set<Promise<void>>();
    for await (const line of lines) {
      if (!line.trim()) continue;
      let message: unknown;
      try {
        message = JSON.parse(line);
      } catch {
        this.send(rpcError(null, "Not JSON: each line is one JSON-RPC message.", PARSE_ERROR));
        continue;
      }
      const asked = message !== null && typeof message === "object" ? message as Message : {};
      if (asked.method === "notifications/cancelled") this.cancel((asked.params as { requestId?: unknown } | undefined)?.requestId);
      if (asked.method === "initialize") await this.relay(message);
      else {
        const sent = this.relay(message);
        pending.add(sent);
        void sent.finally(() => pending.delete(sent));
      }
    }
    for (const stop of this.every) stop.abort(); // the client closed: what it asked goes with it
    await Promise.allSettled(pending);
  }
}
