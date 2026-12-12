import React, { createContext, useContext, useState } from 'react';
import { en } from './en';
import { hi } from './hi';
import api from '../api/client';

const TRANSLATIONS = { en, hi };

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => localStorage.getItem('sas_lang') || 'en');

  const setLanguage = async (lang) => {
    const next = TRANSLATIONS[lang] ? lang : 'en';
    setLanguageState(next);
    localStorage.setItem('sas_lang', next);
    if (localStorage.getItem('sas_token')) {
      try {
        await api.patch('/auth/language', { preferredLanguage: next });
      } catch {
        // Ignore network errors when updating preference
      }
    }
  };

  const t = (path) => {
    const parts = path.split('.');
    let cur = TRANSLATIONS[language] || TRANSLATIONS.en;
    for (const p of parts) {
      cur = cur?.[p];
    }
    if (cur !== undefined) return cur;
    let fallback = TRANSLATIONS.en;
    for (const p of parts) {
      fallback = fallback?.[p];
    }
    return fallback ?? path;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t, supportedLanguages: ['en', 'hi'] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
