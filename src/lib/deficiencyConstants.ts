export const MARITIME_CONVENTIONS = [
  'ISM',
  'ISPS',
  'MLC',
  'SOLAS',
  'MARPOL',
  'STCW',
  'Load Line',
  'COLREG',
  'BWM',
  'PSC / Flag',
  'Class',
  'Other',
] as const;

export type MaritimeConvention = (typeof MARITIME_CONVENTIONS)[number];

export const ACTIVE_REMARK_STATUSES = [
  'Open',
  'Rectified within 30 days',
  'Rectify within 14 days',
  'Rectify before departure',
  'Next Port',
] as const;

export type ActiveRemarkStatus = (typeof ACTIVE_REMARK_STATUSES)[number];
