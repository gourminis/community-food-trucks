import React, { createContext, useContext, useState, useEffect } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export type GridScaleMode = 'compact' | 'comfort' | 'large';

export interface NavScalingTokens {
  gridScale: GridScaleMode;
  setGridScale: (scale: GridScaleMode) => void;
  cardPadding: string;
  cardTextSize: string;
  cardIconSize: string;
  navBtnPadding: string;
  navBtnTextSize: string;
  navIconSize: string;
  gridColsClass: string;
  containerPadding: string;
}

const DEFAULT_SCALE: GridScaleMode = 'comfort';

const SCALE_TOKENS: Record<GridScaleMode, Omit<NavScalingTokens, 'gridScale' | 'setGridScale'>> = {
  compact: {
    cardPadding: 'p-2.5 min-h-[65px]',
    cardTextSize: 'text-xs font-bold',
    cardIconSize: 'w-4 h-4',
    navBtnPadding: 'px-2 py-1',
    navBtnTextSize: 'text-[11px] font-bold',
    navIconSize: 'w-3.5 h-3.5',
    gridColsClass: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8',
    containerPadding: 'p-2 sm:p-3'
  },
  comfort: {
    cardPadding: 'p-3.5 min-h-[90px]',
    cardTextSize: 'text-sm font-bold',
    cardIconSize: 'w-5 h-5',
    navBtnPadding: 'px-3 py-2',
    navBtnTextSize: 'text-xs font-bold',
    navIconSize: 'w-4 h-4',
    gridColsClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6',
    containerPadding: 'p-3.5 sm:p-5'
  },
  large: {
    cardPadding: 'p-5 min-h-[120px]',
    cardTextSize: 'text-base font-extrabold',
    cardIconSize: 'w-7 h-7',
    navBtnPadding: 'px-4 py-3',
    navBtnTextSize: 'text-sm font-extrabold',
    navIconSize: 'w-5.5 h-5.5',
    gridColsClass: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
    containerPadding: 'p-5 sm:p-7'
  }
};

const NavScalingContext = createContext<NavScalingTokens | undefined>(undefined);

const LOCAL_STORAGE_KEY = 'admin_grid_scale';

export const NavScalingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [gridScale, setGridScaleState] = useState<GridScaleMode>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY) as GridScaleMode;
      if (saved === 'compact' || saved === 'comfort' || saved === 'large') {
        return saved;
      }
    } catch (e) {
      // LocalStorage access denied or fallback
    }
    return DEFAULT_SCALE;
  });

  // Load from Firestore on mount
  useEffect(() => {
    let isMounted = true;
    async function loadRemoteScale() {
      try {
        const snap = await getDoc(doc(db, 'navigation_config', 'admin_nav'));
        if (snap.exists() && isMounted) {
          const remoteScale = snap.data().gridScale as GridScaleMode;
          if (remoteScale === 'compact' || remoteScale === 'comfort' || remoteScale === 'large') {
            setGridScaleState(remoteScale);
            try {
              localStorage.setItem(LOCAL_STORAGE_KEY, remoteScale);
            } catch {}
          }
        }
      } catch (err) {
        console.warn('Notice reading remote nav scale from Firestore:', err);
      }
    }
    loadRemoteScale();
    return () => {
      isMounted = false;
    };
  }, []);

  const setGridScale = async (newScale: GridScaleMode) => {
    setGridScaleState(newScale);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, newScale);
    } catch {}

    try {
      await setDoc(doc(db, 'navigation_config', 'admin_nav'), {
        gridScale: newScale,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      console.warn('Could not save nav scale preference to Firestore:', err);
    }
  };

  const tokens = SCALE_TOKENS[gridScale];

  const value: NavScalingTokens = {
    gridScale,
    setGridScale,
    ...tokens
  };

  return (
    <NavScalingContext.Provider value={value}>
      {children}
    </NavScalingContext.Provider>
  );
};

export const useNavScaling = (): NavScalingTokens => {
  const context = useContext(NavScalingContext);
  if (!context) {
    // Fallback if component is rendered outside provider
    return {
      gridScale: DEFAULT_SCALE,
      setGridScale: () => {},
      ...SCALE_TOKENS[DEFAULT_SCALE]
    };
  }
  return context;
};
