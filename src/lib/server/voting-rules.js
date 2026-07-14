// The decision functions.
//
// This file implements Step 3 of System_Design_Specification.md exactly,
// and nothing else. Both functions are pure: tallies in, outcome out.
// Check them line by line against spec sections 3.1 and 3.2 and the
// outcome tables in Part III.


// Confirmation, K equals one. Compare True and False. White is neither.
//
//   Recognised        when T > F   (contested if F > 0, denials persist)
//   Refuted           when F > T
//   Unresolved, tie   when T = F > 0
//   No knowledge      when T = F = 0  (everyone voted White)
//
export function computeConfirmationOutcome(trueVotes, falseVotes) {

  if (trueVotes > falseVotes) {
    return { outcome: 'recognised', contested: falseVotes > 0 };
  }

  if (falseVotes > trueVotes) {
    return { outcome: 'refuted', contested: false };
  }

  if (trueVotes === falseVotes && trueVotes > 0) {
    return { outcome: 'tie', contested: false };
  }

  // T = F = 0: nobody in the community had knowledge to judge.
  return { outcome: 'no-knowledge', contested: false };
}


// Conflict, K of two or more. The parties are excluded before this is
// called; only surrounding neighbours' votes arrive here.
//
//   votesPerClaim  is a map claimId -> number of votes for that claim
//   allUntrueVotes is U, the count of "All untrue" votes
//
// Rules, spec 3.2:
//   The leading claim wins ONLY if it strictly exceeds both the second
//   claim and the All untrue count:  v(1) > v(2)  and  v(1) > U.
//   All refuted when U > v(1).
//   Unresolved on any tie, v(1) = v(2) or v(1) = U, or when there is
//   no decisive support at all (for example everyone voted White).
//
export function computeConflictOutcome(votesPerClaim, allUntrueVotes) {

  // Order the claims by their vote count, highest first.
  const ordered = Object.entries(votesPerClaim)
    .sort((a, b) => b[1] - a[1]);

  const leadingClaimId = ordered[0][0];
  const leadingVotes = ordered[0][1];
  const secondVotes = ordered.length > 1 ? ordered[1][1] : 0;

  // Case 1: a strict leader over both the runner-up and All untrue.
  if (leadingVotes > secondVotes && leadingVotes > allUntrueVotes) {
    return { outcome: 'winner', winnerClaimId: leadingClaimId };
  }

  // Case 2: All untrue strictly leads. Every competing claim is refuted.
  if (allUntrueVotes > leadingVotes) {
    return { outcome: 'all-refuted', winnerClaimId: null };
  }

  // Case 3 and 4: a tie between claims, a tie with All untrue,
  // or no decisive vote at all. The tiles return to claimable.
  const noSupport = leadingVotes === 0 && allUntrueVotes === 0;

  return {
    outcome: noSupport ? 'unresolved-no-support' : 'unresolved',
    winnerClaimId: null
  };
}
