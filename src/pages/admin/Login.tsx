import { useState } from 'react';
import { Link } from 'react-router-dom';
import SleekToast, { toast } from 'sleek-toast';
import { FaEyeSlash, FaEye, FaShieldAlt, FaArrowLeft } from 'react-icons/fa';

interface AdminLoginProps {
  onAuthenticated?: () => void;
}

export default function AdminLogin({ onAuthenticated }: AdminLoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error('Please enter your admin email and password.');
      return;
    }

    setIsLoggingIn(true);

    try {
      const response = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const contentType = response.headers.get('content-type') || '';
      const json = contentType.includes('application/json')
        ? await response.json()
        : null;

      if (response.ok && json?.success) {
        const payload = json.data ?? json;
        const { token, user } = payload as {
          token?: string;
          user?: { role?: string };
        };

        if (!token || user?.role !== 'admin') {
          toast.error('Access restricted to administrators', 4000);
          return;
        }

        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        sessionStorage.setItem(
          'auth',
          JSON.stringify({
            token,
            user,
            expiry: Date.now() + 24 * 60 * 60 * 1000,
          })
        );

        toast.success('Welcome back, Administrator!', 3000);
        onAuthenticated?.();
        window.location.href = '/admin/dashboard';
      } else {
        const errMsg =
          json?.error || json?.message || 'Invalid administrator credentials';
        toast.error(errMsg, 4000);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      toast.error(message, 4000);
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070708] text-zinc-200 font-sans antialiased selection:bg-accent-pink selection:text-white flex flex-col justify-center items-center px-4 py-12 relative overflow-hidden">
      <SleekToast />

      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[28rem] h-[28rem] bg-gradient-to-r from-accent-cyan/15 to-accent-pink/15 rounded-full blur-[120px] pointer-events-none" />

      <div className="w-full max-w-md relative z-10 space-y-8">
        {/* Back to public site */}
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-zinc-400 hover:text-accent-cyan transition-colors"
          >
            <FaArrowLeft className="text-[10px]" />
            <span>Back to MatchNexx</span>
          </Link>
        </div>

        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center justify-center gap-3">
            <div className="relative w-8 h-8">
              <div className="absolute inset-0 bg-accent-cyan transform -skew-x-12" />
              <div className="absolute inset-0 bg-accent-pink transform skew-x-12 translate-x-1.5 mix-blend-screen" />
            </div>
            <span className="text-xl font-black tracking-tight uppercase font-mono text-white">
              MATCH<span className="text-accent-cyan">.</span>NEXX{' '}
              <span className="text-accent-pink">ADMIN</span>
            </span>
          </div>

          <h1 className="text-3xl font-black tracking-tight uppercase text-white">
            Admin Console Access
          </h1>
          <p className="text-xs font-mono tracking-widest text-zinc-500">
            AUTH_GATEWAY // AUTHORIZED_PERSONNEL_ONLY
          </p>
        </div>

        {/* Form Card */}
        <form
          onSubmit={handleSubmit}
          className="relative bg-[#0f0f12] border border-zinc-800 rounded-2xl p-7 sm:p-8 space-y-6 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <span className="inline-flex items-center gap-2 text-xs font-mono text-zinc-400 uppercase">
              <FaShieldAlt className="text-accent-cyan" />
              <span>Secure Session</span>
            </span>
            <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1.5">
              <span className="w-2 h-2 bg-emerald-400 animate-pulse rounded-full" />
              SYSTEM ACTIVE
            </span>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-mono tracking-widest text-zinc-400 uppercase">
              Admin Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@match-nexx.com"
              required
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-accent-cyan transition-colors placeholder:text-zinc-600"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-mono tracking-widest text-zinc-400 uppercase">
              Password
            </label>
            <div className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 flex items-center gap-2 focus-within:border-accent-cyan transition-colors">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
                required
                className="text-sm bg-transparent focus:outline-none text-white placeholder:text-zinc-600 flex-1"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-zinc-400 hover:text-white cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <FaEye /> : <FaEyeSlash />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-3.5 px-6 text-xs font-bold uppercase tracking-widest bg-gradient-to-r from-accent-cyan to-accent-pink text-black rounded-xl shadow-lg hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
          >
            {isLoggingIn ? 'Authenticating...' : 'Sign In to Admin Console →'}
          </button>

          <p className="text-center text-zinc-500 text-xs pt-2 border-t border-zinc-800/80">
            Access restricted to verified MatchNexx administrators.
          </p>
        </form>
      </div>
    </div>
  );
}
