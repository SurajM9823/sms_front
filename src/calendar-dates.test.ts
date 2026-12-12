import {expect,it} from 'vitest';
import {addDays,dayKey,toISO,range,onDay,layoutEvents,CalendarEvent} from './components/calendarDates';
const event=(id:string,start:string,end:string)=>({id,start,end,all_day:false} as CalendarEvent);
it('uses Nepal time across midnight and year boundaries',()=>{
 expect(dayKey('2026-12-31T18:30:00Z')).toBe('2027-01-01');
 expect(toISO('2026-12-13T10:00')).toBe('2026-12-13T04:15:00.000Z');
 expect(addDays('2026-12-31',1)).toBe('2027-01-01');
 expect(range('2026-12-13','week')).toEqual({from:'2026-12-07',to:'2026-12-14'});
});
it('treats end times as exclusive and displays overnight segments on both days',()=>{
 const row=event('a','2026-12-13T23:00:00+05:45','2026-12-14T00:30:00+05:45');
 expect(onDay(row,'2026-12-13')).toBe(true);expect(onDay(row,'2026-12-14')).toBe(true);
 expect(onDay({...row,end:'2026-12-14T00:00:00+05:45'},'2026-12-14')).toBe(false);
 const segment=layoutEvents([row],'2026-12-14')[0];expect(segment.start).toBe(0);expect(segment.end).toBe(30);
});
it('places overlapping appointments in separate lanes and releases lanes afterwards',()=>{
 const rows=layoutEvents([event('a','2026-12-13T09:00:00+05:45','2026-12-13T10:00:00+05:45'),event('b','2026-12-13T09:30:00+05:45','2026-12-13T10:30:00+05:45'),event('c','2026-12-13T10:30:00+05:45','2026-12-13T11:00:00+05:45')],'2026-12-13');
 expect(rows.map(r=>r.lanes)).toEqual([2,2,1]);expect(rows.map(r=>r.lane)).toEqual([0,1,0]);
});
