import React, { useState } from 'react';
import { Archive, Pencil, Plus, Search } from 'lucide-react';
import { Button, Input, Panel, Select } from './ui/Primitives';
import { formatDate } from '../lib/utils';
import { getExpiryTier, getFlagTheme } from '../lib/surveyWindow';
import { apiRequest } from '../lib/api';
import { CertificateFormModal } from './CertificateFormModal';

interface CertificatesViewProps {
  certificates: any[];
  vessels: any[];
  canEdit: boolean;
  initialBucketFilter?: string;
  onSelectVessel: (vesselId: number) => void;
  onRefresh: () => void;
}

export const CertificatesView: React.FC<CertificatesViewProps> = ({
  certificates,
  vessels,
  canEdit,
  initialBucketFilter = 'all',
  onSelectVessel,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [bucketFilter, setBucketFilter] = useState(initialBucketFilter);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<any>(null);

  const activeCerts = certificates.filter((c) => !c.isArchived);

  const filtered = activeCerts.filter((c) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      c.certificateName.toLowerCase().includes(q) ||
      c.certificateNumber.toLowerCase().includes(q) ||
      c.vesselName.toLowerCase().includes(q);
    const matchesCat = categoryFilter === 'all' || c.category === categoryFilter;
    const tier = getExpiryTier(c.expiryDate);
    let matchesBucket = true;
    if (bucketFilter === 'overdue') matchesBucket = tier.days < 0;
    else if (bucketFilter !== 'all') {
      const limit = Number(bucketFilter);
      matchesBucket = tier.days >= 0 && tier.days <= limit;
    }
    return matchesSearch && matchesCat && matchesBucket;
  });

  const handleArchive = async (c: any) => {
    const tier = getExpiryTier(c.expiryDate);
    await apiRequest(`/api/certificates/${c.id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ archiveReason: tier.days < 0 ? 'Expired' : 'Replaced' }),
    });
    onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search certificate, number, vessel..."
              className="pl-9"
            />
          </div>
          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-56"
          >
            <option value="all">All Categories (A, B, C)</option>
            <option value="CATEGORY_A_FLAG">Category A – Flag Certificates</option>
            <option value="CATEGORY_B_CLASS">Category B – Class Statutory</option>
            <option value="CATEGORY_C_MANUAL">Category C – Manual Plan Approvals</option>
          </Select>
          <Select
            value={bucketFilter}
            onChange={(e) => setBucketFilter(e.target.value)}
            className="w-44"
          >
            <option value="all">All Expiry Dates</option>
            <option value="overdue">Overdue Only</option>
            <option value="7">Expiring &le; 7 Days</option>
            <option value="15">Expiring &le; 15 Days</option>
            <option value="30">Expiring &le; 30 Days</option>
            <option value="60">Expiring &le; 60 Days</option>
            <option value="90">Expiring &le; 90 Days</option>
            <option value="180">Expiring &le; 180 Days</option>
          </Select>
        </div>

        {canEdit && (
          <Button
            onClick={() => {
              setEditingCert(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Certificate
          </Button>
        )}
      </div>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-3">Vessel</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Certificate Name &amp; No.</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Expiry</th>
                <th className="px-4 py-3">Survey Window</th>
                <th className="px-4 py-3">Alert State</th>
                {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    No active certificates match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const flag = getFlagTheme(c.flagState);
                  const tier = getExpiryTier(c.expiryDate);
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onSelectVessel(c.vesselId)}
                          className="text-left font-medium text-slate-900 hover:underline dark:text-slate-100 cursor-pointer"
                        >
                          {c.vesselName}
                        </button>
                        <div className={`text-[11px] ${flag.accentText}`}>{c.flagState}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {c.category === 'CATEGORY_A_FLAG'
                          ? 'A · Flag'
                          : c.category === 'CATEGORY_B_CLASS'
                            ? 'B · Class'
                            : 'C · Manual Plan'}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100 text-sm">
                          {c.certificateName}
                        </p>
                        <p className="font-mono text-slate-500 tabular-nums">
                          {c.certificateNumber} · {c.classificationSociety}
                        </p>
                      </td>
                      <td className="px-4 py-3">{c.status}</td>
                      <td className="px-4 py-3 font-mono tabular-nums font-semibold">
                        {formatDate(c.expiryDate)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {c.surveyWindowStart
                          ? `${formatDate(c.surveyWindowStart)} – ${formatDate(c.surveyWindowEnd)}`
                          : 'N/A'}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums font-semibold">
                        <span
                          className={
                            tier.days < 0 || tier.days <= 7
                              ? 'text-red-600 dark:text-red-400'
                              : tier.days <= 30
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {tier.label}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3 text-right space-x-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingCert(c);
                              setModalOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleArchive(c)}
                            title="Archive Certificate"
                          >
                            <Archive className="h-3.5 w-3.5 text-slate-500" />
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <CertificateFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        vessels={vessels}
        editingCert={editingCert}
        onSaved={onRefresh}
      />
    </div>
  );
};
