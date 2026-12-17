import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

import accounts
import server


class Marketplace(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for setting in (
            patch.object(server, "root", Path(temp.name)),
            patch.dict(
                os.environ, {"ACCORD_OWNER": "", "APP_URL": "", "ACCORD_DEMO": "1"}
            ),
            patch.object(accounts, "attempts", accounts.OrderedDict()),
        ):
            setting.start()
            self.addCleanup(setting.stop)
        self.a = self.browser()
        self.b = self.browser()

    def browser(self):
        return TestClient(
            server.app,
            headers={"x-accord": "1", "x-workspace": "1"},
            base_url="https://testserver",
        )

    def signup(self, c, org):
        info = dict(
            email=org + "@example.edu",
            password="test-only-secret",
            action="signup",
            org=org,
            name=org + " Open",
        )
        response = c.post("/api/account", json=info)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["event"]

    def test_isolated_accounts(self):
        a = self.signup(self.a, "Oxford")
        b = self.signup(self.b, "Leeds")
        self.assertNotEqual(a, b)
        for method, url in (
            ("get", "/api/state"),
            ("get", "/api/report"),
            ("post", "/api/action"),
            ("post", "/api/operations"),
        ):
            kwargs = {"json": {"op": "publish"}} if method == "post" else {}
            self.assertEqual(
                getattr(self.b, method)(
                    url, headers={"x-event": a}, **kwargs
                ).status_code,
                403,
            )
        state = self.a.get("/api/state").json()
        self.assertEqual(len(state["events"]), 1)
        self.assertEqual(state["events"][0]["id"], a)
        self.assertNotIn("owner", state)
        self.assertNotIn("Leeds", str(state))
        self.assertFalse(state["open"])
        self.assertTrue(state["account"])
        cookie = self.a.cookies.get("accord")
        self.a.post("/api/logout")
        self.a.cookies.set("accord", cookie)
        self.assertEqual(self.a.get("/api/state").status_code, 401)
        credentials = dict(
            email="Oxford@example.edu", password="test-only-secret", action="signin"
        )
        self.assertEqual(
            self.b.post("/api/account", json=credentials).json()["event"], a
        )
        self.assertEqual(self.b.get("/api/state").json()["org"], "Oxford")

    def test_verified_signup_and_recovery(self):
        with (
            patch.dict(
                os.environ,
                {
                    "APP_URL": "https://events.example.org",
                    "MAIL_FROM": "test",
                    "RESEND_API_KEY": "test",
                },
            ),
            patch("accounts.httpx.post") as mail,
        ):
            data = dict(
                email="club@example.edu",
                action="signup",
                org="Society",
                password="a test password",
            )
            self.assertTrue(self.a.post("/api/account", json=data).json()["verify"])
            code = mail.call_args.kwargs["json"]["text"].split()[1]
            self.assertEqual(
                self.a.post("/api/account", json={**data, "code": "bad"}).status_code,
                400,
            )
            first = self.a.post("/api/account", json={**data, "code": code}).json()[
                "event"
            ]
            data.update(action="reset", password="a different password")
            self.assertTrue(self.b.post("/api/account", json=data).json()["verify"])
            code = mail.call_args.kwargs["json"]["text"].split()[1]
            self.assertEqual(
                self.b.post("/api/account", json={**data, "code": code}).json()[
                    "event"
                ],
                first,
            )
            self.assertEqual(self.a.get("/api/state").status_code, 401)
            self.assertEqual(
                self.b.post("/api/account", json={**data, "code": code}).status_code,
                400,
            )

    def test_public_projection_and_registration(self):
        from datetime import date, timedelta

        start = str(date.today() + timedelta(days=45))
        result = self.a.post(
            "/api/account",
            json=dict(
                email="events@uni.example",
                password="demo password long",
                action="signup",
                name="Open",
                org="Society",
                start=start,
            ),
        )
        key = result.json()["event"]

        def act(op, **fields):
            return self.a.post("/api/action", json=dict(op=op, **fields))

        def directory():
            return self.b.get("/api/market").json()["events"]

        self.assertEqual(directory(), [])
        self.assertEqual(
            act("listing", listed=True, summary="Open to all beginners").status_code,
            200,
        )
        card = directory()[0]
        self.assertEqual(card["id"], key)
        self.assertFalse(card["registration"])
        self.assertFalse(
            set(card)
            & {
                "judges",
                "people",
                "links",
                "briefs",
                "owner",
                "public",
                "tasks",
                "activity",
                "matches",
                "slots",
                "billing",
            }
        )
        act("settings", open=True)
        token = directory()[0]["registration"]
        self.assertTrue(token)
        self.assertEqual(
            self.b.get("/api/state", headers={"x-access": token}).json()["role"],
            "Registration",
        )
        self.assertEqual(
            self.b.post(
                "/api/action",
                headers={"x-access": token},
                json={"op": "listing", "listed": False},
            ).status_code,
            400,
        )
        act("listing", listed=False)
        self.assertEqual(directory(), [])

    def test_edit_then_clone_and_shift(self):
        from datetime import date, timedelta

        start = date.today() + timedelta(days=20)
        self.a.post(
            "/api/account",
            json=dict(
                email="events@uni.example",
                password="demo password long",
                action="signup",
                name="Open",
                org="Society",
                start=str(start),
            ),
        )
        slot = self.a.get("/api/state").json()["slots"][0]
        slot["time"] = str(start) + "T12:15"
        self.assertEqual(
            self.a.post("/api/action", json=dict(op="slot", **slot)).status_code, 200
        )
        target = str(start + timedelta(days=365))
        clone = self.a.post(
            "/api/action",
            json=dict(op="create", name="Annual open", start=target, clone=True),
        ).json()["event"]
        state = self.a.get("/api/state", headers={"x-event": clone}).json()
        self.assertEqual(state["slots"][0]["time"], target + "T12:15")
        self.assertNotEqual(slot["id"], state["slots"][0]["id"])
        self.assertEqual(len(state["events"]), 2)
        self.assertFalse(state.get("listed") or state["open"])

    def test_scoped_reads_and_immediate_revocation(self):
        key = self.signup(self.a, "Oxford")
        self.signup(self.b, "Leeds")
        with (
            patch(
                "server.all_events", side_effect=AssertionError("unexpected full scan")
            ),
            patch("server.load_event", wraps=server.load_event) as reads,
        ):
            self.a.get("/api/market")
            self.a.post(
                "/api/action", json={"op": "link", "name": "Officer", "role": "Helper"}
            )
            staff = self.a.get("/api/state").json()["links"][0]
            hdr = {"x-access": staff["token"]}
            self.assertEqual(
                self.b.get("/api/state", headers=hdr).json()["role"], "Helper"
            )
            self.a.post("/api/action", json={"op": "revoke", "id": staff["id"]})
            self.assertEqual(self.b.get("/api/state", headers=hdr).status_code, 403)
            self.assertEqual({call.args[1] for call in reads.call_args_list}, {key})
        with patch("server.routing", None):
            self.assertEqual(self.a.get("/api/state").json()["id"], key)
            self.assertEqual(self.b.get("/api/state", headers=hdr).status_code, 403)

    def test_api_defaults_to_verified_mode(self):
        with patch.dict(
            os.environ, {"ACCORD_DEMO": "", "MAIL_FROM": "", "RESEND_API_KEY": ""}
        ):
            self.assertFalse(self.a.get("/api/market").json()["demo"])
            public = TestClient(server.app)
            self.assertEqual(public.get("/api/state").status_code, 401)
            self.assertEqual(
                self.b.post(
                    "/api/account", json=dict(email="example@uni.org", action="signup")
                ).status_code,
                400,
            )

    def test_cloud_account_and_event_survive_index_rebuild(self):
        from types import SimpleNamespace

        store = {}

        def fake(path, method="GET", body=None):
            if path == "/events":
                return SimpleNamespace(
                    json=lambda: [
                        data.decode()
                        for key, data in store.items()
                        if key.startswith("/event/")
                    ]
                )
            if method == "PUT":
                store[path] = body
            return SimpleNamespace(content=store.get(path, b""))

        with (
            patch.object(server, "cloud", True),
            patch.object(server, "routing", None),
            patch("cloudstore.fetch", side_effect=fake),
            patch.dict(os.environ, {"RESEND_API_KEY": "test", "MAIL_FROM": "test"}),
            patch("accounts.httpx.post") as mail,
        ):
            signup = dict(
                action="signup",
                email="example@uni.org",
                password="test cloud password",
                org="Society",
                name="Cloud Open",
            )
            self.assertTrue(self.a.post("/api/account", json=signup).json()["verify"])
            code = mail.call_args.kwargs["json"]["text"].split()[1]
            result = self.a.post("/api/account", json=dict(**signup, code=code)).json()
            self.assertNotIn("Cloud Open", str(store))
            self.assertNotIn("example@uni.org", str(store))
            server.routing = None
            state = self.a.get("/api/state").json()
            self.assertEqual(state["name"], "Cloud Open")
            self.assertEqual(state["id"], result["event"])
