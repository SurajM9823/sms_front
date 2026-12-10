import React, {useState} from 'react';
import {useWorkspace} from '../context/WorkspaceContext';
import {useApp} from '../context/AppContext';
import {PageHeader} from '../components/ui/PageHeader';
import {Button} from '../components/ui/Button';
import {RecordSale, SalesHistory} from '../components/SalesWorkspace';

export function SalesPage() {
  const workspace = useWorkspace(); const {navigate} = useApp();
  const [open, setOpen] = useState(false); const [success, setSuccess] = useState('');
  const canRecord = workspace.data?.branches.some(branch => branch.status !== 'Inactive');
  return <div className="space-y-4"><PageHeader title="Sales" description="Recorded customer purchases and external invoice references." actions={<Button size="sm" variant="primary" disabled={!canRecord} onClick={() => {setSuccess(''); setOpen(true);}}>Record Sale</Button>} />
    {success && <p role="status" className="p-3 rounded bg-green-50 text-green-800">{success}</p>}
    <SalesHistory onCustomer={(id, inquiry) => navigate('customers', inquiry ? 'inquiries' : undefined, String(id))} />
    {open && <RecordSale onClose={() => setOpen(false)} onSaved={linked => {setOpen(false); setSuccess(linked ? 'Sale saved. Linked inquiry is Won.' : 'Direct sale saved.');}} />}
  </div>;
}
