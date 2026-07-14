// Optional AI written narrative for the report.
//
// The live pilot runs fully offline, so the report always has a readable
// narrative built locally (see buildReportNarrative in report.js). If an
// Anthropic API key is present in the environment, the SAME facts are also
// sent to Claude at report time only, to produce a smoother telling. The
// live session never calls out; only the export does, and only if a key
// is set.
//
// To enable it, set ANTHROPIC_API_KEY in the environment before starting
// the server. Without a key this returns null and the local narrative
// is used instead.

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-haiku-4-5-20251001';


export async function generateAiNarrative(report) {

  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (!apiKey) {
    return null;
  }

  try {

    const prompt = buildPrompt(report);

    const response = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    if (!response.ok) {
      console.error('AI narrative request failed:', response.status);
      return null;
    }

    const data = await response.json();

    const text = (data.content || [])
      .map((block) => block.text || '')
      .join('')
      .trim();

    return text.length > 0 ? text : null;

  } catch (error) {
    console.error('AI narrative error, falling back to the local narrative.', error);
    return null;
  }
}


// The prompt hands the model the plain facts and asks for a readable
// account. It is told not to invent anything beyond the facts given.
function buildPrompt(report) {

  const facts = {
    header: report.header,
    perClaim: report.perClaim.map((claim) => ({
      claim: claim.claimId,
      claimant: claim.claimantName,
      tiles: claim.tiles,
      outcome: claim.outcome,
      contested: claim.contested,
      wentToConflict: claim.wentToConflict,
      strength: claim.strength,
      scrutiny: claim.scrutiny,
      tallies: claim.tallies
    })),
    aggregates: report.aggregates,
    designBehaviour: report.designBehaviour,
    participation: report.participation
  };

  return [
    'You are writing a short, plain English narrative for the facilitator of a',
    'small in person pilot of a community land claim procedure on a fictional',
    'neighbourhood. Never use the word "settlement" — say neighbourhood or',
    'block instead. Explain, in a few clear paragraphs, what happened in this',
    'session: who took part, who claimed which spaces, where disputes arose and',
    'how they resolved, and what the session shows about how the procedure',
    'behaves. Write calmly and factually for a thesis reader. Do NOT invent any',
    'detail beyond the facts below. Do not use markdown headings, just paragraphs.',
    '',
    'Here are the facts of the session as JSON:',
    '',
    JSON.stringify(facts, null, 2)
  ].join('\n');
}
