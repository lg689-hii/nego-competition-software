import base64
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import server
from draw import available, generate, teams
from events import calendar, render


class TestEvent(unittest.TestCase):
    def setUp(self):
        env = patch.dict(
            os.environ, {"ACCORD_DEMO": "1", "ACCORD_OWNER": "", "APP_URL": ""}
        )
        env.start()
        self.addCleanup(env.stop)
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = patch.object(server, "root", Path(self.temp.name))
        root.start()
        self.addCleanup(root.stop)
        self.client = TestClient(server.app, headers={"x-accord": "1"})
        self.e = self.client.get("/api/state").json()

    def post(self, op, token="", status=200, **fields):
        result = self.client.post(
            "/api/action", headers={"x-access": token}, json=dict(op=op, **fields)
        )
        self.assertEqual(result.status_code, status, result.text[:150])
        return result.json()

    def state(self, token=""):
        return self.client.get("/api/state", headers={"x-access": token}).json()

    def test_full_workflow(self):
        key = self.post("create", name="Test")["event"]
        self.client.headers["x-event"] = key
        self.post(
            "slot", round="First", time="2028-07-14T12:00", minutes=90, knockout=False
        )
        e = self.state()
        sid = e["slots"][0]["id"]
        for i in range(4):
            self.post(
                "register",
                e["public"],
                name="Student " + str(i),
                email=f"u{i}@example.org",
                mode="Pair me",
                uni=["Oxford", "UCL"][i // 2],
                slots=[sid],
            )
        self.post("pair")
        self.post(
            "judge",
            name="Alice",
            email="j@example.org",
            slots=[sid],
            type="Practitioner",
        )
        self.post("generate", round="First", odd="Bye", limit=2)
        e = self.state()
        m = e["matches"][0]
        self.assertEqual(len(teams(e)), 2)
        self.assertIn("DTSTART:20280714T110000Z", calendar(e, m))
        j = e["judges"][0]
        scores = {
            k: {"values": [5, 12, 6, 6], "feedback": "Well done"} for k in m["teams"]
        }
        data = {"judge": j["id"], "id": m["id"], "scores": scores, "notes": "private"}
        self.post("score", e["people"][0]["token"], 400, **data)
        scores[m["teams"][0]]["values"][0] = 11
        self.post("score", j["token"], 400, **data)
        scores[m["teams"][0]]["values"][0] = 10
        self.post("score", j["token"], **data)
        self.assertEqual(self.state()["results"][0]["points"], 34)
        self.assertNotIn("results", self.state(e["people"][0]["token"]))
        self.post("publish")
        portal = self.state(e["people"][0]["token"])
        self.assertEqual(portal["matches"][0]["feedback"], ["Well done"])
        self.assertNotIn("private", str(portal))
        self.assertTrue(self.client.get("/api/results.pdf").content.startswith(b"%PDF"))

    def test_brief_permissions(self):
        for side in ["General", "A", "B", "Judge only"]:
            self.post(
                "upload",
                round="Preliminary round 1",
                side=side,
                name=side,
                data=base64.b64encode(b"confidential").decode(),
            )
        self.post(
            "upload",
            round="Preliminary round 1",
            side="A",
            name="future",
            data="eA==",
            release="2100-01-01T10:00",
        )
        a, b = [self.e["people"][i]["token"] for i in [0, 32]]
        judge = self.e["judges"][0]["token"]
        self.assertEqual(len(self.state(judge)["briefs"]), 4)
        self.assertEqual([x["side"] for x in self.state(b)["briefs"]], ["General", "B"])
        path = self.state(a)["briefs"][1]["url"]
        self.assertEqual(
            self.client.get(path, headers={"x-access": b}).status_code, 400
        )
        self.assertEqual(
            self.client.get(path, headers={"x-access": a}).content, b"confidential"
        )
        self.assertIn("downloaded", self.state()["activity"][0]["text"])
        self.assertNotIn(b"confidential", (server.root / "events.db").read_bytes())

    def test_roles(self):
        public = self.e["public"]
        self.assertNotIn("people", self.state(public))
        self.post("settings", public, 400, name="Bad")
        self.post("link", role="Sponsor", name="Sponsor")
        link = self.state()["links"][0]
        report = self.state(link["token"])
        self.assertNotIn("people", report)
        self.assertEqual(report["count"], 64)
        self.post("revoke", id=link["id"])
        self.assertEqual(
            self.client.get(
                "/api/state", headers={"x-access": link["token"]}
            ).status_code,
            403,
        )

    def test_draw(self):
        e = self.e
        generate(e, "Preliminary round 2", "Bye", 8)
        self.assertEqual(len(e["matches"]), 32)
        for m in e["matches"][16:]:
            s = next(s for s in e["slots"] if s["id"] == m["slot"])
            self.assertIn(m["judges"][0], available(e, m["teams"], s, m["id"]))
            self.assertNotEqual(*[teams(e)[k][0]["uni"] for k in m["teams"]])

    def test_duplicate_and_invite(self):
        self.post(
            "register",
            name="Ella",
            email="ella@example.org",
            uni="Oxford",
            partner="john@example.org",
            mode="Team",
        )
        self.assertEqual(self.state()["drafts"][-1]["email"], "john@example.org")
        self.post(
            "register",
            name="Ella T",
            email="ella@example.org",
            uni="Oxford",
            partner="john@example.org",
            mode="Team",
        )
        self.assertEqual(len(self.state()["people"]), 65)
        self.post(
            "register",
            name="John",
            email="john@example.org",
            uni="Oxford",
            partner="ella@example.org",
            mode="Team",
        )
        e = self.state()
        self.assertEqual(e["people"][-1]["team"], e["people"][-2]["team"])
        self.post(
            "register",
            e["public"],
            400,
            name="Wrong",
            email="john@example.org",
            uni="UCL",
        )
        self.assertFalse(e["sent"])

    def test_video_access(self):
        e = self.e
        m = e["matches"][0]

        def join(token):
            return self.client.post(
                "/api/video/" + m["id"],
                headers={"x-access": token},
                json={"host": True},
            )

        self.assertTrue(join("").json()["host"])
        for i, side in [(0, "Team A"), (32, "Team B")]:
            guest = join(e["people"][i]["token"]).json()
            self.assertFalse(guest["host"])
            self.assertEqual(guest["side"], side)
            self.assertNotIn("token", guest)
        for token in [e["public"], e["people"][2]["token"], e["judges"][1]["token"]]:
            self.assertEqual(join(token).status_code, 403)
        token = e["judges"][0]["token"]
        self.assertTrue(join(token).json()["host"])
        for status in ("Live", "Done"):
            res = self.client.post(
                "/api/action",
                headers={"x-access": token},
                json={"op": "videoStatus", "status": status, "id": m["id"]},
            )
            self.assertEqual(res.status_code, 200)
        self.assertEqual(join(token).status_code, 409)
        self.assertTrue(self.state()["judges"][0]["checked"])

    def test_video_invites(self):
        e = self.e
        m = e["matches"][0]
        p = e["people"][0]
        d = dict(
            id="id",
            person=p["id"],
            match=m["id"],
            body="{meeting_link}",
            subject="Call",
        )
        link = "https://example.org/?meeting=" + m["id"]
        self.assertIn(
            link + "#" + p["token"], render(e, d, "https://example.org")["body"]
        )
        public_calendar = calendar(e, m, "https://example.org")
        self.assertIn(link, public_calendar)
        self.assertNotIn(p["token"], public_calendar)

    def test_move_conflict(self):
        m = self.e["matches"][0]
        self.post(
            "move",
            status=400,
            id=m["id"],
            slot=m["slot"],
            judges=self.e["matches"][1]["judges"],
        )
        self.post("move", id=m["id"], slot=self.e["slots"][1]["id"])
        self.assertEqual(len(self.state()["drafts"]), 6)

    def test_csv_and_capacity(self):
        e = self.e
        m = e["matches"][0]
        self.post("room", name="204", venue="Law", capacity=3)
        self.post("move", status=400, id=m["id"], slot=m["slot"], room="204 · Law")
        self.post("clear", round="Preliminary round 1")
        row = {
            "match_id": m["id"],
            "slot_id": m["slot"],
            "judge_ids": ";".join(m["judges"]),
            "team_ids": ";".join(m["teams"]),
        }
        self.post("csv", kind="draw", rows=[row])
        rows = [
            {
                "match_id": m["id"],
                "judge_id": m["judges"][0],
                "team_id": k,
                "criterion_1": "5",
                "criterion_2": "10",
                "criterion_3": "5",
                "criterion_4": "5",
                "feedback": "Good",
            }
            for k in m["teams"]
        ]
        self.post("csv", status=400, kind="scores", rows=rows[:1])
        self.assertFalse(self.state()["matches"][0]["sheets"])
        self.post("csv", kind="scores", rows=rows)
        self.assertEqual(self.state()["results"][0]["points"], 25)

    def test_template(self):
        e = self.e
        d = {
            "id": "test",
            "person": e["people"][0]["id"],
            "body": "{if:partner}{partner_name}{end} {if:judge}judge{end}",
            "subject": "{first_name}",
        }
        self.assertIn("Oliver", render(e, d, "https://example.org")["body"])
        self.assertNotIn("judge", render(e, d, "https://example.org")["body"])

    def test_owner_access_and_turnstile(self):
        import os

        with patch.dict(
            os.environ,
            {
                "ACCORD_OWNER": "q" * 40,
                "TURNSTILE_SITE_KEY": "site",
                "TURNSTILE_SECRET_KEY": "secret",
                "APP_URL": "https://events.example.org",
            },
        ):
            browser = TestClient(
                server.app,
                base_url="https://events.example.org",
                headers={"x-accord": "1"},
            )
            self.assertEqual(browser.get("/api/state").status_code, 401)
            self.assertEqual(
                browser.post("/api/login", json={"password": "bad"}).status_code, 403
            )
            r = browser.post("/api/login", json={"password": "q" * 40})
            self.assertNotEqual(r.json()["event"], self.e["id"])
            self.assertTrue(browser.get("/api/state").json()["managed"])
            browser.post("/api/logout")
            self.assertEqual(browser.get("/api/state").status_code, 401)
            token = self.e["public"]
            self.assertEqual(self.state(token)["challenge"], "site")
            with patch("server.httpx.post") as verify:
                response = verify.return_value.raise_for_status.return_value.json
                response.return_value = {
                    "success": True,
                    "action": "registration",
                    "hostname": "other.example.org",
                }
                result = self.post("register", token, 400)
                self.assertIn("Verification failed", result["detail"])

    def test_agreement_revisions_and_permissions(self):
        key = self.e["matches"][0]["id"]
        path = "/api/agreement/" + key

        def submit(i, revision, action="sign"):
            return self.client.post(
                path,
                headers={"x-access": self.e["people"][i]["token"]},
                json={"action": action, "revision": revision, "text": "Terms"},
            )

        self.assertEqual(submit(0, 0, "edit").status_code, 400)
        self.client.post(
            "/api/action", json={"op": "videoStatus", "status": "Live", "id": key}
        )
        self.assertEqual(submit(2, 0, "edit").status_code, 400)
        self.assertEqual(submit(0, 0, "edit").json()["revision"], 1)
        self.assertEqual(submit(1, 1).status_code, 200)
        self.assertEqual(submit(0, 2).status_code, 400)
        self.assertEqual(submit(32, 1).status_code, 400)
        self.assertFalse(submit(32, 2, "edit").json()["signed"])
        submit(32, 3)
        self.assertTrue(submit(0, 4).json()["complete"])
        self.assertEqual(submit(32, 5, "edit").status_code, 400)

    def test_cover_and_progression(self):
        import automation

        judge = self.e["judges"][0]["id"]
        self.post("withdraw", id=judge)
        e = self.state()
        self.assertTrue(
            all(
                len(m["judges"]) == 1 and judge not in m["judges"] for m in e["matches"]
            )
        )
        self.assertTrue(e["drafts"])
        e["seeds"] = 8
        e["slots"] = [s for s in e["slots"] if s["round"] != "Preliminary round 2"]
        for size in (8, 4, 2):
            pending = [m for m in e["matches"] if m["status"] == "Scheduled"]
            self.assertTrue(pending)
            winners = set()
            for i, m in enumerate(pending):
                m.update(
                    status="Scored",
                    sheets={
                        m["judges"][0]: {
                            "scores": {
                                k: {"values": [len(pending) - i if j == 0 else 0]}
                                for j, k in enumerate(m["teams"])
                            }
                        }
                    },
                )
                winners.add(m["teams"][0])
            self.assertTrue(automation.overview(e)["flags"])
            automation.progress(e, pending[0])
            next_round = [
                k
                for m in e["matches"]
                if m["status"] == "Scheduled"
                for k in m["teams"]
            ]
            self.assertEqual(len(next_round), size)
            self.assertTrue(set(next_round) <= winners)

    def test_reports_and_payment(self):
        import os

        for path in ["/api/report", "/api/certificates"]:
            self.assertTrue(self.client.get(path).content.startswith(b"%PDF"))
            self.assertEqual(
                self.client.get(
                    path, headers={"x-access": self.e["public"]}
                ).status_code,
                400,
            )
        self.post("link", role="Organiser", name="Co-host")
        organiser = self.state()["links"][-1]["token"]
        with (
            patch.dict(
                os.environ,
                {
                    "STRIPE_EVENT_PRICE": "price",
                    "STRIPE_SECRET_KEY": "test",
                    "APP_URL": "https://test.example.org",
                },
            ),
            patch("billing.stripe") as stripe,
        ):
            self.post("checkout", organiser, 400, plan="event")
            stripe.assert_not_called()
            stripe.return_value = {
                "id": "cs_example",
                "url": "https://checkout.stripe.com/example",
            }
            self.post("checkout", plan="event")
            self.assertEqual(stripe.call_args.args[1]["mode"], "payment")
            stripe.return_value = {
                "payment_status": "paid",
                "metadata": {"plan": "event"},
                "customer": "private",
                "client_reference_id": "other",
            }
            self.post("refreshBilling", status=400)
            stripe.return_value["client_reference_id"] = self.e["id"]
            self.post("refreshBilling")
            self.assertEqual(self.state()["billing"]["status"], "paid")
            self.assertNotIn("customer", self.state()["billing"])
            self.assertNotIn("billing", self.state(organiser))

    def test_scheduled_partner_replacement(self):
        e = self.e
        old = e["people"][0]
        sid = e["slots"][0]["id"]
        self.post(
            "register",
            name="A reserve",
            email="reserve@example.org",
            mode="Pair me",
            uni=old["uni"],
            slots=[sid],
        )
        self.post("withdraw", id=old["id"])
        updated = self.state()
        self.assertEqual(updated["people"][-1]["team"], old["team"])
        self.assertIn(old["team"], updated["matches"][0]["teams"])
        self.assertEqual(len(teams(updated)[old["team"]]), 2)
