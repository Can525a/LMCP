/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Anchor,
  Archive,
  Building2,
  Calendar,
  ClipboardCheck,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Ship,
  Sun,
  UserCog,
  Wrench,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import { apiRequest, setTokenProvider } from './lib/api';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { VesselsView } from './components/VesselsView';
import { VesselProfileView } from './components/VesselProfileView';
import { CompaniesView } from './components/CompaniesView';
import { CertificatesView } from './components/CertificatesView';
import { SurveysView } from './components/SurveysView';
import { DryDockView } from './components/DryDockView';
import { RemarksView } from './components/RemarksView';
import { CalendarView } from './components/CalendarView';
import { ArchiveView } from './components/ArchiveView';
import { DocumentsView } from './components/DocumentsView';
import { ReportsView } from './components/ReportsView';
import { AdminView } from './components/AdminView';
import { ProfileModal } from './components/ProfileModal';
import { Button } from './components/ui/Primitives';

type NavTab =
  | 'dashboard'
  | 'vessels'
  | 'companies'
  | 'certificates'
  | 'surveys'
  | 'drydock'
  | 'remarks'
  | 'calendar'
  | 'documents'
  | 'reports'
  | 'archive'
  | 'admin';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedVesselId, setSelectedVesselId] = useState<number | null>(null);
  const [certBucketFilter, setCertBucketFilter] = useState<string>('all');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Domain datasets
  const [loadingData, setLoadingData] = useState(false);
  const [dashboard, setDashboard] = useState<any>(null);
  const [vessels, setVessels] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [dryDocks, setDryDocks] = useState<any[]>([]);
  const [remarks, setRemarks] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<any[]>([]);
  const [emails, setEmails] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [sessionTimedOut, setSessionTimedOut] = useState(false);

  const inactivityTimer = useRef<number | null>(null);

  useEffect(() => {
    setTokenProvider(async () => {
      if (!auth.currentUser) return null;
      return auth.currentUser.getIdToken();
    });

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    setAvatarError(false);
  }, [currentUser?.avatarUrl]);

  const loadWorkspaceData = useCallback(async (user: any) => {
    if (!user) return;
    setLoadingData(true);
    try {
      const [
        dashRes,
        vesselsRes,
        companiesRes,
        certsRes,
        surveysRes,
        docksRes,
        remarksRes,
        docsRes,
        calRes,
        emailRes,
      ] = await Promise.all([
        apiRequest('/api/dashboard'),
        apiRequest('/api/vessels'),
        apiRequest('/api/companies'),
        apiRequest('/api/certificates'),
        apiRequest('/api/surveys'),
        apiRequest('/api/dry-docks'),
        apiRequest('/api/remarks'),
        apiRequest('/api/documents'),
        apiRequest('/api/calendar'),
        apiRequest('/api/emails'),
      ]);

      setDashboard(dashRes);
      setVessels(vesselsRes);
      setCompanies(companiesRes);
      setCertificates(certsRes);
      setSurveys(surveysRes);
      setDryDocks(docksRes);
      setRemarks(remarksRes);
      setDocuments(docsRes);
      setCalendarEvents(calRes);
      setEmails(emailRes);

      if (user.role === 'Administrator') {
        const [uRes, aRes] = await Promise.all([
          apiRequest('/api/users'),
          apiRequest('/api/audit-logs'),
        ]);
        setUsers(uRes);
        setAuditLogs(aRes);
      } else if (user.role === 'Survey Manager') {
        const aRes = await apiRequest('/api/audit-logs');
        setAuditLogs(aRes);
      }
    } catch (err) {
      console.error('Failed to load workspace data:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadWorkspaceData(currentUser);
    }
  }, [currentUser, loadWorkspaceData]);

  // Session Timeout Monitor (SRS Section 5)
  useEffect(() => {
    if (!currentUser) return;
    const timeoutMs = (currentUser.sessionTimeoutMinutes || 60) * 60 * 1000;

    const resetTimer = () => {
      if (inactivityTimer.current) window.clearTimeout(inactivityTimer.current);
      inactivityTimer.current = window.setTimeout(async () => {
        try {
          await apiRequest('/api/auth/audit-event', {
            method: 'POST',
            body: JSON.stringify({
              action: 'SESSION_TIMEOUT',
              details: `Session locked after ${currentUser.sessionTimeoutMinutes || 60}m inactivity`,
            }),
          });
        } catch {
          // ignore
        }
        setSessionTimedOut(true);
        setCurrentUser(null);
        await signOut(auth);
      }, timeoutMs);
    };

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (inactivityTimer.current) window.clearTimeout(inactivityTimer.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [currentUser]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/audit-event', {
        method: 'POST',
        body: JSON.stringify({
          action: 'LOGOUT',
          details: `Signed out from compliance workspace`,
        }),
      });
    } catch {
      // ignore
    }
    await signOut(auth);
    setCurrentUser(null);
    setSelectedVesselId(null);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Initializing LeadsMar Maritime Compliance Platform...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div>
        {sessionTimedOut && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-center text-xs text-amber-900 dark:bg-amber-950/60 dark:border-amber-900 dark:text-amber-200">
            Your session expired due to inactivity. Please re-authenticate to continue.
          </div>
        )}
        <AuthGate
          onAuthenticated={(u) => {
            setSessionTimedOut(false);
            setCurrentUser(u);
          }}
        />
      </div>
    );
  }

  const role = currentUser.role || 'Viewer';
  const isAdmin = role === 'Administrator';
  const isManagerOrAdmin = role === 'Administrator' || role === 'Survey Manager';
  const canSurveyOrRemark =
    role === 'Administrator' || role === 'Survey Manager' || role === 'Surveyor';

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    hidden?: boolean;
  }> = [
    { id: 'dashboard', label: 'Fleet Dashboard', icon: LayoutDashboard },
    { id: 'vessels', label: 'Vessels', icon: Ship },
    { id: 'companies', label: 'Companies & DOC', icon: Building2 },
    { id: 'certificates', label: 'Certificates', icon: FileCheck2 },
    { id: 'surveys', label: 'Surveys', icon: ClipboardCheck },
    { id: 'drydock', label: 'Dry Dock', icon: Wrench },
    { id: 'remarks', label: 'Remarks', icon: Anchor },
    { id: 'calendar', label: 'Fleet Calendar', icon: Calendar },
    { id: 'documents', label: 'Document Vault', icon: FolderOpen },
    { id: 'reports', label: 'Reports & Email', icon: FileSpreadsheet },
    { id: 'archive', label: 'Archive', icon: Archive },
    {
      id: 'admin',
      label: isAdmin ? 'Users & Audit' : 'Audit Log',
      icon: ShieldCheck,
      hidden: !isManagerOrAdmin,
    },
  ];

  const activeNavLabel =
    selectedVesselId !== null
      ? 'Vessel Profile'
      : navItems.find((n) => n.id === activeTab)?.label || 'Dashboard';

  const openVesselProfile = (vid: number) => {
    setSelectedVesselId(vid);
    setActiveTab('vessels');
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-sky-600 shrink-0">
              <Anchor className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                LeadsMar LMCP
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Maritime Compliance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-500"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {navItems
            .filter((item) => !item.hidden)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id && (item.id !== 'vessels' || selectedVesselId === null);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedVesselId(null);
                    setCertBucketFilter('all');
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white dark:bg-sky-600 dark:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="border-t border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            {!avatarError ? (
              <img
                src={
                  currentUser.avatarUrl ||
                  '/src/assets/images/avatar_superintendent_1796371341761.jpg'
                }
                alt={currentUser.fullName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="h-9 w-9 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="h-9 w-9 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold shrink-0">
                {(currentUser.fullName || 'LM').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {currentUser.fullName}
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {currentUser.jobTitle
                  ? `${currentUser.jobTitle} · ${currentUser.role}`
                  : currentUser.role}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProfileModalOpen(true)}
              className="w-full justify-start"
            >
              <UserCog className="h-3.5 w-3.5" />
              Edit Profile
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="w-full justify-start text-slate-600 dark:text-slate-400"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-200 bg-white px-4 sm:px-6 flex items-center justify-between gap-4 dark:border-slate-800 dark:bg-slate-900 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                LeadsMar Marine Consultancy
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProfileModalOpen(true)}
              aria-label="Edit personal profile"
            >
              <UserCog className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Profile</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle color theme"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          {selectedVesselId !== null ? (
            <VesselProfileView
              vesselId={selectedVesselId}
              allVessels={vessels}
              companies={companies}
              userRole={role}
              onBack={() => setSelectedVesselId(null)}
              onFleetRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              data={dashboard}
              loading={loadingData}
              onSelectVessel={openVesselProfile}
              onNavigateTab={(tab, filter) => {
                if (filter) setCertBucketFilter(filter);
                setActiveTab(tab as NavTab);
              }}
            />
          ) : activeTab === 'vessels' ? (
            <VesselsView
              vessels={vessels}
              companies={companies}
              isAdmin={isAdmin}
              onSelectVessel={openVesselProfile}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'companies' ? (
            <CompaniesView
              companies={companies}
              canEdit={isManagerOrAdmin}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'certificates' ? (
            <CertificatesView
              certificates={certificates}
              vessels={vessels}
              canEdit={isManagerOrAdmin}
              initialBucketFilter={certBucketFilter}
              onSelectVessel={openVesselProfile}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'surveys' ? (
            <SurveysView
              surveys={surveys}
              vessels={vessels}
              certificates={certificates}
              canEdit={canSurveyOrRemark}
              onSelectVessel={openVesselProfile}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'drydock' ? (
            <DryDockView
              dryDocks={dryDocks}
              vessels={vessels}
              canEdit={isManagerOrAdmin}
              onSelectVessel={openVesselProfile}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'remarks' ? (
            <RemarksView
              remarks={remarks}
              vessels={vessels}
              canEdit={canSurveyOrRemark}
              onSelectVessel={openVesselProfile}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'calendar' ? (
            <CalendarView events={calendarEvents} onSelectVessel={openVesselProfile} />
          ) : activeTab === 'documents' ? (
            <DocumentsView
              documents={documents}
              vessels={vessels}
              canUpload={canSurveyOrRemark}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'reports' ? (
            <ReportsView
              vessels={vessels}
              certificates={certificates}
              surveys={surveys}
              dryDocks={dryDocks}
              remarks={remarks}
              emails={emails}
              canSendEmail={isManagerOrAdmin}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'archive' ? (
            <ArchiveView
              vessels={vessels}
              certificates={certificates}
              surveys={surveys}
              remarks={remarks}
              isAdmin={isAdmin}
              canRestoreSurveys={canSurveyOrRemark}
              onSelectVessel={openVesselProfile}
              onRefresh={() => loadWorkspaceData(currentUser)}
            />
          ) : activeTab === 'admin' && isManagerOrAdmin ? (
            <AdminView
              users={users}
              auditLogs={auditLogs}
              currentUser={currentUser}
              isAdmin={isAdmin}
              onRefresh={() => loadWorkspaceData(currentUser)}
              onCurrentUserUpdated={(updated) => setCurrentUser(updated)}
            />
          ) : null}
        </main>
      </div>

      <ProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        user={currentUser}
        mode="self"
        isCurrentUser
        onSaved={(updated) => {
          setCurrentUser(updated);
        }}
      />
    </div>
  );
}
