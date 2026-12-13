import React, { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n';
import { LANGUAGE_OPTIONS } from './translations';
import api from '../api/client';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const { t } = useTranslation();
  const [language, setLanguageState] = useState(() => i18n.language || localStorage.getItem('sas_lang') || 'en');

  useEffect(() => {
    const onChanged = (lng) => {
      if (LANGUAGE_OPTIONS.some((l) => l.code === lng)) {
        setLanguageState(lng);
        localStorage.setItem('sas_lang', lng);
      }
    };
    i18n.on('languageChanged', onChanged);
    return () => {
      i18n.off('languageChanged', onChanged);
    };
  }, []);

  const applyLanguageLocally = async (lang) => {
    const valid = LANGUAGE_OPTIONS.some((l) => l.code === lang) ? lang : 'en';
    await i18n.changeLanguage(valid);
    setLanguageState(valid);
    localStorage.setItem('sas_lang', valid);
    return valid;
  };

  const setLanguage = async (lang) => {
    const valid = await applyLanguageLocally(lang);
    const token = localStorage.getItem('sas_token');
    if (token) {
      sessionStorage.removeItem('sas_lang_prelogin');
      try {
        await api.patch('/auth/language', { preferredLanguage: valid });
        const saved = localStorage.getItem('sas_account');
        if (saved) {
          const parsed = JSON.parse(saved);
          localStorage.setItem('sas_account', JSON.stringify({ ...parsed, preferredLanguage: valid }));
        }
      } catch {
        // Ignore network errors when updating preference
      }
    } else {
      sessionStorage.setItem('sas_lang_prelogin', valid);
    }
  };

  const changeLanguage = setLanguage;

  return (
    <LanguageContext.Provider
      value={{
        language,
        lang: language,
        setLanguage,
        changeLanguage,
        applyLanguageLocally,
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
