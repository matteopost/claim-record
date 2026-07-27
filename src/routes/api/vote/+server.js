// POST /api/vote
// A bordering claimant casts a vote. The value is validated and stored
// for computation only. It is never shown next to a voter anywhere.

import { json } from '@sveltejs/kit';
import { castVote } from '$lib/server/session-state.js';

export async function POST({ request }) {

  const body = await request.json();

  const result = castVote(body.participantId, body.targetType, body.targetId, body.value, body.values);

  if (result.error) {
    return json({ error: result.error }, { status: 400 });
  }

  return json({ ok: true });
}
