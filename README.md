# Community claim record — pilot prototype

A working local web prototype of a community claim record for an informal
settlement, for a small in-person pilot: six to eight people register,
claim a space on a fictional 3D favela, and vote on their neighbours'
claims from their own phones, while a facilitator observes everything
live from a laptop and stays silent.

Everything is simulated. No real identity, no real ownership data, no
cryptography, no cloud. One local server, one session, analysable data
at the end.

The source-of-truth documents are in `docs/`:
`System_Design_Specification.md` (procedure and voting rules),
`Blockchain_Model.md` (the simulated record layer),
`DESIGN.md` (the visual system), and `Build_Prompt.md` (the build brief).

## Run it

Two commands, from this folder:

```
npm install
npm start
```

`npm start` builds the app and starts one local server. It prints the
addresses to open:

- **Participants (phones):** `http://<laptop-ip>:3000/`
- **Observer (facilitator laptop):** `http://<laptop-ip>:3000/observer`
- **Institution (read only):** `http://<laptop-ip>:3000/institution`

All phones must be on the same Wi-Fi network as the laptop. During
development, `npm run dev` runs the same app with hot reload on port 5173.

## How a session works

1. Each participant opens the participant URL on their phone and joins
   with a display name only. No login, no password. The facilitator can
   click **Show join code** on the observer to display a QR code the room
   scans, instead of typing the address.
2. They compose a property by tapping tiles on the 3D favela and sign
   the claim. Claims are public.
3. The system derives who borders whom from tile adjacency, with no
   manual setup. Bordering claimants are shown the claims they can vote
   on: True / False / I do not know for a single claim, or a choice
   between competing claims / All untrue / I do not know in a dispute.
   Votes are private; only tallies are ever shown.
4. A vote closes when every existing bordering claimant has voted. The
   outcome, strength (σ = confirmations over bordering claimants) and
   scrutiny (ρ = bordering claimants over possible border tiles) are
   computed and written to the simulated append-only ledger.
5. The facilitator watches everything on `/observer`: the live map, the
   participants, live tallies, the record table, and the running ledger.
   Its only controls are **Reset session** and the **exports**.

The 3D viewer also offers **Aerial** and **Terrain** reference modes and a
north compass. These use official IPP/PCRJ imagery and elevation data. The
current Blender model has no embedded coordinates or north axis, so its
placement over the supplied map pin remains explicitly provisional. See
`docs/GEOREFERENCE.md` for the measured extent, sources, and the control
points needed to finish the alignment.

## End of session

From the observer header, download:

- **Visual report** — a self-contained HTML report with a readable
  narrative, the settlement in three states (start, claimed with disputes,
  results) each shown from five angles, and tables for claims, votes,
  totals, and participation. Opens on its own, good for the thesis appendix.
- **Log** — the raw append-only event log, one JSON file.
- **Text / JSON / CSV** — the session report as text, structured data, or
  a per-claim spreadsheet.

Every report is generated from the event log, so they never disagree.
The session state lives in `data/session.json` and survives a server
restart; a reset archives it to `data/archive/`.

### Optional: AI-written narrative

The report narrative is written locally and works offline. If you want a
smoother, AI-written telling of the session, set an Anthropic API key
before starting the server:

```
export ANTHROPIC_API_KEY=sk-ant-...
npm start
```

The key is used only when a report is exported, never during the live
session. Without a key, the local narrative is used.

## What is implemented vs simplified

See `IMPLEMENTATION_NOTES.md` for the exact list of which parts of the
specification are implemented and which are simplified for the pilot.
