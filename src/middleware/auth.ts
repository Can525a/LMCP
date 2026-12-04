import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { count, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { activityLogs, users } from '../db/schema.ts';

export type UserRole = 'Administrator' | 'Survey Manager' | 'Surveyor' | 'Viewer';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  username: string;
  fullName: string;
  role: string;
  jobTitle: string | null;
  phone: string | null;
  department: string | null;
  officeLocation: string | null;
  bio: string | null;
  avatarUrl: string | null;
  mfaEnabled: boolean;
  sessionTimeoutMinutes: number;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date | null;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUser;
}

async function getOrCreateUser(decoded: DecodedIdToken): Promise<DbUser> {
  const email = decoded.email || 'user@leadsmar.local';
  const username = email.split('@')[0];
  const fullName = decoded.name || username;

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.uid, decoded.uid))
    .limit(1);

  if (existing.length > 0) {
    const updated = await db
      .update(users)
      .set({
        email,
        lastLoginAt: new Date(),
      })
      .where(eq(users.uid, decoded.uid))
      .returning();
    return updated[0];
  }

  // Check if pre-provisioned by email (created in User Management before first Google Sign-In)
  const preProvisioned = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (preProvisioned.length > 0) {
    const linked = await db
      .update(users)
      .set({
        uid: decoded.uid,
        fullName: preProvisioned[0].fullName || fullName,
        lastLoginAt: new Date(),
      })
      .where(eq(users.id, preProvisioned[0].id))
      .returning();
    return linked[0];
  }

  // First user or primary consultant defaults to Administrator
  const [{ total }] = await db.select({ total: count() }).from(users);
  const initialRole: UserRole =
    Number(total) === 0 || email.toLowerCase() === 'm.can131214@gmail.com'
      ? 'Administrator'
      : 'Viewer';

  const inserted = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email,
      username,
      fullName,
      role: initialRole,
      mfaEnabled: true,
      sessionTimeoutMinutes: 60,
      isActive: true,
      lastLoginAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email,
        lastLoginAt: new Date(),
      },
    })
    .returning();

  await db.insert(activityLogs).values({
    userId: inserted[0].id,
    userEmail: email,
    action: 'LOGIN_FIRST_ACCESS',
    entityType: 'Auth',
    entityId: inserted[0].id,
    details: `Initial user profile synchronized with role ${inserted[0].role}`,
    ipAddress: '',
  });

  return inserted[0];
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
    const dbUser = await getOrCreateUser(decodedToken);
    if (!dbUser.isActive) {
      return res.status(403).json({ error: 'Account deactivated by Administrator' });
    }
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }
};

export const requireRole = (allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.dbUser.role as UserRole)) {
      return res.status(403).json({
        error: `Forbidden: ${req.dbUser.role} role does not have permission for this action`,
      });
    }
    next();
  };
};
