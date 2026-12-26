import { useEffect, useRef, useState } from 'react';
import { Story } from './PlayCards';

/**
 * What is said before play, outside the story (gameplay-systems-review; design board 4):
 *
 *   Session 0    the first time: who the character is, in the player's own words
 *   the Prelude  that life, played, up to the day they leave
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
  const [step, setStep] = useState(null); // { kind: 'talk' | 'prelude', it }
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
    if (!got.prelude && !got.talk) throw new Error('Your Dungeon Master is not at the table yet. Try again in a moment.');
    if (alive.current) setStep(got.prelude ? { kind: 'prelude', it: got.prelude } : { kind: 'talk', it: got.talk });
  };
  const open = () => attempt(sitDown);
  useEffect(() => { alive.current = true; open(); return () => { alive.current = false; }; }, [character.id]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [step?.it?.messages?.length, busy]);

  const say = (e) => {
    e?.preventDefault();
    if (!words.trim() || busy) return;
    const said = words;
    attempt(async () => {
      const it = await send(step.kind === 'prelude' ? `prelude/${step.it.id}/play` : `talk/${step.it.id}/say`, { words: said });
      if (!alive.current) return;
      setWords('');
      setStep({ ...step, it: it.refused ? { ...step.it, refused: it.refused } : it });
    });
  };
  const soundsGood = () => attempt(async () => {
    const closed = await send(`talk/${step.it.id}/close`, {});
    if (step.it.kind === 'before_play') await onPlay(closed.sessionId); else await sitDown();
  });
  const skip = () => attempt(async () => {
    await send(`prelude/${step.it.id}/skip`, {});
    await sitDown();
  });

  const heading = !step ? 'Before we play'
    : step.kind === 'prelude' ? 'The life before'
      : step.it.kind === 'session_zero' ? `Who is ${character.nickname || character.name}?` : 'Before we play';
  if (!step) {
    return (
      <>
        <h1>{heading}</h1>
        {busy ? <p className="waiting" role="status">Your Dungeon Master is sitting down&hellip;</p>
          : <><div className="alert" role="alert">{error}</div><button type="button" className="tbtn" onClick={open}>Try again</button></>}
      </>
    );
  }
  const { it } = step;
  const playing = step.kind === 'prelude';
  const over = playing && it.state !== 'playing';
  const pick = it.pickUp;
  return (
    <>
      <h1>{heading}</h1>
      <div className={`table-talk${playing ? ' told' : ''}`} aria-live="polite">
        {it.messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'mine' : 'dm'}>
            {!playing && <span className="lab">{m.role === 'user' ? 'You' : 'Your Dungeon Master'}</span>}
            {m.role === 'user' ? <p>{m.content}</p> : <Story text={m.content} />}
          </div>
        ))}
        {busy && <p className="waiting" role="status">{playing ? 'The world is answering…' : 'Your Dungeon Master is thinking…'}</p>}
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

      {over ? (
        <div className="begin"><button type="button" className="tbtn" disabled={busy} onClick={open}>On to the adventure</button></div>
      ) : (
        <>
          <form className="table-say" onSubmit={say}>
            {(it.refused || it.ask) && <p className="asked" role="status">{it.refused || it.ask}</p>}
            <label className="lab" htmlFor="table-words">{playing ? 'What do you do?' : 'Say something to your Dungeon Master'}</label>
            <textarea id="table-words" rows={3} value={words} disabled={busy} onChange={(e) => setWords(e.target.value)} />
            <button type="submit" className={`tbtn small${playing || it.kind === 'session_zero' ? '' : ' ghost'}`} disabled={busy || !words.trim()}>Send</button>
          </form>
          <div className="begin">
            {playing
              ? <button type="button" className="tbtn ghost small" disabled={busy} onClick={skip}>Leave it there and go to the adventure</button>
              : <button type="button" className="tbtn" disabled={busy || disabled} onClick={soundsGood}>{DONE[it.kind]}</button>}
          </div>
        </>
      )}
    </>
  );
}
