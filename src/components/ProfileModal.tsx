import React, { useEffect, useRef, useState } from 'react';
import { Camera, Trash2, User } from 'lucide-react';
import { Button, FieldLabel, Input, Modal, Select, Textarea } from './ui/Primitives';
import { apiRequest } from '../lib/api';

const DEFAULT_AVATAR_URL = '/src/assets/images/avatar_superintendent_1796371341761.jpg';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: any | null;
  mode: 'self' | 'admin';
  isCurrentUser?: boolean;
  onSaved: (updatedUser: any) => void;
}

async function processAvatarFile(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a PNG, JPG, or WebP image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Selected file is too large. Maximum original file size is 10 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
    image.src = rawDataUrl;
  });

  const maxDim = 400;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.max(1, Math.round((height * maxDim) / width));
      width = maxDim;
    } else {
      width = Math.max(1, Math.round((width * maxDim) / height));
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable to process the photo.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  if (file.type === 'image/png') {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= 1_500_000) {
      return pngUrl;
    }
  }

  return canvas.toDataURL('image/jpeg', 0.86);
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  onClose,
  user,
  mode,
  isCurrentUser = false,
  onSaved,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [phone, setPhone] = useState('');
  const [officeLocation, setOfficeLocation] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [role, setRole] = useState('Viewer');
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState(60);

  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user) return;
    setFullName(user.fullName || '');
    setUsername(user.username || '');
    setJobTitle(user.jobTitle || '');
    setDepartment(user.department || '');
    setPhone(user.phone || '');
    setOfficeLocation(user.officeLocation || '');
    setBio(user.bio || '');
    setAvatarUrl(user.avatarUrl || '');
    setRole(user.role || 'Viewer');
    setMfaEnabled(Boolean(user.mfaEnabled));
    setSessionTimeoutMinutes(Number(user.sessionTimeoutMinutes) || 60);
    setPreviewError(false);
    setError(null);
  }, [open, user]);

  if (!user) return null;

  const initials = (fullName || user.fullName || user.email || 'LM')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0])
    .join('')
    .toUpperCase();

  const displayedPhoto = avatarUrl || (isCurrentUser ? DEFAULT_AVATAR_URL : '');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoProcessing(true);
    setError(null);
    try {
      const processed = await processAvatarFile(file);
      setAvatarUrl(processed);
      setPreviewError(false);
    } catch (err: any) {
      setError(err?.message || 'Failed to process profile photo.');
    } finally {
      setPhotoProcessing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !username.trim()) {
      setError('Full Name and Username are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {
        fullName: fullName.trim(),
        username: username.trim(),
        jobTitle: jobTitle.trim(),
        department: department.trim(),
        phone: phone.trim(),
        officeLocation: officeLocation.trim(),
        bio: bio.trim(),
        avatarUrl,
        mfaEnabled,
        sessionTimeoutMinutes,
      };
      if (mode === 'admin') {
        payload.role = role;
      }

      if (mode === 'self') {
        const res = await apiRequest<{ user: any }>('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onSaved(res.user);
      } else {
        const updated = await apiRequest<any>(`/api/users/${user.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        onSaved(updated);
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'self' ? 'Edit Personal Profile' : `Edit User Profile — ${user.fullName}`}
      subtitle="Update personal contact information, profile photo, and session security settings"
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Profile Photo Upload Section */}
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          {displayedPhoto && !previewError ? (
            <img
              src={displayedPhoto}
              alt={fullName || user.fullName}
              onError={() => setPreviewError(true)}
              className="h-20 w-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="h-20 w-20 rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-700 dark:bg-slate-800 flex items-center justify-center text-lg font-bold text-slate-700 dark:text-slate-200 shrink-0">
              {initials || <User className="h-7 w-7" />}
            </div>
          )}

          <div className="flex-1 min-w-[200px] space-y-2">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Profile Photo
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PNG, JPG, or WebP. Automatically resized to 400×400 px for fast fleet sync.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={photoProcessing}
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="h-3.5 w-3.5" />
                {photoProcessing ? 'Processing...' : avatarUrl ? 'Change Photo' : 'Upload Photo'}
              </Button>
              {avatarUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setAvatarUrl('');
                    setPreviewError(false);
                  }}
                  className="text-red-600 hover:text-red-700 dark:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Photo
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Personal Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Full Name</FieldLabel>
            <Input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Eng. Mevlüt Can Aynacı"
            />
          </div>
          <div>
            <FieldLabel required>Username</FieldLabel>
            <Input
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. mcaynaci"
            />
          </div>
          <div>
            <FieldLabel>Corporate Email</FieldLabel>
            <Input
              value={user.email || ''}
              disabled
              className="opacity-70 cursor-not-allowed bg-slate-50 dark:bg-slate-900"
            />
          </div>
          <div>
            <FieldLabel>Job Title / Rank</FieldLabel>
            <Input
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g. Fleet Technical Superintendent"
            />
          </div>
          <div>
            <FieldLabel>Department</FieldLabel>
            <Input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. Technical & Compliance"
            />
          </div>
          <div>
            <FieldLabel>Phone Number</FieldLabel>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +90 212 555 0140"
            />
          </div>
          <div>
            <FieldLabel>Office / Home Port</FieldLabel>
            <Input
              value={officeLocation}
              onChange={(e) => setOfficeLocation(e.target.value)}
              placeholder="e.g. Istanbul HQ / Tuzla"
            />
          </div>
          <div>
            <FieldLabel>Assigned Role</FieldLabel>
            {mode === 'admin' ? (
              <Select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="Administrator">Administrator</option>
                <option value="Survey Manager">Survey Manager</option>
                <option value="Surveyor">Surveyor</option>
                <option value="Viewer">Viewer</option>
              </Select>
            ) : (
              <Input
                value={user.role || 'Viewer'}
                disabled
                className="opacity-70 cursor-not-allowed bg-slate-50 dark:bg-slate-900"
              />
            )}
          </div>
          <div className="sm:col-span-2">
            <FieldLabel>Bio &amp; Maritime Qualifications</FieldLabel>
            <Textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="ISM/ISPS/MLC Lead Auditor, dry dock & statutory survey supervision notes..."
            />
          </div>
        </div>

        {/* Security Preferences */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <div>
            <FieldLabel>Session Inactivity Timeout</FieldLabel>
            <Select
              value={String(sessionTimeoutMinutes)}
              onChange={(e) => setSessionTimeoutMinutes(Number(e.target.value))}
            >
              <option value="15">15 minutes</option>
              <option value="30">30 minutes</option>
              <option value="60">60 minutes</option>
              <option value="120">120 minutes</option>
            </Select>
          </div>
          <div className="flex items-end pb-1.5">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mfaEnabled}
                onChange={(e) => setMfaEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              Require MFA verification on sign-in
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || photoProcessing}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
