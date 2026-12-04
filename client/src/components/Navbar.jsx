import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Store,
  LogOut,
  LayoutDashboard,
  Receipt,
  Package,
  BookOpen,
  Settings,
  Menu,
  X,
} from 'lucide-react';

const Navbar = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    setIsMobileMenuOpen(false);
    logout();
    navigate('/login');
  };

  // Staff cannot access the store-wide customer ledger or settings.
  const isOwner = user?.role === 'owner';

  const navLinks = isOwner
    ? [
        { name: 'Dashboard', path: '/', icon: LayoutDashboard },
        { name: 'POS Billing', path: '/billing', icon: Receipt },
        { name: 'Inventory', path: '/inventory', icon: Package },
        { name: 'Customer Credit Ledger', path: '/ledger', icon: BookOpen },
        { name: 'Store Settings', path: '/settings', icon: Settings },
      ]
    : [
        { name: 'Counter Dashboard', path: '/', icon: LayoutDashboard },
        { name: 'POS Billing', path: '/billing', icon: Receipt },
        { name: 'Product Catalog', path: '/inventory', icon: Package },
      ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl shadow-[0_8px_30px_rgba(15,23,42,0.04)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 2xl:max-w-[1440px]">
        <div className="flex h-16 items-center justify-between gap-2 md:gap-4 max-[380px]:gap-1">
          {/* Logo & Navigation Links */}
          <div className="flex min-w-0 flex-1 items-center gap-1 max-[380px]:gap-2 min-[1160px]:gap-6">
            <Link to="/" className="flex items-center gap-2 group max-[380px]:gap-1">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-black text-xl shadow-sm group-hover:scale-105 transition-transform">
                <span className="text-white">₹</span>
              </div>
              <div className="flex flex-col">
                <span className="text-base font-extrabold tracking-tight text-slate-900 group-hover:text-emerald-700 transition min-[1160px]:text-xl max-[380px]:text-lg">
                  Shop<span className="text-emerald-600">Sathi</span>
                </span>
                <span className="hidden text-[10px] font-semibold text-slate-400 tracking-wider uppercase -mt-1 min-[1440px]:block">
                  Your Digital Shop Assistant
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            {isAuthenticated && (
              <nav className="hidden items-center gap-1 rounded-full border border-slate-200 bg-white/90 p-1 shadow-sm min-[720px]:mx-auto min-[720px]:flex min-[900px]:gap-1.5 min-[1280px]:gap-1 min-[1280px]:p-1">
                {navLinks.map((link) => {
                  const Icon = link.icon;
                  const isActive = location.pathname === link.path;
                  return (
                    <Link
                      key={link.path}
                      to={link.path}
                      aria-current={isActive ? 'page' : undefined}
                      className={`group flex items-center gap-0.5 rounded-full px-1.5 py-2 text-[11px] font-semibold transition min-[900px]:gap-1.5 min-[900px]:px-2 min-[900px]:text-xs min-[1280px]:gap-2 min-[1280px]:px-2.5 min-[1280px]:text-sm ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-700/10'
                          : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
                      }`}
                    >
                      <Icon
                        className={`hidden w-4 h-4 transition-colors min-[1280px]:block ${
                          isActive
                            ? 'text-white'
                            : 'text-slate-400 group-hover:text-emerald-600'
                        }`}
                      />
                      <span>{link.name}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Right Navigation / User Profile */}
          <div className="flex items-center gap-1 max-[380px]:gap-2 min-[1160px]:gap-4">
            {isAuthenticated && user ? (
              <div className="flex items-center gap-1 lg:gap-2 min-[1160px]:gap-3">
                {/* Shop / User details */}
                <div className="hidden rounded-full border border-slate-200 bg-slate-50/80 px-2 py-1.5 lg:flex lg:flex-col lg:text-right xl:px-3 xl:py-2">
                  <div className="flex items-center justify-end gap-1.5">
                    <Store className="w-3.5 h-3.5 text-slate-400" />
                    <span className="text-xs font-semibold text-slate-800 xl:text-sm">
                      {user.shopName || 'ShopSathi Store'}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 text-[10px] text-slate-500 xl:text-xs">
                    <span>{user.name}</span>
                    <span
                      className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        isOwner
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isOwner ? '👑 Owner' : '👷 Staff'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen((isOpen) => !isOpen)}
                  aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                  aria-expanded={isMobileMenuOpen}
                  aria-controls="mobile-navigation"
                  className={`min-[720px]:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${
                    isMobileMenuOpen
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {isMobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                </button>

                {/* Logout Button */}
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Logout"
                  title="Logout"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 lg:h-auto lg:w-auto lg:justify-start lg:gap-1.5 lg:rounded-lg lg:px-3 lg:py-1.5 lg:text-xs lg:font-medium"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden lg:inline">Logout</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 text-sm max-[380px]:gap-1">
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 font-medium text-slate-700 transition hover:bg-slate-100 hover:text-emerald-600 max-[380px]:px-2"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white shadow-sm transition hover:bg-emerald-700 max-[380px]:px-2"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Responsive Navigation Menu */}
        {isAuthenticated && isMobileMenuOpen && (
          <nav
            id="mobile-navigation"
            aria-label="Main navigation"
            className="min-[720px]:hidden border-t border-slate-100 bg-white py-3"
          >
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Menu
            </p>
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = location.pathname === link.path;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${
                    isActive
                      ? 'border-emerald-100 bg-emerald-50 text-emerald-800 font-bold shadow-sm'
                      : 'border-transparent font-medium text-slate-600 hover:border-slate-100 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                    isActive
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'bg-slate-50 text-slate-400 group-hover:bg-white group-hover:text-emerald-600'
                  }`}>
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                  <span>{link.name}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
};

export default Navbar;
