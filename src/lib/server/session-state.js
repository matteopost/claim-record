// The shared session state and the simulated ledger.
//
// This is the one place where anything changes. All state lives in server
// memory and is persisted to data/session.json after every change, so a
// session survives a restart. Every meaningful action appends an event to
// the ledger, which is append only: nothing is ever modified or erased.
//
// The ledger is SIMULATED. There is no hashing, no signatures, and no
// consensus. In the real system, per Blockchain_Model.md, votes would be
// anonymous cryptographic proofs; here anonymity is plain server side
// bookkeeping: vote values are stored for computation and reporting only,
// and are never sent to any screen in a way that identifies a voter.

import fs from 'node:fs';
import path from 'node:path';

import { activeFavela, setActiveBlock } from './active-block.js';
import { DEFAULT_BLOCK_ID, getBlock } from '$lib/blocks.js';
import {
  borderingClaimants,
  conflictEligibleVoters,
  isStandingClaim,
  possibleBorderCount
} from './standing.js';
import { computeConfirmationOutcome, computeConflictOutcome } from './voting-rules.js';
import { SMALL_GROUP_THRESHOLD } from './config.js';
import { broadcastToAllClients } from './live-updates.js';
import { buildPublicSnapshot } from './snapshot.js';


// ---- Persistence ----

const DATA_FOLDER = path.resolve('data');
const DATA_FILE = path.join(DATA_FOLDER, 'session.json');
const ARCHIVE_FOLDER = path.join(DATA_FOLDER, 'archive');


// A brand new, completely empty session on whichever block is loaded.
// Nothing is staged: participants create every claim themselves.
function createEmptySession() {

  const emptyTileStates = {};

  for (const tile of activeFavela.tiles) {
    emptyTileStates[tile.id] = 'unclaimed';
  }

  return {
    sessionId: 'S-' + Date.now().toString(36).toUpperCase(),
    startedAt: new Date().toISOString(),

    // Which Maré block this session runs on.
    blockId: activeFavela.blockId,

    participants: [],
    claims: [],
    conflicts: [],

    // Cast votes, kept off the public ledger view. Each entry is
    // { targetType, targetId, voterId, value, at }.
    votes: [],

    // Current state of every tile: unclaimed, pending, recognised,
    // in-conflict, reclaimable, flagged.
    tileStates: emptyTileStates,

    // How many times each tile has ended in a tie or unresolved conflict.
    // Two or more means a recurring conflict, which flags the tile.
    tileConflictFailures: {},

    // The append only event log: REGISTER, CLAIM, VOTE, COMPUTE,
    // STATE, CONTEST, EXPORT.
    ledger: []
  };
}


function loadSessionFromDisk() {

  try {
    if (fs.existsSync(DATA_FILE)) {
      const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      // Load the block this saved session ran on, so tiles and adjacency match.
      setActiveBlock(saved.blockId || DEFAULT_BLOCK_ID);
      return saved;
    }
  } catch (error) {
    console.error('Could not read the saved session, starting fresh.', error);
  }

  return createEmptySession();
}


function persistSessionToDisk() {

  fs.mkdirSync(DATA_FOLDER, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(session, null, 2));
}


// The single live session object.
let session = loadSessionFromDisk();


export function getSession() {
  return session;
}


// Persist, then push the fresh public snapshot to every connected device.
function saveAndBroadcast() {

  persistSessionToDisk();
  broadcastToAllClients(buildPublicSnapshot(session));
}


// ---- The ledger ----

// Append one event. Events are numbered, timestamped, and never touched
// again. This is the record layer of the specification, simulated.
function appendLedgerEvent(type, data) {

  const event = {
    seq: session.ledger.length + 1,
    at: new Date().toISOString(),
    type: type,
    data: data
  };

  session.ledger.push(event);

  return event;
}


// ---- Step 1: register ----

export function joinParticipant(displayName) {

  const cleanName = String(displayName || '').trim().slice(0, 24);

  if (cleanName.length === 0) {
    return { error: 'Please enter a display name.' };
  }

  const participant = {
    id: 'p' + (session.participants.length + 1),
    name: cleanName,
    joinedAt: new Date().toISOString()
  };

  session.participants.push(participant);

  appendLedgerEvent('REGISTER', {
    participantId: participant.id,
    name: participant.name
  });

  saveAndBroadcast();

  return { participant: participant };
}


// ---- Step 1: compose and claim ----

export function submitClaim(participantId, tileIds) {

  const participant = session.participants.find((p) => p.id === participantId);

  if (!participant) {
    return { error: 'Unknown participant. Please join again.' };
  }

  if (!Array.isArray(tileIds) || tileIds.length === 0) {
    return { error: 'Select at least one tile.' };
  }

  // One property per person. While a person already holds a live claim
  // (waiting for its vote, in a dispute, or recognised) they cannot open
  // another one. Only once a claim of theirs is refused and its tiles
  // return to claimable can they claim again, to win those tiles back.
  const hasLiveClaim = session.claims.some(
    (claim) => claim.claimantId === participant.id
      && ['pending', 'in-conflict', 'recognised'].includes(claim.status)
  );

  if (hasLiveClaim) {
    return { error: 'You already hold a claim. You can claim again only after one of your tiles is released.' };
  }

  const validTileIds = new Set(activeFavela.tiles.map((tile) => tile.id));

  for (const tileId of tileIds) {

    if (!validTileIds.has(tileId)) {
      return { error: 'Unknown tile: ' + tileId };
    }

    if (session.tileStates[tileId] === 'flagged') {
      return { error: 'Tile ' + tileId + ' is flagged for external resolution and cannot be claimed.' };
    }

    // A recognised tile is settled for this session and cannot be claimed.
    // Claimable states are unclaimed, reclaimable, pending, or in-conflict.
    if (session.tileStates[tileId] === 'recognised') {
      return { error: 'Tile ' + tileId + ' is already recognised and cannot be claimed.' };
    }
  }

  const claim = {
    id: 'c' + (session.claims.length + 1),
    claimantId: participant.id,
    tiles: [...new Set(tileIds)],
    createdAt: new Date().toISOString(),

    status: 'pending',
    conflictId: null,
    wentToConflict: false,

    // Filled at closure.
    outcome: null,
    contested: false,
    tallies: null,
    strength: null,
    scrutiny: null,
    borderingClaimantCount: null,
    possibleBorderTiles: possibleBorderCount(tileIds),
    closedAt: null,
    lastChangeAt: new Date().toISOString()
  };

  session.claims.push(claim);

  // The claim is public: the claimant and the tiles are fully visible.
  appendLedgerEvent('CLAIM', {
    claimId: claim.id,
    participantId: participant.id,
    tiles: claim.tiles
  });

  // Does the new claim share any tile with a standing claim?
  // If yes, the space is contested and K is 2 or more.
  const overlappingClaims = session.claims.filter((other) =>
    other.id !== claim.id
    && isStandingClaim(other)
    && other.tiles.some((tileId) => claim.tiles.includes(tileId))
  );

  if (overlappingClaims.length > 0) {
    formOrJoinConflict(claim, overlappingClaims);
  } else {
    setTileStates(claim.tiles, 'pending', 'claim-opened', claim.id);
  }

  // A new claim can change who has standing on other open claims,
  // so re-check every closure condition.
  checkAllClosures();

  saveAndBroadcast();

  return { claim: claim };
}


// ---- Conflict formation, K of two or more ----

function formOrJoinConflict(newClaim, overlappingClaims) {

  // Gather every claim pulled into this conflict: the new claim, the
  // claims it overlaps, and the members of any open conflict those
  // claims were already in. Everything merges into one conflict.
  const involvedClaimIds = new Set([newClaim.id]);

  for (const overlapping of overlappingClaims) {
    involvedClaimIds.add(overlapping.id);

    const existingConflict = session.conflicts.find(
      (conflict) => conflict.status === 'open' && conflict.claimIds.includes(overlapping.id)
    );

    if (existingConflict) {
      existingConflict.claimIds.forEach((id) => involvedClaimIds.add(id));
      existingConflict.status = 'merged';
    }
  }

  const conflict = {
    id: 'x' + (session.conflicts.length + 1),
    claimIds: [...involvedClaimIds],
    createdAt: new Date().toISOString(),
    status: 'open',
    outcome: null,
    winnerClaimId: null,
    closedAt: null
  };

  session.conflicts.push(conflict);

  const involvedClaims = session.claims.filter((claim) => involvedClaimIds.has(claim.id));

  for (const claim of involvedClaims) {

    // A recognised claim pulled back into dispute is a contestation:
    // recognition is provisional and reopens, spec step 5.
    if (claim.status === 'recognised') {
      appendLedgerEvent('CONTEST', {
        conflictId: conflict.id,
        challengedClaimId: claim.id,
        byClaimId: newClaim.id
      });
    }

    claim.status = 'in-conflict';
    claim.conflictId = conflict.id;
    claim.wentToConflict = true;
    claim.lastChangeAt = new Date().toISOString();
  }

  // Confirmation votes already cast on these claims no longer apply:
  // the question has changed from "is this claim true" to "which claim
  // is true". The old VOTE events stay on the ledger forever, but they
  // are excluded from computation. This is a documented simplification.
  session.votes = session.votes.filter((vote) => {

    const votedOnInvolvedClaim = vote.targetType === 'claim' && involvedClaimIds.has(vote.targetId);
    const votedOnMergedConflict = vote.targetType === 'conflict'
      && session.conflicts.some((c) => c.status === 'merged' && c.id === vote.targetId);

    return !votedOnInvolvedClaim && !votedOnMergedConflict;
  });

  // Every tile of every involved claim is now in conflict.
  const allConflictTiles = [...new Set(involvedClaims.flatMap((claim) => claim.tiles))];
  setTileStates(allConflictTiles, 'in-conflict', 'conflict-formed', conflict.id);
}


// ---- Step 2: vote ----

export function castVote(participantId, targetType, targetId, value) {

  const participant = session.participants.find((p) => p.id === participantId);

  if (!participant) {
    return { error: 'Unknown participant. Please join again.' };
  }

  const alreadyVoted = session.votes.some(
    (vote) => vote.targetType === targetType && vote.targetId === targetId && vote.voterId === participantId
  );

  if (alreadyVoted) {
    return { error: 'You have already voted on this.' };
  }

  if (targetType === 'claim') {

    const claim = session.claims.find((c) => c.id === targetId);

    if (!claim || claim.status !== 'pending') {
      return { error: 'This claim is not open for voting.' };
    }

    // Standing: only bordering claimants may vote, spec principle 5.2.
    const eligible = borderingClaimants(claim, session.claims);

    if (!eligible.has(participantId)) {
      return { error: 'You do not border this claim, so you cannot vote on it.' };
    }

    if (!['true', 'false', 'white'].includes(value)) {
      return { error: 'Invalid vote value.' };
    }

  } else if (targetType === 'conflict') {

    const conflict = session.conflicts.find((c) => c.id === targetId);

    if (!conflict || conflict.status !== 'open') {
      return { error: 'This conflict is not open for voting.' };
    }

    const conflictClaims = session.claims.filter((c) => conflict.claimIds.includes(c.id));
    const eligible = conflictEligibleVoters(conflictClaims, session.claims);

    if (!eligible.has(participantId)) {
      return { error: 'You are not an eligible surrounding neighbour for this conflict.' };
    }

    const validValues = [...conflict.claimIds, 'all-untrue', 'white'];

    if (!validValues.includes(value)) {
      return { error: 'Invalid vote value.' };
    }

  } else {
    return { error: 'Unknown vote target.' };
  }

  session.votes.push({
    targetType: targetType,
    targetId: targetId,
    voterId: participantId,
    value: value,
    at: new Date().toISOString()
  });

  // The VOTE event stores the value for computation and for the session
  // report only. No screen ever shows this value next to a voter: the
  // observer ledger and all live views show tallies and outcomes only.
  appendLedgerEvent('VOTE', {
    targetType: targetType,
    targetId: targetId,
    voterId: participantId,
    value: value
  });

  checkAllClosures();

  saveAndBroadcast();

  return { ok: true };
}


// ---- Step 3: closure and outcome ----

// A vote closes when ALL existing bordering claimants have voted:
// T + F + W = N(c). Closing one claim can remove a refuted claimant's
// standing on another claim, which can close that one too, so this
// loops until nothing more closes.
function checkAllClosures() {

  let somethingClosed = true;
  let safetyCounter = 0;

  while (somethingClosed && safetyCounter < 20) {

    somethingClosed = false;
    safetyCounter = safetyCounter + 1;

    // Open conflicts first, then single pending claims.
    for (const conflict of session.conflicts) {

      if (conflict.status !== 'open') continue;

      const conflictClaims = session.claims.filter((c) => conflict.claimIds.includes(c.id));
      const eligible = conflictEligibleVoters(conflictClaims, session.claims);

      if (eligible.size === 0) continue; // nobody has standing yet, stays open

      const everyEligibleVoted = [...eligible].every((voterId) =>
        session.votes.some((vote) =>
          vote.targetType === 'conflict' && vote.targetId === conflict.id && vote.voterId === voterId
        )
      );

      if (everyEligibleVoted) {
        closeConflict(conflict, conflictClaims, eligible);
        somethingClosed = true;
      }
    }

    for (const claim of session.claims) {

      if (claim.status !== 'pending') continue;

      const eligible = borderingClaimants(claim, session.claims);

      if (eligible.size === 0) continue; // spec case 6: N = 0, waits as pending

      const everyEligibleVoted = [...eligible].every((voterId) =>
        session.votes.some((vote) =>
          vote.targetType === 'claim' && vote.targetId === claim.id && vote.voterId === voterId
        )
      );

      if (everyEligibleVoted) {
        closeConfirmationVote(claim, eligible);
        somethingClosed = true;
      }
    }
  }
}


// Close a single claim vote, K equals one. Spec step 3.1.
function closeConfirmationVote(claim, eligibleVoterIds) {

  // Count only votes from people who hold standing right now,
  // so that T + F + W = N holds exactly at closure.
  const countedVotes = session.votes.filter((vote) =>
    vote.targetType === 'claim'
    && vote.targetId === claim.id
    && eligibleVoterIds.has(vote.voterId)
  );

  const trueVotes = countedVotes.filter((vote) => vote.value === 'true').length;
  const falseVotes = countedVotes.filter((vote) => vote.value === 'false').length;
  const whiteVotes = countedVotes.filter((vote) => vote.value === 'white').length;

  const bordering = eligibleVoterIds.size;              // N(c)
  const possibleBorder = claim.possibleBorderTiles;     // P(c)

  const { outcome, contested } = computeConfirmationOutcome(trueVotes, falseVotes);

  // Strength: confirmations over bordering claimants, sigma = T / N.
  const strength = trueVotes / bordering;

  // Scrutiny: bordering claimants over possible border tiles, rho = N / P.
  const scrutiny = possibleBorder > 0 ? bordering / possibleBorder : null;

  const closedAt = new Date().toISOString();
  const secondsToClosure = (new Date(closedAt) - new Date(claim.createdAt)) / 1000;

  claim.status = outcome;
  claim.outcome = outcome;
  claim.contested = contested;
  claim.tallies = { true: trueVotes, false: falseVotes, white: whiteVotes };
  claim.strength = strength;
  claim.scrutiny = scrutiny;
  claim.borderingClaimantCount = bordering;
  claim.closedAt = closedAt;
  claim.lastChangeAt = closedAt;

  appendLedgerEvent('COMPUTE', {
    targetType: 'claim',
    claimId: claim.id,
    tallies: claim.tallies,
    borderingClaimants: bordering,
    possibleBorderTiles: possibleBorder,
    outcome: outcome,
    contested: contested,
    strength: strength,
    scrutiny: scrutiny,
    secondsToClosure: secondsToClosure,
    smallGroupFlag: countedVotes.length < SMALL_GROUP_THRESHOLD
  });

  // Step 4: the outcome drives the tile state transition.
  if (outcome === 'recognised') {
    setTileStates(claim.tiles, 'recognised', 'claim-recognised', claim.id);
  } else if (outcome === 'refuted') {
    setTileStates(claim.tiles, 'reclaimable', 'claim-refuted', claim.id);
  } else if (outcome === 'tie') {
    registerConflictFailure(claim.tiles);
    setTileStatesWithRecurrenceCheck(claim.tiles, 'claim-tie', claim.id);
  } else if (outcome === 'no-knowledge') {
    // Nobody had knowledge: flagged for resolution outside the system.
    setTileStates(claim.tiles, 'flagged', 'no-community-knowledge', claim.id);
  }
}


// Close a conflict vote, K of two or more. Spec step 3.2.
function closeConflict(conflict, conflictClaims, eligibleVoterIds) {

  const countedVotes = session.votes.filter((vote) =>
    vote.targetType === 'conflict'
    && vote.targetId === conflict.id
    && eligibleVoterIds.has(vote.voterId)
  );

  // Tally the votes for each competing claim, plus All untrue and White.
  const votesPerClaim = {};

  for (const claim of conflictClaims) {
    votesPerClaim[claim.id] = 0;
  }

  let allUntrueVotes = 0;
  let whiteVotes = 0;

  for (const vote of countedVotes) {

    if (vote.value === 'all-untrue') {
      allUntrueVotes = allUntrueVotes + 1;
    } else if (vote.value === 'white') {
      whiteVotes = whiteVotes + 1;
    } else {
      votesPerClaim[vote.value] = votesPerClaim[vote.value] + 1;
    }
  }

  const surroundingVoters = eligibleVoterIds.size; // N*

  const result = computeConflictOutcome(votesPerClaim, allUntrueVotes);

  const closedAt = new Date().toISOString();

  conflict.status = 'closed';
  conflict.outcome = result.outcome;
  conflict.winnerClaimId = result.winnerClaimId;
  conflict.closedAt = closedAt;

  // Per-claim bookkeeping, and the per-claim entries for the COMPUTE event.
  const perClaimRecords = [];

  for (const claim of conflictClaims) {

    const isWinner = claim.id === result.winnerClaimId;

    // Each claim keeps its own scrutiny, over its own border.
    const ownBordering = borderingClaimants(claim, session.claims).size;
    const ownScrutiny = claim.possibleBorderTiles > 0 ? ownBordering / claim.possibleBorderTiles : null;

    claim.tallies = { votesFor: votesPerClaim[claim.id], allUntrue: allUntrueVotes, white: whiteVotes };
    claim.borderingClaimantCount = ownBordering;
    claim.scrutiny = ownScrutiny;
    claim.closedAt = closedAt;
    claim.lastChangeAt = closedAt;

    if (isWinner) {
      // Winner strength: sigma = v(1) / N*, spec 3.2.
      claim.status = 'recognised';
      claim.outcome = 'recognised';
      claim.contested = true; // it was disputed, and that stays visible
      claim.strength = surroundingVoters > 0 ? votesPerClaim[claim.id] / surroundingVoters : null;
    } else if (result.outcome === 'winner' || result.outcome === 'all-refuted') {
      claim.status = 'refuted';
      claim.outcome = 'refuted';
      claim.strength = null;
    } else {
      claim.status = 'unresolved';
      claim.outcome = 'unresolved';
      claim.strength = null;
    }

    perClaimRecords.push({
      claimId: claim.id,
      votesFor: votesPerClaim[claim.id],
      outcome: claim.outcome,
      strength: claim.strength,
      scrutiny: ownScrutiny,
      borderingClaimants: ownBordering,
      possibleBorderTiles: claim.possibleBorderTiles
    });
  }

  const oldestCreation = conflictClaims
    .map((claim) => new Date(claim.createdAt).getTime())
    .sort()[0];

  appendLedgerEvent('COMPUTE', {
    targetType: 'conflict',
    conflictId: conflict.id,
    claimIds: conflict.claimIds,
    votesPerClaim: votesPerClaim,
    allUntrueVotes: allUntrueVotes,
    whiteVotes: whiteVotes,
    surroundingVoters: surroundingVoters,
    outcome: result.outcome,
    winnerClaimId: result.winnerClaimId,
    perClaim: perClaimRecords,
    secondsToClosure: (new Date(closedAt).getTime() - oldestCreation) / 1000,
    smallGroupFlag: countedVotes.length < SMALL_GROUP_THRESHOLD
  });

  // Step 4: tile transitions.
  if (result.outcome === 'winner') {

    const winner = conflictClaims.find((claim) => claim.id === result.winnerClaimId);
    const winnerTiles = new Set(winner.tiles);

    setTileStates(winner.tiles, 'recognised', 'conflict-winner', conflict.id);

    // Losing tiles that the winner does not hold return to claimable.
    const losingTiles = conflictClaims
      .filter((claim) => claim.id !== winner.id)
      .flatMap((claim) => claim.tiles)
      .filter((tileId) => !winnerTiles.has(tileId));

    setTileStates([...new Set(losingTiles)], 'reclaimable', 'conflict-loser', conflict.id);

  } else {

    // All refuted, tie, or no support: every tile returns to claimable.
    const allTiles = [...new Set(conflictClaims.flatMap((claim) => claim.tiles))];

    if (result.outcome !== 'all-refuted') {
      // Ties and unresolved conflicts count toward recurrence.
      registerConflictFailure(allTiles);
    }

    setTileStatesWithRecurrenceCheck(allTiles, 'conflict-' + result.outcome, conflict.id);
  }
}


// ---- Step 4: tile state transitions ----

function setTileStates(tileIds, newState, reason, referenceId) {

  for (const tileId of tileIds) {
    session.tileStates[tileId] = newState;
  }

  appendLedgerEvent('STATE', {
    tiles: tileIds,
    to: newState,
    reason: reason,
    referenceId: referenceId
  });
}


// Remember that these tiles just ended in a tie or unresolved conflict.
function registerConflictFailure(tileIds) {

  for (const tileId of tileIds) {
    const current = session.tileConflictFailures[tileId] || 0;
    session.tileConflictFailures[tileId] = current + 1;
  }
}


// After a tie or unresolved conflict, tiles normally return to claimable.
// But if the same tile has failed twice or more, that is a recurring
// conflict: the system stops looping and flags it for resolution outside
// the system, spec III.C.3.
function setTileStatesWithRecurrenceCheck(tileIds, reason, referenceId) {

  const recurringTiles = tileIds.filter((tileId) => (session.tileConflictFailures[tileId] || 0) >= 2);
  const normalTiles = tileIds.filter((tileId) => (session.tileConflictFailures[tileId] || 0) < 2);

  if (normalTiles.length > 0) {
    setTileStates(normalTiles, 'reclaimable', reason, referenceId);
  }

  if (recurringTiles.length > 0) {
    setTileStates(recurringTiles, 'flagged', 'recurring-conflict', referenceId);

    appendLedgerEvent('CONTEST', {
      recurringConflict: true,
      tiles: recurringTiles,
      referenceId: referenceId
    });
  }
}


// ---- Step 6: export ----

export function recordExport(what) {

  appendLedgerEvent('EXPORT', { what: what });

  saveAndBroadcast();
}


// ---- Session reset, observer control ----

function archiveCurrentSessionFile() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      fs.mkdirSync(ARCHIVE_FOLDER, { recursive: true });
      fs.renameSync(DATA_FILE, path.join(ARCHIVE_FOLDER, session.sessionId + '.json'));
    }
  } catch (error) {
    console.error('Could not archive the old session file.', error);
  }
}


// Reset the session, keeping the same block.
export function resetSession() {

  archiveCurrentSessionFile();
  session = createEmptySession();
  saveAndBroadcast();

  return { ok: true };
}


// The observer chooses which Maré block to run: the full block or one of
// the four quadrant crops, sized to the group. Switching ALWAYS starts a
// fresh, empty session on the chosen block — the current session file is
// archived first, exactly like a reset. The observer UI asks for
// confirmation before calling this mid-session.
export function selectBlock(blockId) {

  const block = getBlock(blockId);

  archiveCurrentSessionFile();
  setActiveBlock(block.id);
  session = createEmptySession();
  saveAndBroadcast();

  return { ok: true, blockId: block.id };
}
