import { useEffect, useState } from 'react';

const button = {
  minHeight: '36px', padding: '6px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '14px', fontWeight: 600,
  border: '1.5px solid var(--ink)', background: 'transparent', color: 'var(--ink)'
};
const box = { fontSize: '14px', lineHeight: 1.5, color: 'var(--ink)' };
const STATE_WORD = { offered: 'offered', accepted: 'accepted', refused: 'refused', resolved: 'done', failed: 'failed' };

/**
 * The chapter in play (campaign play slice): what the player may decide with a
 * button, and public facts only. `live` is the view the last turn returned;
 * without one it fetches its own. In play it is shown in two places: `part`
 * 'now' (where the chapter stands, and what is asked of the player) and
 * 'quests'. `onView` hands what either learns to the page, so they agree.
 */
export default function ChapterPanel({ campaignId, live = null, disabled = false, part = 'all', onView = null }) {
  const [view, setOwnView] = useState(live);
  const setView = (next) => { setOwnView(next); if (next) onView?.(next); };
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!campaignId || (part === 'quests' && live)) return undefined;
    let stale = false;
    fetch(`/api/campaign/${campaignId}/chapter`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (!stale) setView(data); })
      .catch(() => {});
    return () => { stale = true; };
  }, [campaignId]);
  useEffect(() => { if (live) setOwnView(live); }, [live]);

  if (view?.buildKind !== 'rows') return null;
  if (view.buildState !== 'ready') {
    return <div style={box}>{view.buildState === 'failed' ? `This campaign could not be built: ${view.buildError || 'no reason recorded'}` : 'This campaign is still being built.'}</div>;
  }
  const chapter = view.chapter;
  if (!chapter) return <div style={box}>Every chapter of this campaign has ended.</div>;

  const act = async (path, waiting = '') => {
    setError('');
    setBusy(waiting || '…');
    try {
      const r = await fetch(`/api/campaign/${campaignId}/${path}`, { method: 'POST' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) setError(data.error || 'That could not be done.');
      if (data.view) setView(data.view);
    } catch {
      setError('That could not be done.');
    } finally {
      setBusy('');
    }
  };

  const off = disabled || !!busy;
  const failed = chapter.nextBuild?.state === 'failed' ? chapter.nextBuild : null;
  return (
    <div style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <strong style={{ color: 'var(--ink)' }}>Chapter {chapter.number}: {chapter.title}</strong>
        {part === 'all' && chapter.here && <span>You are at {chapter.here}</span>}
        <span title={chapter.clock.situation}>Situation {chapter.clock.done}/{chapter.clock.total}</span>
        {part !== 'quests' && chapter.status === 'advance_available' && (
          <button type="button" style={button} disabled={off} onClick={() => act('chapter/advance', 'Writing the next chapter. This takes about half a minute, or a few minutes if the model has to load first.')}>{failed ? `Try to build chapter ${failed.number} again` : 'Move on from this chapter'}</button>
        )}
      </div>
      {part !== 'quests' && chapter.ended && <p style={{ margin: '0.4rem 0 0' }}>{chapter.ended}</p>}
      {busy.length > 1 && <p style={{ margin: '0.4rem 0 0' }}>{busy}</p>}
      {failed && !busy && <p style={{ margin: '0.4rem 0 0', color: 'var(--blood)' }}>Chapter {failed.number} could not be built: {failed.error}</p>}
      {part !== 'quests' && (view.promisesAsked || []).map(p => (
        <div key={p.id} style={{ marginTop: '0.4rem' }}>
          Did you promise {p.npc_name}: “{p.promise}”?
          <span style={{ display: 'inline-flex', gap: '0.4rem', marginLeft: '0.5rem' }}>
            <button type="button" style={button} disabled={off} onClick={() => act(`promise/${p.id}/yes`)}>I promised</button>
            <button type="button" style={button} disabled={off} onClick={() => act(`promise/${p.id}/no`)}>I did not</button>
          </span>
        </div>
      ))}
      {error && !failed && <p style={{ margin: '0.4rem 0 0', color: 'var(--blood)' }}>{error}</p>}
        <div style={{ marginTop: '0.5rem' }}>
          {part !== 'now' && <p style={{ margin: '0 0 0.5rem' }}>{chapter.summary}</p>}
          {part !== 'now' && chapter.quests.map(q => (
            <div key={q.id} style={{ marginBottom: '0.5rem' }}>
              <strong>{q.title}</strong> ({STATE_WORD[q.state]}): {q.state === 'offered' && q.openApproach ? q.openApproach : q.summary}
              {q.objectives.map((o, i) => <div key={i} style={{ paddingLeft: '1rem' }}>{o.description} ({o.state})</div>)}
              {chapter.status === 'current' && (q.state === 'offered' || q.state === 'refused') && (
                <span style={{ display: 'inline-flex', gap: '0.4rem', marginLeft: '0.5rem' }}>
                  <button type="button" style={button} disabled={off} onClick={() => act(`quest/${q.id}/accept`)}>Accept</button>
                  {q.refusable && q.state === 'offered' && (
                    <button type="button" style={button} disabled={off} onClick={() => act(`quest/${q.id}/decline`)}>Decline</button>
                  )}
                </span>
              )}
            </div>
          ))}
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
            {part !== 'quests' && chapter.places.filter(p => p.name !== chapter.here).map(p => (
              <button key={p.id} type="button" style={button} disabled={off} onClick={() => act(`chapter/go/${p.id}`)}>Go to {p.name}</button>
            ))}
          </div>
          {part !== 'now' && chapter.clock.consequences.map((c, i) => <div key={i}>• {c}</div>)}
          {part === 'all' && chapter.people.map(p => (
            <div key={p.name}>{p.name}, {p.role.replace('_', ' ')}{p.state === 'alive' ? '' : ` (${p.state})`}{p.facts.length ? `: ${p.facts.join(' ')}` : ''}</div>
          ))}
        </div>
    </div>
  );
}

/** What the player may choose in a fight, hidden after one, or as a captive. The engine decides what comes of it. */
export function ChoiceButtons({ inFight, playersTurn, captive, canAmbush, disabled, onChoose }) {
  const choices = captive
    ? [['escape_captivity', 'Try to escape', 'I try to escape my captors.'], ['pay_ransom', 'Offer a ransom', 'I offer a ransom for my freedom.']]
    : inFight
      ? [['end_turn', 'End turn', 'I end my turn.'], ['run', 'Run', 'I run for it.'], ['hide', 'Hide', 'I break away and hide.'], ['call_help', 'Call for help', 'I call for help.'], ['surrender', 'Surrender', 'I surrender.']]
      : canAmbush ? [['ambush', 'Ambush them', 'I ambush the enemies I hid from.']] : [];
  if (!choices.length) return null;
  return (
    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
      {choices.map(([intent, label, text]) => (
        <button key={intent} type="button" style={button} disabled={disabled || (inFight && !playersTurn)} onClick={() => onChoose(intent, text)}>{label}</button>
      ))}
    </div>
  );
}

/**
 * Press somebody here about a subject, or search the place. The engine asks for the
 * player's roll either way: what it says never shows whether anything was behind it.
 */
export function PressControls({ campaignId, live, disabled, onSend }) {
  const [first, setFirst] = useState(null);
  useEffect(() => {
    if (!campaignId || live) return;
    fetch(`/api/campaign/${campaignId}/chapter`).then(r => (r.ok ? r.json() : null)).then(setFirst).catch(() => {});
  }, [campaignId, live]);
  const view = live || first;
  const present = view?.present || [];
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const who = present.includes(name) ? name : present[0] || '';
  const field = { padding: '0.3rem 0.5rem', borderRadius: '6px', fontSize: '0.8rem', border: '1px solid var(--line)', background: 'var(--panel)', color: 'var(--ink)' };
  if (!view?.chapter) return null;
  const press = (skill, how) => {
    const about = topic.trim();
    if (!who || !about) return;
    setTopic('');
    onSend(`I ${how} ${who} about ${about}.`, { kind: 'press', name: who, topic: about, skill });
  };
  return (
    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem', alignItems: 'center' }}>
      {present.length > 0 && (
        <>
          <select style={field} value={who} onChange={e => setName(e.target.value)} disabled={disabled}>
            {present.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <input style={{ ...field, minWidth: '12rem' }} value={topic} maxLength={120} placeholder="about what?" onChange={e => setTopic(e.target.value)} disabled={disabled} />
          <button type="button" style={button} disabled={disabled || !topic.trim()} onClick={() => press('Persuasion', 'press')}>Persuade</button>
          <button type="button" style={button} disabled={disabled || !topic.trim()} onClick={() => press('Intimidation', 'lean on')}>Intimidate</button>
        </>
      )}
      <button type="button" style={button} disabled={disabled} onClick={() => onSend('I search this place.', { kind: 'search' })}>Search here</button>
    </div>
  );
}
