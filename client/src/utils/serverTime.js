/**
 * Times from the server. SQLite writes "2026-12-21 01:30:00", always UTC and
 * without saying so; the browser reads that as local time, which put a
 * character played this evening at "-1 days ago" (audit C3). Times that carry
 * their own zone are read as they are.
 */
export function parseServerTime(value) {
  const text = String(value ?? '')
  return new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text) ? `${text.replace(' ', 'T')}Z` : text)
}

/** "Today", "Yesterday", "3 days ago"…; null when there is no readable time. */
export function lastTouched(value, now = new Date()) {
  const days = Math.max(0, Math.floor((now - parseServerTime(value)) / (1000 * 60 * 60 * 24)))
  if (Number.isNaN(days)) return null
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 14) return 'Last week'
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`
  if (days < 365) return `${Math.floor(days / 30)} months ago`
  return `${Math.floor(days / 365)} years ago`
}
