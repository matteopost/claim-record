// GET /api/export/report?format=json|csv|text
// Generates the session analysis report FROM the event log, so the log
// and the report can never disagree. Three formats of the same report:
// structured JSON, a per-claim CSV, and a human readable text summary.

import { getSession, recordExport } from '$lib/server/session-state.js';
import { buildReport, buildReportCsv, buildReportText } from '$lib/server/report.js';

export function GET({ url }) {

  const format = url.searchParams.get('format') || 'text';

  recordExport('report-' + format);

  const session = getSession();

  const log = {
    sessionId: session.sessionId,
    startedAt: session.startedAt,
    exportedAt: new Date().toISOString(),
    events: session.ledger
  };

  const report = buildReport(log);

  if (format === 'json') {
    return new Response(JSON.stringify(report, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="' + session.sessionId + '-report.json"'
      }
    });
  }

  if (format === 'csv') {
    return new Response(buildReportCsv(report), {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="' + session.sessionId + '-claims.csv"'
      }
    });
  }

  return new Response(buildReportText(report), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="' + session.sessionId + '-report.txt"'
    }
  });
}
