import React, { useEffect, useRef, useState } from 'react';

// Roll math side panel (combat-loop fix, item 7). Zach 2026-11-23: "Tell
// me what to roll … engine will calculate that after the roll. Maybe in a
// side chat that just shows the math?" The engine never rolls for the
// player; this panel shows what it did with each number afterwards —
// die + modifiers = total against the AC — for the player's rolls and
// every enemy and companion roll in the fight.
export default function RollMathPanel({ entries, onClear }) {
  const [open, setOpen] = useState(true);
  const listRef = useRef(null);

  useEffect(() => {
    if (open && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [entries, open]);

  if (!entries?.length) return null;

  return (
    <div className="roll-math">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.35rem 0.6rem', borderBottom: open ? '1px solid var(--line)' : 'none' }}>
        <span style={{ color: 'var(--gold)', fontWeight: 'bold', flex: 1 }}>Your rolls</span>
        {open && (
          <button onClick={onClear} title="Wipe the record of rolls" style={{ background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', fontSize: '0.75rem' }}>Clear</button>
        )}
        <button onClick={() => setOpen((o) => !o)} title={open ? 'Hide' : 'See how your rolls add up'} style={{ background: 'none', border: 'none', color: 'var(--gold)', cursor: 'pointer', fontSize: '0.8rem' }}>
          {open ? '▾' : `▸ ${entries.length}`}
        </button>
      </div>
      {open && (
        <div ref={listRef} style={{ maxHeight: '220px', overflowY: 'auto', padding: '0.35rem 0.6rem' }}>
          {entries.map((e, i) => (
            <div key={i} style={{ padding: '0.2rem 0', borderBottom: '1px dashed var(--line)', fontFamily: 'ui-monospace, Consolas, monospace', lineHeight: 1.35 }}>
              {e}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
