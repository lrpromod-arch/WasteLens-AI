import { useCallback, useEffect, useMemo, useState } from 'react';
import apiClient, { getCurrentUser, loginUser, logoutUser, setUnauthorizedHandler } from '../services/api';
import { AuthContext } from './AuthContext.js';
const TOKEN_KEY = 'wastelens_access_token';
const USER_KEY = 'wastelens_user';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(token));

  useEffect(() => {
    setUnauthorizedHandler(() => {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      delete apiClient.defaults.headers.common.Authorization;
      setToken(null);
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return undefined;
    }
    apiClient.defaults.headers.common.Authorization = `Bearer ${token}`;
    getCurrentUser()
      .then((currentUser) => {
        setUser(currentUser);
        localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        delete apiClient.defaults.headers.common.Authorization;
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
    return undefined;
  }, [token]);

  const signIn = useCallback(async (credentials) => {
    const result = await loginUser(credentials);
    localStorage.setItem(TOKEN_KEY, result.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(result.user));
    apiClient.defaults.headers.common.Authorization = `Bearer ${result.access_token}`;
    setToken(result.access_token);
    setUser(result.user);
  }, []);

  const signOut = useCallback(async () => {
    try {
      if (token) await logoutUser();
    } finally {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      delete apiClient.defaults.headers.common.Authorization;
      setToken(null);
      setUser(null);
    }
  }, [token]);

  const value = useMemo(
    () => ({ user, token, loading, signIn, signOut, isAdmin: user?.role?.toLowerCase() === 'admin' }),
    [user, token, loading, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}