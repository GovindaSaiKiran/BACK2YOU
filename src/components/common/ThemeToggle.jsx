import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'

export function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-pressed={isDark}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`inline-flex items-center justify-center w-10 h-10 rounded-lg border border-border bg-surface text-text hover:bg-surface-muted transition-colors duration-150 cursor-pointer ${className}`.trim()}
    >
      {isDark ? (
        <Sun className="w-5 h-5 text-warning" aria-hidden="true" />
      ) : (
        <Moon className="w-5 h-5 text-primary-text" aria-hidden="true" />
      )}
    </button>
  )
}
