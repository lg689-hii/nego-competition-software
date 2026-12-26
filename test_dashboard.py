import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import accounts
import server
import timeline


class Dashboard(unittest.TestCase):
    """Email-code accounts, invite codes, the dashboard and organiser notices."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for setting in (
            patch.object(server, "root", Path(temp.name)),
            patch.dict(
                os.environ, {"ACCORD_OWNER": "", "APP_URL": "", "ACCORD_DEMO": "1"}
            ),
            patch.object(accounts, "attempts", accounts.OrderedDict()),
            patch.object(accounts, "codes", accounts.OrderedDict()),
        ):
            setting.start()
            self.addCleanup(setting.stop)

    def browser(self):
        return TestClient(
            server.app, headers={"x-accord": "1"}, base_url="https://testserver"
        )

    def sign_in(self, c, address, name=""):
        sent = c.post("/api/auth", json={"email": address}).json()
        self.assertTrue(sent["sent"])
        r = c.post(
            "/api/auth", json={"email": address, "code": sent["devCode"], "name": name}
        )
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["account"]

    def host(self, name="Spring Open"):
        organiser = self.browser()
        self.sign_in(organiser, "officer@uni.example", "Olivia Officer")
        r = organiser.post(
            "/api/me/host",
            json=dict(
                org="Law Society",
                name=name,
                format="Negotiation",
                start="2099-03-14",
                zone="Europe/London",
            ),
        )
        self.assertEqual(r.status_code, 200, r.text)
        event = r.json()["event"]
        state = organiser.get("/api/state", headers={"x-event": event}).json()
        return organiser, event, state

    def test_code_is_required_and_single_use(self):
        c = self.browser()
        self.assertEqual(c.get("/api/me").status_code, 401)
        sent = c.post("/api/auth", json={"email": "Student@Uni.Example"}).json()
        bad = c.post("/api/auth", json={"email": "student@uni.example", "code": "1"})
        self.assertEqual(bad.status_code, 400)
        ok = c.post(
            "/api/auth",
            json={"email": "student@uni.example", "code": sent["devCode"]},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(c.get("/api/me").json()["competitions"], [])
        replay = self.browser().post(
            "/api/auth",
            json={"email": "student@uni.example", "code": sent["devCode"]},
        )
        self.assertEqual(replay.status_code, 400)
        c.post("/api/logout")
        self.assertEqual(c.get("/api/me").status_code, 401)

    def test_hosted_codes_are_emailed_not_returned(self):
        with (
            patch.dict(
                os.environ,
                {
                    "ACCORD_DEMO": "",
                    "MAIL_FROM": "test",
                    "RESEND_API_KEY": "test",
                },
            ),
            patch("accounts.httpx.post") as mail,
        ):
            c = self.browser()
            sent = c.post("/api/auth", json={"email": "a@uni.example"}).json()
            self.assertNotIn("devCode", sent)
            code = mail.call_args.kwargs["json"]["text"].split()[1]
            r = c.post("/api/auth", json={"email": "a@uni.example", "code": code})
            self.assertEqual(r.status_code, 200, r.text)

    def test_hosted_codes_show_on_screen_only_when_switched_on(self):
        hosted = {
            "ACCORD_DEMO": "",
            "ACCORD_SHOW_CODES": "",
            "MAIL_FROM": "",
            "RESEND_API_KEY": "",
        }
        ask = lambda who: self.browser().post(
            "/api/auth", json={"email": who + "@uni.example"}
        )
        with (
            patch.dict(os.environ, hosted),
            patch("accounts.httpx.post") as mail,
        ):
            self.assertEqual(ask("off").status_code, 400)
            os.environ["ACCORD_SHOW_CODES"] = "1"
            self.assertRegex(ask("on").json()["devCode"], r"^\d{8}$")
            mail.assert_not_called()
            # Configured email wins, so a forgotten switch exposes nothing.
            os.environ.update(MAIL_FROM="test", RESEND_API_KEY="test")
            self.assertNotIn("devCode", ask("mail").json())
            mail.assert_called_once()

    def test_invites_dashboard_and_notices(self):
        organiser, event, state = self.host()
        codes = state["invites"]
        self.assertEqual(set(codes), {"Competitor", "Judge", "Organiser"})
        mine = organiser.get("/api/me").json()["competitions"]
        self.assertEqual([x["role"] for x in mine], ["Organiser"])
        self.assertEqual(mine[0]["stage"], "Preparing")
        self.assertIn(
            "Preliminary round 1 begins", [m["title"] for m in mine[0]["milestones"]]
        )

        student = self.browser()
        self.sign_in(student, "sam@uni.example", "Sam Student")
        self.assertEqual(
            student.post("/api/me/join", json={"code": "ZZZZ-ZZZZ"}).status_code, 400
        )
        # Codes are not access tokens.
        self.assertEqual(
            student.get(
                "/api/state", headers={"x-access": codes["Competitor"]}
            ).status_code,
            403,
        )
        joined = student.post(
            "/api/me/join", json={"code": codes["Competitor"].lower().replace("-", " ")}
        ).json()
        self.assertEqual(joined["role"], "Competitor")
        card = student.get("/api/me").json()["competitions"][0]
        self.assertEqual(card["status"], "register")
        slot = card["registration"]["slots"][0]["id"]
        # Public registration is closed, but invited students can still register.
        r = student.post(
            "/api/me/register",
            json=dict(
                event=event,
                uni="Example University",
                mode="Pair me",
                slots=[slot],
                email="someone-else@uni.example",
            ),
        )
        self.assertEqual(r.status_code, 200, r.text)
        card = student.get("/api/me").json()["competitions"][0]
        self.assertEqual(card["status"], "ready")
        token = card["open"]["token"]
        portal = student.get("/api/state", headers={"x-access": token}).json()
        self.assertEqual(portal["role"], "Competitor")
        self.assertEqual(portal["me"]["email"], "sam@uni.example")

        judge = self.browser()
        self.sign_in(judge, "jo@firm.example", "Jo Judge")
        judge.post("/api/me/join", json={"code": codes["Judge"]})
        self.assertEqual(
            judge.get("/api/me").json()["competitions"][0]["status"], "ready"
        )

        helper = self.browser()
        self.sign_in(helper, "co@uni.example", "Casey Co")
        helper.post("/api/me/join", json={"code": codes["Organiser"]})
        co = helper.get("/api/me").json()["competitions"][0]
        self.assertEqual(co["role"], "Organiser")
        co_headers = {"x-access": co["open"]["token"]}
        r = helper.post(
            "/api/action",
            headers=co_headers,
            json=dict(
                op="announce",
                title="Round 1 delayed by 15 minutes",
                body="Rooms open at 10:15.",
                kind="Delay",
                audience="Everyone",
                email=True,
            ),
        )
        self.assertEqual(r.status_code, 200, r.text)
        helper.post(
            "/api/action",
            headers=co_headers,
            json=dict(op="announce", title="Judges briefing", audience="Judges"),
        )
        seen = student.get("/api/me").json()["competitions"][0]["notices"]
        self.assertEqual([n["title"] for n in seen], ["Round 1 delayed by 15 minutes"])
        self.assertEqual(seen[0]["author"], "Casey Co")
        self.assertEqual(
            len(judge.get("/api/me").json()["competitions"][0]["notices"]), 2
        )
        self.assertEqual(
            len(
                student.get("/api/state", headers={"x-access": token}).json()["notices"]
            ),
            1,
        )
        # Competitors cannot post notices.
        self.assertEqual(
            student.post(
                "/api/action",
                headers={"x-access": token},
                json=dict(op="announce", title="x"),
            ).status_code,
            400,
        )
        state = organiser.get("/api/state", headers={"x-event": event}).json()
        self.assertTrue(
            any(
                d["subject"] == "Round 1 delayed by 15 minutes" for d in state["drafts"]
            )
        )

        # Rotating a code stops it working for new joins.
        organiser.post(
            "/api/action",
            headers={"x-event": event},
            json=dict(op="rotateInvite", role="Competitor"),
        )
        late = self.browser()
        self.sign_in(late, "late@uni.example")
        self.assertEqual(
            late.post("/api/me/join", json={"code": codes["Competitor"]}).status_code,
            400,
        )

    def test_brief_release_and_round_milestones(self):
        organiser, event, state = self.host()
        slot = state["slots"][0]
        organiser.post(
            "/api/action",
            headers={"x-event": event},
            json=dict(
                op="upload",
                name="Confidential A.pdf",
                side="A",
                round=slot["round"],
                release="2099-03-13T09:00",
                data="aGVsbG8=",
            ),
        )
        rows = organiser.get("/api/me").json()["competitions"][0]["milestones"]
        titles = [m["title"] for m in rows]
        self.assertEqual(
            titles,
            ["Brief release · Preliminary round 1", "Preliminary round 1 begins"],
        )
        self.assertNotIn("Confidential", str(rows))
        self.assertTrue(rows[0]["at"].endswith("+00:00"))

        self.act(
            organiser,
            event,
            op="upload",
            name="Bench notes.pdf",
            side="Judge only",
            round=slot["round"],
            release="2099-03-12T09:00",
            data="aGVsbG8=",
        )
        codes = organiser.get("/api/state", headers={"x-event": event}).json()[
            "invites"
        ]
        judge, student = self.browser(), self.browser()
        for c, role in [(judge, "Judge"), (student, "Competitor")]:
            self.sign_in(c, role.lower() + "@uni.example", role)
            c.post("/api/me/join", json={"code": codes[role]})
        # Competitors do not learn that judge-only material exists.
        for c, count in [(judge, 3), (student, 2)]:
            card = c.get("/api/me").json()["competitions"][0]
            self.assertEqual(len(card["milestones"]), count)
        self.assertTrue(
            judge.get("/api/me").json()["competitions"][0]["needsAvailability"]
        )

    def act(self, c, event, **data):
        r = c.post("/api/action", headers={"x-event": event}, json=data)
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["message"]

    def test_stage_follows_the_schedule(self):
        e = server.event("Open")
        e.update(start="2099-03-14", end="2099-03-14", open=False)
        e["slots"] = [
            dict(id="a", round="Round 1", time="2099-03-14T10:00", minutes=60),
            dict(id="b", round="Final", time="2099-03-14T14:00", minutes=60),
        ]

        def at(clock, **changes):
            with patch.object(timeline, "now", return_value=clock):
                return timeline.stage({**e, **changes})

        self.assertEqual(at("2099-03-01T09:00"), "Preparing")
        self.assertEqual(at("2099-03-01T09:00", open=True), "Registration open")
        self.assertEqual(
            at("2099-03-01T09:00", open=True, cutoff="2099-02-28T09:00"),
            "Registration closed",
        )
        self.assertEqual(at("2099-03-01T09:00", matches=[1]), "Draw released")
        self.assertEqual(at("2099-03-14T10:30"), "Round 1 in progress")
        self.assertEqual(at("2099-03-14T12:00"), "Between rounds")
        # Publishing early must not hide the rounds that are still to come.
        self.assertEqual(at("2099-03-14T12:00", published=True), "Between rounds")
        self.assertEqual(at("2099-03-14T14:30", published=True), "Final in progress")
        self.assertEqual(at("2099-03-14T16:00"), "Awaiting results")
        self.assertEqual(at("2099-03-14T16:00", published=True), "Results published")
        self.assertEqual(at("2099-03-15T09:00"), "Completed")

    def test_revoked_organiser_cannot_rejoin(self):
        organiser, event, state = self.host()
        code = state["invites"]["Organiser"]
        co = self.browser()
        self.sign_in(co, "co@uni.example", "Casey Co")
        co.post("/api/me/join", json={"code": code})
        token = co.get("/api/me").json()["competitions"][0]["open"]["token"]
        state = organiser.get("/api/state", headers={"x-event": event}).json()
        self.act(organiser, event, op="revoke", id=state["links"][0]["id"])
        self.assertEqual(
            co.get("/api/state", headers={"x-access": token}).status_code, 403
        )
        card = co.get("/api/me").json()["competitions"][0]
        self.assertEqual(card["status"], "removed")
        self.assertNotIn("open", card)
        self.assertEqual(co.post("/api/me/join", json={"code": code}).status_code, 400)

    def test_sessions_per_device(self):
        phone, laptop = self.browser(), self.browser()
        for c in (phone, laptop):
            self.sign_in(c, "sam@uni.example", "Sam")
        self.assertEqual(phone.get("/api/me").status_code, 200)
        laptop.post("/api/logout")
        self.assertEqual(laptop.get("/api/me").status_code, 401)
        self.assertEqual(phone.get("/api/me").status_code, 200)
        # Hosting makes this an owner account, which keeps a single session.
        self.sign_in(laptop, "sam@uni.example")
        laptop.post(
            "/api/me/host", json=dict(org="Society", name="Open", start="2099-03-14")
        )
        self.assertEqual(laptop.get("/api/me").status_code, 200)
        self.assertEqual(phone.get("/api/me").status_code, 401)


if __name__ == "__main__":
    unittest.main()
