import { useEffect, useState } from 'react';

const SHARES = { full: 'the full award', half: 'half', 'a fifth': 'a fifth', part: 'part' };
const n = (v) => Number(v || 0).toLocaleString();
const many = (i) => `${i.quantity > 1 ? `${i.quantity} × ` : ''}${i.name}`;
const Row = ({ what, why, xp, strong }) => (
  <div className={`reckon${strong ? ' strong' : ''}`}>
    <div>{what}{why && <div className="quiet">{why}</div>}</div>
    <span>{xp}</span>
  </div>
);
const Part = ({ title, children }) => <section className="after-part"><h2>{title}</h2>{children}</section>;

/** The session's reckoning: the DM's telling, then the same record line by line. What is shown is what was paid. */
export function Reckoning({ telling, account, held }) {
  if (held) return <p>Your experience for this session could not be added just now. Nothing is lost: it is written down, and it will be added when you next play.</p>;
  if (!account) return <p className="said">{telling || 'Nothing to reckon this time.'}</p>;
  return (
    <>
      {telling && telling.split(/\n+/).map((line, i) => <p key={i} className="said">{line}</p>)}
      {account.entries.map((e, i) => <Row key={`e${i}`} what={e.title} why={e.why} xp={n(e.value)} />)}
      {account.missed.map((m, i) => <Row key={`m${i}`} what={m.title} why={m.why} xp="0" />)}
      {account.unfinished.map((t, i) => <Row key={`u${i}`} what={t} why="Not finished. It counts in full once it is." xp="not yet" />)}
      <Row strong what="Your total" why={account.total !== account.earned ? `${n(account.earned)}, rounded up` : null} xp={`+${n(account.total)} XP`} />
      {account.companions.map((c) => <Row key={c.id} what={c.name} why={`${SHARES[c.share] || 'part'}: ${c.why}`} xp={`+${n(c.xp)} XP`} />)}
    </>
  );
}

/** Does any time pass before the next session? The player's to say, once. */
function TimeAway({ sessionId, settled, onSettled }) {
  const [days, setDays] = useState('');
  const [doing, setDoing] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (settled) return <p>{settled.days ? `${settled.days} day${settled.days === 1 ? '' : 's'} went by${settled.doing ? `: ${settled.doing}` : '.'}` : 'No time passes. You pick up where you left off.'}</p>;
  const settle = async (howMany) => {
    setBusy(true); setError('');
    try {
      const r = await fetch(`/api/table/session/${sessionId}/time-away`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days: howMany, doing }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.message || data.error || 'That could not be settled just now.');
      onSettled(data.timeAway);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const whole = /^\d+$/.test(days) && Number(days) >= 1 ? Number(days) : 0;
  return (
    <>
      <p>Does any time go by before you play again? You can also settle this when you next sit down.</p>
      <div className="time-away">
        <label>Days <input type="number" inputMode="numeric" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} disabled={busy} /></label>
        <label className="doing">What everyone does with it (if you like) <input type="text" maxLength={500} value={doing} onChange={(e) => setDoing(e.target.value)} disabled={busy} /></label>
        <button type="button" className="tbtn small" disabled={busy || !whole} onClick={() => settle(whole)}>Let the time pass</button>
        <button type="button" className="tbtn ghost small" disabled={busy} onClick={() => settle(0)}>No time passes</button>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
    </>
  );
}

/** The player's own words, kept as they wrote them. */
function Journal({ sessionId, name, kept, words, onWords, onKept }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keep = async () => {
    setBusy(true); setError('');
    try {
      const r = await fetch(`/api/table/session/${sessionId}/journal`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ words }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.message || data.error || 'The page could not be kept just now. Your words are still here.');
      onKept(data.journal);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <p>What would {name} write tonight? What they saw, whom they trust, what they mean to do. Your Dungeon Master reads it before you next play. You can leave the page empty.</p>
      <textarea aria-label="Your journal" rows={7} value={words} onChange={(e) => onWords(e.target.value)} disabled={busy} />
      <div className="roll-row">
        <button type="button" className="tbtn small" disabled={busy || !words.trim() || words === kept?.words} onClick={keep}>{kept ? 'Keep the change' : 'Keep this page'}</button>
        {kept && words === kept.words && <span className="quiet" role="status">Kept, word for word.</span>}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
    </>
  );
}

/**
 * After the session (gameplay-systems-review GQ10). Everything but the journal is read from the record
 * (GET /api/table/session/:id/account). The order is a first shape; the look waits on the design pass.
 */
export default function SessionRewards({ sessionId, character, achievements = [], dead = false, isLoading, error, onCorrected, onLevelUp, onDone }) {
  const [page, setPage] = useState(null);
  const [failed, setFailed] = useState('');
  const [words, setWords] = useState('');
  const load = async () => {
    setFailed('');
    try {
      const r = await fetch(`/api/table/session/${sessionId}/account`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.message || data.error || 'The page would not open.');
      setPage(data);
      setWords((w) => w || data.journal?.words || '');
    } catch (e) { setFailed(e.message); }
  };
  useEffect(() => { load(); }, [sessionId]);
  const name = character.nickname || character.name;

  if (!page) {
    return (
      <div className="after-session tone-table"><h1>After the session</h1>
        {failed ? <><div className="alert" role="alert">{failed}</div><button type="button" className="tbtn" onClick={load}>Try again</button> <button type="button" className="tbtn ghost" disabled={isLoading} onClick={onDone}>Close the book</button></>
          : <p className="waiting" role="status">Turning back over the evening&hellip;</p>}
      </div>
    );
  }
  const { loot, quests, carried, level, counted } = page;
  const putBack = async () => {
    try {
      const r = await fetch(`/api/table/session/${sessionId}/put-back`, { method: 'POST' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'That could not be put back.');
      onCorrected?.(data.character);
      load();
    } catch (e) { setFailed(e.message); }
  };
  const nothing = !loot.found.length && !loot.gone.length && !loot.coinIn && !loot.coinOut && !loot.identified.length;
  return (
    <div className="after-session tone-table">
      <div className="setup-head"><span className="pill">Out of character</span><span className="quiet">{page.date}</span></div>
      <h1>After the session</h1>
      {page.summary && <p className="said">{page.summary}</p>}

      <Part title="What you learned from it"><Reckoning {...page.experience} /></Part>
      {(level.owed || level.companions.length > 0) && (
        <Part title="A new level">
          {level.owed && <p>You have earned level {level.owed}. Take it before you play again.</p>}
          {level.companions.map((c) => <p key={c.id}>{c.name} is ready for level {c.level}.</p>)}
          {level.owed && onLevelUp && <button type="button" className="tbtn small" onClick={onLevelUp}>Choose what you gain</button>}
        </Part>
      )}

      <Part title="What came and went">
        {nothing && <p>Nothing changed hands.</p>}
        {loot.found.length > 0 && <p><span className="lab">Yours now</span> {loot.found.map(many).join(', ')}</p>}
        {loot.coinIn && <p><span className="lab">Coin taken in</span> {loot.coinIn}</p>}
        {loot.identified.map((i) => <p key={i.name}><span className="lab">Now you know</span> The {i.look.replace(/^(an?|the) /i, '')} is {i.name}.</p>)}
        {loot.gone.length > 0 && <p><span className="lab">Used, sold or lost</span> {loot.gone.map(many).join(', ')}</p>}
        {loot.coinOut && <p><span className="lab">Coin spent</span> {loot.coinOut}{loot.spentOn.length ? ` (${loot.spentOn.map((s) => `${s.what}, ${s.coin}`).join('; ')})` : ''}</p>}
        {counted && (counted.putBack
          ? <p className="quiet">Put back, as you said: {counted.changes.join(', ')}.</p>
          : <p><span className="lab">Counted from what was told</span> {counted.changes.join(', ')}. <button type="button" className="tbtn ghost small" onClick={putBack}>That did not happen. Put it back</button></p>)}
      </Part>

      {carried.length > 0 && <Part title="Worth remembering you carry"><ul>{carried.map((i, k) => <li key={k}>{many(i)}{i.unknown ? <span className="quiet"> (nobody has told you what it is)</span> : null}</li>)}</ul></Part>}

      <Part title="Still open">
        {quests.open.length === 0 && <p>Nobody is waiting on you, as far as you know.</p>}
        {quests.open.map((q) => <div key={q.title} className="quest-line"><b>{q.title}</b> <span className="quiet">{q.stands}{q.giver ? `, for ${q.giver}` : ''}</span>{q.summary && <p className="said">{q.summary}</p>}</div>)}
        {quests.ended.map((q, i) => <p key={i} className="quiet">{typeof q === 'string' ? q : `${q.title}: ${q.what}`}</p>)}
      </Part>

      {achievements.length > 0 && <Part title="Deeds">{achievements.map((a, i) => <p key={i}><b>{a.title}</b> {a.description}</p>)}</Part>}
      {!dead && <Part title="Time away"><TimeAway sessionId={sessionId} settled={page.timeAway} onSettled={(timeAway) => setPage({ ...page, timeAway })} /></Part>}
      <Part title={`${name}'s journal`}><Journal sessionId={sessionId} name={name} kept={page.journal} words={words} onWords={setWords} onKept={(journal) => setPage({ ...page, journal })} /></Part>

      {(error || failed) && <div className="alert" role="alert">{error || failed}</div>}
      <button type="button" className="tbtn" onClick={onDone} disabled={isLoading}>{isLoading ? 'Closing the book…' : words.trim() && words !== page.journal?.words ? 'Close the book without keeping the page' : 'Close the book'}</button>
    </div>
  );
}
