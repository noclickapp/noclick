"""Where you work from: ``noclick profile`` (the logins this machine keeps, and which one commands use),
``noclick completion`` (Tab for your shell), ``noclick dashboard`` (the console in a browser), ``noclick funds`` (the
balance, and adding to it in a browser) and ``noclick changelog`` (what changed lately)."""

from __future__ import annotations

import argparse
import os
import sys
from typing import Any, Dict, List, Optional

import httpx

from ... import cli
from ..._client import API_KEY_ENV, CONSOLE_BASE_URL, DEFAULT_BASE_URL
from ..._usage import Usage
from ...account import Account
from ...exceptions import NotFound, OperationExpired, OperationTimeout
from ...operation import Operation
from .. import browser, changelog, completion, output as out
from ..commands import UsageError
from ..exits import WaitingOnPerson

CONSOLE_URL_ENV = "NOCLICK_CONSOLE_URL"
# NoClick's own site, where the signed-in owner adds funds; another one's address for another API.
SITE_URL_ENV = "NOCLICK_SITE_URL"
SITE_URL = "https://noclick.com"
# How long funds waits for the money by default: long enough to pay at checkout, short of an agent's shell timing out.
FUNDS_WAIT_S = 300.0


# --- profiles ----------------------------------------------------------------------------------------------------


def _profile_view(name: str, login: Dict[str, Any], active: Optional[str]) -> Dict[str, Any]:
    return {"name": name, "active": name == active, "email": login.get("email"), "key_name": login.get("key_name"),
            "key_prefix": login.get("key_prefix"), "store": login.get("store"),
            "api_url": login.get("api_url") or DEFAULT_BASE_URL}


def _stored() -> Dict[str, Dict[str, Any]]:
    return {name: login for name, login in cli._read_config().get("profiles", {}).items() if login.get("store")}


def _env_note() -> None:
    if os.environ.get(API_KEY_ENV):
        out.note(f"{API_KEY_ENV} is set in this shell: commands use it, whichever profile is active.")


def cmd_profile_list(args: argparse.Namespace) -> int:
    active, why = args.profile, args.profile_source
    rows = [_profile_view(name, login, active) for name, login in sorted(_stored().items())]
    if args.json:
        out.print_json({"data": rows, "active": active, "active_source": why})
        return 0
    out.table(["", "PROFILE", "ACCOUNT", "KEY", "API"],
              [("*" if r["active"] else "", r["name"], r["email"] or "-", r["key_name"] or r["key_prefix"] or "-",
                r["api_url"]) for r in rows], empty="No stored logins: noclick login signs one in.")
    if rows:
        out.note(f"* is active ({cli.PROFILE_SOURCES[why]}). Switch: noclick profile use <name>")
    if active not in {r["name"] for r in rows}:
        out.note(f"The active profile, {active} ({cli.PROFILE_SOURCES[why]}), has no stored login.")
    _env_note()
    return 0


def cmd_profile_use(args: argparse.Namespace) -> int:
    stored = _stored()
    if args.name not in stored:
        raise out.run(NotFound(f"No stored login is called {args.name}"
                                  + (f" (stored: {', '.join(sorted(stored))})." if stored else "."),
                                  next_step="Sign in under that name."), [f"noclick login --profile {args.name}"])
    config = cli._read_config()
    config[cli.DEFAULT_PROFILE_KEY] = args.name
    cli._write_config(config)
    if args.json:
        out.print_json({"active": args.name, "email": stored[args.name].get("email")})
    else:
        email = stored[args.name].get("email")
        out.line(f"Commands now use the profile {args.name}{f' ({email})' if email else ''}.")
    if os.environ.get(cli.PROFILE_ENV) and os.environ[cli.PROFILE_ENV] != args.name:
        out.note(f"{cli.PROFILE_ENV}={os.environ[cli.PROFILE_ENV]} is set in this shell and still wins: unset it.")
    _env_note()
    return 0


def cmd_profile_show(args: argparse.Namespace) -> int:
    active, why = args.profile, args.profile_source
    name = args.name or active
    login = _stored().get(name)
    if login is None:
        raise out.run(NotFound(f"No stored login is called {name}.", next_step="Sign in under that name."),
                         [f"noclick login --profile {name}"])
    view = {**_profile_view(name, login, active), **({"active_source": why} if name == active else {})}
    if args.json:
        out.print_json(view)
        return 0
    where = "the OS keychain" if login.get("store") == "keychain" else "a file only you can read"
    for label, value in (("Profile", f"{name} ({cli.PROFILE_SOURCES[why]})" if name == active else name),
                         ("Account", view["email"]),
                         ("Key", f"{view['key_name'] or 'unnamed'} ({view['key_prefix'] or '?'}…), in {where}"),
                         ("API", view["api_url"])):
        if value:
            out.line(f"{label:<8} {value}")
    _env_note()
    return 0


# --- completion ----------------------------------------------------------------------------------------------------


def cmd_completion(args: argparse.Namespace) -> int:
    if not args.install:
        sys.stdout.write(completion.SCRIPTS[args.shell])
        return 0
    for line in completion.install(args.shell):
        out.line(line)
    out.note("Open a new shell to use it.")
    return 0


# --- the console ---------------------------------------------------------------------------------------------------


def _console(api_url: str) -> str:
    given = os.environ.get(CONSOLE_URL_ENV)
    if given:
        return given.rstrip("/")
    if api_url.rstrip("/") != DEFAULT_BASE_URL:
        raise cli.CommandError(f"This profile's API ({api_url}) has no console NoClick knows the address of.",
                               next_step=f"Set {CONSOLE_URL_ENV} to its address.")
    return CONSOLE_BASE_URL


def _site(api_url: str) -> str:
    given = os.environ.get(SITE_URL_ENV)
    if given:
        return given.rstrip("/")
    if api_url.rstrip("/") != DEFAULT_BASE_URL:
        raise cli.CommandError(f"This profile's API ({api_url}) has no site NoClick knows the address of.",
                               next_step=f"Set {SITE_URL_ENV} to its address.")
    return SITE_URL


def cmd_dashboard(args: argparse.Namespace) -> int:
    creds = cli.resolve_credentials(args.profile)
    url = _console(creds.api_url)
    if args.app:
        signed = cli._signed_in(args.profile)
        cli.configure(api_key=signed.key, base_url=signed.api_url)
        url = f"{url}/resources/apps/{cli._app(args.app).id}"
    opened = not args.json and browser.open_url(url)
    if args.json:
        out.print_json({"url": url, "opened": False})
        return 0
    if opened:
        out.note("Opened it in your browser.")
    out.line(url)
    return 0


# --- funds ---------------------------------------------------------------------------------------------------------


def _balance_line(balance: Optional[float], credit: Optional[float]) -> str:
    if balance is None:
        return "The balance can't be read right now."
    if credit:
        return (f"Balance {out.usd(balance)}: {out.usd(credit)} of NoClick's credit and "
                f"{out.usd(max(balance - credit, 0.0))} of funds you added.")
    return f"Balance {out.usd(balance)}."


def _wait_for_payment(operation_id: str, timeout: float, url: str) -> None:
    try:
        Operation.from_id(operation_id).wait(timeout=timeout)
    except OperationTimeout:
        raise WaitingOnPerson("Still waiting for the payment at the checkout link.", link=url,
                              next_step="Once it's paid, run noclick funds to see the balance.",
                              run=["noclick funds --no-open"]) from None
    except OperationExpired:
        raise WaitingOnPerson("The checkout link lapsed unpaid.", link=None,
                              next_step="Make a new one: noclick funds <amount>", run=["noclick funds 25"]) from None


def _wait_for_balance(before: Optional[float], timeout: float, url: str) -> None:
    """Until the balance rises past ``before``: funds added in the app make no operation to wait on."""
    ends = cli._clock() + timeout
    while True:
        now = Usage.credits().balance_usd
        if now is not None and (before is None or now > before):
            return
        if cli._clock() >= ends:
            raise WaitingOnPerson("Still waiting for funds to land.", link=url,
                                  next_step="Once they're added, run noclick funds to see the balance.",
                                  run=["noclick funds --no-open"])
        cli._sleep(cli.POLL_S)


def cmd_funds(args: argparse.Namespace) -> int:
    meter = Usage.credits()
    before = meter.balance_usd
    if args.no_open:
        if args.json:
            out.print_json({"balance_usd": before, "credit_usd": meter.credit_usd})
        else:
            out.line(_balance_line(before, meter.credit_usd))
        return 0
    if args.amount is not None:
        link = Account.payment_link(amount_usd=args.amount)
        url = link.url
        said = (f"Add {out.usd(float(link.raw.get('amount_usd') or args.amount))} of funds "
                f"({out.usd(link.price_usd)} with the plan's fee) at this checkout, no sign-in needed: open it here, "
                "or send it to whoever pays.")
    else:
        link = None
        url = f"{_site(cli.resolve_credentials(args.profile).api_url)}/dashboard?action=topup"
        said = ("Add funds on NoClick, signed in as the account's owner: pick an amount there, and have it refill "
                "automatically if you like. For a link anyone can pay: noclick funds <amount>.")
    # The link first, whatever happens next: whoever pays may be at another machine than this one.
    for each in (_balance_line(before, meter.credit_usd), said, url):
        if args.json:
            out.note(each)
        else:
            out.line(each)
    opened = not args.no_browser and browser.open_url(url)
    out.note("Opened it in your browser." if opened else "No browser opened here." if args.no_browser else
             "No browser opened: this machine has no desktop. Send the link to whoever pays.")
    added = None
    if not args.no_wait:
        if not args.json:
            out.note(f"Waiting for the money to land (up to {args.timeout:g}s)...")
        if link is not None and link.operation_id:
            _wait_for_payment(link.operation_id, args.timeout, url)
        else:
            _wait_for_balance(before, args.timeout, url)
        meter = Usage.credits()
        if meter.balance_usd is not None and before is not None:
            added = round(meter.balance_usd - before, 2)
        if not args.json:
            out.note(f"Added {out.usd(added)}." if added is not None else "Paid.")
            out.line(_balance_line(meter.balance_usd, meter.credit_usd))
    if args.json:
        out.print_json({"balance_usd": meter.balance_usd, "credit_usd": meter.credit_usd, "url": url,
                        "opened": opened, "added_usd": added})
    return 0


# --- the changelog -------------------------------------------------------------------------------------------------


def _changes() -> List[Dict[str, Any]]:
    url = changelog.page_url()
    try:
        response = httpx.get(url, timeout=30, follow_redirects=True, headers={"User-Agent": cli.USER_AGENT})
    except httpx.HTTPError as err:
        raise cli.CommandError(f"Couldn't read the changelog at {url}: {err}.",
                               next_step=f"Check your connection, or {changelog.DOCS_URL_ENV}.") from None
    if response.status_code != 200:
        raise cli.CommandError(f"Couldn't read the changelog at {url}: it answered {response.status_code}.",
                               next_step=f"Check {changelog.DOCS_URL_ENV}, which names the docs it's read from.")
    return changelog.parse(response.text, changelog.docs_url())


def cmd_changelog(args: argparse.Namespace) -> int:
    entries = _changes()
    if args.change:
        found = changelog.find(entries, args.change)
        if not found:
            raise out.run(NotFound(f"No change in the changelog is called {args.change!r}.",
                                      next_step="List the changes."), ["noclick changelog"])
        if len(found) > 1:
            raise UsageError(f"{len(found)} changes match {args.change!r}: "
                             f"{', '.join(changelog.ref(e, entries) for e in found[:5])}{', …' if len(found) > 5 else ''}.",
                             next_step="Name one.", run=[f"noclick changelog {changelog.ref(found[0], entries)}"])
        entry = found[0]
        if args.json:
            out.print_json(entry)
            return 0
        kind = " · ".join(v for v in (entry["kind"] and entry["kind"].capitalize(), entry["areas"]) if v)
        out.line(f"## {entry['title']}\n{entry['date']}{f' · {kind}' if kind else ''}\n\n{entry['body']}")
        out.note(f"On the web: {entry['url']}")
        return 0
    shown = entries[:args.limit]
    if args.json:
        out.print_json({"data": shown})
        return 0
    out.table(["DATE", "CHANGE"], [(e["date"], e["title"]) for e in shown], empty="No changelog entries.")
    if shown:
        out.note(f"Read one whole: noclick changelog {changelog.ref(shown[0], entries)}")
    return 0


def register(kit: Any) -> None:
    profile = kit.group("profile", "List the logins this machine keeps and choose the one commands use.",
                        brief="List stored logins and choose the one to use.")
    listed = kit.command(profile, "list", cmd_profile_list,
                         "Each stored login, its account and key; * marks the one commands use.",
                         auth=False, parents=[kit.as_json], brief="Each stored login; * marks the one in use.")
    use = kit.command(profile, "use", cmd_profile_use,
                      "Make a stored login the one commands use (--profile and NOCLICK_PROFILE still win).",
                      auth=False, parents=[kit.as_json], brief="Make a stored login the one commands use.")
    use.add_argument("name", help="The profile's name, as noclick profile list shows it.")
    show = kit.command(profile, "show", cmd_profile_show,
                       "A stored login's account, key and API (default: the active one).",
                       auth=False, parents=[kit.as_json], brief="A stored login's account, key and API.")
    show.add_argument("name", nargs="?", help="The profile's name (default: the active one).")

    shell = kit.command(kit.commands, "completion", cmd_completion,
                        "Print, or --install, Tab completion for your shell.", auth=False)
    shell.add_argument("shell", choices=completion.SHELLS, help="Your shell.")
    shell.add_argument("--install", action="store_true",
                       help="Put it where the shell loads it (running it again changes nothing).")

    console = kit.command(kit.commands, "dashboard", cmd_dashboard,
                          "Open the console in your browser (an app's page when named); prints the URL.",
                          auth=False, parents=[kit.as_json], brief="Open the console in your browser.")
    console.add_argument("app", nargs="?", help="The app's name.")

    funds = kit.command(kit.commands, "funds", cmd_funds,
                        "Show the balance, then open a checkout in your browser (an amount: a one-tap link for it; "
                        "none: NoClick's Add funds page, signed in) and wait until the money lands.",
                        parents=[kit.as_json], brief="Show the balance and add funds in your browser.")
    funds.add_argument("amount", nargs="?", type=int, metavar="USD",
                       help="Whole dollars to add: a checkout link for exactly that, the plan's fee on top.")
    funds.add_argument("--no-open", action="store_true", help="Only show the balance.")
    funds.add_argument("--no-browser", action="store_true", help="Print the link without opening a browser.")
    funds.add_argument("--no-wait", action="store_true", help="Open the checkout and don't wait for the money.")
    funds.add_argument("--timeout", type=float, default=FUNDS_WAIT_S, metavar="SECONDS",
                       help=f"How long to wait for the money (default {FUNDS_WAIT_S:.0f}); then exit 3.")

    changes = kit.command(kit.commands, "changelog", cmd_changelog,
                          "What changed in NoClick lately, newest first, or one change whole (no key needed).",
                          auth=False, parents=[kit.as_json], brief="What changed in NoClick lately, newest first.")
    changes.add_argument("change", nargs="?", help="A change's title or slug: print it whole.")
    changes.add_argument("--limit", type=int, default=10, help="At most this many (default 10).")
