import React, {useEffect, useState} from 'react';
import {EffectiveScheduleResponse, HolidayRecord, get} from '../api/workspace';
import {BusinessCalendar} from '../components/BusinessCalendar';
import {Notice} from '../components/WorkspaceUI';

export const LeaveCalendarTab: React.FC = () => {
  const [schedule, setSchedule] = useState<EffectiveScheduleResponse | null>(null);
  const [holidays, setHolidays] = useState<HolidayRecord[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      get<EffectiveScheduleResponse>('schedules/effective'),
      get<{results: HolidayRecord[]}>('holidays', {status: 'active', page_size: 20}),
    ])
      .then(([sched, hols]) => {
        setSchedule(sched);
        setHolidays(hols.results);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load schedule markers.'));
  }, []);

  return (
    <div className="space-y-4">
      <Notice error={error} />

      <div className="bg-white border border-slate-200 rounded-[6px] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
        <div>
          <span className="font-semibold text-[#0F172A]">Working Schedule & Holiday Markers: </span>
          <span className="text-slate-600">
            Weekly off days:{' '}
            <strong>
              {schedule?.effective.weekly_off_days.length
                ? schedule.effective.weekly_off_days.map((d) => d.toUpperCase()).join(', ')
                : 'None'}
            </strong>
          </span>
        </div>
        {holidays.length > 0 && (
          <div className="text-slate-600">
            Upcoming/Active Holidays:{' '}
            <strong>{holidays.slice(0, 4).map((h) => `${h.date} (${h.name})`).join(' · ')}</strong>
          </div>
        )}
      </div>

      <BusinessCalendar defaultKind="leave" showFilters={{department: true, leaveStatus: true}} />
    </div>
  );
};
