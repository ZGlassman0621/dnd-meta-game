/**
 * The steward's downtime question at session end, and the request that
 * carries the player's answer. The question and the skip answers come from
 * the server (downtimeService); this only asks, through the browser's own
 * prompt like the crafting roll, and passes the answer on.
 */

/**
 * @returns {Promise<object|null>} the downtimeChoice for POST /end, or null
 *   when the player backed out (the session goes on).
 */
export async function askDowntimeChoice(sessionId, { fetchFn = fetch, ask = (q) => window.prompt(q) } = {}) {
  let question, skipPhrases;
  try {
    const res = await fetchFn(`/api/dm-session/${sessionId}/downtime-question`);
    if (!res.ok) return { path: 'clean' };
    ({ question, skipPhrases = [] } = await res.json());
  } catch {
    return { path: 'clean' }; // no question asked, so no downtime
  }
  if (!question) return { path: 'clean' };

  const answer = ask(question);
  if (answer === null) return null;
  const text = answer.trim();
  const lower = text.toLowerCase();
  if (!text || skipPhrases.some((p) => lower.includes(p))) return { path: 'clean' };

  for (;;) {
    const days = ask('How many days will you be gone, in game time? (a whole number)');
    if (days === null) return null;
    const spanDays = /^\d+$/.test(days.trim()) ? Number(days.trim()) : 0;
    if (Number.isSafeInteger(spanDays) && spanDays >= 1) return { path: 'full', text, spanDays };
  }
}

export function postSessionEnd(sessionId, downtimeChoice, fetchFn = fetch) {
  return fetchFn(`/api/dm-session/${sessionId}/end`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ downtimeChoice })
  });
}
