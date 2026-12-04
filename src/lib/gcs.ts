import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Storage } from '@google-cloud/storage';
import type { Response } from 'express';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

export const GCS_MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB per file when GCS is active
export const DB_FALLBACK_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB fallback when GCS_BUCKET is unset

let cachedStorage: Storage | null = null;

export function getGcsBucketName(): string {
  return (process.env.GCS_BUCKET || '').trim();
}

export function isGcsConfigured(): boolean {
  return Boolean(getGcsBucketName());
}

export function getGcsClient(): Storage {
  if (cachedStorage) return cachedStorage;

  const rawJson = (process.env.GCS_SERVICE_ACCOUNT_JSON || '').trim();
  const explicitProjectId = (process.env.GCS_PROJECT_ID || '').trim();
  const defaultProjectId = explicitProjectId || firebaseConfig.projectId;

  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      cachedStorage = new Storage({
        projectId: parsed.project_id || defaultProjectId,
        credentials: {
          client_email: parsed.client_email,
          private_key: parsed.private_key,
        },
      });
      return cachedStorage;
    } catch (err) {
      console.error('Invalid GCS_SERVICE_ACCOUNT_JSON format; falling back to ADC:', err);
    }
  }

  cachedStorage = new Storage({
    projectId: defaultProjectId,
  });
  return cachedStorage;
}

export function buildDocumentStorageKey(
  vesselId: number | null,
  originalFileName: string
): string {
  const baseName = path.basename(originalFileName || 'document');
  const safeName = baseName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';
  const scope = vesselId ? `vessel-${vesselId}` : 'fleet';
  const uniquePrefix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  return `documents/${scope}/${uniquePrefix}-${safeName}`;
}

export async function uploadFileToGcs(params: {
  localFilePath: string;
  destinationKey: string;
  mimeType: string;
  bucketName?: string;
}): Promise<{ bucket: string; key: string }> {
  const bucketName = params.bucketName || getGcsBucketName();
  if (!bucketName) {
    throw new Error('GCS_BUCKET is not configured');
  }
  const storage = getGcsClient();
  await storage.bucket(bucketName).upload(params.localFilePath, {
    destination: params.destinationKey,
    resumable: params.localFilePath ? fs.statSync(params.localFilePath).size > 8 * 1024 * 1024 : false,
    metadata: {
      contentType: params.mimeType || 'application/octet-stream',
    },
  });
  return { bucket: bucketName, key: params.destinationKey };
}

export async function streamGcsDocumentToResponse(params: {
  bucketName: string;
  storageKey: string;
  res: Response;
}) {
  const storage = getGcsClient();
  const file = storage.bucket(params.bucketName).file(params.storageKey);
  const [exists] = await file.exists();
  if (!exists) {
    throw new Error('Stored file object not found in Google Cloud Storage');
  }
  await new Promise<void>((resolve, reject) => {
    const readStream = file.createReadStream();
    readStream.on('error', (err) => reject(err));
    readStream.on('end', () => resolve());
    readStream.pipe(params.res);
  });
}

export async function deleteGcsDocumentQuietly(bucketName: string, storageKey: string) {
  if (!bucketName || !storageKey) return;
  try {
    const storage = getGcsClient();
    await storage.bucket(bucketName).file(storageKey).delete({ ignoreNotFound: true });
  } catch (err) {
    console.warn(`Failed to delete GCS object ${bucketName}/${storageKey}:`, err);
  }
}
