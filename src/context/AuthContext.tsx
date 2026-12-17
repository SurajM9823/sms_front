import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import * as api from '../api/auth';

interface AuthState {
  user: api.AuthUser | null;
  loading: boolean;
  error: string;
  restore: () => Promise<void>;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  selectOrganization: (id: number, destination?: string) => Promise<void>;
}
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [user, setUser] = useState<api.AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Ignore an older session check if login/logout has changed the session meanwhile.
  const version = useRef(0);
  const restore = useCallback(async () => {
    const check = ++version.current;
    setError('');
    try {
      const profile = await api.currentUser();
      if (check === version.current) setUser(profile);
    } catch (e) {
      if (check !== version.current) return;
      if (e instanceof api.ApiError && e.status === 401) setUser(null);
      else setError(e instanceof Error ? e.message : 'Unable to reach the server.');
    } finally {
      if (check === version.current) setLoading(false);
    }
  }, []);
  useEffect(() => { void restore(); }, [restore]);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void restore(); };
    document.addEventListener('visibilitychange', refresh);
    const expired = () => void restore();
    window.addEventListener('session-expired', expired);
    return () => {document.removeEventListener('visibilitychange', refresh); window.removeEventListener('session-expired', expired);};
  }, [restore]);

  async function signIn(username: string, password: string) {
    const profile = await api.signIn(username, password);
    ++version.current; setUser(profile); setError(''); setLoading(false);
  }
  async function signOut() {
    await api.signOut();
    ++version.current; setUser(null); setError(''); setLoading(false);
  }
  async function selectOrganization(id: number, destination = '/dashboard') {
    // Existing requests carry their company ID; successful selection remounts the workspace.
    ++version.current;
    const profile = await api.switchOrganization(id);
    ++version.current;
    window.history.replaceState(null, '', destination);
    window.dispatchEvent(new Event('workspace-navigation'));
    setUser(profile); setError('');
  }
  return <AuthContext.Provider value={{user, loading, error, restore, signIn, signOut, selectOrganization}}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider missing');
  return context;
}
