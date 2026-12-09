/**
 * StartCode: a one-time code a NoClick page makes for a visitor who hasn't signed up, carried in the prompt they paste
 * into their own coding agent. `noclick setup <code>` makes their account and signs the CLI in. The code is the page's
 * capability, so it takes no key: the page reads how far it went, follows it live, and claims the account with it.
 */

import { NoClick } from "./client.ts";
import { asList, asObject, num, parseTime, str } from "./object.ts";
import type { JsonObject } from "./object.ts";
import { Room, pageOrigin, roomTokenOf } from "./room.ts";
import type { RoomJoinOptions, RoomToken } from "./room.ts";

/** The header carrying the code: never the URL, which logs keep. */
const HEADER = "NoClick-Start-Code";

/** Where a start code's calls go: the API (`NOCLICK_API_URL`, then `https://api.noclick.com`), and a custom fetch. */
export interface StartCodeOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
}

/** Whether NoClick's pages make start codes, how long one lasts, what a new person who claims its account gets to
 *  start (`claimCreditUsd`: NoClick decides at the claim whether they do), and the terms copying the prompt accepts. */
export interface StartCodeOffer {
  offered: boolean;
  expiresInS: number;
  claimCreditUsd: number;
  terms: Record<string, string>;
  raw: JsonObject;
}

/** One of the apps a start code's prompt connects, and whether its account holds it connected. */
export interface StartCodeApp {
  integration: string;
  connected: boolean;
}

/** How far a start code went: `waiting` to be used, `used` or `expired`; when its account was made (`redeemedAt`), the
 *  first time its key reached NoClick's MCP server, connected an account and ran an operation, each of its apps
 *  connected, and when a person claimed the account (`claimedAt`). */
export interface StartCodeStatus {
  id: string;
  status: "waiting" | "used" | "expired";
  source: string;
  page: string | null;
  harness: string | null;
  agent: string;
  apps: StartCodeApp[];
  createdAt: Date | null;
  expiresAt: Date | null;
  redeemedAt: Date | null;
  mcpReachedAt: Date | null;
  connectedAt: Date | null;
  firstOperationAt: Date | null;
  claimedAt: Date | null;
  raw: JsonObject;
}

/** A start code as it's made: its `code`, shown this once, and how far it went (nowhere yet). */
export interface StartCodeMade extends StartCodeStatus {
  code: string;
}

/** A claim of a start code's account by email: the code sent (`code_sent`), then the account the person's (`added`),
 *  folded into the account that already had the email (`merged`), with the starter credit a new person's got. */
export interface StartCodeClaim {
  email: string;
  status: string;
  merged: boolean;
  creditUsd: number;
  expiresInMinutes: number | null;
  raw: JsonObject;
}

/** What `StartCode.create` takes: where it's made (`source`: `agents` or `mcp`, and the page's path), the coding agent
 *  it's for (`harness`, a slug, and `agent`, as the page names it), the apps the prompt connects (by the name
 *  `noclick connect` takes), the visitor's analytics id, and `acceptTerms` once the page says copying accepts NoClick's
 *  Terms. */
export interface StartCodeCreateOptions extends StartCodeOptions {
  source: string;
  page?: string;
  harness?: string;
  agent?: string;
  apps?: string[];
  visitor?: string;
  acceptTerms: boolean;
}

function anonymous(options: StartCodeOptions, code?: string): NoClick {
  return new NoClick({ apiKey: "", baseUrl: options.baseUrl, fetch: options.fetch, headers: code ? { [HEADER]: code } : undefined });
}

function statusOf(raw: JsonObject): StartCodeStatus {
  const status = str(raw.status);
  return {
    id: str(raw.id) ?? "",
    status: status === "used" || status === "expired" ? status : "waiting",
    source: str(raw.source) ?? "",
    page: str(raw.page),
    harness: str(raw.harness),
    agent: str(raw.agent) ?? "",
    apps: asList(raw.apps).map((app) => {
      const one = asObject(app);
      return { integration: str(one.integration) ?? "", connected: one.connected === true };
    }),
    createdAt: parseTime(raw.created_at),
    expiresAt: parseTime(raw.expires_at),
    redeemedAt: parseTime(raw.redeemed_at),
    mcpReachedAt: parseTime(raw.mcp_reached_at),
    connectedAt: parseTime(raw.connected_at),
    firstOperationAt: parseTime(raw.first_operation_at),
    claimedAt: parseTime(raw.claimed_at),
    raw,
  };
}

function claimOf(raw: JsonObject): StartCodeClaim {
  return {
    email: str(raw.email) ?? "", status: str(raw.status) ?? "", merged: raw.merged === true,
    creditUsd: num(raw.credit_usd) ?? 0, expiresInMinutes: num(raw.expires_in_minutes), raw,
  };
}

/**
 * A start code, as the page that made it holds it. NoClick's /agents and /mcp pages make one for a visitor who hasn't
 * signed up: their coding agent runs `noclick setup <code>`, which makes their NoClick account (an agent's account,
 * which they claim with their email) and signs the CLI in. The page follows it with the code alone.
 *
 *     const made = await StartCode.create({ source: "agents", agent: "Claude Code", apps: ["gmail"], acceptTerms: true });
 *     const code = new StartCode(made.code);
 *     const room = await code.join();
 *     room.on("event", async () => console.log((await code.get()).status)); // start_code:moved
 */
export class StartCode {
  readonly code: string;
  readonly #client: NoClick;

  constructor(code: string, options: StartCodeOptions = {}) {
    this.code = code;
    this.#client = anonymous(options, code);
  }

  /** Whether NoClick's pages set NoClick up in a visitor's own coding agent with no sign-up first: `offered`. */
  static async offer(options: StartCodeOptions = {}): Promise<StartCodeOffer> {
    const raw = asObject(await anonymous(options).request("GET", "/v1/public/start_codes/offer", { user: null, anonymous: true }));
    const terms = asObject(raw.terms);
    return {
      offered: raw.offered === true, expiresInS: num(raw.expires_in_s) ?? 0, claimCreditUsd: num(raw.claim_credit_usd) ?? 0,
      terms: Object.fromEntries(Object.entries(terms).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))), raw,
    };
  }

  /**
   * Make a start code for a page's visitor, with no key: its `code` is shown this once, to put in the prompt they copy.
   * Rejects with `PermissionDenied` (`details.reason` `not_launched`) while NoClick's pages sign their visitors up
   * first, and `RateLimited` past an address's codes for the day.
   */
  static async create(options: StartCodeCreateOptions): Promise<StartCodeMade> {
    const { source, page, harness, agent, apps, visitor, acceptTerms } = options;
    const raw = asObject(await anonymous(options).request("POST", "/v1/public/start_codes", {
      json: {
        source, ...(page ? { page } : {}), ...(harness ? { harness } : {}), ...(agent ? { agent } : {}),
        apps: apps ?? [], ...(visitor ? { visitor } : {}), accept_terms: acceptTerms,
      },
      user: null, anonymous: true,
    }));
    return { ...statusOf(raw), code: str(raw.code) ?? "" };
  }

  /** How far the code went. Rejects with `NotFound` for a code NoClick never made. */
  async get(): Promise<StartCodeStatus> {
    return statusOf(asObject(await this.#client.request("GET", "/v1/public/start_codes/current", { user: null, anonymous: true })));
  }

  /** A single-use token for the code's room, where a `start_code:moved` event arrives each time it goes further.
   *  View-only. `join` asks for one itself. */
  async roomToken(options: { origin?: string } = {}): Promise<RoomToken> {
    const origin = options.origin ?? pageOrigin();
    return roomTokenOf(asObject(await this.#client.request("POST", "/v1/public/start_codes/current/room", {
      json: origin ? { origin } : {}, user: null, anonymous: true,
    })));
  }

  /** Joins the code's room: a `start_code:moved` event each time it goes further, when to `get()` it again. It
   *  reconnects by itself. */
  async join(options: Pick<RoomJoinOptions, "signal" | "onStatus" | "WebSocket"> = {}): Promise<Room> {
    const id = (await this.get()).id;
    return Room.join(`start_code:${id}`, { ...options, token: async () => this.roomToken() });
  }

  /** Claim the code's account for a person: a code to `email`, which `confirmClaim` takes. Rejects with `Conflict`
   *  before the code was used, or once the account is claimed. */
  async claim(email: string): Promise<StartCodeClaim> {
    return claimOf(asObject(await this.#client.request("POST", "/v1/public/start_codes/current/claim", {
      json: { email }, user: null, anonymous: true,
    })));
  }

  /** The code the email carried: the account becomes the person's, or folds into their account that already has the
   *  email (`merged`); a new person's gets the starter credit (`creditUsd`). */
  async confirmClaim(code: string): Promise<StartCodeClaim> {
    return claimOf(asObject(await this.#client.request("POST", "/v1/public/start_codes/current/claim/confirm", {
      json: { code }, user: null, anonymous: true,
    })));
  }
}
