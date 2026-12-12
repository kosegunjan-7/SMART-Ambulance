import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [account, setAccount] = useState(() => {
    const saved = localStorage.getItem('sas_account');
    return saved ? JSON.parse(saved) : null;
  });
  const [role, setRole] = useState(() => localStorage.getItem('sas_role') || null);
  const [token, setToken] = useState(() => localStorage.getItem('sas_token') || null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('sas_token')));

  const saveSession = (nextToken, nextAccount, nextRole) => {
    setToken(nextToken);
    setAccount(nextAccount);
    setRole(nextRole);
    localStorage.setItem('sas_token', nextToken);
    localStorage.setItem('sas_role', nextRole);
    localStorage.setItem('sas_account', JSON.stringify(nextAccount));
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
      setAccount(data.account);
      setRole(data.role);
      localStorage.setItem('sas_account', JSON.stringify(data.account));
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
