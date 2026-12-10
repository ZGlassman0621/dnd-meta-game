import { spellOut } from './spellOut.js'
import { useMemo, useState } from 'react'
import Tip from './Tooltip.jsx'
import { glossaryFor } from './glossary.js'
import spellsData from '../../data/spells.json' with { type: 'json' }
import { THEME_GOLD_MODIFIERS } from '../../data/themeGoldModifiers.js'
import { themeLocationOptions } from './themeLocation.js'
import { resolveChoiceOptions, isHeldOption } from './choiceOptions.js'
import OptionCardList from './OptionCardList.jsx'
import { toolDescription } from '../../data/references.js'
import SpellPickRow from './SpellPickRow.jsx'
import { catalogSpellRow } from './spellBlurb.js'
import { versatileThemeConflict } from './mixedAncestry.js'
import { deferredNoteFor, isDeferredSpecies } from './speciesAdapter.js'

/**
 * Creator-next Stage 3 — Past & Path (2026-11-06).
 *
 * THEME ONLY — themes replace backgrounds; there is no background
 * picker here (Zach, decided 2026-11-05; Stage 3 mappings draft
 * approved 2026-11-06 00:48 EST). The theme package is 2 signature
 * skills + the L1 theme ability + one FIXED origin feat + a FIXED
 * +2/+1 ASI + a gold modifier. No origin feat grants an ASI in 2024,
 * so the most any theme grants in one stat at L1 is +2, from the
 * theme ASI itself — there is nothing to stack and no stacking
 * callout is shown.
 *
 * A choice carries a <Tip> only where the page has no description of
 * it (tooltip-rewrite; see Tooltip.jsx). No silent defaults: every picker starts
 * empty. Nothing is auto-filled: the player makes every pick
 * here, and no button fills picks for them (same rule as Stage 2
 * never picking a class).
 *
 * Data sources, and their honest limits:
 * - Themes ONLY from the server theme registry, passed in via props
 *   (`themes` array, or `{ themes: [...] }`). The shell fetches
 *   /api/themes; when unreachable it passes null and this component
 *   shows the gap instead of substituting backgrounds.json or any
 *   client theme list as registry truth. There is NO client themes
 *   fallback file.
 * - Per-theme client shape served by /api/themes: id, name,
 *   identity, description, signature skills, abilities,
 *   creation_choice_label/options, origin_feat +
 *   origin_feat_name/effect, origin_feat_spell_list,
 *   ability_score_increase. Field aliases are tolerated below
 *   (signature_skill_1/2, feat_name/feat_effect) because the
 *   endpoint is landing in parallel — but nothing is invented when
 *   a field is absent: a missing feat effect, ASI, or spell list
 *   renders as an honest gap note, not a filled-in value.
 * - Gold modifier from the existing client
 *   themeGoldModifiers.js (THEME_GOLD_MODIFIERS, decimal
 *   multipliers, −0.50 Urchin to +0.50 Noble) — display only.
 * - Magic Initiate: the spell list is FIXED by the theme and shown
 *   read-only (the theme's gift); the player picks only the
 *   spellcasting ability + 2 cantrips + 1 level-1 spell from that
 *   list, out of spells.json (cantrips keyed by lowercase class
 *   name; 1st-level spells filtered by their `classes` array).
 * - Musician / Skilled / Crafter subchoices expand through
 *   choiceOptions.js sentinels (any_instrument,
 *   any_skill_or_tool, any_artisan_tool) — the Stage 1
 *   choices-renderer pattern. All four subchoice pickers are
 *   checkbox multi-picks with maxCount enforced (Stage 2
 *   toggleMultiChoice pattern).
 * - Held-option gray-out: only where a held set actually exists.
 *   Species-granted spells (innateSpells on the species entry /
 *   picked variant) gray out in the Magic Initiate cantrip and
 *   spell pickers — a granted spell is never re-picked. No held
 *   set exists for instruments, skills/tools, or artisan's tools
 *   (species/class skill and tool grants live in trait prose, not
 *   structured fields — same limit Stage 1 records), so those
 *   pickers gray nothing out rather than inventing a held set.
 *
 * State keys (draft state in the shell): themeId, themePathChoice,
 * themePathData (the second path choice, e.g. Soldier active-duty),
 * originFeat, originFeatChoices { spellcasting_ability, cantrips[],
 * spell, instruments[], skills_or_tools[], artisan_tools[] }.
 * Feat and ASI attach to the THEME, not to the creation sub-choice
 * (outlander biome / city_watch home city / knight order type are
 * narrative/geographic only).
 */

const ABILITY_OPTIONS = ['Intelligence', 'Wisdom', 'Charisma']
const MAGIC_INITIATE_LISTS = ['cleric', 'druid', 'wizard']
const ABILITY_SHORT = {
  strength: 'Str', dexterity: 'Dex', constitution: 'Con',
  intelligence: 'Int', wisdom: 'Wis', charisma: 'Cha',
  str: 'Str', dex: 'Dex', con: 'Con', int: 'Int', wis: 'Wis', cha: 'Cha'
}

function prettify(id) {
  if (!id) return ''
  return String(id).split(/[_-]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function featKeyOf(theme) {
  const raw = theme?.origin_feat ?? theme?.origin_feat_key ?? theme?.feat ?? ''
  return String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
}

function featNameOf(theme) {
  return theme?.origin_feat_name || theme?.feat_name
    || prettify(featKeyOf(theme)) || ''
}

function featEffectOf(theme) {
  return theme?.origin_feat_effect || theme?.feat_effect || theme?.origin_feat_description || ''
}

function signatureSkillsOf(theme) {
  if (Array.isArray(theme?.signature_skills) && theme.signature_skills.length) {
    return theme.signature_skills.map(s => (typeof s === 'string' ? s : s?.name)).filter(Boolean)
  }
  if (Array.isArray(theme?.skills) && theme.skills.length) {
    return theme.skills.map(s => (typeof s === 'string' ? s : s?.name)).filter(Boolean)
  }
  return [theme?.signature_skill_1, theme?.signature_skill_2].filter(Boolean)
}

function l1AbilityOf(theme) {
  const list = Array.isArray(theme?.abilities) ? theme.abilities : []
  return list.find(a => a?.tier === 1) || list[0] || null
}

// The Skilled / Musician / Crafter origin feats each grant exactly three
// picks (2024 feat text). Once three are held every other option is
// shown grayed, not hidden, until one is put back.
const FEAT_PICK_LIMIT = 3

const sortedByLabel = (list) => [...list].sort((a, b) => String(a.label || a.value).localeCompare(String(b.label || b.value)))

/** equipment.json names the four games plainly; the character holds the "… Set" form. */
function gamingSetName(name) {
  return ({ Dice: 'Dice Set', Dragonchess: 'Dragonchess Set', 'Playing Cards': 'Playing Card Set', 'Three-Dragon Ante': 'Three-Dragon Ante Set' })[name] || name
}

/** Option rows for OptionCardList; everything not picked grays out at the limit. */
function withCap(options, picks, limit) {
  const held = Array.isArray(picks) ? picks : []
  const full = held.length >= limit
  return options.map(o => ({ value: o.value, label: o.label || o.value, description: o.description, disabled: full && !held.includes(o.value), note: 'all picks made' }))
}

/** Render the fixed +2/+1 ASI as "+2 Wis, +1 Int" style text. */
function formatAsi(asi) {
  if (!asi) return ''
  if (typeof asi === 'string') return asi
  if (Array.isArray(asi)) {
    const parts = asi.map(e => {
      if (!e) return ''
      if (typeof e === 'string') return e
      const ability = e.ability || e.score || e.name || ''
      const bonus = e.bonus ?? e.value ?? e.amount
      return bonus != null && ability ? `+${bonus} ${ABILITY_SHORT[String(ability).toLowerCase()] || prettify(ability)}` : ''
    }).filter(Boolean)
    return parts.join(', ')
  }
  if (typeof asi === 'object') {
    return Object.entries(asi)
      .filter(([, v]) => typeof v === 'number' && v !== 0)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `+${v} ${ABILITY_SHORT[k.toLowerCase()] || prettify(k)}`)
      .join(', ')
  }
  return ''
}

function formatGoldModifier(themeId) {
  const mod = THEME_GOLD_MODIFIERS[themeId]
  if (mod == null) return ''
  if (mod === 0) return 'Starting gold unchanged'
  const pct = Math.round(Math.abs(mod) * 100)
  return mod > 0 ? `+${pct}% starting gold` : `−${pct}% starting gold`
}

function spellListOf(theme) {
  const raw = theme?.origin_feat_spell_list || theme?.origin_feat_list || theme?.magic_initiate_list || ''
  const list = String(raw || '').trim().toLowerCase()
  return MAGIC_INITIATE_LISTS.includes(list) ? list : ''
}

/**
 * Description for a Magic Initiate spell by name, from the bundled
 * spells.json (every cantrip and level-1 spell carries one). Searched
 * across all cantrip lists, then the level-1 list — spell names are
 * unique across both. Exported so the test calls the real lookup
 * instead of re-implementing it. Returns '' when the name is not in
 * the catalog — the picker then shows no description, never an
 * invented one.
 */
export function spellDescriptionFor(name) {
  if (!name) return ''
  const key = String(name).toLowerCase().trim()
  for (const list of Object.values(spellsData.cantrips || {})) {
    const hit = (list || []).find(s => String(s?.name || '').toLowerCase().trim() === key)
    if (hit?.description) return hit.description
  }
  const hit = ((spellsData.spells || {})['1st'] || [])
    .find(s => String(s?.name || '').toLowerCase().trim() === key)
  return hit?.description || ''
}

export default function Stage3PastPath({ state, set, themes = null, speciesEntry = null }) {
  const themeList = useMemo(() => {
    const src = Array.isArray(themes) ? themes : (Array.isArray(themes?.themes) ? themes.themes : null)
    if (!src) return null
    // Alphabetical by display name, so the picker order never depends
    // on registry/seed order (same pattern as the class/species sorts).
    return [...src].sort((a, b) => (a.name || prettify(a.id)).localeCompare(b.name || prettify(b.id)))
  }, [themes])
  const themeId = state.themeId || ''
  const theme = themeList?.find(t => t.id === themeId) || null
  const featKey = theme ? featKeyOf(theme) : ''
  const featName = theme ? featNameOf(theme) : ''
  const l1Ability = theme ? l1AbilityOf(theme) : null
  // Full theme preview (creator test-notes #15): every tier ability
  // the registry serves, sorted by tier — the expandable below
  // renders all four, so a player can plan the build ahead.
  const themeAbilities = theme ? [...(theme.abilities || [])].sort((a, b) => (a?.tier ?? 0) - (b?.tier ?? 0)) : []
  const asiText = theme ? formatAsi(theme.ability_score_increase ?? theme.ability_score_increases) : ''
  const goldText = theme ? formatGoldModifier(theme.id) : ''
  // Soldier second field (R2-11e, SERVER shape): creation_choice_second_field
  // { key, label, options } — the old client-side two-part shape is struck;
  // the server serves the second field this way (themes.js) and Review
  // §6 reads path_data as JSON { <key>: <value> }. The select still
  // binds state.themePathData (a string, the option value).
  const secondField = theme?.creation_choice_second_field || null
  const creationOptions2 = Array.isArray(secondField?.options) ? secondField.options : []
  const creationLabel2 = secondField?.label || ''
  // Location choice (R2-11g): a theme whose creation choice is a
  // location and carries creation_choice_source 'origin_regions'
  // offers the character's own origin setting's REGIONS to a non-FR
  // character ("Home Region") — never FR cities as if they were
  // local. FR origins (or an unset origin, or a setting with no
  // region list) keep the theme's served list and label ("Home City").
  // Shared with the shell's stale-pick clear (themeLocation.js).
  const { options: locationOptions, label: locationLabel } = themeLocationOptions(theme, state)
  const spellList = theme ? spellListOf(theme) : ''

  // The Versatile duplicate rule (R2-5): the theme feat must differ
  // from BOTH Versatile slots — the standalone human pick AND the
  // Mixed Ancestry trait pick. Either one matching blocks the save.
  // Judged by the shared versatileThemeConflict helper (the shell's
  // save gate uses the same call), never re-implemented here.
  const versatileDup = theme && !!(
    versatileThemeConflict(state.versatileFeat, featKey)
    || versatileThemeConflict(state.mixedAncestry?.versatileFeat, featKey)
  )

  // Species-granted spells (Stage 2's derivation): the picked
  // variant's innateSpells win, else the entry's. Only these gray
  // out in the Magic Initiate pickers — a granted spell is never
  // re-picked. No other held set exists for this stage.
  const selectedVariant = speciesEntry?.variants?.find(v => v.name === state.subrace) || null
  const innate = selectedVariant?.innateSpells?.length
    ? selectedVariant.innateSpells
    : (speciesEntry?.innateSpells || [])
  const heldCantrips = innate.filter(s => s && s.level === 0 && s.name).map(s => s.name)
  const heldSpells = innate.filter(s => s && s.level === 1 && s.name).map(s => s.name)

  const cantripOptions = useMemo(() => {
    if (featKey !== 'magic_initiate' || !spellList) return []
    const list = (spellsData.cantrips || {})[spellList] || []
    return list.map(s => s?.name).filter(Boolean).sort((a, b) => a.localeCompare(b))
  }, [featKey, spellList])
  const level1Options = useMemo(() => {
    if (featKey !== 'magic_initiate' || !spellList) return []
    const list = (spellsData.spells || {})['1st'] || []
    return list
      .filter(s => s?.name && Array.isArray(s.classes) && s.classes.includes(spellList))
      .map(s => s.name)
      .sort((a, b) => a.localeCompare(b))
  }, [featKey, spellList])

  const update = (patch) => set({ ...state, ...patch })
  const pickTheme = (id) => {
    const next = themeList?.find(t => t.id === id) || null
    update({
      themeId: id,
      themePathChoice: '',
      themePathData: '',
      originFeat: next ? featKeyOf(next) : '',
      originFeatChoices: {}
    })
  }
  const setFeatChoice = (key, value) => update({
    originFeatChoices: { ...(state.originFeatChoices || {}), [key]: value }
  })
  const toggleFeatMulti = (key, option, maxCount) => {
    const cur = Array.isArray((state.originFeatChoices || {})[key]) ? [...(state.originFeatChoices || {})[key]] : []
    const at = cur.indexOf(option)
    if (at >= 0) cur.splice(at, 1)
    else if (!maxCount || cur.length < maxCount) cur.push(option)
    setFeatChoice(key, cur)
  }

  const selectStyle = {
    width: '100%', padding: '10px 12px', fontFamily: 'var(--serif)',
    fontSize: 16, background: 'var(--paper, #fff)', color: 'var(--ink, #222)',
    border: '1px solid var(--rule, #888)', borderRadius: 6
  }
  const labelStyle = { display: 'block', fontFamily: 'var(--serif)', fontSize: 15, margin: '18px 0 6px' }
  const checkStyle = { display: 'flex', alignItems: 'center', gap: 8, fontFamily: 'var(--serif)', fontSize: 15, margin: '4px 0' }
  // One shared checkbox-row style (creator test-notes #13/#18/#19):
  // a flex row keeps the checkbox on the same horizontal plane as
  // its name. The checkbox never shrinks.
  const checkInputStyle = { flex: '0 0 auto' }
  const choices = state.originFeatChoices || {}
  const [openFamily, setOpenFamily] = useState('')
  // A theme held beside the chosen one for comparison. Screen only; never saved.
  const [pinnedId, setPinnedId] = useState('')
  const pinned = pinnedId && pinnedId !== themeId ? themeList?.find(t => t.id === pinnedId) || null : null
  const choiceTiles = (id, label, options, value, onPick) => (
    <div id={id} role="group" aria-label={label} className="cr-tiles wide">
      {options.map(o => {
        const v = o.value ?? o.label
        return (
          <button key={v} type="button" className="cr-tile" data-value={v} aria-pressed={value === v}
            onClick={() => onPick(value === v ? '' : v)}>
            {o.label || o.value}
          </button>
        )
      })}
    </div>
  )

  return (
    <div className="card">
      <h1 className="h-step">What was your life before?</h1>
      <p className="lede" style={{ marginTop: 12 }}>
        Pick a theme — the life your character lived before adventuring. A theme is a fixed package:
        two signature skills, a level-1 theme ability, one origin feat, a fixed ability-score increase,
        and a starting-gold modifier. Nothing here is pre-picked: every picker starts empty.
        Pin a theme to compare it with another.
      </p>

      <div style={labelStyle}>
        Theme
      </div>
      {themeList === null ? (
        <div className="help" style={{ fontStyle: 'normal' }}>
          Couldn&apos;t load the theme list — reload the page to try again.
        </div>
      ) : themeList.length === 0 ? (
        <div className="help" style={{ fontStyle: 'normal' }}>
          No themes listed yet, so no theme can be picked here.
        </div>
      ) : (
        <div id="stage3-theme" role="group" aria-label="Theme" className="cr-tiles wide">
          {themeList.map(t => (
            <button key={t.id} type="button" className="cr-tile" data-theme={t.id} aria-pressed={themeId === t.id}
              onClick={() => pickTheme(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
      )}

      {isDeferredSpecies(speciesEntry) && (
        <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
          {deferredNoteFor(speciesEntry)} — its granted spells still gray out the Magic Initiate picks below.
        </div>
      )}

      {(theme || pinned) && (
      <div className="cr-compare">
      {pinned && (
        <div className="cr-panel pinned">
          <div className="cr-tag">Pinned for comparison</div>
          <h2>{pinned.name}</h2>
          <div className="help" style={{ fontStyle: 'normal' }}>{pinned.description || ''}</div>
          <div className="cr-rows">
            <div><strong>Signature skills</strong><div>{signatureSkillsOf(pinned).join(', ') || 'Not listed for this theme yet.'}</div></div>
            <div><strong>Level-1 theme ability</strong><div>{l1AbilityOf(pinned) ? `${l1AbilityOf(pinned).name}${l1AbilityOf(pinned).mechanics ? ` — ${spellOut(l1AbilityOf(pinned).mechanics)}` : ''}` : 'No level-1 ability listed for this theme yet.'}</div></div>
            <div><strong>Origin feat</strong><div>{featNameOf(pinned)}{featEffectOf(pinned) ? ` — ${featEffectOf(pinned)}` : ''}</div></div>
            <div><strong>Ability-score increase</strong><div>{formatAsi(pinned.ability_score_increase ?? pinned.ability_score_increases) || 'Not listed for this theme yet.'}</div></div>
            <div><strong>Starting gold</strong><div>{formatGoldModifier(pinned.id) || 'This theme doesn’t change your starting gold.'}</div></div>
          </div>
          <button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => setPinnedId('')}>Unpin {pinned.name}</button>
        </div>
      )}
      {theme && (
        <div className="cr-panel cr-rows">
          <div className="cr-tag" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>Selected</div>
          <h2>{theme.name}</h2>
          <div className="help" style={{ fontStyle: 'normal', borderTop: 0, paddingTop: 0 }}>
            {theme.description || ''}
            {theme.identity && (
              <div style={{ marginTop: 6, fontStyle: 'italic' }}>{theme.identity}</div>
            )}
          </div>
          <div style={{ marginTop: 18 }}>
            <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Signature skills</strong>
            <Tip text="You begin proficient in both. If your class also offers one of them, you choose a different class skill instead." />
            <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
              {signatureSkillsOf(theme).length ? signatureSkillsOf(theme).join(', ') : 'Not listed for this theme yet.'}
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Level-1 theme ability</strong>
            {l1Ability ? (
              <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
                <strong>{l1Ability.name}</strong>
                {l1Ability.mechanics ? ` — ${spellOut(l1Ability.mechanics)}` : ''}<Tip text={glossaryFor([l1Ability.mechanics, l1Ability.description])} label="What these terms mean" />
                {l1Ability.description && l1Ability.description !== l1Ability.mechanics ? (
                  <div style={{ marginTop: 4 }}>{l1Ability.description}</div>
                ) : null}
              </div>
            ) : (
              <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
                No level-1 ability listed for this theme yet.
              </div>
            )}
          </div>

          <div style={{ marginTop: 14 }}>
            <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Origin feat</strong>
            {featName ? (
              <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
                <strong>{featName}</strong>
                {featEffectOf(theme) ? ` — ${featEffectOf(theme)}` : ' — no description listed for this feat yet.'}<Tip text={glossaryFor(featEffectOf(theme))} label="What these terms mean" />
              </div>
            ) : (
              <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
                No origin feat listed for this theme yet.
              </div>
            )}
          </div>

          {theme && state.mixedAncestry?.forgoOriginFeat === true && (
            <div style={{ marginTop: 14, padding: '12px 16px', background: 'rgba(231, 76, 60, 0.08)', border: '1px solid #e74c3c', color: 'var(--cr-danger, #c0392b)', fontFamily: 'var(--serif)', fontSize: 15 }}>
              This theme&apos;s origin feat ({featName || 'see above'}) is forgone — your Mixed Ancestry trade gave up the feat for +4 power budget. The theme, its skills, and its ability increase still apply; only the feat is not granted. Turn the trade off at Stage 1 to take the feat instead.
            </div>
          )}

          {versatileDup && (
            <div style={{ marginTop: 14, padding: '12px 16px', background: 'rgba(231, 76, 60, 0.08)', border: '1px solid #e74c3c', color: 'var(--cr-danger, #c0392b)', fontFamily: 'var(--serif)', fontSize: 15 }}>
              Your Versatile feat ({featName || 'see above'}) is already this theme&apos;s origin feat — the Versatile feat must be a different origin feat. Change it at Stage 1 before continuing; you cannot have the same feat twice.
            </div>
          )}

          <div style={{ marginTop: 14 }}>
            <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Ability-score increase</strong>
            <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
              {asiText || 'Not listed for this theme yet.'}
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Starting gold</strong>
            <Tip text="This applies if you take coin instead of your class’s gear when you outfit yourself." />
            <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
              {goldText || 'This theme doesn’t change your starting gold.'}
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            <details>
              <summary style={{ fontFamily: 'var(--serif)', fontSize: 15, cursor: 'pointer' }}>
                <strong>Full theme preview — levels 1, 5, 11, and 17</strong>
              </summary>
              <div className="help" style={{ fontStyle: 'normal', marginTop: 8 }}>
                Everything this theme grants as you level, so you can plan the build ahead — nothing here is a choice, it all comes with the theme.
              </div>
              {[1, 5, 11, 17].map(tier => {
                const ability = themeAbilities.find(a => a?.tier === tier)
                return (
                  <div key={tier} style={{ marginTop: 10 }}>
                    <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Level {tier}</strong>
                    {ability ? (
                      <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
                        <strong>{ability.name}</strong>
                        {ability.mechanics ? ` — ${spellOut(ability.mechanics)}` : ''}{tier !== 1 && <Tip text={glossaryFor([ability.mechanics, ability.description])} label="What these terms mean" />}
                        {ability.description && ability.description !== ability.mechanics ? (
                          <div style={{ marginTop: 4 }}>{ability.description}</div>
                        ) : null}
                      </div>
                    ) : (
                      <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
                        No level-{tier} ability listed for this theme yet.
                      </div>
                    )}
                  </div>
                )
              })}
              <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
                Also in this package: {featName || 'origin feat'} · {asiText || 'ability increase'} · {signatureSkillsOf(theme).join(', ') || 'signature skills'} · {goldText || 'starting gold'}.
              </div>
            </details>
          </div>
          <button type="button" className="btn" style={{ marginTop: 14 }} onClick={() => setPinnedId(pinnedId === theme.id ? '' : theme.id)}>
            {pinnedId === theme.id ? `Unpin ${theme.name}` : `Pin ${theme.name}, then pick another`}
          </button>
        </div>
      )}
      </div>
      )}

      {theme && locationOptions.length > 0 && (
        <>
          <div style={labelStyle}>
            {locationLabel}
          </div>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>A mark of this chapter of your life, such as your rank, trade, home, or order. It shapes your story but changes none of your theme’s skills, feat, or ability increase.</div>
          {choiceTiles('stage3-path-choice', locationLabel, locationOptions, state.themePathChoice || '', v => update({ themePathChoice: v }))}
          {(() => {
            const picked = locationOptions.find(o => (o.value ?? o.label) === state.themePathChoice)
            return picked?.description ? (
              <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>{picked.description}</div>
            ) : null
          })()}
        </>
      )}

      {theme && creationOptions2.length > 0 && (
        <>
          <div style={labelStyle}>
            {creationLabel2 || 'Second choice'}
          </div>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>One more detail of your past. It shapes your story but changes none of your theme’s skills, feat, or ability increase.</div>
          {choiceTiles('stage3-path-choice-2', creationLabel2 || 'Second choice', creationOptions2, state.themePathData || '', v => update({ themePathData: v }))}
          {(() => {
            const picked = creationOptions2.find(o => (o.value ?? o.label) === state.themePathData)
            return picked?.description ? (
              <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>{picked.description}</div>
            ) : null
          })()}
        </>
      )}

      {theme && featKey === 'magic_initiate' && (
        <>
          <div style={{ marginTop: 18 }}>
            <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Spell list — fixed by the theme</strong>
            <div className="help" style={{ fontStyle: 'normal', marginTop: 4 }}>
              {spellList
                ? `${prettify(spellList)} spell list — two cantrips and one level-1 spell, all from this list.`
                : 'No spell list is available for this theme yet, so no Magic Initiate spells can be picked here.'}
            </div>
          </div>

          {spellList && (
            <>
              <label style={labelStyle} htmlFor="stage3-mi-ability">
                Spellcasting ability
                <Tip text="This ability sets the attack bonus and save DC of this feat's spells." />
              </label>
              <select id="stage3-mi-ability" style={selectStyle} value={choices.spellcasting_ability || ''} onChange={e => setFeatChoice('spellcasting_ability', e.target.value)}>
                <option value="">Choose an ability…</option>
                {ABILITY_OPTIONS.map(a => (<option key={a} value={a}>{a}</option>))}
              </select>

              <div style={{ marginTop: 6 }}>
                <span style={labelStyle}>Cantrips (choose 2)
                  <Tip text="These cantrips are the feat’s gift and don’t count against your class’s cantrips." />
                </span>
                {cantripOptions.length === 0 ? (
                  <div className="help" style={{ fontStyle: 'normal' }}>
                    No cantrips are listed for this spell list yet.
                  </div>
                ) : (
                  // creator-round-3 item 9: the shared spell row — checkbox
                  // beside the name, description and facts line under it.
                  cantripOptions.map(c => {
                    const held = isHeldOption(c, heldCantrips)
                    const picked = Array.isArray(choices.cantrips) ? choices.cantrips : []
                    const checked = picked.includes(c)
                    return (
                      <SpellPickRow key={c} spell={catalogSpellRow(spellsData, c)} held={held} checked={checked}
                        inputStyle={checkInputStyle} atLimit={!checked && picked.length >= 2}
                        onToggle={() => toggleFeatMulti('cantrips', c, 2)} />
                    )
                  })
                )}
              </div>

              <label style={labelStyle} htmlFor="stage3-mi-spell">
                Level-1 spell (choose 1)
              </label>
              {level1Options.length === 0 ? (
                <div className="help" style={{ fontStyle: 'normal' }}>
                  No level-1 spells are listed for this spell list yet.
                </div>
              ) : (
                <select id="stage3-mi-spell" style={selectStyle} value={choices.spell || ''} onChange={e => setFeatChoice('spell', e.target.value)}>
                  <option value="">Choose a spell…</option>
                  {level1Options.map(s => {
                    const held = isHeldOption(s, heldSpells)
                    return (
                      <option key={s} value={s} disabled={held}>{held ? `${s} — already granted` : s}</option>
                    )
                  })}
                </select>
              )}
              {choices.spell && spellDescriptionFor(choices.spell) && (
                <div className="help" style={{ fontStyle: 'normal', marginTop: 10 }}>
                  {spellDescriptionFor(choices.spell)}
                </div>
              )}
            </>
          )}
        </>
      )}

      {theme && featKey === 'musician' && (
        <div style={{ marginTop: 6 }}>
          <span style={labelStyle}>Instruments (choose 3)
          </span>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>
            {(Array.isArray(choices.instruments) ? choices.instruments.length : 0)} of 3 chosen. Once you have three, the rest are set aside until you put one back.
          </div>
          <OptionCardList
            ariaLabel="Instruments"
            items={withCap(sortedByLabel(resolveChoiceOptions({ options: 'any_instrument' }) || []), choices.instruments, FEAT_PICK_LIMIT)}
            selected={Array.isArray(choices.instruments) ? choices.instruments : []}
            onToggle={value => toggleFeatMulti('instruments', value, FEAT_PICK_LIMIT)}
          />
        </div>
      )}

      {theme && featKey === 'skilled' && (() => {
        const picks = Array.isArray(choices.skills_or_tools) ? choices.skills_or_tools : []
        const full = picks.length >= FEAT_PICK_LIMIT
        const toggle = value => toggleFeatMulti('skills_or_tools', value, FEAT_PICK_LIMIT)
        const skillItems = withCap(sortedByLabel(resolveChoiceOptions({ options: 'any_skill' }) || []), picks, FEAT_PICK_LIMIT)
        // Tools: every concrete tool, plus the two book entries that are
        // really families (a Gaming Set is one of four games; a Musical
        // Instrument is one of ten). The family row offers its variants;
        // the stored pick is always the specific one, because that is
        // what the character actually holds.
        const toolOptions = [
          ...resolveChoiceOptions({ options: 'any_artisan_tool' }),
          ...resolveChoiceOptions({ options: 'any_tool_kit' }),
        ]
        const families = [
          { key: 'Gaming Set', description: 'Any one of four games of chance and skill — choose which.', variants: resolveChoiceOptions({ options: 'any_gaming_set' }).map(o => ({ ...o, value: gamingSetName(o.value) })).map(o => ({ ...o, description: toolDescription(o.value) || o.description })) },
          { key: 'Musical Instrument', description: 'Any one of ten instruments — choose which.', variants: resolveChoiceOptions({ options: 'any_instrument' }) },
        ]
        const toolRows = sortedByLabel([
          ...toolOptions.map(o => ({ ...o, family: null })),
          ...families.map(fm => ({ value: fm.key, label: fm.key, description: fm.description, family: fm })),
        ])
        return (
          <div style={{ marginTop: 6 }}>
            <span style={labelStyle}>Skills or tools (choose 3)
            </span>
            <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>
              {picks.length} of 3 chosen, in any mix of skills and tools. Once you have three, the rest are set aside until you put one back.
            </div>
            <strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Skills</strong>
            <OptionCardList ariaLabel="Skills" items={skillItems} selected={picks} onToggle={toggle} />
            <div style={{ marginTop: 14 }}><strong style={{ fontFamily: 'var(--serif)', fontSize: 15 }}>Tools</strong></div>
            {toolRows.map(row => {
              if (!row.family) {
                return (
                  <OptionCardList key={row.value} ariaLabel={row.label}
                    items={withCap([row], picks, FEAT_PICK_LIMIT)} selected={picks} onToggle={toggle} />
                )
              }
              const variants = sortedByLabel(row.family.variants)
              const heldVariant = variants.filter(v => picks.includes(v.value)).map(v => v.value)
              const open = heldVariant.length > 0 || openFamily === row.value
              return (
                <div key={row.value} style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className={`pick ${open ? 'on' : ''}`}
                    aria-expanded={open}
                    disabled={full && heldVariant.length === 0}
                    onClick={() => setOpenFamily(openFamily === row.value ? '' : row.value)}
                    style={{ width: '100%', padding: '10px 14px', opacity: full && heldVariant.length === 0 ? 0.5 : 1 }}
                  >
                    <span className="name" style={{ fontSize: 16 }}>
                      {row.label}
                      {full && heldVariant.length === 0 ? <span style={{ fontSize: 13, color: 'var(--ink-3)' }}> — all picks made</span> : null}
                    </span>
                    <span style={{ fontFamily: 'var(--serif)', fontSize: 14, color: 'var(--ink-2)', textTransform: 'none', letterSpacing: 0 }}>{row.description}</span>
                  </button>
                  {open && (
                    <div style={{ marginLeft: 18 }}>
                      <OptionCardList ariaLabel={`${row.label} — which one`}
                        items={withCap(variants, picks, FEAT_PICK_LIMIT)} selected={picks} onToggle={toggle} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })()}

      {theme && featKey === 'crafter' && (
        <div style={{ marginTop: 6 }}>
          <span style={labelStyle}>Artisan&apos;s tools (choose 3)
          </span>
          <div className="help" style={{ fontStyle: 'normal', margin: '2px 0 6px' }}>
            {(Array.isArray(choices.artisan_tools) ? choices.artisan_tools.length : 0)} of 3 chosen. Once you have three, the rest are set aside until you put one back.
          </div>
          <OptionCardList
            ariaLabel="Artisan's tools"
            items={withCap(sortedByLabel(resolveChoiceOptions({ options: 'any_artisan_tool' }) || []), choices.artisan_tools, FEAT_PICK_LIMIT)}
            selected={Array.isArray(choices.artisan_tools) ? choices.artisan_tools : []}
            onToggle={value => toggleFeatMulti('artisan_tools', value, FEAT_PICK_LIMIT)}
          />
        </div>
      )}

    </div>
  )
}
