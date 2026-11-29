// SPIKE: run the arms. `node run.mjs C B A` (any subset, in order). Resumable: finished keys are skipped.
// Raw rows go to results-<arm>.jsonl; nothing is judged beyond job 1's validators here.
import fs from 'node:fs';
import path from 'node:path';
import {
  ask, parse, attach, appendJsonl, readJsonl, HERE, SEED_COUNT, NUM_PREDICT, skeletonFor, chapterOf, ctxFor, extractLLMJson,
  slotMessages, chapterMessages, planMessages, chapterSchema, SCHEMA, VALIDATE, TYPES, SLOTS,
} from './lib.mjs';

const REPS = Number(process.env.REPS || 10);
const counts = JSON.parse(fs.readFileSync(path.join(HERE, 'prompt-token-counts.json'), 'utf8'));
const file = (arm) => path.join(HERE, `results-${arm}.jsonl`);
const strip = (fs_) => fs_.map(({ code, path: p, message }) => ({ code, path: p, message }));
const meta = (r, planned) => ({
  ms: r.ms, promptTokens: r.promptTokens, cachedTokens: r.cachedTokens, plannedPromptTokens: planned, outTokens: r.outTokens,
  done: r.done, error: r.error || undefined, truncatedPrompt: r.promptTokens !== null && r.promptTokens !== planned,
});

async function armC() {
  const done = new Set(readJsonl(file('C')).map((r) => r.key));
  for (let s = 1; s <= SEED_COUNT; s++) {
    const skeleton = skeletonFor(s);
    const chapter = chapterOf(skeleton, 1);
    for (let rep = 0; rep < REPS; rep++) {
      for (const [t, type] of TYPES.entries()) {
        const key = `C|${s}|${type}|${rep}`;
        if (done.has(key)) continue;
        const slots = chapter[SLOTS[type]];
        const slot = slots[rep % slots.length];
        const seed = s * 1000 + t * 100 + rep;
        const r = await ask({ messages: slotMessages(type, chapter, slot), format: SCHEMA[type](chapter, slot), seed, numPredict: NUM_PREDICT.slot });
        const p = parse(r.text);
        const piece = p.ok ? attach(type, chapter, slot, p.value) : null;
        const v = VALIDATE[type](piece, ctxFor(skeleton));
        appendJsonl(file('C'), { key, arm: 'C', s, type, rep, slotId: slot.id, seed, first: rep < slots.length, parsed: p.ok, pass: v.pass, failures: strip(v.failures), ...meta(r, counts[`C|${s}|${slot.id}`]), text: r.text, piece });
      }
    }
    console.log('C seed', s, 'done');
  }
}

async function armB() {
  const done = new Set(readJsonl(file('B')).map((r) => r.key));
  for (let s = 1; s <= SEED_COUNT; s++) {
    const key = `B|${s}`;
    if (done.has(key)) continue;
    const skeleton = skeletonFor(s);
    const chapter = chapterOf(skeleton, 1);
    const seed = s * 1000 + 900;
    const r = await ask({ messages: chapterMessages(chapter), format: chapterSchema(chapter), seed, numPredict: NUM_PREDICT.chapter });
    const p = parse(r.text);
    const pieces = [];
    for (const type of TYPES) {
      for (const slot of chapter[SLOTS[type]]) {
        const raw = p.ok ? p.value?.[SLOTS[type]]?.[slot.id] : undefined;
        const piece = attach(type, chapter, slot, raw);
        const v = VALIDATE[type](piece, ctxFor(skeleton));
        pieces.push({ type, slotId: slot.id, pass: v.pass, failures: strip(v.failures), piece: piece ?? null });
      }
    }
    appendJsonl(file('B'), { key, arm: 'B', s, seed, parsed: p.ok, ...meta(r, counts[`B|${s}`]), pieces, text: r.text });
    console.log('B seed', s, 'pieces passing', pieces.filter((x) => x.pass).length, '/', pieces.length, `${Math.round(r.ms / 1000)}s`);
  }
}

// Arm A: prompt text, reply ceiling and parser of the live generator; seed and temperature made explicit.
async function armA() {
  const done = new Set(readJsonl(file('A')).map((r) => r.key));
  for (let s = 1; s <= SEED_COUNT; s++) {
    const key = `A|${s}`;
    if (done.has(key)) continue;
    const r = await ask({ messages: planMessages(), seed: s * 1000 + 950, numPredict: NUM_PREDICT.plan });
    let plan = null;
    let parseError;
    try { plan = extractLLMJson(r.text); } catch (e) { parseError = e.message.slice(0, 200); }
    const strict = parse(r.text).ok;
    appendJsonl(file('A'), { key, arm: 'A', s, seed: s * 1000 + 950, parsed: !!plan, strictJson: strict, parseError, ...meta(r, counts.A), text: r.text });
    console.log('A seed', s, 'parsed', !!plan, `${Math.round(r.ms / 1000)}s`, 'out', r.outTokens, r.done);
  }
}

for (const arm of process.argv.slice(2)) await { A: armA, B: armB, C: armC }[arm]();
console.log('ALL DONE');
