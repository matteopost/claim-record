<script>
  // The observer surface, for the facilitator's laptop.
  //
  // A quiet control room: everything live at once, read only for the
  // record. Its ONLY two controls are reset the session and export the
  // session data. It stages nothing, and it never shows how an
  // individual voted — tallies and outcomes only.

  import { onMount } from 'svelte';
  import { session, connectLiveUpdates, postAction } from '$lib/client/live-session.js';
  import FavelaScene from '$lib/components/FavelaScene.svelte';
  import JoinQr from '$lib/components/JoinQr.svelte';
  import ExpandIcon from '$lib/components/ExpandIcon.svelte';
  import JSZip from 'jszip';
  import { renderFavelaAngles, startColours, claimedColours, resultsColours } from '$lib/client/report-render.js';
  import { buildReportHtml } from '$lib/client/report-html.js';
  import { getBlock, BLOCKS } from '$lib/blocks.js';

  onMount(() => {
    connectLiveUpdates();
  });

  // The join QR pop up the facilitator shows to the room.
  let showQr = false;

  // ---- Block chooser ----
  // The full Maré block or one of its four quadrant crops, picked by the
  // size of the group. Switching mid-session RESETS: the current session
  // is archived and everyone starts over, so it asks before doing it.
  let showBlockChooser = false;

  async function chooseBlock(blockId) {

    if (snapshot && blockId === snapshot.block.id) {
      showBlockChooser = false;
      return;
    }

    const inUse = snapshot && (snapshot.participants.length > 0 || snapshot.claims.length > 0);
    if (inUse && !confirm('Switching the block starts a fresh session. The current session is archived and every participant starts over. Continue?')) {
      return;
    }

    await postAction('/api/select-block', { blockId });
    inspectTile = null;
    focusTiles = null;
    showBlockChooser = false;
  }

  // A small top-down footprint preview of a block, from its building
  // bounds, shaded darker for taller buildings.
  function footprintRects(block) {
    const span = Math.max(block.terrain.width, block.terrain.depth);
    return block.buildings.map((b) => {
      const shade = Math.round(205 - Math.min(b.floors, 5) * 28);
      return {
        x: ((b.x - b.width / 2) / span + 0.5) * 100,
        y: ((b.z - b.depth / 2) / span + 0.5) * 100,
        w: (b.width / span) * 100,
        h: (b.depth / span) * 100,
        fill: 'rgb(' + shade + ',' + shade + ',' + (shade - 8) + ')'
      };
    });
  }

  // A rough guide for choosing by group size: two to five tiles per person.
  function suitsPeople(block) {
    const n = block.tiles.length;
    return Math.max(2, Math.round(n / 5)) + '–' + Math.floor(n / 2);
  }

  // The tile the facilitator clicked to inspect, and its detail.
  let inspectTile = null;

  // Every claim that ever covered the inspected tile, newest first.
  $: inspectClaims = (snapshot && inspectTile)
    ? snapshot.claims.filter((c) => c.tiles.includes(inspectTile)).slice().reverse()
    : [];

  // The open dispute over the inspected tile, if any.
  $: inspectConflict = (snapshot && inspectTile)
    ? snapshot.conflicts.find((conflict) =>
        conflict.status === 'open'
        && snapshot.claims.some((c) => conflict.claimIds.includes(c.id) && c.tiles.includes(inspectTile)))
    : null;

  // A claim's vote tallies as counts only. Individual votes stay private,
  // per the anonymity principle: this shows how MANY, never WHO.
  function claimTallyText(claim) {
    const t = claim.liveTallies || claim.finalTallies;
    if (!t) return 'no votes counted';
    return 'confirm ' + (t.true ?? 0) + ' · deny ' + (t.false ?? 0) + ' · blank ' + (t.white ?? 0);
  }

  function claimLabelFor(claimId) {
    const c = snapshot.claims.find((x) => x.id === claimId);
    return c ? c.claimantName : claimId;
  }

  // The one export: a single zip carrying the visual report (HTML with the
  // narrative and the rendered 3D states), the JSON report, and the CSV,
  // all stamped with the date and time to the minute.
  let reportBusy = false;
  let reportStatus = '';

  function exportStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }

  async function exportEverything() {

    reportBusy = true;

    try {
      reportStatus = 'Reading the record…';
      const jsonText = await (await fetch('/api/export/report?format=json')).text();
      const report = JSON.parse(jsonText);
      const csvText = await (await fetch('/api/export/report?format=csv')).text();

      reportStatus = 'Writing the narrative…';
      const narrativeResult = await (await fetch('/api/report/narrative', { method: 'POST' })).json();

      reportStatus = 'Rendering the 3D views…';
      const block = getBlock(snapshot.block.id);
      const images = {
        start: await renderFavelaAngles(block, startColours()),
        claimed: await renderFavelaAngles(block, claimedColours(snapshot, participantColors)),
        results: await renderFavelaAngles(block, resultsColours(snapshot, tileOwner, participantColors))
      };

      reportStatus = 'Assembling the zip…';
      const html = buildReportHtml(report, narrativeResult.narrative, narrativeResult.source, images);

      const stamp = exportStamp();
      const zip = new JSZip();
      zip.file('claim-record-report-' + stamp + '.html', html);
      zip.file('claim-record-report-' + stamp + '.json', jsonText);
      zip.file('claim-record-report-' + stamp + '.csv', csvText);

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'claim-record-' + stamp + '.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      reportStatus = '';
    } catch (error) {
      reportStatus = 'Export failed: ' + error.message;
    }

    reportBusy = false;
  }

  $: snapshot = $session;

  // The block geometry, from the bundle: the snapshot only carries the id.
  $: blockGeom = snapshot ? getBlock(snapshot.block.id) : null;

  // Newest ledger events first for the live feed.
  $: ledgerNewestFirst = snapshot ? [...snapshot.ledger].reverse() : [];

  $: openClaims = snapshot ? snapshot.claims.filter((c) => c.status === 'pending') : [];
  $: openConflicts = snapshot ? snapshot.conflicts.filter((c) => c.status === 'open') : [];

  // ---- Headline numbers, for the stat strip at the top ----
  // These give the facilitator the state of the room at a glance.
  $: tileStateList = snapshot ? Object.values(snapshot.tileStates) : [];
  $: tilesTotal = tileStateList.length;
  $: tilesRecognised = tileStateList.filter((s) => s === 'recognised').length;
  $: tilesDisputed = tileStateList.filter((s) => s === 'in-conflict').length;
  $: tilesFilledPercent = tilesTotal > 0 ? Math.round((tilesRecognised / tilesTotal) * 100) : 0;
  $: recognisedClaims = snapshot ? snapshot.claims.filter((c) => c.status === 'recognised').length : 0;
  $: openVoteCount = openClaims.length + openConflicts.length;

  // Each person's identity colour, so the map can show who claimed what.
  $: participantColors = snapshot
    ? Object.fromEntries(snapshot.participants.map((p) => [p.id, p.color]))
    : {};

  // Which person currently holds each tile. A tile held by a LIVE claim —
  // pending, recognised, or in a dispute — takes that person's colour on
  // the map. A disputed person keeps the colour of their uncontested
  // tiles; only the CONTESTED tiles themselves draw orange, because the
  // in-conflict tile state wins over the owner colour.
  $: tileOwner = (() => {
    const owner = {};
    if (!snapshot) return owner;

    for (const claim of snapshot.claims) {
      if (['pending', 'recognised', 'in-conflict'].includes(claim.status)) {
        for (const tileId of claim.tiles) {
          owner[tileId] = claim.claimantId;
        }
      }
    }
    return owner;
  })();


  async function resetSession() {

    const reallyReset = confirm(
      'Reset the session? The current session file is archived and every participant starts over.'
    );

    if (reallyReset) {
      await postAction('/api/reset', {});
    }
  }


  function participantName(participantId) {
    const person = snapshot.participants.find((p) => p.id === participantId);
    return person ? person.name : participantId;
  }


  // ---- Hover focus ----
  // Hovering a name or a tile id anywhere in the panels focuses the map:
  // those tiles keep their colour, everything else fades to grey.
  let focusTiles = null;

  function focusPerson(personId) { focusTiles = tilesOfPerson(personId); }
  function focusClaim(claim) { focusTiles = claim.tiles; }
  function focusConflictTiles(conflict) { focusTiles = tilesOfConflict(conflict); }
  function focusOneTile(tileId) { focusTiles = [tileId]; }
  function clearFocus() { focusTiles = null; }

  // The tiles a person currently holds through a live claim.
  function tilesOfPerson(personId) {
    if (!snapshot) return [];
    return snapshot.claims
      .filter((c) => c.claimantId === personId && ['pending', 'in-conflict', 'recognised'].includes(c.status))
      .flatMap((c) => c.tiles);
  }

  function ownerNameOfClaim(claimId) {
    const c = snapshot.claims.find((x) => x.id === claimId);
    return c ? participantName(c.claimantId) : claimId;
  }

  function ownerColorOfClaim(claimId) {
    const c = snapshot.claims.find((x) => x.id === claimId);
    return c ? participantColors[c.claimantId] : '#8A8A8A';
  }

  function tilesOfClaimId(claimId) {
    const c = snapshot.claims.find((x) => x.id === claimId);
    return c ? c.tiles : [];
  }

  // The tiles a conflict is about: ONLY the contested overlap. Older
  // records without the field fall back to the union of the claims.
  function tilesOfConflict(conflict) {
    return conflict.tiles && conflict.tiles.length > 0
      ? conflict.tiles
      : [...new Set(conflict.claimIds.flatMap((id) => tilesOfClaimId(id)))];
  }

  // Dates read day/month/year everywhere in the interface.
  function dmy(isoDate) {
    return isoDate ? isoDate.slice(8, 10) + '/' + isoDate.slice(5, 7) + '/' + isoDate.slice(0, 4) : '';
  }

  function conflictPartiesLabel(conflictId, joiner = ' and ') {
    const cf = snapshot.conflicts.find((x) => x.id === conflictId);
    if (!cf) return conflictId;
    return cf.claimIds.map((id) => ownerNameOfClaim(id)).join(joiner);
  }

  function plural(count, word) {
    return count + ' ' + word + (count === 1 ? '' : 's');
  }

  // Tiles flagged for resolution outside the system.
  $: flaggedTiles = snapshot
    ? Object.entries(snapshot.tileStates).filter(([, s]) => s === 'flagged').map(([id]) => id)
    : [];


  // ---- Full screen panels ----
  // Clicking a panel header expands that panel over the whole screen,
  // with as much of its information as fits in one large table.
  let expandedPanel = null;

  const PANEL_TITLES = {
    participants: 'Participants',
    now: 'Happening now',
    disputes: 'Disputed tiles',
    claims: 'Record of claims',
    ledger: 'Ledger'
  };

  function handleWindowKeydown(e) {
    if (e.key === 'Escape') { expandedPanel = null; showBlockChooser = false; }
  }


  // ---- Readable ledger lines ----

  const STATE_WORDS = {
    'unclaimed': 'unclaimed',
    'pending': 'awaiting neighbour votes',
    'recognised': 'recognised',
    'in-conflict': 'in dispute',
    'reclaimable': 'open to claim again',
    'flagged': 'flagged for outside resolution'
  };

  const REASON_WORDS = {
    'claim-opened': 'claim opened',
    'claim-recognised': 'claim recognised',
    'claim-refuted': 'claim refuted',
    'claim-tie': 'vote tied',
    'conflict-formed': 'dispute formed',
    'conflict-winner': 'dispute settled',
    'conflict-loser': 'released after the dispute',
    'conflict-tie': 'dispute tied',
    'conflict-all-refuted': 'every claim refuted',
    'conflict-no-support': 'dispute closed without support',
    'no-community-knowledge': 'no community knowledge',
    'recurring-conflict': 'recurring dispute'
  };

  const TYPE_WORDS = {
    'REGISTER': 'Joined',
    'CLAIM': 'Claim',
    'VOTE': 'Vote',
    'COMPUTE': 'Outcome',
    'STATE': 'Tiles',
    'CONTEST': 'Dispute',
    'MATRICULA': 'Registry',
    'EXPORT': 'Export'
  };

  function typeWord(type) { return TYPE_WORDS[type] || type; }

  // Turn a ledger event into one readable line, using people's names
  // wherever the information is public. VOTE events arrive already
  // scrubbed: the voter and the value are never named.
  function describeEvent(event) {

    const d = event.data;

    if (event.type === 'REGISTER') {
      return d.name + ' joined the session';
    }

    if (event.type === 'CLAIM') {
      return participantName(d.participantId) + ' claimed ' + d.tiles.join(', ');
    }

    if (event.type === 'VOTE' && d.targetType === 'claim') {
      return 'A neighbour voted on ' + ownerNameOfClaim(d.targetId) + '’s claim';
    }

    if (event.type === 'VOTE') {
      return 'A neighbour voted on the dispute between ' + conflictPartiesLabel(d.targetId);
    }

    if (event.type === 'COMPUTE' && d.targetType === 'claim') {
      const phrase = {
        'recognised': 'was recognised',
        'refuted': 'was refuted',
        'tie': 'ended in a tie',
        'no-knowledge': 'closed with no community knowledge'
      }[d.outcome] || 'closed: ' + d.outcome;
      return ownerNameOfClaim(d.claimId) + '’s claim ' + phrase
        + ' — ' + d.tallies.true + ' confirm, ' + d.tallies.false + ' deny, '
        + d.tallies.white + ' blank';
    }

    if (event.type === 'COMPUTE' && d.targetType === 'conflict') {
      const parties = conflictPartiesLabel(d.conflictId);
      if (d.outcome === 'winner') {
        return 'The dispute between ' + parties + ' settled — '
          + ownerNameOfClaim(d.winnerClaimId) + ' was recognised';
      }
      if (d.outcome === 'all-refuted') {
        return 'The dispute between ' + parties + ' closed — every claim was refuted';
      }
      return 'The dispute between ' + parties + ' closed unresolved';
    }

    if (event.type === 'STATE') {
      return d.tiles.join(', ') + ' — ' + (STATE_WORDS[d.to] || d.to)
        + ' (' + (REASON_WORDS[d.reason] || d.reason) + ')';
    }

    if (event.type === 'CONTEST' && d.recurringConflict) {
      return 'Recurring dispute: ' + d.tiles.join(', ') + ' flagged for outside resolution';
    }

    if (event.type === 'CONTEST') {
      return ownerNameOfClaim(d.byClaimId) + ' contested '
        + ownerNameOfClaim(d.challengedClaimId) + '’s recognised claim';
    }

    if (event.type === 'MATRICULA') {
      return 'Matrícula ' + d.number + ' opened for ' + d.holder + ' · ' + d.units.join(' ') + ' · ' + dmy(d.date);
    }

    if (event.type === 'EXPORT') {
      return 'Export — ' + d.what;
    }

    return event.type;
  }

  function shortNumber(value) {
    return value === null || value === undefined ? '-' : (Math.round(value * 100) / 100);
  }

  function shortTime(isoString) {
    return isoString.slice(11, 19);
  }
</script>


<svelte:head>
  <title>Observer — community claim record</title>
</svelte:head>

<svelte:window on:keydown={handleWindowKeydown} />


{#if !snapshot}

  <main class="min-h-dvh flex items-center justify-center">
    <p class="text-caption text-ink-muted">Connecting…</p>
  </main>

{:else}

  <main class="h-dvh p-5 flex flex-col gap-4 overflow-hidden">

    <!-- Header: the session's identity on the left, quiet controls on the
         right. Editorial: a mono eyebrow over a big plain title. -->
    <header class="flex items-end justify-between gap-6">

      <div>
        <p class="eyebrow eyebrow--ink">Community claim record</p>
        <div class="flex items-baseline gap-3 mt-1.5">
          <h1 class="text-title text-ink">Observer</h1>
          <span class="eyebrow">Session {snapshot.sessionId}</span>
        </div>
      </div>

      <div class="flex items-center gap-1.5">
        <button class="btn-min" on:click={() => (showBlockChooser = true)}
          title="Pick the full block or a quadrant, sized to the group">
          Choose block
        </button>
        <button class="btn-min btn-min--dark" on:click={() => (showQr = true)}>
          Show join code
        </button>
        <button class="btn-min" on:click={exportEverything} disabled={reportBusy}>
          {reportBusy ? 'Exporting…' : 'Export'}
        </button>

        <span class="mx-1.5 h-4 w-px bg-border-medium"></span>
        <button class="link-min !text-accent" on:click={resetSession}>Reset</button>
      </div>
    </header>

    <hr class="rule-mark" />

    {#if reportStatus}
      <p class="text-caption text-ink-muted px-1 -mt-1">{reportStatus}</p>
    {/if}

    <!-- Stat strip: the state of the room at a glance, large numbers over
         tiny mono labels, split by hairlines. One flat panel, no glass. -->
    <div class="panel grid grid-cols-6 divide-x divide-black/10 overflow-hidden shrink-0">
      <div class="p-4">
        <p class="text-2xl text-ink font-semibold leading-none tabular-nums">{snapshot.participants.length}</p>
        <p class="eyebrow mt-2.5">Participants</p>
      </div>
      <div class="p-4">
        <p class="text-2xl text-ink font-semibold leading-none tabular-nums">{snapshot.claims.length}</p>
        <p class="eyebrow mt-2.5">Claims made</p>
      </div>
      <div class="p-4">
        <p class="text-2xl text-ink font-semibold leading-none tabular-nums">{recognisedClaims}</p>
        <p class="eyebrow mt-2.5">Recognised</p>
      </div>
      <div class="p-4">
        <p class="text-2xl font-semibold leading-none tabular-nums {openVoteCount > 0 ? 'text-ink' : 'text-ink-soft'}">{openVoteCount}</p>
        <p class="eyebrow mt-2.5">Open votes</p>
      </div>
      <div class="p-4">
        <p class="text-2xl font-semibold leading-none tabular-nums {tilesDisputed > 0 ? 'text-accent' : 'text-ink-soft'}">{tilesDisputed}</p>
        <p class="eyebrow mt-2.5 {tilesDisputed > 0 ? 'eyebrow--accent' : ''}">Disputed tiles</p>
      </div>
      <div class="p-4">
        <p class="text-2xl text-ink font-semibold leading-none tabular-nums">{tilesFilledPercent}%</p>
        <p class="eyebrow mt-2.5">Tiles recognised</p>
        <div class="mt-2.5 h-1 bg-surface-muted overflow-hidden">
          <div class="h-full bg-success-soft" style="width: {tilesFilledPercent}%;"></div>
        </div>
      </div>
    </div>

    <div class="flex gap-4 grow min-h-0 items-stretch">

      <!-- Left: the live 3D record. It fills every pixel left over beside the
           panel column, and the full height of the row, so it stays perfectly
           responsive as the window resizes (the scene has a ResizeObserver).
           Tiles are coloured by CLAIMANT, so the facilitator sees who claimed
           what. Contested tiles glow orange. Click a tile to inspect it. -->
      <div class="panel relative flex-1 min-w-0 h-full overflow-hidden">
        {#key snapshot.block.id}
          <FavelaScene
            tiles={blockGeom.tiles}
            terrain={blockGeom.terrain}
            blockId={snapshot.block.id}
            tileStates={snapshot.tileStates}
            colorMode="claimant"
            tileOwner={tileOwner}
            participantColors={participantColors}
            inspectable={true}
            highlightTiles={inspectTile ? [inspectTile] : []}
            focusTiles={focusTiles}
            on:tiletap={(e) => (inspectTile = e.detail.tileId)}
          />
        {/key}

        <!-- Legend: one saturated swatch per person, plus disputed. -->
        <div class="absolute bottom-3 left-3 bg-white/90 border border-black/10 rounded-none px-3 py-2.5 flex flex-wrap gap-x-4 gap-y-1.5 max-w-[65%]">
          {#each snapshot.participants as person}
            <span class="text-meta text-ink-muted flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full inline-block" style="background: {person.color};"></span>
              {person.name}
            </span>
          {/each}
          <span class="text-meta text-ink-muted flex items-center gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full bg-tile-disputed inline-block"></span> disputed
          </span>
        </div>

        <!-- Tile inspector: opens when a tile is clicked. -->
        {#if inspectTile}
          <div class="absolute top-3 right-3 w-[280px] bg-white/95 border border-black/10 rounded-md p-4">
            <div class="flex items-baseline justify-between">
              <p class="text-heading text-ink">Tile {inspectTile}</p>
              <button class="link-min" on:click={() => (inspectTile = null)}>Close</button>
            </div>
            <p class="eyebrow mt-1">{snapshot.tileStates[inspectTile]}</p>

            {#if inspectConflict}
              <p class="eyebrow eyebrow--accent mt-3">Disputed by</p>
              {#each inspectConflict.claimIds as cid}
                <p class="text-caption text-ink mt-1 flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full inline-block" style="background: {participantColors[(snapshot.claims.find(c=>c.id===cid)||{}).claimantId]};"></span>
                  {claimLabelFor(cid)} ({cid})
                </p>
              {/each}
              <p class="text-meta text-ink-soft mt-2">Live tallies:</p>
              <p class="text-caption text-ink-muted">
                {#each Object.entries(inspectConflict.liveTallies.perClaim) as [cid, n]}{claimLabelFor(cid)} {n} · {/each}none {inspectConflict.liveTallies.allUntrue} · blank {inspectConflict.liveTallies.white}
              </p>
            {/if}

            {#if inspectClaims.length === 0 && !inspectConflict}
              <p class="text-caption text-ink-muted mt-3">No claim on this tile yet.</p>
            {/if}

            {#each inspectClaims as claim}
              <div class="mt-3 border-t border-black/10 pt-2 first:border-0">
                <p class="text-caption text-ink flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full inline-block" style="background: {participantColors[claim.claimantId]};"></span>
                  {claim.claimantName} · {claim.id}
                </p>
                <p class="text-meta text-ink-soft mt-0.5">
                  {claim.status}{claim.contested && claim.status === 'recognised' ? ', contested' : ''} · {claim.tiles.join(' ')}
                </p>
                <p class="text-meta text-ink-muted mt-0.5">{claimTallyText(claim)}</p>
                {#if claim.matricula}
                  <p class="text-meta text-ink mt-0.5 tabular-nums">Matrícula {claim.matricula.number} · {dmy(claim.matricula.date)}</p>
                {/if}
              </div>
            {/each}

            <p class="text-meta text-ink-soft mt-3 leading-tight">
              Tallies only. How an individual voted stays private.
            </p>
          </div>
        {/if}
      </div>

      <!-- Right: the live panels, a fixed-width column scrolling within the
           row height beside the fluid map. -->
      <div class="w-[380px] shrink-0 flex flex-col gap-4 overflow-y-auto h-full pr-0.5">

        <!-- Connected participants. Hovering a name focuses the map on
             that person's tiles: theirs keep the colour, the rest grey out. -->
        <section class="panel p-4">
          <button class="w-full flex items-center justify-between group" on:click={() => (expandedPanel = 'participants')} title="Expand to full screen">
            <span class="eyebrow eyebrow--ink">Participants</span>
            <span class="flex items-center gap-3 text-ink-soft group-hover:text-ink transition-base">
              <span class="eyebrow tabular-nums">{snapshot.participants.length}</span>
              <ExpandIcon />
            </span>
          </button>
          <hr class="rule mt-2.5" />
          {#if snapshot.participants.length === 0}
            <p class="text-caption text-ink-muted mt-2.5">Nobody has joined yet.</p>
          {/if}
          {#each snapshot.participants as person}
            <div class="flex justify-between items-center gap-2 py-2 border-b border-black/5 last:border-0 -mx-1.5 px-1.5 hover:bg-black/[0.03] transition-base {person.online ? '' : 'opacity-45'}"
              on:mouseenter={() => focusPerson(person.id)} on:mouseleave={clearFocus} role="listitem">
              <span class="text-caption text-ink flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background: {person.color};"></span>
                <span class="truncate">{person.name}</span>
                <span class="w-1.5 h-1.5 rounded-full inline-block shrink-0 {person.online ? 'bg-[#4FAD6E]' : 'bg-ink-soft/40'}"
                  title={person.online ? 'Connected' : 'Offline'}></span>
              </span>
              <span class="eyebrow tabular-nums shrink-0">
                {plural(person.claimsMade, 'claim')} · {plural(tilesOfPerson(person.id).length, 'tile')}
              </span>
            </div>
          {/each}
        </section>

        <!-- Happening now: the open votes, with a progress bar each.
             Tile ids appear only on hover, and hovering a row focuses the
             map on that person's tiles. -->
        <section class="panel p-4">
          <button class="w-full flex items-center justify-between group" on:click={() => (expandedPanel = 'now')} title="Expand to full screen">
            <span class="eyebrow eyebrow--ink">Happening now</span>
            <span class="flex items-center gap-3 text-ink-soft group-hover:text-ink transition-base">
              <span class="eyebrow tabular-nums {openVoteCount > 0 ? 'eyebrow--accent' : ''}">{openVoteCount} open</span>
              <ExpandIcon />
            </span>
          </button>
          <hr class="rule mt-2.5" />

          {#if openClaims.length === 0 && openConflicts.length === 0}
            <p class="text-caption text-ink-muted mt-2.5">No open votes. The room is settled for the moment.</p>
          {/if}

          {#each openClaims as claim}
            <div class="mt-2 group -mx-1.5 px-1.5 py-1.5 hover:bg-black/[0.03] transition-base"
              on:mouseenter={() => focusClaim(claim)} on:mouseleave={clearFocus} role="listitem">
              <div class="flex items-center justify-between">
                <span class="text-caption text-ink flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full inline-block" style="background: {participantColors[claim.claimantId]};"></span>
                  {claim.claimantName}
                  <span class="text-ink-soft opacity-0 group-hover:opacity-100 transition-base tabular-nums">{claim.tiles.join(' ')}</span>
                </span>
                <span class="text-meta text-ink-soft tabular-nums">{claim.votesCast}/{claim.borderingClaimants} voted</span>
              </div>
              <div class="mt-1.5 h-1 bg-surface-muted overflow-hidden">
                <div class="h-full bg-ink" style="width: {claim.borderingClaimants > 0 ? Math.round(100 * claim.votesCast / claim.borderingClaimants) : 0}%;"></div>
              </div>
              <p class="text-meta text-ink-soft mt-1">
                confirm {claim.liveTallies.true} · deny {claim.liveTallies.false} · blank {claim.liveTallies.white}
                {#if claim.borderingClaimants === 0}· waiting for a neighbour to claim{/if}
              </p>
            </div>
          {/each}

          {#each openConflicts as conflict}
            <div class="mt-2 group -mx-1.5 px-1.5 py-1.5 hover:bg-black/[0.03] transition-base"
              on:mouseenter={() => focusConflictTiles(conflict)} on:mouseleave={clearFocus} role="listitem">
              <div class="flex items-center justify-between">
                <span class="text-caption text-accent font-medium">
                  Dispute · {conflict.claimIds.map((id) => ownerNameOfClaim(id)).join(' vs ')}
                  <span class="text-ink-soft font-normal opacity-0 group-hover:opacity-100 transition-base tabular-nums">{tilesOfConflict(conflict).join(' ')}</span>
                </span>
                <span class="text-meta text-ink-soft tabular-nums">{conflict.votesCast}/{conflict.eligibleVoterCount} voted</span>
              </div>
              <div class="mt-1.5 h-1 bg-surface-muted overflow-hidden">
                <div class="h-full bg-accent" style="width: {conflict.eligibleVoterCount > 0 ? Math.round(100 * conflict.votesCast / conflict.eligibleVoterCount) : 0}%;"></div>
              </div>
              <p class="text-meta text-ink-soft mt-1">
                {#each Object.entries(conflict.liveTallies.perClaim) as [claimId, count]}{ownerNameOfClaim(claimId)} {count} · {/each}none {conflict.liveTallies.allUntrue} · blank {conflict.liveTallies.white}
              </p>
            </div>
          {/each}
        </section>

        <!-- Disputed tiles: every tile currently under dispute, with the
             people contesting it. Hovering a tile id shows it on the map. -->
        <section class="panel p-4">
          <button class="w-full flex items-center justify-between group" on:click={() => (expandedPanel = 'disputes')} title="Expand to full screen">
            <span class="eyebrow eyebrow--ink">Disputed tiles</span>
            <span class="flex items-center gap-3 text-ink-soft group-hover:text-ink transition-base">
              <span class="eyebrow tabular-nums {tilesDisputed > 0 ? 'eyebrow--accent' : ''}">{tilesDisputed}</span>
              <ExpandIcon />
            </span>
          </button>
          <hr class="rule mt-2.5" />

          {#if openConflicts.length === 0 && flaggedTiles.length === 0}
            <p class="text-caption text-ink-muted mt-2.5">No disputed tiles right now.</p>
          {/if}

          {#each openConflicts as conflict}
            <div class="py-2.5 border-b border-black/5 last:border-0">
              <div class="flex items-center gap-1.5 text-caption text-ink flex-wrap">
                {#each conflict.claimIds as claimId, i}
                  {#if i > 0}<span class="text-ink-soft">vs</span>{/if}
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full inline-block" style="background: {ownerColorOfClaim(claimId)};"></span>
                    {ownerNameOfClaim(claimId)}
                  </span>
                {/each}
              </div>
              <div class="mt-2 flex flex-wrap gap-1.5">
                {#each tilesOfConflict(conflict) as tileId}
                  <button class="text-caption text-ink border border-border-medium rounded-none px-2 py-0.5 hover:bg-black hover:text-white transition-base tabular-nums"
                    on:mouseenter={() => focusOneTile(tileId)} on:mouseleave={clearFocus}
                    on:click={() => (inspectTile = tileId)}>
                    {tileId}
                  </button>
                {/each}
              </div>
            </div>
          {/each}

          {#if flaggedTiles.length > 0}
            <div class="py-2.5">
              <p class="eyebrow eyebrow--accent">Flagged for outside resolution</p>
              <div class="mt-2 flex flex-wrap gap-1.5">
                {#each flaggedTiles as tileId}
                  <button class="text-caption text-accent border border-accent/40 rounded-none px-2 py-0.5 hover:bg-accent hover:text-white transition-base tabular-nums"
                    on:mouseenter={() => focusOneTile(tileId)} on:mouseleave={clearFocus}
                    on:click={() => (inspectTile = tileId)}>
                    {tileId}
                  </button>
                {/each}
              </div>
            </div>
          {/if}
        </section>

        <!-- The record: every claim, with strength and scrutiny -->
        <section class="panel p-4">
          <button class="w-full flex items-center justify-between group" on:click={() => (expandedPanel = 'claims')} title="Expand to full screen">
            <span class="eyebrow eyebrow--ink">Record of claims</span>
            <span class="flex items-center gap-3 text-ink-soft group-hover:text-ink transition-base">
              <span class="eyebrow tabular-nums">{snapshot.claims.length}</span>
              <ExpandIcon />
            </span>
          </button>

          {#if snapshot.claims.length === 0}
            <hr class="rule mt-2.5" />
            <p class="text-caption text-ink-muted mt-2.5">No claims yet. The session starts empty.</p>
          {:else}
            <div class="overflow-x-auto mt-1">
              <table class="w-full text-sm">
                <thead>
                  <tr class="text-left border-b border-black/10">
                    <th class="py-2 pr-2 font-normal"><span class="eyebrow">Claimant</span></th>
                    <th class="py-2 pr-2 font-normal"><span class="eyebrow">Tiles</span></th>
                    <th class="py-2 pr-2 font-normal"><span class="eyebrow">State</span></th>
                    <th class="py-2 pr-2 font-normal"><span class="eyebrow">σ</span></th>
                    <th class="py-2 pr-2 font-normal"><span class="eyebrow">ρ</span></th>
                  </tr>
                </thead>
                <tbody>
                  {#each snapshot.claims as claim}
                    <tr class="border-b border-black/5 last:border-0 text-ink hover:bg-black/[0.03] transition-base"
                      on:mouseenter={() => focusClaim(claim)} on:mouseleave={clearFocus}>
                      <td class="py-2 pr-2">
                        <span class="inline-flex items-center gap-1.5">
                          <span class="w-2 h-2 rounded-full inline-block shrink-0" style="background: {participantColors[claim.claimantId]};"></span>
                          {claim.claimantName}
                        </span>
                      </td>
                      <td class="py-2 pr-2 tabular-nums">{claim.tiles.join(' ')}</td>
                      <td class="py-2 pr-2">
                        {claim.status}{claim.contested && claim.status === 'recognised' ? ' (contested)' : ''}
                      </td>
                      <td class="py-2 pr-2 tabular-nums">{shortNumber(claim.strength)}</td>
                      <td class="py-2 pr-2 tabular-nums">{shortNumber(claim.scrutiny)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        </section>

        <!-- The running ledger -->
        <section class="panel p-4">
          <button class="w-full flex items-center justify-between group" on:click={() => (expandedPanel = 'ledger')} title="Expand to full screen">
            <span class="eyebrow eyebrow--ink">Ledger</span>
            <span class="flex items-center gap-3 text-ink-soft group-hover:text-ink transition-base">
              <span class="eyebrow tabular-nums">{plural(ledgerNewestFirst.length, 'event')}</span>
              <ExpandIcon />
            </span>
          </button>

          <p class="text-meta text-ink-soft mt-1.5 leading-relaxed">
            Simulated append only log. No cryptography; the real system
            would use anonymous proofs. Individual votes are never shown.
          </p>
          <hr class="rule mt-2.5" />

          {#if ledgerNewestFirst.length === 0}
            <p class="text-caption text-ink-muted mt-2.5">No events yet.</p>
          {/if}

          <div class="mt-1 max-h-[460px] overflow-y-auto flex flex-col">
            {#each ledgerNewestFirst as event}
              <div class="flex gap-2.5 py-1.5 border-b border-black/5 last:border-0">
                <span class="eyebrow w-12 shrink-0 mt-px tabular-nums">{shortTime(event.at)}</span>
                <span class="eyebrow w-14 shrink-0 mt-px
                  {event.type === 'COMPUTE' ? 'eyebrow--ink' : ''}
                  {event.type === 'CONTEST' ? 'eyebrow--accent' : ''}">
                  {typeWord(event.type)}
                </span>
                <span class="text-caption text-ink">{describeEvent(event)}</span>
              </div>
            {/each}
          </div>
        </section>
      </div>
    </div>
  </main>

  <!-- A panel expanded over the whole screen: the same information as its
       small version, laid out as one large table so more of it is visible
       at once. Escape or Close returns to the dashboard. -->
  {#if expandedPanel}
    <div class="fixed inset-0 z-50 bg-off-white p-8 flex flex-col" role="dialog" tabindex="-1">

      <div class="flex items-end justify-between shrink-0">
        <div>
          <p class="eyebrow">Observer · Session {snapshot.sessionId}</p>
          <h2 class="text-title text-ink mt-1">{PANEL_TITLES[expandedPanel]}</h2>
        </div>
        <button class="btn-min" on:click={() => (expandedPanel = null)}>Close</button>
      </div>
      <hr class="rule-mark mt-4 shrink-0" />

      <div class="grow overflow-y-auto mt-4">

        {#if expandedPanel === 'participants'}
          <table class="w-full text-md">
            <thead class="sticky top-0 bg-off-white">
              <tr class="text-left border-b border-black/10">
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Person</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Connection</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Claims made</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Tiles held</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Which tiles</span></th>
              </tr>
            </thead>
            <tbody>
              {#each snapshot.participants as person}
                <tr class="border-b border-black/5 text-ink {person.online ? '' : 'opacity-45'}">
                  <td class="py-2.5 pr-4">
                    <span class="inline-flex items-center gap-2">
                      <span class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background: {person.color};"></span>
                      {person.name}
                    </span>
                  </td>
                  <td class="py-2.5 pr-4">
                    <span class="inline-flex items-center gap-2">
                      <span class="w-2 h-2 rounded-full inline-block shrink-0 {person.online ? 'bg-[#4FAD6E]' : 'bg-ink-soft/40'}"></span>
                      {person.online ? 'Connected' : 'Offline'}
                    </span>
                  </td>
                  <td class="py-2.5 pr-4 tabular-nums">{person.claimsMade}</td>
                  <td class="py-2.5 pr-4 tabular-nums">{tilesOfPerson(person.id).length}</td>
                  <td class="py-2.5 pr-4 tabular-nums">{tilesOfPerson(person.id).join(' ') || '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}

        {#if expandedPanel === 'now'}
          <table class="w-full text-md">
            <thead class="sticky top-0 bg-off-white">
              <tr class="text-left border-b border-black/10">
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Open vote</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Tiles</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Voted</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Standing tallies</span></th>
              </tr>
            </thead>
            <tbody>
              {#each openClaims as claim}
                <tr class="border-b border-black/5 text-ink">
                  <td class="py-2.5 pr-4">
                    <span class="inline-flex items-center gap-2">
                      <span class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background: {participantColors[claim.claimantId]};"></span>
                      {claim.claimantName}’s claim
                    </span>
                  </td>
                  <td class="py-2.5 pr-4 tabular-nums">{claim.tiles.join(' ')}</td>
                  <td class="py-2.5 pr-4 tabular-nums">{claim.votesCast} of {claim.borderingClaimants}</td>
                  <td class="py-2.5 pr-4 text-ink-muted">
                    confirm {claim.liveTallies.true} · deny {claim.liveTallies.false} · blank {claim.liveTallies.white}
                    {#if claim.borderingClaimants === 0}· waiting for a neighbour to claim{/if}
                  </td>
                </tr>
              {/each}
              {#each openConflicts as conflict}
                <tr class="border-b border-black/5 text-ink">
                  <td class="py-2.5 pr-4 text-accent font-medium">
                    Dispute · {conflict.claimIds.map((id) => ownerNameOfClaim(id)).join(' vs ')}
                  </td>
                  <td class="py-2.5 pr-4 tabular-nums">{tilesOfConflict(conflict).join(' ')}</td>
                  <td class="py-2.5 pr-4 tabular-nums">{conflict.votesCast} of {conflict.eligibleVoterCount}</td>
                  <td class="py-2.5 pr-4 text-ink-muted">
                    {#each Object.entries(conflict.liveTallies.perClaim) as [claimId, count]}{ownerNameOfClaim(claimId)} {count} · {/each}none {conflict.liveTallies.allUntrue} · blank {conflict.liveTallies.white}
                  </td>
                </tr>
              {/each}
              {#if openClaims.length === 0 && openConflicts.length === 0}
                <tr><td class="py-2.5 text-caption text-ink-muted">No open votes. The room is settled for the moment.</td></tr>
              {/if}
            </tbody>
          </table>
        {/if}

        {#if expandedPanel === 'disputes'}
          <table class="w-full text-md">
            <thead class="sticky top-0 bg-off-white">
              <tr class="text-left border-b border-black/10">
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Between</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Tiles under dispute</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Voted</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Standing tallies</span></th>
              </tr>
            </thead>
            <tbody>
              {#each openConflicts as conflict}
                <tr class="border-b border-black/5 text-ink">
                  <td class="py-2.5 pr-4">
                    <span class="inline-flex items-center gap-2 flex-wrap">
                      {#each conflict.claimIds as claimId, i}
                        {#if i > 0}<span class="text-ink-soft">vs</span>{/if}
                        <span class="inline-flex items-center gap-1.5">
                          <span class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background: {ownerColorOfClaim(claimId)};"></span>
                          {ownerNameOfClaim(claimId)}
                        </span>
                      {/each}
                    </span>
                  </td>
                  <td class="py-2.5 pr-4 tabular-nums">{tilesOfConflict(conflict).join(' ')}</td>
                  <td class="py-2.5 pr-4 tabular-nums">{conflict.votesCast} of {conflict.eligibleVoterCount}</td>
                  <td class="py-2.5 pr-4 text-ink-muted">
                    {#each Object.entries(conflict.liveTallies.perClaim) as [claimId, count]}{ownerNameOfClaim(claimId)} {count} · {/each}none {conflict.liveTallies.allUntrue} · blank {conflict.liveTallies.white}
                  </td>
                </tr>
              {/each}
              {#if flaggedTiles.length > 0}
                <tr class="border-b border-black/5 text-ink">
                  <td class="py-2.5 pr-4 text-accent">Flagged for outside resolution</td>
                  <td class="py-2.5 pr-4 tabular-nums">{flaggedTiles.join(' ')}</td>
                  <td class="py-2.5 pr-4">—</td>
                  <td class="py-2.5 pr-4 text-ink-muted">Recurring dispute; the system stops looping here.</td>
                </tr>
              {/if}
              {#if openConflicts.length === 0 && flaggedTiles.length === 0}
                <tr><td class="py-2.5 text-caption text-ink-muted">No disputed tiles right now.</td></tr>
              {/if}
            </tbody>
          </table>
        {/if}

        {#if expandedPanel === 'claims'}
          <table class="w-full text-md">
            <thead class="sticky top-0 bg-off-white">
              <tr class="text-left border-b border-black/10">
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Claim</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Claimant</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Tiles</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">State</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Matrícula</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Votes</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Strength σ</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Scrutiny ρ</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Closed at</span></th>
              </tr>
            </thead>
            <tbody>
              {#each snapshot.claims as claim}
                <tr class="border-b border-black/5 text-ink">
                  <td class="py-2.5 pr-4 tabular-nums text-ink-muted">{claim.id}</td>
                  <td class="py-2.5 pr-4">
                    <span class="inline-flex items-center gap-2">
                      <span class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background: {participantColors[claim.claimantId]};"></span>
                      {claim.claimantName}
                    </span>
                  </td>
                  <td class="py-2.5 pr-4 tabular-nums">{claim.tiles.join(' ')}</td>
                  <td class="py-2.5 pr-4">{claim.status}{claim.contested && claim.status === 'recognised' ? ' (contested)' : ''}</td>
                  <td class="py-2.5 pr-4 tabular-nums whitespace-nowrap {claim.matricula ? 'text-ink' : 'text-ink-soft'}">{claim.matricula ? claim.matricula.number : '—'}</td>
                  <td class="py-2.5 pr-4 text-ink-muted">{claimTallyText(claim)}</td>
                  <td class="py-2.5 pr-4 tabular-nums">{shortNumber(claim.strength)}</td>
                  <td class="py-2.5 pr-4 tabular-nums">{shortNumber(claim.scrutiny)}</td>
                  <td class="py-2.5 pr-4 tabular-nums text-ink-muted">{claim.closedAt ? shortTime(claim.closedAt) : 'open'}</td>
                </tr>
              {/each}
              {#if snapshot.claims.length === 0}
                <tr><td class="py-2.5 text-caption text-ink-muted">No claims yet. The session starts empty.</td></tr>
              {/if}
            </tbody>
          </table>
        {/if}

        {#if expandedPanel === 'ledger'}
          <table class="w-full text-md">
            <thead class="sticky top-0 bg-off-white">
              <tr class="text-left border-b border-black/10">
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">#</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Time</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">Type</span></th>
                <th class="py-2.5 pr-4 font-normal"><span class="eyebrow">What happened</span></th>
              </tr>
            </thead>
            <tbody>
              {#each ledgerNewestFirst as event}
                <tr class="border-b border-black/5 text-ink">
                  <td class="py-2 pr-4 tabular-nums text-ink-soft">{event.seq}</td>
                  <td class="py-2 pr-4 tabular-nums text-ink-muted">{shortTime(event.at)}</td>
                  <td class="py-2 pr-4 {event.type === 'CONTEST' ? 'text-accent' : 'text-ink-muted'}">{typeWord(event.type)}</td>
                  <td class="py-2 pr-4">{describeEvent(event)}</td>
                </tr>
              {/each}
              {#if ledgerNewestFirst.length === 0}
                <tr><td class="py-2.5 text-caption text-ink-muted">No events yet.</td></tr>
              {/if}
            </tbody>
          </table>
        {/if}
      </div>
    </div>
  {/if}

  <!-- The block chooser: the full Maré block or one of its four quadrant
       crops, picked by the size of the group. Switching resets the session. -->
  {#if showBlockChooser}
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-6"
      on:click={() => (showBlockChooser = false)} role="button" tabindex="-1"
      on:keydown={(e) => e.key === 'Escape' && (showBlockChooser = false)}>

      <div class="bg-off-white border border-black/10 p-6 max-w-[980px] w-full shadow-[0_24px_80px_rgba(17,17,17,0.12)]"
        on:click|stopPropagation role="dialog" tabindex="-1">
        <p class="eyebrow eyebrow--ink">Session setup</p>
        <div class="flex items-baseline justify-between mt-1.5">
          <h2 class="text-title text-ink">Choose a block</h2>
          <button class="link-min" on:click={() => (showBlockChooser = false)}>Close</button>
        </div>
        <p class="text-caption text-ink-muted mt-1.5 max-w-[64ch]">
          The full Maré block, or one of its four quadrants for a smaller
          group. Switching starts a fresh session — the current one is
          archived and every participant starts over.
        </p>
        <hr class="rule mt-4" />

        <div class="grid grid-cols-5 gap-3 mt-4">
          {#each BLOCKS as block}
            <button class="panel text-left p-3 transition-base hover:bg-white/80
                {block.id === snapshot.block.id ? 'ring-2 ring-black' : ''}"
              on:click={() => chooseBlock(block.id)}>
              <svg viewBox="0 0 100 100" class="w-full bg-surface-muted">
                {#each footprintRects(block) as r}
                  <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
                {/each}
              </svg>
              <div class="flex items-baseline justify-between mt-2.5">
                <p class="text-caption text-ink font-medium">{block.name}</p>
                {#if block.id === snapshot.block.id}
                  <span class="eyebrow eyebrow--ink">Loaded</span>
                {/if}
              </div>
              <p class="eyebrow mt-1 leading-relaxed">
                {block.buildings.length} buildings · {block.tiles.length} tiles<br/>
                suits ~{suitsPeople(block)} people
              </p>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <!-- The join QR pop up, shown over everything when opened. -->
  <JoinQr open={showQr} on:close={() => (showQr = false)} />

{/if}
