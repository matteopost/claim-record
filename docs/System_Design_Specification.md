**System Design Specification**

**A community claim record for informal settlements. Full procedure, formal model, voting logic, and outcomes.**

This document defines the system top down and in full. It records every fixed decision, gives a formal mathematical model of the spatial base and the voting, sets out all six steps of a claim's life, enumerates every voting outcome, and provides the tile state machine and the process flow. Steps one and two are settled in detail. Steps three and four follow directly from the voting logic and the state machine. Steps five and six are specified here for the first time, and the points where step six needs grounding in real institutional requirements are marked, because those cannot be invented and are scoped to readiness for recognition rather than to recognition itself.


**Part I. Foundations**

**1. Purpose and goal**

The system turns a resident's claim into a record that is legible and trustworthy beyond the community. The goal is to assign every occupied space to someone, so that property records can be filled in for a whole settlement from the bottom up. A space is never left in permanent limbo. It is either recognised as belonging to a claimant or returned to being claimable so the process can run again.

**2. System layers, top down**

1. Record layer. Holds outcomes, tamper evident and community controlled, written to an open ledger so the full history of every space is visible.
2. Claim layer. Where a resident asserts a claim by composing tiles into a property.
3. Representation layer. The interface that makes claims, votes, and the record legible to residents and readable to institutions.
4. Validation layer. Where bordering neighbours vote.
5. Spatial layer. The undelimited built volume from the lab's terrestrial LiDAR scan, divided into tiles, carrying no ownership boundaries.

**3. Actors**

1. Resident, the claimant.
2. Bordering neighbours, the claimants whose property borders a claim and who therefore have standing to vote on it.
3. Residents' association, no role in the current design, kept in mind. The collective tenure model of the Termo Territorial Coletivo and Catalytic Communities is noted as a possible framing and institutional bridge, not as a voting mechanism.
4. Institution, the prefeitura and the municipal planning body, the eventual reader of the record.
5. The lab, provider of the spatial base.


**4. Formal model and notation**

This section defines the objects the rest of the specification refers to.

**4.1 Spatial model**

The settlement is a finite set of tiles.

$$S = \{ t_1, t_2, \dots, t_m \}$$

A claim is a non empty set of tiles held by one person.

$$c \subseteq S, \quad c \neq \varnothing$$

Adjacency between tiles is a symmetric relation, where two tiles are adjacent if they share a physical edge or face.

$$\mathrm{adj}(t_i, t_j) \in \{\text{true}, \text{false}\}, \quad \mathrm{adj}(t_i,t_j) = \mathrm{adj}(t_j,t_i)$$

The border of a claim is the set of tiles that are not in the claim but are adjacent to a tile that is.

$$\mathrm{Border}(c) = \{\, t \in S \setminus c : \exists\, t' \in c,\ \mathrm{adj}(t, t') \,\}$$

In words. The border is the ring of tiles immediately surrounding the property, inside and out, wherever the property meets space it does not claim.

**4.2 Claims over a tile, and conflict**

The set of claims covering a tile is written as follows.

$$\mathrm{Claims}(t) = \{\, c : t \in c \,\}$$

Two claims conflict when they share at least one tile.

$$c_a \ \text{conflicts with}\ c_b \iff c_a \cap c_b \neq \varnothing$$

The number of claims over a contested region is K. When K equals one, the space carries a single claim and the system runs confirmation. When K is two or more, the space is contested and the system runs conflict resolution.

$$K = \lvert \mathrm{Claims}(t) \rvert$$

**4.3 Bordering claimants and standing**

A bordering claim is a claim, other than c, that owns at least one tile in the border of c.

$$B(c) = \{\, c' \neq c : c' \cap \mathrm{Border}(c) \neq \varnothing \,\}$$

The number of existing bordering claimants, N, is the number of distinct people who hold those bordering claims. Only these people have standing to vote on c. An unclaimed border tile has no claimant and is therefore not counted in N.

$$N(c) = \bigl\lvert \{\, \mathrm{claimant}(c') : c' \in B(c) \,\} \bigr\rvert$$

The number of physically possible bordering tiles, P, is the size of the border regardless of whether those tiles have been claimed. It is used to measure how densely the border is populated.

$$P(c) = \lvert \mathrm{Border}(c) \rvert$$

**4.4 Two derived measures**

Strength is the share of bordering claimants who actively confirmed the claim. Sparsity, or scrutiny, is the share of possible border tiles that were actually claimed by someone.

$$\sigma(c) = \frac{T}{N(c)} \in [0,1], \qquad \rho(c) = \frac{N(c)}{P(c)} \in [0,1]$$

In words. A high $\sigma$ means most neighbours with standing confirmed the claim. A high $\rho$ means the border was densely claimed, so many people could scrutinise the claim. A claim with high $\sigma$ but low $\rho$ was strongly confirmed by very few people, and is flagged as low scrutiny.


**5. Governing principles**

1. Everything is claimed and everything is voted. The whole property, border tiles and interior tiles, is subject to the vote as one claim.
2. Standing to vote is earned by claiming. A person may vote on c only if they hold a claim in $B(c)$. The neighbour set is derived from the claims themselves, with no external register.
3. Identity is split. Registration establishes a real present person and is separate from voting. A local recognisable identity is used to participate. Institutional identity, such as CPF, is attached only when the record goes outward. Biometric identification at entry is not adopted and is flagged as an unresolved ethical concern.
4. Three layer publicity. Position is public and self declared. Legitimacy is public and peer recognised. The vote on a specific claim is private and anonymous.
5. Claims are public, votes are private. Claims and their authors are fully visible. Individual votes are never visible. Only aggregate results and the derived measures are shown.
6. The record keeps memory. The full history of every space is written to the open ledger and persists, including after a space returns to being claimable.
7. The community holds the record. When community and institution conflict over control, the community holds the record and the institution receives verifiable integrity without ownership.


**Part II. The procedure, six steps**

The life of a claim runs through six steps. Steps one and two are the resident and the community. Steps three and four are the system. Steps five and six are time and the institution.

**Step 1. A claim is opened on a spatial basis**

This is phase one, registration and claim, in four moves.

1. Register. The person enters the system to establish they are a real, present resident. What identity is captured is subject to principle 5.3, and biometric identification is not adopted.
2. Compose. The person selects tiles on the undelimited base to define the property. The base carries no boundaries, so the person, not the system, defines the claim: $c \subseteq S$.
3. Sign. The person signs the claim as true. Claiming is public, so the claimant is visible.
4. Gain standing. Having claimed, the person now waits for the vote on their own claim and may vote on the claims of their neighbours.

**Step 2. Bordering neighbours validate it**

**2.1 Who votes.** The bordering claimants vote, meaning the holders of claims in $B(c)$. The property is voted as a whole, so each bordering claimant casts one vote on the whole claim. The interior of the property is judged by the same bordering claimants as part of the whole claim, on their knowledge of whose home it is, which the record treats as weaker than knowledge of the shared border. In a conflict, the parties to the conflict are excluded and only surrounding neighbours vote.

**2.2 Vote states.**

| Mode | Response | Meaning | Effect |
|------|----------|---------|--------|
| Confirmation, K equals 1 | True | The claim is valid | Counts toward recognition |
| Confirmation, K equals 1 | False | The claim is not valid | Counts toward denial, persists on the record |
| Confirmation, K equals 1 | White | The neighbour has no knowledge to judge | Not a denial, lowers strength, signals uncertainty |
| Confirmation, K equals 1 | Silence | The neighbour did not vote | Non participation, delays closure, distinct from White |
| Conflict, K of 2 or more | A specific claim | The neighbour recognises that claimant | Counts toward that claim |
| Conflict, K of 2 or more | All untrue | The neighbour recognises none | Active rejection of all, signals the true occupant is outside the claims |
| Conflict, K of 2 or more | White | No knowledge to judge | Lowers strength, signals uncertainty |
| Conflict, K of 2 or more | Silence | Did not vote | Non participation, delays closure |

**2.3 When voting opens and closes.** A claim is open to voting from creation, and voting accumulates. Voting closes when all existing bordering claimants have voted. Formally, at closure the counts of True, False, and White among the N bordering claimants sum to N.

$$T + F + W = N(c)$$

An unclaimed border tile is not counted in N and cannot freeze closure. If a bordering claimant never votes, a waiting period $\Delta$ closes the vote and records the non voter as non participation. This escape is proposed and not yet confirmed.

$$\mathrm{Closed}(c) \iff (T + F + W = N)\ \ \text{or}\ \ (\tau - \tau_{\text{created}} \geq \Delta)$$

**Step 3. The system computes an outcome**

At closure the system applies a decision function. This is step three, and it is fully formal.

**3.1 Confirmation, K equals one.** Compare True and False. White is neither.

$$R(c) = \begin{cases} \text{Recognised} & T > F \\[2pt] \text{Refuted} & F > T \\[2pt] \text{Unresolved, tie} & T = F > 0 \\[2pt] \text{No knowledge} & T = F = 0 \end{cases}$$

A recognised claim with $F > 0$ is recognised but contested, and the denials persist. The system also records the two measures $\sigma(c) = T/N$ and $\rho(c) = N/P$.

**3.2 Conflict, K of two or more.** The parties are excluded. Let the eligible surrounding voters number $N^\ast$. Let $v_j$ be the votes for claim $c_j$, let $U$ be the all untrue votes, and order the claim votes so that $v_{(1)} \geq v_{(2)} \geq \dots$

$$R(\{c_1,\dots,c_K\}) = \begin{cases} c_{(1)}\ \text{recognised, others refuted} & v_{(1)} > v_{(2)}\ \text{and}\ v_{(1)} > U \\[2pt] \text{All refuted} & U > v_{(1)} \\[2pt] \text{Unresolved} & v_{(1)} = v_{(2)}\ \text{or}\ v_{(1)} = U \\[2pt] \text{Unresolved, no support} & \text{no decisive vote} \end{cases}$$

The strength of a winning claim is $\sigma = v_{(1)} / N^\ast$.

**3.3 Recognition thresholds.** Recognition uses a simple majority of decisive votes, $T > F$. Two thresholds govern how a recognised claim is treated afterward and are parameters to be set with empirical and institutional input. A minimum strength $\sigma_{\min}$ below which a recognised claim is marked weak. A minimum scrutiny $\rho_{\min}$ below which a recognised claim is flagged low scrutiny. These parameters are not yet fixed.

**Step 4. The record changes its state**

The outcome of step three drives a state transition on the affected tiles. Each tile carries a state, and the transition function is deterministic.

$$\mathrm{state}(t) \in \{\, \text{Unclaimed}, \text{Pending}, \text{Recognised}, \text{InConflict}, \text{Reclaimable}, \text{Flagged} \,\}$$

| From | Trigger | To |
|------|---------|----|
| Unclaimed | A claim covers the tile | Pending |
| Pending | Second claim covers the tile | InConflict |
| Pending | Closure, $R = $ Recognised | Recognised |
| Pending | Closure, $R = $ Refuted or Tie | Reclaimable |
| Pending | Closure, $R = $ No knowledge | Flagged |
| InConflict | Closure, one claim wins | Recognised for the winner, Reclaimable for losers |
| InConflict | Closure, all refuted or tie | Reclaimable |
| Reclaimable | A new claim covers the tile | Pending |
| Reclaimable or Recognised | Recurring conflict on the tile | Flagged |

A recognised tile carries its claimant, its strength, its scrutiny, and any persistent denials. A reclaimable tile carries the recorded history of what happened before it was released. The reset rule and the recurring conflict flag are expressed by the transitions into Reclaimable and Flagged.

**Step 5. Contestation stays open where there is a dispute**

This step defines how recognition behaves over time, and it is specified here for the first time.

**5.1 Recognition is provisional, not sealed.** A recognised claim carries a contestation set, the denials and challenges attached to it.

$$X(c) = \{\, \text{denials and later challenges against } c \,\}$$

Recognition never closes permanently. A recognised claim can be reopened by a new eligible challenge, which is either a new bordering claimant lodging a denial, or a new overlapping claim that turns confirmation into conflict.

$$\text{Reopen}(c) \iff \exists\ \text{new } c'' \in B(c)\ \text{with a denial}\ \ \text{or}\ \ \exists\ \text{new } c''\ \text{with } c'' \cap c \neq \varnothing$$

**5.2 Stability as a graded measure.** Because recognition can always be reopened, the system does not offer a binary settled state. It offers a stability that grows with time, strength, and scrutiny, and falls with open disputes. Let $\theta(c)$ be the time since the last change to the claim or its contestation set, and let $\lvert X(c) \rvert$ be the number of open disputes. The settlement level is a composite indicator.

$$L(c) = f\bigl(\sigma(c),\ \rho(c),\ \theta(c),\ \lvert X(c) \rvert\bigr)$$

The function $f$ increases in strength, scrutiny, and stable time, and decreases in open disputes. Its exact form and weights require empirical and institutional grounding and are not fixed here.

**5.3 The tension this step creates.** Step five keeps contestation open, which serves the community value that recognition must remain challengeable. Step six, next, requires a record an institution can act on, which pulls toward closure. These two pull in opposite directions. The system does not resolve the tension by forcing closure. It resolves it by exposing the settlement level $L(c)$, so the institution acts on a graded confidence rather than on a false binary, while any claim remains reopenable by a genuine new challenge. Naming and bridging this tension is the intellectual core of the design, not a defect to be hidden.

**Step 6. The record becomes legible to the institution without transferring ownership**

This step defines the outward interface, and it is the step most in need of grounding that cannot be invented. It is therefore specified in structure and scoped to readiness for recognition.

**6.1 What the institution receives.** The institution reads a view of a claim, not the control of it.

$$V(c) = \bigl(\ \mathrm{tiles}(c),\ \text{claimant local id},\ \sigma(c),\ \rho(c),\ X(c),\ L(c),\ \text{history hash}\ \bigr)$$

**6.2 Read and verify, not write.** The record is community controlled. The institution is granted the capability to read and to verify integrity against the ledger, but not to alter the record.

$$\text{Institution holds}\ \mathrm{Verify}(R),\ \text{not}\ \mathrm{Write}(R)$$

This is the formal meaning of without transferring ownership. The community keeps write control. The institution gets a way to trust the record without owning it.

**6.3 Optional institutional identity.** During the community phase the claimant is bound only to a local identity. At export, and only then, the claimant may attach institutional identity.

$$I(c) = \text{CPF or institutional id},\quad I(c) = \varnothing\ \text{during the community phase}$$

**6.4 Legibility mapping.** For the institution to read the record, the view must map to whatever schema the institution requires, for example a parcel reference, a responsible party, a boundary geometry, and a date.

$$M : V(c) \longrightarrow \text{institutional schema}$$

The concrete content of that schema for Rio's prefeitura and registry, and the legal meaning of a community record under the Reurb framework and the collective tenure instruments, are not defined here because they require field and documentary grounding this specification does not have. Step six is therefore scoped to readiness for recognition. The system makes the record legible and verifiable and maps it toward an institutional schema. Whether an institution grants legal recognition is outside the system and depends on Brazilian legal frameworks, and is future work.


**Part III. Voting outcomes, all cases**

**3.A Confirmation outcomes, K equals one**

| Case | Condition | Outcome | Record action |
|------|-----------|---------|---------------|
| 1 | $T > F,\ F = 0$ | Recognised, clean | Written to record, strength $T/N$ |
| 2 | $T > F,\ F > 0$ | Recognised, contested | Written, denials persist and stay visible |
| 3 | $F > T$ | Refuted | Tiles return to claimable, refusal recorded |
| 4 | $T = F > 0$ | Tie, unresolved | Tiles return to claimable, tie recorded, no second round |
| 5 | $T = F = 0$ | No community knowledge | Not recognised, flagged for external resolution |
| 6 | $N = 0$ | Pending | Waits until a neighbour claims and gains standing |

Worked examples, matching the strength reading.

| N | True | False | White | Outcome | Strength |
|---|------|-------|-------|---------|----------|
| 3 | 3 | 0 | 0 | Recognised, clean | 3 of 3, strong |
| 5 | 4 | 1 | 0 | Recognised, contested | 4 of 5 |
| 5 | 3 | 2 | 0 | Recognised, weak, contested | 3 of 5, low |
| 5 | 2 | 3 | 0 | Refuted | denied |
| 4 | 2 | 2 | 0 | Tie, reclaimable | unresolved |
| 5 | 0 | 5 | 0 | Unanimous refusal, reclaimable, recorded | denied |
| 2 | 2 | 0 | 0 | Recognised | 2 of 2, strong ratio, thin, low scrutiny |
| 5 | 2 | 1 | 2 | Recognised, weak, high uncertainty | 2 of 5 |

**3.B Conflict outcomes, K of two or more**

| Case | Condition | Outcome | Record action |
|------|-----------|---------|---------------|
| 1 | $v_{(1)} > v_{(2)}$ and $v_{(1)} > U$ | Leading claim recognised, others refuted | Winner written, losing tiles resolved to winner |
| 2 | $U > v_{(1)}$ | All refuted | Tiles return to claimable, recorded |
| 3 | $v_{(1)} = v_{(2)}$ or $v_{(1)} = U$ | Unresolved | Tiles return to claimable, recorded |
| 4 | No decisive support | Unresolved | Tiles return to claimable, recorded, flagged |

Worked example, two claims C1 and C2, surrounding neighbours voting.

| N* | C1 | C2 | All untrue | White | Outcome |
|----|----|----|-----------|-------|---------|
| 5 | 3 | 1 | 0 | 1 | C1 recognised, C2 refuted |
| 5 | 2 | 2 | 1 | 0 | Tie, reclaimable |
| 5 | 1 | 1 | 3 | 0 | All untrue, both refuted, reclaimable |
| 4 | 1 | 1 | 0 | 2 | Unresolved, reclaimable, flagged |

**3.C Reset, memory, and recurring conflict**

1. A refuted claim, a tie, or an unresolved conflict returns the affected tiles to claimable, preserving the goal of assigning every space.
2. The event is written to the open ledger and is never erased, so the past of every tile stays visible.
3. If the same tile produces a tie or an unresolved conflict repeatedly, the system does not loop. The repeated, documented conflict is flagged and handed to resolution outside the system. The system marks where human judgement is needed rather than forcing a resolution it has no basis for.


**Part IV. Process flow**

```mermaid
flowchart TD
    A[Register, phase one] --> B[Compose property from tiles]
    B --> C[Sign the claim, claim is public]
    C --> D{How many claims on the space, K}
    D -->|K equals 1| E[Bordering neighbours vote True, False, White]
    D -->|K two or more| F[Parties excluded, surrounding neighbours choose a claim or all untrue]
    E --> G{Compute outcome at closure, compare True and False}
    G -->|True over False| H[Recognised, denials persist if any]
    G -->|False over True| I[Refuted]
    G -->|Tie| J[Unresolved]
    G -->|All White| K[No community knowledge]
    F --> L{Compute conflict outcome}
    L -->|One claim leads| M[That claim recognised, others refuted]
    L -->|All untrue leads| N[All refuted]
    L -->|Tie or no support| O[Unresolved]
    H --> P[Record state updated, written to ledger with strength and scrutiny]
    M --> P
    P --> V[Contestation stays open, settlement level grows over time]
    V --> W[Record made legible and verifiable to institution, no ownership transfer]
    I --> Q[Tile returns to claimable, event recorded]
    J --> Q
    N --> Q
    O --> Q
    K --> R[Flagged for external resolution]
    Q --> X{Same conflict recurring}
    X -->|Yes| R
    X -->|No| Y[Tile available to be claimed again]
```

Textual version.

1. A person registers, composes a property from tiles, and signs a public claim, step one.
2. The system checks K, the number of claims on the space.
3. If K is one, bordering neighbours vote True, False, or White, step two. At closure the system compares True and False, step three. True over False recognises the claim, with denials persisting. False over True refutes it. A tie is unresolved. All White is no community knowledge.
4. If K is two or more, the parties are excluded and surrounding neighbours choose a claim or reject all, step two. The system computes the conflict outcome, step three.
5. A recognised claim updates the record state and is written to the ledger with its strength and scrutiny, step four. Contestation stays open and the settlement level grows over time, step five. The record is made legible and verifiable to an institution without transferring ownership, step six.
6. A refuted, tied, or unresolved claim returns the tile to claimable with the event recorded. A recurring conflict is flagged for external resolution. Otherwise the tile becomes claimable again.


**Part V. Mathematical summary**

For quick reference, the model in one place.

1. Tiles and claims. $S = \{t_1,\dots,t_m\}$, a claim $c \subseteq S$, adjacency $\mathrm{adj}(t_i,t_j)$.
2. Border. $\mathrm{Border}(c) = \{ t \in S \setminus c : \exists\, t' \in c,\ \mathrm{adj}(t,t') \}$, with $P(c) = \lvert \mathrm{Border}(c) \rvert$.
3. Bordering claimants. $B(c) = \{ c' \neq c : c' \cap \mathrm{Border}(c) \neq \varnothing \}$, with $N(c) = \lvert \{ \mathrm{claimant}(c') : c' \in B(c) \} \rvert$.
4. Conflict count. $K = \lvert \mathrm{Claims}(t) \rvert$.
5. Closure. $\mathrm{Closed}(c) \iff (T+F+W = N)$ or $(\tau - \tau_{\text{created}} \geq \Delta)$.
6. Confirmation outcome. Recognised if $T > F$, refuted if $F > T$, unresolved if $T = F > 0$, no knowledge if $T = F = 0$.
7. Conflict outcome. Winner if $v_{(1)} > v_{(2)}$ and $v_{(1)} > U$, all refuted if $U > v_{(1)}$, unresolved otherwise.
8. Strength and scrutiny. $\sigma(c) = T / N(c)$, $\rho(c) = N(c) / P(c)$.
9. Settlement level. $L(c) = f(\sigma, \rho, \theta, \lvert X \rvert)$, increasing in $\sigma, \rho, \theta$ and decreasing in open disputes.
10. Institutional interface. Institution holds $\mathrm{Verify}(R)$, not $\mathrm{Write}(R)$, and reads $V(c)$ mapped by $M$ to an institutional schema.

Parameters still to be set with empirical or institutional input: the waiting period $\Delta$, the minimum strength $\sigma_{\min}$, the minimum scrutiny $\rho_{\min}$, and the form and weights of the settlement function $f$.


**Part VI. Open problems, carried forward**

1. Cheap closure in sparse borders. Because empty tiles are excluded from $N$, a claim in a sparse border can close with few voters and low scrutiny. First problem to tackle. Any fix that widens the voter set beyond bordering claimants weakens the standing principle and must be traded consciously.
2. The silent neighbour and closure. The waiting period escape $\Delta$ is proposed but not confirmed, and the value of $\Delta$ is unset.
3. Internal subdivision and the invisible interior. The unit of claim is the exterior volume, but real neighbours are often internal and invisible to the scan, making $N$, $\rho$, and interior recognition uncertain wherever subdivision is internal, and weakening the defence against collusion on internal boundaries.
4. Entry identity. What identity is captured at registration is undecided, and biometric identification is flagged as an ethical concern to resolve by removal rather than leave as an option.
5. Interior knowledge weakness. A bordering neighbour certifies the whole property including interiors they may not fully know, especially in stacked buildings.
6. External resolution and authority. Handing recurring conflicts outside the system reintroduces an external authority, in tension with the bottom up principle, and in Rio that authority may be the very actor the system routes around.
7. Step six grounding. The institutional schema, the legal meaning of the record under Brazilian frameworks, and what an institution actually accepts are undefined and require field grounding. Step six is scoped to readiness for recognition until then.
8. The step five and six tension. Open contestation versus institutional settlement is bridged by the settlement level $L(c)$, but the form of $L$ and whether an institution accepts a graded rather than binary record are unresolved and are the intellectual core to develop.
