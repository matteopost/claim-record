// Pilot parameters.
//
// The specification leaves these values open ("parameters still to be set
// with empirical or institutional input"). The values here are PROVISIONAL
// defaults chosen only so the pilot report can compute its measures.
// They are printed in the report so no reader mistakes them for settled.

// Minimum strength sigma below which a recognised claim is marked weak.
export const SIGMA_MIN = 0.5;

// Minimum scrutiny rho below which a closure counts as a sparse border.
export const RHO_MIN = 0.33;

// A closure with fewer voters than this gets the small group flag:
// the aggregate tally could reveal how an individual voted.
export const SMALL_GROUP_THRESHOLD = 3;

// The waiting period Delta from the specification is NOT implemented.
// The spec marks it proposed and unconfirmed, so in this pilot a claim
// closes only when every existing bordering claimant has voted. A claim
// whose neighbours stay silent simply never closes, and the report
// records it as a never-closed claim.
