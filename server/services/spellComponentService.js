/**
 * Spell components that can stop a cast (light-and-components, 2026-12-03;
 * 2024 PHB Ch. 7 "Components").
 *
 *   Verbal   — refused while the caster cannot speak.
 *   Somatic  — refused with no free hand: hands bound, or both occupied. The
 *              hand holding a focus or the material can make the gestures of a
 *              spell that has a Material component. War Caster lifts the
 *              occupied-hands rule, not the bound one.
 *   Material — an ordinary material needs a Component Pouch, a spellcasting
 *              focus, or the material itself. Costly and consumed materials
 *              are spellMaterialService's.
 *
 * Stored states read: the conditions `silenced` and `hands_bound` (engine
 * states, not book conditions). Incapacitated casters are refused earlier.
 * Hands are the equipment slots mainHand and offHand.
 */
import { dbGet } from '../database.js';
import { safeParse } from '../utils/safeParse.js';
import { lookupSpell, spellMaterial, materialIsEnforced } from '../data/spellCatalog.js';
import { FOCUSES, TOOLS } from '../data/equipment2024.js';
import { getConditions, normalizeConditionKey } from './conditionService.js';
import { hasFeat } from './classFeatureService.js';

/** PHB spells whose material is stored nowhere because it has a cost the
 *  inventory check cannot read (coins, a wielded weapon). Left unchecked, as
 *  repo-check-fixes-spells-materials left them. */
const UNCHECKED_MATERIAL = new Set(['gentle repose', 'true strike', 'conjure barrage', 'conjure volley', 'steel wind strike']);

const FOCUS_NAMES = new Set(Object.values(FOCUSES).flat().map((f) => f.name.toLowerCase()));
const FOCUS_PHRASE = /\b(component pouch|spellcasting focus|arcane focus|druidic focus|holy symbol)\b/i;
const INSTRUMENTS = new Set(TOOLS.filter((t) => t.category === 'instrument').map((t) => t.name.toLowerCase()));
const ARTISAN = new Set(TOOLS.filter((t) => t.category === 'artisan').map((t) => t.name.toLowerCase()));

const nameOf = (item) => String(item?.name || (typeof item === 'string' ? item : '')).trim();
const bare = (item) => nameOf(item).toLowerCase().replace(/\s*\([^)]*\)\s*$/, '').trim();

/** Is this item a pouch or a focus this class may use? */
export function isFocusOrPouch(item, className = '') {
  const full = nameOf(item);
  const n = bare(item);
  if (!n) return false;
  if (FOCUS_NAMES.has(n) || FOCUS_PHRASE.test(full)) return true;
  const cls = String(className || '').toLowerCase();
  // Substitutes only one class may use.
  if (cls === 'bard') return INSTRUMENTS.has(n);
  if (cls === 'artificer') return ARTISAN.has(n) || n === "thieves' tools";
  if (cls === 'wizard') return n === 'spellbook';
  if (cls === 'magus') return n === 'astrolabe';
  return false;
}

/** Is this item the ordinary material named in the spell's text? */
export function isTheMaterial(item, materialText) {
  const n = bare(item);
  if (n.length < 3 || !materialText) return false;
  const escaped = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${escaped}(e?s)?\\b`, 'i').test(materialText);
}

async function loadCaster(characterId, casterKind, casterId) {
  const party = await dbGet('SELECT name, class, inventory, equipment, feats FROM characters WHERE id = ?', [characterId]);
  const partyItems = safeParse(party?.inventory, []);
  if (casterKind !== 'companion') {
    return {
      name: party?.name || 'The caster', className: party?.class, feats: party?.feats,
      equipment: safeParse(party?.equipment, {}) || {}, carried: Array.isArray(partyItems) ? partyItems : [],
    };
  }
  const row = await dbGet(
    'SELECT c.companion_class, c.companion_feats, c.equipment, c.inventory, n.name FROM companions c LEFT JOIN npcs n ON n.id = c.npc_id WHERE c.id = ?',
    [casterId]);
  const own = safeParse(row?.inventory, []);
  return {
    name: row?.name || 'The companion', className: row?.companion_class, feats: row?.companion_feats,
    equipment: safeParse(row?.equipment, {}) || {},
    // The party's goods are carried on the recruiting character (migration 032).
    carried: [...(Array.isArray(own) ? own : []), ...(Array.isArray(partyItems) ? partyItems : [])],
  };
}

const refuse = (gate, reason, remedy) => ({ ok: false, gate, reason, remedy });

/** The V and S gates alone, for any creature with a condition list. */
export function voiceAndHandsGate(spellName, conditions, casterName = 'The caster') {
  const parts = lookupSpell(spellName)?.components || [];
  const have = new Set((conditions || []).map((c) => normalizeConditionKey(c)).filter(Boolean));
  if (parts.includes('V') && have.has('silenced')) {
    return refuse('verbal', `${casterName} cannot speak (silenced), and ${spellName} has a verbal component`, 'End the silence or move out of it, or cast a spell with no verbal component.');
  }
  if ((parts.includes('S') || parts.includes('M')) && have.has('hands_bound')) {
    return refuse('somatic', `${casterName}'s hands are bound, and ${spellName} needs a free hand (${parts.includes('S') ? 'somatic' : 'material'} component)`, 'Get the hands free, or cast a spell with only a verbal component.');
  }
  return { ok: true };
}

/**
 * Can this party member supply the spell's components? casterKind 'player' or
 * 'companion' (with casterId). Returns { ok } or { ok: false, gate, reason, remedy }.
 */
export async function checkSpellComponents(characterId, spellName, { casterKind = 'player', casterId = null, level = null, free = false } = {}) {
  const info = lookupSpell(spellName);
  const parts = info?.components || [];
  if (!characterId || !parts.length) return { ok: true };
  // A feat may lift them: a subtle school, rote casting, a familiar's own calling.
  const { castExemption } = await import('./magicFeatService.js');
  const lifted = level == null ? null : await castExemption(casterKind, casterKind === 'companion' ? casterId : characterId, spellName, level, { free });
  if (lifted?.all || lifted?.ordinary) return { ok: true, lifted };
  const caster = await loadCaster(characterId, casterKind, casterId);
  const me = casterKind === 'companion' ? casterId : characterId;
  // Something worn may do it for them: a ring's hidden chamber, a trophy's hand, a puppet's mouth.
  const worn_ = await (await import('./arcanaItemService.js')).castWaiver(casterKind, me, spellName, { slot: Number(level ?? info.level) > 0 && !free });
  const conditions = (await getConditions(casterKind, me).catch(() => [])).filter((c) => !(worn_?.verbal && normalizeConditionKey(c) === 'silenced') && !(worn_?.somatic && normalizeConditionKey(c) === 'hands_bound'));
  const voice = voiceAndHandsGate(spellName, conditions, caster.name);
  if (!voice.ok) return voice;

  const key = String(spellName).toLowerCase().trim();
  const material = spellMaterial(spellName);
  const costly = materialIsEnforced(material) || UNCHECKED_MATERIAL.has(key);
  const worn = Object.values(caster.equipment).filter((e) => e && nameOf(e));

  const { mainHand, offHand } = caster.equipment;
  if (parts.includes('S') && !worn_?.somatic && nameOf(mainHand) && nameOf(offHand) && !hasFeat(caster.feats, 'War Caster')) {
    const hands = [mainHand, offHand];
    // An Emblem is borne on a Shield, so that hand holds the focus.
    const emblem = /shield/i.test(nameOf(offHand)) && caster.carried.some((i) => bare(i) === 'emblem');
    const handIsEnough = parts.includes('M') && !costly
      && (emblem || hands.some((h) => isFocusOrPouch(h, caster.className) || isTheMaterial(h, material?.text) || FOCUS_PHRASE.test(nameOf(h))));
    if (!handIsEnough) {
      return refuse('somatic', `${caster.name} has no free hand for the somatic component of ${spellName} (holding ${nameOf(mainHand)} and ${nameOf(offHand)})`, `Put away the ${nameOf(mainHand)} or the ${nameOf(offHand)} (unequip it on the character sheet), then cast.`);
    }
  }

  if (parts.includes('M') && !costly && !lifted?.material && !worn_?.material) {
    const has = [...caster.carried, ...worn].some((i) => isFocusOrPouch(i, caster.className) || isTheMaterial(i, material?.text));
    if (!has) {
      return refuse('focus', `${caster.name} carries no component pouch, no spellcasting focus and not the material${material?.text ? ` (${material.text})` : ''} for ${spellName}`, 'Carry a Component Pouch or a spellcasting focus, or the material itself.');
    }
  }
  return { ok: true };
}
