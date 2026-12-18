import React, {useEffect, useState} from 'react';
import {MapPin, Search} from 'lucide-react';
import {inputBaseClass} from './ui/FormControls';
import {googleMapsUrl,locationCoordinates} from '../utils/mapLocations';
import {MapLink} from './MapLink';

export interface SiteLocation {
  location: string;
  latitude: string;
  longitude: string;
}

interface SearchResult {
  display_name: string;
  lat: string;
  lon: string;
}

export function SiteLocationPicker({value, onChange, disabled = false, label = 'Site location'}: {
  value: SiteLocation;
  onChange: (selection: SiteLocation) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSelected(value.latitude && value.longitude
      ? {display_name: value.location, lat: value.latitude, lon: value.longitude}
      : null);
  }, [value.location, value.latitude, value.longitude]);

  async function search() {
    const searchText = query.trim();
    if (!searchText || busy) return;
    if(googleMapsUrl(searchText)||locationCoordinates(searchText)){
      onChange({location:searchText,...(locationCoordinates(searchText)||{latitude:'',longitude:''})});
      setResults([]);setError('');return;
    }
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams({format: 'jsonv2', limit: '5', q: searchText});
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: {Accept: 'application/json'},
      });
      if (!response.ok) throw new Error('Map search is unavailable. Please try again.');
      const data = await response.json() as SearchResult[];
      setResults(data);
      if (!data.length) setError('No matching places found. Try a nearby area or landmark.');
    } catch (e) {
      setError((e as Error).message || 'Map search failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function choose(result: SearchResult) {
    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180) {
      setError('The selected map result has invalid coordinates. Choose another result.');
      return;
    }
    const limitPrecision = (raw: string, value: number) =>
      (raw.match(/\.(\d+)/)?.[1]?.length || 0) > 6 ? value.toFixed(6) : raw;
    const selected = {
      ...result,
      lat: limitPrecision(result.lat, latitude),
      lon: limitPrecision(result.lon, longitude),
    };
    setSelected(selected);
    onChange({location: result.display_name, latitude: selected.lat, longitude: selected.lon});
  }

  const latitude = Number(selected?.lat);
  const longitude = Number(selected?.lon);
  const mapUrl = selected && Number.isFinite(latitude) && Number.isFinite(longitude)
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${longitude - 0.01}%2C${latitude - 0.01}%2C${longitude + 0.01}%2C${latitude + 0.01}&layer=mapnik&marker=${latitude}%2C${longitude}`
    : '';

  return <div className="sm:col-span-2">
    <label className="block text-[12.5px] font-medium text-slate-700">{label}
      <div className="mt-1 flex">
        <input aria-label={label} placeholder="Address, coordinates or Google Maps link" maxLength={4096} className={`${inputBaseClass} rounded-r-none`} value={value.location} disabled={disabled} onChange={event => {
          setSelected(null);
          onChange({location: event.target.value, ...(locationCoordinates(event.target.value)||{latitude:'',longitude:''})});
        }} />
        <button type="button" aria-label="Choose site location on map" title="Search and select an area on the map" disabled={disabled} onClick={() => {
          setOpen(current => !current);
          setQuery(value.location);
          setError('');
        }} className="inline-flex shrink-0 items-center justify-center w-10 border border-l-0 border-slate-300 rounded-r-[4px] text-[#0e6b6e] hover:bg-teal-50 disabled:opacity-50">
          <MapPin className="w-4 h-4" />
        </button>
      </div>
    </label>
    {(value.location||value.latitude&&value.longitude)&&<div className="mt-1 text-xs"><MapLink value={value.location} latitude={value.latitude} longitude={value.longitude} label="Open map"/></div>}
    {open && <div role="region" aria-label="Map location picker" className="mt-3 space-y-3 rounded border border-slate-200 bg-slate-50 p-3">
      <div className="flex gap-2">
        <input aria-label="Search map area" className={inputBaseClass} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void search();
          }
        }} placeholder="Search an area, address, or landmark" />
        <button type="button" onClick={() => void search()} disabled={busy || !query.trim()} aria-label="Search map" className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-3 text-sm text-slate-700 disabled:opacity-50">
          <Search className="h-4 w-4" />{busy ? 'Searching...' : 'Search'}
        </button>
      </div>
      <p className="text-xs text-slate-500">Search uses OpenStreetMap. Choose a result to fill the location and save its coordinates.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {results.length > 0 && <div className="max-h-40 space-y-1 overflow-y-auto">
        {results.map((result, index) => <button key={`${result.lat},${result.lon}`} type="button" onClick={() => choose(result)} className={`block w-full rounded border px-3 py-2 text-left text-sm hover:bg-teal-50 ${selected === result ? 'border-teal-600 bg-teal-50' : 'border-slate-200 bg-white'}`}>
          <span>{result.display_name}</span>
          <span className="mt-1 block text-xs text-slate-500">Result {index + 1}</span>
        </button>)}
      </div>}
      {mapUrl && <div className="overflow-hidden rounded border border-slate-300">
        <iframe title="Selected area map" src={mapUrl} className="h-56 w-full" loading="lazy" />
        <a className="block bg-white px-2 py-1 text-right text-xs text-blue-800 underline" href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`} target="_blank" rel="noreferrer">Open selected area in OpenStreetMap</a>
      </div>}
      <a className="text-xs text-slate-500 underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
    </div>}
  </div>;
}
