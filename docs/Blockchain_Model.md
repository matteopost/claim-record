**Blockchain Model for the Community Claim Record**

**A conceptual model of the record layer, based on the system specification.**

This document models how the record layer of the system could be realised on a blockchain. It is a conceptual architecture, meant to make the trust properties concrete and to test whether the design is feasible, not a build specification. Building it is technical work beyond this thesis. The contribution of the thesis remains the designed procedure and the design knowledge it yields. The blockchain is one way to satisfy the record layer's requirements, and the model states clearly what a ledger secures and what it does not.


**Part I. Why a ledger at all**

The record layer of the system has four requirements. The record must be tamper evident, so no one can silently alter it. Its history must be transparent and shared, so the past of every space is visible. It must have no single point of control, so no one actor owns the truth. And it must be independently verifiable, so an institution can trust it without being asked to take the community's word.

A blockchain provides these four properties. So, in part, do simpler append only transparency structures. The choice of a blockchain must therefore be justified rather than assumed, and this model returns to that question at the end. The honest starting point, supported by the literature, is that for property records the technical feasibility of a ledger is established, while the institutional and legal barriers dominate. A ledger secures the record. It does not by itself make the underlying claims true or make an institution accept them.


**Part II. Architecture overview**

The system separates into layers. People act through devices in the application layer. The protocol layer holds the rules of the procedure as executable logic. The ledger layer holds the immutable record. Two stores sit off the ledger, one for the heavy spatial data and one for private identity data, because neither belongs on a public chain.

```mermaid
flowchart TD
    subgraph People
        RES[Residents and neighbours, devices]
        INST[Institution, read only]
    end
    subgraph Application
        UI[Representation layer, map and voting interface]
    end
    subgraph Protocol
        SC[Smart contract logic, voting and state rules]
    end
    subgraph Ledger
        BC[Community governed ledger, public read]
    end
    subgraph OffChain
        SPATIAL[Spatial data store, LiDAR tiles]
        IDS[Identity store, private, off chain]
    end
    RES --> UI
    UI --> SC
    SC --> BC
    UI --> SPATIAL
    RES --> IDS
    INST --> BC
    BC --> INST
    SC --> SPATIAL
```

In words. Residents interact with a map and voting interface. The interface calls the protocol logic, which applies the rules and writes results to the ledger. The heavy spatial data and the private identity data are held off the ledger and referenced by pointer or proof. The institution reads and verifies the ledger but never writes to it.


**Part III. On chain and off chain**

Not everything belongs on the ledger. Size and privacy decide the split.

| Data | Location | Reason |
|------|----------|--------|
| Claim events, tile sets claimed | On chain | Public and small, must be tamper evident |
| Anonymous vote proofs and tallies | On chain | Must be verifiable, but the vote content is protected |
| Outcomes and record state changes | On chain | The record itself, must be permanent and public |
| Contestations and challenges | On chain | Must persist and remain visible |
| Hashes and pointers to spatial and identity data | On chain | Small anchors that let off chain data be verified |
| LiDAR spatial base and tile geometry | Off chain | Far too large for a ledger |
| Private identity data, any institutional identity | Off chain | Must never be exposed on a public chain |
| Vote secrets during an open vote | Off chain | Kept private until the vote resolves |

The rule is that the ledger holds the record and the proofs, and the heavy or private material stays off chain, anchored to the ledger by a hash so it can still be verified.


**Part IV. Transaction types**

Each operation in the six step procedure becomes a kind of ledger entry. This is how the procedure maps onto the chain.

| Transaction | Step | What it records |
|-------------|------|-----------------|
| REGISTER | Step 1 | Binds a pseudonymous key to a peer recognised presence, no institutional identity |
| CLAIM | Step 1 | Records a public claim, the pseudonym and the set of tiles |
| VOTE | Step 2 | Records an anonymous, eligibility proven vote, without revealing the voter |
| COMPUTE | Step 3 | The contract computes the outcome at closure from the recorded votes |
| STATE | Step 4 | Records the tile state transition that follows the outcome |
| CONTEST | Step 5 | Records a denial or challenge and reopens the claim |
| EXPORT | Step 6 | Produces a verifiable view for an institution and optionally binds institutional identity |

Every transaction is permanent. A claim, a rejection, a tie, and a conflict all remain on the ledger, which is what gives every space a visible history.


**Part V. Identity model**

Identity has three separate parts on the ledger, matching the three layer publicity principle.

```mermaid
flowchart LR
    KEY[Pseudonymous key, on chain handle] --> CLAIMID[Public claim, key plus tiles]
    PERSON[Real resident] -. peer recognition, social, off chain .-> KEY
    KEY -. zero knowledge, decoupled .-> VOTE[Anonymous vote]
    KEY --> CRED[Institutional credential bound only at export]
    CRED --> CPF[CPF or institutional id, off chain, optional]
```

In words. On the ledger a person is a pseudonymous key. Their claim is public and tied to that key. The link between the key and the real person is not on the chain, it is the social fact that neighbours recognise who lives there, which keeps legitimacy peer recognised rather than issued by an authority. The person's votes are cryptographically decoupled from their key, so no one can link a vote to a claimant. Institutional identity, such as CPF, is bound only at export, and it is held off chain. This uses the logic of self sovereign identity, where a person controls their own verifiable credentials and reveals them only when they choose.


**Part VI. Anonymous voting on a transparent ledger**

This is the hardest part of the model, because four requirements pull against each other. A vote must be anonymous, so no neighbour can see how another voted. It must be verifiable, so the tally is provably correct. It must be eligible only, so only bordering claimants can vote. And it must be one per voter, so no one votes twice. Doing all four on a public ledger is the core technical challenge.

The mechanism has three conceptual pieces.

1. An eligibility proof. When a person claims, they receive a credential that proves they are a bordering claimant of a given claim, without naming them. To vote, they present a proof that they hold a valid eligibility credential for that claim.

2. A nullifier. Each vote carries a one time marker derived from the voter's secret and the specific claim, which the ledger checks has not been used before. This prevents a second vote from the same voter, without revealing who they are.

3. A protected vote value. The vote itself, True, False, White, or a choice among claims, is committed or encrypted so it can be counted in aggregate but not traced to a voter.

```mermaid
sequenceDiagram
    participant V as Voter, eligible neighbour
    participant P as Protocol logic
    participant L as Ledger
    V->>P: proof of eligibility, no identity
    V->>P: nullifier, one time marker
    V->>P: protected vote value
    P->>L: check nullifier unused, record vote
    L-->>P: vote accepted
    Note over P,L: at closure the tally is computed and proven,<br/>no individual vote is revealed
    P->>L: record outcome with strength and scrutiny
```

The cryptographic families that make this possible are anonymous credentials, ring signatures, and zero knowledge proofs. This model names them to show the design is achievable in principle. Implementing them correctly is real cryptographic engineering and is future technical work, not part of this thesis.

One honest limit carries over from the earlier design. Cryptography hides who cast a vote, but at very small numbers of voters the aggregate result can still reveal how the few voters voted. Anonymity here is cryptographically strong and statistically weak when the border is sparse, which is another reason a thinly judged claim is fragile.


**Part VII. Smart contract logic**

The rules of the procedure run as deterministic logic on the ledger, so no one can alter an outcome after the fact. The decision functions from the specification become the contract. In plain terms the contract does the following at closure of a claim.

1. It confirms the vote is closed, meaning all existing bordering claimants have voted, or the waiting period has passed.
2. For a single claim it compares confirmations and denials and applies the rule that the claim is recognised when confirmations exceed denials, refuted when denials exceed confirmations, and unresolved on a tie or when no one had knowledge.
3. For competing claims it excludes the parties, compares the votes for each claim against each other and against the all untrue count, and recognises a clear leader or else returns the tiles to claimable.
4. It records the strength, the confirmations over the bordering claimants, and the scrutiny, the claimed borders over the possible borders.
5. It writes the resulting tile state transition and, if the conflict recurs, sets the flag for external resolution.

Because this logic is on the ledger and public, the community and any institution can see that the outcome follows the rules and was not manipulated. The rules deciding recognition are themselves transparent and fixed, which is part of what makes the record trustworthy.


**Part VIII. Governance and consensus**

A blockchain needs a set of participants who agree on what the ledger says. Who they are decides who controls the record, so this is where the principle that the community holds the record becomes concrete, and where the risk of capture returns.

```mermaid
flowchart TD
    subgraph Community
        N1[Community node]
        N2[Community node]
        N3[Community node]
    end
    N1 --- N2
    N2 --- N3
    N3 --- N1
    PUBLIC[Anyone can read the ledger] --> N1
    INST[Institution, read and verify only, no node] --> N2
    Note[Community nodes agree the record. Institution has no write role.]
```

The model uses a community governed ledger. The community runs the participants that agree the record, which is what gives it write control. The ledger is publicly readable, which gives transparency. The institution can read and verify but holds no participant role, which is the formal meaning of verifiable integrity without ownership.

This raises the same hard question as the residents' association did earlier. Who in the community runs the nodes, and can that set be captured or coerced. A community governed ledger moves the trust from a central authority to a set of community participants, but it does not eliminate the question of who those participants are. This is an open governance problem, not a solved one.

A note on cost and energy. The heavy, energy intensive consensus of public cryptocurrencies is inappropriate here, for a low resource community and for an instrument meant to serve vulnerable residents. A community governed ledger uses a light consensus among known participants rather than energy intensive mining, which is faster, cheaper, and appropriate to the setting.


**Part IX. Institutional interface**

The institution reads the record without the power to change it. It runs a light client that requests a view of a claim and verifies that view against the ledger using a compact proof, without needing the whole chain.

```mermaid
sequenceDiagram
    participant I as Institution
    participant L as Community ledger
    I->>L: request view of claim c
    L-->>I: view, tiles, local id, strength, scrutiny, disputes, settlement level, history hash
    I->>L: request proof that the view matches the ledger
    L-->>I: compact inclusion proof
    Note over I: institution verifies integrity,<br/>reads the graded settlement level,<br/>cannot alter anything
```

The institution receives the view defined in step six, verifies its integrity, and reads the graded settlement level rather than a false binary. If the claimant has bound institutional identity at export, the institution can check that credential. The institution never writes. What legal weight the institution then gives the record is outside the system and depends on Brazilian frameworks, which is why step six is scoped to readiness for recognition.


**Part X. End to end lifecycle on the ledger**

The whole life of a claim, on the chain, in one sequence.

```mermaid
sequenceDiagram
    participant R as Resident
    participant Nb as Bordering neighbours
    participant SC as Protocol logic
    participant L as Ledger
    participant I as Institution
    R->>L: REGISTER, pseudonymous key
    R->>L: CLAIM, tiles, public
    Nb->>SC: VOTE, anonymous, eligibility proven
    SC->>L: record votes, check nullifiers
    SC->>SC: COMPUTE outcome at closure
    SC->>L: STATE, tile becomes recognised, refuted, or reclaimable
    Note over L: strength and scrutiny recorded, history permanent
    Nb->>L: CONTEST, later challenge reopens if it arrives
    R->>L: EXPORT, produce verifiable view, optional CPF binding
    I->>L: read and verify view, no write
```


**Part XI. Why a blockchain, and its honest limits**

What the ledger does. It makes the record tamper evident, so it cannot be silently altered. It makes the history transparent, so every space has a visible past. It removes a single point of control, so no one actor owns the truth. It makes the record independently verifiable, so an institution can trust it without trusting a single party. And it lets the community hold write control while the institution only reads.

What the ledger does not do, and the thesis must say so. It does not make a claim true. A false claim recorded on a ledger is a permanent false record, so the integrity of the ledger is only as good as the recognition that feeds it. It does not create legitimacy. Legitimacy still comes from peer recognition, not from the chain. It does not secure institutional acceptance. The literature is clear that for property the institutional and legal barriers dominate the technical ones, so the ledger does not deliver recognition by an institution, only readiness for it. It does not fix small number anonymity. And it adds complexity that a resident should never have to see, which places a real burden on the representation layer to hide the machinery entirely.

Whether a full blockchain is even required is a fair question. The four properties the record needs could be partly met by a simpler public, append only, auditable log with fewer moving parts. A blockchain is justified here mainly by the need for no single point of control and for community held write authority across many independent participants. If those two are not essential in a given deployment, a lighter structure may serve better. The thesis should weigh this rather than assume the ledger, because assuming the technology rather than justifying it is exactly the reasoning an examiner will challenge.


**Part XII. Open questions**

1. Who runs the community nodes, and how is that set protected from capture or coercion, given that governance of the ledger is where the community holds the record and where power concentrates.
2. Can the anonymous voting mechanism be built and audited within a realistic scope, and who bears the cost and the risk of getting the cryptography wrong for a vulnerable population.
3. Does the record need a full blockchain, or would a simpler transparency log meet the four properties with less complexity and less burden on residents.
4. What exactly must the exported view contain for a Rio institution to read it, which is the same step six grounding gap, now expressed as the schema of the exported record.
5. How is any off chain identity data protected, since even off chain a record of who registered and who claimed could expose residents if the store is seized.
6. Is a graded settlement level compatible with how an institution records tenure, or does the institution require a binary state that the ledger cannot honestly provide.
