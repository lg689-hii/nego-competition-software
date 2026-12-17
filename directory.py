"""Routing index for the single API process. All access happens under the store lock.

Only the public event projection and keyed digests of credentials are retained.
The API still checks the original credentials against the current event.
"""

from collections import defaultdict

from accounts import digest
from marketplace import card


class Directory:
    def __init__(self, key):
        self.key = key
        self.owners = defaultdict(dict)
        self.tokens = {}
        self.entries = {}
        self.listings = {}

    def remove(self, id):
        row = self.entries.pop(id, None)
        if not row:
            return
        owner, keys = row
        self.owners[owner].pop(id)
        if not self.owners[owner]:
            del self.owners[owner]
        for k in keys:
            self.tokens.pop(k, None)
        self.listings.pop(id, None)

    def update(self, e):
        id = e["id"]
        owner = digest(self.key, e["owner"])
        keys = [
            digest(self.key, row["token"])
            for group in ("people", "links", "judges")
            for row in e[group]
        ]
        keys.append(digest(self.key, e["public"]))
        self.remove(id)
        self.entries[id] = (owner, keys)
        self.owners[owner][id] = True
        for k in keys:
            self.tokens[k] = id
        if e.get("listed"):
            self.listings[id] = {
                k: e.get(k, "")
                for k in (
                    "listed",
                    "sample",
                    "open",
                    "public",
                    "id",
                    "name",
                    "org",
                    "mode",
                    "format",
                    "zone",
                    "start",
                    "end",
                    "size",
                    "cutoff",
                    "location",
                    "summary",
                    "cohosts",
                    "sponsor",
                )
            }

    def events(self, owner):
        return sorted(self.owners.get(digest(self.key, owner), {})) if owner else []

    def resolve(self, token):
        return self.tokens.get(digest(self.key, token))

    def public(self):
        return [v for e in self.listings.values() if (v := card(e))]
