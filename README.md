# Negotiate! · University competition marketplace

Students can discover and register for negotiations, moots and M&A competitions. Each university society can create its own workspace, publish selected events and manage the draw, video rooms, judging and results. The same deployment can serve several societies.

## Run Negotiate!

Use Node 24 and Python 3.12. From the repository root run

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm run build
npm test
npm start
```

Open http://127.0.0.1:3000. The local Worker serves the UI, video signalling and room operations. FastAPI listens on loopback port 3100. For frontend development run `npm run dev` in another terminal with the API running. The built UI is served from `dist`. Rebuild after UI changes. Use a single application process with persistent local storage.

## Start here

- The start page signs people in with their email. Every sign-in is confirmed with a code sent to that address. There are no passwords. Members then enter an invite code to add a competition to their dashboard, which shows its stage, the next brief release or round, their matches and organiser notices.
- Sign in and select **Host a competition** to create a private workspace with your first event. **Review slots** lets you adjust the initial time. Choose **List competition**, add eligibility details, and decide whether to open registration. **Manage listing** lets you update or remove it.
- Students can browse upcoming competitions, save bookmarks on their device, and register from a listing. Search and filters appear once more than six are listed. Share the public listing URL with students. Keep personalised pack links private.
- Select **Open demo** on the local start page to try a populated competition. Sample listings appear only in an empty local directory. Local accounts use synthetic data. No email is sent locally, so the sign-in code appears below the code field.
- See the [organiser guide](docs/PILOT.md) and [Cloudflare deployment guide](docs/CLOUDFLARE.md) for private staff links, hosted verification and deployment requirements. Use a fresh data store and encryption key for hosted use.

## Try a meeting

In **Live control**, click **Join meeting**. For a group test, open assigned competitors’ personal links in separate browser profiles and join the same match. A judge or organiser can admit participants. Open **Chat** and choose **Everyone** or **My team**. See the [meeting guide](docs/PILOT.md#run-a-negotiation) and [Cloudflare deployment guide](docs/CLOUDFLARE.md).

With a local sample server running, Python Playwright installed and Chromium on PATH, run `npm run test:browser` in another terminal. It exercises host sign-up, invite codes, the member dashboard, delay notices, mobile registration, listing removal, organiser workflows, and a four-person meeting using simulated devices. It creates local test accounts and events, so use a separate development store.

Run `python3 tests/ux_audit.py` against the same server to measure accessibility and layout on every main screen, in both themes and at phone and desktop widths. Results of past design reviews are in the [UX log](docs/ux/LOG.md).

## The problem

University law societies run negotiation and mooting competitions every term, often co-hosted with another university and a sponsoring law firm. In practice organisers:

- reconcile separate sign-up and availability forms, with duplicates, unconfirmed partners and contradictory answers
- pair solo sign-ups and build a draw by hand, or with a one-off solver script
- email confidential briefs as attachments and run into attachment size limits
- recruit judges from several pools, cover last-minute drop-outs and send judge packs one by one
- set up Zoom meetings and breakout rooms by hand, and sometimes send links with the wrong date
- collect Word score sheets by email or Drive, add them up by hand and chase missing ones
- write 50–80 personalised emails per event, each drafted, checked and sent from a shared inbox

## What it does

| Area | Summary |
|---|---|
| Registration | One form for sign-up and availability; team, pair-me or solo; partner confirmation; duplicate handling |
| Team formation | Automatic pairing of solos by university and shared availability; withdrawal handling |
| Draw | A constraint solver for clashes, cross-institution matches, slot balance and judge capacity; drag a match to move it |
| Briefs | General and confidential briefs for each side, judge-only notes, scheduled release, secure links |
| Judges | Pools, slot sign-up, conflict checks, allocation, automatic judge packs, replacement flow |
| Scoring | A configurable rubric, mobile score sheets, blind scoring, a missing-score tracker, automatic totals |
| Live ops | Control panel for each slot, incident log, one-click change notices |
| Email | Merge templates, preview and approve before sending, sent through the society’s Gmail or Resend, .ics invites |
| Meetings | Built-in video, audio, screen sharing, team caucuses, room and team chat, stage timer, score sheets and agreement sign-off |
| Workspace | Drag-and-drop boards, calendar, notifications, cross-event reports, branding and dark mode |
| Billing | Optional Stripe Checkout for event licences and recurring society plans |
| Results | Leaderboards, knockout progression, sponsor report, exports |
| Data protection | UK GDPR notice, retention limits, encrypted briefs and tokens |

The full spec is in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) (with priorities P0, P1 and P2). The draft schema is in [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md).

## Target users

- **Organisers**: competitions officers at university law, negotiation and mooting societies
- **Teams**: student competitors
- **Judges**: students in later years and practitioners from sponsoring firms
- **Sponsors**: law firms, who see read-only participation and results reports

## Business model (working hypothesis)

- A per-event licence (about £50–200), or a yearly society plan
- A sponsor-funded model, where firms pay for branding and the sponsor report

## Status

Working pilot. The table above describes the product goals. See the [pilot guide](docs/PILOT.md) for implemented workflows and current limitations, and the [roadmap](docs/ROADMAP.md) for the original plan.
