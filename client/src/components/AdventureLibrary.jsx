import { useState } from 'react';

// The adventure library on the New Campaign form: read a pre-written adventure
// (PDF or text) with the local AI, and remove ones already read. Campaigns built
// from an adventure keep their own copy of everything in it.

const bandText = ({ min, max }) => (min === max ? `level ${min}` : `levels ${min}-${max}`);

/** A library adventure as the Adventure list names it. */
export const adventureLabel = (o) => (o.library ? `${o.title} (${bandText(o.levelBand)}, from ${o.source})` : o.title);

const AdventureLibrary = ({ adventures, onChanged, onAdded }) => {
  const [file, setFile] = useState(null);
  const [levels, setLevels] = useState({ min: '', max: '' });
  const [reading, setReading] = useState(false);
  const [error, setError] = useState(null);
  const [confirmId, setConfirmId] = useState(null);

  const ingest = async () => {
    setReading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('document', file);
      if (levels.min) form.append('level_min', levels.min);
      if (levels.max) form.append('level_max', levels.max);
      const res = await fetch('/api/campaign/library', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The adventure could not be read');
      setFile(null);
      setLevels({ min: '', max: '' });
      await onChanged();
      onAdded(data.adventure);
    } catch (e) {
      setError(e.message);
    }
    setReading(false);
  };

  const remove = async (id) => {
    setConfirmId(null);
    setError(null);
    const res = await fetch(`/api/campaign/library/${id}`, { method: 'DELETE' });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || 'The adventure could not be removed');
    await onChanged();
  };

  return (
    <div className="field">
      <label className="label">Add an adventure from a document (PDF or text)</label>
      <input key={file ? 'chosen' : 'empty'} className="input" type="file" accept=".pdf,.txt,.md,text/plain,application/pdf" disabled={reading} onChange={e => setFile(e.target.files[0] || null)} style={file ? { display: 'none' } : undefined} />
      {file && (
        <>
          <p className="hint">{file.name}</p>
          <div className="field-row">
            <input className="input" type="number" min="1" max="20" placeholder="Lowest level (if it does not say)" value={levels.min} disabled={reading} onChange={e => setLevels({ ...levels, min: e.target.value })} />
            <input className="input" type="number" min="1" max="20" placeholder="Highest level" value={levels.max} disabled={reading} onChange={e => setLevels({ ...levels, max: e.target.value })} />
          </div>
          <div className="tools">
            <button type="button" className="btn sm" disabled={reading} onClick={ingest}>{reading ? 'Reading the adventure...' : 'Read it into the library'}</button>{' '}
            <button type="button" className="btn sm" disabled={reading} onClick={() => { setFile(null); setError(null); }}>Cancel</button>
          </div>
        </>
      )}
      {error && <div className="alert">{error}</div>}
      {adventures.map(a => (
        <div key={a.id} className="tools">
          <span>{adventureLabel(a)}</span>{' '}
          {confirmId === a.id
            ? <button type="button" className="btn sm danger" onClick={() => remove(a.id)}>Remove from the library? Campaigns keep theirs</button>
            : <button type="button" className="btn sm" onClick={() => setConfirmId(a.id)}>Remove</button>}
        </div>
      ))}
    </div>
  );
};

export default AdventureLibrary;
