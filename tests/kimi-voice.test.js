/**
 * The main voice (kimi-integration, 2026-12-18): Kimi K3.1 Pro first, gemma
 * as the fallback, all through llm.js. No network and no spend: the harness
 * stub answers both Moonshot and Ollama, and the runner removes the key.
 *
 * Pinned here:
 *   1. Routing: which roles Kimi serves; MAIN_VOICE=gemma puts all back.
 *   2. The request: model id, thinking effort, streaming, system first,
 *      cache markers stripped, and NO empty assistant turn ever sent.
 *   3. Streaming reaches onDelta; the finished text is what is returned.
 *   4. The meter: one row per paid call, priced $2 / $0.20 cached / $10.
 *   5. Failure drills: timeout, dropped connection, empty reply, HTTP 400,
 *      missing key, ceiling — retry or gemma, never a crash, never empty.
 *   6. The turn route: a Kimi turn, a fallback turn with its plain note, a
 *      turn where both voices fail (503, nothing written), marker repair,
 *      thinking effort by turn type, the spend endpoint, the status check.
 *   7. Player-facing text names no model, provider or computing word.
 */

import { initDatabase, dbRun, dbGet, dbAll } from '../server/database.js'
import { safeParse } from '../server/utils/safeParse.js'
import { voiceFor, mainVoice, KIMI_MODEL, kimiPrice } from '../server/services/localModels.js'
import llm, { PLAYER_TEXT } from '../server/services/llm.js'
import { costOf, toMoonshotMessages } from '../server/services/moonshotProvider.js'
import { NOTE_TEXT, displayText, takeVoiceNotes } from '../server/services/voiceChannel.js'
import { isNegotiation, isBoss, repairMarkers } from '../server/services/voiceTurnService.js'
import { installLlmStub, restoreLlm, startTurnServer, seedTurnFixture, cleanupTurnFixture } from './helpers/llmHarness.js'

let passed = 0
let failed = 0
function check(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`) }
  else { failed++; console.log(`  ✗ ${msg}`) }
}
function eq(actual, expected, msg) { check(actual === expected, `${msg} (got ${JSON.stringify(actual)})`) }

const KEY = 'sk-test-0123456789abcdef'
const ENV_KEYS = ['MAIN_VOICE', 'KIMI_ROLES', 'MOONSHOT_API_KEY', 'KIMI_TIMEOUT_MS', 'VOICE_MONTHLY_CEILING_USD']
const savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]))
function kimiOn() {
  process.env.MAIN_VOICE = 'kimi'
  process.env.MOONSHOT_API_KEY = KEY
  process.env.KIMI_TIMEOUT_MS = '150'
  delete process.env.KIMI_ROLES
  delete process.env.VOICE_MONTHLY_CEILING_USD
}
const spendRows = () => dbAll('SELECT * FROM voice_spend ORDER BY id')
const TECH = /\b(kimi|moonshot|gemma|ollama|model|api|server|network|offline|provider|llm|ai)\b/i

async function run() {
  await initDatabase()
  await dbRun('DELETE FROM voice_spend')

  console.log('\n=== 1. Routing ===\n')
  delete process.env.MAIN_VOICE; delete process.env.KIMI_ROLES
  eq(mainVoice(), 'kimi', 'the main voice defaults to Kimi')
  eq(voiceFor('dm'), 'kimi', 'the DM role goes to Kimi')
  eq(voiceFor('generation'), 'kimi', 'campaign generation goes to Kimi')
  for (const r of ['summary', 'extraction', 'planner', 'extractor']) eq(voiceFor(r), 'gemma', `${r} stays on gemma`)
  process.env.KIMI_ROLES = 'dm'
  eq(voiceFor('generation'), 'gemma', 'KIMI_ROLES narrows what Kimi serves')
  process.env.MAIN_VOICE = 'gemma'
  eq(voiceFor('dm'), 'gemma', 'MAIN_VOICE=gemma puts the DM back on gemma')
  eq(KIMI_MODEL, 'kimi-k3.1-pro', 'the model id is the one the bake-off ran')

  console.log('\n=== 2–4. Request, streaming, meter ===\n')
  kimiOn()
  const stub = installLlmStub()
  try {
    stub.kimiReply({ text: 'The rain hammers the causeway. Raider 1 lunges.', usage: { prompt_tokens: 1000, completion_tokens: 200, cached_tokens: 800 } })
    const deltas = []
    const reply = await llm.chat('RULES\n<!-- CACHE_BREAK:STATIC_END -->\nSCENE', [
      { role: 'system', content: 'old system' },
      { role: 'user', content: 'I look around.' },
      { role: 'assistant', content: '' },
      { role: 'user', content: 'I draw my sword.' },
    ], 3, 'dm', 4000, false, { onDelta: (t) => deltas.push(t), sessionId: 4242 })
    const call = stub.kimiCalls[0]
    eq(reply, 'The rain hammers the causeway. Raider 1 lunges.', 'the finished reply is returned')
    eq(call.body.model, 'kimi-k3.1-pro', 'the request names Kimi K3.1 Pro')
    eq(call.body.reasoning_effort, 'low', 'ordinary turns think at low effort')
    eq(call.body.stream, true, 'the reply is streamed')
    eq(call.messages[0].role, 'system', 'the system prompt goes first')
    check(!/CACHE_BREAK/.test(call.messages[0].content), 'the old cache markers are stripped (text otherwise unchanged)')
    eq(call.messages.filter((m) => m.role === 'system').length, 1, 'history system entries are not re-sent')
    check(!call.messages.some((m) => m.role === 'assistant' && !m.content.trim()), 'an empty assistant turn is never sent (the bake-off HTTP 400)')
    eq(call.headers.Authorization, `Bearer ${KEY}`, 'the key rides the Authorization header')
    check(deltas.length > 1 && deltas[deltas.length - 1] === reply, `the writing streams to onDelta as it arrives (${deltas.length} frames)`)
    const rows = await spendRows()
    eq(rows.length, 1, 'one paid call, one meter row')
    eq(rows[0].session_id, 4242, 'the row carries the session')
    check(Math.abs(rows[0].cost_usd - 0.00256) < 1e-9, `priced at $2 in / $0.20 cached / $10 out: 200 fresh + 800 cached + 200 out = $0.00256 (got ${rows[0].cost_usd})`)
    eq(costOf({ input_tokens: 1e6, cached_tokens: 0, output_tokens: 1e6 }, kimiPrice()), 12, 'a million in and a million out cost $12')
    eq(toMoonshotMessages('S', [{ role: 'assistant', content: '   ' }, { role: 'user', content: 'x' }]).length, 2, 'whitespace-only turns are dropped too')

    stub.kimiReply('An answer.')
    await llm.chat('S', [{ role: 'user', content: 'Build a chapter.' }], 3, 'generation', 4000, true)
    eq(stub.kimiCalls[1].body.reasoning_effort, 'high', 'campaign generation thinks at high effort')
    check(stub.kimiCalls[1].body.max_tokens > 4000, 'and gets more room, so thinking does not cut the reply')

    console.log('\n=== 5. Failure drills ===\n')
    stub.reset(); await dbRun('DELETE FROM voice_spend'); takeVoiceNotes(7)
    stub.kimiReply({ hang: true }, 'After the timeout, the retry answers.')
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, { sessionId: 7 }), 'After the timeout, the retry answers.', 'timeout: one retry, which answers')
    eq(takeVoiceNotes(7).length, 0, 'a recovered retry leaves no note')

    stub.kimiReply({ network: true }, 'Back again.')
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, {}), 'Back again.', 'dropped connection: one retry')

    stub.kimiReply({ empty: true }, 'Words this time.')
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, {}), 'Words this time.', 'empty reply: one retry')
    check((await spendRows()).some((r) => r.outcome === 'empty'), 'the billed empty reply is still metered')

    stub.kimiReply({ hang: true }, { hang: true }).reply('The stand-in voice tells it.')
    let voice = null
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, { sessionId: 7, onVoice: (v) => { voice = v } }), 'The stand-in voice tells it.', 'timeout twice: the call falls back to gemma')
    eq(voice?.voice, 'gemma', 'and says which voice told it')
    eq(takeVoiceNotes(7)[0], NOTE_TEXT.unreachable, 'with the plain note queued for the session')

    stub.kimiReply({ empty: true }, { empty: true }).reply('Gemma after two empties.')
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, {}), 'Gemma after two empties.', 'empty twice: gemma, never an empty turn')

    const before400 = stub.kimiCalls.length
    stub.kimiReply({ status: 400, error: `bad request ${KEY}` }).reply('Gemma after a 400.')
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, {}), 'Gemma after a 400.', 'HTTP 400: no retry, straight to gemma')
    eq(stub.kimiCalls.length - before400, 1, 'a 400 is not retried')

    delete process.env.MOONSHOT_API_KEY
    const beforeNoKey = stub.kimiCalls.length
    stub.reply('Gemma with no key.')
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, { sessionId: 8 }), 'Gemma with no key.', 'missing key: gemma, no crash')
    eq(stub.kimiCalls.length, beforeNoKey, 'and Kimi is never called')
    eq(takeVoiceNotes(8)[0], NOTE_TEXT.no_key, 'with the plain no-key note')
    process.env.MOONSHOT_API_KEY = KEY

    process.env.VOICE_MONTHLY_CEILING_USD = '0.000001'
    const beforeCeil = stub.kimiCalls.length
    stub.reply('Gemma at the ceiling.')
    eq(await llm.chat('S', [{ role: 'user', content: 'a' }], 3, 'dm', 400, false, { sessionId: 9 }), 'Gemma at the ceiling.', 'ceiling reached: gemma')
    eq(stub.kimiCalls.length, beforeCeil, 'and no paid call is made')
    eq(takeVoiceNotes(9)[0], NOTE_TEXT.ceiling, 'with the plain allowance note')
    delete process.env.VOICE_MONTHLY_CEILING_USD

    stub.kimiReply({ hang: true }, { hang: true }).reply('')
    let emptyErr = null
    try { await llm.continueSession('S', [], 'a', 'dm', {}) } catch (e) { emptyErr = e }
    check(/^LOCAL_MODEL_UNAVAILABLE:/.test(emptyErr?.message || ''), 'both voices empty: the turn fails as unreachable rather than recording an empty reply')
  } finally {
    restoreLlm()
  }

  console.log('\n=== 6. The turn route ===\n')
  kimiOn()
  const stub2 = installLlmStub()
  const server = await startTurnServer()
  const fixtures = []
  const rowMade = []
  try {
    // A Kimi turn.
    const f1 = await seedTurnFixture(dbRun, { prefix: 'TEST_KIMI_1' }); fixtures.push(f1)
    await dbRun('DELETE FROM voice_spend')
    stub2.kimiReply('The door groans open onto a cold stair. [HP_CHANGE: delta=-2 reason="splinter"]')
    const r1 = await server.post(`/api/dm-session/${f1.sessionId}/message`, { action: 'I open the door.' })
    eq(r1.status, 200, 'a Kimi turn succeeds')
    check(/cold stair/.test(r1.body?.narrative || '') && !/HP_CHANGE/.test(r1.body?.narrative || ''), 'its narrative reaches the player marker-free')
    eq(r1.body?.voiceNotes, undefined, 'no note when the main voice told it')
    eq(stub2.callCount, 0, 'gemma was not called')
    const hp1 = await dbGet('SELECT current_hp FROM characters WHERE id = ?', [f1.characterId])
    eq(hp1.current_hp, 28, 'the marker from the completed reply applied')
    eq((await dbAll('SELECT * FROM voice_spend WHERE session_id = ?', [f1.sessionId])).length, 1, 'the turn is metered against its session')
    const spend = await server.get(`/api/dm-session/spend?sessionId=${f1.sessionId}`)
    check(spend.body?.session?.costUsd > 0 && spend.body?.month?.costUsd >= spend.body.session.costUsd && spend.body.ceilingUsd === null, 'the spend endpoint reports session and month, with no ceiling set')

    // Kimi down: gemma tells the turn, with the plain note.
    stub2.kimiReply({ status: 503 }, { status: 503 }).reply('The stand-in voice narrates the stair.')
    const r2 = await server.post(`/api/dm-session/${f1.sessionId}/message`, { action: 'I go down.' })
    eq(r2.status, 200, 'Kimi down after retry: the turn still succeeds')
    check(/stand-in voice narrates/.test(r2.body?.narrative || ''), 'told by gemma')
    eq(r2.body?.voiceNotes?.[0], NOTE_TEXT.unreachable, 'with the plain note, out of character')
    const s2 = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f1.sessionId])).messages, [])
    check(s2.some((m) => m.role === 'user' && m.content === 'I go down.'), "the player's turn is kept")

    // Both voices down: 503, nothing written, no empty assistant.
    const beforeMsgs = s2.length
    stub2.kimiReply({ network: true }, { network: true }).reply({ status: 500, error: 'down' })
    const r3 = await server.post(`/api/dm-session/${f1.sessionId}/message`, { action: 'I shout.' })
    check(r3.status >= 500, `both voices fail: an error status (${r3.status}), never a crash`)
    const s3 = safeParse((await dbGet('SELECT messages FROM dm_sessions WHERE id = ?', [f1.sessionId])).messages, [])
    eq(s3.length, beforeMsgs, 'and nothing is written')
    check(!s3.some((m) => m.role === 'assistant' && !String(m.content || '').trim()), 'no empty assistant turn is in history')

    // Malformed marker: one marker-only repair, then dispatch.
    const f2 = await seedTurnFixture(dbRun, { prefix: 'TEST_KIMI_2' }); fixtures.push(f2)
    stub2.kimiReply('Something hits you hard. [HP_CHANGE: delta=lots reason="falling slate"]', (call) => {
      check(call.messages.length === 2 && /did not validate/.test(call.messages[1].content), 'the repair re-asks for the marker alone, with no history')
      return '[HP_CHANGE: delta=-3 reason="falling slate"]'
    })
    const r4 = await server.post(`/api/dm-session/${f2.sessionId}/message`, { action: 'I duck.' })
    eq(r4.status, 200, 'a malformed marker does not fail the turn')
    eq((await dbGet('SELECT current_hp FROM characters WHERE id = ?', [f2.characterId])).current_hp, 27, 'the repaired marker applied')
    const cfg4 = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f2.sessionId])).session_config, {})
    check(!cfg4.pendingMarkerCorrections, 'a repaired marker queues no correction')

    // A repair that fails: the turn stands without the marker; the correction loop runs as before.
    stub2.kimiReply('Again it hits you. [HP_CHANGE: delta=lots reason="slate"]', 'I cannot.')
    const r5 = await server.post(`/api/dm-session/${f2.sessionId}/message`, { action: 'I duck again.' })
    eq(r5.status, 200, 'a failed repair still lets the turn stand')
    eq((await dbGet('SELECT current_hp FROM characters WHERE id = ?', [f2.characterId])).current_hp, 27, 'without the broken marker')
    const cfg5 = safeParse((await dbGet('SELECT session_config FROM dm_sessions WHERE id = ?', [f2.sessionId])).session_config, {})
    check(!!cfg5.pendingMarkerCorrections, 'and the existing correction loop still queues its note')

    // Thinking effort by turn type.
    stub2.kimiReply('He weighs your offer.')
    await server.post(`/api/dm-session/${f2.sessionId}/message`, { action: 'I offer him a deal: the map for safe passage. Let us negotiate.' })
    eq(stub2.kimiCalls[stub2.kimiCalls.length - 1].effort, 'high', 'a negotiation thinks at high effort')
    check(isNegotiation('I haggle over the price') && !isNegotiation('I deal 7 damage'), 'negotiation is the words of bargaining, not "deal damage"')
    check(isBoss({ name: 'Corvane', max_hp: 60 }) && !isBoss({ name: 'Cultist 2', max_hp: 60 }) && !isBoss({ name: 'Rat', max_hp: 4 }), 'a boss is a named enemy of 30+ hit points')

    // The live text: an unfenced turn streams; a fenced campaign turn never does.
    const listen = (sessionId) => {
      const frames = []
      const ctl = new AbortController()
      const done = fetch(`${server.url}/api/dm-session/${sessionId}/stream`, { signal: ctl.signal }).then(async (res) => {
        const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ''
        for (;;) {
          const { value, done: end } = await reader.read(); if (end) break
          buf += dec.decode(value, { stream: true })
          let i
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const frame = buf.slice(0, i); buf = buf.slice(i + 2)
            const ev = frame.match(/^event: (\w+)/m)?.[1]; const data = frame.match(/^data: (.*)$/m)?.[1]
            if (ev) frames.push({ ev, data: data ? JSON.parse(data) : null })
          }
        }
      }).catch(() => {})
      return { frames, stop: async () => { ctl.abort(); await done } }
    }
    const f3 = await seedTurnFixture(dbRun, { prefix: 'TEST_KIMI_3' }); fixtures.push(f3)
    const l3 = listen(f3.sessionId)
    await new Promise((r) => setTimeout(r, 100))
    stub2.kimiReply({ text: 'The lantern gutters. A rat the size of a dog noses out from behind a cask. [COMBAT_ST', chunks: ['The lantern gutters. ', 'A rat the size of a dog ', 'noses out from behind a cask. ', '[HP_CHANGE: delta=-1 reason="bite"]'] })
    const r6 = await server.post(`/api/dm-session/${f3.sessionId}/message`, { action: 'I go down the stairs.' })
    await new Promise((r) => setTimeout(r, 50)); await l3.stop()
    const writing = l3.frames.filter((x) => x.ev === 'writing')
    eq(r6.status, 200, 'a streamed turn succeeds')
    check(writing.length >= 1 && /lantern gutters/.test(writing[writing.length - 1].data.text), `an unfenced turn streams its writing (${writing.length} frames)`)
    check(writing.every((w) => !/\[|HP_CHANGE/.test(w.data.text)), 'no marker or half-written bracket is ever shown while writing')
    check(l3.frames.some((x) => x.ev === 'done'), 'and the stream says when it is done')

    const { recallFixtures } = await import('./helpers/recallFixtures.js')
    const g = await recallFixtures(rowMade).fresh('TEST_KIMI_ROW')
    await dbRun("UPDATE dm_sessions SET messages = ? WHERE id = ?", [JSON.stringify([{ role: 'system', content: 'You are the DM.' }]), g.sessionId])
    const lg = listen(g.sessionId)
    await new Promise((r) => setTimeout(r, 100))
    stub2.kimiReply('Ilsa Venn wipes the bar and nods to you.')
    stub2.kimiReply(() => 'Ilsa Venn nods.')
    const rg = await server.post(`/api/dm-session/${g.sessionId}/message`, { action: 'I nod to Ilsa Venn.' })
    await new Promise((r) => setTimeout(r, 50)); await lg.stop()
    eq(rg.status, 200, 'a campaign-scene turn succeeds')
    eq(lg.frames.filter((x) => x.ev === 'writing').length, 0, 'a fenced campaign turn is never streamed (the engine may still trim or replace it)')
    while (stub2.kimiPending) await llm.chat('S', [{ role: 'user', content: 'drain' }], 3, 'dm', 50, false, {})

    // The status check: Kimi ready means play with gemma down.
    const okStatus = await llm.checkStatus()
    check(okStatus.available === true && okStatus.voice_ready === true, 'with the key set, the DM is ready even if gemma is not')
  } finally {
    await server.close()
    restoreLlm()
  }
  const down = installLlmStub({ ollamaDown: true })
  delete process.env.MOONSHOT_API_KEY
  const noVoice = await llm.checkStatus()
  check(noVoice.available === false, 'no key and gemma down: not ready')
  check(!TECH.test(noVoice.error || ''), `the player's message names no model, provider or computing word ("${noVoice.error}")`)
  restoreLlm(); void down

  console.log('\n=== 7. Player-facing text ===\n')
  for (const [k, t] of Object.entries({ ...NOTE_TEXT, ...PLAYER_TEXT })) check(!TECH.test(t), `"${k}" names no model, provider or computing word`)
  eq(displayText('He swings. [HP_CHANGE: delta=-3 reason="x"] You reel. [COMBAT_ST'), 'He swings. You reel.', 'the live text hides markers and a half-written bracket')
  const repaired = await repairMarkers('Ow. [HP_CHANGE: delta=lots]', { ask: async () => '[HP_CHANGE: delta=-1]' })
  eq(repaired.repaired.join(), 'HP_CHANGE', 'repairMarkers replaces a broken marker with a valid repair')

  for (const f of fixtures) await cleanupTurnFixture(dbRun, f)
  const { purgeFixtures } = await import('./helpers/purgeFixtures.js')
  await purgeFixtures(rowMade)
  await dbRun('DELETE FROM voice_spend')
  for (const [k, v] of Object.entries(savedEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`)
  if (failed > 0) process.exit(1)
}

await run()
