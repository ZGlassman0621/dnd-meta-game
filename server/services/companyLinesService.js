/**
 * What the DM is told of the company on every turn (companions-systems-review): what each of them wants,
 * who is bound to whom, what is wrong, who was asked and what they said, who died. Live, from the record,
 * because it changes in play. What the player does not know says so on its own line. On a turn that belongs
 * to somebody (`voices`, as in the chapter's record) what is another's alone is left out: nobody can say what
 * is not on their page.
 */
import { companyOf } from './companyRecordService.js';
import { askLines } from './recruitmentService.js';
import { standingLines } from './companionStayService.js';
import { goalLines } from './companionGoalService.js';
import { tieLines } from './tieService.js';
import { levelLines } from './companionLevelService.js';
import { basisLines } from './classBasisService.js';
import { deathLines } from './companionBodyService.js';
import { petLines } from './seededPeopleService.js';

/** Somebody who joined since this session began is in none of the standing blocks yet: who they are. */
async function newcomers(characterId, { sessionId }) {
  if (!sessionId) return [];
  return (await companyOf(characterId, ['active'])).filter((c) => Number(c.recruited_session_id) === Number(sessionId)).map((c) => {
    const bits = [c.race, c.occupation, c.companion_class ? `${c.companion_class} of level ${c.companion_level}` : null, [c.personality_trait_1, c.personality_trait_2].filter(Boolean).join('; ') || null, c.voice ? `speaks: ${c.voice}` : null, c.mannerism].filter(Boolean);
    return `${c.name} joined the company this session (${bits.join('. ')}). They are one of the party now: they speak, act and choose for themselves, and take their own turns in a fight.`;
  });
}

const PARTS = [['newcomers', newcomers], ['standing', standingLines], ['goals', goalLines], ['ties', tieLines], ['bound animals', petLines], ['asks', askLines], ['levels', levelLines], ['new callings', basisLines], ['deaths', deathLines]];
export async function companyLines(characterId, { sessionId = null, voices = null } = {}) {
  const got = await Promise.all(PARTS.map(([what, fn]) => fn(characterId, { sessionId, voices }).catch((e) => { console.error(`[company] ${what} not read (non-fatal):`, e.message); return []; })));
  const lines = got.flat();
  return lines.length ? ['THE COMPANY (what they feel and want is weather, never a fact to announce):', ...lines.map((l) => `- ${l}`)] : [];
}
export default { companyLines };
