import React, { useState, useEffect } from 'react';
import { Lock, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import toast from 'react-hot-toast';

export default function ResetPassword({ onSwitchPage }) {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Read token from URL fragment (#token=XXXX) for security
    const hash = window.location.hash;
    const params = new URLSearchParams(hash.replace('#', '?'));
    const tokenParam = params.get('token');

    if (tokenParam) {
      setToken(tokenParam);
      // Strip token from browser address bar history
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();

    if (password.length < 12) {
      toast.error('Password must be at least 12 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setLoading(true);

    // Simulate POST /auth/reset-password call
    setTimeout(() => {
      setLoading(false);
      toast.success('Password successfully reset! Please sign in.');
      if (onSwitchPage) onSwitchPage('login');
    }, 1000);
  };

  return (
    <AuthLayout 
      title="Choose New Password" 
      subtitle="Enter a new secure password for your account"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        
        {!token && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-xl text-xs">
            ⚠️ No token detected in link. Ensure you opened the full URL from your reset email.
          </div>
        )}

        {/* New Password */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">New Password</label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock className="w-4 h-4" />
            </span>
            <input 
              type="password" 
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 12 characters" 
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A] transition-all"
            />
          </div>
          <div className="flex items-center space-x-1.5 pt-1 text-[11px] text-gray-500">
            <ShieldCheck className={`w-3.5 h-3.5 ${password.length >= 12 ? 'text-[#5E7C0A]' : 'text-gray-400'}`} />
            <span>Minimum 12 characters required</span>
          </div>
        </div>

        {/* Confirm Password */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Confirm New Password</label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock className="w-4 h-4" />
            </span>
            <input 
              type="password" 
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password" 
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A] transition-all"
            />
          </div>
        </div>

        <button 
          type="submit" 
          disabled={loading || password.length < 12}
          className="w-full mt-2 py-3.5 px-4 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl shadow-lg transition-all duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
              <span className="text-sm">Updating password...</span>
            </>
          ) : (
            <>
              <span className="text-sm">Reset Password</span>
              <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
            </>
          )}
        </button>

      </form>
    </AuthLayout>
  );
}