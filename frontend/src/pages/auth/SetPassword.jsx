import React, { useState, useEffect } from 'react';
import { Lock, ArrowRight, Loader2, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import { setPassword } from '../../api/client.js';
import useAuthFeedback from '../../hooks/useAuthFeedback.js';

export default function SetPassword({ onSwitchPage }) {
  const [token, setToken] = useState('');
  const [password, setPasswordValue] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [strength, setStrength] = useState(0);
  const { errorMessage, retryAfter, clearError, showError } = useAuthFeedback();
  const strengthLabels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-lime-600', 'bg-green-600'];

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

  useEffect(() => {
    let active = true;
    if (!password) { setStrength(0); return undefined; }
    import('zxcvbn').then(({ default: zxcvbn }) => {
      if (active) setStrength(zxcvbn(password).score);
    });
    return () => { active = false; };
  }, [password]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearError();
    if (!token) { showError(new Error('This link is invalid or has expired.')); return; }
    if (password !== confirmPassword) {
      showError(new Error('Passwords do not match.'));
      return;
    }
    setLoading(true);
    try {
      await setPassword(token, password);
      setLoading(false);
      if (onSwitchPage) onSwitchPage('login', 'Password set. Please sign in.');
    } catch (error) {
      setLoading(false);
      showError(error);
    }
  };

  return (
    <AuthLayout 
      title="Set Your Password" 
      subtitle="Choose a secure password to activate your account"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMessage && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{errorMessage}{retryAfter > 0 ? ` Try again in ${retryAfter}s.` : ''}</p>}
        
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
      onChange={(e) => setPasswordValue(e.target.value)}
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
          {password && <div aria-live="polite" className="space-y-1 pt-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-200"><div className={`h-full transition-all ${strengthColors[strength]}`} style={{ width: `${(strength + 1) * 20}%` }} /></div>
            <p className="text-[11px] text-gray-500">Password strength: {strengthLabels[strength]}</p>
          </div>}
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
          disabled={loading || retryAfter > 0 || !token || password.length < 12 || password.length > 128}
          className="w-full mt-2 py-3.5 px-4 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl shadow-lg transition-all duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
              <span className="text-sm">Activating account...</span>
            </>
          ) : (
            <>
              <span className="text-sm">{retryAfter > 0 ? `Try again in ${retryAfter}s` : 'Set Password & Activate'}</span>
              <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
            </>
          )}
        </button>

      </form>
    </AuthLayout>
  );
}
