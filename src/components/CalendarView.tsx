import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, Panel } from './ui/Primitives';
import { formatDate } from '../lib/utils';

interface CalendarViewProps {
  events: any[];
  onSelectVessel: (vesselId: number) => void;
}

const EVENT_COLORS: Record<string, string> = {
  'Certificate Expiry': 'text-red-700 bg-red-50 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900/60',
  'Survey Window': 'text-sky-700 bg-sky-50 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900/60',
  'Dry Dock': 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60',
  'DOC Expiry': 'text-violet-700 bg-violet-50 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-900/60',
};

export const CalendarView: React.FC<CalendarViewProps> = ({ events, onSelectVessel }) => {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  });
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const year = cursor.getUTCFullYear();
  const month = cursor.getUTCMonth();

  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Mon=0

  const filteredEvents = useMemo(
    () => events.filter((e) => typeFilter === 'All' || e.type === typeFilter),
    [events, typeFilter]
  );

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthEvents = filteredEvents.filter((e) => e.date.startsWith(monthPrefix));

  const dayMap = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const ev of monthEvents) {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [monthEvents]);

  const monthLabel = cursor.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const agendaEvents = selectedDay
    ? dayMap.get(selectedDay) || []
    : monthEvents;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {['All', 'Certificate Expiry', 'Survey Window', 'Dry Dock', 'DOC Expiry'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                typeFilter === t
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSelectedDay(null);
              setCursor(new Date(Date.UTC(year, month - 1, 1)));
            }}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-slate-900 dark:text-slate-100">
            {monthLabel}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSelectedDay(null);
              setCursor(new Date(Date.UTC(year, month + 1, 1)));
            }}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Panel className="xl:col-span-8 p-4">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500 pb-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstWeekday }).map((_, i) => (
              <div key={`pad-${i}`} className="h-24 rounded-lg bg-slate-50/40 dark:bg-slate-950/30" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const iso = `${monthPrefix}-${String(dayNum).padStart(2, '0')}`;
              const items = dayMap.get(iso) || [];
              const isSelected = selectedDay === iso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDay(isSelected ? null : iso)}
                  className={`h-24 rounded-lg border p-1.5 text-left align-top flex flex-col transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-sky-600 bg-sky-50/50 dark:bg-sky-950/30'
                      : 'border-slate-200/80 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                    {dayNum}
                  </span>
                  <div className="mt-1 space-y-1 overflow-hidden w-full">
                    {items.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        className={`truncate rounded px-1 py-0.5 text-[10px] font-medium border ${
                          EVENT_COLORS[ev.type] || ''
                        }`}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {items.length > 2 && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        +{items.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel className="xl:col-span-4 flex flex-col">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {selectedDay ? `Events on ${formatDate(selectedDay)}` : `${monthLabel} Schedule`}
              </h3>
              <p className="text-xs text-slate-500">{agendaEvents.length} compliance milestones</p>
            </div>
            {selectedDay && (
              <Button size="sm" variant="ghost" onClick={() => setSelectedDay(null)}>
                Show Month
              </Button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
            {agendaEvents.length === 0 ? (
              <p className="p-6 text-xs text-slate-500">
                No expiry, survey, docking, or DOC events for this selection.
              </p>
            ) : (
              agendaEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {ev.type}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {formatDate(ev.date)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                    {ev.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{ev.subtitle}</p>
                  {ev.vesselId && (
                    <button
                      type="button"
                      onClick={() => onSelectVessel(ev.vesselId)}
                      className="mt-1.5 text-xs font-medium text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
                    >
                      Open Vessel Profile
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
};
