import React, { useState } from 'react';
import { Mail, Lock, ArrowRight, Loader2 } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import toast from 'react-hot-toast';

export default function Login({ onSwitchPage, onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please enter both email and password.');
      return;
    }

    setLoading(true);
    
    // Simulate API call delay until backend auth endpoints are fully wired up
    setTimeout(() => {
      setLoading(false);
      // Placeholder successful login
      toast.success('Signed in successfully!');
      if (onLoginSuccess) onLoginSuccess();
    }, 1000);
  };

  return (
    <AuthLayout 
      title="Welcome Back" 
      subtitle="Sign in to access your mast early-warning dashboards"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        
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
          disabled={loading}
          className="w-full mt-2 py-3.5 px-4 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl shadow-lg transition-all duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
              <span className="text-sm">Authenticating...</span>
            </>
          ) : (
            <>
              <span className="text-sm">Sign In</span>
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