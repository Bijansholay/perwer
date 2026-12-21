import React, { useState } from 'react';
import { ShieldCheck, Activity, Cpu, LogOut, Menu, X } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';

export default function Navbar({ page, setPage, userRole = "user", onLogout }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { id: 'predict', label: 'Predictor', icon: Activity },
    { id: 'watchlist', label: 'Watchlist', icon: ShieldCheck },
    // Model Card and Admin Panel are for administrators only
    ...(userRole === 'admin' || userRole === 'super_admin'
      ? [
          { id: 'model', label: 'Model Card', icon: Cpu },
          { id: 'admin', label: 'Admin Panel', icon: ShieldCheck },
        ]
      : []),
  ];

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await onLogout?.();
    toast.success("You're signed out.", {
      style: {
        borderRadius: '12px',
        background: '#111111',
        color: '#fff',
        fontSize: '13px',
      },
      iconTheme: {
        primary: '#E5CF00',
        secondary: '#111111',
      },
    });
  };

  const handleNavClick = (id) => {
    setPage(id);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Toast Container */}
      <Toaster position="top-right" reverseOrder={false} />

      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-[#5E7C0A]/20 shadow-sm">
        <div className="max-w-full mx-auto px-4 sm:px-12 lg:px-20 h-20 flex items-center justify-between">
          
          {/* Left: Brand Logo & Sub-brand */}
          <div className="flex items-center space-x-3 cursor-pointer" 
              onClick={() => handleNavClick('predict')}
          >
            <div className="w-10 h-10 rounded-xl bg-[#E5CF00] flex items-center justify-center shadow-md overflow-hidden border border-black/10 flex-shrink-0">
              <img src="/perwer-logo.png" alt="Perwer Logo" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-heading font-bold text-base sm:text-lg text-[#111111] tracking-wide">PERWER</span>
                <span className="text-[9px] sm:text-[10px] uppercase tracking-wider bg-[#5E7C0A]/10 text-[#5E7C0A] font-semibold px-1.5 py-0.5 rounded">
                  AI Engine
                </span>
              </div>
            </div>
          </div>

          {/* Center: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center space-x-8">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center space-x-2 text-sm font-semibold transition-colors py-2 relative group ${
                    isActive ? 'text-[#111111]' : 'text-gray-600 hover:text-[#E5CF00]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#5E7C0A]' : 'text-gray-400 group-hover:text-[#E5CF00]'}`} />
                  <span>{item.label}</span>

                  {/* hover underline */}
                  <span className={`absolute bottom-0 left-0 w-full h-0.5 bg-[#E5CF00] transition-transform duration-200 
                      ${isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'}`} 
                  />
                </button>
              );
            })}
          </nav>

          {/* Right: Desktop Logout & Mobile Hamburger */}
          <div className="flex items-center space-x-3">

            {/* Desktop Logout */}
            <button
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="hidden md:flex w-10 h-10 rounded-full bg-[#111111] items-center justify-center shadow-inner hover:bg-red-600 transition-colors"
            >
              <LogOut className="w-5 h-5 text-[#E5CF00]" />
            </button>

            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-xl bg-gray-100 text-[#5E7C0A] hover:bg-[#E5CF00]/20 transition-colors"
              aria-label="Toggle mobile menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>

        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden absolute top-20 left-0 w-full bg-white border-b border-gray-200 shadow-xl py-4 px-6 animate-in slide-in-from-top duration-200 z-50">
            {/* Mobile Nav Links */}
            <div className="flex flex-col space-y-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = page === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`flex items-center space-x-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                      isActive ? 'bg-[#E5CF00]/20 text-[#E5CF00]' : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isActive ? 'text-[#E5CF00]' : 'text-gray-400'}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Mobile Logout Button */}
            <div className="pt-4 mt-4 border-t border-gray-100">
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center space-x-2 py-3 rounded-xl bg-red-50 text-red-600 font-semibold text-sm hover:bg-red-100 transition-colors"
              >
                <LogOut className="w-4 h-4 text-red-500" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        )}
      </header>
    </>
  );
}
