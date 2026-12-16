export function formSourceHref(target:string,record:string|number,formId?:number){
 const id=String(record);if(!/^[1-9]\d*$/.test(id))return null;
 const base=target==='project'?`/projects/${id}`:target==='work'?`/work/${id}`:null;
 return base?base+'?tab=forms'+(formId?`&custom_form=${formId}`:''):null;
}
export function formContextQuery(target:string,record:string|number,branch:string|number){return new URLSearchParams({target,record:String(record),branch:String(branch)}).toString()}
