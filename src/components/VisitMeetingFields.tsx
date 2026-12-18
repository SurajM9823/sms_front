import React from 'react';
import {Button} from './ui/Button';
import {TextField} from './WorkspaceUI';
import {textareaBaseClass} from './ui/FormControls';
import {SiteLocationPicker} from './SiteLocationPicker';

export interface MetContact {name:string;phone:string;role:string;company:string}
export interface MeetingFields {met_contacts:MetContact[];discussed:string;location:string;latitude:string;longitude:string}
export function VisitMeetingFields({value,onChange}:{value:MeetingFields;onChange:(fields:MeetingFields)=>void}){
  const [error,setError]=React.useState('');
  function update(index:number,key:keyof MetContact,text:string){onChange({...value,met_contacts:value.met_contacts.map((person,i)=>i===index?{...person,[key]:text}:person)})}
  function locate(){
    if(!navigator.geolocation){setError('Location is unavailable on this device. Enter the site address manually.');return}
    navigator.geolocation.getCurrentPosition(position=>{setError('');onChange({...value,latitude:position.coords.latitude.toFixed(6),longitude:position.coords.longitude.toFixed(6)})},()=>setError('Location could not be read. Enter the address or coordinates manually.'),{enableHighAccuracy:true,timeout:10000});
  }
  return <section className="space-y-3 border rounded p-3"><div className="flex flex-wrap justify-between gap-2"><h3 className="text-[12.5px] font-semibold">Meeting / site-visit record</h3><Button size="sm" disabled={value.met_contacts.length>=20} onClick={()=>onChange({...value,met_contacts:[...value.met_contacts,{name:'',phone:'',role:'',company:''}]})}>Add person met</Button></div>
    {!value.met_contacts.length&&<p className="text-xs text-slate-500">Add the people you met and their contact details when known.</p>}
    {value.met_contacts.map((person,index)=><div key={index} className="grid sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded"><TextField label={`Person ${index+1} name`} required value={person.name} onChange={v=>update(index,'name',v)}/><TextField label={`Person ${index+1} phone`} type="tel" value={person.phone} onChange={v=>update(index,'phone',v)}/><TextField label={`Person ${index+1} role`} value={person.role} onChange={v=>update(index,'role',v)}/><TextField label={`Person ${index+1} company`} value={person.company} onChange={v=>update(index,'company',v)}/><Button size="sm" onClick={()=>onChange({...value,met_contacts:value.met_contacts.filter((_,i)=>i!==index)})}>Remove person {index+1}</Button></div>)}
    <label className="block text-[12.5px] font-medium">Things discussed<textarea aria-label="Things discussed" rows={3} maxLength={4000} className={textareaBaseClass} value={value.discussed} onChange={e=>onChange({...value,discussed:e.target.value})}/></label>
    <SiteLocationPicker label="Actual site / meeting location" value={value} onChange={location=>onChange({...value,...location})}/>
    <div className="grid sm:grid-cols-2 gap-3"><TextField label="Latitude (optional)" type="number" step="0.000001" value={value.latitude} onChange={latitude=>onChange({...value,latitude})}/><TextField label="Longitude (optional)" type="number" step="0.000001" value={value.longitude} onChange={longitude=>onChange({...value,longitude})}/></div><Button size="sm" onClick={locate}>Use current location</Button>{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
  </section>;
}
