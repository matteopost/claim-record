// POST /api/claim
// A participant submits a claim: the set of tiles they selected.
// The claim is public and visible to everyone immediately.

import { json } from '@sveltejs/kit';
import { submitClaim } from '$lib/server/session-state.js';

export async function POST({ request }) {

  const body = await request.json();

  const result = submitClaim(body.participantId, body.tiles);

  if (result.error) {
    return json({ error: result.error }, { status: 400 });
  }

  return json({ claimId: result.claim.id });
}
