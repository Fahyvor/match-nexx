import { Link, useLocation } from 'react-router-dom';
import SleekToast, { toast } from 'sleek-toast';
import { FaSignOutAlt, FaChartBar, FaDownload, FaUsers, FaEnvelope } from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';

interface AdminNavProps {
  onLogout?: () => void;
}

export default function AdminNav({ onLogout }: AdminNavProps) {
  const location = useLocation();
  const auth = useAuth();

  const handleLogout = async () => {
    await auth.logout();
    toast.success('Logged out successfully');
    onLogout?.();
    window.location.href = '/admin/login';
  };

  const links = [
    { to: '/admin/dashboard', label: 'Overview', icon: <FaChartBar className="w-3.5 h-3.5" /> },
    { to: '/admin/downloads', label: 'Downloads', icon: <FaDownload className="w-3.5 h-3.5" /> },
    { to: '/admin/users', label: 'Users', icon: <FaUsers className="w-3.5 h-3.5" /> },
    { to: '/admin/announcements', label: 'Emails', icon: <FaEnvelope className="w-3.5 h-3.5" /> },
  ];

  return (
    <>
      <nav className="sticky top-0 z-50 bg-[#0b0b0e]/95 backdrop-blur-md border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-3">
            <Link to="/admin/dashboard" className="flex items-center gap-2.5 group">
              <div className="relative w-7 h-7">
                <div className="absolute inset-0 bg-accent-cyan transform -skew-x-12" />
                <div className="absolute inset-0 bg-accent-pink transform skew-x-12 translate-x-1 mix-blend-screen" />
              </div>
              <span className="text-sm font-black tracking-tight text-white uppercase font-mono">
                MatchNexx<span className="text-accent-cyan">Admin</span>
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-2">
              {links.map((l) => {
                const active = location.pathname === l.to;
                return (
                  <Link
                    key={l.to}
                    to={l.to}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono uppercase transition-colors ${
                      active
                        ? 'bg-accent-cyan/15 text-accent-cyan border border-accent-cyan/40 font-bold'
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                    }`}
                  >
                    {l.icon}
                    <span>{l.label}</span>
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 text-xs font-mono uppercase text-zinc-400 hover:text-accent-pink transition-colors cursor-pointer"
            >
              <FaSignOutAlt />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </nav>
      <SleekToast />
    </>
  );
}
