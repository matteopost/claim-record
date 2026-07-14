// The settlement level L(c), spec step 5.2.
//
// The specification defines L as a composite that RISES with strength,
// scrutiny, and stable time, and FALLS with open disputes — but leaves
// its exact form and weights open, requiring empirical and institutional
// grounding. The formula below is therefore PROVISIONAL, chosen only so
// the institution view can show a graded indicator instead of a false
// binary. It is labelled provisional wherever it appears.

export function computeSettlementLevel(claim, nowIsoString) {

  if (claim.status !== 'recognised') {
    return null;
  }

  const strength = claim.strength || 0;
  const scrutiny = claim.scrutiny || 0;

  // Stable time: minutes since the last change to the claim,
  // saturating after 30 minutes (a session-scale horizon).
  const minutesStable = (new Date(nowIsoString) - new Date(claim.lastChangeAt)) / 60000;
  const timeFactor = Math.min(minutesStable / 30, 1);

  // Open disputes: the persisting denials on a recognised claim.
  const openDisputes = claim.finalTallies && claim.finalTallies.false ? claim.finalTallies.false : 0;

  // Provisional weights: strength counts most, then time, then scrutiny.
  const base = 0.45 * strength + 0.25 * scrutiny + 0.3 * timeFactor;

  // Each open dispute halves-ish the confidence.
  const level = base / (1 + 0.5 * openDisputes);

  return Math.max(0, Math.min(1, level));
}
