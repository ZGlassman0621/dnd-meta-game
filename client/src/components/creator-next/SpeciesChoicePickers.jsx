import { Field } from '../creator/creatorPrimitives.jsx'
import { SKILLS, TOOLS } from '../../data/references.js'
import { CASTING_ABILITIES, DRAGON_TYPES, dragonTypeByKey, slotPicks } from '../../data/speciesChoices.js'
import { resolveChoiceOptions } from './choiceOptions.js'
import OptionCardList from './OptionCardList.jsx'

/**
 * The pickers for the choices a species trait promises (creator-polish-round-2,
 * Stage 1). One field per slot; picks past the count gray the rest out.
 *
 * `lockedChoices` is what a finished character already had stored when the
 * stage opened: a settled pick cannot change, an empty one can still be made.
 */
export default function SpeciesChoicePickers({ slots, choices, onChange, lockedChoices = null }) {
  return slots.map(slot => {
    const picks = slotPicks(choices, slot)
    const locked = !!lockedChoices && slotPicks(lockedChoices, slot).length > 0

    if (slot.kind === 'dragon') {
      const picked = dragonTypeByKey(picks[0])
      return (
        <Field key={slot.key} label={slot.label} help={slot.noResistance ? 'The dragon whose blood you carry. It sets the damage of your breath.' : 'The dragon whose blood you carry. It sets your damage resistance and the damage of your breath.'}>
          <select className="select" value={picked?.key || ''} disabled={locked} onChange={e => onChange(slot.key, e.target.value)}>
            <option value="">Choose a dragon type…</option>
            {DRAGON_TYPES.map(d => <option key={d.key} value={d.key}>{d.name} — {d.damage}</option>)}
          </select>
          {picked && (
            <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
              {slot.noResistance ? '' : `Resistance to ${picked.damage} damage. `}Your breath deals {picked.damage} damage; you choose a cone or a line each time you use it.
            </div>
          )}
        </Field>
      )
    }

    if (slot.kind === 'lineage' || slot.kind === 'ability') {
      const list = slot.kind === 'ability' ? CASTING_ABILITIES : slot.options
      const picked = list.find(o => o.key === picks[0])
      return (
        <Field key={slot.key} label={slot.label} help={slot.kind === 'ability' ? 'The ability your people’s spells use. It is chosen once, now.' : 'The branch of that bloodline whose magic you carry.'}>
          <select className="select" aria-label={slot.label} value={picked?.key || ''} disabled={locked} onChange={e => onChange(slot.key, e.target.value)}>
            <option value="">Choose…</option>
            {list.map(o => <option key={o.key} value={o.key}>{o.name}</option>)}
          </select>
          {picked?.summary && <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>{picked.summary}</div>}
        </Field>
      )
    }

    let options
    if (slot.kind === 'skill') {
      options = (resolveChoiceOptions({ options: 'any_skill' }) || [])
        .map(o => ({ ...o, key: Object.keys(SKILLS).find(k => k === o.value || SKILLS[k].name === o.value) || o.value }))
        .filter(o => !slot.from || slot.from.includes(o.key))
        .map(o => ({ value: o.key, label: SKILLS[o.key]?.name || o.label || o.value, description: o.description || SKILLS[o.key]?.description }))
    } else {
      // "Any tool" is every tool in references.js, each gaming set and
      // instrument by name.
      options = Object.keys(TOOLS).map(n => ({ value: n, label: n, description: TOOLS[n]?.description }))
    }
    options.sort((a, b) => a.label.localeCompare(b.label))
    const full = picks.length >= slot.count

    return (
      <Field key={slot.key} label={`${slot.label} (choose ${slot.count})`} help="A proficiency your people give you. You choose it now.">
        <OptionCardList
          ariaLabel={slot.label}
          items={options.map(o => ({ ...o, disabled: locked || full, note: locked ? 'settled' : 'all picks made' }))}
          selected={picks}
          onToggle={value => {
            if (locked) return
            const next = picks.includes(value) ? picks.filter(v => v !== value) : (full ? picks : [...picks, value])
            onChange(slot.key, next)
          }}
        />
      </Field>
    )
  })
}
