// SPIKE: repair policy probe. Up to 50 failing arm-C fills, one try of each policy per fill.
import path from 'node:path';
import {
  ask, parse, attach, appendJsonl, readJsonl, legal, HERE, NUM_PREDICT, skeletonFor, chapterOf, ctxFor,
  slotMessages, SCHEMA, VALIDATE, SLOTS, MONSTERS,
} from './lib.mjs';

const OUT = path.join(HERE, 'results-repair.jsonl');
const failing = readJsonl(path.join(HERE, 'results-C.jsonl')).filter((r) => !r.pass);
// More than 50: an even spread, so early seeds do not crowd out later ones.
const pick = failing.length <= 50 ? failing : Array.from({ length: 50 }, (_, i) => failing[Math.floor((i * failing.length) / 50)]);
console.log('failing fills', failing.length, 'probed', pick.length);
const already = new Set(readJsonl(OUT).map((r) => r.key));

const top = (p) => p.split(/[.[]/)[0];
const xpOf = (key) => MONSTERS.find((m) => m.key === key)?.xp;

function feedback(type, chapter, row) {
  const L = legal(chapter);
  const cap = chapter.encounterBudget.perEncounterCapXp;
  return row.failures.map((f) => {
    const name = f.code.split('.')[1];
    let todo = 'Write this field again so the rule holds.';
    let values = '';
    if (name.startsWith('danger_over')) {
      todo = `Lower the count or choose a weaker monster. monster XP x count must be at most ${cap} for every entry.`;
      values = `For the monsters you chose: ${[...new Set((row.piece?.dangers || []).map((d) => d.monster))].map((m) => `${m} is ${xpOf(m)} XP, so a count of at most ${Math.floor(cap / xpOf(m))}`).join('; ')}.`;
    } else if (name.includes('flag')) {
      todo = name === 'secret_holder_not_flagged' ? `Add { "id": "${row.slotId}", "knows": 1 } to the list.` : 'List each id at most once.';
      values = `Ids allowed: ${L.knowers.join(', ')}. knows: 0 or 1.`;
    } else if (name === 'check_out_of_band') values = `Difficulties allowed: ${L.dcs.join(', ')}.`;
    return `FAILURE ${f.code} in field "${f.path}": ${f.message}. ${todo} ${values}`.trim();
  }).join('\n');
}

for (const row of pick) {
  if (already.has(row.key)) continue;
  const skeleton = skeletonFor(row.s);
  const chapter = chapterOf(skeleton, 1);
  const { type } = row;
  const slot = chapter[SLOTS[type]].find((x) => x.id === row.slotId);
  const schema = SCHEMA[type](chapter, slot);
  const judge = (value) => VALIDATE[type](attach(type, chapter, slot, value), ctxFor(skeleton));
  const codes = (v) => v.failures.map((f) => f.code);

  // Blind resample: same prompt, new seed, no feedback.
  const b = await ask({ messages: slotMessages(type, chapter, slot), format: schema, seed: row.seed + 500000, numPredict: NUM_PREDICT.slot });
  const bv = judge(parse(b.text).value);

  // Feedback repair: regenerate only the failing top-level field(s); the rest is frozen and shown.
  const original = parse(row.text).value;
  const named = [...new Set(row.failures.map((f) => top(f.path)))];
  const fields = original ? named.filter((f) => f in schema.properties) : [];
  let repair;
  if (fields.length) {
    const frozen = Object.fromEntries(Object.entries(original).filter(([k]) => !fields.includes(k)));
    const bad = Object.fromEntries(fields.map((k) => [k, original[k]]));
    const format = { type: 'object', properties: Object.fromEntries(fields.map((k) => [k, schema.properties[k]])), required: fields, additionalProperties: false };
    const [system, user] = slotMessages(type, chapter, slot);
    const ask2 = `${user.content}\n\nThis piece was written and checked. These fields are accepted and frozen:\n${JSON.stringify(frozen)}\n\nRejected:\n${JSON.stringify(bad)}\n\n${feedback(type, chapter, row)}\n\nReply with only: ${fields.join(', ')}.`;
    const r = await ask({ messages: [system, { role: 'user', content: ask2 }], format, seed: row.seed + 600000, numPredict: NUM_PREDICT.slot });
    const patch = parse(r.text).value;
    const v = judge(patch ? { ...original, ...patch } : null);
    repair = { applicable: true, fields, pass: v.pass, after: codes(v), ms: r.ms, outTokens: r.outTokens, done: r.done, error: r.error || undefined, text: r.text };
  } else {
    repair = { applicable: false, reason: original ? 'the failing path is not a model field' : 'the reply did not parse, so there is no field to regenerate' };
  }
  appendJsonl(OUT, {
    key: row.key, type, slotId: row.slotId, before: row.failures.map((f) => f.code),
    blind: { pass: bv.pass, after: codes(bv), ms: b.ms, outTokens: b.outTokens, done: b.done, error: b.error || undefined, text: b.text },
    feedback: repair,
  });
  console.log(row.key, [...new Set(row.failures.map((f) => f.code))].join(), '| blind', bv.pass, '| feedback', repair.applicable ? repair.pass : 'n/a');
}
console.log('REPAIR DONE');
