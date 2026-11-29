// SPIKE: turn results-*.jsonl into summary.json and printed tables, and write the fixture sample.
import fs from 'node:fs';
import path from 'node:path';
import {
  readJsonl, HERE, SEED_COUNT, skeletonFor, chapterOf, ctxFor, validateChapter, templateChapter, VALIDATE, TYPES, SLOTS,
  extractLLMJson, MONSTERS, ALIGNMENTS, legal,
} from './lib.mjs';

const C = readJsonl(path.join(HERE, 'results-C.jsonl'));
const B = readJsonl(path.join(HERE, 'results-B.jsonl'));
const A = readJsonl(path.join(HERE, 'results-A.jsonl'));
const R = readJsonl(path.join(HERE, 'results-repair.jsonl'));
const out = { generated: new Date().toISOString() };

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const p95 = (xs) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.ceil(0.95 * xs.length) - 1] : null);
const r1 = (x) => (x === null ? null : Math.round(x * 10) / 10);
const hist = (lists) => {
  const h = {};
  for (const list of lists) for (const code of new Set(list)) h[code] = (h[code] || 0) + 1;
  return h;
};
// Wilson 95% interval on a proportion, in percent.
function wilson(k, n) {
  if (!n) return null;
  const z = 1.96;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const m = p + (z * z) / (2 * n);
  const w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [r1((100 * (m - w)) / d), r1((100 * (m + w)) / d)];
}
const rate = (rows) => {
  const k = rows.filter((r) => r.pass).length;
  return { runs: rows.length, pass: k, pct: r1((100 * k) / rows.length), ci95: wilson(k, rows.length), histogram: hist(rows.map((r) => r.failures.map((f) => f.code))) };
};
const cost = (rows) => ({
  meanSec: r1(mean(rows.map((r) => r.ms / 1000))), p95Sec: r1(p95(rows.map((r) => r.ms / 1000))),
  meanPromptTokens: r1(mean(rows.map((r) => r.promptTokens))), meanCachedTokens: r1(mean(rows.map((r) => r.cachedTokens ?? 0))),
  meanOutTokens: r1(mean(rows.map((r) => r.outTokens))), p95OutTokens: p95(rows.map((r) => r.outTokens)),
  notStop: rows.filter((r) => r.done !== 'stop').length, errors: rows.filter((r) => r.error).length, promptTruncated: rows.filter((r) => r.truncatedPrompt).length,
});

// ---- Sense signals: things job 1's validators do not judge. Counted mechanically, not part of validity. ----
const SKILLS = ['Acrobatics', 'Animal Handling', 'Arcana', 'Athletics', 'Deception', 'History', 'Insight', 'Intimidation', 'Investigation', 'Medicine', 'Nature', 'Perception', 'Performance', 'Persuasion', 'Religion', 'Sleight of Hand', 'Stealth', 'Survival'];
const proseOf = (v) => {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(proseOf);
  if (v && typeof v === 'object') return Object.entries(v).filter(([k]) => !['id', 'giverId', 'placeId', 'slotId', 'nameId', 'secretSlotId', 'statBlock', 'monster', 'check', 'alignment', 'role', 'agendaTier', 'region', 'type', 'tier', 'status'].includes(k)).flatMap(([, x]) => proseOf(x));
  return [];
};
function senses(list) {
  const s = { pieces: list.length, rawIdInProse: 0, checks: 0, checkPurposeNamesAnotherSkill: 0, secrets: 0, secretPcAlreadyKnows: 0, facts: 0, patrons: 0, patronPlacedInDungeon: 0, rivalOrEnemyWithStatBlock: 0, nonEnglishOrFence: 0, longestText: 0, veryShortText: 0 };
  for (const { type, piece, chapter } of list) {
    if (!piece) continue;
    const prose = proseOf(piece);
    if (prose.some((t) => /\bc1-[plqsne]\d/.test(t))) s.rawIdInProse++;
    if (prose.some((t) => /```|\}\s*\{|Wait,|<\w+\|>|[一-鿿]/.test(t))) s.nonEnglishOrFence++;
    s.longestText = Math.max(s.longestText, ...prose.map((t) => t.length));
    if (prose.some((t) => t.length < 8)) s.veryShortText++;
    for (const c of piece.checks || []) {
      s.checks++;
      const other = SKILLS.filter((k) => k !== c.check && new RegExp(`\\b${k}\\b`, 'i').test(c.purpose));
      if (other.length && !new RegExp(`\\b${c.check}\\b`, 'i').test(c.purpose)) s.checkPurposeNamesAnotherSkill++;
    }
    if (type === 'person') {
      if (piece.secret) { s.secrets++; if ((piece.secret.knowledgeFlags || []).some((f) => f.id === 'pc' && f.knows === 1)) s.secretPcAlreadyKnows++; }
      s.facts += (piece.facts || []).length;
      if (piece.role === 'patron') { s.patrons++; if (chapter.places.find((p) => p.id === piece.placeId)?.type === 'dungeon') s.patronPlacedInDungeon++; }
      if (piece.statBlock) s.rivalOrEnemyWithStatBlock++;
    }
  }
  return s;
}

// ---- Arm C ----
const chapters = {};
for (let s = 1; s <= SEED_COUNT; s++) chapters[s] = chapterOf(skeletonFor(s), 1);
out.C = { total: { ...rate(C), ...cost(C) }, byType: {}, sense: senses(C.map((r) => ({ ...r, chapter: chapters[r.s] }))) };
for (const t of TYPES) { const rows = C.filter((r) => r.type === t); out.C.byType[t] = { ...rate(rows), ...cost(rows) }; }

function chapterRows(arm) {
  const rows = [];
  for (let s = 1; s <= SEED_COUNT; s++) {
    const skeleton = skeletonFor(s);
    const chapter = chapters[s];
    let pieces; let ms;
    if (arm === 'C') {
      const firsts = C.filter((r) => r.s === s && r.first);
      const want = TYPES.reduce((n, t) => n + chapter[SLOTS[t]].length, 0);
      if (firsts.length !== want) { rows.push({ s, incomplete: `${firsts.length}/${want}` }); continue; }
      pieces = firsts.map((r) => ({ type: r.type, piece: r.piece }));
      ms = firsts.reduce((n, r) => n + r.ms, 0);
    } else {
      const r = B.find((x) => x.s === s);
      if (!r) { rows.push({ s, incomplete: 'no run' }); continue; }
      pieces = r.pieces; ms = r.ms;
    }
    const g = (t) => pieces.filter((p) => p.type === t).map((p) => p.piece);
    const ctx = ctxFor(skeleton);
    const v = validateChapter(templateChapter(ctx), ctx, { people: g('person'), quests: g('quest'), places: g('place') });
    const bad = new Set(v.failures.filter((f) => f.code.startsWith('chapter.')).map((f) => f.code));
    rows.push({ s, pieces: pieces.length, ms, pass: v.pass, failures: v.failures.map((f) => ({ code: f.code })), chapterCodes: [...bad], overBudget: v.failures.find((f) => f.code === 'chapter.danger_over_budget')?.message });
  }
  const ok = rows.filter((r) => !r.incomplete);
  return { ...rate(ok), meanSec: r1(mean(ok.map((r) => r.ms / 1000))), p95Sec: r1(p95(ok.map((r) => r.ms / 1000))), meanPieces: r1(mean(ok.map((r) => r.pieces))), incomplete: rows.filter((r) => r.incomplete), overBudget: ok.filter((r) => r.overBudget).map((r) => `seed ${r.s}: ${r.overBudget}`) };
}
out.C.chapter = chapterRows('C');

// ---- Arm B ----
const bp = B.flatMap((r) => r.pieces.map((p) => ({ ...p, s: r.s })));
out.B = { total: { ...rate(bp) }, byType: {}, perCall: cost(B), callsParsed: B.filter((r) => r.parsed).length, calls: B.length, chapter: chapterRows('B'), sense: senses(bp.map((r) => ({ ...r, chapter: chapters[r.s] }))) };
for (const t of TYPES) out.B.byType[t] = rate(bp.filter((p) => p.type === t));
// Cross-piece sameness: how often two pieces in one chapter choose the same thing.
const within = (arm) => {
  let dupQuestTitle = 0; let sameDanger = 0; let places = 0; let dupPair = 0;
  for (let s = 1; s <= SEED_COUNT; s++) {
    const ps = arm === 'C' ? C.filter((r) => r.s === s && r.first).map((r) => ({ type: r.type, piece: r.piece })) : (B.find((x) => x.s === s)?.pieces || []);
    const titles = ps.filter((p) => p.type === 'quest' && p.piece).map((p) => p.piece.title.toLowerCase());
    if (new Set(titles).size !== titles.length) dupQuestTitle++;
    const keys = ps.filter((p) => p.type === 'place' && p.piece).map((p) => p.piece.dangers.map((d) => d.monster).sort().join('+'));
    places += keys.length;
    for (let i = 0; i < keys.length; i++) if (keys.indexOf(keys[i]) !== i) sameDanger++;
    const descs = ps.filter((p) => p.type === 'place' && p.piece).map((p) => p.piece.description.slice(0, 40).toLowerCase());
    if (new Set(descs).size !== descs.length) dupPair++;
  }
  return { chaptersWithDuplicateQuestTitle: dupQuestTitle, placesRepeatingAnotherPlacesExactMonsterSet: sameDanger, places, chaptersWithTwoPlacesOpeningWithTheSame40Chars: dupPair };
};
out.B.within = within('B'); out.C.within = within('C');

// ---- Arm A: raw judgement, then what is mechanically checkable in the old shape. ----
const raw = { npcs: [], locations: [], sideQuests: [] };
const checks = { npcs: 0, npcRoleNotInList: 0, npcAlignmentNotInList: 0, locations: 0, locationTypeNotInList: 0, sideQuests: 0, giverNotInPlan: 0, questLocationNotInPlan: 0, dangers: 0, dangerNotInBestiary: 0, acts: 0, actNpcRefs: 0, actNpcNotInPlan: 0, actLocRefs: 0, actLocNotInPlan: 0, secretsWithKnowers: 0, anyRefusalBranch: 0 };
const ROLES = ['patron', 'rival', 'merchant', 'guide', 'companion_candidate', 'ally', 'enemy', 'mentor', 'neutral'];
const TYPE_OK = ['city', 'town', 'village', 'dungeon', 'ruins', 'temple', 'inn', 'landmark', 'cave', 'forest', 'mountain', 'wilderness', 'fortress', 'other'];
const alignKey = new Set(ALIGNMENTS.map((a) => a.toLowerCase().replace(' ', '_')));
let usable = 0;
for (const r of A) {
  let plan; try { plan = extractLLMJson(r.text); } catch { continue; }
  usable++;
  const ctx = ctxFor(skeletonFor(r.s));
  const npcs = plan.npcs || []; const locs = plan.locations || []; const sq = plan.side_quests || [];
  const n = new Set(npcs.map((x) => String(x.name).toLowerCase())); const l = new Set(locs.map((x) => String(x.name).toLowerCase()));
  for (const x of npcs) { const v = VALIDATE.person(x, ctx); raw.npcs.push({ pass: v.pass, failures: v.failures }); checks.npcs++; if (!ROLES.includes(x.role)) checks.npcRoleNotInList++; if (!alignKey.has(x.alignment)) checks.npcAlignmentNotInList++; }
  for (const x of locs) { const v = VALIDATE.place(x, ctx); raw.locations.push({ pass: v.pass, failures: v.failures }); checks.locations++; if (!TYPE_OK.includes(x.type)) checks.locationTypeNotInList++; for (const d of x.dangers || []) { checks.dangers++; if (!MONSTERS.some((m) => m.key === String(d).toLowerCase())) checks.dangerNotInBestiary++; } }
  for (const x of sq) { const v = VALIDATE.quest(x, ctx); raw.sideQuests.push({ pass: v.pass, failures: v.failures }); checks.sideQuests++; if (!n.has(String(x.quest_giver).toLowerCase())) checks.giverNotInPlan++; if (!l.has(String(x.location).toLowerCase())) checks.questLocationNotInPlan++; }
  for (const a of plan.main_quest?.acts || []) { checks.acts++; for (const x of a.key_npcs || []) { checks.actNpcRefs++; if (!n.has(String(x).toLowerCase())) checks.actNpcNotInPlan++; } for (const x of a.key_locations || []) { checks.actLocRefs++; if (!l.has(String(x).toLowerCase())) checks.actLocNotInPlan++; } }
}
out.A = { calls: A.length, usable, strictJson: A.filter((r) => r.strictJson).length, cost: cost(A), raw: Object.fromEntries(Object.entries(raw).map(([k, rows]) => [k, rate(rows)])), checks };

// ---- Repair ----
const failCount = C.filter((r) => !r.pass).length;
const policy = (name, rows) => ({ tried: rows.length, fixed: rows.filter((r) => (name === 'blind' ? r.blind.pass : r.feedback.applicable && r.feedback.pass)).length });
out.repair = { failingFills: failCount, probed: R.length, blind: policy('blind', R), feedback: { ...policy('feedback', R), notApplicable: R.filter((r) => !r.feedback.applicable).length }, byCode: {} };
for (const code of new Set(R.flatMap((r) => r.before))) {
  const rows = R.filter((r) => r.before.includes(code));
  out.repair.byCode[code] = { fills: rows.length, blindFixed: rows.filter((r) => r.blind.pass).length, feedbackFixed: rows.filter((r) => r.feedback.applicable && r.feedback.pass).length, feedbackNotApplicable: rows.filter((r) => !r.feedback.applicable).length };
}
// Sensitivity: how near the budget limits do the fills sit?
const cap = legal(chapters[1]); void cap;
const usedOf = (p) => (p?.dangers || []).reduce((n, d) => n + (MONSTERS.find((m) => m.key === d.monster)?.xp || 0) * d.count, 0);
const placeUse = C.filter((r) => r.type === 'place' && r.piece).map((r) => usedOf(r.piece));
const entries = C.filter((r) => r.type === 'place' && r.piece).flatMap((r) => r.piece.dangers.map((d) => (MONSTERS.find((m) => m.key === d.monster)?.xp || 0) * d.count));
const atCap = chapters[1].encounterBudget.perEncounterCapXp;
out.budgetUse = { perPlaceMeanXp: r1(mean(placeUse)), perPlaceMaxXp: Math.max(0, ...placeUse), placesWithNoDanger: placeUse.filter((x) => x === 0).length, entries: entries.length, entriesAtOrOver80PctOfCap: entries.filter((x) => x >= 0.8 * atCap).length, entriesOverCap: entries.filter((x) => x > atCap).length, cap: atCap };

// ---- Fixture sample ----
const fx = [];
const put = (arm, key, pass, data) => fx.push({ id: key, arm, pass, ...data });
const failingC = C.filter((r) => !r.pass); const passingC = C.filter((r) => r.pass);
for (const r of failingC.slice(0, 40)) put('C', r.key, false, { type: r.type, slotId: r.slotId, seed: r.seed, failures: r.failures, text: r.text });
const step = Math.max(1, Math.floor(passingC.length / 36));
for (let i = 0; i < passingC.length && fx.filter((f) => f.arm === 'C' && f.pass).length < 36; i += step) { const r = passingC[i]; put('C', r.key, true, { type: r.type, slotId: r.slotId, seed: r.seed, failures: [], text: r.text }); }
for (const r of B.slice(0, 10)) put('B', r.key, r.pieces.every((p) => p.pass), { seed: r.seed, parsed: r.parsed, failures: r.pieces.flatMap((p) => p.failures.map((f) => ({ slotId: p.slotId, ...f }))), text: r.text });
for (const r of A.slice(0, 6)) put('A', r.key, null, { seed: r.seed, parsed: r.parsed, strictJson: r.strictJson, text: r.text });
for (const r of R) { put('repair-blind', `${r.key}|blind`, r.blind.pass, { before: r.before, after: r.blind.after, text: r.blind.text }); if (r.feedback.applicable) put('repair-feedback', `${r.key}|feedback`, r.feedback.pass, { before: r.before, after: r.feedback.after, text: r.feedback.text }); }
fs.writeFileSync(path.join(HERE, 'fixtures', 'fills.json'), JSON.stringify(fx, null, 1));
fs.writeFileSync(path.join(HERE, 'fixtures', 'skeleton-brew-1.json'), JSON.stringify(skeletonFor(1), null, 1));
out.fixtures = { total: fx.length, byArm: hist(fx.map((f) => [f.arm])), passing: fx.filter((f) => f.pass === true).length, failing: fx.filter((f) => f.pass === false).length };
fs.writeFileSync(path.join(HERE, 'summary.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
