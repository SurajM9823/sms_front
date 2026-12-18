// @vitest-environment jsdom
import React,{useState} from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {googleMapsUrl,locationCoordinates,locationMapUrl} from './utils/mapLocations';
import {SiteLocationPicker} from './components/SiteLocationPicker';
import {MapLink} from './components/MapLink';
import {LiveTable,TextField} from './components/WorkspaceUI';

afterEach(cleanup);
it('keeps short Google Maps share links and supports international Google Maps hosts',()=>{
  for(const link of ['https://maps.app.goo.gl/site','https://goo.gl/maps/site','https://www.google.co.in/maps?q=Delhi','https://maps.google.com/?q=Kathmandu']){
    expect(googleMapsUrl(link)).toBe(link);
    expect(locationMapUrl(link)).toBe(link);
  }
  expect(locationCoordinates('https://maps.app.goo.gl/site')).toBeNull();
});
it('extracts query and place coordinates with correct ranges and prioritises a place pin',()=>{
  expect(locationCoordinates('https://www.google.com/maps/search/?api=1&query=27.71234567,85.32')).toEqual({latitude:'27.712346',longitude:'85.32'});
  expect(locationCoordinates('https://www.google.com/maps/place/Shop/@20,30,15z/data=!3d27.7!4d85.3?ll=20,30')).toEqual({latitude:'27.7',longitude:'85.3'});
  expect(locationCoordinates('0,0')).toEqual({latitude:'0',longitude:'0'});
  expect(locationCoordinates('91,181')).toBeNull();
  expect(()=>locationCoordinates('https://www.google.com/maps/%broken')).not.toThrow();
});
it('never opens unsafe schemes or lookalike map hosts',()=>{
  for(const link of ['javascript:alert(1)','data:text/html,bad','https://maps.app.goo.gl.evil.example/site','https://www.google.com@evil.example/maps','//evil.example/maps'])expect(locationMapUrl(link)).toBeNull();
  render(<MapLink value="javascript:alert(1)"/>);
  expect(screen.queryByRole('link')).toBeNull();
});
it('pastes a maps link into the location control and saves extracted coordinates',()=>{
  const changed=vi.fn();
  function Form(){const [value,setValue]=useState({location:'',latitude:'',longitude:''});return <SiteLocationPicker value={value} onChange={next=>{changed(next);setValue(next)}}/>;}
  render(<Form/>);
  fireEvent.change(screen.getByLabelText('Site location'),{target:{value:'https://maps.google.com/?q=27.7,85.3'}});
  expect(changed).toHaveBeenLastCalledWith({location:'https://maps.google.com/?q=27.7,85.3',latitude:'27.7',longitude:'85.3'});
  expect(screen.getByRole('link',{name:'Open map'}).getAttribute('href')).toBe('https://maps.google.com/?q=27.7,85.3');
  fireEvent.change(screen.getByLabelText('Site location'),{target:{value:'https://maps.app.goo.gl/new'}});
  expect(changed).toHaveBeenLastCalledWith({location:'https://maps.app.goo.gl/new',latitude:'',longitude:''});
});
it('makes address inputs and standard location table cells open maps',()=>{
  render(<><TextField label="Delivery / site address" value="https://maps.app.goo.gl/customer" onChange={()=>{}}/><LiveTable rows={[{id:1,location:'Teku, Kathmandu'}]} columns={[{label:'Location',cell:r=>r.location}]} loading={false} error=""/></>);
  expect(screen.getByRole('link',{name:'Open map'}).getAttribute('href')).toBe('https://maps.app.goo.gl/customer');
  expect(screen.getByRole('link',{name:'Teku, Kathmandu'}).getAttribute('href')).toContain('Teku%2C%20Kathmandu');
  expect(screen.getByLabelText('Delivery / site address').getAttribute('maxlength')).toBe('4096');
});
it('supports coordinate-only locations without rendering a link for empty placeholders',()=>{
  const {rerender}=render(<MapLink value="" latitude="0" longitude="0"/>);
  expect(screen.getByRole('link').getAttribute('href')).toContain('query=0%2C0');
  rerender(<MapLink value="—"/>);
  expect(screen.queryByRole('link')).toBeNull();
});
