import {csrfToken} from './auth';
import {url} from './workspace';
export interface FormField {key:string;label:string;type:string;span:number;required:boolean;report_column:boolean;filterable:boolean;sortable:boolean;new_row:boolean;help?:string;options?:{value:string;label:string}[];min?:string;max?:string;step?:string;max_length?:number;max_files?:number;default?:FormValue}
export type FormValue=string|boolean|number[]|string[]|null;
export interface FormSchema {name:string;target:string;columns:number;fields:FormField[]}
export interface FormRecord {id:number;name:string;target:string;active:boolean;revision:number;published_version:number|null;published_number:number|null;field_count:number;updated_at:string;can_design:boolean;draft_changes?:boolean;schema?:FormSchema|null;draft?:FormSchema;versions?:{id:number;number:number;published_at?:string}[]}
export interface FormFile {id:number;name:string;size:number;content_type:string}
export interface FormSubmission {id:number;form:string;form_id:number;form_version_id:number;version:number;branch:string;branch_id:number;target:string;target_type:string;target_id:number|null;target_url?:string|null;values:Record<string,FormValue>;revision:number;created_by:string;created_at:string;updated_at:string;can_edit:boolean;schema:FormSchema;files:FormFile[];history:{id:number;values:Record<string,FormValue>;reason:string;actor:string;created_at:string}[]}
export const fieldTypes=[['text','Short text'],['textarea','Long text'],['email','Email'],['phone','Phone'],['url','Website'],['address','Address'],['number','Decimal number'],['integer','Whole number'],['currency','Currency'],['percentage','Percentage'],['date','Date'],['time','Time'],['datetime','Date and time'],['dropdown','Dropdown'],['single_select','Single selection'],['radio','Radio buttons'],['multiselect','Multiple selection'],['checkboxes','Checkbox group'],['boolean','Yes / No'],['checkbox','Checkbox'],['rating','Rating'],['range','Slider'],['color','Color'],['month','Month'],['file','Files'],['image','Images'],['heading','Heading'],['paragraph','Text block']];
export const targets=[['general','Standalone'],['customer','Customer'],['inquiry','Inquiry'],['project','Project'],['work','Task / site visit'],['sale','Sale']];
export const numericTypes=['number','integer','currency','percentage','rating','range'];
export const choiceTypes=['dropdown','single_select','radio','multiselect','checkboxes'];
export const multiTypes=['multiselect','checkboxes','file','image'];
export const layoutTypes=['heading','paragraph'];
export function initialAnswers(schema:FormSchema){return Object.fromEntries(schema.fields.filter(field=>!layoutTypes.includes(field.type)).map(field=>[field.key,field.default??(field.type==='checkbox'?false:field.type==='color'?'#000000':multiTypes.includes(field.type)?[]:field.type==='range'?field.min||'0':null)])) as Record<string,FormValue>}
export async function uploadFormFiles(form:number,branch:string,field:string,files:FileList,version?:number){
 const payload=new FormData();payload.set('branch',branch);payload.set('field',field);if(version)payload.set('version',String(version));Array.from(files).forEach(file=>payload.append('files',file));
 const response=await fetch(url(`custom-forms/${form}/files`),{method:'POST',credentials:'include',headers:{'X-CSRFToken':await csrfToken(),Accept:'application/json'},body:payload});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'Upload failed.');return result.results as FormFile[];
}
