/**
 * Opening a page in this machine's default browser, brought to the front, for a person to act on (a connect link, a
 * payment, a sign-in), as the Python CLI's `noclick/_cli/browser.py` does: whether or not a terminal is attached, since
 * a coding agent runs these commands for its person; never in CI, nor on Linux with no display (under WSL, the Windows
 * browser). Where it can't, the command prints the link, which it does anyway.
 */

import { host } from "./host.ts";

/** Whether a person may be looking at this machine's screen: not CI, and on Linux a display (or WSL's Windows). */
export function desktop(): boolean {
  const ci = (host.env.CI ?? "").trim().toLowerCase();
  if (ci && ci !== "0" && ci !== "false") return false;
  if (host.platform === "darwin" || host.platform === "win32") return true;
  if (host.platform === "linux" && host.wsl()) return true;
  return Boolean(host.env.DISPLAY || host.env.WAYLAND_DISPLAY);
}

/** Hand `url` to the default browser, which comes to the front; false where there's no desktop or nothing took it. */
export function openInBrowser(url: string): boolean {
  return desktop() && host.openUrl(url);
}
