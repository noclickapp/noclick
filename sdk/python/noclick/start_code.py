"""StartCode: a one-time code a NoClick page makes for a visitor who hasn't signed up, carried in the prompt they paste
into their own coding agent. ``noclick setup <code>`` makes their account and signs the CLI in. The code is the page's
capability, so it takes no key: the page reads how far it went, follows it live, and claims the account with it."""

from __future__ import annotations

from dataclasses import dataclass, field as dc_field
from datetime import datetime
from typing import Any, Dict, List, Optional, Sequence

from ._client import Client
from ._object import parse_time
from ._sync import synced
from .room import RoomToken

_HEADER = "NoClick-Start-Code"


@dataclass(frozen=True)
class StartCodeOffer:
    """Whether NoClick's pages make start codes (``offered``), how long one lasts, what a new person who claims its
    account gets to start (``claim_credit_usd``: NoClick decides at the claim whether they do), and the terms copying
    the prompt accepts."""

    offered: bool
    expires_in_s: int
    terms: Dict[str, str] = dc_field(default_factory=dict)
    claim_credit_usd: float = 0.0
    raw: Dict[str, Any] = dc_field(default_factory=dict, repr=False)


@dataclass(frozen=True)
class StartCodeApp:
    """One of the apps a start code's prompt connects, and whether its account holds it connected."""

    integration: str
    connected: bool


@dataclass(frozen=True)
class StartCodeStatus:
    """How far a start code went: ``waiting`` to be used, ``used`` or ``expired``; when its account was made
    (``redeemed_at``), the first time its key reached NoClick's MCP server, connected an account and ran an operation,
    each of its apps connected, and when a person claimed the account (``claimed_at``)."""

    id: str
    status: str
    source: str
    page: Optional[str]
    harness: Optional[str]
    agent: str
    apps: List[StartCodeApp]
    created_at: Optional[datetime]
    expires_at: Optional[datetime]
    redeemed_at: Optional[datetime]
    mcp_reached_at: Optional[datetime]
    connected_at: Optional[datetime]
    first_operation_at: Optional[datetime]
    claimed_at: Optional[datetime]
    raw: Dict[str, Any] = dc_field(default_factory=dict, repr=False)


@dataclass(frozen=True)
class StartCodeMade(StartCodeStatus):
    """A start code as it's made: its ``code``, shown this once, and how far it went (nowhere yet)."""

    code: str = ""


@dataclass(frozen=True)
class StartCodeClaim:
    """A claim of a start code's account by email: the code sent (``code_sent``), then the account the person's
    (``added``), folded into the account that already had the email (``merged``), with the starter credit a new
    person's got (``credit_usd``)."""

    email: str
    status: str
    merged: bool
    credit_usd: float
    expires_in_minutes: Optional[int]
    raw: Dict[str, Any] = dc_field(default_factory=dict, repr=False)


def _status_fields(raw: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(raw.get("id") or ""), "status": str(raw.get("status") or "waiting"),
        "source": str(raw.get("source") or ""), "page": raw.get("page"), "harness": raw.get("harness"),
        "agent": str(raw.get("agent") or ""),
        "apps": [StartCodeApp(str(a.get("integration") or ""), a.get("connected") is True)
                 for a in raw.get("apps") or [] if isinstance(a, dict)],
        "created_at": parse_time(raw.get("created_at")), "expires_at": parse_time(raw.get("expires_at")),
        "redeemed_at": parse_time(raw.get("redeemed_at")), "mcp_reached_at": parse_time(raw.get("mcp_reached_at")),
        "connected_at": parse_time(raw.get("connected_at")),
        "first_operation_at": parse_time(raw.get("first_operation_at")),
        "claimed_at": parse_time(raw.get("claimed_at")), "raw": raw,
    }


def _claim(raw: Dict[str, Any]) -> StartCodeClaim:
    return StartCodeClaim(str(raw.get("email") or ""), str(raw.get("status") or ""), raw.get("merged") is True,
                          float(raw.get("credit_usd") or 0), raw.get("expires_in_minutes"), raw)


class StartCode:
    """A start code, as the page that made it holds it. NoClick's /agents and /mcp pages make one for a visitor who
    hasn't signed up: their coding agent runs ``noclick setup <code>``, which makes their NoClick account (an agent's
    account, which they claim with their email) and signs the CLI in. The page follows it with the code alone.

    Usage::

        made = noclick.StartCode.create(source="agents", agent="Claude Code", apps=["gmail"], accept_terms=True)
        print(noclick.StartCode(made.code).get().status)  # waiting, until a coding agent uses it
    """

    def __init__(self, code: str, *, base_url: Optional[str] = None) -> None:
        self.code = code
        self._client = Client(api_key="", base_url=base_url, headers={_HEADER: code})

    def __repr__(self) -> str:
        return "noclick.StartCode(code=...)"

    @synced
    @staticmethod
    async def offer(*, base_url: Optional[str] = None) -> StartCodeOffer:
        """Whether NoClick's pages set NoClick up in a visitor's own coding agent with no sign-up first.

        Returns:
            The ``StartCodeOffer``: ``offered``, and what a page says of it.

        Usage::

            if noclick.StartCode.offer().offered:
                ...
        """
        raw = await Client(api_key="", base_url=base_url).request(
            "GET", "/v1/public/start_codes/offer", user=None, anonymous=True) or {}
        terms = {k: v for k, v in (raw.get("terms") or {}).items() if isinstance(v, str)}
        return StartCodeOffer(raw.get("offered") is True, int(raw.get("expires_in_s") or 0), terms,
                              float(raw.get("claim_credit_usd") or 0), raw)

    @synced
    @staticmethod
    async def create(*, source: str, accept_terms: bool, page: Optional[str] = None, harness: Optional[str] = None,
                     agent: Optional[str] = None, apps: Sequence[str] = (), visitor: Optional[str] = None,
                     base_url: Optional[str] = None) -> StartCodeMade:
        """Make a start code for a page's visitor, with no key: where it's made (``source``: ``agents`` or ``mcp``,
        and the ``page``'s path), the coding agent it's for (``harness``, a slug, and ``agent``, as the page names
        it), the apps the prompt connects (by the name ``noclick connect`` takes), the visitor's analytics id, and
        ``accept_terms`` once the page says copying accepts NoClick's Terms.

        Returns:
            The ``StartCodeMade``: its ``code``, shown this once.

        Raises:
            PermissionDenied: With ``reason`` ``not_launched`` while NoClick's pages sign their visitors up first.
            RateLimited: Past an address's codes for the day.

        Usage::

            made = noclick.StartCode.create(source="mcp", apps=["slack"], accept_terms=True)
        """
        body: Dict[str, Any] = {"source": source, "apps": list(apps), "accept_terms": accept_terms}
        for key, value in (("page", page), ("harness", harness), ("agent", agent), ("visitor", visitor)):
            if value is not None:
                body[key] = value
        raw = await Client(api_key="", base_url=base_url).request(
            "POST", "/v1/public/start_codes", json=body, user=None, anonymous=True) or {}
        return StartCodeMade(**_status_fields(raw), code=str(raw.get("code") or ""))

    @synced
    async def get(self) -> StartCodeStatus:
        """How far the code went.

        Returns:
            The ``StartCodeStatus``.

        Raises:
            NotFound: A code NoClick never made.

        Usage::

            noclick.StartCode(code).get().redeemed_at
        """
        raw = await self._client.request("GET", "/v1/public/start_codes/current", user=None, anonymous=True) or {}
        return StartCodeStatus(**_status_fields(raw))

    @synced
    async def room_token(self, *, origin: Optional[str] = None) -> RoomToken:
        """A single-use token for the code's room, where a ``start_code:moved`` event arrives each time it goes
        further: a page joins with it (``StartCode.join`` in TypeScript). View-only. ``origin`` is the page's
        (``location.origin``); the socket must come from it.

        Returns:
            The token, the socket's ``url`` (carrying its ticket) and what it lets the page do (``view``).

        Usage::

            token = noclick.StartCode(code).room_token(origin="https://noclick.com")
        """
        raw = await self._client.request("POST", "/v1/public/start_codes/current/room",
                                         json={"origin": origin} if origin else {}, user=None, anonymous=True) or {}
        return RoomToken(str(raw.get("url") or ""), str(raw.get("token") or ""), str(raw.get("access") or "view"),
                         parse_time(raw.get("expires_at")), parse_time(raw.get("connection_ends_at")), raw)

    @synced
    async def claim(self, email: str) -> StartCodeClaim:
        """Claim the code's account for a person: a code to ``email``, which ``confirm_claim`` takes.

        Returns:
            The ``StartCodeClaim`` (``code_sent``).

        Raises:
            Conflict: Before the code was used, or once the account is claimed.

        Usage::

            noclick.StartCode(code).claim("maya@morrowbakery.com")
        """
        raw = await self._client.request("POST", "/v1/public/start_codes/current/claim", json={"email": email},
                                         user=None, anonymous=True) or {}
        return _claim(raw)

    @synced
    async def confirm_claim(self, code: str) -> StartCodeClaim:
        """The code the email carried: the account becomes the person's, or folds into their account that already has
        the email (``merged``); a new person's gets the starter credit (``credit_usd``).

        Returns:
            The ``StartCodeClaim`` (``added``).

        Usage::

            noclick.StartCode(code).confirm_claim("482913").credit_usd
        """
        raw = await self._client.request("POST", "/v1/public/start_codes/current/claim/confirm", json={"code": code},
                                         user=None, anonymous=True) or {}
        return _claim(raw)
