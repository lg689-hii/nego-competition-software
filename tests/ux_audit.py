"""Measure accessibility and layout on every main screen of the local demo.

Run with a local sample server: python3 tests/ux_audit.py [output directory].
Each viewport and theme runs in its own process. Counts are prompts for review:
a small target or small text is not automatically a WCAG failure.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = "http://127.0.0.1:" + os.getenv("PORT", "3000") + "/"
RUNS = [
    (width, height, theme)
    for width, height in [(1280, 860), (390, 844)]
    for theme in ["light", "dark"]
]
SCREENS = [
    "Overview",
    "Registration",
    "Teams",
    "Judges",
    "Draw & schedule",
    "Briefs",
    "Live control",
    "Scoring",
    "Results",
    "Communications",
    "Board",
    "Calendar",
    "Reports",
    "Billing",
    "Activity",
    "Settings",
]
TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]
MEASURE = """async (tags) => {
  const shown = (el) => el.getClientRects().length &&
    getComputedStyle(el).visibility !== "hidden";
  const box = (el) => el.getBoundingClientRect();
  const report = await axe.run({ runOnly: tags });
  return {
    axe: Object.fromEntries(report.violations.map((v) => [v.id, v.nodes.length])),
    nodes: report.violations.flatMap((v) => v.nodes.slice(0, 5).map((n) =>
      v.id + " " + n.target.join(" ") + " " + (n.any[0]?.message || ""))),
    small: [...document.querySelectorAll("button,a[href],input,select,textarea")]
      .filter((el) => shown(el) && Math.min(box(el).width, box(el).height) < 24)
      .length,
    tiny: [...document.querySelectorAll("body *")].filter((el) => shown(el) &&
      [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) &&
      parseFloat(getComputedStyle(el).fontSize) < 12).length,
    clipped: [...document.querySelectorAll("td button, td a, td input")]
      .filter((el) => shown(el) &&
        box(el).right > box(el.closest(".scroll")).right + 1).length,
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  };
}"""


def audit(width, height, theme, out):
    axe = (ROOT / "node_modules/axe-core/axe.min.js").read_text()
    results = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=shutil.which("chromium"),
            args=[
                "--use-fake-device-for-media-stream",
                "--use-fake-ui-for-media-stream",
            ],
        )
        context = browser.new_context(
            viewport={"width": width, "height": height},
            reduced_motion="reduce",
            bypass_csp=True,
        )
        context.add_init_script("localStorage.theme=" + json.dumps(theme))
        page = context.new_page()
        page.set_default_timeout(10000)

        def record(name):
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(200)
            page.evaluate(axe)
            results[name] = page.evaluate(MEASURE, TAGS)
            slug = name.replace(" ", "-").replace("&", "and").lower()
            page.screenshot(path=out / f"{width}-{theme}-{slug}.png")

        def visit(name):
            item = page.locator("nav a", has_text=name).first
            if not item.is_visible():
                page.get_by_role("button", name="Toggle sidebar").click()
            item.click()
            page.locator("header b", has_text=name).wait_for()

        def dialog(name, trigger):
            trigger.click()
            page.locator(".modal").wait_for()
            record(name)
            page.get_by_role("button", name="Close", exact=True).click()
            page.locator(".modal").wait_for(state="hidden")

        page.goto(BASE)
        page.locator(".mk-title").wait_for()
        record("Marketplace")
        page.get_by_role("button", name="Host a competition").first.click()
        page.get_by_role("heading", name="Sign in to host").wait_for()
        record("Host sign-in")

        page.goto(BASE + "?demo=1")
        page.locator(".hero").wait_for()
        for name in SCREENS:
            visit(name)
            record(name)
            if name == "Calendar":
                # An empty month has no buttons to bring it into keyboard reach.
                for _ in range(6):
                    page.get_by_role("button", name="Next month").click()
                record("Empty calendar")
        dialog("Create dialog", page.get_by_role("button", name="Create", exact=True))
        visit("Registration")
        dialog(
            "Competitor dialog", page.get_by_role("button", name="Add competitor")
        )
        visit("Scoring")
        dialog("Score sheet dialog", page.locator("td .btn").first)

        state = page.evaluate(
            """() => fetch("/api/state", { headers: { "X-Accord": "1" } })
              .then((r) => r.json())"""
        )
        match = state["matches"][0]
        judge = next(j for j in state["judges"] if j["id"] in match["judges"])
        player = next(p for p in state["people"] if p["team"] in match["teams"])
        # Changing only the fragment would not reload, so leave the app first.
        for name, path, ready in [
            ("Judge portal", "#" + judge["token"], ".portal fieldset"),
            ("Competitor portal", "#" + player["token"], ".portal fieldset"),
            ("Registration form", "#" + state["public"], ".portal form"),
            (
                "Meeting lobby",
                "?meeting=" + match["id"] + "#" + judge["token"],
                ".vc-pre",
            ),
        ]:
            page.goto("about:blank")
            page.goto(BASE + path)
            page.locator(ready).first.wait_for()
            record(name)
        page.get_by_role("button", name="Open meeting").click()
        page.locator(".tools.center").wait_for()
        for name in ["Participants", "Chat", "Scores"]:
            tool = page.locator(".tool", has_text=name)
            if "selected" not in tool.get_attribute("class"):
                tool.click()
            record("Meeting " + name.lower())
        browser.close()
    return results


def main():
    if len(sys.argv) == 5:
        width, height, theme, out = sys.argv[1:]
        out = Path(out)
        results = audit(int(width), int(height), theme, out)
        (out / f"{width}-{theme}.json").write_text(json.dumps(results, indent=1))
        return
    out = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()).resolve()
    out.mkdir(parents=True, exist_ok=True)

    def start(run):
        return subprocess.run([sys.executable, __file__, *map(str, run), str(out)])

    with ThreadPoolExecutor(min(len(RUNS), os.cpu_count() or 1)) as pool:
        failed = [r for r in pool.map(start, RUNS) if r.returncode]
    if failed:
        sys.exit("Audit incomplete")
    print(f"{'run':12}{'axe rules':>10}{'axe nodes':>10}{'small':>7}{'tiny':>6}{'overflow':>10}")
    for width, _, theme in RUNS:
        rows = json.loads((out / f"{width}-{theme}.json").read_text()).values()
        print(
            f"{width} {theme:7}"
            f"{len({k for r in rows for k in r['axe']}):>10}"
            f"{sum(sum(r['axe'].values()) for r in rows):>10}"
            f"{sum(r['small'] for r in rows):>7}"
            f"{sum(r['tiny'] for r in rows):>6}"
            f"{sum(bool(r['overflow']) for r in rows):>10}"
        )
    print("Details and screenshots:", out)
    # A control that a table hides sideways is as good as missing on a phone.
    problems = [
        f"{width} {theme} · {screen} · {row['clipped']} table controls hidden"
        for width, _, theme in RUNS
        for screen, row in json.loads(
            (out / f"{width}-{theme}.json").read_text()
        ).items()
        if row["clipped"]
    ] + [
        f"{width} {theme} · {screen} · {node}"
        for width, _, theme in RUNS
        for screen, row in json.loads(
            (out / f"{width}-{theme}.json").read_text()
        ).items()
        for node in row["nodes"]
    ]
    if problems:
        sys.exit("\n".join(problems[:40]))


if __name__ == "__main__":
    main()
