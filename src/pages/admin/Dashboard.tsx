import { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SleekToast, { toast } from 'sleek-toast';
import {
  FaChartBar,
  FaDownload,
  FaUsers,
  FaEnvelope,
  FaSignOutAlt,
  FaSyncAlt,
  FaTrophy,
  FaFilePdf,
  FaFileWord,
  FaBriefcase,
  FaGraduationCap,
  FaMoneyBillWave,
  FaSearch,
  FaTrash,
  FaPaperPlane,
  FaBullhorn,
  FaGift,
  FaBars,
  FaTimes,
  FaCheckCircle,
} from 'react-icons/fa';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

export type AdminTab = 'overview' | 'downloads' | 'users' | 'announcements';

interface AdminDashboardProps {
  onLogout?: () => void;
  initialTab?: AdminTab;
}

interface SystemStats {
  totalUsers: number;
  activeApplicants: number;
  activeRecruiters: number;
  totalAdmins: number;
  totalJobs: number;
  totalApplications: number;
  totalCvs: number;
  totalCoverLetters: number;
  totalDownloads: number;
  totalRevenueNgn: number;
}

interface ChannelMetric {
  key: string;
  label: string;
  documentType: string;
  format: string;
  count: number;
  freeCount: number;
  paidCount: number;
  sharePercent: number;
}

interface DownloadAnalyticsResponse {
  summary: {
    totalDownloads: number;
    cvTotal: number;
    coverLetterTotal: number;
    pdfTotal: number;
    docxTotal: number;
    freeTotal: number;
    paidTotal: number;
    activeCoverLetterSubscriptions: number;
    totalCoverLettersCreated: number;
    topPerforming: ChannelMetric | null;
  };
  comparisonChannels: ChannelMetric[];
  cvTemplates: Array<{ key: string; label: string; count: number }>;
  coverLetterCategories: Array<{
    key: string;
    label: string;
    createdCount: number;
    downloadCount: number;
    pdfCount: number;
    docxCount: number;
  }>;
  revenueSummary: {
    totalRevenueNgn: number;
    successfulTransactions: number;
    pendingTransactions: number;
    products: Array<{
      key: string;
      label: string;
      count: number;
      revenueNgn: number;
    }>;
  };
  dailyTrend: Array<{
    date: string;
    cvPdf: number;
    cvDocx: number;
    coverLetterPdf: number;
    coverLetterDocx: number;
    total: number;
  }>;
  recentDownloads: Array<{
    id: string;
    userName: string;
    userEmail: string;
    documentType: string;
    format: string;
    category: string;
    isFree: boolean;
    accessTier: string;
    createdAt: string;
  }>;
  recentTransactions: Array<{
    id: string;
    userName: string;
    userEmail: string;
    type: string;
    status: string;
    amount: number;
    currency: string;
    paidAt: string | null;
    createdAt: string;
  }>;
}

interface AdminUserRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  role: 'applicant' | 'recruiter' | 'admin';
  state?: string;
  country?: string;
  years_of_experience?: number;
  createdAt?: string;
}

interface AnnouncementItem {
  id: string;
  subject: string;
  heading?: string;
  body: string;
  type: 'standard' | 'holiday';
  sentCount?: number;
  failedCount?: number;
  createdAt?: string;
}

const EMAIL_BANNER_OPTIONS = [
  { value: 'none', label: 'No banner (MatchNexx header)' },
  { value: 'new-year', label: 'New Year / End of Year' },
  { value: 'christmas', label: 'Christmas / Holiday' },
];

const EMAIL_BANNER_PREVIEWS: Record<string, string> = {
  'new-year': '/assets/match-nexx-new-year-banner.jpg',
  christmas: '/assets/match-nexx-holiday-banner.jpg',
};

const CHANNEL_COLORS: Record<string, { bar: string; badge: string; text: string }> = {
  cv_pdf: {
    bar: 'from-accent-cyan to-blue-500',
    badge: 'bg-accent-cyan/15 text-accent-cyan border-accent-cyan/40',
    text: 'text-accent-cyan',
  },
  cv_docx: {
    bar: 'from-indigo-400 to-purple-500',
    badge: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    text: 'text-purple-400',
  },
  cover_letter_pdf: {
    bar: 'from-emerald-400 to-teal-500',
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
    text: 'text-emerald-400',
  },
  cover_letter_docx: {
    bar: 'from-accent-pink to-rose-500',
    badge: 'bg-accent-pink/15 text-accent-pink border-accent-pink/40',
    text: 'text-accent-pink',
  },
};

export default function AdminDashboard({
  onLogout,
  initialTab = 'overview',
}: AdminDashboardProps) {
  const navigate = useNavigate();
  const auth = useAuth();

  const [selectedTab, setSelectedTab] = useState<AdminTab>(initialTab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync tab when route changes (e.g. /admin/users, /admin/announcements)
  useEffect(() => {
    setSelectedTab(initialTab);
  }, [initialTab]);

  // Stats & Analytics State
  const [stats, setStats] = useState<SystemStats>({
    totalUsers: 0,
    activeApplicants: 0,
    activeRecruiters: 0,
    totalAdmins: 0,
    totalJobs: 0,
    totalApplications: 0,
    totalCvs: 0,
    totalCoverLetters: 0,
    totalDownloads: 0,
    totalRevenueNgn: 0,
  });
  const [analytics, setAnalytics] = useState<DownloadAnalyticsResponse | null>(null);
  const [trendDays, setTrendDays] = useState<number>(14);
  const [loadingAnalytics, setLoadingAnalytics] = useState<boolean>(true);

  // Users State
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usersTotal, setUsersTotal] = useState<number>(0);
  const [usersPage, setUsersPage] = useState<number>(1);
  const [usersTotalPages, setUsersTotalPages] = useState<number>(1);
  const [userSearch, setUserSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [loadingUsers, setLoadingUsers] = useState<boolean>(true);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Announcements & Email State
  const [emailMode, setEmailMode] = useState<'bulk' | 'holiday' | 'individual'>('bulk');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailHeading, setEmailHeading] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailButtonText, setEmailButtonText] = useState('Visit MatchNexx');
  const [emailButtonUrl, setEmailButtonUrl] = useState('https://www.match-nexx.com');
  const [emailBanner, setEmailBanner] = useState('none');
  const [customBanner, setCustomBanner] = useState<{ key: string; url: string } | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [targetEmail, setTargetEmail] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [announcementHistory, setAnnouncementHistory] = useState<AnnouncementItem[]>([]);

  const fetchStatsAndAnalytics = useCallback(async (days = trendDays) => {
    try {
      setLoadingAnalytics(true);
      const [statsRes, analyticsRes] = await Promise.all([
        api.admin.getStats() as unknown as Promise<SystemStats & { success?: boolean }>,
        api.admin.getDownloadAnalytics(days) as unknown as Promise<
          DownloadAnalyticsResponse & { success?: boolean }
        >,
      ]);

      if (statsRes) {
        setStats({
          totalUsers: statsRes.totalUsers ?? 0,
          activeApplicants: statsRes.activeApplicants ?? 0,
          activeRecruiters: statsRes.activeRecruiters ?? 0,
          totalAdmins: statsRes.totalAdmins ?? 0,
          totalJobs: statsRes.totalJobs ?? 0,
          totalApplications: statsRes.totalApplications ?? 0,
          totalCvs: statsRes.totalCvs ?? 0,
          totalCoverLetters: statsRes.totalCoverLetters ?? 0,
          totalDownloads: statsRes.totalDownloads ?? 0,
          totalRevenueNgn: statsRes.totalRevenueNgn ?? 0,
        });
      }
      if (analyticsRes?.summary) {
        setAnalytics(analyticsRes);
      }
    } catch (error) {
      console.error('Failed to fetch admin analytics:', error);
      toast.error('Failed to load admin analytics.');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [trendDays]);

  const fetchUsers = useCallback(
    async (page = usersPage, search = userSearch, role = roleFilter) => {
      try {
        setLoadingUsers(true);
        const res = (await api.admin.getUsers({
          page,
          limit: 15,
          search,
          role,
        })) as {
          success?: boolean;
          users?: AdminUserRow[];
          total?: number;
          page?: number;
          totalPages?: number;
        };

        if (res?.users) {
          setUsers(res.users);
          setUsersTotal(res.total ?? res.users.length);
          setUsersPage(res.page ?? page);
          setUsersTotalPages(res.totalPages ?? 1);
        }
      } catch (error) {
        console.error('Failed to fetch users:', error);
        toast.error('Failed to fetch users.');
      } finally {
        setLoadingUsers(false);
      }
    },
    [usersPage, userSearch, roleFilter]
  );

  const fetchAnnouncements = useCallback(async () => {
    try {
      const res = (await api.admin.getAnnouncements()) as {
        success?: boolean;
        data?: AnnouncementItem[];
      };
      if (res?.success && Array.isArray(res.data)) {
        setAnnouncementHistory(res.data);
      }
    } catch (err) {
      console.error('Failed to load announcements:', err);
    }
  }, []);

  useEffect(() => {
    fetchStatsAndAnalytics(trendDays);
    fetchUsers(1, userSearch, roleFilter);
    fetchAnnouncements();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTrendDaysChange = (days: number) => {
    setTrendDays(days);
    fetchStatsAndAnalytics(days);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchUsers(1, userSearch, roleFilter);
  };

  const handleRoleFilterChange = (nextRole: string) => {
    setRoleFilter(nextRole);
    fetchUsers(1, userSearch, nextRole);
  };

  const handleUserRoleUpdate = async (
    userId: string,
    newRole: 'applicant' | 'recruiter' | 'admin'
  ) => {
    try {
      setUpdatingUserId(userId);
      const res = (await api.admin.updateUser(userId, { role: newRole })) as {
        success?: boolean;
        message?: string;
      };
      if (res?.success) {
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
        );
        toast.success('User role updated.');
        fetchStatsAndAnalytics(trendDays);
      } else {
        toast.error('Failed to update user role.');
      }
    } catch {
      toast.error('Could not update user role.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleDeleteUser = async (userId: string, email: string) => {
    if (!window.confirm(`Delete account for ${email}? This cannot be undone.`)) {
      return;
    }

    try {
      setUpdatingUserId(userId);
      const res = (await api.admin.deleteUser(userId)) as {
        success?: boolean;
        error?: string;
      };
      if (res?.success) {
        setUsers((prev) => prev.filter((u) => u.id !== userId));
        setUsersTotal((t) => Math.max(0, t - 1));
        toast.success(`Deleted ${email}.`);
        fetchStatsAndAnalytics(trendDays);
      } else {
        toast.error(res?.error || 'Could not delete user.');
      }
    } catch {
      toast.error('Failed to delete user.');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleQuickEmailUser = (email: string) => {
    setEmailMode('individual');
    setTargetEmail(email);
    setSelectedTab('announcements');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingBanner(true);
    try {
      const res = (await api.admin.uploadEmailBanner(file)) as {
        success?: boolean;
        banner?: string;
        url?: string;
        error?: string;
      };
      if (res?.success && res.banner) {
        setCustomBanner({
          key: res.banner,
          url: URL.createObjectURL(file),
        });
        setEmailBanner(res.banner);
        toast.success('Banner uploaded.');
      } else {
        toast.error(res?.error || 'Banner upload failed.');
      }
    } catch {
      toast.error('Banner upload failed.');
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailSubject.trim() || !emailBody.trim()) {
      toast.error('Please enter both an email subject and message.');
      return;
    }

    if (emailMode === 'individual' && !targetEmail.trim()) {
      toast.error('Please enter the recipient email address.');
      return;
    }

    try {
      setSendingEmail(true);
      if (emailMode === 'individual') {
        const res = (await api.admin.sendIndividualEmail({
          email: targetEmail.trim(),
          subject: emailSubject.trim(),
          message: emailBody,
          heading: emailHeading.trim() || emailSubject.trim(),
          buttonText: emailButtonText.trim() || undefined,
          buttonUrl: emailButtonUrl.trim() || undefined,
          banner: emailBanner,
        })) as { success?: boolean; error?: string };

        if (res?.success) {
          toast.success(`Email sent to ${targetEmail.trim()}!`);
        } else {
          toast.error(res?.error || 'Failed to send email.');
        }
      } else {
        const fn =
          emailMode === 'holiday'
            ? api.admin.sendHolidayAnnouncement
            : api.admin.sendBulkAnnouncement;

        const res = (await fn({
          subject: emailSubject.trim(),
          message: emailBody,
          heading: emailHeading.trim() || emailSubject.trim(),
          buttonText: emailButtonText.trim() || undefined,
          buttonUrl: emailButtonUrl.trim() || undefined,
          banner: emailBanner,
        })) as {
          success?: boolean;
          sent?: number;
          failed?: number;
          error?: string;
        };

        if (res?.success) {
          toast.success(
            `Broadcast finished: ${res.sent ?? 0} sent, ${res.failed ?? 0} failed.`
          );
          fetchAnnouncements();
        } else {
          toast.error(res?.error || 'Broadcast failed.');
        }
      }
    } catch {
      toast.error('Failed to send email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      const res = (await api.admin.deleteAnnouncement(id)) as { success?: boolean };
      if (res?.success) {
        setAnnouncementHistory((prev) => prev.filter((a) => a.id !== id));
        toast.success('Announcement log removed.');
      }
    } catch {
      toast.error('Failed to remove announcement.');
    }
  };

  const handleLogout = async () => {
    await auth.logout();
    onLogout?.();
    toast.success('Logged out successfully');
    navigate('/admin/login');
  };

  const switchTab = (tab: AdminTab) => {
    setSelectedTab(tab);
    setMobileMenuOpen(false);
  };

  const maxDailyTotal = Math.max(
    1,
    ...(analytics?.dailyTrend.map((d) => d.total) || [1])
  );

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <FaChartBar /> },
    { id: 'downloads', label: 'Download Monitor', icon: <FaDownload /> },
    { id: 'users', label: 'Users', icon: <FaUsers /> },
    { id: 'announcements', label: 'Emails & Broadcasts', icon: <FaEnvelope /> },
  ];

  const renderChannelComparison = () => {
    if (!analytics) return null;
    const { summary, comparisonChannels } = analytics;
    const maxCount = Math.max(1, ...comparisonChannels.map((c) => c.count));

    return (
      <div className="space-y-6">
        {/* Top Performing Download Winner Card */}
        <div className="bg-gradient-to-r from-[#0f172a] via-[#11131a] to-[#1a0f18] border border-accent-cyan/40 rounded-2xl p-6 relative overflow-hidden shadow-xl">
          <div className="absolute -right-12 -top-12 w-56 h-56 bg-accent-cyan/10 rounded-full blur-3xl pointer-events-none" />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[11px] font-mono uppercase tracking-widest rounded-full">
                <FaTrophy />
                <span>Leading Download Format</span>
              </div>

              {summary.topPerforming ? (
                <>
                  <h3 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-white">
                    {summary.topPerforming.label}{' '}
                    <span className="text-accent-cyan">
                      ({summary.topPerforming.sharePercent}% share)
                    </span>
                  </h3>
                  <p className="text-xs sm:text-sm text-zinc-300">
                    Leading with{' '}
                    <strong className="text-white">
                      {summary.topPerforming.count} total downloads
                    </strong>{' '}
                    ({summary.topPerforming.paidCount} paid •{' '}
                    {summary.topPerforming.freeCount} free).
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-xl sm:text-2xl font-black uppercase text-white">
                    Waiting for Download Activity
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Once users download CV PDF, CV .DOCX, Cover Letter PDF, or Cover Letter .DOCX files, live ranking and performance insights will appear here automatically.
                  </p>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
              <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 text-center">
                <p className="text-[10px] font-mono uppercase text-zinc-400">Total</p>
                <p className="text-xl font-black text-white mt-0.5">
                  {summary.totalDownloads}
                </p>
              </div>
              <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 text-center">
                <p className="text-[10px] font-mono uppercase text-zinc-400">PDF</p>
                <p className="text-xl font-black text-accent-cyan mt-0.5">
                  {summary.pdfTotal}
                </p>
              </div>
              <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 text-center">
                <p className="text-[10px] font-mono uppercase text-zinc-400">.DOCX</p>
                <p className="text-xl font-black text-accent-pink mt-0.5">
                  {summary.docxTotal}
                </p>
              </div>
              <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl p-3 text-center">
                <p className="text-[10px] font-mono uppercase text-zinc-400">Paid Rate</p>
                <p className="text-xl font-black text-emerald-400 mt-0.5">
                  {summary.totalDownloads > 0
                    ? `${Math.round((summary.paidTotal / summary.totalDownloads) * 100)}%`
                    : '0%'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Channel Performance Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {comparisonChannels.map((ch, idx) => {
            const colors = CHANNEL_COLORS[ch.key] || CHANNEL_COLORS.cv_pdf;
            const widthPct = Math.round((ch.count / maxCount) * 100);
            const isLeader = idx === 0 && ch.count > 0;

            return (
              <div
                key={ch.key}
                className={`bg-[#0f0f12] border rounded-2xl p-5 space-y-3 ${
                  isLeader ? 'border-amber-400/50' : 'border-zinc-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${colors.badge}`}
                  >
                    {ch.format === 'docx' ? <FaFileWord /> : <FaFilePdf />}
                    <span>{ch.format.toUpperCase()}</span>
                  </span>
                  {isLeader && (
                    <span className="text-[10px] font-mono text-amber-300 flex items-center gap-1">
                      <FaTrophy className="text-[9px]" /> #1
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-xs font-mono uppercase text-zinc-400">
                    {ch.label}
                  </p>
                  <div className="flex items-baseline justify-between mt-1">
                    <p className={`text-3xl font-black ${colors.text}`}>
                      {ch.count}
                    </p>
                    <span className="text-xs font-mono text-zinc-400">
                      {ch.sharePercent}% share
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
                  <div
                    className={`h-full bg-gradient-to-r ${colors.bar} transition-all duration-500`}
                    style={{ width: `${ch.count > 0 ? Math.max(widthPct, 6) : 0}%` }}
                  />
                </div>

                <div className="flex justify-between text-[11px] font-mono text-zinc-400 pt-1 border-t border-zinc-800/70">
                  <span>Free: {ch.freeCount}</span>
                  <span className="text-emerald-400">Paid: {ch.paidCount}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#070708] text-zinc-200 font-sans antialiased flex flex-col lg:flex-row">
      <SleekToast />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0b0b0e] border-r border-zinc-800/90 z-40">
        <div className="p-6 border-b border-zinc-800/90 flex items-center gap-3">
          <div className="relative w-7 h-7 shrink-0">
            <div className="absolute inset-0 bg-accent-cyan transform -skew-x-12" />
            <div className="absolute inset-0 bg-accent-pink transform skew-x-12 translate-x-1 mix-blend-screen" />
          </div>
          <div>
            <p className="text-sm font-black tracking-tight text-white uppercase font-mono">
              MATCH<span className="text-accent-cyan">.</span>NEXX
            </p>
            <p className="text-[10px] font-mono text-accent-pink uppercase tracking-widest">
              Admin Console
            </p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-mono uppercase tracking-wider transition-all cursor-pointer ${
                selectedTab === item.id
                  ? 'bg-gradient-to-r from-accent-cyan/20 to-accent-pink/10 text-white border border-accent-cyan/40 font-bold'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
              }`}
            >
              <span
                className={
                  selectedTab === item.id ? 'text-accent-cyan' : 'text-zinc-500'
                }
              >
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-zinc-800/90 space-y-2">
          <Link
            to="/"
            className="w-full flex items-center justify-center px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs font-mono text-zinc-300 transition-colors"
          >
            View Public Site ↗
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-mono uppercase font-bold cursor-pointer transition-colors"
          >
            <FaSignOutAlt />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-[#0b0b0e]/90 backdrop-blur-md border-b border-zinc-800 px-4 sm:px-8 py-4">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-white cursor-pointer"
                aria-label="Toggle Menu"
              >
                {mobileMenuOpen ? <FaTimes /> : <FaBars />}
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">
                  {selectedTab === 'overview' && 'System Overview'}
                  {selectedTab === 'downloads' && 'Download & Revenue Monitor'}
                  {selectedTab === 'users' && 'Users Management'}
                  {selectedTab === 'announcements' && 'Email & Announcements'}
                </h1>
                <p className="text-[11px] font-mono text-zinc-500 hidden sm:block">
                  Real-time telemetry across CVs, AI Cover Letters, .DOCX exports, and users
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  fetchStatsAndAnalytics(trendDays);
                  fetchUsers(usersPage, userSearch, roleFilter);
                  fetchAnnouncements();
                  toast.info('Refreshed live telemetry');
                }}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-mono text-zinc-300 cursor-pointer transition-colors"
              >
                <FaSyncAlt className={loadingAnalytics ? 'animate-spin text-accent-cyan' : ''} />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-mono cursor-pointer"
              >
                <FaSignOutAlt />
              </button>
            </div>
          </div>

          {/* Mobile Nav Drawer */}
          {mobileMenuOpen && (
            <div className="lg:hidden pt-4 pb-2 space-y-1.5 border-t border-zinc-800 mt-4">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-xs font-mono uppercase cursor-pointer ${
                    selectedTab === item.id
                      ? 'bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/40 font-bold'
                      : 'text-zinc-400 hover:bg-zinc-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </header>

        {/* Workspace Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 space-y-8">
          {/* ================= OVERVIEW TAB ================= */}
          {selectedTab === 'overview' && (
            <div className="space-y-8">
              {/* Top KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-5">
                  <p className="text-[11px] font-mono uppercase text-zinc-400">
                    Total Users
                  </p>
                  <p className="text-3xl font-black text-white mt-2">
                    {stats.totalUsers}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">
                    {stats.activeApplicants} Applicants • {stats.activeRecruiters} Recruiters
                  </p>
                </div>

                <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-5">
                  <p className="text-[11px] font-mono uppercase text-zinc-400">
                    Total Downloads
                  </p>
                  <p className="text-3xl font-black text-accent-cyan mt-2">
                    {stats.totalDownloads}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">
                    CV &amp; Cover Letter exports
                  </p>
                </div>

                <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-5">
                  <p className="text-[11px] font-mono uppercase text-zinc-400">
                    AI Cover Letters
                  </p>
                  <p className="text-3xl font-black text-accent-pink mt-2">
                    {stats.totalCoverLetters}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">
                    {stats.totalCvs} CVs • {stats.totalJobs} Jobs
                  </p>
                </div>

                <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-5">
                  <p className="text-[11px] font-mono uppercase text-zinc-400">
                    Total Revenue
                  </p>
                  <p className="text-3xl font-black text-emerald-400 mt-2">
                    ₦{stats.totalRevenueNgn.toLocaleString()}
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500 mt-1">
                    Verified transactions
                  </p>
                </div>
              </div>

              {/* Leading Download Comparison */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold uppercase tracking-wider text-white">
                    Which Download Is Performing Better?
                  </h2>
                  <button
                    type="button"
                    onClick={() => switchTab('downloads')}
                    className="text-xs font-mono text-accent-cyan hover:underline cursor-pointer"
                  >
                    Open Full Download Monitor →
                  </button>
                </div>
                {renderChannelComparison()}
              </div>

              {/* Quick Insights Grid */}
              {analytics && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Job vs Scholarship */}
                  <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                      Cover Letters: Job Seeker vs Student Scholarship
                    </h3>
                    <div className="space-y-3">
                      {analytics.coverLetterCategories.map((cat) => (
                        <div
                          key={cat.key}
                          className="p-4 bg-zinc-950 border border-zinc-800/80 rounded-xl flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                                cat.key === 'scholarship'
                                  ? 'bg-accent-pink/15 text-accent-pink'
                                  : 'bg-accent-cyan/15 text-accent-cyan'
                              }`}
                            >
                              {cat.key === 'scholarship' ? (
                                <FaGraduationCap />
                              ) : (
                                <FaBriefcase />
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-bold text-white">{cat.label}</p>
                              <p className="text-[11px] font-mono text-zinc-400">
                                Created: {cat.createdCount} • PDF: {cat.pdfCount} • .DOCX:{' '}
                                {cat.docxCount}
                              </p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-xl font-black text-white">
                              {cat.downloadCount}
                            </p>
                            <p className="text-[10px] font-mono text-zinc-500 uppercase">
                              Downloads
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Revenue Breakdown */}
                  <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                        <FaMoneyBillWave className="text-emerald-400" />
                        <span>Revenue by Product</span>
                      </h3>
                      <span className="text-xs font-mono text-emerald-400">
                        {analytics.summary.activeCoverLetterSubscriptions} active CL subs
                      </span>
                    </div>

                    <div className="space-y-3">
                      {analytics.revenueSummary.products.map((prod) => (
                        <div
                          key={prod.key}
                          className="p-3.5 bg-zinc-950 border border-zinc-800/80 rounded-xl flex items-center justify-between"
                        >
                          <div>
                            <p className="text-xs font-bold text-white">{prod.label}</p>
                            <p className="text-[11px] font-mono text-zinc-500">
                              {prod.count} successful payment{prod.count === 1 ? '' : 's'}
                            </p>
                          </div>
                          <p className="text-sm font-black font-mono text-emerald-400">
                            ₦{prod.revenueNgn.toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= DOWNLOAD MONITOR TAB ================= */}
          {selectedTab === 'downloads' && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-black uppercase text-white">
                    Download Performance &amp; Format Monitor
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Compare CV PDF, CV .DOCX, Cover Letter PDF, and Cover Letter .DOCX side-by-side.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 bg-[#0f0f12] p-1 rounded-xl border border-zinc-800 self-start">
                  {[7, 14, 30, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleTrendDaysChange(d)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                        trendDays === d
                          ? 'bg-accent-cyan text-black font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {d}D
                    </button>
                  ))}
                </div>
              </div>

              {renderChannelComparison()}

              {analytics && (
                <>
                  {/* Daily Trend Chart */}
                  <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                          Daily Download Volume ({trendDays} Days)
                        </h3>
                        <p className="text-[11px] font-mono text-zinc-400">
                          Stacked volume comparing CV PDF, CV .DOCX, Cover Letter PDF, and Cover Letter .DOCX
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-3 text-[11px] font-mono">
                        <span className="flex items-center gap-1.5 text-zinc-300">
                          <span className="w-2.5 h-2.5 rounded-sm bg-accent-cyan" /> CV PDF
                        </span>
                        <span className="flex items-center gap-1.5 text-zinc-300">
                          <span className="w-2.5 h-2.5 rounded-sm bg-purple-500" /> CV .DOCX
                        </span>
                        <span className="flex items-center gap-1.5 text-zinc-300">
                          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" /> CL PDF
                        </span>
                        <span className="flex items-center gap-1.5 text-zinc-300">
                          <span className="w-2.5 h-2.5 rounded-sm bg-accent-pink" /> CL .DOCX
                        </span>
                      </div>
                    </div>

                    <div className="h-52 flex items-end gap-1.5 sm:gap-2 pt-4 border-b border-zinc-800 pb-2 overflow-x-auto">
                      {analytics.dailyTrend.map((day) => {
                        const heightPct = Math.round((day.total / maxDailyTotal) * 100);
                        return (
                          <div
                            key={day.date}
                            className="flex-1 min-w-[18px] flex flex-col items-center gap-1.5 group h-full justify-end"
                            title={`${day.date}: ${day.total} total (CV PDF: ${day.cvPdf}, CV DOCX: ${day.cvDocx}, CL PDF: ${day.coverLetterPdf}, CL DOCX: ${day.coverLetterDocx})`}
                          >
                            <span className="text-[9px] font-mono text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity">
                              {day.total}
                            </span>
                            <div
                              className="w-full max-w-[26px] rounded-t-md overflow-hidden flex flex-col-reverse bg-zinc-900/60 border border-zinc-800/50 transition-all"
                              style={{
                                height: `${day.total > 0 ? Math.max(heightPct, 10) : 4}%`,
                              }}
                            >
                              {day.cvPdf > 0 && (
                                <div
                                  className="w-full bg-accent-cyan"
                                  style={{ height: `${(day.cvPdf / day.total) * 100}%` }}
                                />
                              )}
                              {day.cvDocx > 0 && (
                                <div
                                  className="w-full bg-purple-500"
                                  style={{ height: `${(day.cvDocx / day.total) * 100}%` }}
                                />
                              )}
                              {day.coverLetterPdf > 0 && (
                                <div
                                  className="w-full bg-emerald-400"
                                  style={{
                                    height: `${(day.coverLetterPdf / day.total) * 100}%`,
                                  }}
                                />
                              )}
                              {day.coverLetterDocx > 0 && (
                                <div
                                  className="w-full bg-accent-pink"
                                  style={{
                                    height: `${(day.coverLetterDocx / day.total) * 100}%`,
                                  }}
                                />
                              )}
                            </div>
                            <span className="text-[9px] font-mono text-zinc-500 rotate-0 truncate">
                              {day.date.slice(5)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* CV Template & Cover Letter Categories Split */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                        CV Template Breakdown
                      </h3>
                      <div className="space-y-3">
                        {analytics.cvTemplates.map((tmpl) => (
                          <div
                            key={tmpl.key}
                            className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl flex items-center justify-between"
                          >
                            <span className="text-sm text-white font-medium">
                              {tmpl.label}
                            </span>
                            <span className="text-lg font-black font-mono text-accent-cyan">
                              {tmpl.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                        Cover Letter Breakdown (Job vs Scholarship)
                      </h3>
                      <div className="space-y-3">
                        {analytics.coverLetterCategories.map((cat) => (
                          <div
                            key={cat.key}
                            className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl flex items-center justify-between"
                          >
                            <div>
                              <p className="text-sm text-white font-medium">{cat.label}</p>
                              <p className="text-[11px] font-mono text-zinc-500">
                                {cat.createdCount} saved • PDF {cat.pdfCount} • .DOCX {cat.docxCount}
                              </p>
                            </div>
                            <span className="text-lg font-black font-mono text-accent-pink">
                              {cat.downloadCount}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Recent Downloads Table & Recent Transactions Table */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                        Recent Download Events
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                              <th className="py-2 pr-3">User</th>
                              <th className="py-2 pr-3">Document</th>
                              <th className="py-2 pr-3">Format</th>
                              <th className="py-2 pr-3">Tier</th>
                              <th className="py-2">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/60 text-xs">
                            {analytics.recentDownloads.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={5}
                                  className="py-6 text-center text-zinc-500 font-mono"
                                >
                                  No downloads recorded yet.
                                </td>
                              </tr>
                            ) : (
                              analytics.recentDownloads.map((dl) => (
                                <tr key={dl.id}>
                                  <td className="py-2.5 pr-3">
                                    <p className="font-medium text-white truncate max-w-[140px]">
                                      {dl.userName}
                                    </p>
                                    <p className="text-[10px] text-zinc-500 font-mono truncate max-w-[140px]">
                                      {dl.userEmail}
                                    </p>
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-[11px] uppercase text-zinc-300">
                                    {dl.documentType === 'cover_letter'
                                      ? `CL (${dl.category})`
                                      : `CV (${dl.category})`}
                                  </td>
                                  <td className="py-2.5 pr-3">
                                    <span
                                      className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                                        dl.format === 'docx'
                                          ? 'bg-accent-pink/15 text-accent-pink'
                                          : 'bg-accent-cyan/15 text-accent-cyan'
                                      }`}
                                    >
                                      {dl.format}
                                    </span>
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-[11px]">
                                    {dl.isFree ? (
                                      <span className="text-zinc-400">Free</span>
                                    ) : (
                                      <span className="text-emerald-400">Paid</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 text-[10px] font-mono text-zinc-500 whitespace-nowrap">
                                    {dl.createdAt
                                      ? new Date(dl.createdAt).toLocaleDateString()
                                      : '—'}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                        Recent Payment Transactions
                      </h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-zinc-800 text-[10px] font-mono uppercase text-zinc-500">
                              <th className="py-2 pr-3">User</th>
                              <th className="py-2 pr-3">Product</th>
                              <th className="py-2 pr-3">Amount</th>
                              <th className="py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/60 text-xs">
                            {analytics.recentTransactions.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={4}
                                  className="py-6 text-center text-zinc-500 font-mono"
                                >
                                  No transactions yet.
                                </td>
                              </tr>
                            ) : (
                              analytics.recentTransactions.map((tx) => (
                                <tr key={tx.id}>
                                  <td className="py-2.5 pr-3">
                                    <p className="font-medium text-white truncate max-w-[140px]">
                                      {tx.userName}
                                    </p>
                                    <p className="text-[10px] text-zinc-500 font-mono truncate max-w-[140px]">
                                      {tx.userEmail}
                                    </p>
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-[11px] text-zinc-300">
                                    {tx.type}
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono font-bold text-white">
                                    ₦{tx.amount.toLocaleString()}
                                  </td>
                                  <td className="py-2.5">
                                    <span
                                      className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                                        tx.status === 'successful'
                                          ? 'bg-emerald-500/15 text-emerald-400'
                                          : tx.status === 'pending'
                                            ? 'bg-amber-500/15 text-amber-300'
                                            : 'bg-red-500/15 text-red-400'
                                      }`}
                                    >
                                      {tx.status}
                                    </span>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================= USERS MANAGEMENT TAB ================= */}
          {selectedTab === 'users' && (
            <div className="space-y-6">
              <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
                <form onSubmit={handleSearchSubmit} className="flex gap-2 flex-1 max-w-md">
                  <div className="relative flex-1">
                    <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 text-xs" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by name or email..."
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:outline-none focus:border-accent-cyan"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-accent-cyan text-black font-bold text-xs uppercase cursor-pointer"
                  >
                    Search
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-2">
                  {['all', 'applicant', 'recruiter', 'admin'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRoleFilterChange(r)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase cursor-pointer transition-colors ${
                        roleFilter === r
                          ? 'bg-accent-pink text-white font-bold'
                          : 'bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#0f0f12] border border-zinc-800 rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
                  <p className="text-xs font-mono uppercase text-zinc-400">
                    Showing {users.length} of {usersTotal} users
                  </p>
                  <p className="text-xs font-mono text-zinc-500">
                    Page {usersPage} / {usersTotalPages}
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 text-[11px] font-mono uppercase text-zinc-500 bg-zinc-950/60">
                        <th className="py-3 px-6">User</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Location</th>
                        <th className="py-3 px-4">Joined</th>
                        <th className="py-3 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70 text-sm">
                      {loadingUsers ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-zinc-500 font-mono">
                            Loading users...
                          </td>
                        </tr>
                      ) : users.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-zinc-500 font-mono">
                            No users match your search.
                          </td>
                        </tr>
                      ) : (
                        users.map((u) => (
                          <tr key={u.id} className="hover:bg-zinc-900/40 transition-colors">
                            <td className="py-3.5 px-6">
                              <p className="font-bold text-white">{u.name}</p>
                              <p className="text-xs font-mono text-zinc-400">{u.email}</p>
                            </td>
                            <td className="py-3.5 px-4">
                              <select
                                value={u.role}
                                disabled={updatingUserId === u.id}
                                onChange={(e) =>
                                  handleUserRoleUpdate(
                                    u.id,
                                    e.target.value as 'applicant' | 'recruiter' | 'admin'
                                  )
                                }
                                className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1 text-xs font-mono text-white focus:outline-none focus:border-accent-cyan"
                              >
                                <option value="applicant">applicant</option>
                                <option value="recruiter">recruiter</option>
                                <option value="admin">admin</option>
                              </select>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-zinc-400">
                              {[u.state, u.country].filter(Boolean).join(', ') || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-xs font-mono text-zinc-500">
                              {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                            </td>
                            <td className="py-3.5 px-6 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleQuickEmailUser(u.email)}
                                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-accent-cyan text-xs font-mono cursor-pointer"
                                  title="Send email to user"
                                >
                                  <FaEnvelope />
                                </button>
                                <button
                                  type="button"
                                  disabled={updatingUserId === u.id}
                                  onClick={() => handleDeleteUser(u.id, u.email)}
                                  className="px-2.5 py-1 rounded bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-mono cursor-pointer disabled:opacity-40"
                                  title="Delete user"
                                >
                                  <FaTrash />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {usersTotalPages > 1 && (
                  <div className="px-6 py-4 border-t border-zinc-800 flex items-center justify-between">
                    <button
                      type="button"
                      disabled={usersPage <= 1}
                      onClick={() => fetchUsers(usersPage - 1, userSearch, roleFilter)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300 disabled:opacity-40 cursor-pointer"
                    >
                      ← Previous
                    </button>
                    <button
                      type="button"
                      disabled={usersPage >= usersTotalPages}
                      onClick={() => fetchUsers(usersPage + 1, userSearch, roleFilter)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300 disabled:opacity-40 cursor-pointer"
                    >
                      Next →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= ANNOUNCEMENTS & EMAILS TAB ================= */}
          {selectedTab === 'announcements' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
              <form
                onSubmit={handleSendEmail}
                className="xl:col-span-7 bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                  <h2 className="text-base font-bold uppercase tracking-wider text-white">
                    Compose Email or Broadcast
                  </h2>

                  <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode('bulk');
                        setEmailBanner((prev) => (prev === 'christmas' ? 'none' : prev));
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 cursor-pointer ${
                        emailMode === 'bulk'
                          ? 'bg-accent-cyan text-black font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <FaBullhorn /> Bulk
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode('holiday');
                        setEmailBanner((prev) => (prev === 'none' ? 'christmas' : prev));
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 cursor-pointer ${
                        emailMode === 'holiday'
                          ? 'bg-accent-pink text-white font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <FaGift /> Holiday
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmailMode('individual')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 cursor-pointer ${
                        emailMode === 'individual'
                          ? 'bg-emerald-400 text-black font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <FaPaperPlane /> Single User
                    </button>
                  </div>
                </div>

                {emailMode === 'individual' && (
                  <div>
                    <label className="block text-xs font-mono uppercase text-zinc-400 mb-1">
                      Recipient Email *
                    </label>
                    <input
                      type="email"
                      value={targetEmail}
                      onChange={(e) => setTargetEmail(e.target.value)}
                      placeholder="user@example.com"
                      required
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-accent-cyan"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-zinc-400 mb-1">
                      Subject *
                    </label>
                    <input
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      placeholder="New AI Cover Letter Studio is Live"
                      required
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-accent-cyan"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-zinc-400 mb-1">
                      Email Heading
                    </label>
                    <input
                      type="text"
                      value={emailHeading}
                      onChange={(e) => setEmailHeading(e.target.value)}
                      placeholder="Upgrade Your Career Tools"
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-accent-cyan"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-zinc-400 mb-1">
                    Email Banner
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
                    <select
                      value={emailBanner}
                      onChange={(e) => setEmailBanner(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-accent-cyan"
                    >
                      {EMAIL_BANNER_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                      {customBanner && (
                        <option value={customBanner.key}>Custom uploaded banner</option>
                      )}
                    </select>
                    <label
                      className={`inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-950 text-xs font-mono uppercase tracking-wider cursor-pointer hover:border-accent-cyan ${
                        uploadingBanner ? 'opacity-50 pointer-events-none' : ''
                      }`}
                    >
                      {uploadingBanner ? 'Uploading...' : 'Upload Banner'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleBannerUpload}
                        disabled={uploadingBanner}
                      />
                    </label>
                  </div>
                  {(() => {
                    const previewUrl =
                      emailBanner === 'none'
                        ? undefined
                        : customBanner?.key === emailBanner
                          ? customBanner.url
                          : EMAIL_BANNER_PREVIEWS[emailBanner];
                    return previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Selected email banner preview"
                        className="mt-3 w-full rounded-xl border border-zinc-800"
                      />
                    ) : (
                      <p className="mt-2 text-[10px] font-mono text-zinc-500">
                        JPG, PNG or WEBP up to 5MB. Appears at the top of the email.
                      </p>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-zinc-400 mb-1">
                    Message Body *
                  </label>
                  <textarea
                    rows={6}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    placeholder="Write your announcement or direct user message..."
                    required
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-accent-cyan"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-zinc-400 mb-1">
                      CTA Button Text
                    </label>
                    <input
                      type="text"
                      value={emailButtonText}
                      onChange={(e) => setEmailButtonText(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-accent-cyan"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-zinc-400 mb-1">
                      CTA Button URL
                    </label>
                    <input
                      type="url"
                      value={emailButtonUrl}
                      onChange={(e) => setEmailButtonUrl(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-accent-cyan"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={sendingEmail}
                  className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-accent-cyan to-accent-pink text-black font-bold text-xs uppercase tracking-widest cursor-pointer hover:opacity-95 disabled:opacity-50"
                >
                  {sendingEmail
                    ? 'Dispatching Emails...'
                    : emailMode === 'individual'
                      ? `Send Email to ${targetEmail || 'User'}`
                      : emailMode === 'holiday'
                        ? 'Send Holiday Broadcast to All Users'
                        : 'Send Bulk Announcement to All Users'}
                </button>
              </form>

              <div className="xl:col-span-5 bg-[#0f0f12] border border-zinc-800 rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                  Recent Broadcast History
                </h3>

                {announcementHistory.length === 0 ? (
                  <p className="text-xs font-mono text-zinc-500 py-8 text-center">
                    No broadcasts logged yet.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                    {announcementHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span
                              className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded ${
                                item.type === 'holiday'
                                  ? 'bg-accent-pink/15 text-accent-pink'
                                  : 'bg-accent-cyan/15 text-accent-cyan'
                              }`}
                            >
                              {item.type}
                            </span>
                            <h4 className="text-sm font-bold text-white mt-1.5">
                              {item.subject}
                            </h4>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteAnnouncement(item.id)}
                            className="text-zinc-500 hover:text-red-400 p-1 cursor-pointer"
                            title="Delete record"
                          >
                            <FaTrash className="text-xs" />
                          </button>
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-2">{item.body}</p>
                        <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 pt-1 border-t border-zinc-800/70">
                          <span className="flex items-center gap-1 text-emerald-400">
                            <FaCheckCircle /> {item.sentCount ?? 0} sent • {item.failedCount ?? 0} failed
                          </span>
                          <span>
                            {item.createdAt
                              ? new Date(item.createdAt).toLocaleDateString()
                              : ''}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
