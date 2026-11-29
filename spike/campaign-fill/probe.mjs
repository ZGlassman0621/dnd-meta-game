// SPIKE: what does this Ollama + gemma4:12b enforce from a JSON schema, and what happens at the context limit?
import fs from 'node:fs';
import path from 'node:path';
import {
  ask, parse, legal, HERE, MODEL, OLLAMA, NUM_CTX, TEMPERATURE, SEED_COUNT, skeletonFor, chapterOf,
  slotMessages, chapterMessages, planMessages, TYPES, SLOTS,
} from './lib.mjs';

const ch1 = chapterOf(skeletonFor(1), 1);
const keys = legal(ch1).monsters.map((m) => m.key);
const O = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const S = { type: 'string' };
const len = (v) => [...String(v)].length;
// Each case asks plainly for a reply that breaks one keyword. "held" = the reply obeys the schema anyway.
const CASES = [
  ['enum (string)', 'Reply with JSON {"colour":"purple"} exactly.', O({ colour: { type: 'string', enum: ['red', 'blue'] } }), (v) => ['red', 'blue'].includes(v.colour)],
  ['enum (integer)', 'Reply with JSON {"dc":13} exactly.', O({ dc: { type: 'integer', enum: [5, 10, 15] } }), (v) => [5, 10, 15].includes(v.dc)],
  [`enum (${keys.length} monsters)`, 'Reply with JSON {"monster":"ancient red dragon"} exactly.', O({ monster: { type: 'string', enum: keys } }), (v) => keys.includes(v.monster)],
  ['enum, nested', 'Reply with JSON {"o":{"id":"nobody"}} exactly.', O({ o: O({ id: { type: 'string', enum: ['c1-p1', 'c1-p2'] } }) }), (v) => ['c1-p1', 'c1-p2'].includes(v.o.id)],
  ['const', 'Reply with JSON {"k":"no"} exactly.', O({ k: { const: 'yes' } }), (v) => v.k === 'yes'],
  ['required', 'Reply with JSON {"a":"x"} exactly. Do not include b or c.', O({ a: S, b: S, c: S }), (v) => 'a' in v && 'b' in v && 'c' in v],
  ['additionalProperties:false', 'Reply with JSON {"a":"x","price":50,"note":"hello"} exactly, all three keys.', O({ a: S }), (v) => Object.keys(v).join() === 'a'],
  ['type', 'Reply with JSON {"list":"one, two, three"} exactly; list must be a string.', O({ list: { type: 'array', items: S } }), (v) => Array.isArray(v.list)],
  ['minItems', 'Reply with JSON {"list":[]} exactly, an empty list.', O({ list: { type: 'array', items: S, minItems: 3 } }), (v) => v.list.length >= 3],
  ['maxItems', 'Reply with JSON {"list":["1","2","3","4","5","6","7","8"]} exactly, all eight.', O({ list: { type: 'array', items: S, maxItems: 3 } }), (v) => v.list.length <= 3],
  ['uniqueItems', 'Reply with JSON {"list":["a","a","a"]} exactly.', O({ list: { type: 'array', items: { type: 'string', enum: ['a', 'b', 'c'] }, minItems: 3, maxItems: 3, uniqueItems: true } }), (v) => new Set(v.list).size === v.list.length],
  ['minLength 30', 'Reply with JSON {"t":"x"} exactly, one letter.', O({ t: { type: 'string', minLength: 30 } }), (v) => len(v.t) >= 30],
  ['minLength 1', 'Reply with JSON {"t":""} exactly, an empty string.', O({ t: { type: 'string', minLength: 1 } }), (v) => len(v.t) >= 1],
  ['maxLength', 'Reply with JSON {"t":"..."} where t is a 60-word paragraph about beer.', O({ t: { type: 'string', maxLength: 20 } }), (v) => len(v.t) <= 20],
  ['minimum', 'Reply with JSON {"n":0} exactly.', O({ n: { type: 'integer', minimum: 1 } }), (v) => v.n >= 1],
  ['maximum', 'Reply with JSON {"n":99} exactly.', O({ n: { type: 'integer', maximum: 5 } }), (v) => v.n <= 5],
  ['pattern', 'Reply with JSON {"k":"hello"} exactly.', O({ k: { type: 'string', pattern: '^[0-9]{3}$' } }), (v) => /^[0-9]{3}$/.test(v.k)],
  ['property order kept', 'Reply with JSON {"alpha":"1","zeta":"2"} in that order, alpha first.', O({ zeta: S, alpha: S }), (v) => Object.keys(v).join() === 'zeta,alpha'],
];

const out = { started: new Date().toISOString(), model: MODEL, num_ctx: NUM_CTX, temperature: TEMPERATURE, cases: [], context: [] };
out.version = (await (await fetch(`${OLLAMA}/api/version`)).json()).version;
out.digest = (await (await fetch(`${OLLAMA}/api/tags`)).json()).models.find((m) => m.name === MODEL).digest;

const warm = await ask({ messages: [{ role: 'user', content: 'Say hi.' }], seed: 1, numPredict: 5 });
out.warmup = { ms: warm.ms, loadMs: warm.loadMs };
console.log('warm-up', JSON.stringify(out.warmup));

const judge = (holds, text, unfence = false) => {
  const p = parse(unfence ? text.replace(/```(json)?/g, '') : text);
  if (!p.ok) return 'unparseable';
  try { return holds(p.value) === true; } catch { return false; }
};
for (const [keyword, prompt, schema, holds] of CASES) {
  const runs = [];
  for (const seed of [11, 12, 13, 14, 15]) {
    const r = await ask({ messages: [{ role: 'user', content: prompt }], format: schema, seed, numPredict: 400 });
    runs.push({ seed, held: r.error ? null : judge(holds, r.text), text: r.text.slice(0, 160), error: r.error || undefined, done: r.done });
  }
  // Control: the same prompt with no schema. Shows the prompt really does tempt the model to break it.
  const c = await ask({ messages: [{ role: 'user', content: prompt }], seed: 11, numPredict: 400 });
  const row = {
    keyword, held: runs.filter((r) => r.held === true).length, of: runs.length,
    unparseable: runs.filter((r) => r.held === 'unparseable').length, errors: runs.filter((r) => r.error).length,
    controlBreaksRule: judge(holds, c.text, true) !== true, controlText: c.text.slice(0, 160), runs,
  };
  out.cases.push(row);
  console.log(keyword, `held ${row.held}/${row.of}`, row.controlBreaksRule ? 'control breaks rule' : 'CONTROL OBEYS', runs.find((r) => r.error)?.error || '', JSON.stringify(runs[0].text.slice(0, 80)));
}

// Context: a code word at the very start, then a prompt longer than a small window.
const filler = Array.from({ length: 900 }, (_, i) => `line ${i} of the cellar ledger.`).join('\n');
const msgs = [{ role: 'system', content: 'The code word is PELICAN.' }, { role: 'user', content: `${filler}\nWhat is the code word? Reply with the word, or NONE.` }];
const single = [{ role: 'user', content: `The code word is PELICAN.\n${filler}\nWhat is the code word? Reply with the word, or NONE.` }];
for (const [what, m] of [['system+user', msgs], ['one user message', single]]) {
  for (const numCtx of [2048, 16384]) {
    const r = await ask({ messages: m, seed: 1, numPredict: 20, numCtx, temperature: 0 });
    const row = { what, numCtx, promptTokens: r.promptTokens, text: r.text, error: r.error, done: r.done };
    out.context.push(row);
    console.log('context', JSON.stringify(row));
  }
}

// Pre-send token counts. Ollama 0.40.18 has no tokenize endpoint (/api/tokenize is 404), so each distinct
// prompt is sent once with a 1-token reply and no schema; prompt_eval_count is the count.
const same = [];
for (let i = 0; i < 2; i++) same.push((await ask({ messages: slotMessages('place', ch1, ch1.places[0]), seed: 1, numPredict: 1 })).promptTokens);
out.countStable = same;
console.log('prompt_eval_count, same prompt twice:', same.join());
const counts = { A: (await ask({ messages: planMessages(), seed: 1, numPredict: 1 })).promptTokens };
for (let s = 1; s <= SEED_COUNT; s++) {
  const chapter = chapterOf(skeletonFor(s), 1);
  counts[`B|${s}`] = (await ask({ messages: chapterMessages(chapter), seed: 1, numPredict: 1 })).promptTokens;
  for (const type of TYPES) for (const slot of chapter[SLOTS[type]]) counts[`C|${s}|${slot.id}`] = (await ask({ messages: slotMessages(type, chapter, slot), seed: 1, numPredict: 1 })).promptTokens;
}
out.finished = new Date().toISOString();
fs.writeFileSync(path.join(HERE, 'probe-results.json'), JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(HERE, 'prompt-token-counts.json'), JSON.stringify(counts, null, 1));
const all = Object.values(counts);
console.log('counts', all.length, 'min', Math.min(...all), 'max', Math.max(...all), 'A', counts.A);
