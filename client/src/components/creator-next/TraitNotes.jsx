/**
 * What sits under a trait line (creator-polish-round-2): its note, then the
 * description of every cantrip or spell it grants. Inline everywhere the
 * creator shows a trait, so no page differs.
 */
const style = { fontSize: 14, lineHeight: 1.45, color: 'var(--ink-2)', margin: '2px 0 4px' }

export default function TraitNotes({ note = '', spells = [] }) {
  if (!note && !spells.length) return null
  return (
    <>
      {note ? <div style={style}>{note}</div> : null}
      {spells.map(s => (
        <div key={s.name} style={style}>
          <strong>{s.name}</strong> ({s.kind}): {s.description}
        </div>
      ))}
    </>
  )
}
