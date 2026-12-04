import React, { useState } from 'react';
import { Plus, Search, Ship, Trash2, ChevronRight } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select } from './ui/Primitives';
import { getFlagTheme } from '../lib/surveyWindow';
import { apiRequest } from '../lib/api';

interface VesselsViewProps {
  vessels: any[];
  companies: any[];
  isAdmin: boolean;
  onSelectVessel: (vesselId: number) => void;
  onRefresh: () => void;
}

const FLAG_STATES = [
  'Turkey',
  'Panama',
  'Marshall Islands',
  'Liberia',
  'Singapore',
  'Bahamas',
  'Malta',
  'Hong Kong',
  'Cyprus',
  'Greece',
  'Norway',
];

const emptyVesselForm = {
  vesselName: '',
  imoNumber: '',
  mmsi: '',
  callSign: '',
  flagState: 'Turkey',
  classificationSociety: 'ABS',
  vesselType: 'Bulk Carrier',
  yearBuilt: new Date().getUTCFullYear(),
  shipyard: '',
  ownerCompanyId: '',
  managerCompanyId: '',
  loa: '',
  breadth: '',
  depth: '',
  draft: '',
  gt: '',
  nt: '',
  dwt: '',
  mainEngine: '',
  auxiliaryEngines: '',
  propellerType: '',
  customParticulars: [] as Array<{ key: string; value: string }>,
};

export const VesselsView: React.FC<VesselsViewProps> = ({
  vessels,
  companies,
  isAdmin,
  onSelectVessel,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [flagFilter, setFlagFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyVesselForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingVessel, setDeletingVessel] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const activeVessels = vessels.filter((v) => !v.isArchived);
  const filtered = activeVessels.filter((v) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      v.vesselName.toLowerCase().includes(q) ||
      v.imoNumber.toLowerCase().includes(q) ||
      v.classificationSociety.toLowerCase().includes(q) ||
      v.flagState.toLowerCase().includes(q);
    const matchesFlag = flagFilter === 'All' || v.flagState === flagFilter;
    return matchesSearch && matchesFlag;
  });

  const owners = companies.filter((c) => c.companyType === 'Owner');
  const managers = companies.filter((c) => c.companyType === 'Manager');

  const handleAddCustomField = () => {
    setForm({
      ...form,
      customParticulars: [...form.customParticulars, { key: '', value: '' }],
    });
  };

  const handleCreateVessel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/vessels', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          yearBuilt: Number(form.yearBuilt),
          ownerCompanyId: form.ownerCompanyId ? Number(form.ownerCompanyId) : null,
          managerCompanyId: form.managerCompanyId ? Number(form.managerCompanyId) : null,
          gt: Number(form.gt) || 0,
          nt: Number(form.nt) || 0,
          dwt: Number(form.dwt) || 0,
          customParticulars: form.customParticulars.filter((p) => p.key.trim() && p.value.trim()),
        }),
      });
      setModalOpen(false);
      setForm(emptyVesselForm);
      onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Failed to register vessel');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVessel = async () => {
    if (!deletingVessel) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiRequest(`/api/vessels/${deletingVessel.id}`, {
        method: 'DELETE',
      });
      setDeletingVessel(null);
      onRefresh();
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete vessel');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search vessel name, IMO, class society..."
              className="pl-9"
            />
          </div>
          <Select
            value={flagFilter}
            onChange={(e) => setFlagFilter(e.target.value)}
            className="w-48"
          >
            <option value="All">All Flag States</option>
            {Array.from(new Set(activeVessels.map((v) => v.flagState))).map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
        </div>

        {isAdmin && (
          <Button
            onClick={() => {
              setForm(emptyVesselForm);
              setError(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Register Vessel
          </Button>
        )}
      </div>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-3">Vessel &amp; IMO</th>
                <th className="px-4 py-3">Flag State Theme</th>
                <th className="px-4 py-3">Class / Type</th>
                <th className="px-4 py-3">Owner / Manager</th>
                <th className="px-4 py-3 text-right">DWT / GT</th>
                <th className="px-4 py-3 text-right">Certificates</th>
                <th className="px-4 py-3 text-right">Open Remarks</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-500">
                    No active vessels match your search filters.
                  </td>
                </tr>
              ) : (
                filtered.map((v) => {
                  const flag = getFlagTheme(v.flagState);
                  return (
                    <tr
                      key={v.id}
                      onClick={() => onSelectVessel(v.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-white text-xs font-semibold shrink-0"
                            style={{ backgroundColor: flag.hex }}
                          >
                            {flag.code}
                          </div>
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {v.vesselName}
                            </p>
                            <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              IMO {v.imoNumber} · MMSI {v.mmsi}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs font-medium ${flag.accentText}`}>
                          {v.flagState}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          {flag.name} Theme · {v.callSign}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800 dark:text-slate-200 font-medium">
                          {v.classificationSociety}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {v.vesselType} ({v.yearBuilt})
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        <div className="truncate max-w-[200px]">
                          Owner: {v.ownerCompany?.companyName || '—'}
                        </div>
                        <div className="truncate max-w-[200px]">
                          Mgr: {v.managerCompany?.companyName || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                        <div>{(v.dwt || 0).toLocaleString()} t</div>
                        <div className="text-slate-500">{(v.gt || 0).toLocaleString()} GT</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        <span className="text-slate-900 dark:text-slate-100 font-semibold">
                          {v.stats?.activeCertificates ?? 0}
                        </span>
                        {(v.stats?.overdueCertificates ?? 0) > 0 && (
                          <span className="block text-red-600 dark:text-red-400">
                            {v.stats.overdueCertificates} Overdue
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        <span
                          className={
                            (v.stats?.openRemarks ?? 0) > 0
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : 'text-slate-500'
                          }
                        >
                          {v.stats?.openRemarks ?? 0}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400">
                            Open
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                          {isAdmin && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteError(null);
                                setDeletingVessel(v);
                              }}
                              aria-label={`Delete ${v.vesselName}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register New Vessel"
        subtitle="Complete mandatory vessel identification, ship particulars, and custom technical fields"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreateVessel} className="space-y-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3 flex items-center gap-2">
              <Ship className="h-3.5 w-3.5" />
              Mandatory Vessel Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <FieldLabel required>Vessel Name</FieldLabel>
                <Input
                  required
                  value={form.vesselName}
                  onChange={(e) => setForm({ ...form, vesselName: e.target.value })}
                  placeholder="M/V..."
                />
              </div>
              <div>
                <FieldLabel required>IMO Number</FieldLabel>
                <Input
                  required
                  value={form.imoNumber}
                  onChange={(e) => setForm({ ...form, imoNumber: e.target.value })}
                  placeholder="9845210"
                />
              </div>
              <div>
                <FieldLabel required>MMSI</FieldLabel>
                <Input
                  required
                  value={form.mmsi}
                  onChange={(e) => setForm({ ...form, mmsi: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel required>Call Sign</FieldLabel>
                <Input
                  required
                  value={form.callSign}
                  onChange={(e) => setForm({ ...form, callSign: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel required>Flag State</FieldLabel>
                <Select
                  value={form.flagState}
                  onChange={(e) => setForm({ ...form, flagState: e.target.value })}
                >
                  {FLAG_STATES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel required>Classification Society</FieldLabel>
                <Select
                  value={form.classificationSociety}
                  onChange={(e) => setForm({ ...form, classificationSociety: e.target.value })}
                >
                  <option value="ABS">ABS</option>
                  <option value="DNV">DNV</option>
                  <option value="Lloyd's Register">Lloyd's Register</option>
                  <option value="ClassNK">ClassNK</option>
                  <option value="Bureau Veritas">Bureau Veritas</option>
                  <option value="RINA">RINA</option>
                  <option value="Türk Loydu">Türk Loydu</option>
                </Select>
              </div>
              <div>
                <FieldLabel required>Vessel Type</FieldLabel>
                <Input
                  required
                  value={form.vesselType}
                  onChange={(e) => setForm({ ...form, vesselType: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel required>Year Built</FieldLabel>
                <Input
                  type="number"
                  required
                  value={form.yearBuilt}
                  onChange={(e) => setForm({ ...form, yearBuilt: Number(e.target.value) })}
                />
              </div>
              <div>
                <FieldLabel required>Shipyard</FieldLabel>
                <Input
                  required
                  value={form.shipyard}
                  onChange={(e) => setForm({ ...form, shipyard: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel required>Owner Company</FieldLabel>
                <Select
                  required
                  value={form.ownerCompanyId}
                  onChange={(e) => setForm({ ...form, ownerCompanyId: e.target.value })}
                >
                  <option value="">Select Owner...</option>
                  {owners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.companyName}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel required>Manager Company</FieldLabel>
                <Select
                  required
                  value={form.managerCompanyId}
                  onChange={(e) => setForm({ ...form, managerCompanyId: e.target.value })}
                >
                  <option value="">Select Manager...</option>
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.companyName}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Ship Particulars &amp; Machinery
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div>
                <FieldLabel>LOA</FieldLabel>
                <Input
                  value={form.loa}
                  onChange={(e) => setForm({ ...form, loa: e.target.value })}
                  placeholder="189.99 m"
                />
              </div>
              <div>
                <FieldLabel>Breadth</FieldLabel>
                <Input
                  value={form.breadth}
                  onChange={(e) => setForm({ ...form, breadth: e.target.value })}
                  placeholder="32.26 m"
                />
              </div>
              <div>
                <FieldLabel>Depth</FieldLabel>
                <Input
                  value={form.depth}
                  onChange={(e) => setForm({ ...form, depth: e.target.value })}
                  placeholder="18.00 m"
                />
              </div>
              <div>
                <FieldLabel>Draft</FieldLabel>
                <Input
                  value={form.draft}
                  onChange={(e) => setForm({ ...form, draft: e.target.value })}
                  placeholder="12.80 m"
                />
              </div>
              <div>
                <FieldLabel>Gross Tonnage (GT)</FieldLabel>
                <Input
                  type="number"
                  value={form.gt}
                  onChange={(e) => setForm({ ...form, gt: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel>Net Tonnage (NT)</FieldLabel>
                <Input
                  type="number"
                  value={form.nt}
                  onChange={(e) => setForm({ ...form, nt: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel>Deadweight (DWT)</FieldLabel>
                <Input
                  type="number"
                  value={form.dwt}
                  onChange={(e) => setForm({ ...form, dwt: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel>Propeller Type</FieldLabel>
                <Input
                  value={form.propellerType}
                  onChange={(e) => setForm({ ...form, propellerType: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <FieldLabel>Main Engine</FieldLabel>
                <Input
                  value={form.mainEngine}
                  onChange={(e) => setForm({ ...form, mainEngine: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <FieldLabel>Auxiliary Engines</FieldLabel>
                <Input
                  value={form.auxiliaryEngines}
                  onChange={(e) => setForm({ ...form, auxiliaryEngines: e.target.value })}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Additional Dynamic Particulars
              </h3>
              <Button type="button" size="sm" variant="outline" onClick={handleAddCustomField}>
                <Plus className="h-3.5 w-3.5" />
                Add Custom Field
              </Button>
            </div>
            {form.customParticulars.length === 0 ? (
              <p className="text-xs text-slate-500">
                Add unlimited vessel-specific fields (e.g., BWTS Model, Ice Class, Scrubber, P&amp;I Club).
              </p>
            ) : (
              <div className="space-y-2">
                {form.customParticulars.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      placeholder="Field Name"
                      value={item.key}
                      onChange={(e) => {
                        const next = [...form.customParticulars];
                        next[idx] = { ...next[idx], key: e.target.value };
                        setForm({ ...form, customParticulars: next });
                      }}
                    />
                    <Input
                      placeholder="Value"
                      value={item.value}
                      onChange={(e) => {
                        const next = [...form.customParticulars];
                        next[idx] = { ...next[idx], value: e.target.value };
                        setForm({ ...form, customParticulars: next });
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setForm({
                          ...form,
                          customParticulars: form.customParticulars.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-600" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Registering...' : 'Save Vessel'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deletingVessel)}
        onClose={() => setDeletingVessel(null)}
        title="Delete Vessel"
        subtitle={deletingVessel ? `${deletingVessel.vesselName} (IMO ${deletingVessel.imoNumber})` : ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          {deleteError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {deleteError}
            </div>
          )}
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to permanently delete{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {deletingVessel?.vesselName}
            </strong>
            ? This will remove the vessel along with its certificates, surveys, dry dock records,
            remarks, and uploaded documents.
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setDeletingVessel(null)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" disabled={deleting} onClick={handleDeleteVessel}>
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? 'Deleting...' : 'Delete Vessel'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
