<script>
  // The participant surface, for phones.
  //
  // One clear action at a time: join with a name, compose a claim by
  // tapping tiles, sign it, then vote on the neighbouring claims you
  // are eligible for. Votes are private: nothing here ever shows how
  // anyone else voted, only your own pending actions.

  import { onMount } from 'svelte';
  import { session, connection, connectLiveUpdates, postAction, setPollIdentity } from '$lib/client/live-session.js';
  import FavelaScene from '$lib/components/FavelaScene.svelte';
  import { getBlock } from '$lib/blocks.js';

  // The block currently loaded. The geometry ships with the bundle and
  // is looked up by id — the polled snapshot only carries the id.
  $: blockId = $session && $session.block ? $session.block.id : 'mare';
  $: blockGeom = getBlock(blockId);

  // Who I am on this phone. Stored locally so a page refresh does not
  // lose the participant id. This is device identity, not shared state.
  let me = null;

  let firstName = '';
  let lastName = '';
  let errorMessage = '';

  // Claim composing state.
  let composing = false;
  let selectedTiles = [];

  // After claiming, the phone has TWO pages: the state of MY property
  // ('mine') and the voting page for the neighbours ('vote').
  let phonePage = 'mine';

  // Vote state: the dispute value picked but not yet confirmed, and the
  // per-tile ballot of the claim vote currently open.
  let chosenVoteValue = null;
  let tileBallot = {};

  onMount(() => {
    connectLiveUpdates();

    const saved = localStorage.getItem('claim-record-me');
    if (saved) {
      try {
        const savedParticipant = JSON.parse(saved);

        if (savedParticipant && savedParticipant.id) {
          me = savedParticipant;
        } else {
          localStorage.removeItem('claim-record-me');
        }
      } catch (error) {
        localStorage.removeItem('claim-record-me');
      }
    }
  });

  $: snapshot = $session;

  // If the observer reset the session, fall back to the join screen.
  //
  // We detect a reset by the session id CHANGING, not by our id being
  // missing from the participant list. The list check would be wrong:
  // right after joining, the polled snapshot can still show the old,
  // shorter list for up to a second, and our fresh id would look
  // "missing" and get wiped, throwing us back to the join screen. The
  // session id only changes on a real reset, so this is the safe signal.
  $: if (snapshot && me && me.sessionId && snapshot.sessionId !== me.sessionId) {
    me = null;
    localStorage.removeItem('claim-record-me');
    composing = false;
    selectedTiles = [];
  }

  // Tag every poll with my id, so each poll doubles as a presence
  // heartbeat and the observer can show that my phone is still connected.
  $: setPollIdentity(me ? me.id : null);

  // My claims and my pending vote requests, straight from the snapshot.
  $: myClaims = snapshot && me
    ? snapshot.claims.filter((claim) => claim.claimantId === me.id)
    : [];

  // One property per person: while I hold a live claim I cannot open
  // another. Only after a claim of mine is released can I claim again.
  $: hasLiveClaim = myClaims.some(
    (claim) => ['pending', 'in-conflict', 'recognised'].includes(claim.status)
  );

  $: myRequests = snapshot && me
    ? (snapshot.voteRequests[me.id] || [])
    : [];

  // Turn each vote request into the tiles it covers, so a tap on the map
  // can open the right vote. A single claim carries its own tiles; a
  // dispute carries every tile of every claim caught in it.
  $: votableTargets = myRequests
    .map((request) => {

      if (request.kind === 'claim') {
        const claim = snapshot.claims.find((c) => c.id === request.targetId);
        return claim ? { kind: 'claim', targetId: request.targetId, tiles: claim.ballotTiles || claim.tiles, isDispute: false } : null;
      }

      const conflict = snapshot.conflicts.find((c) => c.id === request.targetId);
      if (!conflict) return null;

      // Only the CONTESTED tiles — the overlap — never whole properties.
      return { kind: 'conflict', targetId: request.targetId, tiles: conflict.tiles || [], isDispute: true };
    })
    .filter(Boolean);

  // Every tile the user can act on, and the reverse lookup tile -> vote.
  $: votableTiles = [...new Set(votableTargets.flatMap((target) => target.tiles))];

  // The tiles of CONFIRMATION votes only — they render blue on the map.
  // Dispute tiles keep their orange.
  $: claimVoteTiles = [...new Set(votableTargets
    .filter((target) => !target.isDispute)
    .flatMap((target) => target.tiles))];

  // The open ballot is complete when every open tile has a choice.
  $: ballotComplete = activeClaim
    ? (activeClaim.ballotTiles || activeClaim.tiles).every((tileId) => tileBallot[tileId])
    : false;

  $: tileToTarget = (() => {
    const lookup = {};
    for (const target of votableTargets) {
      for (const tileId of target.tiles) {
        lookup[tileId] = { kind: target.kind, targetId: target.targetId };
      }
    }
    return lookup;
  })();

  // Floating "Disputed" labels over the contested tiles the user can vote on.
  $: disputeLabels = votableTargets
    .filter((target) => target.isDispute)
    .flatMap((target) => target.tiles.map((tileId) => ({ tileId: tileId, text: 'Disputed' })));

  // The vote the user opened by TAPPING a tile. Voting is tile driven:
  // nothing pops up on its own, the person goes to the tile and taps it.
  let activeVoteTarget = null;

  $: activeClaim = activeVoteTarget && activeVoteTarget.kind === 'claim'
    ? snapshot.claims.find((claim) => claim.id === activeVoteTarget.targetId)
    : null;

  $: activeConflict = activeVoteTarget && activeVoteTarget.kind === 'conflict'
    ? snapshot.conflicts.find((conflict) => conflict.id === activeVoteTarget.targetId)
    : null;

  $: activeConflictClaims = activeConflict
    ? snapshot.claims.filter((claim) => activeConflict.claimIds.includes(claim.id))
    : [];

  // If the opened vote is no longer one I can vote on (it closed, or I just
  // voted), close the panel and return to the map.
  $: if (activeVoteTarget && !votableTargets.some(
        (target) => target.kind === activeVoteTarget.kind && target.targetId === activeVoteTarget.targetId)) {
    activeVoteTarget = null;
  }

  // The tiles of the vote currently open, for the map highlight.
  $: activeTiles = activeClaim
    ? (activeClaim.ballotTiles || activeClaim.tiles)
    : activeConflict
      ? (activeConflict.tiles || [])
      : [];

  // What the map highlights: while composing, nothing extra. Otherwise the
  // open vote's tiles, or if no vote is open, every tile I can vote on.
  $: highlightTiles = composing
    ? []
    : (activeVoteTarget ? activeTiles : votableTiles);

  // Show the "Disputed" labels only when browsing the map, not mid vote.
  $: mapLabels = composing || activeVoteTarget ? [] : disputeLabels;

  // Which tile-id labels the phone map shows. Composing shows every label,
  // because picking a tile needs its name; otherwise only the tiles that
  // concern this person — fifty labels would drown a phone screen.
  $: labelTiles = composing
    ? null
    : [...new Set([
        ...highlightTiles,
        ...selectedTiles,
        ...myClaims.filter((c) => ['pending', 'in-conflict', 'recognised'].includes(c.status)).flatMap((c) => c.tiles)
      ])];

  // Which tile states a person is allowed to claim: free space, released
  // space, a claim still being judged, or a disputed space. A tile that is
  // already recognised is settled for this session and cannot be claimed.
  const CLAIMABLE_STATES = ['unclaimed', 'reclaimable', 'pending', 'in-conflict'];

  // Warn when the selection contests someone else's standing claim.
  $: selectionContests = snapshot
    ? selectedTiles.some((tileId) =>
        ['pending', 'recognised', 'in-conflict'].includes(snapshot.tileStates[tileId]))
    : false;

  // Is there anything left to claim at all? When the whole block is
  // recognised, a late joiner has nothing to compose, and we say so
  // instead of leaving them tapping settled tiles.
  $: claimableExists = snapshot
    ? blockGeom.tiles.some((tile) => CLAIMABLE_STATES.includes(snapshot.tileStates[tile.id]))
    : true;


  async function join() {

    errorMessage = '';
    const fullName = (firstName.trim() + ' ' + lastName.trim()).replace(/\s+/g, ' ').trim();
    const result = await postAction('/api/join', { name: fullName });

    if (result.error) {
      errorMessage = result.error;
      return;
    }

    // Stamp the session id onto my identity, so the reset guard above
    // can tell a real reset (session id changes) from the brief moment
    // after joining when the polled snapshot has not caught up yet.
    me = { ...result.participant, sessionId: snapshot.sessionId };
    localStorage.setItem('claim-record-me', JSON.stringify(me));

    // A brand new participant goes straight to composing their claim; a
    // reconnecting one lands on their existing record, not a blank claim.
    composing = !result.reconnected;
    selectedTiles = [];
  }


  function switchPerson() {

    errorMessage = '';
    me = null;
    localStorage.removeItem('claim-record-me');
    composing = false;
    selectedTiles = [];
    chosenVoteValue = null;
  }


  // Every tap on the map comes here. What it means depends on the mode.
  function handleMapTap(event) {

    const tileId = event.detail.tileId;

    // Composing a claim: a tap adds or removes the tile from the selection,
    // but only tiles that are actually claimable. A recognised tile is
    // settled and a flagged tile is out for external resolution, so both
    // are locked.
    if (composing) {

      const state = snapshot.tileStates[tileId];

      if (!CLAIMABLE_STATES.includes(state)) {
        errorMessage = 'That space is already settled and cannot be claimed.';
        return;
      }

      errorMessage = '';

      if (selectedTiles.includes(tileId)) {
        selectedTiles = selectedTiles.filter((id) => id !== tileId);
      } else {
        selectedTiles = [...selectedTiles, tileId];
      }
      return;
    }

    // Browsing the map: a tap on a tile I can vote on opens that vote.
    // A tap on any other tile does nothing. We clear any earlier pick here,
    // so opening a vote always starts fresh, and nothing a background
    // refresh does can change the pick once it is open.
    const target = tileToTarget[tileId];

    if (target) openVote(target);
  }


  async function signClaim() {

    errorMessage = '';
    const result = await postAction('/api/claim', { participantId: me.id, tiles: selectedTiles });

    if (result.error) {
      errorMessage = result.error;
      return;
    }

    composing = false;
    selectedTiles = [];
  }


  async function confirmVote() {

    errorMessage = '';

    const payload = {
      participantId: me.id,
      targetType: activeVoteTarget.kind,
      targetId: activeVoteTarget.targetId
    };

    // A claim vote carries one choice PER TILE; a dispute vote is one choice.
    if (activeVoteTarget.kind === 'claim') {
      payload.values = tileBallot;
    } else {
      payload.value = chosenVoteValue;
    }

    const result = await postAction('/api/vote', payload);

    if (result.error) {
      errorMessage = result.error;
      return;
    }

    // Vote cast. Close the panel and return to the map.
    chosenVoteValue = null;
    tileBallot = {};
    activeVoteTarget = null;
  }


  // The open disputes my claims are caught in, for the property page.
  $: myDisputes = snapshot && me
    ? snapshot.conflicts.filter((conflict) => conflict.status === 'open'
        && conflict.claimIds.some((id) => myClaims.some((mine) => mine.id === id)))
    : [];

  function disputeOpponents(conflict) {
    return conflict.claimIds
      .map((id) => snapshot.claims.find((c) => c.id === id))
      .filter((c) => c && c.claimantId !== me.id)
      .map((c) => c.claimantName)
      .join(', ');
  }

  // Open a vote from the list or from a map tap: same path.
  function openVote(target) {
    chosenVoteValue = null;
    tileBallot = {};
    activeVoteTarget = { kind: target.kind, targetId: target.targetId };
  }

  // Dates read day/month/year everywhere in the interface.
  function dmy(isoDate) {
    return isoDate ? isoDate.slice(8, 10) + '/' + isoDate.slice(5, 7) + '/' + isoDate.slice(0, 4) : '';
  }

  // Plain language for a claim's status chip.
  function statusLabel(claim) {
    if (claim.status === 'pending') return 'Waiting for neighbours';
    if (claim.status === 'in-conflict') return 'In dispute';
    if (claim.status === 'recognised') return claim.contested ? 'Recognised, contested' : 'Recognised';
    if (claim.status === 'refuted') return 'Not recognised';
    if (claim.status === 'tie') return 'Tie, space released';
    if (claim.status === 'unresolved') return 'Unresolved, space released';
    if (claim.status === 'no-knowledge') return 'No community knowledge';
    return claim.status;
  }

  // The short tile id IS the human label in the Blender-block scheme.
  function tileLabels(tileIds) {
    return tileIds.join(', ');
  }

  // The identity colour of a claimant, for the dispute vote options.
  function participantColorOf(id) {
    if (!snapshot) return '#8A8A8A';
    const person = snapshot.participants.find((p) => p.id === id);
    return person ? person.color : '#8A8A8A';
  }
</script>


<svelte:head>
  <title>Community claim record</title>
</svelte:head>


{#if !snapshot}

  <!-- Connecting to the local server. -->
  <main class="min-h-dvh flex items-center justify-center">
    <p class="eyebrow">Connecting…</p>
  </main>

{:else if !me}

  <!-- Step 1: join with a name only. No real identity is used or stored.
       There is no roster here, for privacy: to come back after a drop, you
       simply type the same name and resume your own claims. -->
  <main class="min-h-dvh flex items-center justify-center px-5">
    <div class="w-full max-w-[420px]">

      <p class="eyebrow">Community claim record</p>
      <div class="rule-mark mt-3"></div>

      <h1 class="text-display text-ink mt-8 leading-none">Join</h1>

      <p class="text-body text-ink-muted mt-4 max-w-[36ch]">
        Enter your first and last name. If you were already in and lost
        connection, type the same name to come back to your claims.
        Everything is a simulation on a fictional neighbourhood.
      </p>

      <p class="eyebrow mt-8">First name</p>
      <input id="firstName" class="input mt-2" bind:value={firstName} maxlength="24"
        placeholder="Maria" on:keydown={(e) => e.key === 'Enter' && join()} />

      <p class="eyebrow mt-4">Last name</p>
      <input id="lastName" class="input mt-2" bind:value={lastName} maxlength="24"
        placeholder="Silva" on:keydown={(e) => e.key === 'Enter' && join()} />

      {#if errorMessage}
        <p class="eyebrow eyebrow--accent mt-4">{errorMessage}</p>
      {/if}

      <button class="button-primary w-full mt-6" on:click={join}
        disabled={firstName.trim() === '' || lastName.trim() === ''}>
        Join the pilot
      </button>
    </div>
  </main>

{:else}

  <main class="min-h-dvh flex flex-col px-4 pt-5 pb-10 max-w-[540px] mx-auto">

    <!-- Top bar: who you are, and whether the phone is connected. -->
    <header class="flex items-center justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <p class="eyebrow shrink-0">Community claim record</p>
        <span class="flex items-center gap-1 shrink-0">
          <span class="w-1.5 h-1.5 rounded-full {$connection === 'online' ? 'bg-[#4FAD6E]' : 'bg-accent'}"></span>
          {#if $connection !== 'online'}<span class="eyebrow eyebrow--accent">Reconnecting…</span>{/if}
        </span>
      </div>
      <div class="flex items-center gap-3 shrink-0">
        <span class="text-caption text-ink truncate max-w-[9rem]">{me.name}</span>
        <button class="button-text text-caption text-ink-soft" on:click={switchPerson}>Switch</button>
      </div>
    </header>
    <div class="rule-mark mt-3"></div>

    <!-- The two pages of the phone: MY PROPERTY and VOTING. Hidden while
         composing or while a vote is open, when one action fills the screen. -->
    {#if !composing && !activeVoteTarget}
      <div class="flex gap-6 mt-5 border-b border-border-soft">
        <button class="pb-2.5 text-caption transition-base {phonePage === 'mine' ? 'text-ink font-medium border-b-2 border-black -mb-px' : 'text-ink-soft'}"
          on:click={() => (phonePage = 'mine')}>
          My property
        </button>
        <button class="pb-2.5 text-caption transition-base {phonePage === 'vote' ? 'text-ink font-medium border-b-2 border-black -mb-px' : 'text-ink-soft'}"
          on:click={() => (phonePage = 'vote')}>
          Vote neighbours{votableTargets.length > 0 ? ' · ' + votableTargets.length : ''}
        </button>
      </div>
    {/if}

    <!-- Phase heading: a clear statement of what you are doing right now,
         with room to breathe above it, and the tiles in play named. -->
    <div class="mt-7">
      {#if composing}
        <p class="eyebrow">Compose</p>
        <h1 class="text-title text-ink mt-2">{myClaims.length === 0 ? 'Claim your space' : 'Reclaim a space'}</h1>
      {:else if activeClaim}
        <p class="eyebrow">Vote · {activeClaim.claimantName}</p>
        <h1 class="text-title text-ink mt-2">Vote each space</h1>
      {:else if activeConflict}
        <p class="eyebrow eyebrow--accent">Disputed · {activeTiles.join(' ')}</p>
        <h1 class="text-title text-ink mt-2">Whose space is this?</h1>
      {:else if phonePage === 'vote'}
        <p class="eyebrow {votableTargets.length > 0 ? 'eyebrow--accent' : ''}">{votableTargets.length} space{votableTargets.length === 1 ? '' : 's'} to vote on</p>
        <h1 class="text-title text-ink mt-2">Vote your neighbours</h1>
      {:else}
        <p class="eyebrow">Your record</p>
        <h1 class="text-title text-ink mt-2">My property</h1>
      {/if}
    </div>

    <!-- The shared map. Tiles carry their state colours; tapping a
         highlighted tile votes, tapping a free tile while composing picks it. -->
    <div class="panel mt-5 p-2.5">
      <div class="rounded-none overflow-hidden h-[38dvh] min-h-[240px] bg-off-white">
        {#key snapshot.block.id}
          <FavelaScene
            tiles={blockGeom.tiles}
            terrain={blockGeom.terrain}
            blockId={snapshot.block.id}
            labelTiles={labelTiles}
            tileStates={snapshot.tileStates}
            selectedTiles={composing ? selectedTiles : []}
            highlightTiles={highlightTiles}
            voteTiles={claimVoteTiles}
            selectable={true}
            on:tiletap={handleMapTap}
          />
        {/key}
      </div>
    </div>

    {#if errorMessage}
      <p class="eyebrow eyebrow--accent mt-4">{errorMessage}</p>
    {/if}

    <!-- The controls for the current phase -->
    <div class="mt-6 grow">

      {#if composing}

        {#if !claimableExists}
          <p class="text-body text-accent max-w-[40ch]">
            Every space is already recognised — there is nothing left to claim.
          </p>
        {:else}
          <p class="text-body text-ink-muted max-w-[38ch]">
            Tap the tiles of the space you claim on the map. A claim is one
            connected space; tap a tile again to remove it.
          </p>
        {/if}

        {#if selectedTiles.length > 0}
          <p class="eyebrow mt-6">{selectedTiles.length} tile{selectedTiles.length > 1 ? 's' : ''} selected</p>
          <div class="flex flex-wrap gap-2 mt-3">
            {#each selectedTiles as tileId}
              <button class="flex items-center gap-1.5 bg-accent-soft px-2.5 py-1.5 text-caption text-ink transition-base"
                on:click={() => (selectedTiles = selectedTiles.filter((id) => id !== tileId))}>
                <span class="font-semibold">{tileId}</span>
                <span class="text-ink-soft ml-0.5">✕</span>
              </button>
            {/each}
          </div>
        {/if}

        {#if selectionContests}
          <p class="text-caption text-accent mt-4 max-w-[40ch]">
            Part of this space is already claimed. Signing will contest that
            claim and start a dispute your neighbours must judge.
          </p>
        {/if}

        <button class="button-primary w-full mt-8" on:click={signClaim}
          disabled={selectedTiles.length === 0}>
          Sign this claim as true
        </button>
        <button class="button-text w-full mt-4 text-ink-soft"
          on:click={() => { composing = false; selectedTiles = []; errorMessage = ''; }}>
          {myClaims.length === 0 ? 'Not now' : 'Cancel'}
        </button>

      {:else if activeVoteTarget}

        <button class="button-text text-caption text-ink-soft" on:click={() => (activeVoteTarget = null)}>
          ← Back to the map
        </button>

        {#if activeClaim}
          <p class="text-body text-ink-muted mt-4 max-w-[40ch]">
            Say for each space whether it is {activeClaim.claimantName}’s.
            Blank if you are not sure.
          </p>
          <div class="mt-5 border-t border-border-soft">
            {#each (activeClaim.ballotTiles || activeClaim.tiles) as tileId}
              <div class="flex items-center justify-between gap-3 py-3.5 border-b border-border-soft">
                <span class="text-base text-ink font-medium w-10 shrink-0">{tileId}</span>
                <div class="flex gap-1.5">
                  {#each [['true','Confirm'],['false','Deny'],['white','Blank']] as [val, label]}
                    <button class="px-3 py-2 text-caption border transition-base
                      {tileBallot[tileId] === val
                        ? 'bg-black text-white border-black'
                        : 'text-ink border-border-medium hover:bg-black/[0.04]'}"
                      on:click={() => (tileBallot = { ...tileBallot, [tileId]: val })}>
                      {label}
                    </button>
                  {/each}
                </div>
              </div>
            {/each}
          </div>

        {:else if activeConflict}
          <p class="text-body text-ink-muted mt-4 max-w-[40ch]">
            Two or more people claim this space. Choose whose it is, or none of
            them. Vote blank if you are not sure.
          </p>
          <div class="mt-6 border-t border-border-soft">
            {#each activeConflictClaims as conflictClaim}
              <button class="w-full flex items-center justify-between py-4 border-b border-border-soft text-left transition-base"
                on:click={() => (chosenVoteValue = conflictClaim.id)}>
                <span class="text-base flex items-center gap-2.5 {chosenVoteValue === conflictClaim.id ? 'text-ink font-medium' : 'text-ink'}">
                  <span class="w-2.5 h-2.5 rounded-full" style="background: {participantColorOf(conflictClaim.claimantId)};"></span>
                  {conflictClaim.claimantName}
                </span>
                <span class="w-[18px] h-[18px] rounded-full border-2 transition-base
                  {chosenVoteValue === conflictClaim.id ? 'bg-black border-black' : 'border-ink-soft/50'}"></span>
              </button>
            {/each}
            {#each [['all-untrue','None of them'],['white','Blank']] as [val, label]}
              <button class="w-full flex items-center justify-between py-4 border-b border-border-soft text-left transition-base"
                on:click={() => (chosenVoteValue = val)}>
                <span class="text-base {chosenVoteValue === val ? 'text-ink font-medium' : 'text-ink'}">{label}</span>
                <span class="w-[18px] h-[18px] rounded-full border-2 transition-base
                  {chosenVoteValue === val ? 'bg-black border-black' : 'border-ink-soft/50'}"></span>
              </button>
            {/each}
          </div>
        {/if}

        <button class="button-primary w-full mt-7" on:click={confirmVote}
          disabled={activeClaim ? !ballotComplete : !chosenVoteValue}>
          {activeClaim ? 'Confirm my votes' : 'Confirm my vote'}
        </button>

      {:else if phonePage === 'vote'}

        <!-- THE VOTING PAGE: every neighbour's claim and dispute this
             person can vote on, as a tappable list. Tapping a blue or
             orange tile on the map opens the same votes. -->
        {#if votableTargets.length === 0}
          <p class="text-body text-ink-soft">Nothing needs your vote right now.</p>
        {:else}
          <div class="border-t border-border-soft">
            {#each votableTargets as target}
              <button class="w-full flex items-center justify-between gap-3 py-3.5 border-b border-border-soft text-left transition-base hover:bg-black/[0.02]"
                on:click={() => openVote(target)}>
                <div>
                  {#if target.isDispute}
                    <p class="text-body text-accent font-medium">Disputed space</p>
                  {:else}
                    <p class="text-body text-ink">{(snapshot.claims.find((c) => c.id === target.targetId) || {}).claimantName}’s claim</p>
                  {/if}
                  <p class="eyebrow mt-1 tabular-nums">{target.tiles.join(' ')}</p>
                </div>
                <span class="eyebrow {target.isDispute ? 'eyebrow--accent' : ''}">Vote →</span>
              </button>
            {/each}
          </div>
        {/if}

      {:else}

        <!-- MY PROPERTY: the state of my claims, my disputes, my title. -->
        {#if myClaims.length === 0}
          <p class="text-body text-ink-soft">You have not claimed a space yet.</p>
        {/if}

        <div class="{myClaims.length > 0 ? 'border-t border-border-soft' : ''}">
          {#each myClaims as claim}
            <div class="flex items-center justify-between gap-3 py-3.5 border-b border-border-soft">
              <div>
                <p class="text-body text-ink">{tileLabels(claim.tiles)}</p>
                {#if claim.status === 'pending'}
                  {#if claim.wonTiles.length > 0}
                    <p class="eyebrow mt-1">{claim.wonTiles.join(' ')} won in the dispute</p>
                  {/if}
                  {#if claim.borderingClaimants === 0}
                    <p class="eyebrow mt-1">Waiting for a neighbour to claim nearby</p>
                  {:else}
                    <p class="eyebrow mt-1">{claim.votesCast} of {claim.borderingClaimants} neighbours have voted</p>
                  {/if}
                {:else if claim.matricula}
                  <p class="eyebrow mt-1">Matrícula {claim.matricula.number}</p>
                  <p class="eyebrow mt-0.5">{dmy(claim.matricula.date)}</p>
                {/if}
              </div>
              <span class="eyebrow whitespace-nowrap
                {claim.status === 'recognised' ? 'eyebrow--ink' : ''}
                {claim.status === 'in-conflict' ? 'eyebrow--accent' : ''}">
                {statusLabel(claim)}
              </span>
            </div>
          {/each}
        </div>

        {#if myDisputes.length > 0}
          <p class="eyebrow eyebrow--accent mt-6">Your disputes</p>
          <div class="mt-2 border-t border-border-soft">
            {#each myDisputes as conflict}
              <div class="py-3.5 border-b border-border-soft">
                <p class="text-body text-ink">Disputed with {disputeOpponents(conflict)}</p>
                <p class="eyebrow mt-1 tabular-nums">Only {(conflict.tiles || []).join(' ')} is contested — the rest of your property is not in question</p>
                <p class="eyebrow mt-1">Your surrounding neighbours decide. You can keep voting on other claims meanwhile.</p>
              </div>
            {/each}
          </div>
        {/if}

        {#if hasLiveClaim}
          <p class="text-caption text-ink-soft mt-6 max-w-[40ch]">
            You hold a claim. You can claim again only if a tile of yours is released.
          </p>
        {:else}
          <button class="button-primary w-full mt-7"
            on:click={() => { composing = true; selectedTiles = []; errorMessage = ''; }}>
            {myClaims.length === 0 ? 'Claim your space' : 'Reclaim a space'}
          </button>
        {/if}

      {/if}
    </div>

    <div class="rule mt-8"></div>
    <p class="eyebrow mt-3">Simulated pilot · fictional neighbourhood · no real data · ledger simulated</p>
  </main>

{/if}
