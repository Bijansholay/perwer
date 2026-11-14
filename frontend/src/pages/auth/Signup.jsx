import React, { useState } from 'react';
import { Mail, ArrowRight, Loader2, CheckCircle2 } from 'lucide-react';
import AuthLayout from '../../components/AuthLayout';
import { signupRequest } from '../../api/client.js';
import useAuthFeedback from '../../hooks/useAuthFeedback.js';

export default function Signup({ onSwitchPage }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmationMessage, setConfirmationMessage] = useState('');
  const { errorMessage, retryAfter, clearError, showError } = useAuthFeedback();

  const handleSubmit = (e) => {
    e.preventDefault();
    clearError();
    setLoading(true);
    signupRequest(email).then((result) => {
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
      title={submitted ? "" : "Request Access"} 
      subtitle={submitted ? "" : "Submit your email for admin review and approval"}
    >
      {submitted ? (
        <div className="space-y-6 py-4 text-center">
          <div className="w-16 h-16 bg-[#5E7C0A]/10 text-[#5E7C0A] rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h3 className="font-heading font-bold text-lg text-[#111111]">Request Submitted</h3>
            <p className="text-xs text-gray-600 font-body leading-relaxed">
              {confirmationMessage}
            </p>
          </div>
          <button 
            type="button"
            onClick={() => onSwitchPage('login')}
            className="w-full py-3 px-4 bg-gray-100 hover:bg-gray-200 text-[#111111] font-semibold rounded-2xl text-xs transition-colors"
          >
            Return to Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{errorMessage}{retryAfter > 0 ? ` Try again in ${retryAfter}s.` : ''}</p>}
          
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-gray-700 uppercase tracking-wider">Work Email Address</label>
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
            <p className="text-[11px] text-gray-400 pt-1">
              New accounts require approval before setting a password.
            </p>
          </div>

          <button 
            type="submit" 
            disabled={loading || retryAfter > 0}
            className="w-full mt-2 py-3.5 px-4 bg-[#111111] hover:bg-[#5E7C0A] text-white font-semibold rounded-2xl shadow-lg transition-all duration-200 flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#E5CF00]" />
                <span className="text-sm">Submitting request...</span>
              </>
            ) : (
              <>
                <span className="text-sm">{retryAfter > 0 ? `Try again in ${retryAfter}s` : 'Submit for Approval'}</span>
                <ArrowRight className="w-4 h-4 text-[#E5CF00]" />
              </>
            )}
          </button>

          <div className="text-center pt-2">
            <p className="text-xs text-gray-600 font-body">
              Already have an approved account?{' '}
              <button 
                type="button" 
                onClick={() => onSwitchPage('login')}
                className="text-[#5E7C0A] font-bold hover:underline"
              >
                Sign in
              </button>
            </p>
          </div>

        </form>
      )}
    </AuthLayout>
  );
}
