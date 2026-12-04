export type SurveyType = 'Annual' | 'Intermediate' | 'N/A';

export interface SurveyWindowResult {
  surveyWindowStart: string | null;
  surveyWindowEnd: string | null;
  intermediateDueDate: string | null;
}

function addMonthsClamped(isoDate: string, months: number): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [year, month, day] = parts;
  const targetDate = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  const finalDate = new Date(
    Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), clampedDay)
  );
  return finalDate.toISOString().slice(0, 10);
}

/**
 * SRS Section 13: Automatic Survey Window Logic
 * Annual Survey: Expiry 15 Mar 2027 -> Start 15 Dec 2026 (-3 mo), End 15 Jun 2027 (+3 mo)
 * Intermediate Survey: Expiry 15 Mar 2031 -> Intermediate Due 15 Sep 2028 (-30 mo / 2.5 yr prior),
 *   Start 15 Mar 2028 (-6 mo from Intermediate Due), End 15 Mar 2029 (+6 mo from Intermediate Due)
 * Not Applicable (N/A): null
 */
export function calculateSurveyWindow(
  expiryDate: string,
  surveyType: SurveyType | string
): SurveyWindowResult {
  if (!expiryDate || surveyType === 'N/A') {
    return {
      surveyWindowStart: null,
      surveyWindowEnd: null,
      intermediateDueDate: null,
    };
  }

  if (surveyType === 'Annual') {
    return {
      surveyWindowStart: addMonthsClamped(expiryDate, -3),
      surveyWindowEnd: addMonthsClamped(expiryDate, 3),
      intermediateDueDate: null,
    };
  }

  if (surveyType === 'Intermediate') {
    // 5-year full-term midpoint is -30 months (2.5 years) before expiry
    const intermediateDueDate = addMonthsClamped(expiryDate, -30);
    return {
      intermediateDueDate,
      surveyWindowStart: addMonthsClamped(intermediateDueDate, -6),
      surveyWindowEnd: addMonthsClamped(intermediateDueDate, 6),
    };
  }

  return {
    surveyWindowStart: null,
    surveyWindowEnd: null,
    intermediateDueDate: null,
  };
}

export interface FlagTheme {
  name: string;
  hex: string;
  badgeBg: string;
  badgeText: string;
  accentBg: string;
  accentText: string;
  border: string;
  ring: string;
  code: string;
}

/**
 * SRS Section 9: Flag Color System
 * Turkey -> Red, Panama -> Blue, Marshall Islands -> Purple, Liberia -> Dark Blue,
 * Singapore -> Green, Bahamas -> Cyan, Malta -> Orange, Hong Kong -> Gold, Others -> Grey
 */
export function getFlagTheme(flagState: string): FlagTheme {
  const normalized = (flagState || '').trim().toLowerCase();
  if (normalized.includes('turkey') || normalized.includes('türkiye')) {
    return {
      name: 'Red',
      hex: '#DC2626',
      badgeBg: 'bg-red-50 dark:bg-red-950/50',
      badgeText: 'text-red-700 dark:text-red-300',
      accentBg: 'bg-red-600',
      accentText: 'text-red-600 dark:text-red-400',
      border: 'border-red-200 dark:border-red-900/60',
      ring: 'ring-red-500/20',
      code: 'TR',
    };
  }
  if (normalized.includes('panama')) {
    return {
      name: 'Blue',
      hex: '#2563EB',
      badgeBg: 'bg-blue-50 dark:bg-blue-950/50',
      badgeText: 'text-blue-700 dark:text-blue-300',
      accentBg: 'bg-blue-600',
      accentText: 'text-blue-600 dark:text-blue-400',
      border: 'border-blue-200 dark:border-blue-900/60',
      ring: 'ring-blue-500/20',
      code: 'PA',
    };
  }
  if (normalized.includes('marshall')) {
    return {
      name: 'Purple',
      hex: '#7C3AED',
      badgeBg: 'bg-violet-50 dark:bg-violet-950/50',
      badgeText: 'text-violet-700 dark:text-violet-300',
      accentBg: 'bg-violet-600',
      accentText: 'text-violet-600 dark:text-violet-400',
      border: 'border-violet-200 dark:border-violet-900/60',
      ring: 'ring-violet-500/20',
      code: 'MH',
    };
  }
  if (normalized.includes('liberia')) {
    return {
      name: 'Dark Blue',
      hex: '#1E3A8A',
      badgeBg: 'bg-indigo-50 dark:bg-indigo-950/60',
      badgeText: 'text-indigo-900 dark:text-indigo-200',
      accentBg: 'bg-indigo-900',
      accentText: 'text-indigo-900 dark:text-indigo-300',
      border: 'border-indigo-200 dark:border-indigo-900/60',
      ring: 'ring-indigo-900/20',
      code: 'LR',
    };
  }
  if (normalized.includes('singapore')) {
    return {
      name: 'Green',
      hex: '#16A34A',
      badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50',
      badgeText: 'text-emerald-700 dark:text-emerald-300',
      accentBg: 'bg-emerald-600',
      accentText: 'text-emerald-600 dark:text-emerald-400',
      border: 'border-emerald-200 dark:border-emerald-900/60',
      ring: 'ring-emerald-500/20',
      code: 'SG',
    };
  }
  if (normalized.includes('bahamas')) {
    return {
      name: 'Cyan',
      hex: '#0891B2',
      badgeBg: 'bg-cyan-50 dark:bg-cyan-950/50',
      badgeText: 'text-cyan-700 dark:text-cyan-300',
      accentBg: 'bg-cyan-600',
      accentText: 'text-cyan-600 dark:text-cyan-400',
      border: 'border-cyan-200 dark:border-cyan-900/60',
      ring: 'ring-cyan-500/20',
      code: 'BS',
    };
  }
  if (normalized.includes('malta')) {
    return {
      name: 'Orange',
      hex: '#EA580C',
      badgeBg: 'bg-orange-50 dark:bg-orange-950/50',
      badgeText: 'text-orange-700 dark:text-orange-300',
      accentBg: 'bg-orange-600',
      accentText: 'text-orange-600 dark:text-orange-400',
      border: 'border-orange-200 dark:border-orange-900/60',
      ring: 'ring-orange-500/20',
      code: 'MT',
    };
  }
  if (normalized.includes('hong kong')) {
    return {
      name: 'Gold',
      hex: '#CA8A04',
      badgeBg: 'bg-amber-50 dark:bg-amber-950/50',
      badgeText: 'text-amber-700 dark:text-amber-300',
      accentBg: 'bg-amber-600',
      accentText: 'text-amber-600 dark:text-amber-400',
      border: 'border-amber-200 dark:border-amber-900/60',
      ring: 'ring-amber-500/20',
      code: 'HK',
    };
  }
  return {
    name: 'Grey',
    hex: '#475569',
    badgeBg: 'bg-slate-100 dark:bg-slate-800/70',
    badgeText: 'text-slate-700 dark:text-slate-300',
    accentBg: 'bg-slate-600',
    accentText: 'text-slate-600 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    ring: 'ring-slate-500/20',
    code: flagState ? flagState.slice(0, 2).toUpperCase() : 'FL',
  };
}

export function daysUntil(isoDate: string): number {
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 9999;
  const targetUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  return Math.floor((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function getExpiryTier(isoDate: string): {
  label: string;
  bucket: 'overdue' | '7' | '15' | '30' | '60' | '90' | '180' | 'valid';
  days: number;
} {
  const days = daysUntil(isoDate);
  if (days < 0) return { label: `Overdue ${Math.abs(days)}d`, bucket: 'overdue', days };
  if (days <= 7) return { label: `Due in ${days}d`, bucket: '7', days };
  if (days <= 15) return { label: `Due in ${days}d`, bucket: '15', days };
  if (days <= 30) return { label: `Due in ${days}d`, bucket: '30', days };
  if (days <= 60) return { label: `Due in ${days}d`, bucket: '60', days };
  if (days <= 90) return { label: `Due in ${days}d`, bucket: '90', days };
  if (days <= 180) return { label: `Due in ${days}d`, bucket: '180', days };
  return { label: 'Valid', bucket: 'valid', days };
}
