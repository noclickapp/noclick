"""A page's start code (``noclick.StartCode``): made, read and claimed with no key, the code itself going along in its
header (never the URL), and a code NoClick never made raises ``noclick.NotFound``."""

import json

import httpx
import pytest
import respx

import noclick as nc
from platform_helpers import BASE

CODE = "nc_start_Wq3vT8xLm2Kp9Rz4Yb7Nc1Dh"
STATUS = {
    "object": "start_code", "id": "stc_1", "status": "used", "source": "agents", "page": "/agents/claude-code/gmail",
    "harness": "claude-code", "agent": "Claude Code", "apps": [{"integration": "gmail", "connected": True}],
    "created_at": "2026-12-09T10:00:00+00:00", "expires_at": "2026-12-09T10:30:00+00:00",
    "redeemed_at": "2026-12-09T10:04:00+00:00", "mcp_reached_at": None, "connected_at": "2026-12-09T10:06:00+00:00",
    "first_operation_at": None, "claimed_at": None,
}


def test_says_whether_pages_make_them_and_makes_one_with_no_key():
    with respx.mock(base_url=BASE) as api:
        api.get("/v1/public/start_codes/offer").respond(json={
            "object": "start_code_offer", "offered": True, "expires_in_s": 1800,
            "claim_credit_usd": 2, "terms": {"developer_terms": "https://noclick.test/legal/developer-terms"}})
        made = api.post("/v1/public/start_codes").respond(
            201, json={**STATUS, "status": "waiting", "redeemed_at": None, "code": CODE})
        offer = nc.StartCode.offer(base_url=BASE)
        assert (offer.offered, offer.expires_in_s, offer.claim_credit_usd) == (True, 1800, 2)
        assert offer.terms == {"developer_terms": "https://noclick.test/legal/developer-terms"}
        code = nc.StartCode.create(source="agents", page="/agents/claude-code/gmail", harness="claude-code",
                                   agent="Claude Code", apps=["gmail"], visitor="ph_1", accept_terms=True,
                                   base_url=BASE)
        assert (code.code, code.status) == (CODE, "waiting")
        sent = made.calls.last.request
        assert json.loads(sent.content) == {
            "source": "agents", "page": "/agents/claude-code/gmail", "harness": "claude-code", "agent": "Claude Code",
            "apps": ["gmail"], "visitor": "ph_1", "accept_terms": True}
        assert "authorization" not in sent.headers


def test_reads_how_far_it_went_and_claims_its_account_with_the_code_alone_in_its_header():
    with respx.mock(base_url=BASE) as api:
        read = api.get("/v1/public/start_codes/current").respond(json=STATUS)
        sent = api.post("/v1/public/start_codes/current/claim").respond(json={
            "object": "owner_email", "status": "code_sent", "email": "maya@morrowbakery.test",
            "expires_in_minutes": 15})
        confirmed = api.post("/v1/public/start_codes/current/claim/confirm").respond(json={
            "object": "owner_email", "status": "added", "email": "maya@morrowbakery.test", "merged": False,
            "credit_usd": 2})
        code = nc.StartCode(CODE, base_url=BASE)
        status = code.get()
        assert (status.id, status.status, status.agent) == ("stc_1", "used", "Claude Code")
        assert [(a.integration, a.connected) for a in status.apps] == [("gmail", True)]
        assert status.redeemed_at.isoformat() == "2026-12-09T10:04:00+00:00" and status.claimed_at is None
        request = read.calls.last.request
        assert request.headers["noclick-start-code"] == CODE and "authorization" not in request.headers
        assert CODE not in str(request.url)
        assert code.claim("maya@morrowbakery.test").status == "code_sent"
        assert json.loads(sent.calls.last.request.content) == {"email": "maya@morrowbakery.test"}
        claimed = code.confirm_claim("482913")
        assert (claimed.status, claimed.merged, claimed.credit_usd) == ("added", False, 2)
        assert json.loads(confirmed.calls.last.request.content) == {"code": "482913"}
        assert confirmed.calls.last.request.headers["noclick-start-code"] == CODE
        assert CODE not in repr(code)


def test_a_code_noclick_never_made_is_not_found():
    with respx.mock(base_url=BASE) as api:
        api.get("/v1/public/start_codes/current").mock(return_value=httpx.Response(
            404, json={"error": {"type": "not_found", "message": "No such start code."}}))
        with pytest.raises(nc.NotFound):
            nc.StartCode("nc_start_unknown", base_url=BASE).get()
