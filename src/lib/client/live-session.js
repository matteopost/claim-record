// Client side connection to the shared live session.
//
// Every page calls connectLiveUpdates() once. From then on the page asks
// the server for the latest snapshot roughly once a second, and renders
// from whatever comes back. This is short polling.
//
// Why polling and not a permanent stream. A browser allows only about six
// open connections to one address at a time. A permanent stream (Server
// Sent Events) holds one of those six open for every phone and tab, so on
// a single laptop the seventh tab could not connect, and even the Join
// button could not send. Short polling opens a request, gets the answer,
// and closes it again, so the six slots are never used up. The pilot then
// works with as many phones as the room has. The build brief allows this
// as the reliable last resort, and here the stream proved unreliable.

import { writable } from 'svelte/store';


// The latest public snapshot from the server, or null before the first one.
export const session = writable(null);

// This device's live connection to the server: 'connecting' before the
// first answer, 'online' while polls succeed, 'offline' the moment one
// fails. Every page can show a small indicator from this.
export const connection = writable('connecting');


// How often each device asks the server for the latest state.
const POLL_INTERVAL_MS = 1000;

let pollTimer = null;

// This phone's participant id, once it has one, so each poll doubles as a
// presence heartbeat the observer can read. Null on the observer, the
// institution view, and the join screen.
let pollIdentity = null;

export function setPollIdentity(participantId) {
  pollIdentity = participantId || null;
}


// Ask the server for the current snapshot once, and store it. A failed
// request (a phone that briefly left the network) flips the connection to
// offline and keeps the last known state; the next tick simply tries again.
async function loadCurrentSnapshot() {

  const path = pollIdentity
    ? '/api/session?me=' + encodeURIComponent(pollIdentity)
    : '/api/session';

  try {
    const response = await fetch(path, { cache: 'no-store' });

    if (response.ok) {
      session.set(await response.json());
      connection.set('online');
    } else {
      connection.set('offline');
    }
  } catch (error) {
    // Network blip. Keep the last known state and try again next tick.
    connection.set('offline');
  }
}


// Start polling. Called once per page. Safe to call more than once.
export function connectLiveUpdates() {

  if (pollTimer) return;

  // Fetch immediately so the page fills at once, then keep polling.
  loadCurrentSnapshot();

  pollTimer = setInterval(loadCurrentSnapshot, POLL_INTERVAL_MS);
}


// Send one action to the server: join, claim, or vote.
// Returns the parsed response, which carries { error } when refused.
// After a successful action we refresh at once, so the person sees the
// result immediately instead of waiting for the next poll.
export async function postAction(path, body) {

  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  const result = await response.json();

  loadCurrentSnapshot();

  return result;
}
