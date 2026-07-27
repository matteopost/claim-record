// The session report.
//
// The report is the evidence for the thesis, so every measure here is
// computed automatically FROM THE EVENT LOG and from nothing else. The
// raw log and the report can therefore never disagree.
//
// Three outputs are built from one report object:
//   structured JSON, a per-claim CSV, and a human readable text summary.

import { SIGMA_MIN, RHO_MIN, SMALL_GROUP_THRESHOLD } from './config.js';
import { activeFavela } from './active-block.js';


// The scope statement required by the build brief, verbatim.
export const SCOPE_STATEMENT =
  'This report describes the behaviour of the procedure under a controlled '
  + 'small scale proxy test. It supports claims about the workability and '
  + 'clarity of the procedure at a small scale. It does not measure '
  + 'motivation, real recognition, institutional acceptance, or scalability '
  + 'to a full neighbourhood.';


// Build the full report object from an exported log:
// { sessionId, startedAt, exportedAt, events }.
export function buildReport(log) {

  const events = log.events;

  // ---- Replay the log into simple lookup tables ----

  const participants = {};
  for (const event of events) {
    if (event.type === 'REGISTER') {
      participants[event.data.participantId] = { name: event.data.name, joinedAt: event.at };
    }
  }

  const claims = {};
  for (const event of events) {
    if (event.type === 'CLAIM') {
      claims[event.data.claimId] = {
        claimId: event.data.claimId,
        claimantId: event.data.participantId,
        tiles: event.data.tiles,
        createdAt: event.at
      };
    }
  }

  const votes = events.filter((event) => event.type === 'VOTE').map((event) => event.data);

  const claimComputes = events.filter(
    (event) => event.type === 'COMPUTE' && event.data.targetType === 'claim'
  );

  const conflictComputes = events.filter(
    (event) => event.type === 'COMPUTE' && event.data.targetType === 'conflict'
  );

  const contests = events.filter((event) => event.type === 'CONTEST');

  const recurringConflictEvents = contests.filter((event) => event.data.recurringConflict);

  // The matrícula opened for each recognised claim, keyed by claim id.
  const matriculas = {};
  for (const event of events) {
    if (event.type === 'MATRICULA') matriculas[event.data.claimId] = event.data;
  }


  // ---- Per claim records ----
  // A claim can close more than once (recognised, then contested and
  // reopened into a conflict). The record shown is its LATEST closure.

  const perClaim = [];

  for (const claim of Object.values(claims)) {

    // Latest single-claim closure for this claim, if any.
    const ownComputes = claimComputes.filter((event) => event.data.claimId === claim.claimId);
    const lastOwnCompute = ownComputes[ownComputes.length - 1];

    // Latest conflict closure that involved this claim, if any.
    const ownConflictComputes = conflictComputes.filter(
      (event) => event.data.claimIds.includes(claim.claimId)
    );
    const lastConflictCompute = ownConflictComputes[ownConflictComputes.length - 1];

    const wentToConflict = ownConflictComputes.length > 0
      || contests.some((event) => event.data.challengedClaimId === claim.claimId)
      || events.some(
        (event) => event.type === 'STATE'
          && event.data.reason === 'conflict-formed'
          && claimIsInOpenConflictState(event, claim, events)
      );

    const wasContestedLater = contests.some(
      (event) => event.data.challengedClaimId === claim.claimId
    );

    // Decide which closure is the current one: the later event wins.
    let record;

    const conflictIsLatest = lastConflictCompute
      && (!lastOwnCompute || lastConflictCompute.seq > lastOwnCompute.seq);

    if (conflictIsLatest) {

      const entry = lastConflictCompute.data.perClaim.find(
        (item) => item.claimId === claim.claimId
      );

      record = {
        outcome: entry.outcome,
        contested: true,
        tallies: {
          votesFor: entry.votesFor,
          allUntrue: lastConflictCompute.data.allUntrueVotes,
          white: lastConflictCompute.data.whiteVotes
        },
        borderingClaimants: entry.borderingClaimants,
        possibleBorderTiles: entry.possibleBorderTiles,
        strength: entry.strength,
        scrutiny: entry.scrutiny,
        closedAt: lastConflictCompute.at,
        smallGroupFlag: lastConflictCompute.data.smallGroupFlag
      };

    } else if (lastOwnCompute) {

      record = {
        outcome: lastOwnCompute.data.outcome,
        contested: lastOwnCompute.data.contested,
        tallies: lastOwnCompute.data.tallies,
        borderingClaimants: lastOwnCompute.data.borderingClaimants,
        possibleBorderTiles: lastOwnCompute.data.possibleBorderTiles,
        strength: lastOwnCompute.data.strength,
        scrutiny: lastOwnCompute.data.scrutiny,
        closedAt: lastOwnCompute.at,
        smallGroupFlag: lastOwnCompute.data.smallGroupFlag
      };

    } else {

      // Never closed: still pending or in an open conflict at export time.
      record = {
        outcome: 'pending',
        contested: false,
        tallies: null,
        borderingClaimants: null,
        possibleBorderTiles: null,
        strength: null,
        scrutiny: null,
        closedAt: null,
        smallGroupFlag: false
      };
    }

    const secondsToClosure = record.closedAt
      ? (new Date(record.closedAt) - new Date(claim.createdAt)) / 1000
      : null;

    perClaim.push({
      claimId: claim.claimId,
      claimantLocalId: claim.claimantId,
      claimantName: participants[claim.claimantId] ? participants[claim.claimantId].name : null,
      tiles: claim.tiles,
      tileCount: claim.tiles.length,
      possibleBorderTiles: record.possibleBorderTiles,
      borderingClaimants: record.borderingClaimants,
      tallies: record.tallies,
      outcome: record.outcome,
      contested: record.contested,
      wentToConflict: wentToConflict,
      contestedAfterRecognition: wasContestedLater,
      strength: record.strength,
      scrutiny: record.scrutiny,
      secondsToClosure: secondsToClosure,
      finalState: record.outcome,
      smallGroupFlag: record.smallGroupFlag,
      // The property's registration number, present once its title was recognised.
      matricula: matriculas[claim.claimId] || null
    });
  }


  // ---- Session aggregates ----

  const closed = perClaim.filter((record) => record.outcome !== 'pending');

  const outcomeCounts = {};
  for (const record of perClaim) {
    outcomeCounts[record.outcome] = (outcomeCounts[record.outcome] || 0) + 1;
  }

  const strengthValues = closed
    .filter((record) => record.strength !== null)
    .map((record) => round3(record.strength));

  const scrutinyValues = closed
    .filter((record) => record.scrutiny !== null)
    .map((record) => round3(record.scrutiny));

  const closureTimes = closed
    .filter((record) => record.secondsToClosure !== null)
    .map((record) => record.secondsToClosure);

  const conflictOutcomes = {};
  for (const event of conflictComputes) {
    const key = event.data.outcome;
    conflictOutcomes[key] = (conflictOutcomes[key] || 0) + 1;
  }

  const aggregates = {
    totalClaims: perClaim.length,
    claimsClosed: closed.length,
    outcomeCounts: outcomeCounts,
    strengthValues: strengthValues,
    strengthMean: mean(strengthValues),
    scrutinyValues: scrutinyValues,
    scrutinyMean: mean(scrutinyValues),
    totalConflicts: conflictComputes.length,
    conflictOutcomes: conflictOutcomes,
    averageSecondsToClosure: mean(closureTimes)
  };


  // ---- Design behaviour measures, the findings ----

  // Blank votes: claim ballots carry one value per tile, disputes one value.
  const whiteVoteCount = votes.reduce((count, vote) => vote.values
    ? count + Object.values(vote.values).filter((v) => v === 'white').length
    : count + (vote.value === 'white' ? 1 : 0), 0);

  const designBehaviour = {

    // Sparse borders: claims that closed with scrutiny below rho_min.
    sparseBorderClosures: closed.filter(
      (record) => record.scrutiny !== null && record.scrutiny < RHO_MIN
    ).length,

    // How often "I do not know" appeared.
    whiteVoteCount: whiteVoteCount,
    whiteVoteShare: votes.length > 0 ? round3(whiteVoteCount / votes.length) : null,

    // Weak recognitions: recognised with strength below sigma_min.
    weakRecognitions: closed.filter(
      (record) => record.outcome === 'recognised'
        && record.strength !== null
        && record.strength < SIGMA_MIN
    ).length,

    // Claims that never closed in this session.
    neverClosedClaims: perClaim.filter((record) => record.outcome === 'pending').length,

    // Recurring conflicts, flagged for external resolution.
    recurringConflicts: recurringConflictEvents.length
  };


  // ---- Participation, anonymity safe ----
  // Counts only. A participant is never linked to HOW they voted on
  // a specific claim. Abstentions here means White votes cast.

  const participation = Object.entries(participants).map(([participantId, info]) => ({
    participantId: participantId,
    name: info.name,
    claimsMade: Object.values(claims).filter((claim) => claim.claimantId === participantId).length,
    votesCast: votes.filter((vote) => vote.voterId === participantId).length,
    abstentions: votes.reduce((count, vote) => {
      if (vote.voterId !== participantId) return count;
      if (vote.values) return count + Object.values(vote.values).filter((v) => v === 'white').length;
      return count + (vote.value === 'white' ? 1 : 0);
    }, 0),
    ownClaimsRecognised: perClaim.filter(
      (record) => record.claimantLocalId === participantId && record.outcome === 'recognised'
    ).length
  }));


  // ---- Tile history and voting rounds ----

  const tileHistory = buildTileHistory(events, perClaim);
  const roundsSummary = buildRoundsSummary(tileHistory);

  // The two voting histories, round by round. Confirmations and disputes
  // are kept apart because they answer different questions ("is this
  // claim true?" vs "whose claim is true?"). Voters are listed by NAME —
  // participation is public in this design — but a voter is never linked
  // to a vote value; values appear only as tallies.
  const confirmationRounds = buildConfirmationRounds(events, participants, claims);
  const disputeRounds = buildDisputeRounds(events, participants, claims);


  // ---- Assemble ----

  const lastEvent = events[events.length - 1];
  const endedAt = log.exportedAt || (lastEvent ? lastEvent.at : log.startedAt);
  const durationMinutes = round3((new Date(endedAt) - new Date(log.startedAt)) / 60000);

  return {
    tileHistory: tileHistory,
    roundsSummary: roundsSummary,
    confirmationRounds: confirmationRounds,
    disputeRounds: disputeRounds,

    header: {
      sessionId: log.sessionId,
      date: log.startedAt.slice(0, 10),
      startedAt: log.startedAt,
      endedAt: endedAt,
      durationMinutes: durationMinutes,
      participantCount: Object.keys(participants).length
    },

    scopeStatement: SCOPE_STATEMENT,

    perClaim: perClaim,
    aggregates: aggregates,
    designBehaviour: designBehaviour,
    participation: participation,

    smallGroupFlaggedClaims: perClaim
      .filter((record) => record.smallGroupFlag)
      .map((record) => record.claimId),

    provisionalParameters: {
      sigmaMin: SIGMA_MIN,
      rhoMin: RHO_MIN,
      smallGroupVoterThreshold: SMALL_GROUP_THRESHOLD,
      note: 'These thresholds are provisional pilot defaults. The specification leaves them to be set with empirical and institutional input.'
    }
  };
}


// A claim is treated as having gone to conflict if a conflict-formed
// STATE event covered any of its tiles after it was created.
function claimIsInOpenConflictState(stateEvent, claim, events) {

  const claimEvent = events.find(
    (event) => event.type === 'CLAIM' && event.data.claimId === claim.claimId
  );

  return stateEvent.seq > claimEvent.seq
    && stateEvent.data.tiles.some((tileId) => claim.tiles.includes(tileId));
}


// ---- The per-claim CSV ----

export function buildReportCsv(report) {

  const header = [
    'claimId', 'claimantLocalId', 'claimantName', 'tiles', 'tileCount',
    'possibleBorderTiles', 'borderingClaimants', 'tallies', 'outcome',
    'contested', 'wentToConflict', 'strength', 'scrutiny',
    'secondsToClosure', 'finalState', 'smallGroupFlag',
    'matricula', 'matriculaDate'
  ];

  const rows = report.perClaim.map((record) => [
    record.claimId,
    record.claimantLocalId,
    csvSafe(record.claimantName),
    record.tiles.join(' '),
    record.tileCount,
    valueOrEmpty(record.possibleBorderTiles),
    valueOrEmpty(record.borderingClaimants),
    record.tallies ? csvSafe(JSON.stringify(record.tallies)) : '',
    record.outcome,
    record.contested,
    record.wentToConflict,
    record.strength === null ? '' : round3(record.strength),
    record.scrutiny === null ? '' : round3(record.scrutiny),
    valueOrEmpty(record.secondsToClosure),
    record.finalState,
    record.smallGroupFlag,
    record.matricula ? record.matricula.number : '',
    record.matricula ? record.matricula.date : ''
  ]);

  return [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
}


// ---- The human readable summary ----

export function buildReportText(report) {

  const lines = [];

  lines.push('COMMUNITY CLAIM RECORD - SESSION REPORT');
  lines.push('');
  lines.push('Session ' + report.header.sessionId + ', ' + report.header.date);
  lines.push('Start ' + report.header.startedAt + ', end ' + report.header.endedAt);
  lines.push('Duration ' + report.header.durationMinutes + ' minutes, '
    + report.header.participantCount + ' participants');
  lines.push('');
  lines.push('SCOPE');
  lines.push(report.scopeStatement);
  lines.push('');

  lines.push('CLAIMS');
  for (const record of report.perClaim) {

    lines.push('');
    lines.push('Claim ' + record.claimId + ' by ' + record.claimantName
      + ' (' + record.claimantLocalId + '), tiles: ' + record.tiles.join(', '));
    lines.push('  Possible border tiles: ' + textOrDash(record.possibleBorderTiles)
      + ', bordering claimants: ' + textOrDash(record.borderingClaimants));
    lines.push('  Votes: ' + (record.tallies ? JSON.stringify(record.tallies) : 'none yet'));
    lines.push('  Outcome: ' + record.outcome
      + (record.contested ? ' (contested, denials persist)' : '')
      + (record.wentToConflict ? ' (went to conflict)' : ''));
    lines.push('  Strength: ' + numberOrDash(record.strength)
      + ', scrutiny: ' + numberOrDash(record.scrutiny)
      + ', time to closure: ' + (record.secondsToClosure === null
        ? 'never closed'
        : Math.round(record.secondsToClosure) + 's'));

    if (record.smallGroupFlag) {
      lines.push('  SMALL GROUP FLAG: fewer than '
        + report.provisionalParameters.smallGroupVoterThreshold
        + ' voters. The aggregate result could reveal how an individual voted.');
    }
  }

  lines.push('');
  lines.push('SESSION AGGREGATES');
  lines.push('Total claims: ' + report.aggregates.totalClaims
    + ', closed: ' + report.aggregates.claimsClosed);
  lines.push('Outcomes: ' + JSON.stringify(report.aggregates.outcomeCounts));
  lines.push('Strength distribution: ' + report.aggregates.strengthValues.join(', ')
    + ' (mean ' + numberOrDash(report.aggregates.strengthMean) + ')');
  lines.push('Scrutiny distribution: ' + report.aggregates.scrutinyValues.join(', ')
    + ' (mean ' + numberOrDash(report.aggregates.scrutinyMean) + ')');
  lines.push('Conflicts: ' + report.aggregates.totalConflicts
    + ', resolutions: ' + JSON.stringify(report.aggregates.conflictOutcomes));
  lines.push('Average time to closure: '
    + (report.aggregates.averageSecondsToClosure === null
      ? '-'
      : Math.round(report.aggregates.averageSecondsToClosure) + 's'));

  lines.push('');
  lines.push('DESIGN BEHAVIOUR MEASURES');
  lines.push('Sparse border closures (scrutiny below ' + report.provisionalParameters.rhoMin + '): '
    + report.designBehaviour.sparseBorderClosures);
  lines.push('"I do not know" votes: ' + report.designBehaviour.whiteVoteCount
    + ' (' + shareText(report.designBehaviour.whiteVoteShare) + ' of all votes)');
  lines.push('Weak recognitions (strength below ' + report.provisionalParameters.sigmaMin + '): '
    + report.designBehaviour.weakRecognitions);
  lines.push('Claims that never closed: ' + report.designBehaviour.neverClosedClaims);
  lines.push('Recurring conflicts flagged: ' + report.designBehaviour.recurringConflicts);

  lines.push('');
  lines.push('PARTICIPATION (anonymity safe: counts only, never vote content)');
  for (const person of report.participation) {
    lines.push(person.name + ' (' + person.participantId + '): '
      + person.claimsMade + ' claims, '
      + person.votesCast + ' votes cast, '
      + person.abstentions + ' abstentions (White), '
      + person.ownClaimsRecognised + ' own claims recognised');
  }

  lines.push('');
  lines.push('PROVISIONAL PARAMETERS');
  lines.push(report.provisionalParameters.note);
  lines.push('sigma_min = ' + report.provisionalParameters.sigmaMin
    + ', rho_min = ' + report.provisionalParameters.rhoMin
    + ', small group threshold = ' + report.provisionalParameters.smallGroupVoterThreshold + ' voters');

  return lines.join('\n');
}


// ---- Tile history and voting rounds ----
//
// A tile can be claimed and voted on more than once: a first claim ties or
// is refused, the tile returns to claimable, someone claims it again, and
// so on until it settles. Each pass over a tile is a "round". This rebuilds,
// for every tile, the ordered list of rounds it went through and how each
// one ended, all from the event log.

function buildTileHistory(events, perClaim) {

  // The order each claim was created, so a tile's rounds read in time order.
  const claimCreationSeq = {};
  for (const event of events) {
    if (event.type === 'CLAIM') {
      claimCreationSeq[event.data.claimId] = event.seq;
    }
  }

  // The final state of every tile, from the last STATE event that touched it.
  const finalState = {};
  for (const event of events) {
    if (event.type === 'STATE') {
      for (const tileId of event.data.tiles) {
        finalState[tileId] = event.data.to;
      }
    }
  }

  // Group the per-claim records by the tiles they covered.
  const claimsByTile = {};
  for (const record of perClaim) {
    for (const tileId of record.tiles) {
      if (!claimsByTile[tileId]) claimsByTile[tileId] = [];
      claimsByTile[tileId].push(record);
    }
  }

  // One history per tile in the settlement, in a stable tile order.
  return activeFavela.tiles.map((tile) => {

    const tileId = tile.id;

    const claims = (claimsByTile[tileId] || [])
      .slice()
      .sort((a, b) => claimCreationSeq[a.claimId] - claimCreationSeq[b.claimId]);

    const rounds = claims.map((record, index) => ({
      round: index + 1,
      claimId: record.claimId,
      claimant: record.claimantName,
      outcome: record.outcome,
      contested: record.contested,
      wentToConflict: record.wentToConflict
    }));

    const state = finalState[tileId] || 'unclaimed';

    // The final holder is the claimant of the last recognised claim on the tile.
    let finalHolder = null;
    if (state === 'recognised') {
      const recognisedRounds = rounds.filter((r) => r.outcome === 'recognised');
      if (recognisedRounds.length > 0) {
        finalHolder = recognisedRounds[recognisedRounds.length - 1].claimant;
      }
    }

    return {
      tileId: tileId,
      // The source name from the Blender export, so the JSON report can
      // be traced back to the model (building_XX_floor_XX_unit_XX).
      label: tile.name,
      rounds: rounds,
      roundCount: rounds.length,
      finalState: state,
      finalHolder: finalHolder
    };
  });
}


// ---- The two voting histories, round by round ----

// One record per closed CONFIRMATION vote (a single claim judged by its
// bordering neighbours: confirm / deny / blank). Rounds are numbered in
// closure order. Voters are named — participation is public — but never
// linked to their value; the values appear only as tallies.
function buildConfirmationRounds(events, participants, claims) {

  const nameOf = (participantId) =>
    participants[participantId] ? participants[participantId].name : participantId;

  const claimComputes = events.filter(
    (event) => event.type === 'COMPUTE' && event.data.targetType === 'claim'
  );

  return claimComputes.map((compute, index) => {

    const d = compute.data;
    const claim = claims[d.claimId] || { tiles: [] };

    // Everyone who cast a counted vote on this claim before it closed.
    const voters = [...new Set(events
      .filter((event) => event.type === 'VOTE'
        && event.data.targetType === 'claim'
        && event.data.targetId === d.claimId
        && event.seq < compute.seq)
      .map((event) => nameOf(event.data.voterId)))];

    return {
      round: index + 1,
      claimId: d.claimId,
      claimant: claim.claimantId ? nameOf(claim.claimantId) : null,
      tiles: claim.tiles,
      borderingClaimants: d.borderingClaimants,
      voters: voters,
      votesCast: voters.length,
      tallies: d.tallies,
      outcome: d.outcome,
      contested: d.contested,
      strength: d.strength,
      scrutiny: d.scrutiny,
      smallGroupFlag: d.smallGroupFlag,
      closedAt: compute.at
    };
  });
}


// One record per closed DISPUTE (competing claims judged by the
// surrounding neighbours, the parties excluded). The party who claimed
// last — or who contested a recognised claim — is marked as the
// contester. Votes per party are tallies, never linked to a voter.
function buildDisputeRounds(events, participants, claims) {

  const nameOf = (participantId) =>
    participants[participantId] ? participants[participantId].name : participantId;

  const claimantNameOf = (claimId) => {
    const claim = claims[claimId];
    return claim ? nameOf(claim.claimantId) : null;
  };

  const claimSeq = {};
  for (const event of events) {
    if (event.type === 'CLAIM') claimSeq[event.data.claimId] = event.seq;
  }

  const contests = events.filter(
    (event) => event.type === 'CONTEST' && !event.data.recurringConflict
  );

  const conflictComputes = events.filter(
    (event) => event.type === 'COMPUTE' && event.data.targetType === 'conflict'
  );

  return conflictComputes.map((compute, index) => {

    const d = compute.data;

    // Who contested: the CONTEST event names it when a recognised claim
    // was challenged; otherwise the party who claimed last started it.
    const contest = contests.find((event) => event.data.conflictId === d.conflictId);
    const byCreation = [...d.claimIds].sort((a, b) => (claimSeq[a] || 0) - (claimSeq[b] || 0));
    const contesterClaimId = contest ? contest.data.byClaimId : byCreation[byCreation.length - 1];

    const tiles = d.tiles && d.tiles.length > 0
      ? d.tiles
      : [...new Set(d.claimIds.flatMap((id) => (claims[id] || { tiles: [] }).tiles))];

    const voters = [...new Set(events
      .filter((event) => event.type === 'VOTE'
        && event.data.targetType === 'conflict'
        && event.data.targetId === d.conflictId
        && event.seq < compute.seq)
      .map((event) => nameOf(event.data.voterId)))];

    return {
      round: index + 1,
      conflictId: d.conflictId,
      tiles: tiles,
      parties: d.claimIds.map((claimId) => ({
        claimId: claimId,
        claimant: claimantNameOf(claimId),
        role: claimId === contesterClaimId ? 'contested' : 'defended',
        votesFor: d.votesPerClaim[claimId] ?? 0,
        outcome: (d.perClaim.find((p) => p.claimId === claimId) || {}).outcome
      })),
      eligibleVoters: d.surroundingVoters,
      voters: voters,
      votesCast: voters.length,
      noneOfThemVotes: d.allUntrueVotes,
      blankVotes: d.whiteVotes,
      outcome: d.outcome,
      winner: d.winnerClaimId ? claimantNameOf(d.winnerClaimId) : null,
      smallGroupFlag: d.smallGroupFlag,
      closedAt: compute.at
    };
  });
}


// A short summary of how many rounds the settlement needed to settle.
function buildRoundsSummary(tileHistory) {

  const touched = tileHistory.filter((t) => t.roundCount > 0);

  const maxRounds = touched.reduce((max, t) => Math.max(max, t.roundCount), 0);

  // How many tiles took exactly r rounds, for r = 1..maxRounds.
  const tilesByRoundCount = {};
  for (let r = 1; r <= maxRounds; r++) {
    tilesByRoundCount[r] = touched.filter((t) => t.roundCount === r).length;
  }

  return {
    maxRounds: maxRounds,
    tilesClaimedAtLeastOnce: touched.length,
    tilesSettledInOneRound: touched.filter((t) => t.roundCount === 1).length,
    tilesNeedingMultipleRounds: touched.filter((t) => t.roundCount > 1).length,
    tilesRecognised: tileHistory.filter((t) => t.finalState === 'recognised').length,
    tilesStillOpenOrReleased: tileHistory.filter(
      (t) => t.roundCount > 0 && t.finalState !== 'recognised'
    ).length,
    tilesByRoundCount: tilesByRoundCount
  };
}


// ---- The readable narrative ----
//
// A plain English account of the session, built from the report data.
// This is the offline fallback for the report narrative. When an AI key
// is configured the same facts are handed to the model for a smoother
// telling, but the facts are identical, so the two never disagree.

export function buildReportNarrative(report) {

  const parts = [];

  const people = report.participation;
  const names = people.map((p) => p.name);

  // Who was there.
  if (people.length === 0) {
    return 'No one joined this session, so nothing was claimed or voted on.';
  }

  const nameList = names.length === 1
    ? names[0]
    : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];

  parts.push(
    people.length + ' people took part in this session: ' + nameList + '. '
    + 'Together they made ' + report.aggregates.totalClaims + ' claim'
    + (report.aggregates.totalClaims === 1 ? '' : 's') + ' on the block.'
  );

  // Who claimed what, and how it went.
  for (const claim of report.perClaim) {

    const where = claim.tiles.join(', ');
    let sentence = claim.claimantName + ' claimed ' + where + '. ';

    if (claim.outcome === 'recognised') {
      sentence += 'The neighbours recognised it'
        + (claim.contested ? ', though some denied it and those denials stay on the record' : '')
        + ' (strength ' + numberOrDash(claim.strength) + ', scrutiny ' + numberOrDash(claim.scrutiny) + ').';
    } else if (claim.outcome === 'refuted') {
      sentence += 'The neighbours refused it, so the space returned to being claimable.';
    } else if (claim.outcome === 'tie') {
      sentence += 'The vote tied, so the space returned to being claimable.';
    } else if (claim.outcome === 'no-knowledge') {
      sentence += 'No neighbour had the knowledge to judge it, so it was flagged for outside resolution.';
    } else if (claim.outcome === 'unresolved') {
      sentence += 'The dispute did not resolve, so the space returned to being claimable.';
    } else {
      sentence += 'It never closed during the session.';
    }

    if (claim.wentToConflict) {
      sentence += ' This claim went through a dispute with a neighbouring claim.';
    }

    parts.push(sentence);
  }

  // Disputes overall.
  if (report.aggregates.totalConflicts > 0) {
    parts.push(
      'There ' + (report.aggregates.totalConflicts === 1 ? 'was 1 dispute' : 'were ' + report.aggregates.totalConflicts + ' disputes')
      + ' over shared space, resolved as follows: ' + JSON.stringify(report.aggregates.conflictOutcomes) + '.'
    );
  } else {
    parts.push('No two people claimed the same space, so there were no disputes.');
  }

  // What the session shows about the procedure.
  const findings = report.designBehaviour;
  parts.push(
    'In terms of the procedure itself: ' + findings.sparseBorderClosures + ' claim'
    + (findings.sparseBorderClosures === 1 ? '' : 's') + ' closed with a thin, sparsely claimed border; '
    + findings.whiteVoteCount + ' "I do not know" vote'
    + (findings.whiteVoteCount === 1 ? ' was' : 's were') + ' cast; '
    + findings.weakRecognitions + ' recognition'
    + (findings.weakRecognitions === 1 ? ' was' : 's were') + ' weak; and '
    + findings.neverClosedClaims + ' claim'
    + (findings.neverClosedClaims === 1 ? ' never' : 's never') + ' closed.'
  );

  return parts.join('\n\n');
}


// ---- Small helpers ----

function mean(values) {
  if (values.length === 0) return null;
  return round3(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function valueOrEmpty(value) {
  return value === null || value === undefined ? '' : value;
}

function textOrDash(value) {
  return value === null || value === undefined ? '-' : value;
}

function numberOrDash(value) {
  return value === null || value === undefined ? '-' : round3(value);
}

function shareText(share) {
  return share === null ? '-' : Math.round(share * 100) + '%';
}

function csvSafe(text) {
  if (text === null || text === undefined) return '';
  return '"' + String(text).replaceAll('"', '""') + '"';
}
