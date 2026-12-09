/** `noclick connect`, `noclick run` and `noclick funds` through `main`, as the Python CLI's tests hold them: each
 *  prints its link first, opens it in the browser (a stand-in here), and waits on the person; `run` takes an
 *  operation's arguments as flags, typed by the operation's own schema. */

import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";

import { OK, USAGE, WAITING } from "../src/cli/exits.ts";
import { host } from "../src/cli/host.ts";
import { main } from "../src/cli/main.ts";
import type { Io } from "../src/cli/output.ts";
import { BASE, json, listing, operation, setup } from "./helpers.ts";

const CONN = {
  object: "connection", id: "con_1", name: "gmail", integration: "gmail", origin: "api", credential_type: "GmailOAuth",
  user_id: null, status: "connected", account: "ana@gmail.com", connect_link: null,
  connected_at: "2026-09-25T10:00:00Z", created_at: "2026-09-25T10:00:00Z", updated_at: "2026-09-25T10:00:00Z",
};
const PENDING = {
  ...CONN, status: "pending", account: null, connected_at: null,
  connect_link: { id: "lnk_1", url: "https://noclick.com/c/xyz", expires_at: "2026-10-02T10:00:00Z", operation_id: "op_c" },
};
const integration = (name: string) => ({
  object: "integration", name, label: name[0]!.toUpperCase() + name.slice(1), kind: "app", subscription: false,
  connect_with: ["oauth"], credential_types: [], operation_count: 1, account_free_operation_count: 0,
});

function captured(): Io & { stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout, stderr, out: (l) => stdout.push(l), err: (l) => stderr.push(l), write: (d) => stdout.push(new TextDecoder().decode(d)),
    terminal: () => ({ out: false, err: false, columns: 100 }),
  };
}

let opened: string[] = [];

beforeEach(() => {
  const home = mkdtempSync(join(tmpdir(), "noclick-connect-"));
  host.env = { HOME: home, NOCLICK_API_KEY: "nk_live_test", NOCLICK_API_URL: BASE, NOCLICK_CONFIG_DIR: join(home, "config"), NOCLICK_KEYCHAIN: "off" };
  host.platform = "darwin";
  opened = [];
  host.openUrl = (url) => (opened.push(url), true);
});

test("connect prints the link first, opens it, and waits for the account", async () => {
  const { api } = setup();
  host.fetch = api.fetch;
  api.on("GET", "/v1/connections", json(listing([])));
  api.on("GET", "/v1/integrations/gmail", json(integration("gmail")));
  const made = api.on("POST", "/v1/connections", json(PENDING, { status: 201 }));
  api.on("GET", "/v1/connections/con_1", json(CONN));
  api.on("GET", "/v1/operations/op_c/wait", json(operation({ id: "op_c", kind: "credential.connect", status: "succeeded", result: { connection: CONN } })));
  const io = captured();
  assert.equal(await main(["connect", "gmail"], io), OK, io.stderr.join("\n"));
  assert.deepEqual(io.stdout.slice(0, 2), [
    "Connect Gmail: open this link here, or send it to the person who owns the Gmail account.", "https://noclick.com/c/xyz"]);
  assert.deepEqual(opened, ["https://noclick.com/c/xyz"]);
  assert.equal((made.last.body as { integration: string }).integration, "gmail");
  assert.ok(io.stderr.includes("Opened it in your browser.") && io.stderr.some((l) => l.startsWith("Connected gmail as ana@gmail.com")));
  assert.equal(io.stdout.at(-1), "gmail"); // the connection to run through
});

test("connect without waiting says how to check, and --check exits by where it stands", async () => {
  const { api } = setup();
  host.fetch = api.fetch;
  const slack = { ...PENDING, name: "slack", integration: "slack" };
  const listed = api.on("GET", "/v1/connections", json(listing([])));
  api.on("GET", "/v1/integrations/slack", json(integration("slack")));
  api.on("POST", "/v1/connections", json(slack, { status: 201 }));
  let io = captured();
  assert.equal(await main(["connect", "slack", "--no-wait", "--json", "--no-browser"], io), OK);
  assert.deepEqual(JSON.parse(io.stdout.join("\n")), {
    app: "slack", connection: "slack", id: "con_1", status: "pending", account: null, connect_url: "https://noclick.com/c/xyz",
    opened: false, check: "noclick connect slack --check",
  });
  assert.ok(opened.length === 0 && io.stderr.includes("https://noclick.com/c/xyz")); // the link before anything else
  const checked = api.on("GET", "/v1/connections/slack", json(slack));
  io = captured();
  assert.equal(await main(["connect", "slack", "--check"], io), WAITING);
  assert.ok(io.stdout.includes("https://noclick.com/c/xyz"));
  api.on("GET", "/v1/connections", json(listing([{ ...CONN, name: "slack", integration: "slack" }])));
  assert.equal(await main(["connect", "slack", "--check"], captured()), OK);
  assert.ok(checked.count === 1 && listed.count >= 1);
});

const SEND = {
  name: "send_email_message", description: "Send an email.", read_only: false, scopes: [], needs_account: true,
  parameters: {
    type: "object", required: ["to", "subject"],
    properties: {
      to: { type: "array", items: { type: "string" } }, subject: { type: "string" }, body: { type: "string" },
      max_retries: { type: "integer" }, html: { anyOf: [{ type: "boolean" }, { type: "null" }] },
    },
  },
};

test("run lists, describes and runs an operation with flags typed by its schema", async () => {
  const { api } = setup();
  host.fetch = api.fetch;
  api.on("GET", "/v1/connections", json(listing([CONN])));
  api.on("GET", "/v1/integrations/gmail/operations", json(listing([SEND])));
  let io = captured();
  assert.equal(await main(["run", "gmail", "send"], io), OK);
  assert.ok(io.stdout.join("\n").includes("send_email_message"));
  api.on("GET", "/v1/integrations/gmail/operations/send_email_message", json(SEND));
  io = captured();
  assert.equal(await main(["run", "gmail.send_email_message", "--describe"], io), OK);
  assert.ok(io.stdout.join("\n").includes("--to"));
  const ran = api.on("POST", "/v1/connections/con_1/operations/send_email_message/run",
    json({ object: "operation_result", result: { id: "msg_1" } }));
  io = captured();
  assert.equal(await main(["run", "gmail.send_email_message", "--to", "ana@acme.test", "--to=bo@acme.test", "subject=Hi",
    "--max-retries", "3", "--html", "--json"], io), OK, io.stderr.join("\n"));
  assert.deepEqual((ran.last.body as { arguments: unknown }).arguments,
    { to: ["ana@acme.test", "bo@acme.test"], subject: "Hi", max_retries: 3, html: true });
  assert.deepEqual(JSON.parse(io.stdout.join("\n")), { id: "msg_1" });
  io = captured();
  assert.equal(await main(["run", "gmail.send_email_message", "--to", "a@acme.test"], io), USAGE);
  assert.ok(io.stderr.join("\n").includes("needs --subject"));
  io = captured();
  assert.equal(await main(["run", "gmail.send_email_message", "--cc", "x"], io), USAGE);
  assert.ok(io.stderr.join("\n").includes("takes no argument --cc") && ran.count === 1);
});

test("run on NoClick's key when the app needs no account", async () => {
  const { api } = setup();
  host.fetch = api.fetch;
  api.on("GET", "/v1/connections", json(listing([])));
  api.on("GET", "/v1/connections/exa", json({ error: { type: "not_found", message: "No connection." } }, { status: 404 }));
  api.on("GET", "/v1/integrations/exa/operations/search", json({
    ...SEND, name: "search", needs_account: false,
    parameters: { type: "object", required: ["query"], properties: { query: { type: "string" } } },
  }));
  const keyless = api.on("POST", "/v1/run", json({ object: "run_result", result: { results: [] } }));
  assert.equal(await main(["run", "exa.search", "--query", "invoice tools"], captured()), OK);
  assert.deepEqual(keyless.last.body, { ref: "exa.search", arguments: { query: "invoice tools" } });
});

const CREDITS = { used: 0, limit: 5, period: "month", balance_usd: 4, credit_usd: 2, pool_user_id: "u_1", effective_tier: "free" };

test("funds prints the checkout first and waits for the money", async () => {
  const { api } = setup();
  host.fetch = api.fetch;
  const credits = api.on("GET", "/v1/usage/credits", json(CREDITS), json({ ...CREDITS, balance_usd: 29 }));
  const made = api.on("POST", "/v1/account/payment_links", json({
    kind: "funds", label: "$25 of funds", price_usd: 28.75, amount_usd: 25, url: "https://noclick.com/pay/job_1",
    operation_id: "op_pay", expires_at: null,
  }));
  api.on("GET", "/v1/operations/op_pay/wait", json(operation({ id: "op_pay", kind: "payment", status: "succeeded" })));
  const io = captured();
  assert.equal(await main(["funds", "25"], io), OK, io.stderr.join("\n"));
  assert.deepEqual(io.stdout.slice(0, 3), [
    "Balance $4.00: $2.00 of NoClick's credit and $2.00 of funds you added.",
    "Add $25.00 of funds ($28.75 with the plan's fee) at this checkout, no sign-in needed: open it here, or send it to whoever pays.",
    "https://noclick.com/pay/job_1"]);
  assert.deepEqual(opened, ["https://noclick.com/pay/job_1"]);
  assert.equal((made.last.body as { amount_usd: number }).amount_usd, 25);
  assert.ok(io.stderr.includes("Added $25.00.") && io.stdout.at(-1)!.startsWith("Balance $29.00") && credits.count === 2);
});
