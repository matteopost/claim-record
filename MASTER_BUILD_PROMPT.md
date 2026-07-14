# Master Build Prompt — Community Claim Record

*A single, self-contained prompt to rebuild the entire system from zero. Paste
this into Claude Code (with the four source documents in a `docs/` folder:
`System_Design_Specification.md`, `Blockchain_Model.md`, `DESIGN.md`,
`Build_Prompt.md`) and treat those documents plus this file as the source of
truth. Read all of them fully before writing code.*

---

## 0. Mission

Build a working **local web prototype** of a *community claim record* for an
informal settlement, used in a small in-person pilot. Six to fourteen people,
on their own phones, register, claim a property on a shared 3D model of a real
favela block, and vote on their neighbours' claims. A facilitator watches
everything live from a laptop and stays silent. The system computes outcomes,
writes them to a simulated append-only ledger, and produces analysable data at
the end of every session.

It is a **formative test of a procedure**, not a production system. It captures
no real identity or ownership data — everything is a simulation on a
fictional-but-real-shaped settlement. The contribution is the *designed
procedure* and the *design knowledge* it yields. Build it to run locally,
connect multiple phones over one Wi-Fi network, and produce a complete session
log and report every time.

Priorities, in order: (1) a reliable live claim-and-vote loop across multiple
phones with correct outcome computation; (2) a complete, faithful session log
and an auto-generated report; (3) faithful DESIGN.md styling; (4) simple,
readable code. Add nothing beyond these.

---

## 1. Stack, run, and code rules

- **SvelteKit**, single app, **Node adapter**, so it builds to one plain Node
  server. One command to install (`npm install`), one to run (`npm start` →
  build + start; `npm run dev` for development). On start, print the local
  network URLs so phones can join.
- **Svelte's own reactivity** for UI state — no Alpine, no React.
- **Three.js** (loaded client-side, inside `onMount`) for the 3D block.
- **Tailwind CSS** for all styling, with the DESIGN.md tokens wired into the
  Tailwind theme exactly (section 18 of DESIGN.md). Raw CSS only for the glass
  surfaces and the map state colours.
- **`qrcode`** (npm) to render the join QR locally (no internet).
- Shared state lives in **server memory**, persisted to a **local JSON file**
  (`data/session.json`) so a session survives a restart. All phones and the
  laptop connect to this one server and see the same state.
- **Live updates via short polling**: every client GETs `/api/session` about
  once a second. (SSE/WebSockets were tried and rejected — a permanent
  connection per device hits the browser's ~6-connections-per-host limit, so
  the 7th device could not load and POSTs queued. Polling opens/closes each
  request, so the limit is never hit and any number of phones work.)
- **No database, no cloud, no external services, no auth, no accounts, no
  browser localStorage for shared state** (localStorage is used only for a
  phone's own participant id, so a refresh does not lose it).

**Code rules (strict — the maintainer edits Tailwind classes and reads the code
by eye, without deep SvelteKit knowledge):** write the plain, obvious way over
the clever one; no dense one-liners, no premature abstraction; generous blank
lines between logical blocks; plain descriptive names for everything (files,
vars, endpoints); short single-purpose files; comment heavily before each
meaningful block, and comment the voting logic thoroughly so it can be checked
line-by-line against the specification; keep Tailwind classes grouped legibly on
the element.

---

## 2. The procedure and the exact voting logic (implement precisely)

The life of a claim runs through six steps. Implement the decision functions
exactly; they are pure (tallies in, outcome out) and must be checkable against
the spec.

### 2.1 Spatial model and standing

- The settlement is a finite set of tiles `S`. A **claim** `c` is a non-empty
  set of tiles held by one person. **Adjacency** `adj(t,t')` is symmetric.
- **Border(c)** = every tile *not* in `c` that is adjacent to a tile in `c`
  (the ring around the property).
- **P(c)** = `|Border(c)|` — the number of *physically possible* border tiles
  (claimed or not).
- **B(c)** = the other *standing* claims that own at least one tile in
  `Border(c)`. A standing claim is one that is `pending`, `in-conflict`, or
  `recognised`.
- **N(c)** = the number of *distinct people* holding those bordering claims —
  the **bordering claimants**. Only these people have standing to vote on `c`.
  The claimant themselves is excluded. An unclaimed border tile has no claimant
  and counts for nothing in N.
- Standing is derived **only** from the claims themselves — no external
  register, no manual setup during a session.

### 2.2 Voting

Each bordering claimant casts **one vote on the whole claim** (interior tiles
included, judged on their knowledge of whose home it is).

- **Single claim (K = 1):** vote **True / False / White** (White = "I do not
  know", not a denial; it lowers strength and signals uncertainty). Silence =
  non-participation, distinct from White.
- **Competing claims (K ≥ 2 — two or more claims share a tile):** the *parties
  to the conflict are excluded*; the surrounding neighbours choose **a specific
  claim / All untrue / White**. "All untrue" = the true occupant is outside the
  claims.

**Closure:** a claim is open from creation and closes when **all existing
bordering claimants have voted**, i.e. `T + F + W = N(c)`. A claim with `N = 0`
stays pending until a neighbour claims and gains standing. (The spec proposes a
waiting-period escape Δ for silent neighbours; it is marked unconfirmed and is
**not** implemented — a silent neighbour simply keeps a claim open, which the
report records as a never-closed claim.)

### 2.3 Outcome at closure (Step 3)

**Confirmation, K = 1** — compare True and False; White is neither:

```
Recognised        if T > F      (contested, denials persist, if F > 0)
Refuted           if F > T      (tiles return to claimable)
Unresolved / tie  if T = F > 0  (tiles return to claimable, no second round)
No knowledge      if T = F = 0  (all White → flagged for external resolution)
```

**Conflict, K ≥ 2** — parties excluded; `v(1) ≥ v(2) ≥ …` are the ordered claim
votes, `U` is the All-untrue count:

```
Leading claim recognised, others refuted   if v(1) > v(2)  AND  v(1) > U
All refuted                                if U > v(1)     (tiles → claimable)
Unresolved                                 if v(1) = v(2)  OR   v(1) = U
Unresolved, no support                     if no decisive vote
```

**Derived measures**, recorded with every closure:
- **Strength** `σ = T / N(c)` (for a conflict winner, `σ = v(1) / N*`).
- **Scrutiny** `ρ = N(c) / P(c)` — bordering claimants over possible border
  tiles. (The formal spec defines ρ via N, not "claimed border tiles"; follow
  the formal spec.)
- High σ with low ρ = strongly confirmed by very few → flag as low scrutiny.

### 2.4 Tile state machine (Step 4)

`state(t) ∈ { Unclaimed, Pending, Recognised, InConflict, Reclaimable, Flagged }`.

```
Unclaimed  + claim                    → Pending
Pending    + second overlapping claim → InConflict
Pending    + Recognised               → Recognised
Pending    + Refuted / Tie            → Reclaimable
Pending    + No knowledge             → Flagged
InConflict + one claim wins           → Recognised (winner), Reclaimable (losers)
InConflict + all refuted / tie        → Reclaimable
Reclaimable + new claim               → Pending
Reclaimable/Recognised + recurring conflict → Flagged
```

Nothing is ever erased. Recognised tiles keep their persistent denials
visible. A tile that ties or produces an unresolved conflict **twice or more**
is a *recurring conflict* → **Flagged** for resolution outside the system
(refutations do NOT count toward recurrence — only ties/unresolved conflicts).

### 2.5 Steps 5 and 6

- **Step 5 — contestation stays open.** Recognition is provisional. In this
  pilot, a recognised tile is treated as **settled for the session and cannot be
  reclaimed** (a deliberate, documented deviation from the spec's reopen-by-
  overlap, chosen for a single settling pass). A graded **settlement level**
  `L(c)` is exposed (a provisional composite rising with strength, scrutiny, and
  stable time, falling with open disputes) instead of a false binary.
- **Step 6 — institution view.** A read-only verifiable view of the record:
  tiles, local id, σ, ρ, disputes, settlement level, history — no write. Scoped
  to *readiness for recognition*; legal meaning is out of scope. Opening it
  records an EXPORT event.

---

## 3. The ledger (simulated blockchain)

Implement the record layer as an **append-only array of events** on the server,
persisted to the JSON file, following `Blockchain_Model.md`. Every meaningful
action appends one event; nothing is ever modified or deleted. Transaction
types: **REGISTER, CLAIM, VOTE, COMPUTE, STATE, CONTEST, EXPORT** (plus a block
choice is part of the session).

- **No real cryptography.** Proofs, nullifiers, and anonymity are plain
  server-side bookkeeping. Show an on-screen note that the ledger is simulated
  and the real system would use anonymous cryptographic proofs.
- **Anonymity:** VOTE events store the voter's pseudonymous id and value *in the
  raw log only* (so the report can be computed from the log). The live snapshot
  and the observer ledger are **scrubbed** — they show tallies and outcomes,
  **never who voted how**. Participation (that a person *has* voted, needed for
  closure) is visible; vote *content* is private. At very small voter counts the
  aggregate can still reveal a vote — the report flags this (small-group flag).

---

## 4. The spatial layer — real Maré blocks, cleanly rebuilt, selectable

The 3D is derived from the lab's **1:1000 terrestrial-LiDAR STL** of Complexo da
Maré, Rio (`MAR-P20.stl`, binary, ~100 m × 100 m, heights 0–~21.5 m, 1 unit =
1 m, densely built with a street network). The **housing-unit height is 3 m** =
one storey.

**Do not render the raw STL mesh** (it is dense and messy) and **do not use an
oversimplified uniform grid**. Instead, **locate four real street-bounded blocks
and recreate each as clean geometry**: segment the block into buildings by roof
height, and rebuild each building as a **clean box at its real footprint and
real height** (roof height ÷ 3 m = storeys), on **flat ground** (Maré is flat —
no terraced steps). The layout matches the real block without the messy mesh.

Rules for the blocks:
- Each block has **6–11 buildings** and **~18–24 tiles**, **sized for 4–10
  people** (each person takes a building or a few storeys, and every building
  borders a neighbour so votes can close).
- **Buildings must not overlap** — run a separation pass so every building box
  is separate with a small alley gap.
- **No isolated buildings** — every building must border at least one other
  (else its claim can never close). Force-link any isolated building to its
  nearest neighbour.
- Blocks are named **Maré 1, Maré 2, Maré 3, Maré 4**.
- Each block carries: its **buildings** (id, x, z, width, depth, storeys,
  terraceY = 0), its **tiles** (one per storey, each with an id like `A1` and a
  label like `Maré 4 · A1`), and a **precomputed tile adjacency** (tiles of
  bordering buildings mutually adjacent, plus vertical adjacency within a
  building). Generate this from the STL with an offline script and store it as
  clean data; only the shape is real, no ownership data.

**Runtime block selection.** The **observer chooses which block to run** before
claiming starts, from a chooser showing a small top-down footprint preview of
each block and its stats. Loading a block starts a fresh session on it; it is
**locked once anyone has claimed** (reset to change it). The server holds the
current block in one shared object every module reads; the choice travels to
every device in the session snapshot, so all surfaces draw the chosen block.

**The 3D scene (one shared component):**
- Clean box per storey (tile), on one flat ground slab. Colour tiles strictly by
  the DESIGN.md map state colours, OR (observer) by the **person who holds
  them** — one colour per participant.
- **Every individual tile is labelled** (A1, B2, …) as a small floating label,
  plus the **block's name floats in the centre of the block**.
- Orbit / pan / zoom, forgiving. `touch-action: none` on the canvas so phone
  taps are not stolen by page scroll.
- **Tap a tile via raycasting** → the tile it hit. Disputed tiles glow orange;
  selected/highlighted tiles are more saturated.
- The parent remounts the scene (`{#key block.id}`) when the block changes.

---

## 5. Design system (follow DESIGN.md exactly)

Minimal, quiet, precise, lightweight. Soft glass surfaces, restrained contrast,
compact **Inter** typography with **no tracking/letter-spacing anywhere** and
tight leading, mostly black/white/off-white with **one rare orange accent**
(`#F97316`) for selected/active/disputed only. Soft green (`#DDF4B5`,
recognised) and soft blue used rarely. Slightly-rounded corners (never pill,
never square). Subtle borders, no heavy shadows, no decorative gradients. Wire
all tokens (type scale, colours, radii, spacing, map state colours) into the
Tailwind theme per DESIGN.md §18; use raw CSS only for the `.glass` /
`.glass-strong` / `.card-glass` surfaces (§5) and provide a solid fallback where
`backdrop-filter` is unavailable.

**Map state colours (§4.4, fixed):** unclaimed `#E6E6E1`, pending `#1C1C1C`,
recognised `#DDF4B5`, disputed/flagged `#F97316`; reclaimable reads as
unclaimed.

**Participant identity colours (an added, controlled exception, DESIGN.md §20):**
a palette of ~16 muted colours around the hue wheel so up to 14 people are
distinct; used **only on the observer map** (and its legend/record swatches) to
show who claimed what. Pastel/medium at rest, saturating when highlighted;
disputed tiles stay the vivid accent orange (always the loudest thing on the
map). The phones keep the state colours (a voter reads a tile by its *state*).

---

## 6. The three surfaces

### 6.1 Participant surface (phones)
One clear action at a time. A person joins with a **display name only** (no
login/password); the server returns a participant id (stored in localStorage so
a refresh persists). Then:
- **Compose a property** by tapping tiles on the 3D block (each tile labelled,
  e.g. A1). Tap again to remove. Selection shown as chips. **Claimable tiles are
  restricted:** only unclaimed, released (reclaimable), pending, or disputed
  tiles — a **recognised tile is settled and cannot be claimed** (enforced on
  phone and server). Sign the claim (public, with the person's name).
- **One property per person:** while a person holds a live claim (pending /
  in-conflict / recognised) they **cannot open another**; they may claim again
  only after a claim of theirs is refused and its tiles return to claimable.
- **Voting is tile-driven:** the map shows state colours; the tiles you can vote
  on glow orange and disputed ones are marked; you **tap a tile to open its
  vote** — nothing pops up on its own. Single claim → **Confirm / Deny / I don't
  know**; dispute → **choose a person / None of them / I don't know**. Keep the
  text minimal. A picked vote must persist (not deselect on the background
  poll); a vote is final.

### 6.2 Observer surface (facilitator's laptop)
A quiet control room, information-dense but calm, in the same visual language
(DESIGN.md §19). It is **read-only for the record**; its only controls are
**Reset session** and **Export**. It **never stages a situation** — the session
starts empty and participants create every claim; any conflict must emerge only
from what participants actually do. It **never shows how an individual voted**,
only tallies and outcomes.

Layout: a **stat strip** of headline numbers (participants, claims, recognised,
open votes, disputed tiles, and % of the settlement recognised with a progress
bar); the **3D block as a 16:9 stage no taller than the viewport**, coloured by
claimant with the centred block-name label and every tile labelled; a
**"Choose block"** button (chooser with footprint previews of Maré 1–4); a
**"Show join code"** QR pop-up to show the room; a **"Happening now"** panel with
each open vote and a progress bar; the **record table** of all claims with
strength and scrutiny and a per-person colour swatch; the **running ledger**
(scrubbed); and a per-tile **inspector** (click a tile → its claims, any
dispute, and vote **tallies only**, with a note that individual votes stay
private).

### 6.3 Institution surface (read-only)
The record of all claims — tiles, local id, state, strength, scrutiny, disputes,
and a running **settlement level** — with no control to change anything. Opening
it records an EXPORT event. Show that the settlement level is a provisional
composite and nothing here carries legal meaning.

---

## 7. End-of-session output

Two downloadable artifacts, triggered from the observer:

1. **Raw event log** — one JSON file, the complete append-only record, for
   verifiability and the thesis appendix.
2. **Report**, generated **from the event log** (so the two never disagree), in
   three text forms (readable text, JSON, CSV) **and** a self-contained **Visual
   report (HTML)** that opens on its own. The report contains:
   - **Header:** session id, date, start/end/duration, participant count.
   - **Scope statement** (verbatim, near the top): *"This report describes the
     behaviour of the procedure under a controlled small scale proxy test. It
     supports claims about the workability and clarity of the procedure at a
     small scale. It does not measure motivation, real recognition, institutional
     acceptance, or scalability to a full settlement."*
   - **A readable narrative** ("what happened"): who took part, who claimed what,
     where disputes arose and how they resolved, what the session shows. Written
     locally by default; **if `ANTHROPIC_API_KEY` is set** in the server
     environment, the same facts are sent to Claude *at export time only* (never
     during the live session) for a smoother telling, with the local narrative
     as fallback.
   - **The block in three states** — start (empty), claimed (with disputes in
     orange), results — each rendered from **nine angles** (top, four sides, four
     corners; never from below), as clean boxes on flat ground.
   - **Per-claim records:** claim id, claimant local id, tiles, possible border
     tiles P, bordering claimants N, vote tallies, outcome, strength, scrutiny,
     contested?, went-to-conflict?, time to closure, final state.
   - **Tile history — rounds of claiming and voting:** for every tile, each round
     it went through (who claimed it and how the vote ended) and its final
     holder, plus a rounds summary.
   - **Session aggregates:** totals, counts by outcome, strength and scrutiny
     distributions, conflicts and how they resolved, average time to closure.
   - **Design-behaviour findings:** sparse-border closures (scrutiny below a
     threshold), "I don't know" frequency, weak recognitions, never-closed
     claims, recurring conflicts.
   - **Participation (anonymity-safe):** per person — claims made, votes cast,
     abstentions, own claims recognised. Never link a person to how they voted.
   - **Small-group flag:** on any result where so few voted that the aggregate
     could reveal an individual's vote.
   - **Provisional parameters**, printed and clearly labelled provisional
     (σ_min ≈ 0.5, ρ_min ≈ 0.33, small-group threshold ≈ 3 voters; Δ, σ_min,
     ρ_min, and the settlement function are left to empirical/institutional
     input by the spec).

---

## 8. Data model, API, and file structure

**Session state (in memory, persisted to `data/session.json`):** sessionId,
startedAt, `blockId`, participants[] (id, name, joinedAt), claims[] (id,
claimantId, tiles, status, outcome, contested, conflictId, wentToConflict,
timestamps, strength, scrutiny, tallies, borderingClaimantCount,
possibleBorderTiles), conflicts[], votes[] (targetType, targetId, voterId,
value, at — off the public view), tileStates{}, tileConflictFailures{},
ledger[]. A reset archives the old file to `data/archive/`.

**Public snapshot (the only shape that leaves the server):** sessionId,
serverNow, `block` (id, name, buildings), `availableBlocks` (summaries +
footprints), `canChooseBlock`, participants (with colour and claimsMade), tiles,
tileStates, claims (with claimant name/colour, live/final tallies but no voter
identity), conflicts (live tallies), scrubbed ledger, per-participant
voteRequests and votedTargets, provisional parameters.

**API (small, one job per file):**
`POST /api/join` · `POST /api/claim` · `POST /api/vote` ·
`POST /api/select-block` · `POST /api/reset` ·
`GET /api/session` (poll) · `GET /api/export/log` ·
`GET /api/export/report?format=text|json|csv` · `POST /api/report/narrative`.

**File structure (illustrative):** `src/lib/favela.js` (pure geometry:
buildTiles/buildAdjacency/buildFavela) · `src/lib/blocks.js` +
`src/lib/blocks-data.js` (the four generated blocks) · `src/lib/colors.js`
(participant palette + saturate) · `src/lib/settlement.js` ·
`src/lib/server/{active-block, session-state, standing, voting-rules, snapshot,
report, ai-narrative, live-updates, config}.js` ·
`src/lib/client/{live-session, report-render, report-html}.js` ·
`src/lib/components/{FavelaScene, JoinQr}.svelte` ·
`src/routes/{+layout, +page(participant), observer/+page, institution/+page}.svelte`
· `src/routes/api/**`.

---

## 9. Constraints, honesty, and deliverables

- No real identity data, no real ownership data; enforce that the system cannot
  capture a real claim. No auth, accounts, external services, database, or
  cloud. One install command, one run command; print the participant, observer,
  and institution URLs on start.
- Be honest in the code and the report about what is simulated (the ledger, the
  cryptography, the anonymity, the spatial data) and about the open problems the
  spec carries (cheap closure in sparse borders, the silent neighbour and Δ,
  invisible interiors, entry identity, external-resolution authority, the
  step-5/step-6 tension, whether a full blockchain is even required).

**Deliverables:** the full working SvelteKit prototype (stack above, DESIGN.md
styling, live multi-phone shared state, silent observer with only Reset +
Export, no staging, selectable real Maré blocks); a short **README** (two
commands, the three URLs, how phones join, how to observe, how to export); and an
**IMPLEMENTATION_NOTES** file listing which parts of the specification are
implemented exactly and which are simplified for the pilot. Build it as one
coherent application, verified end-to-end (a live claim-and-vote loop across
multiple phones, a complete log, and a correct report), and reset to an empty
session before handing over.
