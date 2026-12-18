import {RecordFollowUpButton} from './FollowUps';
import {PdfDownloadButton} from './PdfDownloadButton';
import {MapLink} from './MapLink';
import {isLocationLabel} from '../utils/mapLocations';
import React, {useEffect, useRef, useState} from 'react';
import {CheckCircle2} from 'lucide-react';
import {get, mutate} from '../api/workspace';
import {uploadProjectAttachments} from '../api/attachments';
import {useRoute,visitUrl} from '../navigation';
import {useWorkspace} from '../context/WorkspaceContext';
import type {WorkRecord} from '../pages/WorkPage';
import {LinkedCustomForms} from '../pages/CustomFormEntry';
import {ProjectWork} from './ProjectWork';
import {ActivityTimeline, ActivityTimelineEntry} from './ActivityTimeline';
import {AttachmentGallery} from './AttachmentGallery';
import {Button} from './ui/Button';
import {PageHeader} from './ui/PageHeader';
import {StatusBadge} from './ui/StatusBadge';
import {Tabs} from './ui/Tabs';
import {inputBaseClass, textareaBaseClass} from './ui/FormControls';
import {Notice} from './WorkspaceUI';
import {ProjectForm, ProjectFields, emptyProject, projectPayload, projectCustomers, expectedItemsText, ExpectedItem, Catalog} from './ProjectForm';

type ProjectTab = 'overview' | 'timeline' | 'tasks' | 'documents' | 'contacts' | 'forms';
type Project = {
  id: number; name: string; organization?: {id:number;name:string}; customer: {id: number; name: string; mobile: string};
  inquiry_id: number | null; inquiry: {id: number; status: string} | null;
  branch: {id: number; name: string}; project_type_id: number | null; stage_id: number | null;
  project_type: string | null; stage: string | null; assigned_employee: {id: number; name: string} | null;
  status: string; site_address: string; expected_quantity: string | null; quantity_unit: string;
  estimated_value: string | null; currency: string; expected_completion: string | null; notes: string;
  expected_items?: ExpectedItem[]; interested_materials: string[]; created_at: string;
  attachments: {id: number; name: string; caption: string; uploaded_by: string; created_at: string}[];
  contacts: {id: number; role: string; name: string; mobile: string; email: string; organization_name: string; address: string; notes: string}[];
  activities: {id: number; type: string; notes: string; recorded_by?: string; occurred_at: string}[];
  stage_history: {id: number; from_stage: string; to_stage: string; reason: string; changed_by?: string; changed_at: string}[];
};

const card = 'space-y-4 rounded-lg border border-slate-200 bg-white p-4 sm:p-5';

export function ProjectDetail({id, onClose}: {id: number; onClose: () => void}) {
  useRoute();const address=window.location.search;
  const readTab=()=>{const tab=new URLSearchParams(window.location.search).get('tab');return ['overview','timeline','tasks','documents','contacts','forms'].includes(tab||'')?tab as ProjectTab:'overview'};
  const workspace = useWorkspace();
  const [project, setProject] = useState<Project | null>(null);
  const [linkedWorks, setLinkedWorks] = useState<WorkRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [fields, setFields] = useState<ProjectFields>(emptyProject);
  const [catalog, setCatalog] = useState<Catalog>({types: [], stages: []});
  const [customers, setCustomers] = useState<{id: number; name: string; mobile: string}[]>([]);
  const [phase, setPhase] = useState('');
  const [reason, setReason] = useState('');
  const [tab, setTab] = useState<ProjectTab>(readTab);
  const [contact, setContact] = useState({role: 'Company', name: '', organization_name: '', mobile: '', email: '', address: '', notes: ''});
  const [extraContacts,setExtraContacts]=useState<typeof contact[]>([]);
  useEffect(()=>setTab(readTab()),[address]);
  const [activity, setActivity] = useState({activity_type: 'Site visit', notes: ''});
  const documentInput = useRef<HTMLInputElement>(null);

  async function load() {
    const [record, options, customerRows] = await Promise.all([
      get<Project>(`projects/${id}`), get<Catalog>('project-catalogs'), projectCustomers(),
    ]);
    setProject(record);
    setCatalog(options);
    setCustomers(customerRows.some(customer => customer.id === record.customer.id) ? customerRows : [record.customer, ...customerRows]);
    setPhase(record.stage || '');
    setFields({
      ...emptyProject,
      ...Object.fromEntries(Object.keys(emptyProject).map(key => [key, String((record as unknown as Record<string, unknown>)[key] ?? '')])),
      interested_materials: record.interested_materials||[], expected_items: record.expected_items?.length?record.expected_items:record.expected_quantity?[{name:'Expected requirement',quantity:record.expected_quantity,unit:record.quantity_unit}]:[], customer: String(record.customer.id), branch: String(record.branch.id),
      project_type: String(record.project_type_id || ''), stage: String(record.stage_id || ''),
      assigned_employee: String(record.assigned_employee?.id || ''),
      organization: String(record.organization?.id || ''),
      ...Object.fromEntries(['company','consultant','contractor'].flatMap(prefix=>{const role=prefix==='company'?'Company':prefix==='consultant'?'Consultant':'Contractor';const item=record.contacts.find(contact=>contact.role===role);return [[`${prefix}_name`,item?.name||''],[`${prefix}_organization`,item?.organization_name||''],[`${prefix}_address`,item?.address||''],[`${prefix}_contact`,item?.organization_name||''],[`${prefix}_phone`,item?.mobile||''],[`${prefix}_email`,item?.email||'']]})),
    });
  }

  useEffect(() => {
    setProject(null);
    setLinkedWorks([]);
    setError('');
    setTab(readTab());
    load().catch(cause => setError((cause as Error).message));
  }, [id]);

  async function uploadDocuments() {
    const files = Array.from(documentInput.current?.files || []);
    if (!files.length) {
      setError('Choose one or more project documents first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const count = await uploadProjectAttachments(id, files);
      setNotice(`${count} project document(s) uploaded.`);
      if (documentInput.current) documentInput.current.value = '';
      await load();
    } catch (cause) {
      setError((cause as Error).message);
      await load().catch(loadError => setError((loadError as Error).message));
    } finally {
      setBusy(false);
    }
  }

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      await load();
      setNotice(success);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const timeline: ActivityTimelineEntry[] = project ? [
    {
      id: `project-created-${project.id}`, title: 'Project created', date: project.created_at,
      description: project.inquiry ? `Created from inquiry #${project.inquiry.id}` : project.notes || '',
    },
    ...project.stage_history.map(item => ({
      id: `stage-${item.id}`, title: 'Project phase changed', date: item.changed_at,
      actor: item.changed_by,
      description: `${item.from_stage || 'Start'} → ${item.to_stage}${item.reason ? ` · ${item.reason}` : ''}`,
      status: item.to_stage,
    })),
    ...project.activities.map(item => ({
      id: `activity-${item.id}`, title: item.type, date: item.occurred_at,
      actor: item.recorded_by, description: item.notes,
    })),
    ...linkedWorks.map(work => ({
      id: `work-created-${work.id}`, title: `${work.work_type} assigned`,
      date: work.created_at, actor: work.created_by,
      description: `${work.title} · due ${new Date(work.due_at).toLocaleString()}${work.outcome ? `\n${work.outcome}` : ''}`,
      status: work.status, href: `/work/${work.id}`,
    })),
  ].map(item=>({...item,pdfPath:`projects/${id}/pdf`,pdfActivity:item.id})) : [];

  const tabs = [
    {id: 'overview', label: 'Overview'},
    {id: 'timeline', label: 'Activity timeline', count: timeline.length},
    {id: 'tasks', label: 'Tasks & visits', count: linkedWorks.length},
    {id: 'documents', label: 'Documents', count: project?.attachments.length || 0},
    {id: 'contacts', label: 'Contacts', count: project?.contacts.length || 0},
    {id: 'forms', label: 'Forms'},
  ];

  return <div className="space-y-4">
    <PageHeader title={project?.name || 'Project details'}
      description={project ? `${project.customer.name} · ${project.customer.mobile} · ${project.branch.name}` : 'Project overview, visits, documents and activity.'}
      actions={<>
        {project && <><RecordFollowUpButton customerId={project.customer.id} inquiryId={project.inquiry_id} onSaved={()=>setNotice('Follow-up recorded.')}/><StatusBadge status={project.status} /><PdfDownloadButton path={`projects/${id}/pdf`} label="Download project PDF" filename={`project-${id}-report.pdf`} iconOnly={false}/></>}
        {project && project.status !== 'Completed' && <Button size="sm" disabled={busy}
          onClick={() => void run(() => mutate(`projects/${id}`, {status: 'Completed'}, 'PATCH'), 'Project marked as Completed.')}>
          <CheckCircle2 className="h-3.5 w-3.5" />Mark completed
        </Button>}
        <Button size="sm" variant="secondary" onClick={onClose}>Back to projects</Button>
      </>} />
    {project?.inquiry && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-2.5">
      <p className="text-sm text-slate-700">Linked inquiry <strong>#{project.inquiry.id}</strong> · {project.inquiry.status}</p>
      <Button size="sm" variant="secondary" onClick={() => visitUrl(`/customers/${project.customer.id}/inquiries`)}>Open inquiry</Button>
    </div>}
    {error && <Notice error={error} />}
    {notice && <p role="status" className="rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</p>}
    {!project ? <p role="status" className="text-sm text-slate-500">Loading project...</p> : <>
      <Tabs tabs={tabs} activeTab={tab} onChange={value=>{setTab(value as ProjectTab);const params=new URLSearchParams(window.location.search);params.set('tab',value);visitUrl(window.location.pathname+'?'+params)}} />

      {tab === 'overview' && <div className="space-y-4">
        <section className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div><h2 className="text-sm font-semibold text-slate-900">Project information</h2><p className="text-xs text-slate-500">Customer, ownership, scope and commercial details.</p></div>
            {!editing && <Button size="sm" variant="primary" onClick={() => setEditing(true)}>Edit project</Button>}
          </div>
          {editing ? <form className="space-y-4" onSubmit={event => {
            event.preventDefault();
            void run(async () => {
              await mutate(`projects/${id}`, {...projectPayload(fields), reason}, 'PATCH');
              setEditing(false);
            }, 'Project saved.');
          }}>
            <ProjectForm value={fields} onChange={setFields} catalog={catalog} customers={customers} />
            <label className="block text-xs font-medium text-slate-700">Reason for phase change
              <input aria-label="Reason for phase change" className={inputBaseClass} value={reason} onChange={event => setReason(event.target.value)} />
            </label>
            <div className="flex gap-2 border-t border-slate-200 pt-3">
              <Button disabled={busy} type="submit" variant="primary">{busy ? 'Saving...' : 'Save changes'}</Button>
              <Button disabled={busy} type="button" variant="secondary" onClick={() => {setEditing(false);void load().catch(cause => setError((cause as Error).message));}}>Cancel edit</Button>
            </div>
          </form> : <dl className="record-facts grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Organization', project.organization?.name], ['Customer', `${project.customer.name} · ${project.customer.mobile}`],
              ['Branch', project.branch.name], ['Assigned employee', project.assigned_employee?.name],
              ['Project type', project.project_type], ['Phase', project.stage], ['Status', project.status],
              ['Interested items', (project.interested_materials||[]).join(', ')], ['Site address', project.site_address], ['Expected items', expectedItemsText(project)],
              ['Estimated value', `${project.currency} ${project.estimated_value || '—'}`],
              ['Expected completion', project.expected_completion], ['Notes', project.notes],
            ].map(([label, value]) => <div key={label}>
              <dt className="text-xs font-medium text-slate-500">{label}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{isLocationLabel(label)?<MapLink value={String(value||'')}/>:value || '—'}</dd>
            </div>)}
          </dl>}
        </section>
        <section className={card}>
          <div><h2 className="text-sm font-semibold text-slate-900">Update project phase</h2><p className="text-xs text-slate-500">Changes are recorded in the project timeline.</p></div>
          <form className="grid items-end gap-3 sm:grid-cols-3" onSubmit={event => {
            event.preventDefault();
            void run(() => mutate(`projects/${id}/stage`, {stage: phase, reason}), 'Phase updated.');
          }}>
            <label className="block text-xs font-medium text-slate-700">Phase
              <select aria-label="Phase" required className={inputBaseClass} value={phase} onChange={event => setPhase(event.target.value)}>
                <option value="">Select phase</option>{catalog.stages.map(stage => <option key={stage.id}>{stage.name}</option>)}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">Reason
              <input aria-label="Reason" className={inputBaseClass} value={reason} onChange={event => setReason(event.target.value)} />
            </label>
            <Button disabled={busy || phase === project.stage} type="submit" variant="primary">Change phase</Button>
          </form>
        </section>
      </div>}

      {tab === 'timeline' && <section className={card}>
        <div className="border-b border-slate-100 pb-3"><h2 className="text-sm font-semibold text-slate-900">Project activity</h2><p className="text-xs text-slate-500">Phase changes, logged outcomes and linked visit/task updates in date order.</p></div>
        <form className="grid gap-3 sm:grid-cols-[minmax(160px,0.35fr)_1fr_auto]" onSubmit={event => {
          event.preventDefault();
          void run(async () => {
            await mutate(`projects/${id}/activities`, activity);
            setActivity(current => ({...current, notes: ''}));
          }, 'Project activity added.');
        }}>
          <label className="block text-xs font-medium text-slate-700">Activity type
            <input aria-label="Activity type" required maxLength={40} className={inputBaseClass} value={activity.activity_type} onChange={event => setActivity({...activity, activity_type: event.target.value})} />
          </label>
          <label className="block text-xs font-medium text-slate-700">Notes / outcome
            <input aria-label="Activity notes / outcome" required maxLength={4000} className={inputBaseClass} value={activity.notes} onChange={event => setActivity({...activity, notes: event.target.value})} />
          </label>
          <Button disabled={busy} type="submit" variant="primary">Add activity</Button>
        </form>
        <ActivityTimeline items={timeline} emptyText="No project activity has been recorded yet." />
      </section>}

      <div hidden={tab !== 'tasks'}>
        <ProjectWork project={{id: project.id, name: project.name}} customer={{id: project.customer.id, name: project.customer.name}}
          branch={project.branch} onWorkRows={setLinkedWorks} />
      </div>

      {tab === 'documents' && <section className={card}>
        <div className="border-b border-slate-100 pb-3"><h2 className="text-sm font-semibold text-slate-900">Project documents</h2><p className="text-xs text-slate-500">Upload drawings, quotations and handover files. Images and PDFs can be previewed; downloads remain available.</p></div>
        <AttachmentGallery items={project.attachments} basePath={`projects/${id}/attachments`} emptyText="No project documents uploaded yet." />
        {workspace.data?.permissions?.manage_employees && <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <label className="min-w-0 flex-1 text-xs font-medium text-slate-700">Add project documents
            <input ref={documentInput} aria-label="Project documents" className="mt-1 block w-full rounded border border-slate-300 bg-white p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-blue-50 file:px-3 file:py-1 file:text-xs file:font-medium file:text-blue-800"
              type="file" multiple accept=".png,.jpg,.jpeg,.webp,.pdf" disabled={busy} />
            <span className="mt-1 block font-normal text-slate-500">Up to 20 files, PNG/JPEG/WebP/PDF, 5 MB each.</span>
          </label>
          <Button disabled={busy} onClick={() => void uploadDocuments()}>{busy ? 'Uploading...' : 'Upload documents'}</Button>
        </div>}
      </section>}

      {tab === 'contacts' && <section className={card}>
        <div className="border-b border-slate-100 pb-3"><h2 className="text-sm font-semibold text-slate-900">Project contacts</h2><p className="text-xs text-slate-500">Keep consultants, contractors and customer contacts with this project.</p></div>
        {project.contacts.length ? <div className="grid gap-3 md:grid-cols-2">
          {project.contacts.map(item => <article key={item.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <strong className="text-slate-900">{item.role}: {item.name}</strong>
            {item.organization_name && <p className="text-slate-600">{item.organization_name}</p>}
            {(item.mobile || item.email) && <p className="text-slate-600">{[item.mobile, item.email].filter(Boolean).join(' · ')}</p>}
            {item.address && <p className="text-xs text-slate-500"><MapLink value={item.address}/></p>}
            {item.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500">{item.notes}</p>}
          </article>)}
        </div> : <p className="text-sm text-slate-500">No project contacts added.</p>}
        <form className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={event => {
          event.preventDefault();
          void run(async () => {
            await mutate(`projects/${id}/contacts`, extraContacts.length?{contacts:[contact,...extraContacts]}:contact);
            setExtraContacts([]);
            setContact(current => ({...current, name: '', mobile: '', email: '', organization_name: '', address: '', notes: ''}));
          }, 'Contact added.');
        }}>
          <label className="block text-xs font-medium text-slate-700">Contact role
            <select aria-label="Contact role" className={inputBaseClass} value={contact.role} onChange={event => setContact({...contact, role: event.target.value})}>
              {['Company', 'Consultant', 'Contractor', 'Owner', 'Other'].map(role => <option key={role}>{role}</option>)}
            </select>
          </label>
          {(['name', 'organization_name', 'mobile', 'email', 'address', 'notes'] as const).map(key => <label key={key} className="block text-xs font-medium capitalize text-slate-700">{key.replaceAll('_', ' ')}
            <input required={key === 'name'} type={key === 'email' ? 'email' : 'text'} className={inputBaseClass} value={contact[key]} onChange={event => setContact({...contact, [key]: event.target.value})} />
          </label>)}
          {extraContacts.map((item,index)=><fieldset key={index} className="sm:col-span-2 lg:col-span-3 border rounded p-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-3" disabled={busy}><legend className="text-xs font-medium">Contact {index+2}</legend><label className="text-xs">Contact role<select aria-label={`Contact role ${index+2}`} className={inputBaseClass} value={item.role} onChange={event=>setExtraContacts(current=>current.map((row,i)=>i===index?{...row,role:event.target.value}:row))}>{['Company','Consultant','Contractor','Owner','Other'].map(role=><option key={role}>{role}</option>)}</select></label>{(['name','organization_name','mobile','email','address','notes'] as const).map(key=><label key={key} className="text-xs capitalize">{key.replaceAll('_',' ')}<input aria-label={`${key.replaceAll('_',' ')} ${index+2}`} className={inputBaseClass} required={key==='name'} type={key==='email'?'email':'text'} value={item[key]} onChange={event=>setExtraContacts(current=>current.map((row,i)=>i===index?{...row,[key]:event.target.value}:row))}/></label>)}<Button size="sm" onClick={()=>setExtraContacts(current=>current.filter((_,i)=>i!==index))}>Remove contact {index+2}</Button></fieldset>)}
          <div className="sm:col-span-2 lg:col-span-3 flex gap-2"><Button disabled={busy||extraContacts.length>=49} onClick={()=>setExtraContacts(current=>[...current,{role:'Company',name:'',organization_name:'',mobile:'',email:'',address:'',notes:''}])}>Add another contact</Button><Button disabled={busy} type="submit" variant="primary">{extraContacts.length?'Save contacts':'Add contact'}</Button></div>
        </form>
      </section>}

      {tab === 'forms' && <section className={card}>
        <div className="border-b border-slate-100 pb-3"><h2 className="text-sm font-semibold text-slate-900">Project forms</h2><p className="text-xs text-slate-500">Complete and review custom forms linked to this project.</p></div>
        <LinkedCustomForms target="project" record={project.id} branch={project.branch.id} />
      </section>}
    </>}
  </div>;
}
