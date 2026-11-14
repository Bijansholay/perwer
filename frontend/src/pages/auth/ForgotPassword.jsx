import React, { useState } from 'react';
import { Mail, ArrowRight, Loader2, CheckCircle2, ArrowLeft } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import { forgotPassword } from '../../api/client.js';
import useAuthFeedback from '../../hooks/useAuthFeedback.js';

export default function ForgotPassword({ onSwitchPage }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState('');
  const { errorMessage, retryAfter, clearError, showError } = useAuthFeedback();

  const handleSubmit = (e) => {
    e.preventDefault();
    clearError();
    setLoading(true);
    forgotPassword(email).then((result) => {
      setLoading(false);
      setSubmitted(true);
      setConfirmationMessage(result.message);
    }).catch((error) => {
      setLoading(false);
      showError(error);
    });
  };

  return (
    <AuthLayout 
      title= {submitted ? "" : "Reset Password"}  
      subtitle= {submitted ? "" : "Enter your email to receive a secure recovery link"}
    >
      {submitted ? (
        <div className="space-y-6 py-4 text-center">
          <div className="w-16 h-16 bg-[#5E7C0A]/10 text-[#5E7C0A] rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h3 className="font-heading font-bold text-lg text-[#111111]">Check Your Email</h3>
            <p className="text-xs text-gray-600 font-body leading-relaxed">
              {confirmationMessage}
            </p>
          </div>
          <button 
            type="button"
            onClick={() => onSwitchPage('login')}
            className="w-full py-3 px-4 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl text-xs transition-colors flex items-center justify-center space-x-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Sign In</span>
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{errorMessage}{retryAfter > 0 ? ` Try again in ${retryAfter}s.` : ''}</p>}
          
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Email Address</label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Mail className="w-4 h-4" />
              </span>
              <input 
                type="email" 
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com" 
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-[#111111] focus:outline-none focus:ring-2 focus:ring-[#5E7C0A]/20 focus:border-[#5E7C0A] transition-all"
              />
            </div>
          </div>

          <button 
            type="submit" 
            disabled={loading || retryAfter > 0}
            className="w-full mt-2 py-3.5 px-4 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl shadow-lg transition-all duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
                <span className="text-sm">Sending link...</span>
              </>
            ) : (
              <>
                <span className="text-sm">{retryAfter > 0 ? `Try again in ${retryAfter}s` : 'Send Reset Link'}</span>
                <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
              </>
            )}
          </button>

          <div className="text-center pt-2">
            <button 
              type="button" 
              onClick={() => onSwitchPage('login')}
              className="text-xs text-gray-500 hover:text-[#111111] font-semibold flex items-center justify-center space-x-1 mx-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to sign in</span>
            </button>
          </div>

        </form>
      )}
    </AuthLayout>
  );
}
