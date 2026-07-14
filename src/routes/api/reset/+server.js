// POST /api/reset
// One of the observer's two controls. Archives the current session file
// and starts a fresh, completely empty session.

import { json } from '@sveltejs/kit';
import { resetSession } from '$lib/server/session-state.js';

export function POST() {

  resetSession();

  return json({ ok: true });
}
