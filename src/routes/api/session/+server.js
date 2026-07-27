import { json } from '@sveltejs/kit';
import { getSession } from '$lib/server/session-state.js';
import { buildPublicSnapshot } from '$lib/server/snapshot.js';
import { markSeen } from '$lib/server/presence.js';

// A phone polls this every second. When it carries a participant id we
// stamp its presence, so the observer can show who is still connected.
// This is a read: it never writes the session file.
export function GET({ url }) {
  markSeen(url.searchParams.get('me'));
  return json(buildPublicSnapshot(getSession()));
}
