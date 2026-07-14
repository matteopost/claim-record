**One Shot Build Prompt. Community Claim Record Prototype**

Paste everything below the divider line into Claude Code as a single prompt. Make these files available in the same folder: System_Design_Specification.md, Blockchain_Model.md, and DESIGN.md. The tool must read all three before writing code and treat them as the source of truth.


---

You are building a working local web prototype of a community claim record system for an informal settlement. It will be used in a small in person pilot where six to eight people, using their own phones, register, claim a space, and vote on their neighbours' claims, while a facilitator watches everything live from a laptop and stays silent. It is a formative test of a procedure, not a production system. Build it to run locally, connect multiple phones over one local network, and produce analysable data at the end of every session.

**Read these files first and treat them as the source of truth**

1. System_Design_Specification.md. The full procedure, the formal model, the voting rules, the outcome tables, and the tile state machine. Implement the voting logic exactly as specified there.
2. Blockchain_Model.md. The record layer. Implement the ledger as a simulated append only log, following the transaction types and lifecycle in that file. Do not implement real cryptography or a real blockchain. Simulate it. The ledger is also the source from which the session log and the report are generated.
3. DESIGN.md. The visual system, the Tailwind tokens, the type rules, the glass surfaces, the colour discipline, and the observer dashboard section. Apply it exactly to every surface.

**Framework and stack**

1. Use SvelteKit as the single application, with the Node adapter so it runs as one local server that holds shared state and serves all views. One app, one command to run.
2. Use Svelte's own reactivity for interface state. Do not add Alpine or React.
3. Use Three.js, loaded in the client, for the 3D favela and tile selection.
4. Use Tailwind CSS for all styling, with the DESIGN.md tokens wired into the Tailwind theme exactly as shown in the DESIGN.md Tailwind integration section.
5. Shared state lives in server memory and is persisted to a local JSON file so a session survives a restart. Several phones and the laptop all connect to this one server and see the same live state.
6. Push live updates to all connected clients so the state is shared in real time. Use Server Sent Events for this, a simple server to client stream, because it is reliable and low latency and easy to read. WebSockets are acceptable if straightforward. Short polling every one second is an acceptable last resort only if the others prove difficult. Clients send their actions, register, claim, vote, by posting to server endpoints. Prioritise that updates appear reliably on every device in the room.
7. No database, no cloud, no external services, no browser local storage for shared state. Everything runs on the one local server.

**Code rules, important, follow these strictly**

The person running this mainly edits Tailwind classes and debugs through Claude, and needs to read the code by eye without knowing SvelteKit deeply. So write the code to be read.

1. Write simply. No clever one liners, no dense compression, no premature abstraction, no unnecessary layers. Prefer the plain, obvious way over the elegant one.
2. Use generous vertical spacing. Separate logical blocks with blank lines so the structure of each file is visible at a glance. Let the code breathe.
3. Use plain, descriptive names for everything, variables, functions, files, and endpoints. A reader should understand a name without context.
4. Keep files short and single purpose. Split by responsibility, one clear job per file, rather than large files that do many things.
5. Comment heavily. Before each meaningful block, write a short plain English comment saying what it does and why. Comment the voting logic thoroughly so it can be checked line by line against System_Design_Specification.md.
6. Keep the Tailwind classes readable and grouped logically on the element, so they are easy to find and edit.

**The three surfaces**

Build three views, all in the same SvelteKit app, all styled per DESIGN.md.

1. Participant surface, for phones. A person joins by entering a local display name only, no real identity, no login, no password, and the server gives them a participant id. They see the settlement, compose a property by selecting tiles, submit a claim, then see the claims they are eligible to vote on and cast their votes. Keep it one clear action at a time, large controls, plain language. If the full 3D is heavy on a phone, give a lighter representation for the claim and vote flow while keeping the same shared state, but keep it one responsive app.

2. Observer surface, for the facilitator's laptop. It shows everything live, following the DESIGN.md observer dashboard section. The 3D favela with every claim and its live state, the list of connected participants, the running ledger of events, the record table of all claims with strength and scrutiny, and live vote tallies as they arrive. It is read only for the record. Its only two controls are reset the session and export the session data. It must never show how an individual voted, only tallies and outcomes. Critically, the observer does not set up, stage, or configure any initial situation. The session starts empty. Participants create every claim themselves. Any conflict must emerge only from what participants actually do, so the pilot is a genuine test and not a staged demonstration.

3. Institution surface, read only. A separate view showing the current record of all claims with their tiles, their recognised or disputed state, their strength, their scrutiny, and a running settlement indicator, with no control to change anything.

**What the prototype must do, end to end**

Follow the six steps of the specification, simplified only where a single session pilot requires it.

1. Register. A person joins with a local display name. Record a REGISTER event. Only people who have claimed can vote.
2. Compose and claim. The person selects one or more tiles to compose a property, then confirms the claim, which is public and visible to everyone. Record a CLAIM event.
3. Validate. The system computes the bordering claimants of each claim automatically from tile adjacency, with no manual setup. A person who borders a claim is shown it and can vote. For a single claim, the options are True, False, and I do not know. For competing claims over the same tiles, the parties to the conflict are excluded, and the surrounding neighbours choose one of the competing claims, or All untrue, or I do not know. Votes are private, never showing who voted how. Record a VOTE event storing the vote value for computation only.
4. Compute the outcome, using the exact rules in the specification. Single claim, recognised when True exceeds False, refuted when False exceeds True, unresolved on a tie, no knowledge when all abstain. Competing claims, the leading claim wins only if it strictly exceeds both the next claim and the All untrue count, otherwise the tiles return to claimable. Compute strength, True over the number of bordering claimants, and scrutiny, claimed border tiles over possible border tiles. Record a COMPUTE event.
5. Update the record and keep contestation open, following the tile state machine, unclaimed, pending, recognised, in conflict, reclaimable, flagged. Recognised claims keep denials visible. Refused, tied, or unresolved claims return tiles to claimable, and nothing is ever erased. Recurring conflicts are flagged. Record STATE and CONTEST events.
6. Institution view. Provide the read only verifiable record described above. Record an EXPORT action when it is opened.

**The 3D favela scene**

1. Build a small, believable Rio favela in Three.js, a cluster of simple stacked box buildings on a sloped hillside, informal, irregular, densely packed, not a regular grid. Ten to twenty buildings, some one storey, some two or three.
2. Divide the building surfaces into a grid of selectable tiles, the smallest claimable unit. Keep tiles reasonably large, roughly one per meaningful unit, a few dozen tiles total, not hundreds.
3. Make tiles clickable by raycasting. Selecting tiles composes a property. Colour tiles strictly by the DESIGN.md map state colours.
4. Allow orbit, pan, and zoom, simple and forgiving.
5. The 3D scene is the shared public record, running well on the laptop, with a lighter phone fallback if needed, consistent with DESIGN.md in both.

**The simulated ledger**

1. Implement the ledger as an append only array of events on the server, persisted to a JSON file. Every REGISTER, CLAIM, VOTE, COMPUTE, STATE, CONTEST, and EXPORT is appended and never modified or deleted.
2. Show the ledger live in the observer surface as a readable history, styled per DESIGN.md, without ever showing individual vote values in a way that identifies a voter, tallies only.
3. Do not implement real hashing, signatures, or consensus. Represent proofs and anonymity as simple server side bookkeeping, and show a short on screen note that the ledger is simulated and the real system would use cryptography.

**End of session output, required**

Every session produces two downloadable artifacts, triggered from the observer surface.

1. The raw event log, as a single JSON file, the complete append only record of everything that happened in that session, for verifiability and for the thesis appendix.
2. A generated analysis report for that session, described next. Generate the report from the event log so the two never disagree. Provide the report in two forms, a human readable summary and a structured data file, JSON and CSV, for making charts and tables.

**The report specification**

The report is the evidence for the thesis, so build it carefully and compute every measure automatically from the log.

1. Header. Session id, date, start and end time, duration, number of participants.

2. Scope statement, include this text near the top, unchanged. This report describes the behaviour of the procedure under a controlled small scale proxy test. It supports claims about the workability and clarity of the procedure at a small scale. It does not measure motivation, real recognition, institutional acceptance, or scalability to a full settlement.

3. Per claim records, one entry per claim. Claim id, claimant local id, the tiles claimed, the number of possible bordering tiles, the number of existing bordering claimants, the votes as tallies, the outcome, the strength, the scrutiny, whether it was contested, whether it went to conflict, the time from claim to closure, and the final state.

4. Session aggregates. Total claims, counts by outcome, recognised, refuted, tie, unresolved, no knowledge, pending, the distribution of strength across claims, the distribution of scrutiny, the number of conflicts and how they resolved, and the average time to closure.

5. Design behaviour measures, the findings. How often sparse borders occurred, meaning claims closing with scrutiny below a low threshold, how often I do not know votes appeared, how often a weak recognition occurred, how many claims never closed, and how many recurring conflicts arose.

6. Participation, anonymity safe. Per participant, the number of claims made, the number of votes cast, the number of abstentions, and the number of their own claims recognised. Never link a participant to how they voted on a specific claim.

7. Small group flag. Where the number of voters on a claim is so small that an aggregate result could reveal how an individual voted, flag that result, so the evidence does not itself break the anonymity principle.

**Constraints and honesty**

1. No real identity data, no real ownership data, all claims simulated on a fictional favela. Enforce that the system cannot capture a real claim.
2. No authentication, no accounts, no external services, no database, no cloud. Everything runs locally.
3. One command to install and one command to run. Print the local network URL on start so phones on the same network can join, and make clear which URL is the participant view and which is the observer view.
4. Keep the code structure small and clear, following the code rules above.

**Deliverables**

1. The full working SvelteKit prototype in the stack above, styled per DESIGN.md, with live multi phone shared state, the silent observer dashboard with only reset and export, and no staging of any initial situation.
2. A short README with the two commands to install and run, the two URLs, how participants join from phones, how the facilitator observes, and how to export the log and report at the end of a session.
3. A brief note listing which parts of the specification are implemented and which are simplified for the pilot.

Build it now as a single coherent application. Prioritise, in this order, a reliable live claim and vote loop across multiple phones with correct outcome computation, a complete session log and a correctly computed report, faithful DESIGN.md styling, and simple readable code. Do not add features beyond these.
