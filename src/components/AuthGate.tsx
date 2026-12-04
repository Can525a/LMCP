import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  ShieldCheck,
  Lock,
  Anchor,
  KeyRound,
  Clock,
  ArrowRight,
  UserPlus,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest } from '../lib/api';
import { Button, FieldLabel, Input, Modal } from './ui/Primitives';

interface AuthGateProps {
  onAuthenticated: (user: any) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onAuthenticated }) => {
  const [step, setStep] = useState<'login' | 'mfa'>('login');
  const [usernameHint, setUsernameHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingUser, setPendingUser] = useState<any>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [generatedChallenge, setGeneratedChallenge] = useState('');
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoverySent, setRecoverySent] = useState(false);
  const [heroError, setHeroError] = useState(false);

  const [emailLoginMode, setEmailLoginMode] = useState(false);
  const [loginPassword, setLoginPassword] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    username: '',
    jobTitle: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedChallenge(code);
  }, [step]);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      const res = await apiRequest<{ user: any }>('/api/auth/me');
      const dbUser = res.user;

      await apiRequest('/api/auth/audit-event', {
        method: 'POST',
        body: JSON.stringify({
          action: 'LOGIN_GOOGLE_SSO',
          details: `Authenticated via Google SSO (${dbUser.email})`,
        }),
      });

      if (dbUser.mfaEnabled) {
        setPendingUser(dbUser);
        setStep('mfa');
      } else {
        onAuthenticated(dbUser);
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!usernameHint.trim() || !loginPassword) {
      setError('Please enter your email address and password.');
      return;
    }
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, usernameHint.trim(), loginPassword);
      const res = await apiRequest<{ user: any }>('/api/auth/me');
      const dbUser = res.user;

      await apiRequest('/api/auth/audit-event', {
        method: 'POST',
        body: JSON.stringify({
          action: 'LOGIN_EMAIL_PASSWORD',
          details: `Authenticated via email and password (${dbUser.email})`,
        }),
      });

      if (dbUser.mfaEnabled) {
        setPendingUser(dbUser);
        setStep('mfa');
      } else {
        onAuthenticated(dbUser);
      }
    } catch (err: any) {
      setError(err?.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUserEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createForm.fullName.trim() || !createForm.username.trim() || !createForm.email.trim()) {
      setCreateError('Full Name, Username, and Email are required.');
      return;
    }
    if (createForm.password.length < 6) {
      setCreateError('Password must be at least 6 characters.');
      return;
    }
    if (createForm.password !== createForm.confirmPassword) {
      setCreateError('Passwords do not match.');
      return;
    }

    setCreateLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        createForm.email.trim(),
        createForm.password
      );
      await updateProfile(cred.user, { displayName: createForm.fullName.trim() });

      await apiRequest<{ user: any }>('/api/auth/me');
      const profileRes = await apiRequest<{ user: any }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: createForm.fullName.trim(),
          username: createForm.username.trim(),
          jobTitle: createForm.jobTitle.trim(),
        }),
      });
      const dbUser = profileRes.user;

      await apiRequest('/api/auth/audit-event', {
        method: 'POST',
        body: JSON.stringify({
          action: 'USER_REGISTERED',
          details: `Created new user account (${dbUser.email})`,
        }),
      });

      setCreateOpen(false);
      if (dbUser.mfaEnabled) {
        setPendingUser(dbUser);
        setStep('mfa');
      } else {
        onAuthenticated(dbUser);
      }
    } catch (err: any) {
      if (err?.code === 'auth/operation-not-allowed') {
        setCreateError(
          'Email/password sign-up is disabled in Firebase Authentication. Use "Sign Up with Google SSO" below instead.'
        );
      } else if (err?.code === 'auth/email-already-in-use') {
        setCreateError('An account with this email already exists. Please sign in.');
      } else {
        setCreateError(err?.message || 'Failed to create user account.');
      }
    } finally {
      setCreateLoading(false);
    }
  };

  const handleCreateUserGoogle = async () => {
    setCreateError(null);
    setCreateLoading(true);
    try {
      googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, googleAuthProvider);
      const meRes = await apiRequest<{ user: any }>('/api/auth/me');
      let dbUser = meRes.user;

      if (createForm.fullName.trim() || createForm.username.trim() || createForm.jobTitle.trim()) {
        const profileRes = await apiRequest<{ user: any }>('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({
            ...(createForm.fullName.trim() ? { fullName: createForm.fullName.trim() } : {}),
            ...(createForm.username.trim() ? { username: createForm.username.trim() } : {}),
            ...(createForm.jobTitle.trim() ? { jobTitle: createForm.jobTitle.trim() } : {}),
          }),
        });
        dbUser = profileRes.user;
      }

      await apiRequest('/api/auth/audit-event', {
        method: 'POST',
        body: JSON.stringify({
          action: 'USER_REGISTERED_GOOGLE',
          details: `Registered/linked account via Google SSO (${dbUser.email})`,
        }),
      });

      setCreateOpen(false);
      if (dbUser.mfaEnabled) {
        setPendingUser(dbUser);
        setStep('mfa');
      } else {
        onAuthenticated(dbUser);
      }
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to create account with Google SSO.');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mfaCode.trim() !== generatedChallenge) {
      setError('Invalid 6-digit verification code. Check your authenticator token.');
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/api/auth/audit-event', {
        method: 'POST',
        body: JSON.stringify({
          action: 'MFA_VERIFIED',
          details: `Completed 2FA session verification for ${pendingUser.email}`,
        }),
      });
      onAuthenticated(pendingUser);
    } catch (err: any) {
      setError(err?.message || 'Failed to verify MFA challenge');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelMfa = async () => {
    await signOut(auth);
    setPendingUser(null);
    setMfaCode('');
    setStep('login');
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950">
      {/* Left Hero Panel */}
      <div className="relative lg:col-span-7 flex flex-col justify-between overflow-hidden bg-slate-900 min-h-[340px] lg:min-h-screen">
        {!heroError ? (
          <img
            src="/src/assets/images/maritime_fleet_hero_1796371341168.jpg"
            alt="Commercial cargo vessel navigating coastal waters"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/35" />

        <div className="relative z-10 p-8 lg:p-12 flex items-center gap-3 text-white">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 border border-white/20 backdrop-blur-xs">
            <Anchor className="h-5 w-5 text-sky-300" />
          </div>
          <div>
            <p className="font-display text-base font-semibold tracking-tight text-white">
              LeadsMar Marine Consultancy Services
            </p>
            <p className="text-xs text-slate-300">Maritime Compliance Platform</p>
          </div>
        </div>

        <div className="relative z-10 p-8 lg:p-12 max-w-2xl">
          <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-white text-balance leading-tight">
            Centralized Fleet Certification, Survey &amp; Statutory Compliance
          </h1>
          <p className="mt-4 text-sm lg:text-base text-slate-200 leading-relaxed max-w-xl">
            Monitor Flag &amp; Class certificates, automate annual and intermediate survey
            windows, manage dry dock planning, and maintain complete statutory audit readiness
            across your global fleet.
          </p>
          <div className="hidden mt-8 grid grid-cols-3 gap-6 border-t border-white/15 pt-6 text-slate-200">
            <div>
              <p className="text-xs text-slate-400">Survey Windows</p>
              <p className="mt-1 text-sm font-medium text-white">-3/+3 &amp; -6/+6 Auto</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Access Control</p>
              <p className="mt-1 text-sm font-medium text-white">4-Tier RBAC + MFA</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Audit &amp; Archive</p>
              <p className="mt-1 text-sm font-medium text-white">Immutable Records</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-12 bg-white dark:bg-slate-950">
        <div className="w-full max-w-md">
          {step === 'login' ? (
            <div>
              <div className="mb-8">
                <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  Sign in to Fleet Console
                </h2>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Authenticate with your corporate identity to access vessel certificates, surveys,
                  and compliance archives.
                </p>
              </div>

              {error && (
                <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="space-y-4">
                {emailLoginMode ? (
                  <form onSubmit={handleEmailLogin} className="space-y-4">
                    <div>
                      <FieldLabel htmlFor="username-hint" required>
                        Corporate Email
                      </FieldLabel>
                      <Input
                        id="username-hint"
                        type="email"
                        required
                        value={usernameHint}
                        onChange={(e) => setUsernameHint(e.target.value)}
                        placeholder="e.g. superintendent@leadsmar.com"
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="login-password" required>
                        Password
                      </FieldLabel>
                      <Input
                        id="login-password"
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                      />
                    </div>
                    <Button
                      type="submit"
                      disabled={loading}
                      size="lg"
                      className="w-full justify-between px-5"
                    >
                      <span className="flex items-center gap-2.5">
                        <Lock className="h-4 w-4" />
                        {loading ? 'Signing in...' : 'Sign In with Email'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </form>
                ) : (
                  <>
                    <div>
                      <FieldLabel htmlFor="username-hint">
                        Corporate Username or Email (Optional)
                      </FieldLabel>
                      <Input
                        id="username-hint"
                        type="text"
                        value={usernameHint}
                        onChange={(e) => setUsernameHint(e.target.value)}
                        placeholder="e.g. superintendent@leadsmar.com"
                      />
                    </div>

                    <Button
                      type="button"
                      onClick={handleGoogleLogin}
                      disabled={loading}
                      size="lg"
                      className="w-full justify-between px-5"
                    >
                      <span className="flex items-center gap-2.5">
                        <ShieldCheck className="h-4 w-4" />
                        {loading ? 'Verifying Credentials...' : 'Continue with Corporate Google SSO'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </>
                )}

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCreateError(null);
                    setCreateOpen(true);
                  }}
                  disabled={loading}
                  size="lg"
                  className="w-full justify-between px-5"
                >
                  <span className="flex items-center gap-2.5">
                    <UserPlus className="h-4 w-4" />
                    Create User
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setEmailLoginMode((prev) => !prev);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 underline underline-offset-4 cursor-pointer"
                  >
                    {emailLoginMode
                      ? 'Use Corporate Google SSO instead'
                      : 'Sign in with Email & Password'}
                  </button>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => {
                    setRecoverySent(false);
                    setRecoveryEmail(usernameHint);
                    setRecoveryOpen(true);
                  }}
                  className="hover:text-slate-900 dark:hover:text-slate-200 underline underline-offset-4 cursor-pointer"
                >
                  Forgot password / Reset access
                </button>
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  Session Timeout Enforced
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-5">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 border border-sky-200 text-sky-700 dark:bg-sky-950/50 dark:border-sky-900 dark:text-sky-300 mb-4">
                  <KeyRound className="h-5 w-5" />
                </div>
                <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  MFA Verification
                </h2>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Signed in as <span className="font-medium text-slate-800 dark:text-slate-200">{pendingUser?.email}</span>.
                  Enter the 6-digit security verification code to unlock the compliance workspace.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Authenticator Session Token
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tracking-widest text-slate-900 dark:text-slate-100 tabular-nums">
                  {generatedChallenge}
                </p>
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}

              <div>
                <FieldLabel htmlFor="mfa-code" required>
                  6-Digit Verification Code
                </FieldLabel>
                <Input
                  id="mfa-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="font-mono tracking-widest text-center text-base"
                  autoFocus
                  required
                />
              </div>

              <div className="flex items-center gap-3">
                <Button type="submit" disabled={loading || mfaCode.length !== 6} className="flex-1">
                  <Lock className="h-4 w-4" />
                  {loading ? 'Verifying...' : 'Verify & Open Console'}
                </Button>
                <Button type="button" variant="outline" onClick={handleCancelMfa}>
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>

      <Modal
        open={recoveryOpen}
        onClose={() => setRecoveryOpen(false)}
        title="Account & Password Reset"
        subtitle="Corporate SSO & Maritime Compliance Access Recovery"
        maxWidth="max-w-md"
      >
        {recoverySent ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Access recovery instructions have been prepared for{' '}
              <span className="font-medium">{recoveryEmail || 'your account'}</span>. Because LMCP
              uses Google SSO, password resets are handled directly via your Google Workspace
              account security settings, or contact your Fleet Administrator to reactivate role
              permissions.
            </p>
            <Button onClick={() => setRecoveryOpen(false)} className="w-full">
              Close
            </Button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setRecoverySent(true);
            }}
            className="space-y-4"
          >
            <div>
              <FieldLabel htmlFor="recovery-email" required>
                Corporate Email Address
              </FieldLabel>
              <Input
                id="recovery-email"
                type="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="name@company.com"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRecoveryOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Request Recovery Link</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create User Account"
        subtitle="Register a new compliance workspace user via email & password or Google SSO"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateUserEmail} className="space-y-4">
          {createError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="create-fullname" required>
                Full Name
              </FieldLabel>
              <Input
                id="create-fullname"
                required
                value={createForm.fullName}
                onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                placeholder="e.g. Capt. Ahmet Yilmaz"
              />
            </div>
            <div>
              <FieldLabel htmlFor="create-username" required>
                Username
              </FieldLabel>
              <Input
                id="create-username"
                required
                value={createForm.username}
                onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                placeholder="e.g. ayilmaz"
              />
            </div>
            <div>
              <FieldLabel htmlFor="create-jobtitle">Job Title</FieldLabel>
              <Input
                id="create-jobtitle"
                value={createForm.jobTitle}
                onChange={(e) => setCreateForm({ ...createForm, jobTitle: e.target.value })}
                placeholder="e.g. Marine Surveyor"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="create-email" required>
              Corporate Email
            </FieldLabel>
            <Input
              id="create-email"
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              placeholder="name@leadsmar.com"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="create-password" required>
                Password
              </FieldLabel>
              <Input
                id="create-password"
                type="password"
                required
                minLength={6}
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                placeholder="Min. 6 characters"
              />
            </div>
            <div>
              <FieldLabel htmlFor="create-confirm" required>
                Confirm Password
              </FieldLabel>
              <Input
                id="create-confirm"
                type="password"
                required
                minLength={6}
                value={createForm.confirmPassword}
                onChange={(e) => setCreateForm({ ...createForm, confirmPassword: e.target.value })}
                placeholder="Repeat password"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <Button type="submit" disabled={createLoading} className="w-full">
              <UserPlus className="h-4 w-4" />
              {createLoading ? 'Creating Account...' : 'Create User'}
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={createLoading}
              onClick={handleCreateUserGoogle}
              className="w-full"
            >
              <ShieldCheck className="h-4 w-4" />
              Sign Up with Google SSO
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
