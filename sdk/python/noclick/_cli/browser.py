"""Opening a page in this machine's default browser, brought to the front, for a person to act on (a connect link, a
payment, a sign-in). It opens whether or not a terminal is attached, since a coding agent runs these commands for its
person; never in CI, nor on Linux with no display. Where it can't, the command prints the link, which it always does
anyway, so nothing depends on the browser opening.

On macOS ``open`` brings the browser forward; on Windows the shell's own handler (``os.startfile``) does; on Linux
``xdg-open``; under WSL the Windows browser, through ``explorer.exe``. Never Python's ``webbrowser``, which on a
machine with no desktop may start a text browser in the very terminal running the command. The npm CLI's
``cli/browser.ts`` keeps the same rule."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path
from typing import List, Optional

# Set in CI (GitHub Actions, GitLab, CircleCI and the rest set it): no one is there to see a browser.
CI_ENV = "CI"


def _wsl() -> bool:
    if os.environ.get("WSL_DISTRO_NAME"):
        return True
    try:
        return "microsoft" in Path("/proc/sys/kernel/osrelease").read_text().lower()
    except OSError:
        return False


def desktop() -> bool:
    """Whether a person may be looking at this machine's screen: not CI, and on Linux a display (or WSL's Windows)."""
    if os.environ.get(CI_ENV, "").strip().lower() not in ("", "0", "false"):
        return False
    if sys.platform in ("darwin", "win32"):
        return True
    if sys.platform.startswith("linux") and _wsl():
        return True
    return bool(os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))


def _opener(url: str) -> Optional[List[str]]:
    if sys.platform == "darwin":
        return ["open", url]
    if sys.platform.startswith("linux") and _wsl():
        return ["explorer.exe", url]
    return ["xdg-open", url] if shutil.which("xdg-open") else None


def open_url(url: str) -> bool:
    """Hand ``url`` to the default browser, which comes to the front; False where there's no desktop or nothing took
    it (the caller prints the link either way)."""
    if not desktop():
        return False
    if sys.platform == "win32":
        try:
            os.startfile(url)  # type: ignore[attr-defined]  # Windows alone has it
        except OSError:
            return False
        return True
    command = _opener(url)
    if command is None:
        return False
    try:
        subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         start_new_session=True)
    except OSError:
        return False
    return True
