import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Ship,
  ShieldAlert,
} from 'lucide-react';
import { Panel, Button } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { getFlagTheme } from '../lib/surveyWindow';

interface DashboardViewProps {
  data: any;
  loading: boolean;
  onSelectVessel: (vesselId: number) => void;
  onNavigateTab: (tab: string, filter?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  loading,
  onSelectVessel,
  onNavigateTab,
}) => {
  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  const { fleet, certificates, surveys, remarks, alerts, upcomingSurveys, plannedDryDocks, recentActivity } =
    data;

  const expiryBuckets = [
    { label: 'Overdue', count: certificates.overdue, key: 'overdue', tone: 'text-red-600 dark:text-red-400' },
    { label: '7 Days', count: certificates.expiring7, key: '7', tone: 'text-red-600 dark:text-red-400' },
    { label: '15 Days', count: certificates.expiring15, key: '15', tone: 'text-orange-600 dark:text-orange-400' },
    { label: '30 Days', count: certificates.expiring30, key: '30', tone: 'text-amber-600 dark:text-amber-400' },
    { label: '60 Days', count: certificates.expiring60, key: '60', tone: 'text-amber-600 dark:text-amber-400' },
    { label: '90 Days', count: certificates.expiring90, key: '90', tone: 'text-sky-700 dark:text-sky-400' },
    { label: '180 Days', count: certificates.expiring180, key: '180', tone: 'text-slate-700 dark:text-slate-300' },
  ];

  return (
    <div className="space-y-6">
      {/* Top 4 Executive Summary Strips */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Fleet Overview
            </span>
            <Ship className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {fleet.totalVessels}
          </p>
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {fleet.activeVessels}
              </strong>{' '}
              Active
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {fleet.archivedVessels}
              </strong>{' '}
              Archived
            </span>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Certificate Overview
            </span>
            <ShieldAlert className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {certificates.total}
          </p>
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              <strong className="font-mono tabular-nums text-red-600 dark:text-red-400">
                {certificates.overdue}
              </strong>{' '}
              Overdue
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {certificates.expiring30}
              </strong>{' '}
              Due &le;30d
            </span>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Survey Overview
            </span>
            <CalendarClock className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {surveys.upcoming + surveys.inProgress + surveys.overdue}
          </p>
          <div className="mt-3 flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <span>
              <strong className="font-mono tabular-nums text-sky-700 dark:text-sky-400">
                {surveys.upcoming}
              </strong>{' '}
              Upcoming
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {surveys.inProgress}
              </strong>{' '}
              In Progress
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono tabular-nums text-red-600 dark:text-red-400">
                {surveys.overdue}
              </strong>{' '}
              Overdue
            </span>
          </div>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Remark Overview
            </span>
            <ClipboardList className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 font-display text-3xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {remarks.open + remarks.closed}
          </p>
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              <strong className="font-mono tabular-nums text-red-600 dark:text-red-400">
                {remarks.open}
              </strong>{' '}
              Open
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {remarks.closed}
              </strong>{' '}
              Closed
            </span>
          </div>
        </Panel>
      </div>

      {/* Certificate Expiry Matrix (180 / 90 / 60 / 30 / 15 / 7 / Overdue) */}
      <Panel className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Certificate Expiry Monitoring Windows
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select any threshold to inspect certificates requiring renewal or endorsement action.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => onNavigateTab('certificates')}>
            Open Certificate Register
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {expiryBuckets.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => onNavigateTab('certificates', b.key)}
              className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-left transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:bg-slate-800/70 cursor-pointer"
            >
              <span className="block text-xs text-slate-500 dark:text-slate-400">{b.label}</span>
              <span className={`mt-1 block font-mono text-2xl font-semibold tabular-nums ${b.tone}`}>
                {b.count}
              </span>
            </button>
          ))}
        </div>
      </Panel>

      {/* Main Split: Automated Notification Alerts & Active Surveys / Dry Dock */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Panel className="xl:col-span-7 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Automated Compliance &amp; DOC Notifications
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Triggered automatically at 180, 90, 60, 30, 15, and 7 days prior to expiry
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {alerts.length} Active Alerts
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[400px] overflow-y-auto">
            {alerts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto mb-2" />
                No certificates or DOC records expiring within 180 days.
              </div>
            ) : (
              alerts.map((alert: any) => (
                <div
                  key={alert.id}
                  className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`h-3.5 w-3.5 shrink-0 ${
                          alert.severity === 'critical'
                            ? 'text-red-600'
                            : alert.severity === 'warning'
                              ? 'text-amber-600'
                              : 'text-sky-600'
                        }`}
                      />
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {alert.title}
                      </p>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400 pl-5">
                      {alert.subtitle} · Expiry {formatDate(alert.dueDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        alert.days < 0
                          ? 'text-red-600 dark:text-red-400'
                          : alert.days <= 15
                            ? 'text-orange-600 dark:text-orange-400'
                            : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {alert.days < 0 ? `Overdue ${Math.abs(alert.days)}d` : `${alert.days}d left`}
                    </span>
                    {alert.vesselId && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onSelectVessel(alert.vesselId)}
                      >
                        Inspect
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </Panel>

        <div className="xl:col-span-5 space-y-6">
          <Panel>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active &amp; Upcoming Surveys
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('surveys')}
                className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
              >
                View All
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingSurveys.length === 0 ? (
                <p className="p-5 text-xs text-slate-500">No pending surveys scheduled.</p>
              ) : (
                upcomingSurveys.slice(0, 4).map((s: any) => {
                  const flag = getFlagTheme(s.flagState);
                  return (
                    <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {s.surveyName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                          <span className={flag.accentText}>{s.vesselName}</span> · {s.surveyLocation}{' '}
                          · {formatDate(s.surveyStartDate)}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          s.status === 'Overdue'
                            ? 'text-red-600 dark:text-red-400'
                            : s.status === 'In Progress'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-700 dark:text-sky-400'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </Panel>

          <Panel>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Planned Dry Dockings &amp; Recent Activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('drydock')}
                className="text-xs font-medium text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
              >
                Dry Dock Plan
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {plannedDryDocks.slice(0, 2).map((d: any) => (
                <div key={d.id} className="px-5 py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {d.vesselName}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {formatDate(d.startDate)} – {formatDate(d.endDate)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {d.shipyard} · {d.location}
                  </p>
                </div>
              ))}
              {recentActivity.slice(0, 3).map((log: any) => (
                <div key={log.id} className="px-5 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {log.userEmail}
                  </span>{' '}
                  · {log.details}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
};
