import { Field } from '../creator/creatorPrimitives.jsx'
import { SKILLS, TOOLS } from '../../data/references.js'
import { DRAGON_TYPES, dragonTypeByKey, slotPicks } from '../../data/speciesChoices.js'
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
        <Field key={slot.key} label={slot.label} help="The dragon whose blood you carry. It sets your damage resistance, and the damage and shape of your breath.">
          <select className="select" value={picked?.key || ''} disabled={locked} onChange={e => onChange(slot.key, e.target.value)}>
            <option value="">Choose a dragon type…</option>
            {DRAGON_TYPES.map(d => <option key={d.key} value={d.key}>{d.name} — {d.damage}</option>)}
          </select>
          {picked && (
            <div className="help" style={{ fontStyle: 'normal', color: 'var(--ink-2)' }}>
              Resistance to {picked.damage} damage. Your breath is {picked.shape} dealing {picked.damage} damage.
            </div>
          )}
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
      // instrument by name; the artisan list is the 17 artisan's tools.
      const names = slot.from === 'any_artisan_tool'
        ? resolveChoiceOptions({ options: slot.from }).map(o => o.value)
        : Object.keys(TOOLS)
      options = names.map(n => ({ value: n, label: n, description: TOOLS[n]?.description }))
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
