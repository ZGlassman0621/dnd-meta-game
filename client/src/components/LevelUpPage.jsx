import { useState, useEffect, useRef } from 'react'
import classesData from '../data/classes.json'
import spellsData from '../data/spells/index.js'
import featsData from '../data/featCatalog.js'
import FeatChoicePicker, { useFeatChoices } from './FeatChoicePicker.jsx'
import { picksMade } from '../data/featMagic.js'
import { featAbilityOptions, featPickBlockReason, characterSaveProficiencies } from './featPickHelpers.js'
import SubclassLevelChoices, { asksForVestige, picksOf, subclassAnswered, subclassBody } from './SubclassLevelChoices.jsx'

// The classes on offer, what each asks for and what each brings all come from the server
// (GET /level-up-info): the page keeps no list, no hit dice and no counts of its own.
const nameOf = (option) => classesData[String(option.class).toLowerCase()]?.name || option.class

// class-audit gap 5: pick the infusion plans an artificer level grants.
// The available plans (by level) and the ones already known come from
// GET /api/character/artificer-plans/:id?level=N; the server validates the
// picks again at submit. Generic plans ("Common magic item", "Uncommon /
// Rare Wondrous Item") need the item named.
function ArtificerPlanPicker({ characterId, level, due, picks, setPicks, catalog, setCatalog }) {
  useEffect(() => {
    let cancelled = false
    fetch(`/api/character/artificer-plans/${characterId}?level=${level}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled) setCatalog(d) })
      .catch(() => { if (!cancelled) setCatalog(null) })
    return () => { cancelled = true }
  }, [characterId, level, setCatalog])
  const known = new Set(catalog?.known || [])
  const isPicked = (name) => picks.some(p => p.plan === name)
  const toggle = (plan) => {
    if (isPicked(plan.name)) setPicks(picks.filter(p => p.plan !== plan.name))
    else if (picks.length < due) setPicks([...picks, { plan: plan.name, detail: '' }])
  }
  const setDetail = (name, detail) => setPicks(picks.map(p => (p.plan === name ? { ...p, detail } : p)))
  return (
    <section className="choice-section">
      <h3>Infusion Plans</h3>
      <p>Artificer level {level} lets you learn {due} new plan{due === 1 ? '' : 's'} ({picks.length} of {due} chosen). You will know {(catalog?.known?.length ?? 0) + picks.length} of {catalog?.max ?? '?'} after this level.</p>
      {!catalog && <p style={{ color: 'var(--muted)' }}>Loading plans…</p>}
      {catalog && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          {catalog.available.filter(p => p.needsDetail || !known.has(p.name)).map(p => {
            const picked = isPicked(p.name)
            return (
              <div key={p.name}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" style={{ width: 'auto', flex: '0 0 auto', margin: 0 }} checked={picked}
                    disabled={!picked && picks.length >= due} onChange={() => toggle(p)} />
                  <span>{p.name}{p.attunement === true ? ' (requires attunement)' : ''}</span>
                </label>
                {picked && p.needsDetail && (
                  <input type="text" placeholder="Name the item (required)" value={picks.find(x => x.plan === p.name)?.detail || ''}
                    onChange={e => setDetail(p.name, e.target.value)}
                    style={{ marginLeft: 26, marginTop: 4, padding: '0.3rem 0.5rem', width: 'calc(100% - 26px)' }} />
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

// class-audit item 2: Eldritch Invocations on a warlock level. Options and
// eligibility come from GET /api/character/invocations/:id?level=N (the new
// Warlock level); the server validates again at submit. An option whose
// only missing prerequisite is a Pact or invocation picked in this same
// level-up unlocks (the "learn it at the same time" rule). A repeatable
// invocation (Agonizing Blast, Lessons of the First Ones, …) names its
// cantrip or Origin feat. One optional replacement per warlock level.
const PACT_KEY = { blade: 'pact_of_the_blade', chain: 'pact_of_the_chain', tome: 'pact_of_the_tome' }
function invocationSelectable(option, level, picks) {
  if (option.eligible) return true
  if (level < option.minLevel || option.choiceKind) return false
  const req = option.requires || {}
  const picked = (k) => picks.some(p => p.key === k)
  if (req.pact) return picked(PACT_KEY[req.pact])
  if (req.invocation) return picked(req.invocation)
  return false
}
function InvocationPicker({ characterId, level, due, canReplace, picks, setPicks, replacement, setReplacement, catalog, setCatalog }) {
  useEffect(() => {
    let cancelled = false
    fetch(`/api/character/invocations/${characterId}?level=${level}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled) setCatalog(d) })
      .catch(() => { if (!cancelled) setCatalog(null) })
    return () => { cancelled = true }
  }, [characterId, level, setCatalog])
  const options = catalog?.options || []
  const pickOf = (key) => picks.find(p => p.key === key)
  const toggle = (o) => {
    if (pickOf(o.key)) setPicks(picks.filter(p => p.key !== o.key))
    else if (picks.length < due) setPicks([...picks, { key: o.key, choice: o.choiceKind ? (o.choices?.[0] || '') : null }])
  }
  const setChoice = (key, choice) => setPicks(picks.map(p => (p.key === key ? { ...p, choice } : p)))
  const fromOptions = catalog?.held || []
  const toOptions = options.filter(o => o.eligible)
  return (
    <section className="choice-section">
      <h3>Eldritch Invocations</h3>
      {due > 0 && (
        <p>Warlock level {level} knows {catalog?.known ?? '?'} invocation{catalog?.known === 1 ? '' : 's'}. Learn {due} now ({picks.length} of {due} chosen).</p>
      )}
      {!catalog && <p style={{ color: 'var(--muted)' }}>Loading invocations…</p>}
      {catalog && due > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {options.map(o => {
            const picked = !!pickOf(o.key)
            const selectable = invocationSelectable(o, level, picks)
            return (
              <div key={o.key} style={{ opacity: selectable || picked ? 1 : 0.5 }}>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: selectable ? 'pointer' : 'default' }}>
                  <input type="checkbox" style={{ width: 'auto', flex: '0 0 auto', margin: '0.2rem 0 0' }} checked={picked}
                    disabled={!picked && (!selectable || picks.length >= due)} onChange={() => toggle(o)} />
                  <span>
                    <strong>{o.name}</strong>
                    <span style={{ color: 'var(--muted)' }}> — {o.effect}</span>
                    {!selectable && !picked && o.reason && <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--muted)' }}>{o.reason}</span>}
                  </span>
                </label>
                {picked && o.choiceKind && (
                  <select value={pickOf(o.key)?.choice || ''} onChange={e => setChoice(o.key, e.target.value)}
                    style={{ marginLeft: 26, marginTop: 4 }}>
                    {(o.choices || []).map(c => <option key={c} value={c}>{o.choiceNames?.[c] || c}</option>)}
                  </select>
                )}
              </div>
            )
          })}
        </div>
      )}
      {catalog && canReplace && fromOptions.length > 0 && (
        <div style={{ marginTop: '0.8rem' }}>
          <p style={{ marginBottom: 4 }}>Optionally, replace one invocation you know with another you qualify for:</p>
          <select value={replacement?.fromIndex ?? ''} onChange={e => setReplacement(e.target.value === '' ? null : { fromIndex: Number(e.target.value), to: replacement?.to || '' , toChoice: replacement?.toChoice || '' })}>
            <option value="">Keep all my invocations</option>
            {fromOptions.map((h, i) => <option key={`${h.key}-${i}`} value={i}>{h.name}{h.choiceName ? ` (${h.choiceName})` : ''}</option>)}
          </select>
          {replacement && (
            <>
              <span> → </span>
              <select value={replacement.to} onChange={e => {
                const o = toOptions.find(x => x.key === e.target.value)
                setReplacement({ ...replacement, to: e.target.value, toChoice: o?.choiceKind ? (o.choices?.[0] || '') : '' })
              }}>
                <option value="">Choose the new invocation…</option>
                {toOptions.map(o => <option key={o.key} value={o.key}>{o.name}</option>)}
              </select>
              {(() => {
                const o = toOptions.find(x => x.key === replacement.to)
                if (!o?.choiceKind) return null
                return (
                  <select value={replacement.toChoice} onChange={e => setReplacement({ ...replacement, toChoice: e.target.value })} style={{ marginLeft: 6 }}>
                    {(o.choices || []).map(c => <option key={c} value={c}>{o.choiceNames?.[c] || c}</option>)}
                  </select>
                )
              })()}
            </>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * A level-up left half done (design board 6, "Finish later"). It waits in this
 * browser only: nothing reaches the server until the level is taken. Keyed by
 * the level being reached, so an old one can never be applied to a later level.
 */
const draftKey = (character) => `level-up:${character.id}:${(character.level || 0) + 1}`
function readDraft(character) {
  try { return JSON.parse(localStorage.getItem(draftKey(character))) } catch { return null }
}
function dropDraft(character) {
  try { localStorage.removeItem(draftKey(character)) } catch { /* nothing kept, nothing to drop */ }
}

function LevelUpPage({ character, onLevelUp, onBack }) {
  const [levelUpInfo, setLevelUpInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  // Step state
  const [step, setStep] = useState('class-selection') // 'class-selection', 'choices', or 'review'
  const [selectedClassOption, setSelectedClassOption] = useState(null)

  // Form state
  // What the player's own hit die showed: nothing else gives hit points.
  const [hpRoll, setHpRoll] = useState(null)
  const [hpTyped, setHpTyped] = useState('')
  const [asiPoints, setAsiPoints] = useState(2)
  const [asiDistribution, setAsiDistribution] = useState({
    str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0
  })
  // 'asi' (default) or 'feat' — selected when the character reaches an ASI level
  const [asiOrFeat, setAsiOrFeat] = useState('asi')
  const [selectedFeatKey, setSelectedFeatKey] = useState('')
  const [selectedFeatAbility, setSelectedFeatAbility] = useState('')
  const [featChoices, setFeatChoices] = useState({}) // the picks made with the feat
  const [featSwaps, setFeatSwaps] = useState({}) // feat -> { from, to }: a feat's own spell exchanged on a level
  const asked = useFeatChoices(selectedFeatKey, { characterId: character?.id, classId: selectedClassOption?.class })
  // class-audit gap 5: the artificer's infusion-plan picks at a level that
  // grants plans — { plan, detail } each; the catalog comes from the server.
  const [planPicks, setPlanPicks] = useState([])
  const [planCatalog, setPlanCatalog] = useState(null)
  // class-audit item 2: warlock invocation picks ({ key, choice }), the
  // optional replacement ({ fromIndex, to, toChoice }) and the catalog.
  const [invocationPicks, setInvocationPicks] = useState([])
  const [invocationReplacement, setInvocationReplacement] = useState(null)
  const [invocationCatalog, setInvocationCatalog] = useState(null)
  const [selectedSubclass, setSelectedSubclass] = useState('')
  const [subclassStory, setSubclassStory] = useState('') // what in their story made them this
  const [fightingStyle, setFightingStyle] = useState('')
  // A new class the player is asking about, their words for why, and what came back.
  const [asking, setAsking] = useState(null)
  const [why, setWhy] = useState('')
  const [answer, setAnswer] = useState(null)
  const [thinking, setThinking] = useState(false)
  // What the subclass asks on this level: answers by question, the vestige's
  // name and look, and a wizard's free Savant spells.
  const [subclassAnswers, setSubclassAnswers] = useState({})
  const [vestige, setVestige] = useState({ name: '', appearance: '' })
  const [savantPicks, setSavantPicks] = useState([])

  // Spell selection state (for spells step)
  const [selectedNewCantrips, setSelectedNewCantrips] = useState([])
  const [selectedNewSpells, setSelectedNewSpells] = useState([])
  // V3 (2026-11-08): a multiclass wizard may start with an EMPTY
  // spellbook — no spells picked now, spells copied in later from
  // spellbooks found in play. The server accepts an explicit [].
  const [startEmptyBook, setStartEmptyBook] = useState(false)
  const [swapSpell, setSwapSpell] = useState(null) // { old: string, new: string }
  const [showSwapPanel, setShowSwapPanel] = useState(false)
  const [spellFilterLevel, setSpellFilterLevel] = useState('all')
  const [spellSearchText, setSpellSearchText] = useState('')

  // Progression (Phase 5): ancestry feat choice at L3/L7/L13/L18
  const [selectedAncestryFeatId, setSelectedAncestryFeatId] = useState(null)

  // The spells this class may learn at its new level, from GET /api/spells
  // (canLearnSpell enforces the slot table). classes.json carries no
  // spellSlotsByLevel, so the old client-side count found no spells for any
  // class but warlock — the wizard's +2 picker was always empty.
  const [serverSpellList, setServerSpellList] = useState(null)

  useEffect(() => {
    fetchLevelUpInfo()
  }, [character.id])

  useEffect(() => {
    const cls = selectedClassOption?.class?.toLowerCase()
    if (!cls) { setServerSpellList(null); return }
    const sub = selectedClassOption.subclass || selectedSubclass || ''
    let cancelled = false
    fetch(`/api/spells?class=${encodeURIComponent(cls)}&level=${selectedClassOption.newLevel || 1}${sub ? `&subclass=${encodeURIComponent(sub)}` : ''}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled) setServerSpellList(Array.isArray(d?.spells) ? d.spells : null) })
      .catch(() => { if (!cancelled) setServerSpellList(null) })
    return () => { cancelled = true }
  }, [selectedClassOption, selectedSubclass])

  // Choices kept by "Finish later", put back once the class is selected again.
  const restoring = useRef(null)
  const forgotten = useRef(false)
  const [resumed, setResumed] = useState(false)

  useEffect(() => {
    const kept = restoring.current
    restoring.current = null
    if (selectedClassOption && kept) {
      setHpRoll(kept.hpRoll)
      setHpTyped(kept.hpRoll == null ? '' : String(kept.hpRoll))
      setSelectedSubclass(kept.selectedSubclass)
      setSubclassStory(kept.subclassStory || '')
      setFightingStyle(kept.fightingStyle || '')
      setSubclassAnswers(kept.subclassAnswers || {})
      setVestige(kept.vestige || { name: '', appearance: '' })
      setSavantPicks(kept.savantPicks || [])
      setAsiPoints(kept.asiPoints)
      setAsiDistribution(kept.asiDistribution)
      setAsiOrFeat(kept.asiOrFeat)
      setSelectedFeatKey(kept.selectedFeatKey)
      setSelectedFeatAbility(kept.selectedFeatAbility)
      setFeatChoices(kept.featChoices || {})
      setFeatSwaps(kept.featSwaps || {})
      setPlanPicks(kept.planPicks)
      setInvocationPicks(kept.invocationPicks)
      setInvocationReplacement(kept.invocationReplacement)
      setSelectedNewCantrips(kept.selectedNewCantrips)
      setSelectedNewSpells(kept.selectedNewSpells)
      setStartEmptyBook(kept.startEmptyBook)
      setSwapSpell(kept.swapSpell)
      setSelectedAncestryFeatId(kept.selectedAncestryFeatId)
      setStep(kept.step)
      setResumed(true)
      return
    }
    if (selectedClassOption) {
      const stands = selectedClassOption.hpGain?.rolled ?? null // a level taken again keeps the die rolled for it
      setHpRoll(stands)
      setHpTyped(stands == null ? '' : String(stands))
      setSelectedSubclass('')
      setSubclassStory('')
      setFightingStyle('')
      setSubclassAnswers({})
      setVestige({ name: '', appearance: '' })
      setSavantPicks([])
      setAsiPoints(2)
      setAsiDistribution({ str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 })
      setSelectedNewCantrips([])
      setSelectedNewSpells([])
      setStartEmptyBook(false)
      setSwapSpell(null)
      setShowSwapPanel(false)
      setSpellFilterLevel('all')
      setSpellSearchText('')
      setSelectedAncestryFeatId(null)
    }
  }, [selectedClassOption])

  // Every choice is kept as it is made, so leaving the page loses nothing.
  useEffect(() => {
    if (forgotten.current && !selectedClassOption) { // a save still on its way when they started over must not bring the choices back
      forgotten.current = false
      return dropDraft(character)
    }
    if (!selectedClassOption || restoring.current) return
    try {
      localStorage.setItem(draftKey(character), JSON.stringify({
        type: selectedClassOption.type, class: selectedClassOption.class, step,
        hpRoll, selectedSubclass, subclassStory, fightingStyle, asiPoints, asiDistribution, asiOrFeat, selectedFeatKey, selectedFeatAbility,
        featChoices, featSwaps, planPicks, invocationPicks, invocationReplacement, selectedNewCantrips, selectedNewSpells, startEmptyBook, swapSpell,
        selectedAncestryFeatId, subclassAnswers, vestige, savantPicks,
      }))
    } catch { /* storage blocked: the choices last this visit */ }
  }, [selectedClassOption, step, hpRoll, selectedSubclass, subclassStory, fightingStyle, asiPoints, asiDistribution, asiOrFeat, selectedFeatKey,
    selectedFeatAbility, featChoices, featSwaps, planPicks, invocationPicks, invocationReplacement, selectedNewCantrips, selectedNewSpells,
    startEmptyBook, swapSpell, selectedAncestryFeatId, subclassAnswers, vestige, savantPicks])

  useEffect(() => {
    if (!levelUpInfo || selectedClassOption) return
    const kept = readDraft(character)
    if (!kept) return
    const option = [...(levelUpInfo.classOptions || [])]
      .find(o => o.type === kept.type && o.class === kept.class && canBegin(o))
    if (!option) return dropDraft(character)
    restoring.current = kept
    setSelectedClassOption(option)
  }, [levelUpInfo])

  const startOver = () => {
    dropDraft(character)
    forgotten.current = true
    setResumed(false)
    setStep('class-selection')
    setSelectedClassOption(null)
  }

  const fetchLevelUpInfo = async () => {
    try {
      setLoading(true)
      const response = await fetch(`/api/character/level-up-info/${character.id}`)
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to get level-up info')
      }
      const data = await response.json()
      setLevelUpInfo(data)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  /** Ask whether their story leads to a new class. A yes goes straight on to its choices. */
  const askWhy = async (option) => {
    setThinking(true)
    setAnswer(null)
    try {
      const r = await fetch(`/api/character/${character.id}/class-basis`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ class: option.class, words: why }) })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error || 'Your Dungeon Master did not hear that. Try again.')
      if (data.holds) {
        setAsking(null)
        handleClassSelect({ ...option, basis: { state: 'ready', words: data.words } })
      } else setAnswer(data.says)
    } catch (err) {
      setAnswer(err.message)
    } finally {
      setThinking(false)
    }
  }

  const currentAbilityScores = JSON.parse(character.ability_scores || '{}')

  // Feat picker context (repo-check-fixes-feats): what the 2024 book's
  // prerequisites are judged against at this level-up. The server
  // level-up route re-checks the same rules.
  const heldFeats = (() => {
    try { const v = typeof character.feats === 'string' ? JSON.parse(character.feats || '[]') : character.feats; return Array.isArray(v) ? v : [] } catch { return [] }
  })()
  const startingClassKey = String(character.class || '').toLowerCase().trim().replace(/\s+/g, '_')
  const featPickCtx = {
    level: levelUpInfo?.newLevel || ((character.level || 0) + 1),
    scores: currentAbilityScores,
    heldFeats,
    hasFightingStyle: !!(character.fighting_style && String(character.fighting_style).trim())
      || heldFeats.some((f) => f && typeof f === 'object' && (f.category === 'fighting_style' || featsData[f.key]?.category === 'Fighting Style')),
    saveProficiencies: characterSaveProficiencies(classesData[startingClassKey]?.savingThrows, heldFeats),
    training: levelUpInfo?.training,
  }

  const getModifier = (score) => {
    const mod = Math.floor((score - 10) / 2)
    return mod >= 0 ? `+${mod}` : mod.toString()
  }

  // Every other class, by name. One whose abilities are not there yet stays on the page and says so.
  const canBegin = (o) => o.type !== 'multiclass' || (o.pcCreatable !== false && !o.gaps?.length && !!o.basis && o.basis.state !== 'waiting')
  const getAllMulticlassOptions = () => (levelUpInfo?.classOptions || []).filter(o => o.type === 'multiclass')
    .map(o => ({ ...o, displayName: nameOf(o) }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName))

  // The player rolls it, once, with a real die, and types what it showed.
  const typeHitDie = (typed) => {
    const shown = Number(typed)
    setHpRoll(/^\d+$/.test(typed) && shown >= 1 && shown <= selectedClassOption.hpGain.hitDie ? shown : null)
    setHpTyped(typed)
  }

  const handleAsiChange = (ability, delta) => {
    const currentIncrease = asiDistribution[ability]
    const newIncrease = currentIncrease + delta

    if (newIncrease < 0 || newIncrease > 2) return

    const currentTotalUsed = Object.values(asiDistribution).reduce((a, b) => a + b, 0)
    const newTotalUsed = currentTotalUsed + delta

    if (newTotalUsed > 2 || newTotalUsed < 0) return

    setAsiDistribution(prev => ({
      ...prev,
      [ability]: newIncrease
    }))
    setAsiPoints(2 - newTotalUsed)
  }

  // The registry's own subclasses, as the server sends them for this level; the
  // older classes.json list only where it sent none (a class taken fresh at level 1).
  const viewOf = (option, name) => (option?.subclassOptions || []).find(s => s.name === name) || (option?.subclassView?.name === name ? option.subclassView : null)
  const subclassView = selectedClassOption ? viewOf(selectedClassOption, selectedClassOption.subclass || selectedSubclass) : null

  const getSubclassOptions = (className = null) => {
    if (selectedClassOption?.subclassOptions) return selectedClassOption.subclassOptions
    const classKey = (className || selectedClassOption?.class || character.class).toLowerCase()
    const classInfo = classesData[classKey]
    return classInfo?.subclasses || []
  }

  // Get subclass features for a specific level
  const getSubclassFeatures = (className, subclassName, level) => {
    if (!subclassName) return []
    const view = viewOf(selectedClassOption || levelUpInfo?.classOptions?.find(o => o.class === className), subclassName)
    if (view) return view.features
    const classKey = className.toLowerCase()
    const classInfo = classesData[classKey]
    const subclass = classInfo?.subclasses?.find(s => s.name === subclassName)
    return subclass?.featuresByLevel?.[level] || []
  }

  // Get domain/subclass spells for a specific level
  const getSubclassSpells = (className, subclassName, level) => {
    if (!subclassName) return []
    const view = viewOf(selectedClassOption || levelUpInfo?.classOptions?.find(o => o.class === className), subclassName)
    if (view) return view.spells
    const classKey = className.toLowerCase()
    const classInfo = classesData[classKey]
    const subclass = classInfo?.subclasses?.find(s => s.name === subclassName)
    // Look for domainSpells, expandedSpells, or similar
    const spellList = subclass?.domainSpells || subclass?.expandedSpells || subclass?.patronSpells || {}
    return spellList[level] || []
  }

  // Determine if this class needs the spells step
  const needsSpellsStep = () => {
    if (!selectedClassOption) return false
    const choices = activeChoices
    return choices.newCantrips > 0 || choices.newSpellsKnown > 0 || choices.swapFrom?.length > 0
  }

  // Check if this class is a "known" caster (picks specific spells at level-up)
  const isKnownCaster = (className) => {
    const key = className?.toLowerCase()
    return ['bard', 'ranger', 'sorcerer', 'warlock'].includes(key)
  }

  // Check if this class is a Wizard (adds spells to spellbook)
  const isWizard = (className) => className?.toLowerCase() === 'wizard'

  // Get available cantrips for a class
  const getAvailableCantrips = (className) => {
    const key = className?.toLowerCase()
    // A subclass that casts from another class's list (Eldritch Knight, Arcane Trickster, Mystic Arts).
    const classCantrips = spellsData.cantrips[{ fighter: 'wizard', rogue: 'wizard', monk: 'sorcerer' }[key] || key] || []
    const existingCantrips = JSON.parse(character.known_cantrips || '[]')
    return classCantrips.filter(c => !existingCantrips.includes(c.name) && !selectedNewCantrips.includes(c.name))
  }

  // Get available spells for a class at specific levels
  const getAvailableSpells = (className) => {
    const key = className?.toLowerCase()
    const existingSpells = [...JSON.parse(character.known_spells || '[]'), ...JSON.parse(character.prepared_spells || '[]')]
    const swappedOut = swapSpell?.old
    const available = []
    const ordinals = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th']

    if (serverSpellList) {
      for (const spell of serverSpellList) {
        const isKnown = existingSpells.includes(spell.name) && spell.name !== swappedOut
        if (!isKnown && !selectedNewSpells.includes(spell.name) && !savantPicks.some(s => s.toLowerCase() === spell.name.toLowerCase())) {
          available.push({ ...spell, level: ordinals[spell.level - 1] || `${spell.level}th` })
        }
      }
      return available
    }

    // Fallback while the server list loads: max spell level from classes.json
    const classInfo = classesData[key]
    const spellcasting = classInfo?.spellcasting
    if (!spellcasting) return []

    const newClassLevel = selectedClassOption?.newLevel || 1

    // Get max spell level from slot progression
    let maxSpellLevel = 0
    const slotsByLevel = spellcasting.spellSlotsByLevel
    if (slotsByLevel) {
      const slotsAtLevel = slotsByLevel[newClassLevel]
      if (slotsAtLevel) {
        for (let i = slotsAtLevel.length - 1; i >= 0; i--) {
          if (slotsAtLevel[i] > 0) {
            maxSpellLevel = i + 1
            break
          }
        }
      }
    }

    // Warlock pact magic: slot level = ceil(classLevel / 2), max 5
    if (key === 'warlock') {
      maxSpellLevel = Math.min(5, Math.ceil(newClassLevel / 2))
    }

    const levelLabels = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th']
    for (let i = 0; i < maxSpellLevel; i++) {
      const levelKey = levelLabels[i]
      const levelSpells = spellsData.spells[levelKey] || []
      const classSpells = levelSpells.filter(s => s.classes.includes(key))
      classSpells.forEach(spell => {
        const isKnown = existingSpells.includes(spell.name) && spell.name !== swappedOut
        const isSelected = selectedNewSpells.includes(spell.name)
        if (!isKnown && !isSelected) {
          available.push({ ...spell, level: levelKey })
        }
      })
    }

    return available
  }

  // A subclass taken on this level can bring cantrips the class alone does not.
  const activeChoices = selectedClassOption
    ? { ...selectedClassOption.choices, ...(selectedClassOption.choices?.needsSubclass && subclassView ? { newCantrips: subclassView.newCantrips, newSpellsKnown: Math.max(selectedClassOption.choices.newSpellsKnown || 0, subclassView.newSpells || 0) } : {}) }
    : {}

  const handleClassSelect = (classOption) => {
    setSelectedClassOption(classOption)
    setStep('choices')
  }

  const handleProceedFromChoices = () => {
    if (needsSpellsStep()) {
      setStep('spells')
    } else {
      setStep('review')
    }
  }

  const handleProceedToReview = () => {
    setStep('review')
  }

  const handleBackToChoices = () => {
    setStep('choices')
  }

  const handleBackToSpells = () => {
    setStep('spells')
  }

  const handleBackToClassSelection = () => {
    dropDraft(character)
    setResumed(false)
    setStep('class-selection')
    setSelectedClassOption(null)
  }

  // Calculate what the final stats will be
  const calculateFinalStats = () => {
    const activeHpGain = selectedClassOption?.hpGain || {}
    let hpGain = hpRoll === null ? 0 : Math.max(1, hpRoll + (activeHpGain.conMod || 0))

    // A higher Constitution counts for every level, whether the increase or a feat raised it.
    const takingFeat = asiOrFeat === 'feat'
    const conIncrease = !activeChoices.needsASI ? 0 : takingFeat ? (selectedFeatAbility === 'con' ? 1 : 0) : (asiDistribution.con || 0)
    if (conIncrease > 0) {
      const newConMod = Math.floor(((currentAbilityScores.con || 10) + conIncrease - 10) / 2)
      const oldConMod = Math.floor(((currentAbilityScores.con || 10) - 10) / 2)
      if (newConMod > oldConMod) {
        hpGain += (newConMod - oldConMod) * (levelUpInfo?.newLevel || 1)
      }
    }

    const newAbilityScores = { ...currentAbilityScores }
    for (const [ability, increase] of Object.entries(asiDistribution)) {
      if (increase > 0) {
        newAbilityScores[ability] = (newAbilityScores[ability] || 10) + increase
      }
    }

    return {
      hpGain,
      newMaxHp: character.max_hp + hpGain,
      newAbilityScores,
      asiChanges: Object.entries(asiDistribution).filter(([_, v]) => v > 0)
    }
  }

  const handleSubmit = async () => {
    if (!levelUpInfo || !selectedClassOption) return

    setSubmitting(true)
    setError(null)

    try {
      const body = {
        selectedClass: selectedClassOption.class,
        rollValue: hpRoll
      }
      if (fightingStyle) body.fightingStyle = fightingStyle

      if (activeChoices.needsASI) {
        if (asiOrFeat === 'feat' && selectedFeatKey) {
          const feat = featsData[selectedFeatKey]
          body.asiChoice = {
            type: 'feat',
            feat: selectedFeatKey,
            featName: feat?.name || selectedFeatKey,
            featAbilityChoice: selectedFeatAbility || null,
            ...(asked.asked.length ? { featChoices } : {})
          }
        } else {
          const increases = {}
          for (const [ability, value] of Object.entries(asiDistribution)) {
            if (value > 0) {
              increases[ability] = value
            }
          }
          body.asiChoice = { type: 'asi', increases }
        }
      }

      const exchanged = Object.entries(featSwaps).filter(([, s]) => s?.from && s?.to).map(([feat, s]) => ({ feat, from: s.from, to: s.to }))
      if (exchanged.length) body.swapFeatSpells = exchanged

      if (activeChoices.needsSubclass && selectedSubclass) {
        body.subclass = selectedSubclass
        if (subclassStory.trim()) body.subclassStory = subclassStory.trim()
      }
      const answers = subclassBody(subclassView, subclassAnswers)
      if (Object.keys(answers).length) body.subclass_choices = answers
      if (asksForVestige(subclassView)) {
        body.vestigeName = vestige.name.trim()
        body.vestigeAppearance = vestige.appearance.trim()
      }
      if (savantPicks.length) body.savantSpells = savantPicks

      // class-audit gap 5: the new infusion plans.
      if (activeChoices.newPlans > 0 && planPicks.length > 0) {
        body.newPlans = planPicks.map(p => ({ plan: p.plan, ...(p.detail ? { detail: p.detail } : {}) }))
      }

      // class-audit item 2: warlock invocations (new picks + one optional swap).
      const isWarlockLevel = String(selectedClassOption.class || '').toLowerCase() === 'warlock'
      if (isWarlockLevel && invocationPicks.length > 0) {
        body.newInvocations = invocationPicks.map(p => ({ key: p.key, ...(p.choice ? { choice: p.choice } : {}) }))
      }
      if (isWarlockLevel && invocationReplacement && invocationReplacement.to) {
        const from = invocationCatalog?.held?.[invocationReplacement.fromIndex]
        if (from) {
          body.replaceInvocation = {
            from: { key: from.key, ...(from.choice ? { choice: from.choice } : {}) },
            to: { key: invocationReplacement.to, ...(invocationReplacement.toChoice ? { choice: invocationReplacement.toChoice } : {}) },
          }
        }
      }

      // Progression (Phase 5): include ancestry feat pick when an L3/L7/L13/L18 tier crossed
      if (levelUpInfo?.progression?.ancestry_feat_tier && selectedAncestryFeatId) {
        body.ancestryFeatId = selectedAncestryFeatId
      }

      // Spell selections
      if (selectedNewCantrips.length > 0) {
        body.newCantrips = selectedNewCantrips
      }
      if (selectedNewSpells.length > 0) {
        body.newSpells = selectedNewSpells
      } else if (startEmptyBook && selectedClassOption.type === 'multiclass' && isWizard(selectedClassOption.class)) {
        // V3 (2026-11-08): an empty multiclass seed is allowed —
        // the wizard starts with an empty book and copies spells in
        // from found spellbooks in play. Sent as an explicit [],
        // which the server accepts; an absent key would be the same
        // shape, but explicit says what the player chose.
        body.newSpells = []
      }
      if (swapSpell && swapSpell.old && swapSpell.new) {
        body.swapSpell = swapSpell
        // Include the swap-in spell in newSpells if not already there
        if (!body.newSpells) body.newSpells = []
        if (!body.newSpells.includes(swapSpell.new)) {
          body.newSpells.push(swapSpell.new)
        }
      }

      const response = await fetch(`/api/character/level-up/${character.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to level up')
      }

      const data = await response.json()
      dropDraft(character)
      onLevelUp(data.character, data.levelUpSummary)
    } catch (err) {
      setError(err.message)
      setStep('choices') // Go back to choices if there's an error
    } finally {
      setSubmitting(false)
    }
  }

  const getClassDisplay = () => {
    if (levelUpInfo?.classLevels && levelUpInfo.classLevels.length > 1) {
      return levelUpInfo.classLevels.map(c => `${c.class} ${c.level}`).join(' / ')
    }
    return `${character.class} ${character.level}`
  }

  if (loading) {
    return (
      <div className="level-up-page">
        <div className="level-up-loading">
          <p className="said quiet">Gathering what this level holds…</p>
        </div>
      </div>
    )
  }

  if (error && !levelUpInfo) {
    return (
      <div className="level-up-page">
        <div className="level-up-header">
          <button className="button button-secondary" onClick={onBack}>
            ← Back to Character
          </button>
          <h1>Cannot Level Up</h1>
        </div>
        <div className="level-up-error">
          <p>{error}</p>
        </div>
      </div>
    )
  }

  const existingClassOptions = levelUpInfo?.classOptions?.filter(o => o.type === 'existing') || []
  const allMulticlassOptions = getAllMulticlassOptions()
  // Gray-out (2026-11-08, MVP scope): deferred classes stay listed
  // but disabled on this PC surface only — same pattern as the
  // deferred subclasses below. A disabled card has no hover title
  // in most browsers, so the note rides the line under the grid.
  const deferredMulticlassOptions = allMulticlassOptions.filter(o => o.pcCreatable === false)
  // Gray-out (2026-11-08, MVP scope): subclasses flagged pcCreatable: false
  // in classes.json stay listed but disabled on this PC surface only.
  // CompanionEditor reads the same list and ignores the flag, so the
  // companion surface stays open. A disabled <option> has no hover
  // title in most browsers, so the note rides the line under the select.
  const deferredSubclassOptions = selectedClassOption
    ? getSubclassOptions(selectedClassOption.class).filter(s => s.pcCreatable === false)
    : []
  const activeHpGain = selectedClassOption?.hpGain || {}
  const activeNewFeatures = selectedClassOption?.newFeatures || []
  // Every decision this level asks for, and which are made ("2 of 3 chosen").
  const feat = featsData[selectedFeatKey]
  const featPicksReady = !asked.loading && !asked.failed && picksMade(asked.asked, featChoices)
  const decisions = selectedClassOption ? [
    ['Hit points', hpRoll !== null],
    activeChoices.fightingStyles?.length > 0 && ['Fighting Style', !!fightingStyle],
    activeChoices.needsSubclass && ['Subclass', !!selectedSubclass && !!subclassStory.trim()],
    subclassView?.choices?.length > 0 && [subclassView.name, subclassAnswered(subclassView, subclassAnswers, vestige) && subclassView.choices.every(q => picksOf(q, subclassAnswers).length >= q.count)],
    subclassView?.savant && [`${subclassView.savant.school} Savant`, savantPicks.length >= subclassView.savant.count],
    activeChoices.needsASI && ['Ability scores or a feat', asiOrFeat === 'asi' ? asiPoints === 0 : !!feat && (!feat.abilityIncrease || !!selectedFeatAbility) && featPicksReady],
    levelUpInfo?.progression?.ancestry_feat_tier && ['Ancestry feat', !!selectedAncestryFeatId],
    activeChoices.newInvocations > 0 && ['Invocations', invocationPicks.length >= activeChoices.newInvocations],
    activeChoices.newPlans > 0 && ['Plans', planPicks.length >= activeChoices.newPlans],
    activeChoices.newCantrips > 0 && ['Cantrips', selectedNewCantrips.length >= activeChoices.newCantrips],
    activeChoices.newSpellsKnown > 0 && ['Spells', startEmptyBook || selectedNewSpells.length >= activeChoices.newSpellsKnown],
  ].filter(Boolean) : []
  const open = decisions.filter(([, done]) => !done).map(([name]) => name)
  const finishLater = (
    <div className="finish-later">
      <span className="said quiet">Leave now and this level waits here. Nothing you've chosen is lost.</span>
      <button type="button" className="tbtn ghost" onClick={onBack}>Finish later</button>
    </div>
  )

  return (
    <div className="level-up-page">
      {/* Header */}
      <div className="level-up-header">
        <button className="button button-secondary" onClick={onBack}>
          ← Back to Character
        </button>
        <div className="level-up-title">
          <div className="lab">{character.nickname || character.name} · {getClassDisplay()}</div>
          <h1>Level {levelUpInfo?.newLevel}</h1>
          {decisions.length > 0 && (
            <p className="chosen">
              <b>{decisions.length - open.length} of {decisions.length} chosen</b>
              {open.length > 0 && <span className="quiet"> · still open: {open.join(', ')}</span>}
            </p>
          )}
          {resumed && (
            <p className="quiet">Your earlier choices are still here. <button type="button" className="shell-link" onClick={startOver}>Start over</button></p>
          )}
        </div>
        <div className="level-up-progress">
          <div className={`progress-step ${step === 'class-selection' ? 'active' : ''} ${step !== 'class-selection' ? 'completed' : ''}`}>
            1. Class
          </div>
          <div className={`progress-step ${step === 'choices' ? 'active' : ''} ${['spells', 'review'].includes(step) ? 'completed' : ''}`}>
            2. Choices
          </div>
          {needsSpellsStep() && (
            <div className={`progress-step ${step === 'spells' ? 'active' : ''} ${step === 'review' ? 'completed' : ''}`}>
              3. Spells
            </div>
          )}
          <div className={`progress-step ${step === 'review' ? 'active' : ''}`}>
            {needsSpellsStep() ? '4' : '3'}. Review
          </div>
        </div>
      </div>

      {error && (
        <div className="level-up-error-banner">
          {error}
        </div>
      )}

      <div className="level-up-content">
        {/* Step 1: Class Selection */}
        {step === 'class-selection' && (
          <div className="level-up-step">
            <h2>Choose a Class to Level Up</h2>
            <p className="step-description">
              Continue with your current class, or multiclass into a new one.
            </p>

            {/* Existing Classes */}
            <div className="class-section">
              <h3>Continue Current Class{existingClassOptions.length > 1 ? 'es' : ''}</h3>
              <div className="class-options">
                {existingClassOptions.map((option, idx) => {
                  // Get subclass features for preview
                  const subclassFeatures = option.subclass
                    ? getSubclassFeatures(option.class, option.subclass, option.newLevel)
                    : []
                  const subclassSpells = option.subclass
                    ? getSubclassSpells(option.class, option.subclass, option.newLevel)
                    : []

                  const allFeatureNames = [
                    ...option.newFeatures,
                    ...subclassFeatures.map(f => f.name)
                  ]

                  return (
                    <div
                      key={idx}
                      className="class-option existing"
                      onClick={() => handleClassSelect(option)}
                    >
                      <div className="class-option-header">
                        <span className="class-name">{option.class}</span>
                        <span className="class-level">Level {option.currentLevel} → {option.newLevel}</span>
                      </div>
                      {option.subclass && (
                        <span className="class-subclass">{option.subclass}</span>
                      )}
                      <div className="class-option-info">
                        <span className="hp-gain">d{option.hpGain.hitDie} hit die</span>
                        {allFeatureNames.length > 0 && (
                          <span className="features-preview">
                            New: {allFeatureNames.slice(0, 2).join(', ')}
                            {allFeatureNames.length > 2 && '...'}
                          </span>
                        )}
                        {subclassSpells.length > 0 && (
                          <span className="features-preview" style={{ color: 'var(--good)' }}>
                            Spells: {subclassSpells.slice(0, 2).join(', ')}
                            {subclassSpells.length > 2 && '...'}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Multiclass Options */}
            <div className="class-section">
              <h3>Multiclass into New Class</h3>
              <p className="section-note">
                A new class starts at level 1. It asks for the ability scores shown, there and in the class you have, and for something in your story that leads to it: someone who taught you, something you have practiced, or something you lived through.
              </p>
              <div className="class-options multiclass-grid">
                {allMulticlassOptions.map((option, idx) => (
                  <div
                    key={idx}
                    className={`class-option multiclass${option.pcCreatable === false || option.gaps?.length ? ' deferred' : ''}${asking?.class === option.class ? ' selected' : ''}`}
                    aria-disabled={option.pcCreatable === false || !!option.gaps?.length}
                    onClick={option.pcCreatable === false ? undefined : () => { if (canBegin(option)) handleClassSelect(option); else { setAsking(option); setWhy(option.basis?.words || ''); setAnswer(null) } }}
                    title={option.class.toLowerCase() === 'wizard'
                      ? `Begin a wizard’s spellbook. Next, choose ${option.choices.newSpellsKnown} first-level Wizard spells, the number a 1st-level wizard’s book holds, or begin with it empty and copy in spells from spellbooks you come across.`
                      : undefined}
                  >
                    <span className="class-name">{option.displayName || option.class}</span>
                    <span className="class-hit-die">d{option.hpGain.hitDie} hit die</span>
                    {option.needs && <span className="hp-gain">Needs {option.needs}</span>}
                    {option.basis?.state === 'waiting' && <span className="hp-gain">Waiting for its moment</span>}
                  </div>
                ))}
              </div>
              {asking && (
                <div className="class-asking">
                  <h3>{asking.displayName}</h3>
                  {asking.gaps?.length > 0 ? <p>{asking.whyNot}</p> : (
                    <>
                      <label htmlFor="why-class">What in {character.nickname || character.name}&rsquo;s story leads here?</label>
                      <textarea id="why-class" rows={3} value={why} disabled={thinking} onChange={(e) => setWhy(e.target.value)} />
                      {thinking && <p className="said quiet" role="status">Your Dungeon Master is thinking&hellip;</p>}
                      {answer && <p role="status">{answer}</p>}
                      <button type="button" className="tbtn" disabled={thinking || why.trim().length < 8} onClick={() => askWhy(asking)}>Tell your Dungeon Master</button>
                    </>
                  )}
                  <button type="button" className="tbtn ghost" disabled={thinking} onClick={() => setAsking(null)}>Never mind</button>
                </div>
              )}
              {deferredMulticlassOptions.length > 0 && (
                <p className="section-note">
                  {deferredMulticlassOptions.map(o => o.displayName || o.class).join(', ')} — {deferredMulticlassOptions[0].pcCreatableNote || 'Not yet open to players'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Step 2: Level Up Choices */}
        {step === 'choices' && selectedClassOption && (
          <div className="level-up-step">
            <button className="back-link" onClick={handleBackToClassSelection}>
              ← Back to class selection
            </button>

            <div className="selected-class-banner" data-type={selectedClassOption.type}>
              <span className="banner-label">
                {selectedClassOption.type === 'multiclass' ? 'Multiclassing into' : 'Continuing as'}
              </span>
              <span className="banner-class">{selectedClassOption.class}</span>
              <span className="banner-level">
                Level {selectedClassOption.currentLevel} → {selectedClassOption.newLevel}
              </span>
            </div>

            {/* New Features */}
            {(() => {
              const subclass = selectedClassOption?.subclass || selectedSubclass
              const newLevel = selectedClassOption?.newLevel
              const className = selectedClassOption?.class

              const subclassFeatures = subclass
                ? getSubclassFeatures(className, subclass, newLevel)
                : []
              const subclassSpells = subclass
                ? getSubclassSpells(className, subclass, newLevel)
                : []

              const hasAnyFeatures = activeNewFeatures.length > 0 || subclassFeatures.length > 0 || subclassSpells.length > 0

              if (!hasAnyFeatures) return null

              return (
                <section className="choice-section features-section">
                  <h3>New Features at Level {newLevel}</h3>

                  {/* Base Class Features */}
                  {activeNewFeatures.length > 0 && (
                    <div style={{ marginBottom: '1rem' }}>
                      <h4 style={{ color: 'var(--magic)', marginBottom: '0.5rem', fontSize: '0.95rem' }}>
                        {className} Features
                      </h4>
                      <ul className="features-list">
                        {activeNewFeatures.map((feature, idx) => (
                          <li key={idx}>{feature}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Subclass Features */}
                  {subclassFeatures.length > 0 && (
                    <div style={{ marginBottom: '1rem' }}>
                      <h4 style={{ color: 'var(--magic)', marginBottom: '0.5rem', fontSize: '0.95rem' }}>
                        {subclass} Features
                      </h4>
                      <ul className="features-list" style={{ paddingLeft: '1.25rem' }}>
                        {subclassFeatures.map((feature, idx) => (
                          <li key={idx} style={{ marginBottom: '0.5rem' }}>
                            <strong>{feature.name}</strong>
                            {feature.description && (
                              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--muted)' }}>
                                {feature.description.length > 200
                                  ? feature.description.substring(0, 200) + '...'
                                  : feature.description}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Subclass Spells (Domain Spells, etc.) */}
                  {subclassSpells.length > 0 && (
                    <div>
                      <h4 style={{ color: 'var(--good)', marginBottom: '0.5rem', fontSize: '0.95rem' }}>
                        {subclass} Spells (Always Prepared)
                      </h4>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                        {subclassSpells.map((spell, idx) => (
                          <span key={idx} style={{
                            background: 'var(--sel)',
                            padding: '0.25rem 0.75rem',
                            borderRadius: '4px',
                            fontSize: '0.9rem'
                          }}>
                            {spell}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )
            })()}

            {/* Proficiency Bonus Increase */}
            {levelUpInfo.proficiencyBonus.increased && (
              <section className="choice-section proficiency-section">
                <h3>Proficiency Bonus Increased!</h3>
                <p>
                  Your proficiency bonus increases from +{levelUpInfo.proficiencyBonus.current} to +{levelUpInfo.proficiencyBonus.new}
                </p>
              </section>
            )}

            {/* Subclass Selection */}
            {activeChoices.needsSubclass && (
              <section className="choice-section subclass-section">
                <h3>Choose Your Subclass</h3>
                <p>
                  At level {selectedClassOption.subclassLevel}, {selectedClassOption.class}s choose their specialization.
                </p>
                <select
                  value={selectedSubclass}
                  onChange={(e) => { setSelectedSubclass(e.target.value); setSubclassAnswers({}); setSavantPicks([]); setSelectedNewCantrips([]); setSelectedNewSpells([]) }}
                  className="subclass-select"
                >
                  <option value="">Select a subclass...</option>
                  {getSubclassOptions(selectedClassOption.class).map(subclass => (
                    <option key={subclass.name} value={subclass.name} disabled={subclass.pcCreatable === false}>
                      {subclass.name}
                    </option>
                  ))}
                </select>
                {deferredSubclassOptions.length > 0 && (
                  <p className="subclass-note">
                    {deferredSubclassOptions.map(s => s.name).join(' and ')} — {deferredSubclassOptions[0].pcCreatableNote || 'Not yet open to players'}
                  </p>
                )}
                {selectedSubclass && (
                  <p className="subclass-description">
                    {getSubclassOptions(selectedClassOption.class).find(s => s.name === selectedSubclass)?.description}
                  </p>
                )}
                {selectedSubclass && (
                  <div className="class-asking">
                    <label htmlFor="subclass-story">What in {character.nickname || character.name}&rsquo;s story made them this? It is yours to say.</label>
                    <textarea id="subclass-story" rows={3} maxLength={600} value={subclassStory} onChange={(e) => setSubclassStory(e.target.value)} />
                  </div>
                )}
              </section>
            )}

            <SubclassLevelChoices key={subclassView?.name || 'none'} view={subclassView} answers={subclassAnswers} setAnswers={setSubclassAnswers}
              vestige={vestige} setVestige={setVestige} savantPicks={savantPicks} setSavantPicks={setSavantPicks} alsoTaking={selectedNewSpells} />

            {activeChoices.fightingStyles?.length > 0 && (
              <section className="choice-section">
                <h3>Fighting Style</h3>
                <select className="subclass-select" aria-label="Fighting Style" value={fightingStyle} onChange={(e) => setFightingStyle(e.target.value)}>
                  <option value="">Select a style...</option>
                  {activeChoices.fightingStyles.map(f => <option key={f.key} value={f.key}>{f.name}</option>)}
                </select>
                {fightingStyle && <p className="subclass-description">{featsData[fightingStyle]?.description}</p>}
              </section>
            )}

            {/* Hit points: the player's own die, once. The number typed is the number. */}
            <section className="choice-section hp-section">
              <h3>Hit Points</h3>
              <p>
                {activeHpGain.rolled ? 'You rolled for this level already, and that stands.' : `Roll your own d${activeHpGain.hitDie}, once, and enter what it shows.`}
                <span className="con-mod">CON modifier: {getModifier(currentAbilityScores.con)}</span>
              </p>
              <div className="roll-row">
                <label>What your d{activeHpGain.hitDie} showed
                  <input type="number" inputMode="numeric" min={1} max={activeHpGain.hitDie} value={hpTyped} disabled={!!activeHpGain.rolled} onChange={(e) => typeHitDie(e.target.value)} />
                </label>
                {hpRoll !== null && <span className="hp-option-value rolled">You rolled {hpRoll}: +{Math.max(1, hpRoll + activeHpGain.conMod)} HP</span>}
              </div>
              <p className="current-hp">Current HP: {character.current_hp}/{character.max_hp}</p>
            </section>

            {/* class-audit item 2: Warlock Eldritch Invocations */}
            {String(selectedClassOption.class || '').toLowerCase() === 'warlock' && (activeChoices.newInvocations > 0 || activeChoices.canReplaceInvocation) && (
              <InvocationPicker
                characterId={character.id}
                level={selectedClassOption.newLevel}
                due={activeChoices.newInvocations || 0}
                canReplace={!!activeChoices.canReplaceInvocation}
                picks={invocationPicks}
                setPicks={setInvocationPicks}
                replacement={invocationReplacement}
                setReplacement={setInvocationReplacement}
                catalog={invocationCatalog}
                setCatalog={setInvocationCatalog}
              />
            )}

            {/* class-audit gap 5: Artificer infusion plans */}
            {activeChoices.newPlans > 0 && (
              <ArtificerPlanPicker
                characterId={character.id}
                level={selectedClassOption.newLevel}
                due={activeChoices.newPlans}
                picks={planPicks}
                setPicks={setPlanPicks}
                catalog={planCatalog}
                setCatalog={setPlanCatalog}
              />
            )}

            {/* ASI or Feat choice */}
            {activeChoices.needsASI && (
              <section className="choice-section asi-section">
                <h3>Ability Score Improvement or Feat</h3>
                <p>At this level, choose either to increase your ability scores by 2 points total, or to take a feat instead.</p>

                {/* Toggle between ASI and Feat */}
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                  <button
                    type="button"
                    onClick={() => setAsiOrFeat('asi')}
                    style={{
                      flex: 1,
                      padding: '0.75rem',
                      borderRadius: '6px',
                      border: asiOrFeat === 'asi' ? '2px solid var(--gold)' : '1px solid var(--line)',
                      background: asiOrFeat === 'asi' ? 'var(--sel)' : 'var(--panel)',
                      color: asiOrFeat === 'asi' ? 'var(--gold)' : 'var(--ink)',
                      cursor: 'pointer',
                      fontWeight: asiOrFeat === 'asi' ? 'bold' : 'normal'
                    }}
                  >
                    Increase Ability Scores (+2 total)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAsiOrFeat('feat')}
                    style={{
                      flex: 1,
                      padding: '0.75rem',
                      borderRadius: '6px',
                      border: asiOrFeat === 'feat' ? '2px solid var(--gold)' : '1px solid var(--line)',
                      background: asiOrFeat === 'feat' ? 'var(--sel)' : 'var(--panel)',
                      color: asiOrFeat === 'feat' ? 'var(--gold)' : 'var(--ink)',
                      cursor: 'pointer',
                      fontWeight: asiOrFeat === 'feat' ? 'bold' : 'normal'
                    }}
                  >
                    Take a Feat
                  </button>
                </div>

                {asiOrFeat === 'asi' ? (
                  <>
                    <div className="asi-points-remaining" data-complete={asiPoints === 0}>
                      Points remaining: {asiPoints}
                    </div>

                    <div className="asi-grid">
                      {['str', 'dex', 'con', 'int', 'wis', 'cha'].map(ability => {
                        const currentScore = currentAbilityScores[ability] || 10
                        const increase = asiDistribution[ability]
                        const newScore = currentScore + increase

                        return (
                          <div key={ability} className="asi-ability">
                            <div className="asi-ability-name">{ability.toUpperCase()}</div>
                            <div className={`asi-ability-score ${increase > 0 ? 'increased' : ''}`}>
                              {newScore}
                              {increase > 0 && <span className="increase-badge">+{increase}</span>}
                            </div>
                            <div className="asi-ability-mod">{getModifier(newScore)}</div>
                            <div className="asi-controls">
                              <button
                                onClick={() => handleAsiChange(ability, -1)}
                                disabled={increase <= 0}
                                className="asi-button decrease"
                              >
                                -
                              </button>
                              <button
                                onClick={() => handleAsiChange(ability, 1)}
                                disabled={asiPoints <= 0 || increase >= 2}
                                className="asi-button increase"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', marginBottom: '0.3rem', fontSize: '0.9rem', color: 'var(--ink)' }}>
                        Choose a feat:
                      </label>
                      <select
                        value={selectedFeatKey}
                        onChange={e => {
                          setSelectedFeatKey(e.target.value)
                          setFeatChoices({})
                          // A fixed +1 (Actor: Cha) needs no choice — preselect it.
                          const opts = featAbilityOptions(featsData[e.target.value], featPickCtx)
                          setSelectedFeatAbility(opts.length === 1 ? opts[0] : '')
                        }}
                        style={{
                          width: '100%', padding: '0.5rem',
                          background: 'var(--panel)',
                          border: '1px solid var(--line)',
                          borderRadius: '4px', color: 'var(--ink)'
                        }}
                      >
                        <option value="">Select a feat...</option>
                        {/* The Ability Score Improvement feat IS the ASI toggle above, so it is not repeated here. */}
                        {Object.entries(featsData).filter(([key]) => key !== 'ability_score_improvement').map(([key, f]) => {
                          const blocked = featPickBlockReason(key, f, featPickCtx)
                          return (
                            <option key={key} value={key} disabled={!!blocked}>
                              {f.name}{f.category ? ` — ${f.category}` : ''}{blocked ? ` (${blocked})` : ''}
                            </option>
                          )
                        })}
                      </select>
                    </div>

                    {selectedFeatKey && featsData[selectedFeatKey] && (
                      <div style={{
                        padding: '0.75rem', background: 'var(--sel)',
                        border: '1px solid var(--line)', borderRadius: '4px'
                      }}>
                        <div style={{ fontWeight: 'bold', color: 'var(--gold)', marginBottom: '0.3rem' }}>
                          {featsData[selectedFeatKey].name}
                        </div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--ink)', marginBottom: '0.5rem', lineHeight: 1.5 }}>
                          {featsData[selectedFeatKey].description}
                        </div>
                        {featsData[selectedFeatKey].prerequisites && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--gold)' }}>
                            <strong>Prerequisite:</strong> {featsData[selectedFeatKey].prerequisites}
                          </div>
                        )}
                        {featsData[selectedFeatKey].benefits && (
                          <ul style={{ fontSize: '0.82rem', color: 'var(--ink)', marginTop: '0.4rem', paddingLeft: '1.2rem' }}>
                            {featsData[selectedFeatKey].benefits.map((b, i) => (
                              <li key={i} style={{ marginBottom: '0.2rem' }}>{b}</li>
                            ))}
                          </ul>
                        )}
                        {featsData[selectedFeatKey].abilityIncrease && (
                          <div style={{ marginTop: '0.75rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.3rem', fontSize: '0.85rem', color: 'var(--gold)' }}>
                              This feat grants +1 to one ability. Choose:
                            </label>
                            <select
                              value={selectedFeatAbility}
                              onChange={e => setSelectedFeatAbility(e.target.value)}
                              style={{
                                padding: '0.4rem', background: 'var(--panel)',
                                border: '1px solid var(--line)',
                                borderRadius: '4px', color: 'var(--ink)'
                              }}
                            >
                              <option value="">Select ability...</option>
                              {featAbilityOptions(featsData[selectedFeatKey], featPickCtx).map(ab => (
                                <option key={ab} value={ab}>{ab.toUpperCase()}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        <FeatChoicePicker {...asked} value={featChoices} onChange={setFeatChoices} />
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {(levelUpInfo?.featSwaps || []).map(f => {
              const swap = featSwaps[f.feat] || {}
              const set = (patch) => setFeatSwaps(s => ({ ...s, [f.feat]: { ...swap, ...patch } }))
              const options = f.picks.find(p => p.from === swap.from)?.options || []
              return (
                <section key={f.feat} className="choice-section">
                  <h3>{f.name}</h3>
                  <p>You may exchange one of this feat&apos;s spells on gaining a level, or keep them as they are.</p>
                  <label>
                    Let go of{' '}
                    <select value={swap.from || ''} onChange={e => set({ from: e.target.value, to: '' })}>
                      <option value="">nothing</option>
                      {f.picks.map(p => <option key={p.from} value={p.from}>{p.from}</option>)}
                    </select>
                  </label>
                  {swap.from && (
                    <label>
                      {' '}and take{' '}
                      <select value={swap.to || ''} onChange={e => set({ to: e.target.value })}>
                        <option value="">Choose…</option>
                        {options.map(o => <option key={o.value} value={o.value}>{o.name}</option>)}
                      </select>
                    </label>
                  )}
                </section>
              )
            })}

            {/* Progression: Theme tier unlock (auto — no choice) */}
            {levelUpInfo?.progression?.theme_tier_unlock && (
              <section className="choice-section" style={{
                border: '1px solid var(--line)',
                background: 'var(--sel)',
                borderRadius: '6px',
                padding: '1rem'
              }}>
                <h3 style={{ color: 'var(--magic)' }}>
                  Theme Tier Unlock — L{levelUpInfo.progression.theme_tier_unlock.tier}
                </h3>
                <p style={{ fontSize: '0.9rem', opacity: 0.9, marginBottom: '0.5rem' }}>
                  Your <strong>{levelUpInfo.progression.theme_tier_unlock.theme_name}</strong> theme
                  awakens to a new tier. This ability will be granted automatically when you complete this level-up.
                </p>
                <div style={{
                  padding: '0.75rem',
                  background: 'var(--sel)',
                  border: '1px solid var(--line)',
                  borderRadius: '4px'
                }}>
                  <div style={{ fontWeight: 'bold', color: 'var(--magic)', marginBottom: '0.3rem' }}>
                    {levelUpInfo.progression.theme_tier_unlock.ability_name}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--ink)', lineHeight: 1.5 }}>
                    {levelUpInfo.progression.theme_tier_unlock.ability_description}
                  </div>
                  {levelUpInfo.progression.theme_tier_unlock.flavor_text && (
                    <div style={{
                      fontSize: '0.8rem', color: 'var(--magic)', marginTop: '0.5rem',
                      fontStyle: 'italic'
                    }}>
                      {levelUpInfo.progression.theme_tier_unlock.flavor_text}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Progression: Ancestry feat choice (L3/L7/L13/L18) */}
            {levelUpInfo?.progression?.ancestry_feat_tier && (
              <section className="choice-section" style={{
                border: '1px solid var(--line)',
                background: 'var(--sel)',
                borderRadius: '6px',
                padding: '1rem'
              }}>
                <h3 style={{ color: 'var(--magic)' }}>
                  Ancestry Feat — L{levelUpInfo.progression.ancestry_feat_tier.tier}
                </h3>
                <p style={{ fontSize: '0.9rem', opacity: 0.9, marginBottom: '0.75rem' }}>
                  Your heritage deepens. Choose one feat from your ancestry's tier {levelUpInfo.progression.ancestry_feat_tier.tier} options:
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {levelUpInfo.progression.ancestry_feat_tier.options.map(opt => {
                    const isSelected = selectedAncestryFeatId === opt.id
                    return (
                      <div
                        key={opt.id}
                        onClick={() => setSelectedAncestryFeatId(opt.id)}
                        style={{
                          padding: '0.75rem',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          border: isSelected
                            ? '2px solid var(--magic)'
                            : '1px solid var(--line)',
                          background: isSelected
                            ? 'var(--sel)'
                            : 'var(--panel)'
                        }}
                      >
                        <div style={{
                          fontWeight: 'bold',
                          color: isSelected ? 'var(--magic)' : 'var(--ink)',
                          marginBottom: '0.25rem'
                        }}>
                          {opt.feat_name}
                        </div>
                        <div style={{ fontSize: '0.85rem', opacity: 0.9, lineHeight: 1.5 }}>
                          {opt.description}
                        </div>
                        {opt.mechanics && (
                          <div style={{
                            fontSize: '0.78rem', opacity: 0.75,
                            fontStyle: 'italic', marginTop: '0.35rem'
                          }}>
                            {opt.mechanics}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>
            )}

            {/* Spells preview (details on next step) */}
            {(activeChoices.newCantrips > 0 || activeChoices.newSpellsKnown > 0) && (
              <section className="choice-section notification-section">
                <h3>Spells</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>
                  {activeChoices.newCantrips > 0 && (
                    <span>{activeChoices.newCantrips} new cantrip{activeChoices.newCantrips > 1 ? 's' : ''}</span>
                  )}
                  {activeChoices.newCantrips > 0 && activeChoices.newSpellsKnown > 0 && ' and '}
                  {activeChoices.newSpellsKnown > 0 && (
                    <span>
                      {isWizard(selectedClassOption.class)
                        ? `${activeChoices.newSpellsKnown} new spell${activeChoices.newSpellsKnown > 1 ? 's' : ''} for your spellbook`
                        : `${activeChoices.newSpellsKnown} new spell${activeChoices.newSpellsKnown > 1 ? 's' : ''} to learn`}
                    </span>
                  )}
                  {' — you\'ll choose on the next step.'}
                </p>
              </section>
            )}

            {/* Continue Button */}
            <div className="step-actions">
              <button
                className="button"
                onClick={handleProceedFromChoices}
                disabled={
                  // ASI validation: if user chose 'asi', must spend all 2 points.
                  // If user chose 'feat', must select a feat AND (if the feat needs
                  // an ability pick) have selected that ability.
                  (activeChoices.needsASI && asiOrFeat === 'asi' && asiPoints > 0) ||
                  (activeChoices.needsASI && asiOrFeat === 'feat' && !selectedFeatKey) ||
                  (activeChoices.needsASI && asiOrFeat === 'feat' && selectedFeatKey &&
                    ((featsData[selectedFeatKey]?.abilityIncrease && !selectedFeatAbility) || !featPicksReady)) ||
                  // A feat's spell let go needs the one taken in its place.
                  Object.values(featSwaps).some(s => s?.from && !s?.to) ||
                  (activeChoices.needsSubclass && (!selectedSubclass || !subclassStory.trim())) ||
                  (activeChoices.fightingStyles?.length > 0 && !fightingStyle) ||
                  !subclassAnswered(subclassView, subclassAnswers, vestige) ||
                  hpRoll === null ||
                  // Progression: ancestry feat pick required when tier crossed
                  (levelUpInfo?.progression?.ancestry_feat_tier && !selectedAncestryFeatId)
                }
              >
                {needsSpellsStep() ? 'Choose Spells →' : 'Review Level Up →'}
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Spells (conditional) */}
        {step === 'spells' && selectedClassOption && (
          <div className="level-up-step">
            <button className="back-link" onClick={handleBackToChoices}>
              ← Back to choices
            </button>

            <h2>
              {isWizard(selectedClassOption.class)
                ? 'Add Spells to Spellbook'
                : 'Learn New Spells'}
            </h2>
            <p className="step-description">
              {isWizard(selectedClassOption.class)
                ? `Through study, you add ${activeChoices.newSpellsKnown || 2} new spells to your spellbook.`
                : isKnownCaster(selectedClassOption.class)
                  ? 'Choose which spells to learn as you grow in power.'
                  : 'Select new spells for your repertoire.'}
            </p>

            {/* New Cantrips */}
            {activeChoices.newCantrips > 0 && (
              <section className="choice-section" style={{ marginBottom: '1.5rem' }}>
                <h3>New Cantrips ({selectedNewCantrips.length}/{activeChoices.newCantrips})</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                  Choose {activeChoices.newCantrips} new cantrip{activeChoices.newCantrips > 1 ? 's' : ''} to learn permanently.
                </p>

                {/* Selected cantrips */}
                {selectedNewCantrips.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    {selectedNewCantrips.map(name => (
                      <span key={name} style={{
                        background: 'var(--sel)',
                        border: '1px solid var(--line)',
                        padding: '0.3rem 0.75rem',
                        borderRadius: '4px',
                        fontSize: '0.9rem',
                        cursor: 'pointer'
                      }} onClick={() => setSelectedNewCantrips(prev => prev.filter(c => c !== name))}>
                        {name} ✕
                      </span>
                    ))}
                  </div>
                )}

                {/* Available cantrips */}
                {selectedNewCantrips.length < activeChoices.newCantrips && (
                  <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px', padding: '0.5rem' }}>
                    {getAvailableCantrips(selectedClassOption.class).map(cantrip => (
                      <div key={cantrip.name} style={{
                        padding: '0.4rem 0.6rem',
                        cursor: 'pointer',
                        borderRadius: '4px',
                        fontSize: '0.9rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                      className="spell-option-row"
                      onClick={() => setSelectedNewCantrips(prev => [...prev, cantrip.name])}>
                        <span>{cantrip.name}</span>
                        <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>{cantrip.school}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* New Spells */}
            {activeChoices.newSpellsKnown > 0 && (
              <section className="choice-section" style={{ marginBottom: '1.5rem' }}>
                <h3>
                  {isWizard(selectedClassOption.class) ? 'New Spellbook Spells' : 'New Spells Known'}
                  {' '}({selectedNewSpells.length}/{activeChoices.newSpellsKnown})
                </h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                  {isWizard(selectedClassOption.class)
                    ? `Add ${activeChoices.newSpellsKnown} spells to your spellbook from any Wizard spell level you can cast.`
                    : `Choose ${activeChoices.newSpellsKnown} new spell${activeChoices.newSpellsKnown > 1 ? 's' : ''} from the ${selectedClassOption.class} spell list.`}
                </p>

                {/* V3 (2026-11-08): a multiclass wizard may start
                    with an EMPTY spellbook — no spells picked now,
                    spells copied in later from spellbooks found in
                    play. The wizard cannot prepare wizard spells
                    until the book holds some. */}
                {isWizard(selectedClassOption.class) && selectedClassOption.type === 'multiclass' && (
                  <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', color: 'var(--ink)', fontSize: '0.9rem', marginBottom: '0.75rem', cursor: 'pointer' }} title="With an empty book, you cannot prepare wizard spells until you copy some in from spellbooks you come across.">
                    <input type="checkbox" checked={startEmptyBook} onChange={(e) => { setStartEmptyBook(e.target.checked); if (e.target.checked) setSelectedNewSpells([]) }} style={{ marginTop: '0.2rem' }} />
                    <span>Start with an empty spellbook — pick no spells now</span>
                  </label>
                )}
                {startEmptyBook && selectedClassOption.type === 'multiclass' && isWizard(selectedClassOption.class) && (
                  <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                    Starting with an empty spellbook — copy spells in from spellbooks you find in play. You cannot prepare wizard spells until the book holds some.
                  </p>
                )}

                {/* Selected spells */}
                {selectedNewSpells.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                    {selectedNewSpells.map(name => (
                      <span key={name} style={{
                        background: 'var(--sel)',
                        border: '1px solid var(--line)',
                        padding: '0.3rem 0.75rem',
                        borderRadius: '4px',
                        fontSize: '0.9rem',
                        cursor: 'pointer'
                      }} onClick={() => setSelectedNewSpells(prev => prev.filter(s => s !== name))}>
                        {name} ✕
                      </span>
                    ))}
                  </div>
                )}

                {/* Filters */}
                {!startEmptyBook && selectedNewSpells.length < activeChoices.newSpellsKnown && (
                  <>
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                      {['all', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'].map(lvl => {
                        const available = getAvailableSpells(selectedClassOption.class)
                        const count = lvl === 'all' ? available.length : available.filter(s => s.level === lvl).length
                        if (lvl !== 'all' && count === 0) return null
                        return (
                          <button key={lvl} onClick={() => setSpellFilterLevel(lvl)} style={{
                            padding: '0.25rem 0.6rem',
                            borderRadius: '4px',
                            border: spellFilterLevel === lvl ? '1px solid var(--magic)' : '1px solid var(--line)',
                            background: spellFilterLevel === lvl ? 'var(--sel)' : 'transparent',
                            color: spellFilterLevel === lvl ? 'var(--magic)' : 'var(--ink)',
                            cursor: 'pointer',
                            fontSize: '0.8rem'
                          }}>
                            {lvl === 'all' ? 'All' : lvl} ({count})
                          </button>
                        )
                      })}
                    </div>
                    <input
                      type="text"
                      placeholder="Search spells..."
                      value={spellSearchText}
                      onChange={(e) => setSpellSearchText(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.4rem 0.6rem',
                        borderRadius: '4px',
                        border: '1px solid var(--line)',
                        background: 'var(--panel)',
                        color: 'var(--ink)',
                        fontSize: '0.9rem',
                        marginBottom: '0.5rem',
                        boxSizing: 'border-box'
                      }}
                    />

                    {/* Available spells list */}
                    <div style={{ maxHeight: '300px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px', padding: '0.5rem' }}>
                      {(() => {
                        let spells = getAvailableSpells(selectedClassOption.class)
                        if (spellFilterLevel !== 'all') {
                          spells = spells.filter(s => s.level === spellFilterLevel)
                        }
                        if (spellSearchText) {
                          const search = spellSearchText.toLowerCase()
                          spells = spells.filter(s => s.name.toLowerCase().includes(search))
                        }
                        if (spells.length === 0) {
                          return <p style={{ color: 'var(--muted)', textAlign: 'center', margin: '0.5rem 0', fontSize: '0.85rem' }}>No spells available</p>
                        }
                        return spells.map(spell => (
                          <div key={spell.name} style={{
                            padding: '0.4rem 0.6rem',
                            cursor: 'pointer',
                            borderRadius: '4px',
                            fontSize: '0.9rem',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                          className="spell-option-row"
                          onClick={() => setSelectedNewSpells(prev => [...prev, spell.name])}>
                            <span>{spell.name}</span>
                            <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>{spell.level} {spell.school}</span>
                          </div>
                        ))
                      })()}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* Spell Swap (Bard, Sorcerer, Warlock, Ranger) */}
            {activeChoices.swapFrom?.length > 0 && (
              <section className="choice-section" style={{ marginBottom: '1.5rem' }}>
                <h3>Swap a Known Spell (Optional)</h3>
                <p style={{ color: 'var(--muted)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                  You may replace one spell you know with a different spell from the {selectedClassOption.class} spell list.
                </p>

                {swapSpell && swapSpell.new ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span style={{
                      background: 'var(--sel)',
                      border: '1px solid var(--line)',
                      padding: '0.3rem 0.75rem',
                      borderRadius: '4px',
                      fontSize: '0.9rem',
                      textDecoration: 'line-through'
                    }}>{swapSpell.old}</span>
                    <span style={{ color: 'var(--muted)' }}>→</span>
                    <span style={{
                      background: 'var(--sel)',
                      border: '1px solid var(--line)',
                      padding: '0.3rem 0.75rem',
                      borderRadius: '4px',
                      fontSize: '0.9rem'
                    }}>{swapSpell.new}</span>
                    <button onClick={() => { setSwapSpell(null); setShowSwapPanel(false) }} style={{
                      background: 'transparent',
                      border: '1px solid var(--line)',
                      color: 'var(--muted)',
                      padding: '0.25rem 0.5rem',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '0.8rem'
                    }}>Cancel Swap</button>
                  </div>
                ) : showSwapPanel ? (
                  <div>
                    <p style={{ color: 'var(--ink)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>Select a spell to replace:</p>
                    <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px', padding: '0.5rem', marginBottom: '0.75rem' }}>
                      {activeChoices.swapFrom.map(spellName => (
                        <div key={spellName}
                          className="spell-option-row"
                          style={{
                            padding: '0.4rem 0.6rem',
                            cursor: 'pointer',
                            borderRadius: '4px',
                            fontSize: '0.9rem'
                          }}
                          onClick={() => {
                            // Set swap old, now need to pick new
                            setSwapSpell({ old: spellName, new: null })
                          }}>
                          {spellName}
                        </div>
                      ))}
                    </div>

                    {swapSpell?.old && !swapSpell?.new && (
                      <>
                        <p style={{ color: 'var(--ink)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                          Replacing <strong style={{ color: 'var(--blood)' }}>{swapSpell.old}</strong> — choose a replacement:
                        </p>
                        <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: '6px', padding: '0.5rem' }}>
                          {getAvailableSpells(selectedClassOption.class).filter(s => s.name !== swapSpell.old).map(spell => (
                            <div key={spell.name}
                              className="spell-option-row"
                              style={{
                                padding: '0.4rem 0.6rem',
                                cursor: 'pointer',
                                borderRadius: '4px',
                                fontSize: '0.9rem',
                                display: 'flex',
                                justifyContent: 'space-between'
                              }}
                              onClick={() => setSwapSpell({ old: swapSpell.old, new: spell.name })}>
                              <span>{spell.name}</span>
                              <span style={{ color: 'var(--muted)', fontSize: '0.8rem' }}>{spell.level} {spell.school}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    <button onClick={() => { setShowSwapPanel(false); setSwapSpell(null) }} style={{
                      marginTop: '0.5rem',
                      background: 'transparent',
                      border: '1px solid var(--line)',
                      color: 'var(--muted)',
                      padding: '0.3rem 0.75rem',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '0.85rem'
                    }}>Cancel</button>
                  </div>
                ) : (
                  <button onClick={() => setShowSwapPanel(true)} style={{
                    background: 'var(--sel)',
                    border: '1px solid var(--line)',
                    color: 'var(--magic)',
                    padding: '0.4rem 1rem',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.9rem'
                  }}>Swap a Spell</button>
                )}
              </section>
            )}

            {/* Continue to Review */}
            <div className="step-actions">
              <button
                className="button"
                onClick={handleProceedToReview}
                disabled={
                  (activeChoices.newCantrips > 0 && selectedNewCantrips.length < activeChoices.newCantrips) ||
                  ((activeChoices.newSpellsKnown > 0 && selectedNewSpells.length < activeChoices.newSpellsKnown) && !startEmptyBook) ||
                  (swapSpell && !swapSpell.new)
                }
              >
                Review Level Up →
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Review */}
        {step === 'review' && selectedClassOption && (
          <div className="level-up-step">
            <button className="back-link" onClick={needsSpellsStep() ? handleBackToSpells : handleBackToChoices}>
              ← Back to {needsSpellsStep() ? 'spells' : 'choices'}
            </button>

            <h2>Review Your Level Up</h2>
            <p className="step-description">
              Confirm your choices before leveling up.
            </p>

            {(() => {
              const finalStats = calculateFinalStats()
              return (
                <div className="review-summary">
                  {/* Character Summary */}
                  <div className="review-card">
                    <h3>Character</h3>
                    <div className="review-row">
                      <span className="review-label">Name</span>
                      <span className="review-value">{character.nickname || character.name}</span>
                    </div>
                    <div className="review-row">
                      <span className="review-label">Current</span>
                      <span className="review-value">{getClassDisplay()}</span>
                    </div>
                    <div className="review-row highlight">
                      <span className="review-label">After Level Up</span>
                      <span className="review-value">
                        {selectedClassOption.type === 'multiclass'
                          ? `${getClassDisplay()} / ${selectedClassOption.class} 1`
                          : levelUpInfo.classLevels.map(c =>
                              c.class.toLowerCase() === selectedClassOption.class.toLowerCase()
                                ? `${c.class} ${c.level + 1}`
                                : `${c.class} ${c.level}`
                            ).join(' / ')
                        }
                      </span>
                    </div>
                    <div className="review-row">
                      <span className="review-label">Total Level</span>
                      <span className="review-value">{levelUpInfo.currentLevel} → {levelUpInfo.newLevel}</span>
                    </div>
                  </div>

                  {/* HP Summary */}
                  <div className="review-card">
                    <h3>Hit Points</h3>
                    <div className="review-row">
                      <span className="review-label">HP Gained</span>
                      <span className="review-value highlight-green">+{finalStats.hpGain}</span>
                    </div>
                    <div className="review-row">
                      <span className="review-label">Current HP</span>
                      <span className="review-value">{character.max_hp}</span>
                    </div>
                    <div className="review-row highlight">
                      <span className="review-label">New Max HP</span>
                      <span className="review-value">{finalStats.newMaxHp}</span>
                    </div>
                    <div className="review-row small">
                      <span className="review-label">Your d{activeHpGain.hitDie}</span>
                      <span className="review-value">{hpRoll}</span>
                    </div>
                  </div>

                  {/* ASI Summary */}
                  {activeChoices.needsASI && asiOrFeat === 'asi' && finalStats.asiChanges.length > 0 && (
                    <div className="review-card">
                      <h3>Ability Score Improvements</h3>
                      {finalStats.asiChanges.map(([ability, increase]) => (
                        <div key={ability} className="review-row">
                          <span className="review-label">{ability.toUpperCase()}</span>
                          <span className="review-value">
                            {currentAbilityScores[ability]} → {finalStats.newAbilityScores[ability]}
                            <span className="highlight-green"> (+{increase})</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Feat Summary */}
                  {activeChoices.needsASI && asiOrFeat === 'feat' && selectedFeatKey && (
                    <div className="review-card">
                      <h3>New Feat</h3>
                      <div className="review-row">
                        <span className="review-label">Feat</span>
                        <span className="review-value">{featsData[selectedFeatKey]?.name || selectedFeatKey}</span>
                      </div>
                      {selectedFeatAbility && (
                        <div className="review-row">
                          <span className="review-label">+1 Ability</span>
                          <span className="review-value">{selectedFeatAbility.toUpperCase()}</span>
                        </div>
                      )}
                      {asked.asked.map(c => (
                        <div className="review-row" key={c.id}>
                          <span className="review-label">{c.label}</span>
                          <span className="review-value">{[].concat(featChoices[c.id] || []).map(v => c.options.find(o => o.value === v)?.name || v).join(', ')}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {fightingStyle && (
                    <div className="review-card">
                      <h3>Fighting Style</h3>
                      <div className="review-row"><span className="review-label">Chosen</span><span className="review-value">{activeChoices.fightingStyles.find(f => f.key === fightingStyle)?.name}</span></div>
                    </div>
                  )}

                  {/* Subclass Summary */}
                  {selectedSubclass && (
                    <div className="review-card">
                      <h3>Subclass</h3>
                      <div className="review-row">
                        <span className="review-label">Chosen</span>
                        <span className="review-value">{selectedSubclass}</span>
                      </div>
                      <p className="said">{subclassStory}</p>
                    </div>
                  )}
                  {(Object.keys(subclassBody(subclassView, subclassAnswers)).length > 0 || savantPicks.length > 0) && (
                    <div className="review-card">
                      <h3>{subclassView.name}</h3>
                      {(subclassView.choices || []).filter(q => q.key in subclassBody(subclassView, subclassAnswers)).map(q => (
                        <div className="review-row" key={q.key}>
                          <span className="review-label">{q.label}</span>
                          <span className="review-value">{picksOf(q, subclassAnswers).join(', ')}</span>
                        </div>
                      ))}
                      {asksForVestige(subclassView) && (
                        <div className="review-row"><span className="review-label">Your vestige</span><span className="review-value">{vestige.name}</span></div>
                      )}
                      {savantPicks.length > 0 && (
                        <div className="review-row"><span className="review-label">Free in your spellbook</span><span className="review-value">{savantPicks.join(', ')}</span></div>
                      )}
                    </div>
                  )}

                  {/* class-audit item 2: the invocations being learned / swapped */}
                  {(invocationPicks.length > 0 || invocationReplacement?.to) && (
                    <div className="review-card">
                      <h3>Eldritch Invocations</h3>
                      {invocationPicks.length > 0 && (
                        <div className="review-row">
                          <span className="review-label">Learning</span>
                          <span className="review-value">{invocationPicks.map(p => {
                            const o = invocationCatalog?.options?.find(x => x.key === p.key)
                            return `${o?.name || p.key}${p.choice ? ` (${o?.choiceNames?.[p.choice] || p.choice})` : ''}`
                          }).join(', ')}</span>
                        </div>
                      )}
                      {invocationReplacement?.to && (
                        <div className="review-row">
                          <span className="review-label">Replacing</span>
                          <span className="review-value">
                            {invocationCatalog?.held?.[invocationReplacement.fromIndex]?.name} → {invocationCatalog?.options?.find(x => x.key === invocationReplacement.to)?.name}{invocationReplacement.toChoice ? ` (${invocationReplacement.toChoice})` : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* class-audit gap 5: the infusion plans being learned */}
                  {planPicks.length > 0 && (
                    <div className="review-card">
                      <h3>Infusion Plans</h3>
                      <div className="review-row">
                        <span className="review-label">Learning</span>
                        <span className="review-value">{planPicks.map(p => (p.detail ? `${p.plan} (${p.detail})` : p.plan)).join(', ')}</span>
                      </div>
                    </div>
                  )}

                  {/* Progression Summary (Theme tier + Ancestry feat) */}
                  {levelUpInfo?.progression?.theme_tier_unlock && (
                    <div className="review-card">
                      <h3 style={{ color: 'var(--magic)' }}>Theme Tier Unlock</h3>
                      <div className="review-row">
                        <span className="review-label">Theme</span>
                        <span className="review-value">{levelUpInfo.progression.theme_tier_unlock.theme_name}</span>
                      </div>
                      <div className="review-row">
                        <span className="review-label">New ability (L{levelUpInfo.progression.theme_tier_unlock.tier})</span>
                        <span className="review-value">{levelUpInfo.progression.theme_tier_unlock.ability_name}</span>
                      </div>
                    </div>
                  )}

                  {levelUpInfo?.progression?.ancestry_feat_tier && selectedAncestryFeatId && (
                    <div className="review-card">
                      <h3 style={{ color: 'var(--magic)' }}>Ancestry Feat</h3>
                      <div className="review-row">
                        <span className="review-label">Tier</span>
                        <span className="review-value">L{levelUpInfo.progression.ancestry_feat_tier.tier}</span>
                      </div>
                      <div className="review-row">
                        <span className="review-label">Chosen</span>
                        <span className="review-value">
                          {levelUpInfo.progression.ancestry_feat_tier.options.find(o => o.id === selectedAncestryFeatId)?.feat_name}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* New Features Summary */}
                  {(() => {
                    const subclass = selectedClassOption?.subclass || selectedSubclass
                    const newLevel = selectedClassOption?.newLevel
                    const className = selectedClassOption?.class

                    const subclassFeatures = subclass
                      ? getSubclassFeatures(className, subclass, newLevel)
                      : []
                    const subclassSpells = subclass
                      ? getSubclassSpells(className, subclass, newLevel)
                      : []

                    const hasAnyFeatures = activeNewFeatures.length > 0 || subclassFeatures.length > 0 || subclassSpells.length > 0

                    if (!hasAnyFeatures) return null

                    return (
                      <div className="review-card">
                        <h3>New Features</h3>
                        {activeNewFeatures.length > 0 && (
                          <ul className="review-features-list">
                            {activeNewFeatures.map((feature, idx) => (
                              <li key={idx}>{feature}</li>
                            ))}
                          </ul>
                        )}
                        {subclassFeatures.length > 0 && (
                          <>
                            <h4 style={{ color: 'var(--magic)', margin: '0.75rem 0 0.5rem', fontSize: '0.9rem' }}>
                              {subclass} Features
                            </h4>
                            <ul className="review-features-list">
                              {subclassFeatures.map((feature, idx) => (
                                <li key={idx}>{feature.name}</li>
                              ))}
                            </ul>
                          </>
                        )}
                        {subclassSpells.length > 0 && (
                          <>
                            <h4 style={{ color: 'var(--good)', margin: '0.75rem 0 0.5rem', fontSize: '0.9rem' }}>
                              {subclass} Spells
                            </h4>
                            <p style={{ fontSize: '0.85rem', margin: 0 }}>
                              {subclassSpells.join(', ')}
                            </p>
                          </>
                        )}
                      </div>
                    )
                  })()}

                  {/* Spells Summary */}
                  {(selectedNewCantrips.length > 0 || selectedNewSpells.length > 0 || swapSpell || startEmptyBook) && (
                    <div className="review-card">
                      <h3>Spells</h3>
                      {startEmptyBook && (
                        <>
                          <h4 style={{ color: 'var(--magic)', margin: '0.5rem 0 0.25rem', fontSize: '0.9rem' }}>
                            Spellbook
                          </h4>
                          <p style={{ fontSize: '0.85rem', margin: 0 }}>
                            Starts empty — no spells picked. Copy spells in from spellbooks you find in play.
                          </p>
                        </>
                      )}
                      {selectedNewCantrips.length > 0 && (
                        <>
                          <h4 style={{ color: 'var(--magic)', margin: '0.5rem 0 0.25rem', fontSize: '0.9rem' }}>
                            New Cantrips
                          </h4>
                          <p style={{ fontSize: '0.85rem', margin: 0 }}>
                            {selectedNewCantrips.join(', ')}
                          </p>
                        </>
                      )}
                      {selectedNewSpells.length > 0 && (
                        <>
                          <h4 style={{ color: 'var(--magic)', margin: '0.75rem 0 0.25rem', fontSize: '0.9rem' }}>
                            {isWizard(selectedClassOption.class) ? 'Spellbook Additions' : 'New Spells Known'}
                          </h4>
                          <p style={{ fontSize: '0.85rem', margin: 0 }}>
                            {selectedNewSpells.join(', ')}
                          </p>
                        </>
                      )}
                      {swapSpell && swapSpell.old && swapSpell.new && (
                        <>
                          <h4 style={{ color: 'var(--gold)', margin: '0.75rem 0 0.25rem', fontSize: '0.9rem' }}>
                            Spell Swap
                          </h4>
                          <p style={{ fontSize: '0.85rem', margin: 0 }}>
                            <span style={{ textDecoration: 'line-through', color: 'var(--blood)' }}>{swapSpell.old}</span>
                            {' → '}
                            <span style={{ color: 'var(--good)' }}>{swapSpell.new}</span>
                          </p>
                        </>
                      )}
                    </div>
                  )}

                  {/* Proficiency Bonus */}
                  {levelUpInfo.proficiencyBonus.increased && (
                    <div className="review-card">
                      <h3>Proficiency Bonus</h3>
                      <div className="review-row highlight">
                        <span className="review-label">Bonus</span>
                        <span className="review-value">
                          +{levelUpInfo.proficiencyBonus.current} → +{levelUpInfo.proficiencyBonus.new}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )
            })()}

            {/* Final Action */}
            <div className="step-actions final">
              <button
                className="button button-secondary"
                onClick={needsSpellsStep() ? handleBackToSpells : handleBackToChoices}
                disabled={submitting}
              >
                ← Go Back
              </button>
              <button
                className="button level-up-button"
                onClick={handleSubmit}
                disabled={submitting}
              >
                {submitting ? 'Growing stronger…' : `Become level ${levelUpInfo.newLevel}`}
              </button>
            </div>
          </div>
        )}
        {step !== 'class-selection' && selectedClassOption && finishLater}
      </div>
    </div>
  )
}

export default LevelUpPage
