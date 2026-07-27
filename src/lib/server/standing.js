// Borders and standing.
//
// This file implements section 4 of System_Design_Specification.md:
// the border of a claim, the bordering claimants B(c), the number of
// existing bordering claimants N(c), and the number of possible
// bordering tiles P(c). Standing to vote is derived ONLY from these
// functions, with no manual setup and no external register.

import { activeFavela } from './active-block.js';


// Border(c) = every tile NOT in the claim that is adjacent to a tile
// that IS in the claim. This is the ring of tiles around the property,
// whether or not anyone has claimed them. Adjacency comes from the block
// the observer currently has loaded.
export function computeBorder(claimTileIds) {

  const adjacency = activeFavela.adjacency;
  const inClaim = new Set(claimTileIds);
  const border = new Set();

  for (const tileId of claimTileIds) {
    for (const neighbourTileId of (adjacency[tileId] || [])) {

      if (!inClaim.has(neighbourTileId)) {
        border.add(neighbourTileId);
      }
    }
  }

  return border;
}


// P(c) = the number of physically possible bordering tiles, claimed or not.
// Used for scrutiny: how densely the border COULD be populated.
export function possibleBorderCount(claimTileIds) {
  return computeBorder(claimTileIds).size;
}


// A claim has standing on the record while it is still alive:
// waiting for its vote, caught in a conflict, or already recognised.
// Refuted, tied, and otherwise closed claims no longer hold tiles,
// so their holders lose standing that came from them.
export function isStandingClaim(claim) {
  return claim.status === 'pending'
      || claim.status === 'in-conflict'
      || claim.status === 'recognised';
}


// B(c) = the OTHER standing claims that own at least one tile in the
// border of c. An unclaimed border tile has no claimant and counts
// for nothing here.
export function borderingClaims(claim, allClaims) {

  const border = computeBorder(claim.tiles);

  return allClaims.filter((other) => {

    if (other.id === claim.id) return false;
    if (!isStandingClaim(other)) return false;

    return other.tiles.some((tileId) => border.has(tileId));
  });
}


// The distinct PEOPLE who hold bordering claims. These are the only
// people with standing to vote on the claim. The claimant themselves
// is excluded: nobody judges their own claim, even if they also hold
// a neighbouring claim.
export function borderingClaimants(claim, allClaims) {

  const claimantIds = new Set();

  for (const borderingClaim of borderingClaims(claim, allClaims)) {

    if (borderingClaim.claimantId !== claim.claimantId) {
      claimantIds.add(borderingClaim.claimantId);
    }
  }

  return claimantIds;
}


// Eligible voters for a CONFLICT: the distinct claimants bordering the
// DISPUTED TILES — only the overlap, never the parties' whole properties —
// with the parties to the conflict excluded. This is spec step 2.1: "the
// parties to the conflict are excluded and only surrounding neighbours
// vote".
export function conflictEligibleVoters(disputedTiles, conflictClaims, allClaims) {

  // The parties: everyone who holds one of the competing claims.
  const partyIds = new Set(conflictClaims.map((claim) => claim.claimantId));

  const border = computeBorder(disputedTiles);

  const voterIds = new Set();

  for (const other of allClaims) {

    if (!isStandingClaim(other)) continue;
    if (conflictClaims.some((claim) => claim.id === other.id)) continue;
    if (partyIds.has(other.claimantId)) continue;

    const touchesBorder = other.tiles.some((tileId) => border.has(tileId));

    if (touchesBorder) {
      voterIds.add(other.claimantId);
    }
  }

  return voterIds;
}


// The tiles a conflict is actually about. Newer conflicts carry them
// explicitly (the overlap only); older records fall back to the union of
// the parties' tiles.
export function conflictTilesOf(conflict, conflictClaims) {
  return conflict.tiles && conflict.tiles.length > 0
    ? conflict.tiles
    : [...new Set(conflictClaims.flatMap((claim) => claim.tiles))];
}
