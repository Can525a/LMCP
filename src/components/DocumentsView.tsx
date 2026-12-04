import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, Plus, Upload } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Panel, Select } from './ui/Primitives';
import { apiFetchBlob, apiRequest } from '../lib/api';
import { formatBytes } from '../lib/utils';

export async function previewOrDownloadDocument(
  docId: number,
  mode: 'preview' | 'download'
): Promise<any | null> {
  const [meta, blob] = await Promise.all([
    apiRequest(`/api/documents/${docId}/download?meta=1`),
    apiFetchBlob(`/api/documents/${docId}/content`),
  ]);

  const blobUrl = URL.createObjectURL(blob);

  if (mode === 'download') {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = meta.fileName || 'document';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15_000);
    return null;
  }

  return { ...meta, blobUrl };
}

export const DocumentUploadModal: React.FC<{
  open: boolean;
  onClose: () => void;
  vessels: any[];
  defaultVesselId?: number;
  defaultCertificateId?: number;
  onUploaded: () => void;
}> = ({ open, onClose, vessels, defaultVesselId, defaultCertificateId, onUploaded }) => {
  const [vesselId, setVesselId] = useState<string>(defaultVesselId ? String(defaultVesselId) : '');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [storageConfig, setStorageConfig] = useState<{
    provider: 'gcs' | 'postgres';
    maxFileSizeBytes: number;
  }>({
    provider: 'postgres',
    maxFileSizeBytes: 5 * 1024 * 1024,
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    apiRequest('/api/storage/config')
      .then((cfg) => {
        if (cfg && typeof cfg.maxFileSizeBytes === 'number') {
          setStorageConfig(cfg);
        }
      })
      .catch(() => {});
  }, [open]);

  const getFileTypeFromName = (name: string): string | null => {
    const ext = name.split('.').pop()?.toUpperCase();
    if (ext === 'JPEG') return 'JPG';
    if (ext && ['PDF', 'DOCX', 'XLSX', 'JPG', 'PNG'].includes(ext)) return ext;
    return null;
  };

  const maxSizeMb = Math.round(storageConfig.maxFileSizeBytes / (1024 * 1024));

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const fileType = getFileTypeFromName(file.name);
    if (!fileType) {
      setError('Unsupported format. Allowed: PDF, DOCX, XLSX, JPG, PNG.');
      return;
    }
    if (file.size > storageConfig.maxFileSizeBytes) {
      setError(`File size exceeds ${maxSizeMb} MB maximum upload limit.`);
      return;
    }

    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('fileName', file.name);
      formData.append('fileType', fileType);
      formData.append('mimeType', file.type || 'application/octet-stream');
      if (vesselId || defaultVesselId) {
        formData.append('vesselId', String(vesselId || defaultVesselId));
      }
      if (defaultCertificateId) {
        formData.append('certificateId', String(defaultCertificateId));
      }

      await apiRequest('/api/documents', {
        method: 'POST',
        body: formData,
      });
      setFile(null);
      onUploaded();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Upload Compliance Document"
      subtitle={`Supported formats: PDF, DOCX, XLSX, JPG, PNG (Max ${maxSizeMb} MB)`}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleUpload} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}
        {!defaultVesselId && (
          <div>
            <FieldLabel>Assign to Vessel</FieldLabel>
            <Select value={vesselId} onChange={(e) => setVesselId(e.target.value)}>
              <option value="">Fleet-Wide Document</option>
              {vessels.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vesselName} (IMO {v.imoNumber})
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <FieldLabel required>Select File</FieldLabel>
          <Input
            type="file"
            accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            required
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={uploading || !file}>
            <Upload className="h-4 w-4" />
            {uploading ? 'Uploading...' : 'Upload Document'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export const DocumentsView: React.FC<{
  documents: any[];
  vessels: any[];
  canUpload: boolean;
  onRefresh: () => void;
}> = ({ documents, vessels, canUpload, onRefresh }) => {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [typeFilter, setTypeFilter] = useState('ALL');

  useEffect(() => {
    const url = previewDoc?.blobUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [previewDoc]);

  const filtered = documents.filter(
    (d) => typeFilter === 'ALL' || d.fileType === typeFilter
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {['ALL', 'PDF', 'DOCX', 'XLSX', 'JPG', 'PNG'].map((ft) => (
            <button
              key={ft}
              type="button"
              onClick={() => setTypeFilter(ft)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                typeFilter === ft
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
              }`}
            >
              {ft}
            </button>
          ))}
        </div>

        {canUpload && (
          <Button onClick={() => setUploadOpen(true)}>
            <Plus className="h-4 w-4" />
            Upload Document
          </Button>
        )}
      </div>

      <Panel className="overflow-hidden">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
              <th className="px-4 py-3">Document Name</th>
              <th className="px-4 py-3">Vessel</th>
              <th className="px-4 py-3">Format</th>
              <th className="px-4 py-3 text-right">Size</th>
              <th className="px-4 py-3">Uploaded By</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                  No documents found. Upload PDF, DOCX, XLSX, JPG, or PNG records.
                </td>
              </tr>
            ) : (
              filtered.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-slate-400" />
                    {doc.fileName}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                    {doc.vesselName}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{doc.fileType}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {formatBytes(doc.fileSize)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{doc.uploadedBy}</td>
                  <td className="px-4 py-3 text-right space-x-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const full = await previewOrDownloadDocument(doc.id, 'preview');
                        if (full) setPreviewDoc(full);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => previewOrDownloadDocument(doc.id, 'download')}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Panel>

      <DocumentUploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        vessels={vessels}
        onUploaded={onRefresh}
      />

      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.fileName || 'Preview'}
        maxWidth="max-w-4xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            {previewDoc.fileType === 'PDF' ? (
              <iframe
                src={previewDoc.blobUrl}
                title={previewDoc.fileName}
                className="w-full h-[540px] rounded-lg border border-slate-200 dark:border-slate-800"
              />
            ) : previewDoc.fileType === 'JPG' || previewDoc.fileType === 'PNG' ? (
              <img
                src={previewDoc.blobUrl}
                alt={previewDoc.fileName}
                className="max-h-[540px] mx-auto rounded-lg"
              />
            ) : (
              <div className="p-8 text-center text-sm text-slate-600 dark:text-slate-400">
                Inline browser preview supports PDF, JPG, and PNG files. Click Download to view this{' '}
                {previewDoc.fileType} file locally.
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={() => previewOrDownloadDocument(previewDoc.id, 'download')}>
                Download File
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
