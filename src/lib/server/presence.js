// Live presence of the phones.
//
// Each phone polls /api/session every second. When it has an identity it
// adds its participant id, and we stamp the moment here. A participant is
// "online" if we have heard from their phone within the last few seconds.
//
// This lives entirely in server memory and is NEVER written to the session
// file: it changes every second per phone, and persisting it would hammer
// the disk. It is derived, ephemeral, and rebuilt the instant phones poll
// again after a restart.

const lastSeen = new Map(); // participantId -> epoch ms of the last poll

// A phone is treated as gone if we have not heard from it in this long.
// Phones poll every second, so this tolerates three missed polls.
const ONLINE_WINDOW_MS = 4000;


// Record that we just heard from this participant's phone.
export function markSeen(participantId) {
  if (participantId) lastSeen.set(participantId, Date.now());
}


// Whether a participant's phone has polled recently enough to be online.
export function isOnline(participantId) {
  const seen = lastSeen.get(participantId);
  return seen !== undefined && (Date.now() - seen) < ONLINE_WINDOW_MS;
}
