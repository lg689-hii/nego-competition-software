"""Shared steps for the browser checks of single flows."""

import os
import shutil
from contextlib import contextmanager

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:" + os.getenv("PORT", "3000") + "/"


def start(browser, errors, width=1280, height=860):
    """Open a new sample workspace and return its page and state."""
    context = browser.new_context(viewport={"width": width, "height": height})
    page = context.new_page()
    page.set_default_timeout(12000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "?demo=1")
    page.locator("main h1, .hero").first.wait_for()
    return page


def state(page):
    return page.evaluate(
        """() => fetch("/api/state", { headers: { "X-Accord": "1" } })
        .then((r) => r.json())"""
    )


def visit(page, name):
    page.goto(BASE + "?demo=1&page=" + name)
    page.locator("main h1").wait_for()


def link(page, token, errors):
    """Open a private link in its own tab, as a participant would."""
    tab = page.context.new_page()
    tab.set_default_timeout(12000)
    tab.on("pageerror", lambda e: errors.append(str(e)))
    tab.goto(BASE + "#" + token)
    tab.locator(".portal-head h1").wait_for()
    return tab


def click(page, text):
    page.get_by_role("button", name=text, exact=True).first.click()


@contextmanager
def flows():
    """Yield `start` and `link`, and fail if any page raised an error."""
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        errors = []
        yield (
            lambda *size: start(browser, errors, *size),
            lambda page, token: link(page, token, errors),
        )
        assert not errors, errors
        browser.close()
