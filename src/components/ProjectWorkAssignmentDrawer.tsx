import React, {useEffect, useRef, useState} from 'react';
import {mutate} from '../api/workspace';
import {uploadWorkAttachments} from '../api/attachments';
import {useAuth} from '../context/AuthContext';
import {useWorkspace} from '../context/WorkspaceContext';
import {Button} from './ui/Button';
import {Drawer} from './ui/Drawer';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {localInput, workTypes} from '../pages/WorkPage';
import {MultiSelect} from './ui/MultiSelect';
import {SiteLocationPicker} from './SiteLocationPicker';

export function ProjectWorkAssignmentDrawer({project, customer, branch, onClose, onSaved}: {
  project: {id: number; name: string};
  customer: {id: number; name: string};
  branch: {id: number; name: string};
  onClose: () => void;
  onSaved: () => void;
}) {
  const workspace = useWorkspace();
  const {user} = useAuth();
  const employees = (workspace.data?.employees || []).filter(employee =>
    employee.branch_id === branch.id &&
    employee.status === 'Active' &&
    (workspace.data?.permissions?.manage_employees || employee.user_id === user?.id),
  );
  const defaultEmployee = employees.find(employee => employee.user_id === user?.id)?.id || employees[0]?.id || '';
  const [title, setTitle] = useState('');
  const [workType, setWorkType] = useState('Project issue');
  const [priority, setPriority] = useState('Medium');
  const [employeesSelected, setEmployeesSelected] = useState<number[]>(defaultEmployee ? [Number(defaultEmployee)] : []);
  const initializedEmployees = useRef(Boolean(defaultEmployee));
  const [dueAt, setDueAt] = useState(() => localInput(new Date(Date.now() + 60 * 60 * 1000)));
  const [location, setLocation] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdWorkId, setCreatedWorkId] = useState<number | null>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initializedEmployees.current && defaultEmployee) {
      setEmployeesSelected([Number(defaultEmployee)]);
      initializedEmployees.current = true;
    }
  }, [defaultEmployee]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!createdWorkId && !employeesSelected.length) {setError('Select at least one employee.');return;}
    setBusy(true);
    setError('');
    try {
      let workId = createdWorkId;
      if (!workId) {
        const work = await mutate<{id: number}>('work', {
          title,
          work_type: workType,
          priority,
          customer: customer.id,
          project: project.id,
          branch: branch.id,
          assigned_employee: employeesSelected[0],
          assigned_employees: employeesSelected,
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
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <Drawer open onClose={() => !busy && onClose()} title="Assign project work" subtitle={`${project.name} · ${customer.name}`} widthClass="max-w-2xl">
    <form onSubmit={save} className="space-y-5">
      {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {createdWorkId && <p role="status" className="text-sm text-amber-800">Work is assigned. Retry to finish uploading its selected documents.</p>}
      <fieldset disabled={busy || createdWorkId !== null} className="grid gap-4 sm:grid-cols-2">
        <label className="block text-[12.5px] font-medium text-slate-700 sm:col-span-2">Title / issue
          <input required maxLength={200} aria-label="Title / issue" className={inputBaseClass} value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <label className="block text-[12.5px] font-medium text-slate-700">Work type
          <select aria-label="Work type" required className={inputBaseClass} value={workType} onChange={event => setWorkType(event.target.value)}>
            {workTypes.map(type => <option key={type}>{type}</option>)}
          </select>
        </label>
        <label className="block text-[12.5px] font-medium text-slate-700">Priority
          <select aria-label="Priority" required className={inputBaseClass} value={priority} onChange={event => setPriority(event.target.value)}>
            {['High', 'Medium', 'Low'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <MultiSelect label="Assigned employees" value={employeesSelected} onChange={setEmployeesSelected} options={employees.map(item => ({id:item.id,name:item.name}))} disabled={busy || createdWorkId !== null}/>
        <label className="block text-[12.5px] font-medium text-slate-700">Due date and time
          <input required aria-label="Due date and time" type="datetime-local" className={inputBaseClass} value={dueAt} onChange={event => setDueAt(event.target.value)} />
        </label>
        <SiteLocationPicker value={{location,latitude,longitude}} onChange={value => {setLocation(value.location);setLatitude(value.latitude);setLongitude(value.longitude)}}/>
        <label className="block text-[12.5px] font-medium text-slate-700 sm:col-span-2">Instructions / issue description
          <textarea maxLength={4000} rows={3} className={textareaBaseClass} value={instructions} onChange={event => setInstructions(event.target.value)} />
        </label>
      </fieldset>
      <label className="block text-[12.5px] font-medium text-slate-700">Task / issue photos and documents
        <input ref={fileInput} aria-label="Task and issue documents" className="mt-1 block w-full text-sm" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy} />
        <span className="mt-1 block text-xs font-normal text-slate-500">Choose up to 20 PNG, JPEG, WebP, or PDF files, up to 5 MB each.</span>
      </label>
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
        <Button type="button" disabled={busy} variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={busy || (!employees.length && !createdWorkId)} variant="primary">
          {busy ? createdWorkId ? 'Uploading...' : 'Assigning...' : createdWorkId ? 'Retry document upload' : 'Assign work'}
        </Button>
      </div>
      {!employees.length && !createdWorkId && <p role="alert" className="text-sm text-amber-700">No active employee is available for this branch and your role.</p>}
    </form>
  </Drawer>;
}
