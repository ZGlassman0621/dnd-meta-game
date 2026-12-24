/**
 * What one DM call needs to be told (prompt-diet, 2026-12-22).
 *
 * messages[0] always holds the WHOLE prompt; nothing here touches it. For each call
 * shapePrompt cuts from a copy the rules that call has no use for: GATED_RULES in
 * dmPromptBuilder.js, each with the situation it is for. Cutting is by exact text, so
 * a prompt in which a rule is not found word for word simply keeps it.
 *
 * Leaving a rule out when it is needed breaks play silently; sending one that is not
 * needed only costs. So every doubt sends more: fight rules go unless the moment is
 * plainly peaceful, class rules go unless the party is read and has nobody of that
 * class, and any error sends everything. How a fight starts (COMBAT_START) is always
 * sent, because the DM may start one on a turn nothing here saw coming.
 */
import { dbAll, dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { runningFight, captivity } from './defeatOutcomeService.js';
import { currentChapter, nextWave } from './campaignChapterService.js';
import { GATED_RULES } from './dmPromptBuilder.js';

/** Everything: what is sent whenever the situation cannot be told. */
export const FULL_PROMPT = Object.freeze({ fightRules: true, peaceRules: true, classes: null, reasons: Object.freeze(['unsure']) });

const wanted = ({ fight, peace, party }, s) => (!fight || s.fightRules) && (!peace || s.peaceRules)
  && (!party || !s.classes || party.some((c) => s.classes.includes(c)));

/** The prompt with the rules this situation has no use for cut out. Pure. */
export function shapePrompt(prompt, situation = FULL_PROMPT) {
  let out = String(prompt || '');
  for (const { when, text } of GATED_RULES) {
    if (wanted(when, situation)) continue;
    const at = out.indexOf(text);
    if (at >= 0) out = out.slice(0, at) + out.slice(at + text.length);
  }
  return out;
}

// ── Signs of a fight ───────────────────────────────────────────────────────

const QUOTED = /["“][^"”]*["”]?/g;
const spokenIn = (text) => (String(text || '').match(QUOTED) || []).join(' ');
const unspoken = (text) => String(text || '').replace(QUOTED, ' ');

/** What the player does (not says): violence, stealth, spells, flight, or going over a battlefield. */
const FIGHTING_ACTION = /\b(?:attack|assault|strik|struck|hit|stab|slash|slic|swing|swung|smash|bash|cleav|shoot|shot|aim|loose|punch|kick|headbutt|tackl|grappl|wrestl|shov|push|trip|throw|threw|hurl|toss|charg|lung|ambush|fight|fought|battl|combat|initiative|kill|slay|murder|execut|behead|chok|strangl|smit|rag(?:e|ing)|duel|spar|draw|drew|unsheath|brandish|weapon|arrow|bolt|ammo|ammunition|snea[kd]|snuck|hid(?:e|ing)|creep|crept|stalk|stealth|prowl|cast(?!le)|spell|cantrip|conjur|invok|defend|block|parry|dodg|flee|fled|run|ran|retreat|escap|surrender|yield|threat|intimidat|provok|loot|corpse|bod(?:y|ies))[a-z]*\b|\bfire (?:at|on|my|an?|again|back)\b/i;
/** Said aloud, only a plain threat or challenge counts: talk ABOUT fighting is talk. */
const CHALLENGE = /\b(?:(?:i(?:'|’)?ll|i will|i(?:'|’)?m going to|let me) (?:kill|gut|end|cut|break|hurt|stab|fight)|draw your|defend yourself|fight me|prepare to die|you(?:'|’)?re dead|on guard|en garde|surrender|attack!|charge!|get (?:him|her|them)\b)/i;
/** What the DM last narrated (not what anybody said): somebody or something turning on the party. */
const HOSTILE_SCENE = new RegExp([
  String.raw`\b(?:attack|ambush|lung|snarl|growl|menac|threaten|hostile|pounc|skitter|scuttl|chitter|shriek|roar)[a-z]*\b`,
  String.raw`\b(?:hiss|charg|snap|swing|leap|rush|advanc|spring)[a-z]* (?:at|toward|towards|on|for) (?:you|the party)\b`,
  String.raw`\b(?:draw|drew|rais|level|grip|clutch|brandish|unsheath|nock|heft|reach)[a-z]*\b[^.!?\n]{0,50}\b(?:blade|sword|knife|dagger|axe|bow|crossbow|club|cudgel|spear|weapon|mace|hammer|steel|arrow)s?\b`,
  String.raw`\b(?:fangs|claws|teeth) (?:bared|out)\b|\bbar(?:es|ed|ing) (?:its|his|her|their) (?:teeth|fangs|claws)\b|\broll (?:for )?initiative\b`,
].join('|'), 'i');
/** A marker only a fight, or a spell, leaves in the DM's replies. */
const FIGHT_MARKER = /\[(?:COMBAT_|ENEMY_|ATTACK\b|OPPORTUNITY_ATTACK|MULTIATTACK|LEGENDARY_|LAIR_|ZONES\b|MOVE\b|DASH\b|DODGE\b|DISENGAGE|HELP\b|READY\b|HIDE\b|SEARCH\b|SET_COVER|ESCAPE\b|SPELL_CAST|DISPLAY\b|MEETING\b|ALARM_RAISED|FLANK\b|FORMATION|UNARMED_STRIKE|IMPROVISE|SUMMON\b|HEALING_SURGE)/;
/** How many of the DM's last replies are read for those markers: the aftermath of a fight. */
const AFTERMATH_REPLIES = 2;

/** Waiting on session_config and nothing to do with a fight. Anything else waiting counts as one. */
const PEACEFUL_PENDING = new Set(['pendingRoll', 'pendingHitDice', 'pendingColdSaves', 'pendingDowntimeNarratives']);
const waits = (v) => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v);

const ORDINARY_WORD = /^(?:the|of|and|a|an|room|house|old|new|small|great)$/i;
const namesPlace = (words, name) => String(name).split(/[^\p{L}]+/u).some((w) => w.length > 2 && !ORDINARY_WORD.test(w) && new RegExp(`\\b${w}s?\\b`, 'iu').test(words));

/** The signs in the words alone. `replies`: the DM's own, oldest first, markers in. Pure. */
export function fightSigns({ action, replies = [] }) {
  const signs = [];
  if (!String(action || '').trim()) signs.push('no_action');
  if (!replies.length) signs.push('no_scene_yet');
  if (FIGHTING_ACTION.test(unspoken(action))) signs.push('action');
  if (CHALLENGE.test(spokenIn(action))) signs.push('challenge');
  if (HOSTILE_SCENE.test(unspoken(replies.at(-1)).replace(/\[[^\]]*\]/g, ' '))) signs.push('scene');
  if (replies.slice(-AFTERMATH_REPLIES).some((r) => FIGHT_MARKER.test(r))) signs.push('fight_just_now');
  return signs;
}

// ── The situation ──────────────────────────────────────────────────────────

/** Every class in the party, companions included; null when the hero's own cannot be read. */
export async function partyClasses(characterId) {
  const pc = await dbGet('SELECT class, class_levels FROM characters WHERE id = ?', [characterId]);
  const companions = await dbAll("SELECT companion_class, companion_class_levels FROM companions WHERE recruited_by_character_id = ? AND status != 'dismissed'", [characterId]);
  if (!pc?.class) return null;
  const levels = (json) => { const l = safeParse(json, []); return Array.isArray(l) ? l.map((x) => x?.class) : Object.keys(l || {}); };
  const all = [pc.class, ...levels(pc.class_levels), ...companions.flatMap((c) => [c.companion_class, ...levels(c.companion_class_levels)])];
  return [...new Set(all.filter(Boolean).map((c) => String(c).toLowerCase().trim()))];
}

/**
 * What this call needs. `messages` is the stored history, `intent` whether the player
 * pressed one of the fight or scene buttons. Never throws: an error is a doubt.
 * @returns {{ fightRules, peaceRules, classes: string[]|null, reasons: string[] }}
 */
export async function readSituation({ sessionId, characterId, campaignId = null, action, messages = [], intent = false }) {
  try {
    const classes = await partyClasses(characterId);
    if (await runningFight(sessionId)) return { fightRules: true, peaceRules: false, classes, reasons: ['fight'] };

    const reasons = fightSigns({ action, replies: messages.filter((m) => m.role === 'assistant').map((m) => String(m.content || '')) });
    if (intent) reasons.push('button');
    const chapter = campaignId ? await currentChapter(campaignId) : null;
    const row = await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [sessionId]);
    const cfg = row ? safeParse(row.session_config || '{}', null) : null;
    if (!cfg) reasons.push('unsure');
    else {
      reasons.push(...Object.keys(cfg).filter((k) => k.startsWith('pending') && !PEACEFUL_PENDING.has(k) && waits(cfg[k])));
      // Nothing clears this on the way out, so where the record knows the place, the place decides.
      if (cfg.activePerceptionDungeon && !chapter?.current_place_id) reasons.push('dungeon');
    }
    const hero = await dbGet('SELECT current_hp, is_dead FROM characters WHERE id = ?', [characterId]);
    if (!hero || hero.is_dead || !(Number(hero.current_hp) > 0)) reasons.push('hero_down');
    if (await captivity(characterId)) reasons.push('captive');
    if (chapter) {
      for (const p of await dbAll('SELECT * FROM chapter_places WHERE chapter_id = ?', [chapter.id])) {
        if (p.id === chapter.current_place_id ? (nextWave(p) || p.type === 'dungeon') : (nextWave(p) && namesPlace(unspoken(action), p.name))) reasons.push('dangerous_place');
      }
    }
    return { fightRules: reasons.length > 0, peaceRules: true, classes, reasons: reasons.length ? [...new Set(reasons)] : ['peaceful'] };
  } catch (err) {
    console.warn('[prompt-shape] situation unread; the whole prompt goes:', err.message);
    return FULL_PROMPT;
  }
}

/** For the call log: which shape went out, and why. */
export const shapeTrace = (whole, sent, situation) => ({
  fight_rules: situation.fightRules, peace_rules: situation.peaceRules, classes: situation.classes, reasons: situation.reasons, cut_chars: whole.length - sent.length,
});

export default { shapePrompt, readSituation, fightSigns, partyClasses, shapeTrace, FULL_PROMPT };
