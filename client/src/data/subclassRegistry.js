import { useEffect, useState } from 'react'
import classesData from './classes.json'

/**
 * Subclasses as the server's registry holds them: the ones the rules engine
 * plays. classes.json keeps an older list, used only until the registry answers
 * and for a character whose subclass the registry does not know.
 */
const older = (classKey) => classesData[classKey]?.subclasses || []
const keyOf = (name) => String(name || '').toLowerCase().trim()

/** Every subclass a class can take: { name, description }. */
export function useSubclassList(className) {
  const classKey = keyOf(className)
  const [list, setList] = useState(null)
  useEffect(() => {
    let cancelled = false
    setList(null)
    if (!classKey) return undefined
    fetch(`/api/subclasses/${encodeURIComponent(classKey)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled && Array.isArray(d?.subclasses)) setList(d.subclasses) })
      .catch(() => { /* the older list stands */ })
    return () => { cancelled = true }
  }, [classKey])
  return list || older(classKey)
}

/** The one a character has: { name, featuresByLevel, domainSpells?, picks }, or undefined. */
export function useSubclass(className, name, choices = null) {
  const classKey = keyOf(className)
  const [found, setFound] = useState(null)
  const picked = typeof choices === 'string' ? choices : choices ? JSON.stringify(choices) : ''
  useEffect(() => {
    let cancelled = false
    setFound(null)
    if (!classKey || !name) return undefined
    fetch(`/api/subclasses/${encodeURIComponent(classKey)}/${encodeURIComponent(name)}${picked ? `?choices=${encodeURIComponent(picked)}` : ''}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!cancelled && d?.featuresByLevel) setFound(d) })
      .catch(() => { /* the older entry stands */ })
    return () => { cancelled = true }
  }, [classKey, name, picked])
  return found || older(classKey).find(s => keyOf(s.name) === keyOf(name))
}
