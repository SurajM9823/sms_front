export interface Coordinates {latitude:string;longitude:string}
const pair=/^\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*$/;
function point(lat:string,lon:string):Coordinates|null {
  const a=Number(lat),b=Number(lon);
  return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180
    ?{latitude:String(Number(a.toFixed(6))),longitude:String(Number(b.toFixed(6)))}:null;
}

export function googleMapsUrl(value:string):string|null {
  const raw=value.trim();
  const candidate=raw.match(/https?:\/\/[^\s<>]+/i)?.[0] || (/^(?:maps\.|www\.|goo\.gl\/)/i.test(raw)?`https://${raw}`:raw);
  try {
    const url=new URL(candidate);
    if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port)return null;
    const host=url.hostname.toLowerCase();
    const google=/^(?:www\.|maps\.)?google\.(?:com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/.test(host);
    const shared=host==='maps.app.goo.gl'||(host==='goo.gl'&&url.pathname.startsWith('/maps/'));
    if(!shared&&!(google&&(host.startsWith('maps.')||url.pathname==='/maps'||url.pathname.startsWith('/maps/'))))return null;
    return url.href;
  }catch{return null;}
}

export function locationCoordinates(value:string):Coordinates|null {
  const plain=value.match(pair);
  if(plain)return point(plain[1],plain[2]);
  const link=googleMapsUrl(value);if(!link)return null;
  const url=new URL(link);
  for(const key of ['query','q','destination','daddr']){
    const match=(url.searchParams.get(key)||'').match(pair);
    if(match){const result=point(match[1],match[2]);if(result)return result;}
  }
  // Place coordinates take precedence over the map's viewport centre.
  let path=url.pathname+url.search;
  try {path=decodeURIComponent(path);}catch { /* Keep a malformed escape as literal text. */ }
  const pin=path.match(/!3d([+-]?[\d.]+)!4d([+-]?[\d.]+)/);
  if(pin)return point(pin[1],pin[2]);
  const ll=(url.searchParams.get('ll')||'').match(pair);
  if(ll)return point(ll[1],ll[2]);
  const centre=path.match(/@([+-]?[\d.]+),([+-]?[\d.]+)/);
  return centre?point(centre[1],centre[2]):null;
}

export function locationMapUrl(value:string,latitude?:string|number|null,longitude?:string|number|null):string|null {
  const saved=googleMapsUrl(value);if(saved)return saved;
  const coordinates=latitude!==null&&latitude!==undefined&&String(latitude)!==''&&longitude!==null&&longitude!==undefined&&String(longitude)!==''?point(String(latitude),String(longitude)):locationCoordinates(value);
  if(coordinates)return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${coordinates.latitude},${coordinates.longitude}`)}`;
  const text=value.trim();
  if(!text||/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(text))return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`;
}

export const isLocationLabel=(label?:string|null)=>/\b(?:location|address|coordinates)\b/i.test(label||'')&&!/^date\s*\//i.test(label||'')&&!/\b(?:e-?mail|ip|web)\s+address\b/i.test(label||'');
