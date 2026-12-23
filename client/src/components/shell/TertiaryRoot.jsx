import { createContext, useContext, useState } from 'react'

/**
 * The look every screen outside the creator shares (styles/tertiary.css).
 *
 * Light or dark follows the creator's own choice: the same browser key and the
 * same default, so finishing a character never changes the light in the room.
 * The creator takes over the page while it is open, so this mounts again
 * afterwards and reads whatever was chosen there.
 */
const THEME_KEY = 'creator-theme'
const readTheme = () => {
  try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
}
const ThemeContext = createContext({ theme: 'dark', toggle: () => {} })

export default function TertiaryRoot({ children }) {
  const [theme, setTheme] = useState(readTheme)
  const toggle = () => {
    const to = theme === 'light' ? 'dark' : 'light'
    try { localStorage.setItem(THEME_KEY, to) } catch { /* storage blocked: the choice lasts this visit */ }
    setTheme(to)
  }
  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      <div className="tt" data-theme={theme}>{children}</div>
    </ThemeContext.Provider>
  )
}

export function ThemeToggle() {
  const { theme, toggle } = useContext(ThemeContext)
  return (
    <button type="button" className="shell-link" onClick={toggle} title="Change the light on every screen">
      {theme === 'light' ? 'Dark' : 'Light'}
    </button>
  )
}
