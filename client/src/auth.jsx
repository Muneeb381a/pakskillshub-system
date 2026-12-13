import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { get, post, setToken, getToken } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());

  useEffect(() => {
    if (!getToken()) return;
    get('/auth/me').then((r) => setUser(r.data)).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);

  const login = useCallback(async (username, password) => {
    const r = await post('/auth/login', { username, password });
    setToken(r.data.token); setUser(r.data.user); return r.data.user;
  }, []);
  const logout = useCallback(() => { setToken(null); setUser(null); }, []);
  const refresh = useCallback(() => get('/auth/me').then((r) => setUser(r.data)), []);

  return <Ctx.Provider value={{ user, ready, login, logout, refresh }}>{children}</Ctx.Provider>;
}
