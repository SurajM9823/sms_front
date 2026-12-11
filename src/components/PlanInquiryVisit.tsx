import React, {useEffect, useRef, useState} from 'react';
import {mutate, Option} from '../api/workspace';
import {uploadWorkAttachments} from '../api/attachments';
import {useAuth} from '../context/AuthContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {SiteLocationPicker} from './SiteLocationPicker';

interface InquiryVisit {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_mobile: string;
  customer_site_address?: string;
  branch: Option;
  requirements: string;
  assigned_employee: Option | null;
  assigned_employees?: Option[];
  projects?: {id: number; name: string; status: string}[];
}

function localInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function PlanInquiryVisit({inquiry, onClose, onSaved}: {inquiry: InquiryVisit; onClose: () => void; onSaved: (workId: number) => void}) {
  const workspace = useWorkspace();
  const {user} = useAuth();
  const employees = (workspace.data?.employees || []).filter(employee =>
    employee.branch_id === inquiry.branch.id &&
    employee.status === 'Active' &&
    (workspace.data?.permissions.manage_employees || employee.user_id === user?.id),
  );
  const defaultEmployee = workspace.data?.permissions.manage_employees
    ? inquiry.assigned_employees?.[0]?.id || inquiry.assigned_employee?.id || employees[0]?.id
    : employees[0]?.id;
  const [title, setTitle] = useState(`Site visit for inquiry #${inquiry.id}`);
  const [assignedEmployee, setAssignedEmployee] = useState(String(defaultEmployee || ''));
  const [project, setProject] = useState(String(inquiry.projects?.[0]?.id || ''));
  const [dueAt, setDueAt] = useState(() => localInput(new Date(Date.now() + 60 * 60 * 1000)));
  const [location, setLocation] = useState(inquiry.customer_site_address || '');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [instructions, setInstructions] = useState(inquiry.requirements);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [createdWorkId, setCreatedWorkId] = useState<number | null>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!assignedEmployee && defaultEmployee) setAssignedEmployee(String(defaultEmployee));
  }, [assignedEmployee, defaultEmployee]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      let workId = createdWorkId;
      if (!workId) {
        const work = await mutate<{id: number}>('work', {
          title,
          work_type: 'Site visit',
          priority: 'Medium',
          customer: inquiry.customer_id,
          inquiry: inquiry.id,
          project: project ? Number(project) : null,
          branch: inquiry.branch.id,
          assigned_employee: Number(assignedEmployee),
          assigned_employees: [Number(assignedEmployee)],
          categories: [],
          due_at: new Date(dueAt).toISOString(),
          location,
          latitude: latitude || null,
          longitude: longitude || null,
          instructions,
          request_id: requestId,
        });
        workId = work.id;
        setCreatedWorkId(work.id);
      }
      const files = Array.from(fileInput.current?.files || []);
      if (files.length) await uploadWorkAttachments(workId, files);
      onSaved(workId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <Drawer open onClose={() => !busy && onClose()} title="Plan site visit" subtitle={`Inquiry #${inquiry.id} · ${inquiry.customer_name}`} widthClass="max-w-2xl">
    <form onSubmit={save} className="space-y-5">
      {error && <p role="alert" className="p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</p>}
      <p className="text-sm text-slate-600">The customer, inquiry, and branch are already linked. Complete the visit details below without leaving this page.</p>
      {createdWorkId && <p role="status" className="text-sm text-amber-800">The visit is scheduled. Retry to finish uploading its selected documents.</p>}
      <fieldset disabled={busy || createdWorkId !== null} className="grid sm:grid-cols-2 gap-4">
        <label className="block text-[12.5px] font-medium text-slate-700">Customer
          <input className={inputBaseClass} value={`${inquiry.customer_name} · ${inquiry.customer_mobile}`} readOnly />
        </label>
        <label className="block text-[12.5px] font-medium text-slate-700">Branch
          <input className={inputBaseClass} value={inquiry.branch.name} readOnly />
        </label>
        <label className="block text-[12.5px] font-medium text-slate-700 sm:col-span-2">Title
          <input required maxLength={200} className={inputBaseClass} value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <label className="block text-[12.5px] font-medium text-slate-700">Assigned employee
          <select required aria-label="Assigned employee" className={inputBaseClass} value={assignedEmployee} onChange={event => setAssignedEmployee(event.target.value)}>
            <option value="">Select employee</option>
            {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
          </select>
        </label>
        <label className="block text-[12.5px] font-medium text-slate-700">Linked project
          <select aria-label="Linked project" className={inputBaseClass} value={project} onChange={event => setProject(event.target.value)}>
            <option value="">No project linked</option>
            {(inquiry.projects || []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="block text-[12.5px] font-medium text-slate-700">Planned date and time
          <input required aria-label="Planned date and time" type="datetime-local" className={inputBaseClass} value={dueAt} onChange={event => setDueAt(event.target.value)} />
        </label>
        <SiteLocationPicker value={{location, latitude, longitude}} onChange={selection => {
          setLocation(selection.location);
          setLatitude(selection.latitude);
          setLongitude(selection.longitude);
        }} disabled={busy || createdWorkId !== null} />
        <label className="block text-[12.5px] font-medium text-slate-700 sm:col-span-2">Visit instructions
          <textarea maxLength={4000} rows={3} className={textareaBaseClass} value={instructions} onChange={event => setInstructions(event.target.value)} />
        </label>
      </fieldset>
      <label className="block text-[12.5px] font-medium text-slate-700">Visit photos / documents
        <input ref={fileInput} aria-label="Visit photos or documents" className="mt-1 block w-full text-sm" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy} />
        <span className="mt-1 block text-xs font-normal text-slate-500">Choose up to 20 PNG, JPEG, WebP, or PDF files, up to 5 MB each.</span>
      </label>
      <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
        <Button type="button" disabled={busy} variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={busy || (!employees.length && !createdWorkId)} variant="primary">{busy ? createdWorkId ? 'Uploading...' : 'Scheduling...' : createdWorkId ? 'Retry document upload' : 'Schedule site visit'}</Button>
      </div>
      {!employees.length && <p role="alert" className="text-sm text-amber-700">No active employee is available for this branch and your role.</p>}
    </form>
  </Drawer>;
}
