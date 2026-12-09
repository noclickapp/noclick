// A page's start code (`StartCode`): made, read and claimed with no key, the code itself going along in its header
// (never the URL), and a code NoClick never made rejects as not found.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as nc from "../src/index.ts";
import { BASE, MockApi, apiError, json } from "./helpers.ts";

const CODE = "nc_start_Wq3vT8xLm2Kp9Rz4Yb7Nc1Dh";
const STATUS = {
  object: "start_code", id: "stc_1", status: "used", source: "agents", page: "/agents/claude-code/gmail",
  harness: "claude-code", agent: "Claude Code", apps: [{ integration: "gmail", connected: true }],
  created_at: "2026-12-09T10:00:00+00:00", expires_at: "2026-12-09T10:30:00+00:00",
  redeemed_at: "2026-12-09T10:04:00+00:00", mcp_reached_at: null, connected_at: "2026-12-09T10:06:00+00:00",
  first_operation_at: null, claimed_at: null,
};

test("StartCode says whether pages make them, and makes one with no key", async () => {
  const api = new MockApi();
  api.on("GET", "/v1/public/start_codes/offer", json({
    object: "start_code_offer", offered: true, expires_in_s: 1800, claim_credit_usd: 2,
    terms: { developer_terms: "https://noclick.test/legal/developer-terms" },
  }));
  const made = api.on("POST", "/v1/public/start_codes", json({ ...STATUS, status: "waiting", redeemed_at: null, code: CODE }, { status: 201 }));
  const offer = await nc.StartCode.offer({ baseUrl: BASE, fetch: api.fetch });
  assert.deepEqual([offer.offered, offer.expiresInS, offer.claimCreditUsd], [true, 1800, 2]);
  assert.deepEqual(offer.terms, { developer_terms: "https://noclick.test/legal/developer-terms" });
  const code = await nc.StartCode.create({
    source: "agents", page: "/agents/claude-code/gmail", harness: "claude-code", agent: "Claude Code", apps: ["gmail"],
    visitor: "ph_1", acceptTerms: true, baseUrl: BASE, fetch: api.fetch,
  });
  assert.equal(code.code, CODE);
  assert.equal(code.status, "waiting");
  assert.deepEqual(made.last.body, {
    source: "agents", page: "/agents/claude-code/gmail", harness: "claude-code", agent: "Claude Code", apps: ["gmail"],
    visitor: "ph_1", accept_terms: true,
  });
  assert.equal(made.last.headers.get("Authorization"), null);
});

test("StartCode reads how far it went and claims its account with the code alone, in its header", async () => {
  const api = new MockApi();
  const read = api.on("GET", "/v1/public/start_codes/current", json(STATUS));
  const sent = api.on("POST", "/v1/public/start_codes/current/claim", json({ object: "owner_email", status: "code_sent", email: "maya@morrowbakery.test", expires_in_minutes: 15 }));
  const confirmed = api.on("POST", "/v1/public/start_codes/current/claim/confirm", json({ object: "owner_email", status: "added", email: "maya@morrowbakery.test", merged: false, credit_usd: 2 }));
  const code = new nc.StartCode(CODE, { baseUrl: BASE, fetch: api.fetch });
  const status = await code.get();
  assert.deepEqual([status.id, status.status, status.agent], ["stc_1", "used", "Claude Code"]);
  assert.deepEqual(status.apps, [{ integration: "gmail", connected: true }]);
  assert.equal(status.redeemedAt?.toISOString(), "2026-12-09T10:04:00.000Z");
  assert.equal(status.claimedAt, null);
  assert.equal(read.last.headers.get("NoClick-Start-Code"), CODE);
  assert.equal(read.last.headers.get("Authorization"), null);
  assert.equal(read.last.path.includes(CODE) || [...read.last.query.values()].includes(CODE), false);
  assert.equal((await code.claim("maya@morrowbakery.test")).status, "code_sent");
  assert.deepEqual(sent.last.body, { email: "maya@morrowbakery.test" });
  const claimed = await code.confirmClaim("482913");
  assert.deepEqual([claimed.status, claimed.merged, claimed.creditUsd], ["added", false, 2]);
  assert.deepEqual(confirmed.last.body, { code: "482913" });
  assert.equal(confirmed.last.headers.get("NoClick-Start-Code"), CODE);
  const gone = new MockApi();
  gone.on("GET", "/v1/public/start_codes/current", apiError(404, "not_found", "No such start code."));
  await assert.rejects(new nc.StartCode("nc_start_unknown", { baseUrl: BASE, fetch: gone.fetch }).get(), nc.NotFound);
});
