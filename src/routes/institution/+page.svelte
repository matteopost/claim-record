<script>
  // The institution surface, strictly read only.
  //
  // The institution reads a VIEW of the record, spec step 6: the claims,
  // their state, their strength and scrutiny, their open disputes, and a
  // graded settlement indicator instead of a false binary. There is no
  // control here to change anything: read and verify, never write.

  import { onMount } from 'svelte';
  import { session, connectLiveUpdates } from '$lib/client/live-session.js';
  import FavelaScene from '$lib/components/FavelaScene.svelte';
  import { getBlock } from '$lib/blocks.js';
  import { computeSettlementLevel } from '$lib/settlement.js';

  onMount(() => {
    connectLiveUpdates();
  });

  $: snapshot = $session;

  // The block geometry, from the bundle: the snapshot only carries the id.
  $: blockGeom = snapshot ? getBlock(snapshot.block.id) : null;

  // Overall settlement indicator: the share of all tiles whose state
  // is recognised right now. A simple, honest session-scale measure.
  $: tileValues = snapshot ? Object.values(snapshot.tileStates) : [];
  $: recognisedShare = tileValues.length > 0
    ? tileValues.filter((state) => state === 'recognised').length / tileValues.length
    : 0;

  function percent(value) {
    return value === null ? '—' : Math.round(value * 100) + '%';
  }

  // The registry: every recognised property that has been given a matrícula,
  // newest number first.
  $: registered = snapshot
    ? snapshot.claims.filter((c) => c.matricula).sort((a, b) => b.matricula.seq - a.matricula.seq)
    : [];

  // Dates read day/month/year everywhere in the interface.
  function dmy(isoDate) {
    return isoDate ? isoDate.slice(8, 10) + '/' + isoDate.slice(5, 7) + '/' + isoDate.slice(0, 4) : '';
  }

  function locationLine(m) {
    const p = m.location.pointMetres;
    return m.location.block + ' · unit' + (m.location.units.length > 1 ? 's' : '') + ' '
      + m.location.units.join(' ') + (p ? ' · ' + p.x + ', ' + p.z + ' m' : '');
  }

  function shortNumber(value) {
    return value === null || value === undefined ? '—' : (Math.round(value * 100) / 100);
  }

  // Open disputes on a claim: the denials that persist on a recognised
  // claim, plus its being in an open conflict.
  function openDisputes(claim) {
    if (claim.status === 'in-conflict') return 'in open dispute';
    const denials = claim.finalTallies && claim.finalTallies.false ? claim.finalTallies.false : 0;
    return denials > 0 ? denials + ' persisting denial' + (denials > 1 ? 's' : '') : 'none';
  }
</script>


<svelte:head>
  <title>Institution view — community claim record</title>
</svelte:head>


{#if !snapshot}

  <main class="min-h-dvh flex items-center justify-center">
    <p class="text-caption text-ink-muted">Connecting…</p>
  </main>

{:else}

  <main class="min-h-dvh p-5 max-w-[1100px] mx-auto flex flex-col gap-4">

    <header class="flex items-end justify-between gap-6">
      <div>
        <p class="eyebrow eyebrow--ink">Community claim record</p>
        <h1 class="text-title text-ink mt-1.5">Institutional view</h1>
        <p class="text-caption text-ink-muted mt-1.5 max-w-[60ch]">
          Read only. The community holds the record; this view can verify
          it but never change it. Session {snapshot.sessionId}.
        </p>
      </div>

      <!-- The one large number: the running settlement indicator -->
      <div class="text-right shrink-0">
        <p class="text-2xl text-ink font-semibold leading-none tabular-nums">{percent(recognisedShare)}</p>
        <p class="eyebrow mt-2">Of the block recognised</p>
      </div>
    </header>

    <hr class="rule-mark" />

    <!-- The 3D record, padded inside a flat panel to match the other surfaces. -->
    <div class="panel p-3">
      <div class="rounded-none overflow-hidden h-[420px] bg-off-white">
        {#key snapshot.block.id}
          <FavelaScene tiles={blockGeom.tiles} terrain={blockGeom.terrain}
            blockId={snapshot.block.id} tileStates={snapshot.tileStates} />
        {/key}
      </div>
    </div>

    <!-- The registry: recognised properties, each with its matrícula. This
         mirrors the ONR record — a permanent registration number opened the
         moment a title is recognised, with its date and location. -->
    <section class="panel p-4">
      <div class="flex items-baseline justify-between">
        <p class="eyebrow eyebrow--ink">Registry · opened matrículas</p>
        <span class="eyebrow tabular-nums">{registered.length} registered</span>
      </div>
      <p class="text-meta text-ink-soft mt-1.5">
        Modelled on the Brazilian Código Nacional de Matrícula (ONR / CNJ):
        registry {registered.length > 0 ? registered[0].matricula.registry : 'Registro de Imóveis — Complexo da Maré (piloto)'}. Simulated — no legal force.
      </p>
      <hr class="rule mt-2.5" />

      {#if registered.length === 0}
        <p class="text-caption text-ink-muted mt-2.5">No property has been recognised yet. A matrícula opens the moment a title is recognised.</p>
      {:else}
        <div class="overflow-x-auto mt-1">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left border-b border-black/10">
                <th class="py-2 pr-4 font-normal"><span class="eyebrow">Matrícula</span></th>
                <th class="py-2 pr-4 font-normal"><span class="eyebrow">Holder</span></th>
                <th class="py-2 pr-4 font-normal"><span class="eyebrow">Location</span></th>
                <th class="py-2 pr-4 font-normal"><span class="eyebrow">Registered</span></th>
              </tr>
            </thead>
            <tbody>
              {#each registered as claim}
                <tr class="border-b border-black/5 last:border-0 text-ink align-top">
                  <td class="py-2.5 pr-4 tabular-nums font-medium whitespace-nowrap">{claim.matricula.number}</td>
                  <td class="py-2.5 pr-4 whitespace-nowrap">{claim.matricula.holder}</td>
                  <td class="py-2.5 pr-4">{locationLine(claim.matricula)}</td>
                  <td class="py-2.5 pr-4 tabular-nums whitespace-nowrap">{dmy(claim.matricula.date)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="panel p-4">
      <div class="flex items-baseline justify-between">
        <p class="eyebrow eyebrow--ink">The record</p>
        <span class="eyebrow tabular-nums">{snapshot.claims.length} claims</span>
      </div>

      {#if snapshot.claims.length === 0}
        <hr class="rule mt-2.5" />
        <p class="text-caption text-ink-muted mt-2.5">The record is empty.</p>
      {:else}
        <div class="overflow-x-auto mt-1">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left border-b border-black/10">
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Claim</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Claimant</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Tiles</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">State</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Matrícula</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Strength σ</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Scrutiny ρ</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Disputes</span></th>
                <th class="py-2 pr-3 font-normal"><span class="eyebrow">Recognition level</span></th>
              </tr>
            </thead>
            <tbody>
              {#each snapshot.claims as claim}
                <tr class="border-b border-black/5 last:border-0 text-ink">
                  <td class="py-2 pr-3 tabular-nums">{claim.id}</td>
                  <td class="py-2 pr-3">{claim.claimantName} <span class="text-ink-soft">({claim.claimantId})</span></td>
                  <td class="py-2 pr-3">{claim.tiles.join(' ')}</td>
                  <td class="py-2 pr-3">
                    {claim.status}{claim.contested && claim.status === 'recognised' ? ', contested' : ''}
                  </td>
                  <td class="py-2 pr-3 tabular-nums whitespace-nowrap">{claim.matricula ? claim.matricula.number : '—'}</td>
                  <td class="py-2 pr-3 tabular-nums">{shortNumber(claim.strength)}</td>
                  <td class="py-2 pr-3 tabular-nums">{shortNumber(claim.scrutiny)}</td>
                  <td class="py-2 pr-3 tabular-nums">{openDisputes(claim)}</td>
                  <td class="py-2 pr-3 tabular-nums">
                    {percent(computeSettlementLevel(claim, snapshot.serverNow))}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <p class="text-meta text-ink-soft px-1 leading-relaxed">
      The recognition level is a provisional composite of strength, scrutiny,
      stable time, and open disputes; its final form requires institutional
      grounding. This record is a simulation on a fictional neighbourhood, its
      ledger is simulated, and nothing here carries legal meaning.
    </p>
  </main>

{/if}
