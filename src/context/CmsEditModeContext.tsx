import React, { createContext, useContext, useState, useEffect } from 'react';

interface CmsEditModeContextType {
  isCmsEditModeActive: boolean;
  toggleCmsEditMode: () => void;
  setCmsEditMode: (active: boolean) => void;
  disableNavigationInEditMode: boolean;
  toggleDisableNavigation: () => void;
  setDisableNavigation: (disabled: boolean) => void;
}

const CmsEditModeContext = createContext<CmsEditModeContextType>({
  isCmsEditModeActive: true,
  toggleCmsEditMode: () => {},
  setCmsEditMode: () => {},
  disableNavigationInEditMode: true,
  toggleDisableNavigation: () => {},
  setDisableNavigation: () => {},
});

export const CmsEditModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isCmsEditModeActive, setIsCmsEditModeActive] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cms_edit_mode_active');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const [disableNavigationInEditMode, setDisableNavigationInEditMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cms_disable_nav_in_edit');
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('cms_edit_mode_active', JSON.stringify(isCmsEditModeActive));
    } catch (err) {
      console.warn('Could not save cms_edit_mode_active to localStorage:', err);
    }
  }, [isCmsEditModeActive]);

  useEffect(() => {
    try {
      localStorage.setItem('cms_disable_nav_in_edit', JSON.stringify(disableNavigationInEditMode));
    } catch (err) {
      console.warn('Could not save cms_disable_nav_in_edit to localStorage:', err);
    }
  }, [disableNavigationInEditMode]);

  const toggleCmsEditMode = () => {
    setIsCmsEditModeActive((prev) => !prev);
  };

  const setCmsEditMode = (active: boolean) => {
    setIsCmsEditModeActive(active);
  };

  const toggleDisableNavigation = () => {
    setDisableNavigationInEditMode((prev) => !prev);
  };

  const setDisableNavigation = (disabled: boolean) => {
    setDisableNavigationInEditMode(disabled);
  };

  return (
    <CmsEditModeContext.Provider 
      value={{ 
        isCmsEditModeActive, 
        toggleCmsEditMode, 
        setCmsEditMode,
        disableNavigationInEditMode,
        toggleDisableNavigation,
        setDisableNavigation
      }}
    >
      {children}
    </CmsEditModeContext.Provider>
  );
};

export const useCmsEditMode = () => useContext(CmsEditModeContext);
