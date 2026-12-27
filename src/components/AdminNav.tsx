import { Link } from 'react-router-dom';
import SleekToast, { toast } from 'sleek-toast';
import { FaUser } from "react-icons/fa";

interface AdminNavProps {
  onLogout?: () => void;
}

export default function AdminNav({ onLogout }: AdminNavProps) {
  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      toast.success('Logged out successfully');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      sessionStorage.removeItem('auth');
      onLogout?.();
      window.location.href = '/admin/login';
    }
  };

  return (
    <>
      {/* Admin Navigation Bar */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-cyber-dark/80 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Top Bar */}
          <div className="flex justify-between items-center py-3">
            {/* Logo */}
            <Link to="/admin/dashboard" className="flex items-center gap-2 group">
              <div className="relative w-8 h-8 transition-all duration-300">
                <div className="absolute inset-0 bg-gradient-to-br from-accent-cyan/70 to-accent-pink/70 group-hover:scale-110" />
              </div>
              <span className="text-xs font-bold tracking-tight text-gray-900 dark:text-white uppercase">
                MatchNexx<span className="text-[#06b6d4]">Admin</span>
              </span>
            </Link>

            {/* User Info */}
            <div className="flex items-center gap-4">
              <button onClick={handleLogout} className="hidden md:flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-accent-pink transition-colors duration-200 group">
                <FaUser className="w-4 h-4" />
                <span className="hidden lg:inline">Logout</span>
              </button>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="flex items-center gap-1 sm:gap-3 py-2 overflow-x-auto">
            <Link to="/admin/dashboard" className="nav-link">Dashboard</Link>
            <Link to="/admin/users" className="nav-link">Users</Link>
            <Link to="/admin/announcements" className="nav-link">Announcements</Link>
            <Link to="/admin/emails" className="nav-link">Emails</Link>
            <Link to="/settings" className="nav-link">Settings</Link>
          </div>
        </div>
      </nav>

      {/* Mobile Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-cyber-dark border-t border-zinc-200 dark:border-zinc-800 z-[41]">
        <div className="flex items-center justify-around py-2">
          <Link to="/admin/dashboard" className="mobile-nav-link">Dashboard</Link>
          <Link to="/admin/users" className="mobile-nav-link">Users</Link>
          <Link to="/admin/announcements" className="mobile-nav-link">Announcements</Link>
          <Link to="/settings" className="mobile-nav-link">Settings</Link>
        </div>
      </nav>

      <SleekToast />
    </>
  );
}
