import React from 'react';
import {locationMapUrl,googleMapsUrl} from '../utils/mapLocations';

export function MapLink({value,latitude,longitude,label}:{value?:string|null;latitude?:string|number|null;longitude?:string|number|null;label?:string}) {
  const text=['—','-','?'].includes((value||'').trim())?'':value||'';
  const href=locationMapUrl(text,latitude,longitude);
  if(!href)return <>{text||'—'}</>;
  const display=label||(/^https?:\/\//i.test(text)||text.length>150?'Open map':text||'Open map');
  return <a href={href} target="_blank" rel="noopener noreferrer" title={text||'Open map'} className="text-blue-800 underline break-words" onClick={event=>event.stopPropagation()}>{display}</a>;
}

export function MapText({value}:{value:string}) {
  return <>{value.split(/(https?:\/\/[^\s<>]+)/g).map((part,index)=>googleMapsUrl(part)?<MapLink key={index} value={part}/>:<React.Fragment key={index}>{part}</React.Fragment>)}</>;
}
