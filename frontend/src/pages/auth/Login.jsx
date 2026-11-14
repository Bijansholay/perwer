import React, { useState } from 'react';
import { Mail, Lock, ArrowRight, Loader2 } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import { loginUser } from '../../api/client.js';
import useAuthFeedback from '../../hooks/useAuthFeedback.js';

export default function Login({ onSwitchPage, onLoginSuccess, notice }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { errorMessage, retryAfter, clearError, showError } = useAuthFeedback();

  const handleSubmit = async (e) => {
    e.preventDefault();
    clearError();
    setLoading(true);
    try {
      const result = await loginUser(email, password);
      setLoading(false);
      if (onLoginSuccess) onLoginSuccess(result.user, result.expires_at);
    } catch (error) {
      setLoading(false);
      showError(error);
    }
  };

  return (
    <AuthLayout 
      title="Welcome Back" 
      subtitle="Sign in to access your mast early-warning dashboards"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {notice && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-800" role="status">{notice}</p>}
        {errorMessage && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{errorMessage}{retryAfter > 0 ? ` Try again in ${retryAfter}s.` : ''}</p>}
        
        {/* Email Input */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Email Address</label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Mail className="w-4 h-4" />
            </span>
            <input 
              type="email" 
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com" 
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A] transition-all"
            />
          </div>
        </div>

        {/* Password Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Password</label>
            <button 
              type="button" 
              onClick={() => onSwitchPage('forgot')}
              className="text-xs text-[#5E7C0A] font-semibold hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Lock className="w-4 h-4" />
            </span>
            <input 
              type="password" 
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••" 
              className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A] transition-all"
            />
          </div>
        </div>

        {/* Submit Button */}
        <button 
          type="submit" 
          disabled={loading || retryAfter > 0}
          className="w-full mt-2 py-3.5 px-4 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl shadow-lg transition-all duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
              <span className="text-sm">Authenticating...</span>
            </>
          ) : (
            <>
              <span className="text-sm">{retryAfter > 0 ? `Try again in ${retryAfter}s` : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
            </>
          )}
        </button>

        {/* Sign up prompt */}
        <div className="text-center pt-2">
          <p className="text-xs text-gray-600 font-body">
            Don't have an account yet?{' '}
            <button 
              type="button" 
              onClick={() => onSwitchPage('signup')}
              className="text-[#5E7C0A] font-bold hover:underline"
            >
              Request sign up
            </button>
          </p>
        </div>

      </form>
    </AuthLayout>
  );
}
