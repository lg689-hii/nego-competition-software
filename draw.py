"""Binary optimisation for pairing, scheduling and conflict-free panel allocation."""

from collections import defaultdict
from datetime import datetime
from itertools import combinations
from secrets import token_hex

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import coo_matrix


def uid():
    return token_hex(8)


def check(test, message):
    if not test:
        raise ValueError(message)


def find(rows, key):
    for row in rows:
        if row["id"] == key:
            return row
    raise ValueError("Record unavailable. Refresh and try again.")


def norm(value):
    return str(value or "").strip().casefold()


def same(a, b, field):
    return bool(norm(a.get(field))) and norm(a[field]) == norm(b.get(field))


def teams(e):
    groups = defaultdict(list)
    for p in e["people"]:
        groups[p["team"]].append(p)
    return groups


def teamname(e, key):
    return " & ".join(p["name"] for p in teams(e)[key]) or "Swing team"


class Model:
    def __init__(self):
        self.cost, self.rows = [], []

    def var(self, reward=0):
        self.cost.append(-reward)
        return len(self.cost) - 1

    def limit(self, terms, upper=1, lower=-np.inf):
        self.rows.append((terms, upper, lower))

    def solve(self):
        check(self.cost, "No feasible combinations. Check availability and conflicts.")
        data, ri, ci = [], [], []
        for i, (terms, _, _) in enumerate(self.rows):
            for j, v in terms.items():
                ri.append(i)
                ci.append(j)
                data.append(v)
        a = coo_matrix((data, (ri, ci)), shape=(len(self.rows), len(self.cost)))
        bounds = LinearConstraint(
            a, [r[2] for r in self.rows], [r[1] for r in self.rows]
        )
        result = milp(
            self.cost,
            integrality=1,
            bounds=Bounds(0, 1),
            constraints=bounds,
            options={"time_limit": 8, "mip_rel_gap": 0.00001},
        )
        check(
            result.x is not None,
            "Could not schedule. Check team and judge availability.",
        )
        return set(np.flatnonzero(result.x > 0.5))


def pair(e, avoid):
    check(e["size"] >= 2, "Increase the team size in settings first.")
    scheduled = {t for m in e["matches"] for t in m["teams"]}
    solos = [
        g[0]
        for g in teams(e).values()
        if len(g) == 1 and g[0]["mode"] == "Pair me" and g[0]["team"] not in scheduled
    ]
    model, choices, used = Model(), {}, defaultdict(dict)
    for a, b in combinations(solos, 2):
        if not same(a, b, "uni") or (avoid and same(a, b, "college")):
            continue
        overlap = set(a["slots"]) & set(b["slots"])
        if overlap:
            x = model.var(10000 + 10 * (not same(a, b, "experience")) + len(overlap))
            used[a["id"]][x] = used[b["id"]][x] = 1
            choices[x] = (a, b)
    for row in used.values():
        model.limit(row)
    result = []
    for x in model.solve():
        a, b = choices[x]
        b["team"] = a["team"]
        result.extend([a, b])
    return result


def overlap(a, b):
    start, other = (datetime.fromisoformat(x["time"]) for x in (a, b))
    return -b["minutes"] < (other - start).total_seconds() / 60 < a["minutes"]


def available(e, group, slot, skip=None):
    members = [p for k in group for p in teams(e)[k]]
    if any(slot["id"] not in p["slots"] for p in members):
        return []
    busy = set()
    for m in e["matches"]:
        if m["id"] != skip and overlap(slot, find(e["slots"], m["slot"])):
            if set(m["teams"]) & set(group):
                return []
            busy.update(m["judges"])
    return [
        j["id"]
        for j in e["judges"]
        if slot["id"] in j["slots"]
        and j["id"] not in busy
        and not (j.get("reserved") and not slot.get("knockout"))
        and not any(same(j, p, "email") for p in e["people"])
        and not any(
            same(j, p, "uni")
            or same(j, p, "college")
            or norm(p["email"]) in norm(j.get("conflicts")).split()
            for p in members
        )
    ]


def standings(e, rnd=None):
    out = []
    for k in teams(e):
        points, best, first, count = 0, 0, 0, 0
        for m in e["matches"]:
            if (
                k not in m["teams"]
                or m["status"] != "Scored"
                or (rnd and find(e["slots"], m["slot"])["round"] != rnd)
            ):
                continue
            rows = [s["scores"][k] for s in m["sheets"].values()]
            totals = [sum(r["values"]) - r.get("deduction", 0) for r in rows]
            points += sum(totals) / len(rows)
            best = max(best, *totals)
            first += sum(r["values"][0] for r in rows) / len(rows)
            count += 1
        out.append(
            {
                "id": k,
                "name": teamname(e, k),
                "points": round(points, 3),
                "best": best,
                "first": first,
                "played": count,
            }
        )
    return sorted(out, key=lambda r: (-r["points"], -r[e["tie"]], r["name"]))


def generate(e, rnd, odd, limit, eligible=None):
    slots = [s for s in e["slots"] if s["round"] == rnd]
    check(slots, "Create a slot for this round first.")
    check(
        not any(find(e["slots"], m["slot"]) in slots for m in e["matches"]),
        "Round already drawn. Clear its draw first.",
    )
    groups = teams(e)
    keys = [
        r["id"]
        for r in standings(e)
        if len(groups[r["id"]]) > 1 or groups[r["id"]][0]["mode"] == "Solo"
    ]
    knockout = slots[0].get("knockout")
    if eligible is not None:
        keys = [k for k in keys if k in eligible]
    if knockout:
        keys = keys[:limit]
    check(len(keys) >= 2, "At least two confirmed teams are required.")
    bye = None
    sizes = [2]
    if len(keys) % 2:
        if odd == "Bye":
            bye = keys.pop(0)
        elif odd == "Swing":
            keys.append("swing")
        else:
            sizes.append(3)
    model, candidates = Model(), {}
    perteam, perjudge, perslot = defaultdict(dict), defaultdict(dict), defaultdict(dict)
    triples = {}
    for size in sizes:
        options = (
            zip(keys[: len(keys) // 2], reversed(keys))
            if knockout and sizes == [2]
            else combinations(keys, size)
        )
        for group in options:
            pairs = list(combinations(group, 2))
            cross = sum(
                not any(same(a, b, "uni") for a in groups[u] for b in groups[v])
                for u, v in pairs
            )
            clash = sum(
                any(same(a, b, "college") for a in groups[u] for b in groups[v])
                for u, v in pairs
            )
            for s in slots:
                pool = available(e, group, s)
                if len(pool) < e["panel"]:
                    continue
                x = model.var(size * 1000000 + cross * 10000 - clash * 100)
                if size == 3:
                    triples[x] = 1
                for k in group:
                    perteam[k][x] = 1
                perslot[s["id"]][x] = 1
                judges = {j: model.var() for j in pool}
                for j, y in judges.items():
                    perjudge[j, s["id"]][y] = 1
                model.limit({x: -e["panel"], **{y: 1 for y in judges.values()}}, 0, 0)
                candidates[x] = (group, s, judges)
    check(candidates, "No compatible matches. Check shared slots and eligible judges.")
    model.limit(triples)
    for k in keys:
        model.limit(perteam[k], 1, 1)
    for s in slots:
        row = perslot[s["id"]]
        model.limit(
            {**row, **{model.var(-2 * i - 1): -1 for i in range(len(e["judges"]))}},
            0,
            0,
        )
        for j in e["judges"]:
            terms = {}
            for t in slots:
                if t["time"] <= s["time"] and overlap(s, t):
                    terms.update(perjudge[j["id"], t["id"]])
            if terms:
                model.limit(terms)
    solved = model.solve()
    for x, (group, s, judges) in candidates.items():
        if x in solved:
            e["matches"].append(
                {
                    "id": uid(),
                    "teams": list(group),
                    "slot": s["id"],
                    "judges": [j for j, y in judges.items() if y in solved],
                    "room": "",
                    "status": "Scheduled",
                    "sheets": {},
                    "incidents": [],
                }
            )
    return "Draw created" + (" · Bye: " + teamname(e, bye) if bye else "")
