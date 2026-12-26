import { useEffect, useRef, useState } from 'react';
import { Story } from './PlayCards';

/**
 * What is said before play, outside the story (gameplay-systems-review; design board 4):
 *
 *   Session 0    the first time: who the character is, in the player's own words
 *   the meeting  every time after: where things stand, and where to pick up
 *
 * "Sounds good" ends each. `onPlay(sessionId | null)` opens play: the session that was laid down,
 * or a new one.
 */
async function send(path, body) {
  const r = await fetch(`/api/table/${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || data.error || 'Your Dungeon Master did not hear that. Try again.');
  return data;
}
const DONE = { session_zero: "That's them. Let's go on", before_play: "Sounds good — let's play" };
const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

export default function BeforePlay({ character, disabled, onPlay }) {
  const [it, setIt] = useState(null); // the talk that is open
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const end = useRef(null);
  const alive = useRef(true);

  const attempt = async (act) => {
    setBusy(true); setError('');
    try { await act(); } catch (e) { if (alive.current) setError(e.message); } finally { if (alive.current) setBusy(false); }
  };
  const sitDown = async () => {
    const got = await send(`${character.id}/open`, {});
    if (!got.talk) throw new Error('Your Dungeon Master is not at the table yet. Try again in a moment.');
    if (alive.current) setIt(got.talk);
  };
  const open = () => attempt(sitDown);
  useEffect(() => { alive.current = true; open(); return () => { alive.current = false; }; }, [character.id]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [it?.messages?.length, busy]);

  const say = (e) => {
    e?.preventDefault();
    if (!words.trim() || busy) return;
    const said = words;
    attempt(async () => {
      const answered = await send(`talk/${it.id}/say`, { words: said });
      if (!alive.current) return;
      setWords('');
      setIt(answered);
    });
  };
  const soundsGood = () => attempt(async () => {
    const closed = await send(`talk/${it.id}/close`, {});
    if (it.kind === 'before_play') await onPlay(closed.sessionId); else await sitDown();
  });

  const heading = it?.kind === 'session_zero' ? `Who is ${character.nickname || character.name}?` : 'Before we play';
  if (!it) {
    return (
      <>
        <h1>{heading}</h1>
        {busy ? <p className="waiting" role="status">Your Dungeon Master is sitting down&hellip;</p>
          : <><div className="alert" role="alert">{error}</div><button type="button" className="tbtn" onClick={open}>Try again</button></>}
      </>
    );
  }
  const pick = it.pickUp;
  return (
    <>
      <h1>{heading}</h1>
      <div className="table-talk" aria-live="polite">
        {it.messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'mine' : 'dm'}>
            <span className="lab">{m.role === 'user' ? 'You' : 'Your Dungeon Master'}</span>
            {m.role === 'user' ? <p>{m.content}</p> : <Story text={m.content} />}
          </div>
        ))}
        {busy && <p className="waiting" role="status">Your Dungeon Master is thinking…</p>}
        <div ref={end} />
      </div>

      {pick && (pick.daysAway > 0 || (pick.where && pick.where !== 'where we left off')) && (
        <p className="pick-up"><span className="lab">When you play</span> {pick.daysAway > 0 && `${days(pick.daysAway)} will have gone by${pick.doing ? ` (${pick.doing.replace(/\.$/, '')})` : ''}. `}{pick.where !== 'where we left off' && `You pick up at ${pick.where.replace(/\.$/, '')}.`}</p>
      )}
      {it.agreed?.length > 0 && (
        <div className="agreed"><span className="lab">Agreed, from here on</span>
          <ul>{it.agreed.map((a) => <li key={a.id}>{a.words}{a.in_story ? <span className="quiet"> {a.in_story}</span> : null}</li>)}</ul>
        </div>
      )}
      {error && <div className="alert" role="alert">{error}</div>}

      <form className="table-say" onSubmit={say}>
        <label className="lab" htmlFor="table-words">Say something to your Dungeon Master</label>
        <textarea id="table-words" rows={3} value={words} disabled={busy} onChange={(e) => setWords(e.target.value)} />
        <button type="submit" className={`tbtn small${it.kind === 'session_zero' ? '' : ' ghost'}`} disabled={busy || !words.trim()}>Send</button>
      </form>
      <div className="begin"><button type="button" className="tbtn" disabled={busy || disabled} onClick={soundsGood}>{DONE[it.kind]}</button></div>
    </>
  );
}
