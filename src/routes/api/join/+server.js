// POST /api/join
// A person joins the session with a display name only. No real identity,
// no login, no password. Returns their participant id.

import { json } from '@sveltejs/kit';
import { joinParticipant } from '$lib/server/session-state.js';

export async function POST({ request }) {

  const body = await request.json();

  const result = joinParticipant(body.name);

  if (result.error) {
    return json({ error: result.error }, { status: 400 });
  }

  return json({ participant: result.participant, reconnected: result.reconnected });
}
