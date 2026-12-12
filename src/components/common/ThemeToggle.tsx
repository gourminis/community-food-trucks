import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

interface ThemeToggleProps {
  className?: string;
  showText?: boolean;
}

export function ThemeToggle({ className = '', showText = false }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={isDark}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-1.5 p-2 rounded-xl border transition-all duration-200 cursor-pointer shrink-0 whitespace-nowrap bg-slate-100/90 hover:bg-slate-200/90 text-slate-700 hover:text-slate-900 border-slate-200 dark:bg-slate-800/90 dark:hover:bg-slate-700/90 dark:text-slate-200 dark:hover:text-white dark:border-slate-700 shadow-2xs hover:scale-105 active:scale-95 ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400 transition-transform duration-200 rotate-0 scale-100" />
      ) : (
        <Moon className="w-4 h-4 text-indigo-600 dark:text-indigo-400 transition-transform duration-200 rotate-0 scale-100" />
      )}
      {showText && (
        <span className="text-xs font-bold">
          {isDark ? 'Light' : 'Dark'}
        </span>
      )}
    </button>
  );
}
