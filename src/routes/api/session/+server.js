import { json } from '@sveltejs/kit';
import { getSession } from '$lib/server/session-state.js';
import { buildPublicSnapshot } from '$lib/server/snapshot.js';

export function GET() {
  return json(buildPublicSnapshot(getSession()));
}
