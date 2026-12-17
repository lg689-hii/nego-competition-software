"""Run against the local Wrangler server with Playwright and Chromium."""

import os
import shutil

from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:" + os.getenv("PORT", "3000") + "/"


def button(page, label):
    return page.get_by_role("button", name=label, exact=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=shutil.which("chromium"),
        args=[
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--autoplay-policy=no-user-gesture-required",
            "--disable-background-timer-throttling",
            "--disable-renderer-backgrounding",
            "--enable-usermedia-screen-capturing",
        ],
    )
    owner = browser.new_context()
    e = owner.request.get(base + "api/state").json()
    m = e["matches"][0]
    errors = []

    def participant(p):
        context = browser.new_context(
            permissions=["camera", "microphone"],
            viewport={"width": 1200, "height": 800},
        )
        page = context.new_page()
        page.set_default_timeout(20000)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on(
            "console",
            lambda msg: (
                print(msg.text.split("#")[0][:140]) if msg.type == "error" else None
            ),
        )
        page.goto(base + "?meeting=" + m["id"] + "#" + p["token"])
        page.get_by_text("Ready to join?").wait_for()
        return page

    judge = participant(e["judges"][0])
    a = participant(e["people"][0])
    b = participant(e["people"][32])
    a2 = participant(e["people"][1])
    try:
        if os.getenv("CAPTURE"):
            judge.screenshot(path="/tmp/meet-pre.png")
        button(judge, "Open meeting").click()
        judge.locator(".vc-clock").wait_for()
        for page in [a, b, a2]:
            button(page, "Request to join").click()
            page.get_by_text("Waiting for a host").wait_for()
            assert page.locator(".vc-grid").count() == 0
        expect(button(judge, "Admit")).to_have_count(3)
        button(judge, "Admit all").click()
        expect(judge.locator(".vc-grid video")).to_have_count(4)
        for page in [a, a2, b]:
            button(page, "Chat").click()
        for page in [a, a2, b]:
            button(page, "My team").click()
        a.locator("input[name=text]").fill("Private draft")
        button(a, "Everyone").click()
        expect(a.locator("input[name=text]")).to_have_value("")
        button(a, "My team").click()
        expect(a.locator("input[name=text]")).to_have_value("Private draft")
        a.locator("input[name=text]").fill("Teammate eyes only")
        a.locator("input[name=text]").press("Enter")
        a2.get_by_text("Teammate eyes only").wait_for()
        assert not b.get_by_text("Teammate eyes only").count()
        if os.getenv("CAPTURE"):
            a.screenshot(path="/tmp/private-chat.png")
        for page in [a, a2, b]:
            button(page, "Everyone").click()
        a.locator("input[name=text]").fill("Hello everyone")
        a.locator("input[name=text]").press("Enter")
        for page in [a2, b]:
            page.get_by_text("Hello everyone").wait_for()
        print("both chats OK")
        button(a, "Help").click()
        judge.get_by_text("Assistance requested", exact=False).wait_for()

        def control(action, text=""):
            return owner.request.post(
                base + "api/operations",
                headers={"x-accord": "1"},
                data={"ids": [m["id"]], "action": action, "text": text},
            ).json()[m["id"]]

        assert control("inspect")["help"]
        assert not control("resolve")["help"]
        control("broadcast", "Test notice")
        b.get_by_text("Test notice").wait_for()
        print("live controls OK")
        button(a, "Start camera").click()
        button(a, "Unmute").click()
        print("admission OK")
        remote = """() => Array.from(document.querySelectorAll("video")).some(v=>!v.muted&&v.videoWidth>0&&v.currentTime>0&&!v.paused&&v.srcObject?.getAudioTracks().some(t=>t.readyState==="live"&&!t.muted))"""
        for page in (judge, b, a2):
            page.wait_for_function(remote)
        judge.wait_for_function("""()=>Array.from(document.querySelectorAll("video")).some(v=>{
          if(v.muted||!v.videoWidth||v.videoWidth===300)return false;
          const ctx=document.createElement('canvas').getContext('2d');ctx.drawImage(v,0,0,30,30);
          return ctx.getImageData(0,0,30,30).data.some((n,i)=>i%4!==3&&n>30)
        })""")
        judge.wait_for_function("""()=>{
          if(!window.probe){
            const v=Array.from(document.querySelectorAll("video")).find(v=>!v.muted&&v.videoWidth>300&&v.currentTime>0)
            if(!v)return false;
            const ctx=new AudioContext(), node=ctx.createAnalyser();
            const source=ctx.createMediaStreamSource(v.srcObject);
            source.connect(node);window.probe={node,source,ctx};
          }
          const data=new Float32Array(2048);window.probe.node.getFloatTimeDomainData(data);
          return data.some(n=>Math.abs(n)>.005)
        }""")
        print("audio and video OK")
        if os.getenv("CAPTURE"):
            judge.screenshot(path="/tmp/meet-live.png")
        button(judge, "start timer").click()
        button(judge, "pause timer").wait_for()
        button(judge, "Add one minute").click()
        expect(b.locator(".vc-clock b")).to_contain_text("90:")
        button(b, "Raise hand").click()
        judge.get_by_text("Hand raised").wait_for()
        button(judge, "Mute " + e["people"][0]["name"]).click()
        button(a, "Unmute").wait_for()
        button(judge, "Start private caucuses").click()
        expect(a.locator(".vc-grid video")).to_have_count(2)
        expect(b.locator(".vc-grid video")).to_have_count(1)
        expect(judge.locator(".vc-grid video")).to_have_count(1)
        button(a, "Start camera").wait_for()
        button(a, "Everyone").click()
        a.locator("input[name=text]").fill("Unsent draft")
        a.once("dialog", lambda dialog: dialog.dismiss())
        a.locator("input[name=text]").press("Enter")
        expect(a.locator("input[name=text]")).to_have_value("Unsent draft")
        button(a, "My team").click()
        a.locator("input[name=text]").fill("Private test")
        a.locator("input[name=text]").press("Enter")
        a2.get_by_text("Private test").wait_for()
        button(a, "Start camera").click()
        button(a, "Unmute").click()
        a2.wait_for_function(remote)
        assert not b.evaluate(remote)
        assert not b.get_by_text("Private test").count()
        print("timer, moderation, caucus isolation OK")
        button(judge, "Return everyone to main room").click()
        expect(a.locator(".vc-grid video")).to_have_count(4)
        expect(a.get_by_text("Private test")).to_have_count(0)
        expect(a.locator("input[name=text]")).to_have_value("")
        button(a, "Unmute").wait_for()
        button(a, "Share screen").click()
        button(a, "Stop presenting").wait_for()
        b.wait_for_function(
            """()=>document.querySelector('.presenting video')?.videoWidth>0"""
        )
        button(a, "Stop presenting").click()
        print("screen share OK")
        for page in [a, b]:
            button(page, "Agreement").click()
        a.locator(".vc-panel textarea:visible").fill("Terms accepted by both teams")
        button(a, "Share revision").click()
        button(a, "Sign for Team A").click()
        b.get_by_text("Shared by all sides · Version 2").wait_for()
        button(b, "Sign for Team B").click()
        a.get_by_text("All sides signed").wait_for()
        print("agreement OK")
        button(judge, "Scores").click()
        for item in judge.locator(".vc-panel input[type=number]:visible").all():
            item.fill("2")
        for item in judge.locator(".vc-panel textarea:visible").all():
            item.fill("Clear presentation")
        button(judge, "Submit scores").click()
        judge.get_by_text("Score sheet submitted.").wait_for()
        assert owner.request.get(base + "api/state").json()["matches"][0][
            "meetingActive"
        ]
        print("in-room scoring OK")
        b.set_viewport_size({"width": 390, "height": 844})
        assert b.evaluate("document.body.scrollWidth") <= 390
        judge.on("dialog", lambda dialog: dialog.accept())
        button(judge, "End for all").click()
        for page in (a, b, a2, judge):
            page.get_by_text("Meeting ended", exact=True).wait_for()
            assert page.locator("video").count() == 0
        assert (
            owner.request.get(base + "api/state").json()["matches"][0]["status"]
            == "Scored"
        )
        assert not errors, errors
        print("end for all OK")
    except Exception:
        print("judge", judge.locator("body").inner_text()[:700])
        print("competitor", a.locator("body").inner_text()[:400])
        print("errors", errors)
        raise
    finally:
        browser.close()
