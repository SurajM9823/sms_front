import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { API_BASE, csrfToken } from '../api/auth';
import { exportRecords, Params } from '../api/workspace';
import { Button } from './ui/Button';
import { Drawer } from './ui/Drawer';

export function ProjectImportExport({ onDone, filters = {} }: { onDone: () => void; filters?: Params }) {
  const ref = useRef<HTMLInputElement>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const download = async (format: 'csv' | 'xlsx') => {
    setBusy(true);
    setMsg('');
    try {
      await exportRecords('projects/export', filters, format);
      setMsg('Export downloaded.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async () => {
    const file = ref.current?.files?.[0];
    if (!file) {
      setMsg('Choose a CSV or Excel file first.');
      return;
    }
    setBusy(true);
    setErrors([]);
    try {
      const d = new FormData();
      d.append('file', file);
      const r = await fetch(`${API_BASE}/workspace/projects/import/`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRFToken': await csrfToken() },
        body: d,
      });
      const j = await r.json();
      setMsg(r.ok ? `Imported ${j.created} project(s).` : j.error || 'Import failed.');
      setErrors(j.row_errors || []);
      if (r.ok) {
        if (ref.current) ref.current.value = '';
        onDone();
      }
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        size="sm"
        disabled={busy}
        onClick={() => download('xlsx')}
        className="!bg-[#16a34a] !text-white !border-[#16a34a] hover:!bg-[#15803d]"
      >
        <Download className="w-3.5 h-3.5" />
        Export
      </Button>
      <Button
        size="sm"
        disabled={busy}
        onClick={() => download('csv')}
        className="!bg-[#0e6b6e] !text-white !border-[#0e6b6e] hover:!bg-[#0a5457]"
      >
        CSV
      </Button>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => { setMsg(''); setErrors([]); setImportOpen(true); }}>
        <Upload className="w-3.5 h-3.5" />
        Import
      </Button>
      <Drawer open={importOpen} onClose={() => !busy && setImportOpen(false)} title="Import Projects" widthClass="max-w-md">
        <div className="space-y-4">
          <p className="text-xs text-slate-600">Upload a CSV or Excel file to bulk import projects.</p>
          <div>
            <a className="text-xs font-medium text-[#0e6b6e] underline" href="/project-import-template.csv" download>
              Download sample template
            </a>
          </div>
          <label className="block text-xs font-medium text-slate-700 space-y-1.5">
            <span>Project import file</span>
            <input
              aria-label="Project import file"
              ref={ref}
              type="file"
              accept=".csv,.xlsx"
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-[4px] file:border file:border-slate-300 file:bg-slate-50 file:text-xs file:font-medium hover:file:bg-slate-100"
            />
          </label>
          {msg && <p role="status" className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded p-2.5">{msg}</p>}
          {errors.length > 0 && (
            <ul role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-3 list-disc pl-6 space-y-1">
              {errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
          <div className="flex gap-2 pt-3 border-t border-slate-200">
            <Button disabled={busy} variant="primary" onClick={upload}>
              {busy ? 'Importing...' : 'Import'}
            </Button>
            <Button disabled={busy} variant="secondary" onClick={() => setImportOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Drawer>
    </>
  );
}
