import React, { createContext, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n';
import { LANGUAGE_OPTIONS } from './translations';
import api from '../api/client';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const { t } = useTranslation();
  const [language, setLanguageState] = useState(() => i18n.language || 'en');

  const setLanguage = async (lang) => {
    const valid = LANGUAGE_OPTIONS.some((l) => l.code === lang) ? lang : 'en';
    await i18n.changeLanguage(valid);
    setLanguageState(valid);
    localStorage.setItem('sas_lang', valid);
    if (localStorage.getItem('sas_token')) {
      try {
        await api.patch('/auth/language', { preferredLanguage: valid });
      } catch {
        // Ignore network errors when updating preference
      }
    }
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        languageOptions: LANGUAGE_OPTIONS,
        supportedLanguages: LANGUAGE_OPTIONS.map((l) => l.code),
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
