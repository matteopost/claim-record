// The public snapshot.
//
// This is the ONLY shape of the session that ever leaves the server.
// It carries everything the three surfaces need, and it protects the
// vote privacy principle: individual vote values are stripped out.
// Only tallies, outcomes, and derived measures travel to clients.
//
// One deliberate, documented simplification: the snapshot does say WHO
// has already voted on what (never HOW), because the participant screen
// needs to show "you have voted" and the closure rule itself depends on
// who has voted. Participation is treated as visible, content as private.

import { borderingClaimants, conflictEligibleVoters, conflictTilesOf } from './standing.js';
import { SIGMA_MIN, RHO_MIN, SMALL_GROUP_THRESHOLD } from './config.js';
import { participantColorForIndex } from '$lib/colors.js';
import { activeFavela } from './active-block.js';
import { isOnline } from './presence.js';


export function buildPublicSnapshot(session) {

  // Live tallies per open target, counts only, no voter identity.
  // Claim ballots are per tile, so the tallies carry a per-tile breakdown
  // plus the aggregate sums every panel can show at a glance.
  function talliesForClaim(claim) {

    const votes = session.votes.filter((v) => v.targetType === 'claim' && v.targetId === claim.id);

    const perTile = {};
    for (const tileId of claim.tiles) perTile[tileId] = { true: 0, false: 0, white: 0 };

    const aggregate = { true: 0, false: 0, white: 0 };

    for (const vote of votes) {
      for (const tileId of claim.tiles) {
        const chosen = vote.values ? vote.values[tileId] : vote.value;
        if (perTile[tileId][chosen] !== undefined) {
          perTile[tileId][chosen] += 1;
          aggregate[chosen] += 1;
        }
      }
    }

    return { ...aggregate, perTile: perTile };
  }

  function talliesForConflict(conflict) {

    const votes = session.votes.filter((v) => v.targetType === 'conflict' && v.targetId === conflict.id);

    const perClaim = {};
    for (const claimId of conflict.claimIds) {
      perClaim[claimId] = votes.filter((v) => v.value === claimId).length;
    }

    return {
      perClaim: perClaim,
      allUntrue: votes.filter((v) => v.value === 'all-untrue').length,
      white: votes.filter((v) => v.value === 'white').length
    };
  }

  // Who still owes a vote where. Built per participant so each phone can
  // show its own pending vote requests with one lookup.
  const voteRequests = {};
  const votedTargets = {};

  for (const participant of session.participants) {
    voteRequests[participant.id] = [];
    votedTargets[participant.id] = [];
  }

  for (const vote of session.votes) {
    if (votedTargets[vote.voterId]) {
      votedTargets[vote.voterId].push(vote.targetType + ':' + vote.targetId);
    }
  }

  for (const claim of session.claims) {

    if (claim.status !== 'pending') continue;

    const eligible = borderingClaimants(claim, session.claims);

    for (const voterId of eligible) {

      const alreadyVoted = session.votes.some(
        (v) => v.targetType === 'claim' && v.targetId === claim.id && v.voterId === voterId
      );

      if (!alreadyVoted && voteRequests[voterId]) {
        voteRequests[voterId].push({ kind: 'claim', targetId: claim.id });
      }
    }
  }

  for (const conflict of session.conflicts) {

    if (conflict.status !== 'open') continue;

    const conflictClaims = session.claims.filter((c) => conflict.claimIds.includes(c.id));
    const eligible = conflictEligibleVoters(conflictTilesOf(conflict, conflictClaims), conflictClaims, session.claims);

    for (const voterId of eligible) {

      const alreadyVoted = session.votes.some(
        (v) => v.targetType === 'conflict' && v.targetId === conflict.id && v.voterId === voterId
      );

      if (!alreadyVoted && voteRequests[voterId]) {
        voteRequests[voterId].push({ kind: 'conflict', targetId: conflict.id });
      }
    }
  }

  // The ledger, scrubbed for display: VOTE events lose the voter and
  // the value. The full raw log is only available through the export.
  const scrubbedLedger = session.ledger.map((event) => {

    if (event.type === 'VOTE') {
      return {
        seq: event.seq,
        at: event.at,
        type: 'VOTE',
        data: { targetType: event.data.targetType, targetId: event.data.targetId }
      };
    }

    return event;
  });

  return {
    sessionId: session.sessionId,
    startedAt: session.startedAt,
    serverNow: new Date().toISOString(),

    // The block this session runs on. Only its identity travels here —
    // the geometry (tile meshes, terrain) ships with the client bundle
    // and is looked up by id, because this snapshot is polled every
    // second by every device and must stay light.
    block: {
      id: activeFavela.blockId,
      name: activeFavela.blockName
    },

    participants: session.participants.map((participant, index) => ({
      id: participant.id,
      name: participant.name,
      joinedAt: participant.joinedAt,
      // The identity colour, assigned by join order, used on the observer map.
      color: participantColorForIndex(index),
      claimsMade: session.claims.filter((c) => c.claimantId === participant.id).length,
      // Whether this person's phone has polled in the last few seconds.
      online: isOnline(participant.id)
    })),

    tileStates: session.tileStates,

    claims: session.claims.map((claim) => ({
      id: claim.id,
      claimantId: claim.claimantId,
      claimantName: (session.participants.find((p) => p.id === claim.claimantId) || {}).name,
      tiles: claim.tiles,
      // What was originally asked for, when a closure kept only part of it.
      tilesClaimed: claim.tilesClaimed || claim.tiles,
      // Tiles already won in a dispute (settled, not balloted again), and
      // the tiles a neighbour's confirmation ballot must cover.
      wonTiles: claim.wonTiles || [],
      ballotTiles: claim.tiles.filter((t) => !(claim.wonTiles || []).includes(t)),
      status: claim.status,
      outcome: claim.outcome,
      contested: claim.contested,
      conflictId: claim.conflictId,
      wentToConflict: claim.wentToConflict,
      createdAt: claim.createdAt,
      closedAt: claim.closedAt,
      lastChangeAt: claim.lastChangeAt,
      strength: claim.strength,
      scrutiny: claim.scrutiny,
      borderingClaimants: claim.status === 'pending'
        ? borderingClaimants(claim, session.claims).size
        : claim.borderingClaimantCount,
      possibleBorderTiles: claim.possibleBorderTiles,
      finalTallies: claim.tallies,
      liveTallies: claim.status === 'pending' ? talliesForClaim(claim) : null,
      votesCast: session.votes.filter((v) => v.targetType === 'claim' && v.targetId === claim.id).length,
      // The property's registration number, once its title is recognised.
      matricula: claim.matricula || null
    })),

    conflicts: session.conflicts.map((conflict) => {

      const conflictClaims = session.claims.filter((c) => conflict.claimIds.includes(c.id));
      const eligible = conflict.status === 'open'
        ? conflictEligibleVoters(conflictTilesOf(conflict, conflictClaims), conflictClaims, session.claims)
        : new Set();

      return {
        id: conflict.id,
        claimIds: conflict.claimIds,
        // The DISPUTED tiles only — the overlap, never whole properties.
        tiles: conflictTilesOf(conflict, conflictClaims),
        status: conflict.status,
        outcome: conflict.outcome,
        winnerClaimId: conflict.winnerClaimId,
        createdAt: conflict.createdAt,
        closedAt: conflict.closedAt,
        liveTallies: conflict.status === 'open' ? talliesForConflict(conflict) : null,
        eligibleVoterCount: eligible.size,
        votesCast: session.votes.filter((v) => v.targetType === 'conflict' && v.targetId === conflict.id).length
      };
    }),

    ledger: scrubbedLedger,

    voteRequests: voteRequests,
    votedTargets: votedTargets,

    // Provisional parameters, shown so no screen presents them as settled.
    parameters: {
      sigmaMin: SIGMA_MIN,
      rhoMin: RHO_MIN,
      smallGroupThreshold: SMALL_GROUP_THRESHOLD
    }
  };
}
