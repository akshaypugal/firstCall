# First Call: brag plan

**What it is:** First Call (MirrorFish AI GTM Studio) is an AI go-to-market studio on live SMARTe data. It finds the accounts, the buying signal, the buyer to call and why they care, then drafts the first message.
**Who it's for:** SDRs, AEs and RevOps teams who start every morning asking who to call first.
**What sets it apart:** it doesn't stop at a company list. It joins SMARTe Signals and buyers, and an AI judges *which* buyer, *why* they care and *which signal* links to them. 21 screens cover Plan → Target → Engage → Execute → Measure, all voice-drivable, and nothing is sent without you.
**Most impressive claim:** SMARTe's US data holds 62,686,937 people (live Discover stats, a count only). First Call narrows that to one first call.
**Visual hook:** a counter racing to 62,686,937, then the question "WHO DO YOU CALL FIRST?"
**Real UI shown:** Discover (the app's own example prompt, filter chips, result rows), Buyer Discovery (signal → ranked buyers → why they care), and the five-stage workspace map from the Overview.
**Tone:** `polished` with a punch: the app's editorial oxblood and cream look, Bebas poster type, hard cuts on the beat.
**Share caption:** "62.7 million people in SMARTe's US data. First Call tells you who to call first, and why."

## Privacy
Every company, signal and buyer in the video comes from the app's own demo fixtures (`demo.py`: Northwind Payments, Lumen Ledger, Orbit Treasury, *.example.com). Buyers appear as job titles only. There are no real names, contacts, keys or internal hostnames. The 62,686,937 figure is an aggregate count.

## Visual identity (from `tailwind.config.js` and `index.css`)
- Ground `#0d0303` with oxblood radial glows; panels use `.glass` (`#1f090b` at 75%, hairline borders).
- Type: cream `#f5efd6`; dim `#cdbfa9`; one gold accent `#ffcf3a`; scarlet `#ff4d3d`.
- Bebas Neue for display (`.h-page`), Inter or system sans for body, 2–4px radii.
- The sun-over-horizon logo from `Logo.tsx`.
- Built by compiling the project's own `index.css` with its own Tailwind config, using the video markup as the content source.

## Music
120 BPM (one beat = 0.5s, one bar = 2s), A minor: Am F C G ×2, then F Am to resolve. The intro is pad plus ticking hats under the counter, with a low hit on the question at 1.5s. The kick drops at 3.0s on the logo reveal. The full groove (bass 8ths, arp 16ths) runs 6–17.5s, then an outro chord rings out. Effects are tuned to A, mixed under the music: soft whooshes into each cut, quiet key ticks while typing, and a chime on the logo. Every cut lands on a beat.

## Storyboard (20.0s, 30fps, 1920×1080)
| # | Time | Scene | On screen | Cut / SFX |
|---|---|---|---|---|
| 1 Hook | 0.0–3.0 | Counter | "62,686,937" races up, labelled "people in SMARTe's US data"; at 1.5s it lifts away and "WHO DO YOU CALL FIRST?" slams in and holds 1.4s | Hats tick, low hit at 1.5s; whoosh into the cut |
| 2 Reveal | 3.0–6.0 | Brand | Sun logo rises, rays draw; "FIRST CALL"; "THE RIGHT ACCOUNT, EVERY MORNING."; "An AI go-to-market studio on live SMARTe data" | Kick drops, chime |
| 3 Highlight | 6.0–10.0 | Discover | Left: "SAY WHO YOU SELL TO." Right: the Discover panel types "Fintech companies in the United States with 200 to 1000 employees", the button presses, 3 filter chips and 3 account rows with fit bars appear | Key ticks, soft pops |
| 4 Highlight | 10.0–14.0 | Buyers | Left: "THE SIGNAL. THE BUYER. THE REASON." Right: Northwind Payments; a signal card (funding round); ranked buyers (VP Sales High, Head of RevOps, Director of Marketing); a line from signal to VP Sales; a "Why they care" note; "Draft first message" | Pops; whoosh |
| 5 Highlight | 14.0–17.5 | Workspace | "FROM PLAN TO PROOF, IN ONE WORKSPACE"; five stage columns light up one per half-beat with their screens; "21 SCREENS · PRESS SPEAK AND SAY IT" | Rising arp |
| 6 Outro | 17.5–20.0 | Logo | Logo, "FIRST CALL", the tagline, "SMARTe AI Hackathon · Team 2" | Final Am chord rings |

Durations: 3 + 3 + 4 + 4 + 3.5 + 2.5 = 20.0s.
