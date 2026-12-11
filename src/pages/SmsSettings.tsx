import React, {useEffect, useRef, useState} from 'react';
import {get, mutate} from '../api/workspace';
import {Button} from '../components/ui/Button';
import {Notice, TextField, message, LiveTable, ServerPagination, useDirectory} from '../components/WorkspaceUI';

interface GatewaySettings {
  provider: string; provider_name: string; api_endpoint: string; sender_id: string;
  enabled: boolean; has_token: boolean; can_manage: boolean; organization_name?: string; branch_name?: string; updated_at: string | null;
}
interface TestAttempt {
  id: number; request_id: string; recipient: string; message: string; sender_id: string;
  status: 'Sending' | 'Queued' | 'Failed' | 'Unknown'; detail: string; sms_count: number | null; created_at: string;
}
function RecentTests() {
  const [page, setPage] = useState(1); const [size, setSize] = useState(15);
  const directory = useDirectory<TestAttempt>('sms/attempts', {page, page_size: size});
  return <section className="space-y-3"><div className="flex justify-between"><h2 className="font-semibold">Recent test messages</h2><Button size="sm" variant="secondary" onClick={directory.reload}>Refresh test history</Button></div>
    <LiveTable rows={directory.data.results} loading={directory.loading} error={directory.error} columns={[
      {label: 'Time', cell: attempt => new Date(attempt.created_at).toLocaleString()},
      {label: 'Recipient', cell: attempt => attempt.recipient}, {label: 'Sender', cell: attempt => attempt.sender_id},
      {label: 'Message', cell: attempt => attempt.message}, {label: 'Status', cell: attempt => attempt.status},
      {label: 'Result', cell: attempt => attempt.detail || 'Waiting for Sparrow response. Do not resend before checking your Sparrow account.'},
    ]} />
    <ServerPagination data={directory.data} setPage={setPage} setSize={value => {setSize(value); setPage(1);}} />
  </section>;
}
export function SmsSettings() {
  const [settings, setSettings] = useState<GatewaySettings | null>(null);
  const [sender, setSender] = useState(''); const [enabled, setEnabled] = useState(false);
  const [token, setToken] = useState(''); const [clearToken, setClearToken] = useState(false);
  const [loading, setLoading] = useState(true); const [loadError, setLoadError] = useState(''); const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false); const [saveError, setSaveError] = useState(''); const [saved, setSaved] = useState('');
  const [checking, setChecking] = useState(false); const [creditError, setCreditError] = useState('');
  const [credits, setCredits] = useState<{credits_available: string; credits_consumed: string} | null>(null);
  const [mobile, setMobile] = useState(''); const [text, setText] = useState('Test message.');
  const [sending, setSending] = useState(false); const [testError, setTestError] = useState(''); const [result, setResult] = useState<TestAttempt | null>(null);
  const [historyRevision, setHistoryRevision] = useState(0);
  const pendingRequest = useRef<{recipient: string; message: string; request_id: string} | null>(null);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setLoadError('');
    get<GatewaySettings>('sms/settings', {}, controller.signal).then(data => {
      if (!controller.signal.aborted) {setSettings(data); setSender(data.sender_id); setEnabled(data.enabled); setText(previous=>previous==='Test message.'&&data.organization_name?`Test message from ${data.organization_name}${data.branch_name?` - ${data.branch_name}`:''}.`:previous); setLoading(false);}
    }).catch(error => {if (!controller.signal.aborted) {setLoadError(message(error)); setLoading(false);}});
    return () => controller.abort();
  }, [retry]);
  const dirty = !!settings && (sender !== settings.sender_id || enabled !== settings.enabled || !!token || clearToken);
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (saving || !settings?.can_manage) return; setSaving(true); setSaveError(''); setSaved('');
    try {
      const config = await mutate<GatewaySettings>('sms/settings', {sender_id: sender, enabled, token, clear_token: clearToken}, 'PATCH');
      setSettings(config); setSender(config.sender_id); setEnabled(config.enabled); setToken(''); setClearToken(false); setCredits(null);
      setSaved('SMS settings saved.');
    } catch (error) {setSaveError(message(error));} finally {setSaving(false);}
  }
  async function checkCredits() {
    if (checking) return; setChecking(true); setCreditError(''); setCredits(null);
    try {setCredits(await mutate('sms/credits', {}));}
    catch (error) {setCreditError(message(error));} finally {setChecking(false);}
  }
  async function sendTest(event: React.FormEvent) {
    event.preventDefault(); if (sending) return; setSending(true); setTestError(''); setResult(null);
    if (!pendingRequest.current || pendingRequest.current.recipient !== mobile || pendingRequest.current.message !== text) {pendingRequest.current = {recipient: mobile, message: text, request_id: crypto.randomUUID()};}
    try {
      const attempt = await mutate<TestAttempt>('sms/test', pendingRequest.current);
      setResult(attempt);
      if (attempt.status === 'Queued' || attempt.status === 'Failed') pendingRequest.current = null;
      setHistoryRevision(value => value + 1);
    }
    catch (error) {setTestError(message(error));} finally {setSending(false);}
  }
  if (loading) return <p role="status">Loading SMS settings...</p>;
  if (loadError || !settings) return <div className="space-y-3"><Notice error={loadError || 'SMS settings are unavailable.'} /><Button onClick={() => setRetry(value => value + 1)}>Retry SMS settings</Button></div>;
  const owner = settings.can_manage;
  return <div className="space-y-5">
    {!owner && <p className="text-sm text-slate-500">SMS settings are shared across your organization. Only the organization owner can change credentials, check credits, or send a test message.</p>}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <form onSubmit={save} className="bg-white border border-slate-200 rounded p-5 space-y-4">
        <div className="flex justify-between gap-3"><h2 className="font-semibold">Sparrow SMS configuration</h2><span className="text-xs text-slate-500">{settings.enabled ? 'Enabled' : settings.has_token ? 'Configured - disabled' : 'Not configured'}</span></div>
        <TextField label="Provider" value="Sparrow SMS" onChange={() => {}} disabled />
        <TextField label="API endpoint" value={settings.api_endpoint} onChange={() => {}} disabled />
        <TextField label="Approved sender ID" value={sender} onChange={value => {setSender(value); setSaved('');}} disabled={!owner || saving} />
        {owner && <><label className="block text-xs">API token<input aria-label="API token" type="password" autoComplete="new-password" spellCheck={false} value={token} maxLength={2048} disabled={saving || clearToken} placeholder={settings.has_token ? 'Saved token - leave blank to keep it' : 'Enter your Sparrow API token'} onChange={event => {setToken(event.target.value); setSaved('');}} className="block w-full border border-slate-300 rounded p-2 mt-1" /></label><p className="text-xs text-slate-500">The token is encrypted on the server and is never returned to this page.</p>{settings.has_token && <label className="block text-sm"><input type="checkbox" checked={clearToken} disabled={saving} onChange={event => {setClearToken(event.target.checked); setToken(''); if (event.target.checked) setEnabled(false); setSaved('');}} /> Remove saved token when saving</label>}</>}
        <label className="block text-sm"><input type="checkbox" aria-label="Enable live SMS" checked={enabled} onChange={event => {setEnabled(event.target.checked); setSaved('');}} disabled={!owner || saving || clearToken} /> Enable live SMS</label>
        <p className="text-xs text-slate-500">Use the sender identity approved for your Sparrow account. Saving settings does not send a message.</p>
        <Notice error={saveError} />{saved && <p role="status" className="text-green-700">{saved}</p>}
        {owner && <div className="flex flex-wrap gap-2"><Button type="submit" variant="primary" disabled={saving || checking || sending}>{saving ? 'Saving...' : 'Save SMS settings'}</Button><Button variant="secondary" disabled={checking || saving || sending || !settings.has_token || dirty} onClick={() => void checkCredits()}>{checking ? 'Checking...' : 'Check Sparrow credits'}</Button></div>}
        <Notice error={creditError} />{credits && <div role="status" className="bg-slate-50 p-3 text-sm"><div>Available credits: {credits.credits_available}</div><div>Consumed credits: {credits.credits_consumed}</div></div>}
      </form>
      {owner && <form onSubmit={sendTest} className="bg-white border border-slate-200 rounded p-5 space-y-4 h-fit"><h2 className="font-semibold">Send a test SMS</h2>
        <p className="text-sm text-slate-500">This sends a real SMS and uses your Sparrow credits. Tests use the saved settings.</p>
        <TextField label="Recipient mobile" type="tel" required value={mobile} onChange={setMobile} disabled={sending} />
        <label className="block text-xs">Test message<textarea aria-label="Test message" value={text} onChange={event => setText(event.target.value)} required maxLength={1000} rows={4} disabled={sending} className="block w-full border border-slate-300 rounded p-2 mt-1" /></label>
        {dirty && <p className="text-xs text-slate-500">Save your changed settings before sending a test.</p>}
        <Notice error={testError} />
        {result && <div role={result.status === 'Queued' ? 'status' : 'alert'} className={`p-3 rounded text-sm ${result.status === 'Queued' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'}`}><strong>{result.status}</strong><p>{result.detail || 'The request is processing. Check Sparrow before sending again.'}</p></div>}
        <Button type="submit" variant="primary" disabled={sending || saving || checking || !settings.enabled || !settings.has_token || dirty || result?.status === 'Unknown' || result?.status === 'Sending'}>{sending ? 'Sending...' : 'Send test SMS'}</Button>
        {(result?.status === 'Unknown' || result?.status === 'Sending') && <Button onClick={() => {pendingRequest.current = null; setResult(null);}}>Start another test after checking Sparrow</Button>}
        <p className="text-xs text-slate-500">Queued means Sparrow accepted the request; it does not confirm delivery to the phone. Automated campaigns and birthday sending are separate from this settings test.</p>
      </form>}
    </div>
    {owner && <RecentTests key={historyRevision} />}
  </div>;
}
