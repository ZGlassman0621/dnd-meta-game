import { useEffect, useState } from 'react';
import featsData from '../data/featCatalog.js';
import spellsData from '../data/spells/index.js';
import classesData from '../data/classes.json';
import FeatChoicePicker, { useFeatChoices } from './FeatChoicePicker.jsx';
import SubclassLevelChoices, { subclassAnswered, subclassBody } from './SubclassLevelChoices.jsx';
import { picksMade } from '../data/featMagic.js';
import { characterSaveProficiencies, featAbilityOptions } from './featPickHelpers.js';

/**
 * Changing a choice before a session (level-up-systems-review LQ7). The server holds every rule and says why not;
 * this page only asks. What is changed is as if it had always been so: nothing here shows what it was before.
 */
const ABILITIES = [['str', 'Strength'], ['dex', 'Dexterity'], ['con', 'Constitution'], ['int', 'Intelligence'], ['wis', 'Wisdom'], ['cha', 'Charisma']];
const KINDS = { spell: 'Spell', cantrip: 'Cantrip', style: 'Fighting Style', invocation: 'Invocation' };
const CASTS_AS = { fighter: 'wizard', rogue: 'wizard', monk: 'sorcerer' };
const parse = (v, or) => { try { return typeof v === 'string' ? JSON.parse(v) : v ?? or; } catch { return or; } };
async function ask(url, body) {
  const r = await fetch(url, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Your Dungeon Master did not hear that. Try again.');
  return data;
}
/** Choices for a level the player left behind may name what is gone: they go with it. */
function dropDrafts(id) {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(`level-up:${id}:`)) localStorage.removeItem(k); } catch { /* nothing kept */ }
}

/** Two points, or one feat: never both. */
export function AbilityOrFeat({ character, onChange }) {
  const [way, setWay] = useState('asi');
  const [points, setPoints] = useState(['', '']);
  const [feat, setFeat] = useState('');
  const [ability, setAbility] = useState('');
  const [picks, setPicks] = useState({});
  const asked = useFeatChoices(feat, { characterId: character.id });
  const saves = characterSaveProficiencies(classesData[String(character.class || '').toLowerCase()]?.savingThrows, parse(character.feats, []) || []);
  const f = featsData[feat];
  const options = featAbilityOptions(f, { saveProficiencies: saves });
  const ready = way === 'asi' ? points.every(Boolean) : !!f && (!f.abilityIncrease || !!ability) && !asked.loading && !asked.failed && picksMade(asked.asked, picks);
  useEffect(() => {
    if (!ready) return onChange(null);
    if (way === 'asi') return onChange({ type: 'asi', increases: points.reduce((o, a) => ({ ...o, [a]: (o[a] || 0) + 1 }), {}) });
    return onChange({ type: 'feat', feat, featName: f.name, featAbilityChoice: ability || null, ...(asked.asked.length ? { featChoices: picks } : {}) });
  }, [way, points, feat, ability, picks, ready]);
  return (
    <div className="retrain-form">
      <label>Take
        <select value={way} onChange={(e) => setWay(e.target.value)}><option value="asi">two points of ability</option><option value="feat">a feat</option></select>
      </label>
      {way === 'asi' ? points.map((p, i) => (
        <label key={i}>{i ? 'Second point' : 'First point'}
          <select value={p} onChange={(e) => setPoints(points.map((x, n) => (n === i ? e.target.value : x)))}><option value="">Choose&hellip;</option>{ABILITIES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        </label>
      )) : (
        <>
          <label>Feat
            <select value={feat} onChange={(e) => { setFeat(e.target.value); setAbility(''); setPicks({}); }}>
              <option value="">Choose&hellip;</option>
              {Object.entries(featsData).filter(([, x]) => x.category !== 'Fighting Style').sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([k, x]) => <option key={k} value={k}>{x.name}</option>)}
            </select>
          </label>
          {options.length > 0 && <label>It raises<select value={ability} onChange={(e) => setAbility(e.target.value)}><option value="">Choose&hellip;</option>{options.map((a) => <option key={a} value={a}>{ABILITIES.find(([k]) => k === a)?.[1] || a}</option>)}</select></label>}
          {feat && <FeatChoicePicker {...asked} value={picks} onChange={setPicks} />}
        </>
      )}
    </div>
  );
}

/** What could come in place of one learned thing. */
function Instead({ character, thing, value, onChange }) {
  const [list, setList] = useState([]);
  useEffect(() => {
    let live = true;
    const show = (l) => { if (live) setList(l); };
    if (thing.kind === 'cantrip') show((spellsData.cantrips[CASTS_AS[thing.class] || thing.class] || []).map((c) => ({ value: c.name, name: c.name })));
    else if (thing.kind === 'style') show(Object.entries(featsData).filter(([, f]) => f.category === 'Fighting Style').map(([k, f]) => ({ value: k, name: f.name })));
    else if (thing.kind === 'invocation') ask(`/api/character/invocations/${character.id}`).then((d) => show((d.options || []).flatMap((o) => (o.choices?.length ? o.choices.map((c) => ({ value: JSON.stringify({ key: o.key, choice: c }), name: `${o.name} (${o.choiceNames?.[c] || c})` })) : [{ value: JSON.stringify({ key: o.key }), name: o.name }])))).catch(() => show([]));
    else ask(`/api/spells?class=${encodeURIComponent(thing.class)}&level=${thing.classLevel}${thing.subclass ? `&subclass=${encodeURIComponent(thing.subclass)}` : ''}`).then((d) => show((d.spells || []).map((s) => ({ value: s.name, name: `${s.name} (level ${s.level})` })))).catch(() => show([]));
    return () => { live = false; };
  }, [character.id, thing]);
  const held = [...(parse(character.known_spells, []) || []), ...(parse(character.prepared_spells, []) || []), ...(parse(character.known_cantrips, []) || [])].map((x) => x?.name ?? x);
  return (
    <label>Take instead
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose&hellip;</option>
        {list.filter((o) => o.name !== thing.name && !held.includes(o.value)).map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}
      </select>
    </label>
  );
}

/** What a way that casts by itself teaches, chosen one by one. */
function Several({ label, count, kind, from, way, picks, onChange }) {
  const [list, setList] = useState([]);
  const cls = String(from.class).toLowerCase();
  useEffect(() => {
    let live = true;
    if (kind === 'cantrip') setList((spellsData.cantrips[CASTS_AS[cls] || cls] || []).map((c) => c.name));
    else ask(`/api/spells?class=${encodeURIComponent(cls)}&level=${from.classLevel}&subclass=${encodeURIComponent(way)}`).then((d) => { if (live) setList((d.spells || []).map((s) => s.name)); }).catch(() => {});
    return () => { live = false; };
  }, [kind, cls, way]);
  return Array.from({ length: count }, (_, i) => (
    <label key={i}>Its {label}, {i + 1} of {count}
      <select value={picks[i] || ''} onChange={(e) => onChange(Array.from({ length: count }, (_x, n) => (n === i ? e.target.value : picks[n] || '')))}>
        <option value="">Choose&hellip;</option>{list.filter((n) => n === picks[i] || !picks.includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  ));
}

export default function RetrainPanel({ character, onChanged, onLevelUp, disabled }) {
  const [view, setView] = useState(null);
  const [company, setCompany] = useState([]);
  const [open, setOpen] = useState(null); // { what: 'thing'|'feat'|'subclass'|'back'|'waiting'|'companion', ... }
  const [to, setTo] = useState('');
  const [choice, setChoice] = useState(null);
  const [answers, setAnswers] = useState({});
  const [savant, setSavant] = useState([]);
  const [extra, setExtra] = useState({ cantrips: [], spells: [] });
  const [story, setStory] = useState('');
  const [moment, setMoment] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const url = `/api/character/${character.id}`;

  const load = () => ask(`${url}/retrain`).then((v) => (Array.isArray(v?.things) ? setView(v) : null)).catch(() => {});
  useEffect(() => { load(); }, [url, character.updated_at]);
  useEffect(() => { let live = true; ask(`/api/companion/character/${character.id}`).then((d) => { if (live) setCompany((Array.isArray(d) ? d : d.companions || []).filter((c) => c.status === 'active')); }).catch(() => {}); return () => { live = false; }; }, [character.id]);

  const start = (next) => { setOpen(next); setTo(''); setChoice(null); setAnswers({}); setSavant([]); setExtra({ cantrips: [], spells: [] }); setStory(''); setMoment(''); setSaid(''); };
  const send = async (path, body) => {
    setBusy(true); setSaid('');
    try {
      const d = await ask(`${url}/${path}`, body);
      if (d.character) { dropDrafts(character.id); onChanged?.(d.character); }
      setOpen(null); setSaid(d.says || 'Done.');
      await load();
    } catch (e) { setSaid(e.message); } finally { setBusy(false); }
  };
  if (!view) return null;
  const who = character.nickname || character.name;
  const waiting = (parse(character.level_up_pending_choices, []) || []).filter((c) => c.type === 'asi_or_feat' && Number(c.level) <= Number(character.level));
  const things = view.things.filter((t) => t.may); const feats = view.feats.filter((f) => f.may);
  const way = open?.what === 'subclass' ? open.from.options.find((o) => o.name === to) : null;
  const button = (label, next) => <button key={label} type="button" className="tbtn ghost small" disabled={busy} onClick={() => start(next)}>{label}</button>;
  return (
    <section className="retrain" aria-label="Change a choice">
      {view.owed && <div className="callout"><p>{view.owed.says}</p>{onLevelUp && <button type="button" className="tbtn" onClick={() => onLevelUp()}>Take the level</button>}</div>}
      {waiting.map((c) => <div key={c.level} className="callout"><p>Level {c.level} still owes {who} an ability increase or a feat.</p>{button('Choose it', { what: 'waiting', level: c.level })}</div>)}
      {!view.owed && (
        <details>
          <summary>Change a choice</summary>
          <p className="quiet">{view.rule}</p>
          <div className="retrain-list">
            {things.map((t) => button(`${KINDS[t.kind]}: ${t.name}`, { what: 'thing', thing: t }))}
            {feats.map((f) => button(`Level ${f.level}: ${f.name}`, { what: 'feat', level: f.level }))}
            {view.subclasses.map((s) => button(`${s.class}: ${s.name}`, { what: 'subclass', from: s }))}
            {view.back && button(`Take level${view.back.from - view.back.to > 1 ? 's' : ''} back`, { what: 'back' })}
            {company.map((c) => button(`Talk with ${c.nickname || c.npc_name || c.name}`, { what: 'companion', companion: c }))}
          </div>
        </details>
      )}
      {open && (
        <div className="retrain-form">
          {open.what === 'thing' && <><p>In place of {open.thing.name}:</p><Instead character={character} thing={open.thing} value={to} onChange={setTo} />
            <button type="button" className="tbtn" disabled={busy || disabled || !to} onClick={() => send('retrain', open.thing.kind === 'invocation' ? { kind: 'invocation', old: { key: open.thing.key, choice: open.thing.choice }, to: parse(to, to) } : { kind: open.thing.kind, old: open.thing.name, to })}>Change it</button></>}
          {['feat', 'waiting'].includes(open.what) && <><AbilityOrFeat character={character} onChange={setChoice} />
            <button type="button" className="tbtn" disabled={busy || disabled || !choice} onClick={() => (open.what === 'feat' ? send('retrain', { kind: 'feat', level: open.level, choice }) : send('waiting-choice', { level: open.level, asiChoice: choice }))}>{open.what === 'feat' ? 'Change it' : 'Take it'}</button></>}
          {open.what === 'subclass' && (
            <>
              <label>Another way
                <select value={to} onChange={(e) => { setTo(e.target.value); setAnswers({}); setSavant([]); setExtra({ cantrips: [], spells: [] }); }}><option value="">Choose&hellip;</option>{open.from.options.filter((o) => o.pcCreatable).map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}</select>
              </label>
              {way && <p>{way.description}</p>}
              <SubclassLevelChoices key={to} view={way} answers={answers} setAnswers={setAnswers} vestige={{}} setVestige={() => {}} savantPicks={savant} setSavantPicks={setSavant} />
              {way?.teaches?.cantrips > 0 && <Several label="cantrips" count={way.teaches.cantrips} kind="cantrip" from={open.from} way={to} picks={extra.cantrips} onChange={(cantrips) => setExtra({ ...extra, cantrips })} />}
              {way?.teaches?.spells > 0 && <Several label="spells" count={way.teaches.spells} kind="spell" from={open.from} way={to} picks={extra.spells} onChange={(spells) => setExtra({ ...extra, spells })} />}
              {way && <label>What in {who}&rsquo;s story made them this?<textarea rows={2} maxLength={600} value={story} onChange={(e) => setStory(e.target.value)} /></label>}
              {way && open.from.needsMoment && <label>After a long rest in a town this can simply change. If something in the story turned them, say what<textarea rows={2} maxLength={600} value={moment} onChange={(e) => setMoment(e.target.value)} /></label>}
              <button type="button" className="tbtn" disabled={busy || disabled || !way || !story.trim() || !subclassAnswered(way, answers, {}) || ['cantrips', 'spells'].some((k) => extra[k].filter(Boolean).length < (way.teaches?.[k] || 0))} onClick={() => send('retrain', { kind: 'subclass', class: open.from.class, to, answers: subclassBody(way, answers), savantSpells: savant, newCantrips: extra.cantrips.filter(Boolean), newSpells: extra.spells.filter(Boolean), story, moment: moment.trim() || undefined })}>Change it</button>
            </>
          )}
          {open.what === 'back' && (
            <>
              <label>Go back to
                <select value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose&hellip;</option>{Array.from({ length: view.back.from - view.back.to }, (_, i) => view.back.to + i).map((l) => <option key={l} value={l}>level {l}</option>)}</select>
              </label>
              <p className="quiet">You take each level again before you play. The hit dice you rolled stand.</p>
              <button type="button" className="tbtn" disabled={busy || disabled || !to} onClick={() => send('retrain/levels', { to: Number(to) })}>Take them back</button>
            </>
          )}
          {open.what === 'companion' && (
            <>
              <label>What {who} says to them about how they do things<textarea rows={2} maxLength={600} value={story} onChange={(e) => setStory(e.target.value)} /></label>
              <p className="quiet">What they do about it is theirs to decide.</p>
              <button type="button" className="tbtn" disabled={busy || disabled || story.trim().length < 8} onClick={() => send('retrain/companion', { companionId: open.companion.id, words: story })}>Say it</button>
            </>
          )}
          <button type="button" className="tbtn ghost" disabled={busy} onClick={() => start(null)}>Leave it</button>
        </div>
      )}
      {busy && <p className="waiting" role="status">One moment&hellip;</p>}
      {said && <p role="status">{said}</p>}
    </section>
  );
}
