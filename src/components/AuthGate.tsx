import React from 'react';
import {useAuth} from '../context/AuthContext';
import {LoginPage} from '../pages/LoginPage';

export function AuthGate({children}: {children: React.ReactNode}) {
  const {user, loading, error, restore} = useAuth();
  if (loading) return <div role="status" className="p-10 text-center">Checking your session...</div>;
  if (error) return <div className="p-10 text-center"><p role="alert">{error}</p><button className="mt-4 underline" onClick={() => void restore()}>Retry connection</button></div>;
  if (!user) return <LoginPage />;
  return <>{children}</>;
}
