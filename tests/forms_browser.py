"""Browser checks that searches, forms and people’s details are not lost."""

from flows import click, flows, state, visit

with flows() as (start, link):
    # Working through a search survives messages, dialogs and theme changes.
    page = start()
    for name, find, total in [
        ("registration", "Campbell", 64),
        ("judges", "Zhang", 12),
    ]:
        visit(page, name)
        search = page.get_by_role("searchbox")
        search.fill(find)
        rows = page.locator("tbody tr").count()
        assert 0 < rows < total
        page.get_by_text(f"{rows} of {total}").wait_for()
        page.locator("tbody").get_by_role("button", name="Edit").last.click()
        click(page, "Cancel")
        click(page, "Dark mode")
        click(page, "Light mode")
        page.locator("tbody").get_by_role(
            "button", name="Copy private access link"
        ).last.click()
        page.get_by_label("Close").or_(page.locator(".toast")).first.wait_for()
        assert search.input_value() == find
        assert page.locator("tbody tr").count() == rows
        page.keyboard.press("Escape")
        search.fill("nobody at all")
        click(page, "Clear search")
        assert page.locator("tbody tr").count() == total
    print("Search kept OK")

    # Settings ask before unsaved changes are lost, and Save stays in view.
    page = start(390, 844)
    visit(page, "results")
    click(page, "Toggle sidebar")
    page.locator("nav a", has_text="Settings").click()
    welcome = page.locator('[name="welcome"]')
    welcome.fill("Hello all")
    page.get_by_text("You have unsaved changes").wait_for()
    save = page.get_by_role("button", name="Save settings")
    assert save.bounding_box()["y"] < 844
    # The bar that holds Save must not cover the field being edited.
    box = welcome.bounding_box()
    bar = page.locator("form.changed > footer").bounding_box()
    assert box["y"] + box["height"] <= bar["y"]
    page.go_back()
    page.get_by_text("Leave without saving?").wait_for()
    click(page, "Keep editing")
    assert welcome.input_value() == "Hello all" and "page=settings" in page.url
    page.evaluate("scrollTo(0, 0)")
    click(page, "Toggle sidebar")
    page.locator("nav a", has_text="Teams").click()
    click(page, "Keep editing")
    # The menu gets out of the way of the form.
    page.locator("nav").wait_for(state="hidden")
    save.click()
    page.get_by_text("You have unsaved changes").wait_for(state="hidden")
    assert state(page)["welcome"] == "Hello all"
    welcome.fill("Not wanted")
    page.evaluate("scrollTo(0, 0)")
    click(page, "Toggle sidebar")
    page.locator("nav a", has_text="Teams").click()
    click(page, "Leave without saving")
    page.get_by_role("heading", name="Teams", exact=True).wait_for()
    page.go_back()
    page.get_by_role("heading", name="Settings", exact=True).wait_for()
    assert welcome.input_value() == "Hello all"
    print("Unsaved settings OK")

    # A refused form keeps its message beside the field until it is corrected.
    page = start(390, 844)
    data = state(page)
    form = link(page, data["public"])
    form.locator('[name="name"]').fill("New Person")
    form.locator('[name="email"]').fill(data["people"][0]["email"])
    form.locator('[name="uni"]').fill("Leeds")
    form.locator("fieldset input").first.check()
    click(form, "Register")
    message = form.locator("label", has_text="Already registered.")
    message.wait_for()
    email = form.locator('[name="email"]')
    assert email.evaluate("el => el === document.activeElement")
    assert email.get_attribute("aria-invalid") == "true"
    assert form.locator('[name="uni"]').input_value() == "Leeds"
    assert not form.locator(".toast").count()
    form.wait_for_timeout(5000)
    assert message.is_visible()
    email.fill("new.person@example.com")
    message.wait_for(state="hidden")
    # An error about no single field stays above the button.
    visit(page, "draw-schedule")
    click(page, "Generate draw")
    page.locator("dialog").get_by_role("button", name="Generate draw").click()
    page.get_by_role("alert").get_by_text("Round already drawn").wait_for()
    print("Form errors OK")

    # Nobody is overwritten or copied by reusing or changing an email address.
    page = start()
    visit(page, "registration")
    before = state(page)["people"]
    ann, ben = before[0], before[1]
    form = page.locator("dialog")

    def edit(person, **fields):
        search = page.get_by_role("searchbox")
        search.fill(person["email"])
        page.locator("tbody").get_by_role("button", name="Edit").first.click()
        for key, value in fields.items():
            form.locator(f'[name="{key}"]').fill(value)
        click(page, "Save changes")

    click(page, "Add competitor")
    form.locator('[name="name"]').fill("Someone Else")
    form.locator('[name="email"]').fill(ann["email"].upper())
    form.locator('[name="uni"]').fill("Leeds")
    form.get_by_role("button", name="Register").click()
    form.get_by_text(ann["name"] + " already uses this email address").wait_for()
    assert form.locator('[name="email"]').get_attribute("aria-invalid") == "true"
    form.locator('[name="email"]').fill("someone.else@example.com")
    form.get_by_role("button", name="Register").click()
    form.wait_for(state="hidden")
    added = next(p for p in state(page)["people"] if p["name"] == "Someone Else")
    edit(added, email="corrected@example.com")
    form.get_by_text("first save a student ID for Someone Else").wait_for()
    # The advice in that message works, and leaves one entry.
    form.locator('[name="email"]').fill(added["email"])
    form.locator('[name="student"]').fill("S-100")
    click(page, "Save changes")
    form.wait_for(state="hidden")
    edit(added, email="corrected@example.com")
    form.wait_for(state="hidden")
    after = state(page)["people"]
    assert len(after) == len(before) + 1
    assert [p["email"] for p in after if p["name"] == "Someone Else"] == [
        "corrected@example.com"
    ]
    assert [p for p in after if p["id"] in (ann["id"], ben["id"])] == [ann, ben]
    # The check uses today's list, even if this page was loaded earlier.
    page.evaluate(
        """() => fetch("/api/action", { method: "POST", headers: {
          "Content-Type": "application/json", "X-Accord": "1" }, body:
          JSON.stringify({ op: "register", name: "Late Entry", slots: [],
            email: "late@example.com", uni: "Leeds", mode: "Pair me" }) })"""
    )
    click(page, "Add competitor")
    form.locator('[name="name"]').fill("Another Person")
    form.locator('[name="email"]').fill("late@example.com")
    form.locator('[name="uni"]').fill("Oxford")
    form.get_by_role("button", name="Register").click()
    form.get_by_text("Late Entry already uses this email address").wait_for()
    print("People kept apart OK")

    # A student learns what is optional, what is missing and what comes next.
    page = start(390, 844)
    form = link(page, state(page)["public"])
    form.get_by_label("Student ID (optional)").wait_for()
    form.get_by_label("Full name", exact=True).fill("Noor Example")
    form.locator('[name="email"]').fill("noor@example.com")
    form.locator('[name="uni"]').fill("Leeds")
    # Reloading warns, because the details are not stored in the browser.
    asked = []
    form.on("dialog", lambda box: (asked.append(box.type), box.dismiss()))
    form.evaluate("setTimeout(() => location.reload())")
    form.wait_for_timeout(400)
    assert asked == ["beforeunload"]
    assert form.locator('[name="uni"]').input_value() == "Leeds"
    # Registration closing meanwhile does not wipe what has been typed.
    closed = {**form.evaluate(
        """() => fetch("/api/state", { headers: { "X-Accord": "1",
          "X-Access": location.hash.slice(1) } }).then((r) => r.json())"""
    ), "open": False}
    form.route("**/api/state", lambda route: route.fulfill(json=closed))
    form.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    form.wait_for_timeout(300)
    assert form.locator('[name="uni"]').input_value() == "Leeds"
    form.unroute("**/api/state")
    click(form, "Register")
    form.get_by_role("alert").get_by_text("You have not ticked any times").wait_for()
    assert not [p for p in state(page)["people"] if p["name"] == "Noor Example"]
    form.locator("fieldset input").nth(1).check()
    form.get_by_text("You have not ticked any times").wait_for(state="hidden")
    click(form, "Register")
    done = form.get_by_role("heading", name="You are registered, Noor")
    done.wait_for()
    assert done.evaluate("el => el === document.activeElement")
    form.get_by_text("will send your personal link to noor@example.com").wait_for()
    assert not form.get_by_text("drafts").count()
    form.reload()
    form.locator('[name="name"]').wait_for()
    assert asked == ["beforeunload"]
    print("Registration OK")

    # A lost connection is explained and can be retried, not taken for a
    # sign-in problem.
    page = start(390, 844)
    page.context.set_offline(True)
    page.get_by_text("No connection. These details are from").wait_for()
    page.context.set_offline(False)
    page.get_by_text("No connection.").wait_for(state="hidden")
    page.route("**/api/state", lambda route: route.abort())
    page.reload()
    page.get_by_role("alert").get_by_text("Could not reach Negotiate!").wait_for()
    assert not page.get_by_label("Workspace owner key").count()
    page.unroute("**/api/state")
    click(page, "Try again")
    page.locator(".hero").wait_for()
    # A link that stops working says so, without wiping what is on screen.
    page.route(
        "**/api/state",
        lambda route: route.fulfill(status=403, json={"detail": "Link revoked."}),
    )
    page.evaluate("dispatchEvent(new Event('online'))")
    page.get_by_text("Link revoked. These details are from").wait_for()
    assert page.locator(".hero").is_visible()
    page.unroute("**/api/state")
    # Nor does a dropped connection wipe a sign-in that is being typed.
    page.route(
        "**/api/state",
        lambda route: route.fulfill(status=401, json={"detail": "Sign in."}),
    )
    page.goto(page.url.split("?")[0] + "?billing=x")
    key = page.get_by_label("Workspace owner key")
    key.fill("half typed")
    page.context.set_offline(True)
    page.context.set_offline(False)
    page.wait_for_timeout(300)
    assert key.input_value() == "half typed"
    page.unroute("**/api/state")
    print("Connection OK")

    # Empty screens say why they are empty and what fills them.
    data = {
        **state(page),
        **{k: [] for k in ["people", "matches", "briefs", "drafts", "activity"]},
    }
    page.route("**/api/state", lambda route: route.fulfill(json=data))
    for name, text in [
        ("registration", "No competitors yet."),
        ("teams", "No teams yet."),
        ("briefs", "No briefs yet."),
        ("live-control", "No matches yet."),
        ("scoring", "No matches yet."),
        ("communications", "No drafts to check."),
        ("activity", "No activity yet."),
    ]:
        visit(page, name)
        page.get_by_text(text).wait_for()
    print("Empty screens OK")

    # Field edges stand out from the page in both themes. Axe does not check it.
    page = start()
    for theme in ["light", "dark"]:
        page.evaluate("(x) => (localStorage.theme = x)", theme)
        visit(page, "registration")
        click(page, "Add competitor")
        page.locator("dialog input").first.wait_for()
        ratio = page.evaluate(
            """() => {
              const field = document.querySelectorAll("dialog input")[1];
              const light = (rgb) => {
                const [r, g, b] = rgb.match(/[\d.]+/g).map((x) =>
                  x / 255 <= 0.04045 ? x / 255 / 12.92
                    : ((x / 255 + 0.055) / 1.055) ** 2.4);
                return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
              };
              const style = getComputedStyle(field);
              const edge = light(style.borderTopColor);
              const inside = light(style.backgroundColor);
              return Math.max(edge, inside) / Math.min(edge, inside);
            }"""
        )
        assert ratio >= 3, (theme, ratio)
    print("Field edges OK")

    # Saving a template keeps the message that is being written.
    page = start()
    visit(page, "communications")
    page.get_by_role("button", name="Compose").click()
    form = page.locator("dialog form")
    form.locator('[name="subject"]').fill("Welcome")
    form.locator('[name="body"]').fill("Hello {first_name}")
    click(page, "Save as template")
    click(page, "Save template")
    form.get_by_text("Enter a name for the template.").wait_for()
    form.get_by_label("Template name").fill("Greeting")
    form.get_by_label("Template name").press("Enter")
    page.get_by_text("Template saved.").wait_for()
    assert form.locator('[name="subject"]').input_value() == "Welcome"
    assert form.locator('[name="body"]').input_value() == "Hello {first_name}"
    form.locator('[name="template"]').select_option("Greeting")
    assert state(page)["templates"]["Greeting"] == "Hello {first_name}"
    # Changing your mind about closing puts the cursor back in the window.
    click(page, "Save as template")
    form.get_by_label("Template name").fill("Second")
    click(page, "Do not save")
    page.keyboard.press("Escape")
    click(page, "Keep editing")
    assert page.evaluate("!!document.activeElement.closest('dialog form')")
    print("Template OK")

    # Menu items are links, so a screen can be opened in its own tab.
    page = start()
    with page.context.expect_page() as opened:
        page.locator("nav a", has_text="Teams").click(modifiers=["Control"])
    opened.value.get_by_role("heading", name="Teams", exact=True).wait_for()
    assert page.locator(".hero").is_visible()
    # Someone who has signed out is offered the way back in.
    page.context.clear_cookies()
    page.evaluate("localStorage.clear(), sessionStorage.clear()")
    page.goto(page.url.split("?")[0] + "?workspace=1")
    page.get_by_role("alert").wait_for()
    page.get_by_role("button", name="Sign in").click()
    page.get_by_role("heading", name="Sign in to Negotiate!").wait_for()
    print("Links and sign-in OK")
