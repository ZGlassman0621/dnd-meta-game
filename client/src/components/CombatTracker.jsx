// The ENGINE runs the turns (combat-loop fix, 2026-11-23): this strip only
// shows the server's order and whose turn it is; there is no Next Turn button
// to drift it. The engine also ends the fight; there is no button for that
// either (Zach, 2026-11-30). Hit points are shown for the party alone: how
// hurt an enemy is, the DM tells.
export default function CombatTracker({ combatState, character, companions = [] }) {
  if (!combatState?.turnOrder?.length) return null;
  const { turnOrder, currentTurn, round, awaitingInitiative } = combatState;

  const health = (c) => {
    if (c.type === 'player') return { now: character?.current_hp, max: character?.max_hp };
    if (c.type !== 'companion') return null;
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
          return (
            <div key={c.key || idx} className={`turn ${c.type}${acting ? ' acting' : ''}${c.out ? ' out' : ''}`} aria-current={acting ? 'true' : undefined}>
              <div className="turn-name"><b>{c.name}</b><span className="quiet">{c.initiative}</span></div>
              {share !== null && <div className="hp-bar"><i style={{ width: `${share}%` }} className={share <= 50 ? 'hurt' : ''} /></div>}
              <span className="turn-note">{[hp?.max && `${hp.now} / ${hp.max}`, c.out || (acting && 'Acting now')].filter(Boolean).join(' · ')}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
