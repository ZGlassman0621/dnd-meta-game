import { useState } from 'react';

// What the play screen draws around the story (design boards 5, 5b, 5c, 8).
// The words are the server's; nothing here rolls, judges or decides.

/** A little emphasis, as the DM writes it: *so* or **so**. */
function Said({ text }) {
  return text.split(/(\*{1,2}[^*\n]+\*{1,2})/).map((part, i) => (/^\*{1,2}[^*\n]+\*{1,2}$/.test(part)
    ? <em key={i}>{part.replace(/^\*+|\*+$/g, '')}</em>
    : part));
}

const ENGINE_LINE = /^(⚙|🎲|⚡)/u;

/** The DM's reply: paragraphs, with the engine's own lines set apart. `hide` lists asks a card below is showing. */
export function Story({ text, hide = [] }) {
  return String(text || '').split(/\n\s*\n/).map((para, i) => {
    const lines = para.split('\n').filter((l) => !hide.includes(l.trim()));
    if (!lines.some((l) => l.trim())) return null;
    const runs = [];
    for (const line of lines) {
      const engine = ENGINE_LINE.test(line.trim());
      if (!engine && runs.length && !runs.at(-1).engine) runs.at(-1).text += `\n${line}`;
      else runs.push({ engine, text: line });
    }
    return runs.map((r, j) => (r.engine
      ? <div key={`${i}-${j}`} className="engine-line">{r.text}</div>
      : <p key={`${i}-${j}`}><Said text={r.text} /></p>));
  });
}

/** What the last reply is waiting on: rolls, or a reaction to take or pass. */
export function waitingOn(messages) {
  const last = messages.filter((m) => m.type !== 'ooc-note').at(-1);
  if (last?.type !== 'narrative') return { rolls: [], reaction: null };
  const lines = String(last.content || '').split('\n').map((l) => l.trim());
  const offer = lines.find((l) => l.startsWith('⚡ Reaction:'));
  // Everything the player holds is one question: Reply "shield", "uncanny dodge" or "pass".
  const m = offer?.match(/^⚡ Reaction: (.*?)\s*Reply ((?:"[^"]+"(?:, | or )?)+)\.?$/u);
  const words = m ? [...m[2].matchAll(/"([^"]+)"/g)].map((w) => w[1]) : [];
  return { rolls: lines.filter((l) => l.startsWith('🎲')), reaction: words.length > 1
    ? { line: offer, text: m[1], accepts: words.slice(0, -1), pass: words.at(-1), asksDie: /send what it shows/.test(m[1]) } : null };
}

/** One box for the numbers the player's own dice show. */
export function RollCard({ rolls, disabled, onSend, children }) {
  const [numbers, setNumbers] = useState('');
  const ready = /^\s*\d[\d\s,]*$/.test(numbers);
  const send = async (e) => {
    e.preventDefault();
    if (!ready || disabled) return;
    if (await onSend(numbers.trim())) setNumbers('');
  };
  return (
    <form className="roll-card" aria-label="Your roll" onSubmit={send}>
      <div className="lab">Roll your own dice</div>
      {rolls.map((r) => <p key={r}>{r}</p>)}
      {children}
      <div className="roll-row">
        <label>What your dice show
          <input type="text" inputMode="numeric" autoComplete="off" aria-label="What your dice show" value={numbers} disabled={disabled} onChange={(e) => setNumbers(e.target.value)} />
        </label>
        <button type="submit" className="tbtn" disabled={disabled || !ready}>That's my roll</button>
      </div>
    </form>
  );
}

const ANSWERS = { counter: 'Cast Counterspell', yes: 'Use your reaction' };
const answerLabel = (word) => ANSWERS[word] || word.replace(/(^| )[a-z]/g, (c) => c.toUpperCase());

/** The fight waits while the player decides. The buttons send the very words the engine asks for. */
export function ReactionCard({ reaction, disabled, onSend }) {
  const [die, setDie] = useState('');
  const shows = Number(die) >= 1 && Number(die) <= 20;
  return (
    <section className="reaction-card" role="alertdialog" aria-label="Reaction">
      <div className="lab">The fight pauses while you decide</div>
      <p><b>{reaction.text}</b></p>
      {reaction.asksDie && (
        <form className="roll-row" onSubmit={(e) => { e.preventDefault(); if (shows && !disabled) onSend(String(Number(die))); }}>
          <label>What your d20 shows
            <input type="text" inputMode="numeric" autoComplete="off" value={die} disabled={disabled} onChange={(e) => setDie(e.target.value)} />
          </label>
          <button type="submit" className="tbtn" disabled={disabled || !shows}>Try to place it</button>
        </form>
      )}
      <div className="roll-row">
        {reaction.accepts.map((word) => (
          <button key={word} type="button" className="tbtn take" disabled={disabled} onClick={() => onSend(word)}>{answerLabel(word)}</button>
        ))}
        <button type="button" className="tbtn ghost" disabled={disabled} onClick={() => onSend(reaction.pass)}>Let it happen</button>
      </div>
    </section>
  );
}

function Pips({ count, label, note, tone }) {
  return (
    <div className={`pips ${tone}`}>
      <span className="lab">{label}</span>
      <span role="img" aria-label={`${count} of 3`}>{[0, 1, 2].map((i) => <i key={i} className={i < count ? 'on' : ''} />)}</span>
      <span className="quiet">{note}</span>
    </div>
  );
}

/** At 0 hit points: the engine's count, and the player's own d20 when it is asked for. */
export function DyingCard({ character, rolls, disabled, onSend }) {
  const name = character.nickname || character.name;
  const held = Number(character.death_save_successes) || 0;
  const lost = Number(character.death_save_failures) || 0;
  const stable = held >= 3;
  return (
    <section className="dying" aria-label="Death saving throws">
      <h1>{name} is {stable ? 'unconscious' : 'dying'}</h1>
      <p className="quiet">0 of {character.max_hp} hit points · {stable ? 'stable' : 'unconscious'}</p>
      {!stable && (
        <div className="card">
          <h3>Death saving throw</h3>
          <p>Roll <b>10 or higher</b> to hold on.</p>
          <div className="pip-row">
            <Pips count={held} label="Holding on" note="Three and you stabilize" tone="good" />
            <Pips count={lost} label="Slipping" note={`Three and ${name} dies`} tone="bad" />
          </div>
          <p className="said quiet">A 20 brings you back with 1 hit point. A 1 counts as two. Being hit while down counts as one.</p>
        </div>
      )}
      {rolls.length > 0 && <RollCard rolls={rolls} disabled={disabled} onSend={onSend} />}
    </section>
  );
}
