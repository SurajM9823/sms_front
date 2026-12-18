import React,{useState} from 'react';
import {Download,Loader2} from 'lucide-react';
import {downloadPdf,Params} from '../api/workspace';

export function PdfDownloadButton({path,query={},label='Download PDF',filename='activity-report.pdf',iconOnly=true}:{path:string;query?:Params;label?:string;filename?:string;iconOnly?:boolean}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function download(event:React.MouseEvent){
    event.stopPropagation();if(busy)return;setBusy(true);setError('');
    try{await downloadPdf(path,query,filename);}catch(e){setError(e instanceof Error?e.message:'Unable to download PDF.');}finally{setBusy(false);}
  }
  const Icon=busy?Loader2:Download;
  return <span className="inline-flex flex-col items-end gap-1 no-print">
    <button type="button" title={label} aria-label={label} aria-busy={busy} disabled={busy} onClick={event=>void download(event)} className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white p-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
      <Icon className={`h-4 w-4 ${busy?'animate-spin':''}`}/>{!iconOnly&&(busy?'Preparing PDF…':label)}
    </button>
    {error&&<span role="alert" className="max-w-[260px] text-xs text-red-700">{error}</span>}
  </span>;
}
