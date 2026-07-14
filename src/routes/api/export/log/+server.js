// GET /api/export/log
// Downloads the raw event log: the complete append only record of
// everything that happened in this session, for verifiability and
// for the thesis appendix.

import { getSession, recordExport } from '$lib/server/session-state.js';

export function GET() {

  recordExport('raw-event-log');

  const session = getSession();

  const log = {
    sessionId: session.sessionId,
    startedAt: session.startedAt,
    exportedAt: new Date().toISOString(),
    note: 'Simulated ledger. Append only event log from a local pilot session. '
      + 'No real identity or ownership data. The real system would use cryptography.',
    events: session.ledger
  };

  return new Response(JSON.stringify(log, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="' + session.sessionId + '-event-log.json"'
    }
  });
}
