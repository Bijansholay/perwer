import React, { useState, useEffect } from 'react';
import { Lock, ArrowRight, Loader2, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import toast from 'react-hot-toast';

export default function SetPassword({ onSwitchPage }) {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Read token from the URL fragment (#token=XXXX) as mandated by spec security guidelines
    const hash = window.location.hash;
    const params = new URLSearchParams(hash.replace('#', '?'));
    const tokenParam = params.get('token');

    if (tokenParam) {
      setToken(tokenParam);
      // Clean the token from the browser address bar history for safety
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();

    if (password.length < 12) {
      toast.error('Password must be at least 12 characters long.', {
        style: { borderRadius: '12px', background: '#111111', color: '#fff', fontSize: '13px' },
        iconTheme: { primary: '#E5CF00', secondary: '#111111' },
      });
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match. Please check and try again.', {
        style: { borderRadius: '12px', background: '#111111', color: '#fff', fontSize: '13px' },
        iconTheme: { primary: '#E5CF00', secondary: '#111111' },
      });
      return;
    }

    setLoading(true);

    // Simulate POST /auth/set-password call
    setTimeout(() => {
      setLoading(false);
      toast.success('Password set successfully! Please sign in.', {
        style: { borderRadius: '12px', background: '#111111', color: '#fff', fontSize: '13px' },
        iconTheme: { primary: '#E5CF00', secondary: '#111111' },
      });
      if (onSwitchPage) onSwitchPage('login');
    }, 1000);
  };

  return (
    <AuthLayout 
      title="Set Your Password" 
      subtitle="Choose a secure password to activate your account"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        
        {!token && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-xl text-xs">
            No token detected in link. Ensure you clicked the full URL from your approval email.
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
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 12 characters" 
              className="w-full pl-10 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A] transition-all"
            />
            <button 
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <div className="flex items-center space-x-1.5 pt-1 text-[11px] text-gray-500">
            <ShieldCheck className={`w-3.5 h-3.5 ${password.length >= 12 ? 'text-[#5E7C0A]' : 'text-gray-400'}`} />
            <span>Minimum 12 characters required</span>
          </div>
        </div>

        {/* Confirm Password */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Confirm Password</label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock className="w-4 h-4" />
            </span>
            <input 
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password" 
              className="w-full pl-10 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A] transition-all"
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
              <span className="text-sm">Activating account...</span>
            </>
          ) : (
            <>
              <span className="text-sm">Set Password & Activate</span>
              <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
            </>
          )}
        </button>

      </form>
    </AuthLayout>
  );
}