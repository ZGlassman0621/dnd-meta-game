// The ENGINE runs the turns (combat-loop fix, 2026-11-23): this strip only
// shows the server's order and whose turn it is; there is no Next Turn button
// to drift it. The engine also ends the fight; there is no button for that
// either (Zach, 2026-11-30). Hit points are shown for the party alone: how
// hurt an enemy is, the DM tells.
// combat-systems-review (2026-12-23, Q27, Q28): who is dead, fled, unconscious
// or captured, the cover each has as recorded, death saves while somebody is
// down, and every condition and held spell with its countdown. What is left of
// the player's turn is never shown.
const COVER = { half: 'Half cover', 'three-quarters': 'Three-quarters cover', full: 'Full cover' };
const plain = (name) => { const s = String(name).replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
const LONG = 'until something ends it';

function DeathSaves({ saves }) {
  const pips = (n, on, off) => on.repeat(Math.min(3, n)) + off.repeat(Math.max(0, 3 - n));
  return (
    <span className="turn-saves" aria-label={`Death saves: ${saves.made} made, ${saves.failed} failed`}>
      Death saves <b className="made">{pips(saves.made, '●', '○')}</b> <b className="failed">{pips(saves.failed, '✕', '○')}</b>
    </span>
  );
}

export default function CombatTracker({ combatState, character, companions = [] }) {
  if (!combatState?.turnOrder?.length) return null;
  const { turnOrder, currentTurn, round, awaitingInitiative } = combatState;

  const health = (c) => {
    if (c.type === 'player') return { now: character?.current_hp ?? c.hp?.now, max: character?.max_hp ?? c.hp?.max };
    if (c.type !== 'companion') return null;
    if (c.hp) return c.hp;
    const who = companions.find((x) => [x.name, x.nickname].includes(c.name));
    return who ? { now: who.companion_current_hp, max: who.companion_max_hp } : null;
  };

  return (
    <section className="turn-strip" aria-label="Turn order">
      <div className="turn-head">
        <h2>Round {round}</h2>
        <span className="quiet">{awaitingInitiative ? `🎲 ${awaitingInitiative}: roll a d20 for initiative` : 'Turn order'}</span>
      </div>
      <div className="turns">
        {turnOrder.map((c, idx) => {
          const acting = !awaitingInitiative && idx === currentTurn;
          const hp = health(c);
          const share = hp?.max ? Math.max(0, Math.min(100, (hp.now / hp.max) * 100)) : null;
          const marks = [
            ...(c.conditions || []).map((x) => ({ key: `c-${x.name}`, text: plain(x.name), left: x.left })),
            ...(c.holding ? [{ key: 'holding', text: c.holding.spell ? `Concentrating: ${c.holding.spell}` : 'Concentrating', left: c.holding.left }] : []),
          ];
          return (
            <div key={c.key || idx} className={`turn ${c.type}${acting ? ' acting' : ''}${c.out ? (/dead|fled|surrendered|settled|captured/.test(c.state || c.out) ? ' out' : ' down') : ''}`} aria-current={acting ? 'true' : undefined}>
              <div className="turn-name"><b>{c.name}</b><span className="quiet">{c.initiative}</span></div>
              {share !== null && <div className="hp-bar"><i style={{ width: `${share}%` }} className={share <= 50 ? 'hurt' : ''} /></div>}
              <span className="turn-note">{[hp?.max && `${hp.now} / ${hp.max}`, c.out || (acting && 'Acting now'), !c.out && COVER[c.cover]].filter(Boolean).join(' · ')}</span>
              {c.saves && <DeathSaves saves={c.saves} />}
              {marks.length > 0 && (
                <ul className="turn-marks">
                  {marks.map((m) => <li key={m.key} title={m.left || LONG}><b>{m.text}</b>{m.left && m.left !== LONG && <span> {m.left}</span>}</li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
