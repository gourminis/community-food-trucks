import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark' | 'system';
export type ActiveThemeMode = 'light' | 'dark' | 'high-contrast';
export type DesignVariant = 'original' | 'variation5';

interface ThemeContextType {
  theme: Theme;
  isDark: boolean;
  isHighContrast: boolean;
  activeMode: ActiveThemeMode;
  designVariant: DesignVariant;
  setActiveMode: (mode: ActiveThemeMode) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setHighContrast: (enabled: boolean) => void;
  toggleHighContrast: () => void;
  setDesignVariant: (variant: DesignVariant) => void;
  toggleDesignVariant: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = 'bellevue_theme_preference';
const THEME_OVERRIDE_KEY = 'bellevue_theme_mode_override';
const HIGH_CONTRAST_STORAGE_KEY = 'bellevue_high_contrast_preference';
const DESIGN_VARIANT_STORAGE_KEY = 'bellevue_design_variant_preference';

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  try {
    const savedOverride = localStorage.getItem(THEME_OVERRIDE_KEY);
    if (savedOverride === 'light' || savedOverride === 'dark') {
      return savedOverride;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

function getInitialDesignVariant(): DesignVariant {
  if (typeof window === 'undefined') return 'original';
  try {
    const saved = localStorage.getItem(DESIGN_VARIANT_STORAGE_KEY);
    if (saved === 'variation5' || saved === 'original') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'original';
}

function getSystemDarkPreference(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);
  const [designVariant, setDesignVariantState] = useState<DesignVariant>(getInitialDesignVariant);
  const [systemIsDark, setSystemIsDark] = useState<boolean>(getSystemDarkPreference);
  const [isHighContrast, setHighContrastState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(HIGH_CONTRAST_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Listen to OS-level dark mode changes in real time
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setSystemIsDark(e.matches);
    };

    setSystemIsDark(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const isDark = theme === 'system' ? systemIsDark : theme === 'dark';
  const activeMode: ActiveThemeMode = isHighContrast
    ? 'high-contrast'
    : isDark
    ? 'dark'
    : 'light';

  // Synchronize root <html> classes and color-scheme property
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.classList.toggle('high-contrast', isHighContrast);
    root.classList.toggle('theme-variation-5', designVariant === 'variation5');
    root.style.colorScheme = isDark ? 'dark' : 'light';
  }, [isDark, isHighContrast, designVariant]);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    try {
      if (newTheme === 'system') {
        localStorage.removeItem(THEME_OVERRIDE_KEY);
        localStorage.setItem(THEME_STORAGE_KEY, 'system');
      } else {
        localStorage.setItem(THEME_OVERRIDE_KEY, newTheme);
        localStorage.setItem(THEME_STORAGE_KEY, newTheme);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const toggleTheme = () => {
    const nextTheme: Theme = isDark ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  const setHighContrast = (enabled: boolean) => {
    setHighContrastState(enabled);
    try {
      localStorage.setItem(HIGH_CONTRAST_STORAGE_KEY, String(enabled));
    } catch {
      // Ignore storage errors
    }
  };

  const toggleHighContrast = () => {
    setHighContrast(!isHighContrast);
  };

  const setDesignVariant = (variant: DesignVariant) => {
    setDesignVariantState(variant);
    try {
      localStorage.setItem(DESIGN_VARIANT_STORAGE_KEY, variant);
    } catch {
      // Ignore storage errors
    }
  };

  const toggleDesignVariant = () => {
    setDesignVariant(designVariant === 'variation5' ? 'original' : 'variation5');
  };

  const setActiveMode = (mode: ActiveThemeMode) => {
    if (mode === 'high-contrast') {
      setHighContrast(true);
    } else {
      setHighContrast(false);
      setTheme(mode);
    }
  };

  return (
    <ThemeContext.Provider value={{
      theme,
      isDark,
      isHighContrast,
      activeMode,
      designVariant,
      setActiveMode,
      setTheme,
      toggleTheme,
      setHighContrast,
      toggleHighContrast,
      setDesignVariant,
      toggleDesignVariant
    }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}



