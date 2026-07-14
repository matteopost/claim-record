# Implementation notes — what is implemented, what is simplified

## Pilot UX decisions (chosen with the researcher)

- **Voting is tile driven.** On the phone the map shows tile states; the
  tiles you can vote on glow orange and disputed ones carry a "Disputed"
  label. You tap a tile to open its vote — there is no automatic vote list.
- **Two vote modes.** A single, uncontested claim is voted Confirm / Deny /
  I don't know. A disputed space (two or more overlapping claims) is voted
  by choosing a person, None of them, or I don't know, with the parties
  excluded. Text is kept minimal.
- **Claimable tiles are restricted.** A person may claim only tiles that are
  unclaimed, released (reclaimable), pending, or in dispute. A **recognised**
  tile is treated as settled for the session and cannot be claimed. This is
  a deliberate deviation from spec step 5.1 (which lets a new overlapping
  claim reopen a recognised claim); the pilot locks recognised tiles instead,
  enforced on both the phone and the server.
- **One property per person.** While a person holds a live claim (pending,
  in dispute, or recognised) they cannot open another. They can claim again
  only after a claim of theirs is refused and its tiles return to claimable,
  to win those tiles back. Enforced on the phone and the server.
- **Tiles are labelled in 3D.** Every tile carries its id (A1, C2, …) as a
  small label on the map, on both the phone and the observer, so the scene
  reads like a labelled plan. Composing shows the selection as chips.
- **Colours.** Person colours are saturated (a full hue wheel, DESIGN.md
  section 20, palette in `src/lib/colors.js`) so each claim reads strongly;
  a selected/highlighted tile saturates further; a disputed tile carries a
  strong orange glow so conflict is the loudest thing on the map.

## The settlement: real Maré blocks, chosen by the observer

- The spatial base is derived from the lab's 1:1000 LiDAR STL of Complexo
  da Maré (`MAR-P20`). Four street-bounded blocks were extracted and
  simplified into box buildings: a ~27 m window was gridded into ~9 m
  cells, each built cell became a building, and its real roof height ÷ 3 m
  set its storeys; empty cells are streets. Only shape and heights are
  real — no ownership data. The four blocks live in `src/lib/blocks.js`,
  each 7–9 buildings / ~25 tiles, sized for four to eight people.
- **The observer chooses the block** before claiming starts, via a chooser
  with a footprint preview of each. The choice loads that block and starts
  a fresh session on it; it is locked once anyone has claimed (reset to
  change it). The active block is held server-side in
  `src/lib/server/active-block.js` (a shared `activeFavela` object all
  server modules read), and travels to every device in the snapshot, so
  the phones and the report all draw the chosen block.
- `favela.js` is now pure geometry: `buildFavela(buildings)` /
  `buildTiles(buildings)` turn any block's buildings into tiles + adjacency.

## Observer dashboard and joining

- The observer opens with a **stat strip** of headline numbers (participants,
  claims, recognised, open votes, disputed tiles, and percent of the
  settlement recognised with a progress bar), a **Happening now** panel that
  shows each open vote with a progress bar, the per-person coloured map, the
  record table, and the ledger. The 3D map is a 16:9 stage capped at the
  screen height; the panels scroll beside it.
- **Click a tile on the observer map** to open an inspector showing the
  claim(s) on it, any dispute, and the vote **tallies**. Individual votes are
  never shown — only counts, with a note saying so — to keep the anonymity
  principle (the observer must never reveal how a person voted).
- **Show join code** opens a QR pop up the facilitator holds up to the room.
  The QR encodes this same server at the root path (the participant view), so
  phones scan instead of typing an address. Generated locally with the
  `qrcode` package, no internet (`src/lib/components/JoinQr.svelte`).

## Report

- The observer's **Visual report** button produces a self contained HTML
  report: a readable narrative, the settlement in three states (start,
  claimed with disputes, results) each rendered from **nine angles** (top,
  the four sides, and the four corners), tables for claims, votes, session
  totals, and participation, and a **Tile history** section showing, for every
  tile, the rounds of claiming and voting it went through and where it ended.
  Everything is computed from the event log.
- The narrative is written locally by default. If `ANTHROPIC_API_KEY` is set
  in the server environment, the same facts are sent to Claude at export time
  only (never during the live session) for a smoother telling; without a key
  the local narrative is used. See `src/lib/server/ai-narrative.js`.
- The plain text / JSON / CSV report exports remain as before.

## Implemented exactly as specified

- **Standing.** Only bordering claimants vote. The border of a claim is
  every tile outside it adjacent to a tile inside it; bordering claimants
  are the distinct holders of standing claims that own a border tile.
  Unclaimed border tiles count for nothing. Standing is derived only from
  claims, with no manual setup (`src/lib/server/standing.js`).
- **Closure.** A vote closes when all existing bordering claimants have
  voted: T + F + W = N. A claim with N = 0 stays pending until a
  neighbour claims (spec case 6).
- **Single-claim outcomes** (spec 3.1): recognised when T > F (contested
  if F > 0, denials persist), refuted when F > T, tie when T = F > 0,
  no knowledge when T = F = 0 (`src/lib/server/voting-rules.js`).
- **Conflict outcomes** (spec 3.2): parties excluded, surrounding
  neighbours choose a claim, All untrue, or White; the leader wins only
  if it strictly exceeds both the runner-up and All untrue; All refuted
  when U leads; unresolved on any tie or no support.
- **Strength and scrutiny.** σ = T / N (winner: v₁ / N*), ρ = N / P,
  recorded with every closure.
- **Tile state machine** (spec step 4): unclaimed, pending, in-conflict,
  recognised, reclaimable, flagged, with recurring ties/unresolved
  conflicts (two or more on the same tile) flagged for external
  resolution instead of looping.
- **Contestation stays open** (step 5): a new overlapping claim reopens a
  recognised claim into a conflict, recorded as CONTEST; denials persist
  visibly on recognised claims; nothing is ever erased.
- **The ledger** as an append-only event log with the Blockchain_Model.md
  transaction types (REGISTER, CLAIM, VOTE, COMPUTE, STATE, CONTEST,
  EXPORT), persisted to `data/session.json`.
- **Report** generated entirely from the event log: per-claim records,
  aggregates, design behaviour measures, anonymity-safe participation,
  and small-group flags.

## Simplified for the pilot

- **No cryptography.** Proofs, nullifiers, and anonymity are plain
  server-side bookkeeping, as the brief instructs. The on-screen notes
  say so.
- **Vote privacy vs the raw log.** VOTE events in the raw exported log
  contain the voter's pseudonymous local id and the value, because the
  report must be computable from the log alone. No screen ever shows
  them; the live snapshot and observer ledger are scrubbed to tallies.
  In the real system the value would be an encrypted commitment.
- **Participation is visible, content is not.** Screens may show that a
  participant has or hasn't voted yet (closure itself depends on it),
  never how they voted. With very small voter counts, live tallies can
  still statistically reveal votes — the spec's own honest limit; the
  report flags such closures (small group flag, fewer than 3 voters).
- **Waiting period Δ:** not implemented (the spec marks it proposed and
  unconfirmed). Silent neighbours keep a claim open; the report counts
  never-closed claims.
- **Thresholds σ_min = 0.5, ρ_min = 0.33** and the small-group threshold
  of 3 voters are provisional pilot defaults (`src/lib/server/config.js`),
  labelled provisional in the report.
- **Settlement level L(c):** a provisional formula (rises with strength,
  scrutiny, stable time; falls with persisting denials), labelled
  provisional in the institution view (`src/lib/settlement.js`).
- **Conflict formation voids earlier confirmation votes** on the involved
  claims: the question changes from "is this claim true" to "which claim
  is true". The old VOTE events remain on the ledger but are excluded
  from computation. The spec does not define this case.
- **Reopening by denial:** a recognised claim reopens only through a new
  overlapping claim (conflict). A separate "new bordering claimant lodges
  a denial" flow from step 5.1 is not built.
- **Spatial base:** a hand-modelled fictional favela of 16 buildings /
  28 storey-tiles instead of LiDAR data; adjacency is computed from the
  geometry. One storey = one tile.
- **Registration** captures a display name only — the identity question
  the spec leaves open is deliberately not engaged.
- **Institution view** shows the record and a graded settlement level;
  the export binding of institutional identity (CPF) and the schema
  mapping M are out of scope, as the spec itself scopes step 6.
- **Phones render the same Three.js scene** with capped pixel ratio
  rather than a separate 2D fallback; the scene is ~30 boxes and runs
  well on modern phones.
