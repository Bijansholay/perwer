import React from 'react';

export default function AuthLayout({ children, title, subtitle }) {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-8 bg-engineering-grid bg-[#FAFAFA] relative">
      {/* Background Decorative Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#E5CF00]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full my-auto max-w-md bg-white rounded-3xl border border-gray-100 shadow-xl p-8 sm:p-10 relative z-10 space-y-6">
        
        {/* Brand Header */}
        <div className="text-center">
          <div className="inline-flex w-12 h-12 rounded-2xl bg-[#E5CF00] items-center justify-center shadow-sm border border-black/10 ">
            <img src="/perwer-logo.png" alt="Perwer Logo" className="w-full h-full object-cover" />
          </div>
          <div className="flex items-center justify-center space-x-2 mb-2">
            <h1 className="font-heading font-bold text-l text-[#111111] tracking-wide">PERWER</h1>
            <span className="text-[8px] uppercase tracking-wider bg-[#5E7C0A]/10 text-[#5E7C0A] font-semibold px-1 py-0.5 rounded">
              AI Engine
            </span>
          </div>
          {title && <h2 className="text-lg font-heading font-bold text-[#111111] pt-2">{title}</h2>}
          {subtitle && <p className="text-xs text-gray-500 font-body">{subtitle}</p>}
        </div>

        {/* Form Content */}
        {children}

        {/* Footer Credit */}
        <div className="text-center pt-4 border-t border-gray-100">
            <p className="text-xs text-gray-400 font-body">
                A subsidiary of{' '}
                <a 
                    href="https://www.3reeinnovations.com" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-[#5E7C0A]"
                >
                   3ree Innovations
                </a>
            </p>
        </div>

      </div>
    </div>
  );
}