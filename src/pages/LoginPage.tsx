import React, {useState} from 'react';
import {Eye, EyeOff} from 'lucide-react';
import {useAuth} from '../context/AuthContext';

export function LoginPage() {
  const {signIn} = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try { await signIn(username.trim(), password); }
    catch (e) { setError(e instanceof Error ? e.message : 'Sign in failed.'); }
    finally { setBusy(false); }
  }
  return <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
    <form onSubmit={submit} className="w-full max-w-sm bg-white p-8 rounded-lg border border-slate-200 space-y-5">
      <div><h1 className="text-2xl font-semibold">Sign in to SMS</h1><p className="text-sm text-slate-500 mt-2">Use your organization or branch account.</p></div>
      <label className="block text-sm">Username<input className="block w-full border border-slate-200 rounded p-2 mt-1" autoComplete="username" required value={username} onChange={e => setUsername(e.target.value)} /></label>
      <label className="block text-sm">Password<div className="relative mt-1">
        <input className="block w-full border border-slate-200 rounded p-2 pr-10" type={passwordVisible ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        <button type="button" aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(visible => !visible)} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700">
          {passwordVisible ? <EyeOff className="h-4 w-4" aria-hidden="true"/> : <Eye className="h-4 w-4" aria-hidden="true"/>}
        </button>
      </div></label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button disabled={busy} className="w-full bg-blue-900 text-white rounded p-2 disabled:opacity-50">{busy ? 'Signing in...' : 'Sign in'}</button>
    </form>
  </div>;
}
