// POST /api/report/narrative
// Returns a readable narrative of the session, generated from the event
// log. Uses the AI narrative if an Anthropic key is configured, otherwise
// the local narrative. The two describe the same facts either way.

import { json } from '@sveltejs/kit';
import { getSession, recordExport } from '$lib/server/session-state.js';
import { buildReport, buildReportNarrative } from '$lib/server/report.js';
import { generateAiNarrative } from '$lib/server/ai-narrative.js';

export async function POST() {

  recordExport('report-narrative');

  const session = getSession();

  const log = {
    sessionId: session.sessionId,
    startedAt: session.startedAt,
    exportedAt: new Date().toISOString(),
    events: session.ledger
  };

  const report = buildReport(log);

  const localNarrative = buildReportNarrative(report);
  const aiNarrative = await generateAiNarrative(report);

  return json({
    narrative: aiNarrative || localNarrative,
    source: aiNarrative ? 'ai' : 'local'
  });
}
