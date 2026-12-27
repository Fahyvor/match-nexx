import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SleekToast, { toast } from 'sleek-toast';
import { FaEnvelope, FaUser, FaChartBar, FaArrowLeft } from "react-icons/fa";

interface AdminDashboardProps {
  onLogout?: () => void;
}

function fieldValue(id: string): string {
  const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
  return el?.value || '';
}

export default function AdminDashboard({ onLogout }: AdminDashboardProps) {
  const [selectedTab, setSelectedTab] = useState('overview');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ totalUsers: 0, activeApplicants: 0, activeRecruiters: 0 });

  // Fetch users data
  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/admin/users?page=1&limit=20');
      if (response.ok) {
        const data = await response.json();
        setUsers(data.users || []);
      }
    } finally {
      setLoading(false);
    }
  };

  // Fetch stats
  const fetchStats = async () => {
    try {
      const response = await fetch('/api/admin/stats');
      if (response.ok) {
        setStats(await response.json());
      }
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    }
  };

  // Send announcement email
  const handleSendAnnouncement = async () => {
    try {
      const response = await fetch('/api/admin/emails/bulk-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: fieldValue('announcement-subject'),
          message: fieldValue('announcement-message'),
          heading: fieldValue('announcement-heading'),
          buttonText: fieldValue('announcement-button-text'),
          buttonUrl: fieldValue('announcement-button-url')
        }),
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(`Successfully sent ${result.sent} emails. ${result.failed} failed.`);
      } else {
        const err = await response.text();
        toast.error(err || 'Failed to send emails');
      }
    } catch (error) {
      toast.error('An error occurred while sending emails');
    }
  };

  // Send holiday announcement
  const handleSendHolidayAnnouncement = async () => {
    try {
      const response = await fetch('/api/admin/emails/holiday-announcement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: fieldValue('holiday-subject'),
          message: fieldValue('holiday-message'),
          heading: fieldValue('holiday-heading'),
          buttonText: fieldValue('holiday-button-text'),
          buttonUrl: fieldValue('holiday-button-url')
        }),
      });

      if (response.ok) {
        const result = await response.json();
        toast.success(`Successfully sent ${result.sent} holiday announcements. ${result.failed} failed.`);
      } else {
        const err = await response.text();
        toast.error(err || 'Failed to send holiday announcement');
      }
    } catch (error) {
      toast.error('An error occurred while sending holiday announcement');
    }
  };

  // Logout
  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      sessionStorage.removeItem('auth');
      onLogout?.();
      toast.success('Logged out successfully');
      window.location.href = '/admin/login';
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-cyber-dark text-gray-900 dark:text-gray-100 font-sans">
      <SleekToast />
      
      {/* Header */}
      <nav className="bg-white dark:bg-cyber-dark border-b border-zinc-800 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <Link to="/admin/dashboard" className="flex items-center gap-3">
              <div className="relative w-8 h-8">
                <div className="absolute inset-0 bg-gradient-to-r from-accent-cyan/60 to-accent-pink/60" />
              </div>
              <span className="font-bold text-lg tracking-tight">ADMIN PANEL</span>
            </Link>

            <button onClick={handleLogout} className="flex items-center gap-2 text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-accent-pink transition-colors">
              <FaArrowLeft /> Logout
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white dark:bg-cyber-dark p-6 rounded-lg border border-zinc-800 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-accent-cyan/10 rounded-lg flex items-center justify-center">
                <FaUser className="text-accent-cyan text-2xl" />
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Total Users</p>
                <p className="text-3xl font-bold">{stats.totalUsers || 'Loading...'}</p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-cyber-dark p-6 rounded-lg border border-zinc-800 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-accent-pink/10 rounded-lg flex items-center justify-center">
                <FaUser className="text-accent-pink text-2xl" />
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Active Applicants</p>
                <p className="text-3xl font-bold">{stats.activeApplicants || 'Loading...'}</p>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-cyber-dark p-6 rounded-lg border border-zinc-800 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-accent-lime/10 rounded-lg flex items-center justify-center">
                <FaUser className="text-accent-lime text-2xl" />
              </div>
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Active Recruiters</p>
                <p className="text-3xl font-bold">{stats.activeRecruiters || 'Loading...'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 mb-6 border-b border-zinc-800 pb-4 overflow-x-auto">
          <button
            onClick={() => setSelectedTab('overview')}
            className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
              selectedTab === 'overview'
                ? 'border-b-2 border-accent-pink text-gray-900 dark:text-white'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            <FaChartBar className="inline mr-2" />
            Overview & Analytics
          </button>
          <button
            onClick={() => setSelectedTab('users')}
            className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
              selectedTab === 'users'
                ? 'border-b-2 border-accent-pink text-gray-900 dark:text-white'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            <FaUser className="inline mr-2" />
            Users Management
          </button>
          <button
            onClick={() => setSelectedTab('announcements')}
            className={`pb-3 text-sm font-medium whitespace-nowrap transition-colors ${
              selectedTab === 'announcements'
                ? 'border-b-2 border-accent-pink text-gray-900 dark:text-white'
                : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            <FaEnvelope className="inline mr-2" />
            Email & Announcements
          </button>
        </div>

        {/* Overview Tab */}
        {selectedTab === 'overview' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold mb-4">System Overview</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-cyber-dark p-6 rounded-lg border border-zinc-800">
                <h3 className="font-semibold mb-4">Dashboard Overview</h3>
                
                <div className="space-y-4">
                  <div className="flex justify-between items-center py-3 border-b border-zinc-200 dark:border-zinc-700">
                    <span className="text-gray-500 dark:text-gray-400">Total Users</span>
                    <strong className="text-accent-cyan">{stats.totalUsers}</strong>
                  </div>
                  
                  <div className="flex justify-between items-center py-3 border-b border-zinc-200 dark:border-zinc-700">
                    <span className="text-gray-500 dark:text-gray-400">Applicants</span>
                    <strong className="text-accent-pink">{stats.activeApplicants}</strong>
                  </div>
                  
                  <div className="flex justify-between items-center py-3">
                    <span className="text-gray-500 dark:text-gray-400">Recruiters</span>
                    <strong className="text-accent-lime">{stats.activeRecruiters}</strong>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-cyber-dark p-6 rounded-lg border border-zinc-800">
                <h3 className="font-semibold mb-4">System Status</h3>
                
                <div className="space-y-4">
                  <div className="p-3 bg-green-100 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800 flex items-center gap-3">
                    <span className="text-green-700 dark:text-green-400 font-medium">● Online</span>
                    <span className="text-sm text-gray-600 dark:text-gray-400">Server Status: Active</span>
                  </div>
                  
                  <div className="p-3 bg-blue-100 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800 flex items-center gap-3">
                    <span className="text-blue-700 dark:text-blue-400 font-medium">● Running</span>
                    <span className="text-sm text-gray-600 dark:text-gray-400">API Services: Active</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
              <h4 className="font-semibold mb-2">🔐 Security Notice</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                You are logged in as an Administrator. All actions taken here have full system access. Please ensure you are authorized to perform these operations.
              </p>
            </div>
          </div>
        )}

        {/* Users Tab */}
        {selectedTab === 'users' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold mb-4">User Management</h2>
            
            <div className="bg-white dark:bg-cyber-dark p-4 rounded-lg border border-zinc-800 shadow-sm">
              <div className="flex justify-between items-center mb-4">
                <p className="text-gray-600 dark:text-gray-400 text-sm">Total Users: {users.length}</p>
                <button onClick={fetchUsers} className="text-accent-cyan hover:underline">Refresh Data</button>
              </div>

              <table className="w-full">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-700">
                    <th className="py-3 text-left text-sm font-medium text-gray-500 dark:text-gray-400">Email</th>
                    <th className="py-3 text-left text-sm font-medium text-gray-500 dark:text-gray-400">Name</th>
                    <th className="py-3 text-left text-sm font-medium text-gray-500 dark:text-gray-400">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={3} className="text-center py-8">
                        <div className="w-6 h-6 border-t-2 border-gray-500 dark:border-gray-400 animate-spin mx-auto" />
                      </td>
                    </tr>
                  ) : (
                    users.map((user: any) => (
                      <tr key={user.id} className="border-b border-zinc-100 dark:border-zinc-800">
                        <td className="py-3 text-sm font-mono">{user.email}</td>
                        <td className="py-3 text-sm">{user.name}</td>
                        <td className="py-3 text-sm">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            user.userType === 'admin' ? 'bg-accent-pink/10 text-accent-pink' :
                            user.userType === 'recruiter' ? 'bg-accent-cyan/10 text-accent-cyan' :
                            'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                          }`}>
                            {user.userType}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-accent-pink/5 dark:bg-accent-pink/10 p-4 rounded-lg border border-accent-pink/20 dark:border-accent-pink/30">
              <h4 className="font-semibold text-accent-pink mb-2">🔒 Security Access</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                You have Administrator privileges with full system access. 
                Please only manage users you're authorized to interact with.
              </p>
            </div>
          </div>
        )}

        {/* Email & Announcements Tab */}
        {selectedTab === 'announcements' && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold mb-4">Email & Announcement Management</h2>

            {/* Send Bulk Announcements */}
            <div className="bg-white dark:bg-cyber-dark p-6 rounded-lg border border-zinc-800 shadow-sm mb-6">
              <h3 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">📧 Send Bulk Announcement</h3>
              
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Subject</label>
                  <input
                    id="announcement-subject"
                    type="text"
                    placeholder="Important Update - MatchNexx Platform"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Heading</label>
                  <input
                    id="announcement-heading"
                    type="text"
                    placeholder="Update Your Profile Now"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Message Body</label>
                  <textarea
                    id="announcement-message"
                    rows={4}
                    placeholder={`Dear User,

We're excited to share some important updates about the platform. Please take note of these changes...`}
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Button Text (Optional)</label>
                  <input
                    id="announcement-button-text"
                    type="text"
                    placeholder="Visit Our Website"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Button URL (Optional)</label>
                  <input
                    id="announcement-button-url"
                    type="text"
                    placeholder="https://www.match-nexx.com"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <button
                  onClick={handleSendAnnouncement}
                  className="col-span-2 w-full relative px-6 py-3 text-xs font-bold uppercase tracking-widest bg-gradient-to-r from-accent-cyan to-accent-pink text-white border-0 rounded-lg shadow-[0_4px_15px_rgba(0,0,0,0.2)] hover:shadow-[0_8px_25px_rgba(0,0,0,0.3)] transition-all duration-300 font-mono"
                >
                  <span className="text-accent-pink">📡</span> SEND BULK ANNOUNCEMENT TO ALL USERS
                </button>
              </div>
            </div>

            {/* Holiday Announcement */}
            <div className="bg-white dark:bg-cyber-dark p-6 rounded-lg border border-zinc-800 shadow-sm">
              <h3 className="text-xl font-semibold mb-4 text-gray-900 dark:text-white">🎄 Send Holiday Announcement</h3>
              
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Subject</label>
                  <input
                    id="holiday-subject"
                    type="text"
                    placeholder="Merry Christmas &amp; Happy New Year"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Heading</label>
                  <input
                    id="holiday-heading"
                    type="text"
                    placeholder="Season's Greetings from MatchNexx"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Message</label>
                  <textarea
                    id="holiday-message"
                    rows={4}
                    placeholder="Warm holiday wishes to all our valued users and community members..."
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Button Text</label>
                  <input
                    id="holiday-button-text"
                    type="text"
                    placeholder="Learn More"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-gray-500 uppercase dark:text-gray-400 mb-1">Button URL</label>
                  <input
                    id="holiday-button-url"
                    type="text"
                    placeholder="https://www.match-nexx.com"
                    className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors dark:text-zinc-200"
                  />
                </div>

                <button
                  onClick={handleSendHolidayAnnouncement}
                  className="col-span-2 w-full relative px-6 py-3 text-xs font-bold uppercase tracking-widest bg-gradient-to-r from-accent-cyan to-accent-lime text-white border-0 rounded-lg shadow-[0_4px_15px_rgba(0,0,0,0.2)] hover:shadow-[0_8px_25px_rgba(0,0,0,0.3)] transition-all duration-300 font-mono"
                >
                  <span className="text-accent-lime">🎁</span> SEND HOLIDAY ANNOUNCEMENT TO ALL USERS
                </button>
              </div>
            </div>

            {/* Info Card */}
            <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
              <h4 className="font-semibold mb-2 text-gray-900 dark:text-white">💡 Email Sending Features</h4>
              <ul className="list-disc list-inside space-y-2 text-sm text-gray-600 dark:text-gray-400">
                <li>Bulk sending is limited to 10 recipients per batch to avoid overwhelming the system</li>
                <li>All announcements include your branded HTML template with styled layout</li>
                <li>Holiday announcements can attach banner images for festive look</li>
                <li>Button links support both HTTP and HTTPS URLs</li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12 pt-6 border-t border-zinc-800">
        <p className="text-center text-sm text-gray-500 dark:text-gray-400">
          © 2026 MatchNexx - Admin Panel v2.0 | All rights reserved
        </p>
      </footer>
    </div>
  );
}
