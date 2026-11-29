// SPIKE, SUPPLEMENTARY (not in the brief): only 4 fills failed, so repeat each policy at 20 fresh seeds per
// failing fill to see a rate rather than 4 yes/no answers. Reported apart from the brief's probe.
import path from 'node:path';
import {
  ask, parse, attach, appendJsonl, readJsonl, HERE, NUM_PREDICT, skeletonFor, chapterOf, ctxFor, slotMessages, SCHEMA, VALIDATE, SLOTS, MONSTERS,
} from './lib.mjs';

const OUT = path.join(HERE, 'results-repair-extra.jsonl');
const done = new Set(readJsonl(OUT).map((r) => r.key));
for (const row of readJsonl(path.join(HERE, 'results-C.jsonl')).filter((r) => !r.pass)) {
  const skeleton = skeletonFor(row.s);
  const chapter = chapterOf(skeleton, 1);
  const slot = chapter[SLOTS.place].find((x) => x.id === row.slotId);
  const schema = SCHEMA.place(chapter, slot);
  const cap = chapter.encounterBudget.perEncounterCapXp;
  const judge = (v) => VALIDATE.place(attach('place', chapter, slot, v), ctxFor(skeleton)).pass;
  const original = parse(row.text).value;
  const { dangers, ...frozen } = original;
  const [system, user] = slotMessages('place', chapter, slot);
  const xpOf = (k) => MONSTERS.find((m) => m.key === k).xp;
  const fb = row.failures.map((f) => `FAILURE ${f.code} in field "${f.path}": ${f.message}. Lower the count or choose a weaker monster. monster XP x count must be at most ${cap} for every entry. For the monsters you chose: ${[...new Set(dangers.map((d) => d.monster))].map((m) => `${m} is ${xpOf(m)} XP, so a count of at most ${Math.floor(cap / xpOf(m))}`).join('; ')}.`).join('\n');
  const msgs = [system, { role: 'user', content: `${user.content}\n\nThis piece was written and checked. These fields are accepted and frozen:\n${JSON.stringify(frozen)}\n\nRejected:\n${JSON.stringify({ dangers })}\n\n${fb}\n\nReply with only: dangers.` }];
  const format = { type: 'object', properties: { dangers: schema.properties.dangers }, required: ['dangers'], additionalProperties: false };
  for (let i = 0; i < 20; i++) {
    const key = `${row.key}|${i}`;
    if (done.has(key)) continue;
    const b = await ask({ messages: slotMessages('place', chapter, slot), format: schema, seed: 700000 + row.seed + i, numPredict: NUM_PREDICT.slot });
    const f = await ask({ messages: msgs, format, seed: 800000 + row.seed + i, numPredict: NUM_PREDICT.slot });
    const patch = parse(f.text).value;
    appendJsonl(OUT, { key, blind: judge(parse(b.text).value), feedback: judge(patch ? { ...frozen, ...patch } : null), blindMs: b.ms, feedbackMs: f.ms, blindText: b.text, feedbackText: f.text });
  }
}
const all = readJsonl(OUT);
const sum = (k) => all.filter((r) => r[k]).length;
const ms = (k) => Math.round(all.reduce((a, r) => a + r[k], 0) / all.length);
console.log(`runs ${all.length}; blind fixed ${sum('blind')}, mean ${ms('blindMs')} ms; feedback fixed ${sum('feedback')}, mean ${ms('feedbackMs')} ms`);
for (const k of [...new Set(all.map((r) => r.key.split('|').slice(0, 4).join('|')))]) { const x = all.filter((r) => r.key.startsWith(`${k}|`)); console.log(k, 'blind', x.filter((r) => r.blind).length, 'feedback', x.filter((r) => r.feedback).length, 'of', x.length); }
