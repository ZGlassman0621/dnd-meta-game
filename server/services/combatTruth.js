/**
 * No untrue story text in a fight (A4; combat-systems-review, 2026-12-23).
 *
 * The DM writes the story and the engine holds what is so. When a sentence says
 * something the record contradicts, the sentence goes before the player sees
 * it: the dead standing, the standing dead, a blow landed that nobody has rolled
 * for, an enemy acting on the player's turn, a wrong count of who is left, a
 * fight called over while somebody still stands. Speech in quotes is left
 * alone: people may be wrong. A doubtful sentence stays.
 *
 * Pure: no database, no model.
 */
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const QUOTED = /"[^"]*"|“[^”]*”/g;

const DEATH = /\b(?:dead|dies|died|lifeless|corpses?|slain|killed|kills|perish(?:es|ed)?|breathes (?:its|his|her|their) last|(?:goes|went) (?:limp|still)|(?:stops?|stopped) moving|crumples? for good|moves? no more|drops? dead|falls? dead)\b/i;
const NOT_REALLY = /\b(?:not (?:yet )?(?:dead|dying|killed)|n't (?:dead|kill|die)|almost|nearly|half[- ]dead|as if|as though|like a corpse|would|could|might|may|want(?:s|ed)? (?:it|him|her|them|you) dead|before (?:it|he|she|they) dies?|if |until|deadly|to kill|refus\w+ to die|play(?:s|ing)? dead)\b/i;
const ALIVE = /\b(?:still (?:standing|up|on (?:its|his|her|their) feet|alive|fighting|breathing)|on (?:its|his|her|their) feet|staggers?|lunges?|snaps?|snarls?|hisses|circles?|charges?|attacks?|bites?|swings?|advances?|retreats?|recoils?|shakes? (?:it )?off|squeals?|shrieks?|scrambles?|leaps?|springs?|rushes|glares?|growls?|backs? away|limps?|bleeds?|bleeding|wounded|hurt but)\b/i;
const FALLING = /\b(?:body|bodies|corpses?|dead|dies|died|falls?|fell|fallen|drops?|collapses?|crumples?|lifeless|still(?:ness)? now|slain|remains|carcass(?:es)?|last breath|killed|kills|slumps?)\b/i;
const STRIKES = /\b(?:lunges?|leaps?|springs?|snaps?|bites?|sinks? (?:its|his|her|their) (?:teeth|fangs|claws)|claws?|slashes|swings?|stabs?|strikes?|attacks?|charges?|pounces?|shoots?|looses?|fires?|hurls?|casts?|tears? into|rakes?|clamps?|latches?)\b/i;
/** The note the engine gave the DM, handed on as it stood ("8 slashing damage to Bandit 1."). */
const READ_ALOUD = /^\s*\d+ (?:[a-z]+ )?damage to |\blooks? [\w' ]+ \([a-z]+[^)]*,[^)]*,|\bwait for (?:its|the|their) result\b/i;
/** Moving in to strike: told of somebody whose blow was taken out, it goes with the blow. */
const CLOSES_IN = /\b(?:darts?|dives?|lung(?:es|ing)|snapping|biting|leaping|springing|clawing|slashing|swinging|stabbing|striking|charging|pouncing|raking|hurtles?|barrels?|rush(?:es|ing)|press(?:es)? (?:in|the attack)|comes? at)\b/i;
const YOU_HIT = /\b(?:your|you)\b[^.!?]*\b(?:bites? (?:deep|into)|sinks? (?:deep|into|home)|connects?|hits? (?:home|it|him|her|them|the)|lands? (?:true|home|solidly|squarely|hard)|slices? (?:through|into|across|open)|cuts? (?:deep|through|into|across|down)|carves?|cleaves? (?:through|into)|pierces?|punches? through|drives? (?:deep|home|through|into)|draws? blood|opens? a|crunch(?:es)?|thuds? into|catch(?:es)? (?:it|him|her|the)|kills?)\b/i;
const YOU_MISS = /\b(?:your|you)\b[^.!?]*\b(?:miss(?:es)?|goes wide|whistles? (?:past|over)|glances? off|finds? (?:only|nothing but) (?:air|stone))\b/i;
/** Told of somebody who is up: down, out or dying. The subject is "you" or their name. */
const DOWN = String.raw`(?:(?:fall|slump|drop|collapse|crumple|lie|go|are|is|falls|slumps|drops|collapses|crumples|lies|goes)\b[^.!?]*(?<!\b(?:the|a|an|its|his|her|their|two|three|of)\s(?:\w+\s)?)\b(?:unconscious|senseless|motionless|lifeless|limp|dead(?! (?:silent|quiet|ahead|center|set))|dying|out cold)|(?:black|pass)(?:es)? out|loses? consciousness|dies?)\b`;
/** A hurt enemy told as finished, by "he" or "it", after a blow it lived through. */
const FINISHED = /\b(?:crumples?|collapses?|topples?|goes (?:still|limp)|lies? (?:still|motionless|unmoving)|(?:shudders?|twitch(?:es)?) once|falls? (?:dead|lifeless)|breathes? (?:his|her|its|their) last|does not (?:rise|get up|move))\b/i;
const LANDS = /\b(?:sinks? (?:deep|into|home)|(?:teeth|fangs|claws|blade|sword|club|arrow|spear|axe|dagger|steel)\b[^.!?]*\b(?:find|sink|tear|bite|punch|cut|rake|clamp|pierce|slice|drive)s?\b[^.!?]*\b(?:flesh|skin|leg|calf|arm|shoulder|side|thigh|you|ankle|hand|ribs|back|chest)|draws? blood|connects|lands? (?:hard|true|home|squarely|solidly)|pain (?:flares|shoots|lances|blooms|explodes))\b/i;
const FAILS = /\b(?:miss(?:es)?|goes wide|whistles? past|glances? off|snap(?:s|ping)? (?:shut )?(?:on|at) (?:empty|thin|nothing)|finds? (?:only|nothing but) (?:air|stone)|just short|(?:clang|scrape|skid)s? (?:harmlessly|off))\b/i;
const OVER = /\b(?:(?:the )?(?:fight|battle|combat|melee) (?:is|was) (?:over|done|won|finished)|none (?:of them )?(?:are|is) left|last of (?:them|the \w+) (?:falls|dies|flees|is dead|drops|collapses)|no (?:enem\w+|foes?|one) (?:left|remains?) (?:standing|to fight)?)\b/i;
const ARRIVES = /\b(?:arriv\w*|burst\w*|pour\w*|join\w*|appear\w*|rush\w*|storm\w*|charg\w*|com(?:e|es|ing)|came|emerg\w*|step\w*|reinforce\w*|another|(?:two|three|four|five|six|more) )/i;
const NUMBERS = { no: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, 'a single': 1, 'only one': 1 };
const LEFT = /\b(?:remains?|(?:is|are) left|left standing|still (?:stand|standing|up|on)|to go|left alive)\b/i;

const baseName = (n) => String(n || '').replace(/\s+\d+$/, '');
const lastWord = (n) => baseName(n).split(/\s+/).pop();

/** Text in sentences, markers and line breaks kept with the sentence they follow. */
export function sentences(text) {
  const src = String(text || '');
  const out = [];
  let cur = '';
  let depth = 0;
  let quote = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    cur += ch;
    if (ch === '[') depth++;
    else if (ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === '"') quote = !quote;
    else if (ch === '“') quote = true;
    else if (ch === '”') quote = false;
    if (depth) continue;
    if (ch === '\n') { if (cur.trim()) out.push(cur); else if (out.length) out[out.length - 1] += cur; cur = ''; quote = false; continue; }
    const ended = /[.!?…]/.test(ch) || (/["”*_)]/.test(ch) && /[.!?…]["”*_)]*$/.test(cur));
    if (ended && !quote && (i + 1 === src.length || /\s/.test(src[i + 1]))) {
      while (i + 1 < src.length && src[i + 1] === ' ') cur += src[++i];
      out.push(cur); cur = '';
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Which of these combatants a sentence is about: by full name, else by a bare name only one of them has. */
function namedIn(sentence, list) {
  const low = sentence.toLowerCase();
  const full = list.filter((c) => new RegExp(`\\b${esc(c.name.toLowerCase())}\\b(?!\\s*\\d)`).test(low));
  if (full.length) return full;
  const shared = (word) => list.filter((c) => lastWord(c.name).toLowerCase() === word);
  const hit = list.filter((c) => {
    const w = lastWord(c.name).toLowerCase();
    return w.length > 2 && new RegExp(`\\b${esc(w)}\\b(?!\\s*\\d)`).test(low) && shared(w).length === 1;
  });
  return hit;
}

/** All of one kind, spoken of together ("the rats", "both bandits"). */
function pluralKind(sentence, list) {
  const kinds = new Map();
  for (const c of list) { const w = lastWord(c.name).toLowerCase(); kinds.set(w, [...(kinds.get(w) || []), c]); }
  for (const [w, members] of kinds) if (new RegExp(`\\b${esc(w)}s\\b`, 'i').test(sentence)) return members;
  return null;
}

/**
 * Cut what is not so.
 *
 * combatants  from combatFactsService.combatants(), as things stand AFTER the
 *             engine settled this reply
 * turn        'player' while the player holds the turn, else the acting
 *             combatant's name
 * result      for an NPC's turn: { hit: true|false|null } what the engine rolled
 * unrolled    the player's own attack waits on a die: nothing has landed
 * judged      the player's attack was judged now: { hit, killed, target }
 * barred      enemies whose out-of-turn blow was taken out of this reply: the
 *             sentence that tells it goes too
 * absent      people the engine did not let into the fight: they never arrived
 *
 * Returns { text, cut: [{ sentence, why }] }.
 */
export function trueStory(text, { combatants = [], turn = 'player', result = null, unrolled = false, judged = null, diedNow = [], barred = [], absent = [] } = {}) {
  const enemies = combatants.filter((c) => c.type === 'enemy');
  const standing = combatants.filter((c) => c.type !== 'enemy' && c.state === 'up');
  const hero = standing.find((c) => c.type === 'player');
  const downed = (plain) => (hero && (new RegExp(`\\byou ${DOWN}`, 'i').test(plain) || /\b(?:your (?:fallen|unconscious|motionless|lifeless|limp) (?:body|form)|roll (?:a|your) death sav)/i.test(plain)))
    || standing.some((c) => [c.name, String(c.name).split(/\s+/)[0]].some((n) => new RegExp(`\\b${esc(n)} ${DOWN}|\\b${esc(n)}['’]s (?:fallen|unconscious|motionless|lifeless|limp) (?:body|form)\\b`, 'i').test(plain)));
  const out = enemies.filter((c) => c.state !== 'up');
  const up = enemies.filter((c) => c.state === 'up');
  const cut = [];
  const kept = [];
  const fresh = new Set(diedNow.map((n) => String(n).toLowerCase()));

  const wrong = (s) => {
    const plain = s.replace(/\[[^\]]*\]/g, ' ').replace(QUOTED, ' ');
    if (!plain.trim()) return null;
    if (READ_ALOUD.test(plain)) return 'the engine\'s own note, read aloud';
    const about = namedIn(plain, enemies);
    const gone = about.filter((c) => c.state !== 'up');
    const here = about.filter((c) => c.state === 'up');
    const real = !NOT_REALLY.test(plain);
    if (real && downed(plain)) return 'they are up, not down';
    if (judged?.hit && !judged.killed && real && up.some((c) => c.name === judged.target) && FINISHED.test(plain) && !gone.length && !/^\s*you\b|\b(?:one|a) knee\b|\bcatches (?:him|her|it)self\b/i.test(plain)) return 'they are still up';

    // "ducks beneath Wolf 2's snapping jaws", with Wolf 2 dead on the ground (scene 9 live).
    if (gone.some((c) => c.state === 'dead' && new RegExp(`\\b${esc(c.name)}['’]s (?:\\w+ )?(?:snapping|slashing|swinging|gnashing|lunging|raking|darting|waiting|raised|whirling|flailing|biting)\\b`, 'i').test(plain))) return 'the dead are not fighting';
    if (gone.length && !here.length && gone.every((c) => c.state === 'dead') && ALIVE.test(plain) && !FALLING.test(plain)) return 'the dead are not standing';
    if (gone.length && !here.length && gone.every((c) => c.state !== 'dead' && c.state !== 'up') && STRIKES.test(plain) && !/\b(?:flee|fled|runs?|away|gone|yield|surrender)/i.test(plain) && turn !== gone[0].name) return 'somebody out of the fight does not attack';
    if (here.length && !gone.length && DEATH.test(plain) && real) return 'somebody still standing is not dead';
    if (!about.length && real && DEATH.test(plain)) {
      const kind = pluralKind(plain, enemies);
      if (kind && kind.every((c) => c.state === 'up')) return 'they are not dead';
    }

    // How many are left, when a number is given.
    const count = plain.match(/\b(only one|a single|no|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b(?:\s+(?:of the|more|other|last|remaining|giant|surviving))*\s+([a-z]+)/i);
    if (count && LEFT.test(plain)) {
      const said = NUMBERS[count[1].toLowerCase()] ?? Number(count[1]);
      const word = count[2].toLowerCase().replace(/s$/, '');
      const kind = enemies.filter((c) => lastWord(c.name).toLowerCase().replace(/s$/, '') === word);
      const pool = kind.length ? kind : /^(?:enem|foe|attacker|of|remain|left|still|are|is)/.test(word) ? enemies : null;
      if (pool?.length && Number.isFinite(said) && pool.filter((c) => c.state === 'up').length !== said) return 'that is not how many are left';
    }
    if (OVER.test(plain) && up.length && real) return 'the fight is not over';

    if (absent.some((n) => new RegExp(`\\b${esc(lastWord(n))}(?:s|es)?\\b`, 'i').test(plain)) && ARRIVES.test(plain) && real) return 'nobody came';
    if (about.some((c) => barred.includes(c.name)) && (STRIKES.test(plain) || CLOSES_IN.test(plain))) return 'it was not their turn to strike';
    if (unrolled && (YOU_HIT.test(plain) || YOU_MISS.test(plain))) return 'nobody has rolled for that yet';
    if (judged && !judged.hit && YOU_HIT.test(plain) && real) return 'that blow missed';
    if (judged?.hit && YOU_MISS.test(plain) && real) return 'that blow landed';

    if (turn === 'player') {
      // Enemies have their own turns. Shifting, watching, snarling are fine; striking is not.
      const actor = here.length ? here : pluralKind(plain, up);
      if (actor?.length && STRIKES.test(plain) && LANDS.test(plain) && !/^\s*(?:you|your)\b/i.test(plain)) return 'no enemy strikes on the player\'s turn';
      const lead = actor?.length ? plain.search(new RegExp(`\\b${esc(lastWord(actor[0].name))}`, 'i')) : -1;
      const verb = plain.search(STRIKES);
      if (lead >= 0 && verb > lead && /\b(?:at|into|toward|towards|for|on) (?:you|your)\b/i.test(plain) && !/^\s*(?:you|your|as you|when you)\b/i.test(plain)) return 'no enemy strikes on the player\'s turn';
    } else if (turn) {
      const others = combatants.some((c) => c.name === turn && c.type === 'enemy') ? here.filter((c) => c.name !== turn) : [];
      if (others.length && !here.some((c) => c.name === turn) && STRIKES.test(plain) && LANDS.test(plain)) return 'it is somebody else\'s turn';
      if (result?.hit === false && LANDS.test(plain) && real) return 'that blow missed';
      if (result?.hit === true && FAILS.test(plain) && real) return 'that blow landed';
      if (result?.hit === null && (LANDS.test(plain) && STRIKES.test(plain)) && real) return 'the engine rolled no such blow';
    }
    return null;
  };

  for (const s of sentences(text)) {
    const why = [...fresh].some((n) => s.toLowerCase().includes(n)) && FALLING.test(s) ? null : wrong(s);
    if (!why) { kept.push(s); continue; }
    cut.push({ sentence: s.trim(), why });
    // A marker is the engine's business, not the story's.
    const marks = s.match(/\[[A-Z_]+[^\]]*\]/g);
    if (marks) kept.push(`${marks.join(' ')} `);
  }
  return { text: kept.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), cut };
}

// ---------------------------------------------------------------------------
// Markers that may not run in this reply
// ---------------------------------------------------------------------------
const FIELD = (m, name) => (m.match(new RegExp(`\\b${name}\\s*=\\s*"?([^"\\]]*?)"?(?=\\s+\\w+\\s*=|\\s*\\])`, 'i')) || [])[1]?.trim() || '';

/**
 * On the player's turn the DM speaks for nobody else. Whatever it wrote for an
 * enemy or a companion is taken out before the engine sees it, rather than
 * refused after: each of them has a turn of its own.
 */
export function stripOthersActions(text, isPlayer) {
  const dropped = [];
  const out = String(text || '').replace(/\[(ENEMY_ATTACK|ENEMY_CAST|MULTIATTACK|LEGENDARY_SPEND|LAIR_ACTION|COMBAT_END|TURN_ADVANCE|ATTACK|SPELL_CAST|OPPORTUNITY_ATTACK)\b[^\]]*\]\s*/gi, (m, key) => {
    const K = key.toUpperCase();
    if (K === 'ATTACK' && (isPlayer(FIELD(m, 'Attacker')) || /Ready\s*=\s*"?true/i.test(m))) return m;
    if (K === 'SPELL_CAST' && (!FIELD(m, 'Caster') || isPlayer(FIELD(m, 'Caster')) || /(?:Ready|Reaction)\s*=\s*"?true/i.test(m))) return m;
    // An opportunity attack is a reaction, and belongs on other people's turns.
    if (K === 'OPPORTUNITY_ATTACK') return m;
    if (K === 'ENEMY_ATTACK' && /Ready\s*=\s*"?true/i.test(m)) return m;
    dropped.push(m.trim());
    return '';
  });
  return { text: out, dropped };
}

/**
 * One spell on several people is one cast. The DM sometimes writes it once for each of
 * them, and the engine then casts it on the first and refuses the rest (scene 4 live).
 */
export function oneCast(text) {
  const src = String(text || '');
  const casts = [...src.matchAll(/\[SPELL_CAST\b[^\]]*\]/gi)].map((m) => m[0]);
  let out = src;
  for (const first of casts) {
    const key = (m) => ['Spell', 'Caster', 'Level'].map((f) => FIELD(m, f).toLowerCase()).join('|');
    const same = casts.filter((m) => key(m) === key(first));
    if (same[0] !== first || same.length < 2) continue;
    const at = same.flatMap((m) => (FIELD(m, 'Targets') || FIELD(m, 'Target')).split(',')).map((x) => x.trim()).filter(Boolean);
    if (at.length < 2) continue;
    const bare = first.replace(/\s*\bTargets?\s*=\s*"[^"]*"/gi, '').replace(/\]$/, '');
    let done = false;
    for (const m of same) { out = out.replace(m, done ? '' : `${bare} Targets="${[...new Set(at)].join(', ')}"]`); done = true; }
  }
  return out;
}

/** Who the taken-out markers were for. */
export const actorsIn = (dropped) => [...new Set((dropped || []).map((m) => FIELD(m, 'Enemy') || FIELD(m, 'Attacker') || FIELD(m, 'Caster')).filter(Boolean))];

/**
 * On an NPC's turn: only that NPC acts. A bare name the DM shortened ("Rat" on
 * Rat 2's turn) is that NPC's; anybody else's move is taken out. What happens on
 * other people's turns by the book stays: reactions, readied blows, legendary
 * actions, the lair.
 */
export function ownActionsOnly(text, entry) {
  const dropped = [];
  const me = String(entry?.name || '');
  const same = (n) => n.toLowerCase() === me.toLowerCase();
  const mine = (n) => same(n) || (n && baseName(me).toLowerCase() === baseName(n).toLowerCase() && !/\d$/.test(n));
  const out = String(text || '').replace(/\[(ENEMY_ATTACK|ENEMY_CAST|MULTIATTACK|COMBAT_END|TURN_ADVANCE|ATTACK|SPELL_CAST)\b[^\]]*\]\s*/gi, (m, key) => {
    const K = key.toUpperCase();
    const drop = () => { dropped.push(m.trim()); return ''; };
    if (K === 'COMBAT_END' || K === 'TURN_ADVANCE') return drop();
    if (/\b(?:Ready|Reaction|Legendary)\s*=\s*"?true/i.test(m)) return m;
    const field = K === 'ATTACK' ? 'Attacker' : K === 'SPELL_CAST' ? 'Caster' : 'Enemy';
    const who = FIELD(m, field);
    if (K === 'SPELL_CAST' && !who) return entry?.type === 'enemy' ? drop() : m;
    if (!mine(who)) return drop();
    return same(who) ? m : m.replace(new RegExp(`(\\b${field}\\s*=\\s*)"?${esc(who)}"?`, 'i'), (_m, pre) => `${pre}"${me}"`);
  });
  return { text: out, dropped };
}

export default { sentences, trueStory, stripOthersActions, oneCast, ownActionsOnly };
