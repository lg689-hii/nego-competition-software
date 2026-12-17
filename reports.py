import io

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas

from automation import history
from draw import check, find, standings


def pdf(e, role, who, certificates=False):
    buf = io.BytesIO()
    w, h = landscape(A4)
    page = canvas.Canvas(buf, pagesize=(w, h))
    colour = HexColor(e.get("accent", "#644cda"))

    def line(text, y, size=18, bold=False):
        font = "Helvetica-Bold" if bold else "Helvetica"
        text = str(text).replace("\n", " ")
        while size > 9 and page.stringWidth(text, font, size) > w - 120:
            size -= 1
        page.setFont(font, size)
        page.drawCentredString(w / 2, y, text[:145])

    def frame():
        page.setStrokeColor(colour)
        page.setLineWidth(3)
        page.rect(24, 24, w - 48, h - 48)
        page.setFillColor(colour)
        line(e.get("brand") or e["org"], h - 80, 22, True)
        page.setFillColor(HexColor("#252638"))
        line(
            " · ".join(filter(None, [e["org"], e.get("cohosts"), e["sponsor"]])), 64, 15
        )

    if certificates:
        check(
            role == "Organiser" or (role == "Competitor" and e["published"]),
            "Certificates unavailable.",
        )
        rows = e["people"] if role == "Organiser" else [find(e["people"], who)]
        check(rows, "No participants.")
        for p in rows:
            frame()
            line("CERTIFICATE OF PARTICIPATION", 424, 18)
            line(p["name"], 338, 40, True)
            line("Participated in", 273)
            line(e["name"], 212, 28, True)
            line(e["start"] + " – " + e["end"], 150, 16)
            page.showPage()
    else:
        check(role in ("Organiser", "Sponsor"), "Report unavailable.")
        frame()
        stats = history(e)
        line(e["name"] + " · Sponsor report", 438, 28, True)
        line(
            f"{stats['registrations']} registrations   /   {stats['institutions']} institutions",
            370,
            21,
        )
        line(
            f"{len({s['round'] for s in e['slots']})} rounds   /   {stats['scored']} of {stats['matches']} matches scored",
            324,
        )
        hours = (
            sum(
                find(e["slots"], m["slot"])["minutes"] * len(m["judges"])
                for m in e["matches"]
            )
            / 60
        )
        line(f"{hours:.1f} scheduled judge hours", 280)
        winners = [r for r in standings(e) if r["played"]]
        line(
            "Leaderboard · " + winners[0]["name"]
            if e["published"] and winners
            else "Standings pending",
            193,
            22,
            True,
        )
        page.showPage()
    page.save()
    return buf.getvalue()
