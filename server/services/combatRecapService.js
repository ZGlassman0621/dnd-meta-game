/**
 * What the player character sees as their turn begins (Q14; combat-systems-
 * review, 2026-12-23): who is up, what is right in front of them, what else is
 * in reach, what there is to stand behind. The DM says it, over the engine's
 * facts; if the DM cannot be reached, or gets it wrong, the engine says it
 * plainly from the same facts. A companion's recap rides that companion's own
 * turn (combatLoopService.npcTurnDirective).
 */
import { pictureFor, outWord } from './combatFactsService.js';
import { trueStory, sentences } from './combatTruth.js';
import { nameList } from './tableVoice.js';

export const RECAP_TAG = 'TURN RECAP';

export function recapDirective(facts, playerName, announce = []) {
  return `[SYSTEM: ${RECAP_TAG}. It is now ${playerName}'s turn. In two or three short sentences tell the player what ${playerName} sees at this moment: who is right in front of them and how they look, who else is in reach or out of it, and any landmark or cover that matters to them now. Say near and far in words, never in feet. Use only the facts below. Nobody acts, nothing new happens, nobody new arrives, and the last blows are not told again. Do not advise, do not list what the player may do, and write no markers.`
    + `${announce.length ? ` Say this too, in your own words: ${announce.join(' ')}` : ''}]\n${facts}`;
}

const looks = (c) => `${c.name}${c.wound && c.wound !== 'unscathed' ? `, ${c.wound},` : ''}`;

/** The same, in plain words. */
export function recapFallback(pic) {
  if (!pic) return 'It is your turn.';
  const foes = pic.others.filter((c) => c.type === 'enemy' && c.state === 'up');
  const near = foes.filter((c) => c.band === 'engaged');
  const reach = foes.filter((c) => c.band === 'near');
  const far = foes.filter((c) => c.band === 'far');
  const loose = foes.filter((c) => !c.band);
  const s = (n) => (n.length === 1 ? 's' : '');
  const bits = ['It is your turn.'];
  if (near.length) bits.push(`${nameList(near.map(looks))} ${near.length === 1 ? 'is' : 'are'} right on you.`);
  if (reach.length) bits.push(`${nameList(reach.map(looks))} ${reach.length === 1 ? 'is' : 'are'} near enough to reach.`);
  if (far.length) bits.push(`${nameList(far.map(looks))} keep${s(far)} well off.`);
  if (loose.length) bits.push(`${nameList(loose.map(looks))} ${loose.length === 1 ? 'is' : 'are'} still up.`);
  const down = pic.others.filter((c) => c.type !== 'enemy' && outWord(c.state));
  for (const c of down) bits.push(`${c.name} is ${outWord(c.state)}.`);
  if (pic.me.cover) bits.push(`You have ${pic.me.cover} cover.`);
  return bits.join(' ').replace(/,\./g, '.').replace(/, (is|are|keeps?|and) /g, ', $1 ');
}

/** What of the DM's words may stand; '' when nothing does. */
export function settleRecap(reply, all, strip = (t) => t) {
  const { text } = trueStory(strip(String(reply || '')), { combatants: all, turn: 'player' });
  const kept = sentences(text).filter((s) => !/\b(?:hit points?|HP|AC|DC|armor class)\b|\b\d+ ?(?:feet|ft|foot)\b|\[|⚙/i.test(s));
  return kept.join('').trim();
}

export { pictureFor };
export default { recapDirective, recapFallback, settleRecap, RECAP_TAG };
