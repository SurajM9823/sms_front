import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {get, Workspace} from '../api/workspace';
const Context = createContext<{data: Workspace | null; error: string; loading: boolean; refresh: () => Promise<void>} | null>(null);
export function WorkspaceProvider({children}: {children: React.ReactNode}) {
  const [data, setData] = useState<Workspace | null>(null);
  const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const result = await get<Workspace>('bootstrap');
      if (!result.permissions || !Array.isArray(result.branches) || !Array.isArray(result.roles) || !Array.isArray(result.designations) || !Array.isArray(result.employees)) throw new Error('The workspace API returned incomplete configuration. Deploy the updated backend.');
      setData(result); setError('');
    }
    catch (e) {setError(e instanceof Error ? e.message : 'Unable to load the workspace.');}
    finally {setLoading(false);}
  }, []);
  useEffect(() => {void refresh();}, [refresh]);
  return <Context.Provider value={{data, error, loading, refresh}}>{children}</Context.Provider>;
}
export function useWorkspace() {
  const value = useContext(Context); if (!value) throw new Error('WorkspaceProvider missing'); return value;
}
