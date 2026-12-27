import { useState } from 'react';
import SleekToast, { toast } from 'sleek-toast';
import { FaEyeSlash, FaEye } from "react-icons/fa";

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
    setIsLoggingIn(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (response.ok) {
        const json = await response.json();
        const payload = json.data ?? json;
        const { token, user } = payload as { token?: string; user?: { role?: string } };

        if (!token || user?.role !== 'admin') {
          toast.error('Access restricted to administrators', 4000);
          return;
        }

        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        sessionStorage.setItem(
          'auth',
          JSON.stringify({ token, user, expiry: Date.now() + 24 * 60 * 60 * 1000 })
        );

        toast.success('Welcome back, Administrator!', 5000);
        onAuthenticated?.();
        // Full reload so AuthProvider picks up the freshly stored session
        window.location.href = '/admin/dashboard';
      } else {
        const errorMessage = response.headers.get('content-type') === 'application/json' 
          ? (await response.text()) || 'Invalid credentials' 
          : 'Login failed';
        
        toast.error(errorMessage, 4000);
      }
    } catch (err) {
      let message = 'Something went wrong';
      if (err instanceof Error) {
        message = err.message;
      }
      toast.error(message, 4000);
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="h-screen bg-white dark:bg-cyber-dark text-zinc-700 dark:text-zinc-300 font-sans antialiased selection:bg-accent-pink selection:text-white">
      <SleekToast />
      <div className="flex items-center justify-center lg:h-screen h-fit lg:py-24 px-6">
        {/* Header */}
        <div className="w-full max-w-md text-center mb-12">
          <div className="mb-8 flex items-center justify-center gap-3 mx-auto">
            <div className="relative w-8 h-8">
              <div className="absolute inset-0 bg-accent-cyan transform -skew-x-16" />
              <div className="absolute inset-0 bg-accent-pink transform skew-x-16 translate-x-2 mix-blend-screen" />
            </div>
            <span className="text-lg font-black tracking-tighter uppercase font-mono">ADMIN</span>
          </div>
          
          <h1 className="text-4xl font-extrabold tracking-tighter uppercase mb-3">Admin Access</h1>
          <p className="text-xs font-mono tracking-widest text-zinc-500">ACCESS_PANEL_V2.0</p>
        </div>

        {/* Background glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-linear-to-r from-accent-cyan/10 to-accent-pink/10 rounded-full blur-[120px] pointer-events-none -z-10" />

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="relative bg-white dark:bg-cyber-dark border border-zinc-800 p-8 space-y-6">
          {/* Status Indicator */}
          <div className="absolute top-4 right-4 text-[10px] font-mono text-accent-cyan-light dark:text-accent-cyan/60 flex items-center gap-1">
            <span className="w-2 h-2 bg-accent-cyan animate-pulse rounded-full" />
            SYSTEM ACTIVE
          </div>

          {/* Email Field */}
          <div className="space-y-2">
            <label className="text-xs font-mono tracking-widest text-zinc-500 uppercase dark:text-zinc-400">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@match-nexx.com"
              className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-accent-cyan transition-colors placeholder:text-zinc-700 dark:text-zinc-200"
            />
          </div>

          {/* Password Field */}
          <div className="space-y-2">
            <label className="text-xs font-mono tracking-widest text-zinc-500 uppercase dark:text-zinc-400">Password</label>
            <div className="w-full bg-white dark:bg-cyber-dark/50 border border-zinc-800 px-4 py-3 flex justify-between">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
                className="text-sm focus:outline-none focus:border-accent-cyan transition-colors placeholder:text-zinc-700 dark:text-zinc-200 flex-grow"
              />
              {showPassword ? <FaEye onClick={() => setShowPassword(!showPassword)} className='cursor-pointer' /> : <FaEyeSlash onClick={() => setShowPassword(!showPassword)} className='cursor-pointer' />}
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="w-full relative px-6 py-3 text-xs font-bold uppercase tracking-widest bg-transparent text-white border border-accent-pink hover:shadow-[0_0_30px_rgba(255,0,85,0.3)] transition-all duration-300 overflow-hidden group"
            disabled={isLoggingIn}
          >
            <span className="relative z-10">{isLoggingIn ? 'Authenticating...' : 'Authenticate'}</span>
            <div className="absolute inset-0 bg-accent-pink transform translate-y-full group-hover:translate-y-0 transition-transform duration-300 z-0" />
          </button>

          {/* Divider */}
          <div className="border-t border-zinc-800 pt-6">
            <p className="text-center text-zinc-500 text-xs dark:text-zinc-400">
              Access restricted to authorized personnel only.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
