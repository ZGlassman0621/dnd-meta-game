/**
 * Taking a choice out of everything the game remembers (level-up-systems-review LQ7, Zach 2026-12-29).
 *
 * "A retcon completely erases the original from system memory and replaces it." The one place in the game
 * where the past is rewritten, called only by retrainService, only between sessions, inside its transaction.
 *
 * What is rewritten is the NAME of the choice wherever it is somebody's own: in what was played, in the
 * summaries, in what people heard and remember, in the player's journal. A sentence about somebody else who
 * has the same thing is left as it was, because that is a fact of theirs. An ordinary word that is also a name
 * ("light", "sleep") is touched only where it is plainly the name. What stays behind is counted, for the builder.
 *
 * SURFACES is the list, by hand. LEFT_ALONE says why each other table is not on it, and a test fails when a
 * table with words in it is on neither.
 */
import { safeParse } from '../utils/safeParse.js';
import { words as stems } from './factIntakeService.js';

const HERO = 'character_id = :hero';
const TALE = 'campaign_id = :campaign';
export const SURFACES = Object.freeze({
  dm_sessions: [HERO, ['title', 'messages', 'summary', 'rewards', 'new_quest', 'session_config', 'recap', 'rolling_summary', 'transcript', 'play_log']],
  session_message_summaries: ['session_id IN (SELECT id FROM dm_sessions WHERE character_id = :hero)', ['summary']],
  session_end_runs: ['session_id IN (SELECT id FROM dm_sessions WHERE character_id = :hero)', ['detail_json']],
  story_chronicles: [HERO, ['summary', 'key_decisions', 'quests_progressed', 'combat_encounters', 'cliffhanger']],
  campaign_chronicle_rollups: [HERO, ['summary']],
  canon_facts: [HERO, ['subject', 'fact', 'tags']],
  campaign_facts: [TALE, ['subject_name', 'text', 'topic']],
  campaign_events: [TALE, ['subject_name', 'detail_json']],
  campaign_threads: [HERO, ['subject_text', 'description']],
  heard_facts: [TALE, ['text', 'keys_json']],
  heard_intake: [TALE, ['refused_json']],
  conversation_log: [TALE, ['about', 'text']],
  npc_conversations: [HERO, ['summary', 'topics', 'key_quotes', 'information_exchanged']],
  npc_relationships: [HERO, ['witnessed_deeds', 'known_facts', 'rumors_heard', 'player_known_facts', 'discovered_secrets', 'promises_made', 'debts_owed']],
  person_bonds: [TALE, ['what']],
  spoken_promises: [HERO, ['promise']],
  social_attempts: [HERO, ['ask', 'words', 'because', 'consequence', 'terms', 'why']],
  recruitment_asks: [HERO, ['reason', 'terms', 'words', 'changed', 'snapshot_json']],
  relationship_ties: [HERO, ['detail', 'promise', 'why', 'known_json']],
  companions: ['recruited_by_character_id = :hero', ['what_they_know', 'relationship_to_pc', 'notes', 'personal_goals', 'subclass_seed']],
  companion_backstories: ['companion_id IN (SELECT id FROM companions WHERE recruited_by_character_id = :hero)', ['loyalty_events', 'mood_cause', 'unresolved_threads']],
  companion_advice: [HERO, ['advice']],
  companion_level_choices: [HERO, ['choice_json', 'reason', 'advice']],
  companion_goals: [HERO, ['why', 'shows', 'moved', 'known_json', 'call_why', 'call_signs']],
  companion_signs: [HERO, ['what', 'about']],
  companion_strains: [HERO, ['cause', 'eased_how']],
  companion_terms: [HERO, ['text', 'how']],
  companion_deaths: [HERO, ['cause', 'heir_how', 'grievers_json']],
  companion_activities: [HERO, ['description', 'objectives', 'outcomes', 'reunion_narrative']],
  hero_story: [HERO, ['name', 'words', 'toward']],
  journal_entries: [HERO, ['words']],
  table_talks: [HERO, ['messages_json', 'recap', 'proposal_json', 'agreed_json']],
  table_agreements: [HERO, ['words', 'in_story']],
  played_preludes: [HERO, ['messages_json', 'ask_json']],
  class_basis: [HERO, ['words', 'opening']],
  level_picks: [HERO, ['picks_json']],
  session_accomplishments: [HERO, ['title', 'why', 'detail_json']],
  character_biography: [HERO, ['body']],
  narrative_queue: [HERO, ['title', 'description', 'context']],
  consequence_log: [HERO, ['title', 'description', 'effects_applied']],
  story_threads: [HERO, ['title', 'description', 'potential_outcomes', 'resolution']],
  adventures: [HERO, ['description', 'results', 'consequences']],
  downtime: [HERO, ['results']],
  downtime_activities: [HERO, ['parameters', 'outcome_data', 'outcome_summary']],
  errands: [HERO, ['task', 'outcome', 'detail_json']],
  roll_log: [HERO, ['check_name', 'context']],
  reaction_rolls: [HERO, ['why']],
  inspiration_awards: [HERO, ['reason']],
  fight_records: [HERO, ['ending', 'detail_json', 'wants_json']],
  enemy_records: [HERO, ['how_left', 'spent_json']],
  lasting_costs: [HERO, ['reason']],
  last_chance_rolls: [HERO, ['savior_json']],
  service_records: [HERO, ['label', 'reason', 'basis']],
  world_additions: [TALE, ['reason', 'player_action', 'scene', 'detail_json']],
  world_rulings: [TALE, ['situation', 'adjustment']],
  hook_lives: [TALE, ['consequence', 'opinion', 'untold']],
  quests: [HERO, ['description']],
  characters: ['id = :hero', ['backstory', 'parsed_backstory', 'personality_traits', 'other_notes', 'campaign_notes', 'character_memories', 'subclass_origin_explanation', 'pending_downtime_narratives', 'faction_standings']],
});
const why = (reason, ...tables) => Object.fromEntries(tables.map((t) => [t, reason]));
export const LEFT_ALONE = Object.freeze({
  ...why('the builder\'s own log: no prompt and no page of play reads it', 'ai_call_log', 'retrains', 'voice_spend', 'campaign_fill_log', 'chapter_builds'),
  ...why('the adventure as written, before anybody played it', 'campaign_chapters', 'campaign_secrets', 'campaign_skeletons', 'campaign_flags', 'chapter_people', 'chapter_places', 'chapter_quests', 'chapter_threads', 'open_threads', 'scenes', 'locations', 'factions', 'world_events', 'other_bands', 'room_lights', 'lair_durability', 'encounter_scene_rooms', 'perception_pre_rolls'),
  ...why('things, not doings: an object of the same name is a different thing', 'loot_hooks', 'loot_items', 'loot_orders', 'loot_sources', 'loot_uniques', 'magic_dealers', 'merchant_inventories', 'merchant_orders', 'legendary_items', 'estate_assets', 'confiscated_gear', 'price_log', 'session_holdings_log', 'character_materials', 'character_recipes', 'crafting_projects', 'prelude_canon_heirlooms', 'party_agreements'),
  ...why('weather, roads, places and numbers', 'campaign_weather', 'weather_days', 'journeys', 'downtime_periods', 'long_term_projects', 'base_officers', 'base_threats', 'party_bases', 'children', 'fact_knowers', 'faction_standings', 'fled_enemies', 'activity_queue', 'adventure_options'),
  ...why('gone when the fight is over', 'combat_allies', 'combat_death_events', 'combat_enemies', 'combat_turn_state', 'companion_last_chances', 'spell_effects'),
  ...why('keyed choices of another kind, by key and not by name', 'character_achievements', 'character_ancestry_feats', 'character_epic_boons', 'character_merchant_relationships', 'character_nicknames', 'character_notoriety', 'character_origin_feats', 'character_piety', 'piety_history', 'character_team_tactics', 'character_theme_unlocks', 'character_themes', 'companion_ancestry_feats', 'companion_theme_unlocks', 'companion_themes', 'mentor_imprints', 'vestiges', 'npc_lifecycle_history', 'knight_moral_paths', 'mythic_abilities', 'mythic_arcs', 'mythic_characters', 'mythic_trials'),
  ...why('the old Prelude and the old DM Mode, out of play', 'dm_mode_chronicles', 'prelude_arc_plans', 'prelude_canon_facts', 'prelude_canon_locations', 'prelude_canon_npcs', 'prelude_canon_threads', 'prelude_emergences', 'prelude_unlock_flags', 'prelude_values'),
});

const LINE = /^\s*⚙\s*$/;
const names = (list, s) => list.some((re) => { re.lastIndex = 0; return re.test(s); });
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]").replace(/\s+/g, '\\s+');
const CAST = /([\p{L}'’]+)\s+(?:(?:\p{L}+ly|have|has|had|then|again|and)\s+)*(?:cast|casts|casting|casted|use|uses|used|using|invoke[sd]?|weave[sd]?|wove|conjure[sd]?|hurl(?:s|ed)?|know|knows|knew|learn(?:s|ed)?|prepare[sd]?)\s+(?:(?:a|an|the|his|her|their|its|my|your|out|up)\s+)?$/iu;
const SELF_WORDS = new Set(['player', 'pc', 'i', 'you', 'we', 'me', 'my', 'your', 'to', 'and', 'then', 'who', 'can', 'could', 'will', 'would', 'may', 'might', "i've", "you've", "i'll", "you'll", "i'd", "you'd", 'did', 'do', 'please', 'quickly', 'just', 'also', 'not', 'never', 'or']);
/** Somebody watched, heard or told: what follows is another's doing. */
const WATCHED = /\b(?:watch|see|saw|seen|hear|let|help|ask|tell|told|make|made)\w*\b/i;
const PRONOUN = new Set(['he', 'she', 'they', 'it']);
const SPELLWORD = /\b(?:spell|spells|cantrip|cantrips|feat|subclass|invocation|fighting style|path|school|oath|circle|domain|college|patron|archetype|way)\b/i;

/**
 * A rewriter for one thing given up. `self`: the names it is known by; `isPlayer`: "you" and "I" are them.
 * `others`: names of people who have the same thing and keep it. Pure.
 * @returns {{ text(value: string, voice?: string): string, left(value: string): number, count: number }}
 */
export function rewriter({ pairs, self, isPlayer, others = [] }) {
  const mine = new Set(self.flatMap((n) => String(n).toLowerCase().split(/\s+/)).filter((w) => w.length > 2));
  const theirs = others.map((n) => new RegExp(`\\b${esc(n.split(/\s+/)[0])}\\b`, 'giu'));
  const list = pairs.filter(([a, b]) => a && b && a !== b).sort((x, y) => y[0].length - x[0].length)
    .map(([a, b]) => ({ a, b, one: !/\s/.test(a.trim()), re: new RegExp(`(?<![\\p{L}\\d])(?:(an?)(\\s+))?(${esc(a)})(?![\\p{L}\\d])`, 'giu') }));
  const state = { count: 0 };
  const isMine = (word) => { const w = word.toLowerCase().replace(/['’]s$/, ''); return mine.has(w) || (isPlayer && SELF_WORDS.has(w)); };
  /** Whose is it, read from what stands before it. `last`: whoever was last named. */
  const ownerIn = (before, last) => {
    const has = before.match(/([\p{L}]+)['’]s\s+(?:\p{L}+\s+)?$/u);
    if (has && !['it', 'that', 'there', 'what', 'who', 'here', 'let'].includes(has[1].toLowerCase())) return isMine(has[1]) ? 'self' : 'other';
    const did = before.match(CAST);
    if (did) {
      const w = did[1].toLowerCase();
      // "I step in front of the dog and cast": the word before "and" is not who casts. Whoever the clause began with is.
      if (/\band\b/i.test(did[0].slice(did[1].length)) && !isMine(w)) {
        for (const clause of before.split(/[,;:]|\b(?:while|as|when|but)\b/i).reverse()) {
          const [, the, first] = clause.match(/^[^\p{L}]*(?:(?:and|then|so)\s+)*(the\s+)?([\p{L}'’]*)/iu);
          if (first && isMine(first)) return WATCHED.test(clause) ? 'other' : 'self';
          if (PRONOUN.has(first.toLowerCase())) return last || 'self';
          if (the || /^\p{Lu}/u.test(first) || /^(?:an?|his|her|their|one|another)$/i.test(first)) return 'other';
        } // a clause that begins with what was done goes on with whoever the one before it was about
        return 'other';
      }
      if (isMine(w)) { if (!['to', 'and', 'then', 'who', 'or', 'not', 'never', 'also', 'just'].includes(w)) return 'self'; } else if (PRONOUN.has(w)) return last || 'self';
      else return 'other';
    }
    let at = -1; let who = null;
    for (const re of theirs) for (const m of before.matchAll(re)) if (m.index > at) { at = m.index; who = 'other'; }
    for (const m of before.matchAll(/[\p{L}'’]+/gu)) if (m.index > at && (mine.has(m[0].toLowerCase().replace(/['’]s$/, '')) || (isPlayer && ['i', 'you', 'my', 'your', 'player', "i've", "you've"].includes(m[0].toLowerCase())))) { at = m.index; who = 'self'; }
    return who || last || 'self';
  };
  const plainlyTheName = (p, hit, before, sentence) => {
    if (!p.one) return true;
    if (CAST.test(before) || /\b(?:spell|cantrip|feat|the way of the)\s+$/i.test(before)) return true;
    if (!/^\p{Lu}/u.test(hit)) return false;
    if (LINE.test(before)) return true;
    const after = sentence.slice(before.length + hit.length);
    if (/^\s+of\s+(?:the\s+)?\p{Lu}/u.test(after)) return false; // the Champion of Harrow is somebody else
    return /\p{L}/u.test(before) || SPELLWORD.test(sentence) || !after.replace(/[\s.!?,;:)\]]+/g, '');
  };
  const text = (value, voice = 'told') => {
    let last = voice === 'self' ? 'self' : null;
    return String(value).split(/(?<=[.!?…]["”'*)]*\s+|\n)/).map((sentence) => {
      let out = sentence;
      for (const p of list) {
        const src = out;
        out = src.replace(p.re, (whole, article, gap, hit, index) => {
          const before = src.slice(0, index + (article ? article.length + gap.length : 0));
          // A line of the game's own begins with the thing, and says whose it is afterwards.
          const owner = LINE.test(before) ? (names(theirs, src) && ![...mine].some((w) => new RegExp(`\\b${esc(w)}\\b`, 'iu').test(src)) ? 'other' : 'self') : ownerIn(before, last);
          if (!plainlyTheName(p, hit, before, src) || owner === 'other') return whole;
          state.count++;
          const to = hit === hit.toLowerCase() ? p.b.toLowerCase() : p.b;
          const art = article ? (/^[aeiou]/i.test(to) ? 'an' : 'a') : '';
          return article ? `${article[0] === article[0].toUpperCase() ? art[0].toUpperCase() + art.slice(1) : art}${gap}${to}` : to;
        });
      }
      const seen = ownerIn(`${sentence} `, null);
      if (names(theirs, sentence) || [...mine].some((w) => new RegExp(`\\b${esc(w)}\\b`, 'iu').test(sentence))) last = seen;
      return out;
    }).join('');
  };
  const left = (value) => list.reduce((n, p) => n + (String(value).match(p.re) || []).length, 0);
  return { text, left, state, list };
}

const THINGS = new Set(['items', 'inventory', 'gear', 'loot', 'equipment', 'carried', 'pack', 'purse', 'item']);
const DOER = ['caster', 'caster_name', 'casterName', 'by', 'who', 'actor', 'actorName', 'actor_name', 'speaker', 'speaker_name'];
/** Every string of a parsed value, rewritten in place of the old; keys, objects of trade and other people's doings stay. */
export function walk(value, r, { self, voice = 'told', key = null } = {}) {
  if (typeof value === 'string') {
    const exact = r.list.find((p) => p.a === value);
    if (exact) { r.state.count++; return exact.b; }
    return r.text(value, voice);
  }
  if (Array.isArray(value)) return key && THINGS.has(key) ? value : value.map((v) => walk(v, r, { self, voice, key }));
  if (!value || typeof value !== 'object') return value;
  const doer = DOER.map((k) => value[k]).find((v) => typeof v === 'string');
  if (doer && r.list.some((p) => Object.values(value).includes(p.a)) && !['player', 'pc', 'you'].includes(doer.toLowerCase()) && !self.some((n) => n.toLowerCase().startsWith(doer.toLowerCase()) || doer.toLowerCase().startsWith(n.toLowerCase()))) return value;
  const says = value.role === 'user' ? 'self' : value.role ? 'told' : voice;
  // The sheet as it stood in an old prompt: line by line, and never the lines of what is carried.
  if (value.role === 'system' && typeof value.content === 'string') {
    return { ...value, content: value.content.split('\n').map((l) => (/inventory|equipment|gear|carr(?:y|ies)|\bAC\b/i.test(l) ? l : r.text(l))).join('\n') };
  }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, THINGS.has(k) || ['role', 'type', 'kind', 'id', 'key'].includes(k) ? v : walk(v, r, { self, voice: says, key: k })]));
}

/**
 * Take `pairs` ([old, new], the thing itself and what came with it) out of every surface.
 * `tx`: an open transaction; nothing here commits.
 * @returns {{ changed: object, left: object }} counts by surface. `left`: what still reads like it, for the builder.
 */
export async function erase(tx, { characterId, campaignId, pairs, self, isPlayer, others = [] }) {
  const changed = {}; const left = {};
  const played = ['journal_entries', 'hero_story', 'table_agreements'];
  for (const [table, [where, columns]] of Object.entries(SURFACES)) {
    if (where === TALE && campaignId == null) continue;
    const args = where.includes(':campaign') ? [campaignId] : [characterId];
    const rows = (await tx.execute({ sql: `SELECT rowid AS _at, ${columns.join(', ')} FROM ${table} WHERE ${where.replace(/:hero|:campaign/, '?')}`, args })).rows;
    for (const row of rows) {
      const set = {};
      for (const c of columns) {
        const was = row[c];
        if (typeof was !== 'string' || !was) continue;
        const r = rewriter({ pairs, self, isPlayer, others });
        if (!r.left(was) && !(table === 'heard_facts' && c === 'keys_json')) continue;
        const parsed = /^\s*[[{]/.test(was) ? safeParse(was, undefined) : undefined;
        let now;
        if (table === 'heard_facts' && c === 'keys_json') {
          // What a memory is found by goes with what it says.
          if (set.text === undefined || !Array.isArray(parsed)) continue;
          const gone = new Set(pairs.flatMap(([a]) => [...stems(a)])); const come = pairs.flatMap(([, b]) => [...stems(b)]);
          now = JSON.stringify([...new Set([...parsed.filter((k) => !gone.has(k)), ...(parsed.some((k) => gone.has(k)) ? come : [])])]);
        } else now = parsed !== undefined && parsed !== null ? JSON.stringify(walk(parsed, r, { self, voice: 'told' })) : r.text(was, isPlayer && played.includes(table) ? 'self' : 'told');
        if (now !== was && (parsed === undefined || r.state.count || c === 'keys_json')) { set[c] = now; changed[`${table}.${c}`] = (changed[`${table}.${c}`] || 0) + (r.state.count || 1); }
        const still = r.left(set[c] ?? was);
        if (still) left[`${table}.${c}`] = (left[`${table}.${c}`] || 0) + still;
      }
      const cols = Object.keys(set);
      if (cols.length) await tx.execute({ sql: `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE rowid = ?`, args: [...cols.map((c) => set[c]), row._at] });
    }
  }
  // Nobody goes on holding a spell they never had.
  for (const [a] of pairs) {
    const done = await tx.execute(isPlayer
      ? { sql: 'UPDATE characters SET concentrating_on = NULL WHERE id = ? AND LOWER(concentrating_on) = LOWER(?)', args: [characterId, a] }
      : { sql: `UPDATE companions SET concentrating_on = NULL WHERE recruited_by_character_id = ? AND LOWER(concentrating_on) = LOWER(?) AND npc_id IN (SELECT id FROM npcs WHERE name IN (${self.map(() => '?').join(', ')}))`, args: [characterId, a, ...self] });
    if (done.rowsAffected) changed[`${isPlayer ? 'characters' : 'companions'}.concentrating_on`] = 1;
  }
  return { changed, left };
}
export default { erase, rewriter, SURFACES, LEFT_ALONE };
