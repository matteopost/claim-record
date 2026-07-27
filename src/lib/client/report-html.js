// Build the human readable session report as a self contained HTML file.
//
// Everything is inlined, including the 3D pictures as data URLs, so the
// file opens on its own with no server and can go straight into a thesis
// appendix. The look follows DESIGN.md: Inter, off white, quiet cards,
// black and white with the single orange accent.

// Dates read day/month/year in the report body. (File names keep
// year-month-day so they sort.)
function dmy(isoDate) {
  return isoDate ? String(isoDate).slice(8, 10) + '/' + String(isoDate).slice(5, 7) + '/' + String(isoDate).slice(0, 4) : '';
}

const ANGLE_ORDER = [
  'top',
  'front', 'front-right', 'right',
  'back-right', 'back', 'back-left',
  'left', 'front-left'
];


export function buildReportHtml(report, narrative, narrativeSource, images) {

  const header = report.header;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(header.sessionId)} — session report</title>
<style>
  :root { --ink:#1C1C1C; --muted:#5F5F5F; --soft:#8A8A8A; --line:rgba(17,17,17,0.10); --accent:#F97316; }
  * { box-sizing: border-box; letter-spacing: 0; }
  body { font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
    color: var(--ink); background: #F7F7F4; margin: 0; padding: 48px 24px; line-height: 1.35; }
  .page { max-width: 900px; margin: 0 auto; }
  h1 { font-size: 28px; font-weight: 600; margin: 0 0 4px; }
  h2 { font-size: 20px; font-weight: 600; margin: 40px 0 12px; }
  h3 { font-size: 14px; font-weight: 600; margin: 24px 0 10px; text-transform: capitalize; }
  p { margin: 0 0 12px; }
  .meta { font-size: 12px; color: var(--muted); }
  .scope { font-size: 13px; color: var(--muted); background: #fff; border: 1px solid var(--line);
    border-radius: 14px; padding: 16px 18px; margin: 20px 0; }
  .narrative p { font-size: 15px; max-width: 68ch; }
  .tag { display: inline-block; font-size: 11px; font-weight: 500; color: var(--accent); }
  .angles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 8px; }
  .angle figure { margin: 0; }
  .angle img { width: 100%; border: 1px solid var(--line); border-radius: 12px; display: block; background:#fff; }
  .angle figcaption { font-size: 11px; color: var(--soft); margin-top: 4px; text-transform: capitalize; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; margin: 8px 0 4px; }
  th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  th { font-size: 11px; font-weight: 600; color: var(--soft); text-transform: uppercase; }
  .swatch { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; vertical-align: middle; }
  .foot { font-size: 11px; color: var(--soft); margin-top: 40px; border-top: 1px solid var(--line); padding-top: 12px; }
  .big { font-size: 13px; }
  table.history { font-size: 12px; }
  table.history td { white-space: nowrap; }
  .pill { display: inline-block; font-size: 10px; padding: 1px 6px; border-radius: 8px; margin-top: 2px; background: #EDEDE8; color: var(--muted); }
  .pill.ok { background: #DDF4B5; color: #2f4210; }
  .pill.warn { background: #FFE2C6; color: #7a3d12; }
  .pill.flag { background: #F97316; color: #fff; }
</style>
</head>
<body>
<div class="page">

  <h1>Community claim record — session report</h1>
  <p class="meta">
    Session ${escapeHtml(header.sessionId)} · ${dmy(header.date)} ·
    ${header.participantCount} participants · ${header.durationMinutes} minutes<br/>
    Start ${escapeHtml(header.startedAt)} · end ${escapeHtml(header.endedAt)}
  </p>

  <div class="scope">${escapeHtml(report.scopeStatement)}</div>

  <h2>What happened</h2>
  <p class="tag">${narrativeSource === 'ai' ? 'Narrative written by AI from the session facts' : 'Narrative generated from the session facts'}</p>
  <div class="narrative">${narrativeToHtml(narrative)}</div>

  <h2>The block, three states</h2>
  <p class="meta">Each state seen from five angles. Tiles are coloured by who holds them; disputed tiles are orange.</p>

  ${stateBlock('Start — the empty block', images.start)}
  ${stateBlock('Claimed — every claim, with disputes in orange', images.claimed)}
  ${stateBlock('Results — the final record', images.results)}

  <h2>Registry — opened matrículas</h2>
  <p class="meta">
    Each recognised property is given a matrícula, modelled on the Brazilian
    Código Nacional de Matrícula (ONR / CNJ): a permanent registration number,
    with the date it was registered and its location. Simulated — no legal force.
  </p>
  ${registryTable(report)}

  <h2>Claims</h2>
  ${claimsTable(report)}

  <h2>Neighbour confirmations — round by round</h2>
  <p class="meta">
    One row per confirmation vote, in the order they closed. Who voted is
    public participation; how each person voted stays private — the values
    appear only as tallies.
  </p>
  ${confirmationRoundsTable(report)}

  <h2>Disputes — round by round</h2>
  <p class="meta">
    One row per dispute, in the order they closed. The parties are excluded
    from their own vote; the surrounding neighbours decide. Votes per party
    are tallies, never linked to a voter.
  </p>
  ${disputeRoundsTable(report)}

  <h2>Tile history — rounds of claiming and voting</h2>
  ${roundsSummaryBlock(report)}
  ${tileHistoryTable(report)}

  <h2>Session totals</h2>
  ${aggregatesTable(report)}

  <h2>Participation</h2>
  <p class="meta">Counts only. A person is never linked to how they voted on any claim.</p>
  ${participationTable(report)}

  <h2>Provisional parameters</h2>
  <p class="big">${escapeHtml(report.provisionalParameters.note)}</p>
  <p class="meta">
    minimum strength ${report.provisionalParameters.sigmaMin} ·
    minimum scrutiny ${report.provisionalParameters.rhoMin} ·
    small group threshold ${report.provisionalParameters.smallGroupVoterThreshold} voters
  </p>

  <p class="foot">
    Simulated pilot on a fictional neighbourhood. No real identity or ownership data.
    The record layer is simulated; the real system would use cryptography.
    Generated from the session event log, so this report and the raw log never disagree.
  </p>

</div>
</body>
</html>`;
}


// ---- Sections ----

function stateBlock(title, angleImages) {

  const figures = ANGLE_ORDER
    .filter((angle) => angleImages && angleImages[angle])
    .map((angle) => `
      <div class="angle">
        <figure>
          <img src="${angleImages[angle]}" alt="${angle} view" />
          <figcaption>${angle}</figcaption>
        </figure>
      </div>`)
    .join('');

  return `
    <h3>${escapeHtml(title)}</h3>
    <div class="angles">${figures}</div>`;
}


function registryTable(report) {

  const registered = report.perClaim
    .filter((claim) => claim.matricula)
    .sort((a, b) => a.matricula.number.localeCompare(b.matricula.number));

  if (registered.length === 0) {
    return '<p class="meta">No property was recognised, so no matrícula was opened.</p>';
  }

  const rows = registered.map((claim) => `
    <tr>
      <td><strong>${escapeHtml(claim.matricula.number)}</strong></td>
      <td>${escapeHtml(claim.matricula.holder || claim.claimantName || '')}</td>
      <td>${escapeHtml(claim.matricula.block || '')} · unit${(claim.matricula.units || []).length > 1 ? 's' : ''} ${escapeHtml((claim.matricula.units || []).join(' '))}</td>
      <td>${dmy(claim.matricula.date)}</td>
    </tr>`).join('');

  return `<table>
    <thead><tr><th>matrícula</th><th>holder</th><th>location</th><th>registered</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}


function claimsTable(report) {

  const rows = report.perClaim.map((claim) => `
    <tr>
      <td>${escapeHtml(claim.claimId)}</td>
      <td>${escapeHtml(claim.claimantName || '')}</td>
      <td>${escapeHtml(claim.tiles.join(' '))}</td>
      <td>${escapeHtml(claim.outcome)}${claim.contested ? ' (contested)' : ''}</td>
      <td>${numberOrDash(claim.strength)}</td>
      <td>${numberOrDash(claim.scrutiny)}</td>
      <td>${claim.wentToConflict ? 'yes' : 'no'}</td>
      <td>${claim.secondsToClosure === null ? 'never closed' : Math.round(claim.secondsToClosure) + 's'}</td>
    </tr>`).join('');

  return `<table>
    <thead><tr>
      <th>claim</th><th>claimant</th><th>tiles</th><th>outcome</th>
      <th>strength σ</th><th>scrutiny ρ</th><th>dispute</th><th>time to close</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}


function roundsSummaryBlock(report) {

  const s = report.roundsSummary;
  if (!s) return '';

  return `<p class="meta">
    ${s.tilesClaimedAtLeastOnce} tiles were claimed at least once.
    ${s.tilesSettledInOneRound} settled in a single round;
    ${s.tilesNeedingMultipleRounds} needed more than one round.
    The busiest tile went through ${s.maxRounds} round${s.maxRounds === 1 ? '' : 's'} of claiming and voting.
    ${s.tilesRecognised} tiles ended recognised.
  </p>`;
}


// A row per tile: each round it went through, and where it ended.
// A round cell shows who claimed and how the vote ended.
function tileHistoryTable(report) {

  const history = (report.tileHistory || []).filter((t) => t.roundCount > 0);
  if (history.length === 0) return '<p class="meta">No tiles were claimed.</p>';

  const maxRounds = report.roundsSummary.maxRounds;

  const roundHeaders = Array.from({ length: maxRounds }, (_, i) => `<th>round ${i + 1}</th>`).join('');

  const rows = history.map((tile) => {

    const cells = [];
    for (let i = 0; i < maxRounds; i++) {
      const round = tile.rounds[i];
      if (round) {
        cells.push(`<td>${escapeHtml(round.claimant || '?')}<br/><span class="pill ${outcomeClass(round.outcome)}">${escapeHtml(outcomeShort(round.outcome, round.contested))}</span></td>`);
      } else {
        cells.push('<td></td>');
      }
    }

    return `<tr>
      <td><strong>${escapeHtml(tile.tileId)}</strong></td>
      ${cells.join('')}
      <td>${tile.finalHolder ? escapeHtml(tile.finalHolder) : '<span class="meta">' + escapeHtml(tile.finalState) + '</span>'}</td>
    </tr>`;
  }).join('');

  return `<table class="history">
    <thead><tr><th>tile</th>${roundHeaders}<th>final holder</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}


function outcomeShort(outcome, contested) {
  if (outcome === 'recognised') return contested ? 'recognised·contested' : 'recognised';
  if (outcome === 'refuted') return 'refuted';
  if (outcome === 'tie') return 'tie → reclaimed';
  if (outcome === 'no-knowledge') return 'no knowledge';
  if (outcome === 'unresolved') return 'unresolved';
  if (outcome === 'pending') return 'never closed';
  return outcome;
}

function outcomeClass(outcome) {
  if (outcome === 'recognised') return 'ok';
  if (outcome === 'refuted' || outcome === 'tie' || outcome === 'unresolved') return 'warn';
  if (outcome === 'no-knowledge' || outcome === 'pending') return 'flag';
  return '';
}


// Table one: every closed confirmation vote — a claim judged by its
// bordering neighbours with confirm / deny / blank.
function confirmationRoundsTable(report) {

  const rounds = report.confirmationRounds || [];
  if (rounds.length === 0) return '<p class="meta">No confirmation votes closed in this session.</p>';

  // Ballots are per tile: show each tile's own tallies and outcome.
  const perTileCell = (r) => {
    const perTile = r.tallies && r.tallies.perTile;
    if (!perTile) return escapeHtml(r.tiles.join(' '));
    return r.tiles.map((tileId) => {
      const t = perTile[tileId];
      if (!t) return escapeHtml(tileId);
      return `<strong>${escapeHtml(tileId)}</strong> ${t.true}–${t.false}–${t.white}`
        + ` <span class="pill ${outcomeClass(t.outcome)}">${escapeHtml(outcomeShort(t.outcome, false))}</span>`;
    }).join('<br/>');
  };

  const rows = rounds.map((r) => `
    <tr>
      <td>${r.round}</td>
      <td>${escapeHtml(r.claimant || '?')} <span class="meta">${escapeHtml(r.claimId)}</span></td>
      <td>${perTileCell(r)}</td>
      <td>${escapeHtml(String(r.borderingClaimants ?? '-'))}</td>
      <td>${escapeHtml(r.voters.join(', '))}</td>
      <td>${r.tallies.true}</td>
      <td>${r.tallies.false}</td>
      <td>${r.tallies.white}</td>
      <td><span class="pill ${outcomeClass(r.outcome)}">${escapeHtml(outcomeShort(r.outcome, r.contested))}</span>
        ${r.smallGroupFlag ? '<br/><span class="meta">small group</span>' : ''}</td>
      <td>${numberOrDash(r.strength)}</td>
    </tr>`).join('');

  return `<table>
    <thead><tr>
      <th>round</th><th>claim</th><th>per tile: confirm–deny–blank</th><th>neighbours N</th>
      <th>who voted</th><th>confirm</th><th>deny</th><th>blank</th>
      <th>outcome</th><th>strength σ</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}


// Table two: every closed dispute — competing claims judged by the
// surrounding neighbours, the parties excluded.
function disputeRoundsTable(report) {

  const rounds = report.disputeRounds || [];
  if (rounds.length === 0) return '<p class="meta">No disputes closed in this session.</p>';

  const rows = rounds.map((r) => {

    const contester = r.parties.find((p) => p.role === 'contested');
    const defenders = r.parties.filter((p) => p.role !== 'contested');
    const partiesText = escapeHtml(
      (contester ? contester.claimant + ' contested ' : '')
      + defenders.map((p) => p.claimant).join(', '));

    const perParty = r.parties
      .map((p) => escapeHtml(p.claimant || '?') + ' ' + p.votesFor)
      .join(' · ');

    return `<tr>
      <td>${r.round}</td>
      <td>${partiesText}</td>
      <td>${escapeHtml(r.tiles.join(' '))}</td>
      <td>${escapeHtml(String(r.eligibleVoters ?? '-'))}</td>
      <td>${escapeHtml(r.voters.join(', '))}</td>
      <td>${perParty} · none ${r.noneOfThemVotes} · blank ${r.blankVotes}</td>
      <td>${r.winner
        ? '<span class="pill ok">' + escapeHtml(r.winner) + ' recognised</span>'
        : '<span class="pill warn">' + escapeHtml(r.outcome) + '</span>'}
        ${r.smallGroupFlag ? '<br/><span class="meta">small group</span>' : ''}</td>
    </tr>`;
  }).join('');

  return `<table>
    <thead><tr>
      <th>round</th><th>parties</th><th>tiles</th><th>eligible N*</th>
      <th>who voted</th><th>votes</th><th>outcome</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}


function aggregatesTable(report) {

  const a = report.aggregates;
  const d = report.designBehaviour;

  const rows = [
    ['Total claims', a.totalClaims],
    ['Closed', a.claimsClosed],
    ['Outcomes', JSON.stringify(a.outcomeCounts)],
    ['Mean strength', numberOrDash(a.strengthMean)],
    ['Mean scrutiny', numberOrDash(a.scrutinyMean)],
    ['Disputes', a.totalConflicts + ' — ' + JSON.stringify(a.conflictOutcomes)],
    ['Average time to closure', a.averageSecondsToClosure === null ? '-' : Math.round(a.averageSecondsToClosure) + 's'],
    ['Sparse border closures', d.sparseBorderClosures],
    ['"I do not know" votes', d.whiteVoteCount],
    ['Weak recognitions', d.weakRecognitions],
    ['Claims that never closed', d.neverClosedClaims],
    ['Recurring conflicts flagged', d.recurringConflicts]
  ].map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td>${escapeHtml(String(value))}</td></tr>`).join('');

  return `<table><tbody>${rows}</tbody></table>`;
}


function participationTable(report) {

  const rows = report.participation.map((person) => `
    <tr>
      <td>${escapeHtml(person.name)}</td>
      <td>${person.claimsMade}</td>
      <td>${person.votesCast}</td>
      <td>${person.abstentions}</td>
      <td>${person.ownClaimsRecognised}</td>
    </tr>`).join('');

  return `<table>
    <thead><tr>
      <th>person</th><th>claims made</th><th>votes cast</th><th>abstentions</th><th>own claims recognised</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}


// ---- Helpers ----

function narrativeToHtml(narrative) {
  return String(narrative)
    .split(/\n\s*\n/)
    .map((paragraph) => `<p>${escapeHtml(paragraph.trim())}</p>`)
    .join('');
}

function numberOrDash(value) {
  return value === null || value === undefined ? '-' : Math.round(value * 1000) / 1000;
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}


// Trigger a download of the HTML in the browser.
export function downloadReportHtml(htmlString, fileName) {

  const blob = new Blob([htmlString], { type: 'text/html' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}
