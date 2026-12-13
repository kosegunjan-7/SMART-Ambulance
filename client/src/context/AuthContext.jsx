import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import { useLanguage } from '../i18n/LanguageContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { language, applyLanguageLocally } = useLanguage();
  const [account, setAccount] = useState(() => {
    const saved = localStorage.getItem('sas_account');
    return saved ? JSON.parse(saved) : null;
  });
  const [role, setRole] = useState(() => localStorage.getItem('sas_role') || null);
  const [token, setToken] = useState(() => localStorage.getItem('sas_token') || null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('sas_token')));

  const syncLanguageOnAuth = async (acct) => {
    const preloginLang = sessionStorage.getItem('sas_lang_prelogin');
    const chosen = preloginLang || localStorage.getItem('sas_lang');
    if (preloginLang && chosen) {
      sessionStorage.removeItem('sas_lang_prelogin');
      await applyLanguageLocally(chosen);
      try {
        await api.patch('/auth/language', { preferredLanguage: chosen });
        return { ...acct, preferredLanguage: chosen };
      } catch {
        return acct;
      }
    }
    if (acct?.preferredLanguage && !localStorage.getItem('sas_lang')) {
      await applyLanguageLocally(acct.preferredLanguage);
    } else if (chosen && chosen !== language) {
      await applyLanguageLocally(chosen);
    }
    return acct;
  };

  const saveSession = async (nextToken, nextAccount, nextRole) => {
    setToken(nextToken);
    setRole(nextRole);
    localStorage.setItem('sas_token', nextToken);
    localStorage.setItem('sas_role', nextRole);
    const syncedAccount = await syncLanguageOnAuth(nextAccount);
    setAccount(syncedAccount);
    localStorage.setItem('sas_account', JSON.stringify(syncedAccount));
  };

  const logout = () => {
    setToken(null);
    setAccount(null);
    setRole(null);
    localStorage.removeItem('sas_token');
    localStorage.removeItem('sas_role');
    localStorage.removeItem('sas_account');
  };

  const refreshMe = async () => {
    if (!localStorage.getItem('sas_token')) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      const syncedAccount = await syncLanguageOnAuth(data.account);
      setAccount(syncedAccount);
      setRole(data.role);
      localStorage.setItem('sas_account', JSON.stringify(syncedAccount));
      localStorage.setItem('sas_role', data.role);
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
  }, []);

  return (
    <AuthContext.Provider value={{ account, setAccount, role, token, loading, saveSession, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
