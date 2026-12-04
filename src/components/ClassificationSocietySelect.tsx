import React from 'react';
import { Select } from './ui/Primitives';

export const IACS_CLASS_SOCIETIES: Array<{ value: string; label: string }> = [
  { value: 'ABS', label: 'ABS — American Bureau of Shipping' },
  { value: 'Bureau Veritas', label: 'BV — Bureau Veritas' },
  { value: 'CCS', label: 'CCS — China Classification Society' },
  { value: 'CRS', label: 'CRS — Croatian Register of Shipping' },
  { value: 'DNV', label: 'DNV — Det Norske Veritas' },
  { value: 'IRS', label: 'IRS — Indian Register of Shipping' },
  { value: 'KR', label: 'KR — Korean Register' },
  { value: "Lloyd's Register", label: "LR — Lloyd's Register" },
  { value: 'ClassNK', label: 'NK — ClassNK (Nippon Kaiji Kyokai)' },
  { value: 'PRS', label: 'PRS — Polski Rejestr Statków' },
  { value: 'RINA', label: 'RINA — Registro Italiano Navale' },
  { value: 'Türk Loydu', label: 'TL — Türk Loydu' },
];

export const NON_IACS_CLASS_SOCIETIES: Array<{ value: string; label: string }> = [
  { value: 'BKI', label: 'BKI — Biro Klasifikasi Indonesia' },
  { value: 'Bulgarian Register of Shipping (BRS)', label: 'BRS — Bulgarian Register of Shipping' },
  { value: 'Cosmos Marine Bureau (CMB)', label: 'CMB — Cosmos Marine Bureau' },
  { value: 'Dromon Bureau of Shipping (DBS)', label: 'DBS — Dromon Bureau of Shipping' },
  { value: 'Global Marine Bureau (GMB)', label: 'GMB — Global Marine Bureau' },
  { value: 'Hellenic Register of Shipping (HRS)', label: 'HRS — Hellenic Register of Shipping' },
  { value: 'Honduras Maritime Bureau (HMB)', label: 'HMB — Honduras Maritime Bureau' },
  { value: 'Intermaritime Certification Services (ICS)', label: 'ICS — Intermaritime Certification Services' },
  { value: 'INSB Class', label: 'INSB — International Naval Surveys Bureau' },
  { value: 'International Register of Shipping (IROS)', label: 'IROS — International Register of Shipping' },
  { value: 'Isthmus Bureau of Shipping (IBS)', label: 'IBS — Isthmus Bureau of Shipping' },
  { value: 'KOMSA', label: 'KOMSA — Korea Maritime Transportation Safety Authority' },
  { value: 'Macosnar Corporation', label: 'Macosnar Corporation' },
  { value: 'Mediterranean Shipping Register (MSR)', label: 'MSR — Mediterranean Shipping Register' },
  { value: 'NASHA', label: 'NASHA — National Shipping Adjusters Inc.' },
  { value: 'Nippon Hakuyohin Kentei Kyokai (HK)', label: 'HK — Nippon Hakuyohin Kentei Kyokai' },
  { value: 'OMCS Class', label: 'OMCS — Overseas Marine Certification Services' },
  { value: 'Panama Bureau of Shipping (PBS)', label: 'PBS — Panama Bureau of Shipping' },
  { value: 'Panama Maritime Documentation Services (PMDS)', label: 'PMDS — Panama Maritime Documentation Services' },
  { value: 'Panama Shipping Registrar (PSR)', label: 'PSR — Panama Shipping Registrar' },
  { value: 'Phoenix Register of Shipping (PHRS)', label: 'PHRS — Phoenix Register of Shipping' },
  { value: 'Qualitas Register of Shipping (QRS)', label: 'QRS — Qualitas Register of Shipping' },
  { value: 'Register of Shipping Albania (RSA)', label: 'RSA — Register of Shipping (Albania)' },
  { value: 'RBNA', label: 'RBNA — Registro Brasileiro de Navios e Aeronaves' },
  { value: 'RINAVE', label: 'RINAVE — Registro Internacional Naval' },
  { value: 'Russian Maritime Register of Shipping (RS)', label: 'RS — Russian Maritime Register of Shipping' },
  { value: 'Russian River Register (RRR)', label: 'RRR — Russian River Register' },
  { value: 'Shipping Register of Ukraine (SRU)', label: 'SRU — Shipping Register of Ukraine' },
  { value: 'Tasneef', label: 'Tasneef — Emirates Classification Society' },
  { value: 'Union Bureau of Shipping (UBS)', label: 'UBS — Union Bureau of Shipping' },
  { value: 'Universal Maritime Bureau (UMB)', label: 'UMB — Universal Maritime Bureau' },
  { value: 'Vietnam Register (VR)', label: 'VR — Vietnam Register' },
  { value: 'Other / Non-Classed', label: 'Other / Non-Classed' },
];

const KNOWN_VALUES = new Set([
  ...IACS_CLASS_SOCIETIES.map((c) => c.value),
  ...NON_IACS_CLASS_SOCIETIES.map((c) => c.value),
]);

interface ClassificationSocietySelectProps {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  id?: string;
}

export const ClassificationSocietySelect: React.FC<ClassificationSocietySelectProps> = ({
  value,
  onChange,
  required,
  id,
}) => {
  const hasCustomValue = Boolean(value && !KNOWN_VALUES.has(value));

  return (
    <Select
      id={id}
      required={required}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {hasCustomValue && <option value={value}>{value}</option>}
      <optgroup label="IACS Member Classification Societies">
        {IACS_CLASS_SOCIETIES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Non-IACS Classification Societies">
        {NON_IACS_CLASS_SOCIETIES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </optgroup>
    </Select>
  );
};
