<script>
  // The participant surface, for phones.
  //
  // One clear action at a time: join with a name, compose a claim by
  // tapping tiles, sign it, then vote on the neighbouring claims you
  // are eligible for. Votes are private: nothing here ever shows how
  // anyone else voted, only your own pending actions.

  import { onMount } from 'svelte';
  import { session, connectLiveUpdates, postAction } from '$lib/client/live-session.js';
  import FavelaScene from '$lib/components/FavelaScene.svelte';
  import { getBlock } from '$lib/blocks.js';

  // The block currently loaded. The geometry ships with the bundle and
  // is looked up by id — the polled snapshot only carries the id.
  $: blockId = $session && $session.block ? $session.block.id : 'mare';
  $: blockGeom = getBlock(blockId);

  // Who I am on this phone. Stored locally so a page refresh does not
  // lose the participant id. This is device identity, not shared state.
  let me = null;

  let nameInput = '';
  let errorMessage = '';

  // Claim composing state.
  let composing = false;
  let selectedTiles = [];

  // Vote state: the value picked but not yet confirmed.
  let chosenVoteValue = null;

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
        return claim ? { kind: 'claim', targetId: request.targetId, tiles: claim.tiles, isDispute: false } : null;
      }

      const conflict = snapshot.conflicts.find((c) => c.id === request.targetId);
      if (!conflict) return null;

      const tiles = [...new Set(
        snapshot.claims
          .filter((c) => conflict.claimIds.includes(c.id))
          .flatMap((c) => c.tiles)
      )];

      return { kind: 'conflict', targetId: request.targetId, tiles: tiles, isDispute: true };
    })
    .filter(Boolean);

  // Every tile the user can act on, and the reverse lookup tile -> vote.
  $: votableTiles = [...new Set(votableTargets.flatMap((target) => target.tiles))];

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
    ? activeClaim.tiles
    : activeConflictClaims.length > 0
      ? [...new Set(activeConflictClaims.flatMap((claim) => claim.tiles))]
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


  async function join() {

    errorMessage = '';
    const result = await postAction('/api/join', { name: nameInput });

    if (result.error) {
      errorMessage = result.error;
      return;
    }

    // Stamp the session id onto my identity, so the reset guard above
    // can tell a real reset (session id changes) from the brief moment
    // after joining when the polled snapshot has not caught up yet.
    me = { ...result.participant, sessionId: snapshot.sessionId };
    localStorage.setItem('claim-record-me', JSON.stringify(me));

    // A brand new participant goes straight to composing their claim.
    composing = true;
  }


  function useParticipant(participant) {

    errorMessage = '';
    me = { ...participant, sessionId: snapshot.sessionId };
    localStorage.setItem('claim-record-me', JSON.stringify(me));
    composing = false;
    selectedTiles = [];
    chosenVoteValue = null;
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

    if (target) {
      chosenVoteValue = null;
      activeVoteTarget = target;
    }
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

    const result = await postAction('/api/vote', {
      participantId: me.id,
      targetType: activeVoteTarget.kind,
      targetId: activeVoteTarget.targetId,
      value: chosenVoteValue
    });

    if (result.error) {
      errorMessage = result.error;
      return;
    }

    // Vote cast. Close the panel and return to the map.
    chosenVoteValue = null;
    activeVoteTarget = null;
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

  <!-- Step 1: join with a display name only. No real identity. -->
  <main class="min-h-dvh flex items-center justify-center px-6">
    <div class="w-full max-w-[420px]">

      <p class="eyebrow">Community claim record</p>
      <div class="rule-mark mt-3"></div>

      <h1 class="text-display text-ink mt-8 leading-none">Join</h1>

      <p class="text-body text-ink-muted mt-4 max-w-[34ch]">
        Enter a display name for this session. No real identity is used or
        stored — everything is a simulation on a fictional neighbourhood.
      </p>

      <p class="eyebrow mt-10">Display name</p>
      <input id="name" class="input mt-2" bind:value={nameInput} maxlength="24"
        placeholder="For example, Maria" on:keydown={(e) => e.key === 'Enter' && join()} />

      {#if errorMessage}
        <p class="eyebrow eyebrow--accent mt-3">{errorMessage}</p>
      {/if}

      <button class="button-primary w-full mt-5" on:click={join} disabled={nameInput.trim() === ''}>
        Join the pilot
      </button>

      {#if snapshot.participants.length > 0}
        <div class="rule mt-8"></div>
        <p class="eyebrow mt-4">Test as someone already in</p>
        <div class="mt-3 flex flex-wrap gap-2">
          {#each snapshot.participants as participant}
            <button class="text-caption text-ink px-3 py-1.5 rounded-sm border border-border-soft transition-base hover:bg-white/60"
              on:click={() => useParticipant(participant)}>
              {participant.name}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </main>

{:else}

  <main class="min-h-dvh flex flex-col px-6 pt-6 pb-10 max-w-[540px] mx-auto">

    <!-- Editorial header -->
    <header class="flex items-center justify-between">
      <p class="eyebrow">Community claim record</p>
      <div class="flex items-center gap-3">
        <span class="text-caption text-ink">{me.name}</span>
        <button class="button-text text-caption text-ink-soft" on:click={switchPerson}>Switch</button>
      </div>
    </header>
    <div class="rule-mark mt-3"></div>

    <!-- The shared map, framed with breathing room around it. Tiles carry
         their DESIGN.md state colours; tapping a highlighted tile votes. -->
    <div class="panel mt-5 p-3">
      <div class="rounded-none overflow-hidden h-[40dvh] min-h-[260px] bg-off-white">
        {#key snapshot.block.id}
          <FavelaScene
            tiles={blockGeom.tiles}
            terrain={blockGeom.terrain}
            labelTiles={labelTiles}
            tileStates={snapshot.tileStates}
            selectedTiles={composing ? selectedTiles : []}
            highlightTiles={highlightTiles}
            selectable={true}
            on:tiletap={handleMapTap}
          />
        {/key}
      </div>
    </div>

    {#if errorMessage}
      <p class="eyebrow eyebrow--accent mt-4">{errorMessage}</p>
    {/if}

    <!-- One action at a time -->
    <div class="mt-8 grow">

      {#if composing}

        <!-- Step 2: compose and sign a claim -->
        <p class="eyebrow">Compose</p>
        <h2 class="text-title text-ink mt-2">Your property</h2>
        <p class="text-body text-ink-muted mt-3 max-w-[38ch]">
          Tap the tiles of the space you claim on the map. Each tile is
          labelled, like A1. Tap again to remove one.
        </p>

        {#if selectedTiles.length === 0}
          <p class="text-body text-ink-soft mt-6">No tiles selected yet.</p>
        {:else}
          <p class="eyebrow mt-6">{selectedTiles.length} tile{selectedTiles.length > 1 ? 's' : ''} selected</p>
          <div class="flex flex-wrap gap-2 mt-3">
            {#each selectedTiles as tileId}
              <button class="flex items-center gap-1.5 rounded-sm bg-accent-soft px-2.5 py-1.5 text-caption text-ink transition-base"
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
        {#if myClaims.length > 0}
          <button class="button-text w-full mt-4 text-ink-soft"
            on:click={() => { composing = false; selectedTiles = []; }}>
            Cancel
          </button>
        {/if}

      {:else if activeVoteTarget}

        <!-- Step 3: the vote for the tile the person tapped -->
        {#if activeClaim}
          <p class="eyebrow">{activeClaim.claimantName}’s claim</p>
          <h2 class="text-title text-ink mt-2">Is this their space?</h2>

          <div class="mt-7 border-t border-border-soft">
            {#each [['true','Confirm'],['false','Deny'],['white','Blank']] as [val, label]}
              <button class="w-full flex items-center justify-between py-4 border-b border-border-soft text-left transition-base"
                on:click={() => (chosenVoteValue = val)}>
                <span class="text-base {chosenVoteValue === val ? 'text-ink font-medium' : 'text-ink'}">{label}</span>
                <span class="w-[18px] h-[18px] rounded-full border-2 transition-base
                  {chosenVoteValue === val ? 'bg-black border-black' : 'border-ink-soft/50'}"></span>
              </button>
            {/each}
          </div>

        {:else if activeConflict}
          <p class="eyebrow eyebrow--accent">Disputed space</p>
          <h2 class="text-title text-ink mt-2">Whose space is this?</h2>

          <div class="mt-7 border-t border-border-soft">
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

        <button class="button-primary w-full mt-7" on:click={confirmVote} disabled={!chosenVoteValue}>
          Confirm my vote
        </button>
        <button class="button-text w-full mt-3 text-ink-soft" on:click={() => (activeVoteTarget = null)}>
          Back to the map
        </button>

      {:else}

        <!-- Browsing the map: prompt to vote, and my claims -->
        {#if votableTargets.length > 0}
          <p class="eyebrow eyebrow--accent">
            {votableTargets.length} space{votableTargets.length > 1 ? 's need' : ' needs'} your vote
          </p>
          <h2 class="text-title text-ink mt-2">Tap a highlighted tile</h2>
        {:else}
          <p class="eyebrow">Your record</p>
          <h2 class="text-title text-ink mt-2">Your claims</h2>
        {/if}

        {#if myClaims.length === 0}
          <p class="text-body text-ink-soft mt-4">You have not claimed a space yet.</p>
        {/if}

        <div class="mt-5 {myClaims.length > 0 ? 'border-t border-border-soft' : ''}">
          {#each myClaims as claim}
            <div class="flex items-center justify-between gap-3 py-3.5 border-b border-border-soft">
              <div>
                <p class="text-body text-ink">{tileLabels(claim.tiles)}</p>
                {#if claim.status === 'pending'}
                  <p class="eyebrow mt-1">{claim.votesCast} of {claim.borderingClaimants} neighbour votes in</p>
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

        {#if hasLiveClaim}
          <p class="text-caption text-ink-soft mt-6 max-w-[40ch]">
            You hold a claim. You can claim again only if a tile of yours is released.
          </p>
        {:else}
          <button class="button-primary w-full mt-7"
            on:click={() => { composing = true; selectedTiles = []; }}>
            {myClaims.length === 0 ? 'Claim your space' : 'Reclaim a space'}
          </button>
        {/if}

      {/if}
    </div>

    <div class="rule mt-8"></div>
    <p class="eyebrow mt-3">Simulated pilot · fictional neighbourhood · no real data · ledger simulated</p>
  </main>

{/if}
