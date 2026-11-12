import React, { useState, useRef, useEffect } from 'react';
import { User, ShieldCheck, Activity, Cpu, LogOut, Settings, ChevronDown } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';

export default function Navbar({ page, setPage, apiStatus, userName = "Unknown" }) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const navItems = [
    { id: 'predict', label: 'Predictor', icon: Activity },
    { id: 'watchlist', label: 'Watchlist', icon: ShieldCheck },
    { id: 'model', label: 'Model Card', icon: Cpu },
  ];

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [dropdownRef]);

  const handleLogout = () => {
    setDropdownOpen(false);
    // Add logout logic here (e.g., clearing tokens and redirecting)
    toast.success("Logged out successfully!", {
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

  return (
    <>
      {/* Toast Container */}
      <Toaster position="top-right" reverseOrder={false} />

      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-[#5E7C0A]/20 shadow-sm">
        <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-20 h-20 flex items-center justify-between">
          
          {/* Left: Brand Logo & Sub-brand */}
          <div className="flex items-center space-x-3 cursor-pointer" 
              onClick={() => setPage('watchlist')}
          >
            <div className="w-10 h-10 rounded-xl bg-[#E5CF00] flex items-center justify-center shadow-md overflow-hidden border border-black/10">
              <img src="/perwer-logo.png" alt="Perwer Logo" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-heading font-bold text-lg text-[#111111] tracking-wide">PERWER</span>
                <span className="text-[10px] uppercase tracking-wider bg-[#5E7C0A]/10 text-[#5E7C0A] font-semibold px-1.5 py-0.5 rounded">
                  AI Engine
                </span>
              </div>
              <p className="text-xs text-gray-500 font-body">
                  A subsidiary of{' '}
                  <a 
                    href="https://www.3reeinnovations.com" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-[#5E7C0A] font-semibold hover:underline"
                  >
                    3ree
                  </a>
              </p>
            </div>
          </div>

          {/* Center: Navigation Links */}
          <nav className="hidden md:flex items-center space-x-8 pr-[12rem]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setPage(item.id)}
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

          {/* Right: Welcome & User Avatar Dropdown */}
          <div className="flex items-center space-x-4 relative" ref={dropdownRef}>
            {/* Welcome Text */}
            <div className="hidden lg:block text-right">
              <p className="text-xs text-gray-400 font-body">Welcome back,</p>
              <p className="text-sm font-heading font-bold text-[#111111]">{userName}</p>
            </div>

            {/* Avatar Button */}
            <div 
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center space-x-2 cursor-pointer p-1 rounded-full hover:bg-gray-100 transition-colors"
            >
              <div className="w-10 h-10 rounded-full bg-[#111111] text-white flex items-center justify-center shadow-inner hover:bg-[#5E7C0A] transition-colors">
                <User className="w-5 h-5 text-[#E5CF00]" />
              </div>
              <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
            </div>

            {/* Dropdown Menu */}
            {dropdownOpen && (
              <div className="absolute right-0 top-14 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="px-4 py-2 border-b border-gray-100">
                  <p className="text-xs text-gray-400">Signed in as</p>
                  <p className="text-sm font-bold text-[#111111] truncate">{userName}</p>
                </div>

                <button 
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center space-x-2 transition-colors"
                >
                  <LogOut className="w-4 h-4 text-red-500" />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>

        </div>
      </header>
    </>
  );
}