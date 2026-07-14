// POST /api/select-block
// The observer chooses which Maré block to run. This loads the block and
// starts a fresh, empty session on it. Allowed only before anyone claims.

import { json } from '@sveltejs/kit';
import { selectBlock } from '$lib/server/session-state.js';

export async function POST({ request }) {

  const body = await request.json();

  const result = selectBlock(body.blockId);

  if (result.error) {
    return json({ error: result.error }, { status: 400 });
  }

  return json(result);
}
