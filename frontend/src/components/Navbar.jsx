import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { BarChart3, Camera, Cpu, Menu, Recycle, X } from 'lucide-react';
import { checkApiHealth } from '../services/api';
import { useAuth } from '../auth/AuthContext.js';

const navItems = [
  {
    to: '/',
    label: 'Capture & Log',
    icon: Camera,
    end: true,
  },
  {
    to: '/analysis',
    label: 'AI Analysis',
    icon: Cpu,
    end: false,
  },
  {
    to: '/dashboard',
    label: 'Admin Dashboard',
    icon: BarChart3,
    end: false,
  },
];

export default function Navbar() {
  const { user, signOut, isAdmin } = useAuth();
  const visibleNavItems = navItems.filter((item) => item.to !== '/dashboard' || isAdmin);
  const [apiOnline, setApiOnline] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        await checkApiHealth();
        if (mounted) setApiOnline(true);
      } catch {
        if (mounted) setApiOnline(false);
      }
    };
    check();
    const timer = setInterval(check, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  const statusConfig =
    apiOnline === true
      ? {
          pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          dot: 'bg-emerald-500',
          label: 'API Connected',
          shortLabel: 'Online',
        }
      : apiOnline === false
      ? {
          pill: 'bg-rose-50 text-rose-700 border-rose-200',
          dot: 'bg-rose-500',
          label: 'API Offline',
          shortLabel: 'Offline',
        }
      : {
          pill: 'bg-slate-100 text-slate-600 border-slate-200',
          dot: 'bg-slate-400',
          label: 'Checking API',
          shortLabel: 'Checking',
        };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <NavLink
          to="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex shrink-0 items-center gap-3 group"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-emerald-400 shadow-sm ring-1 ring-slate-900/10 transition-colors group-hover:bg-slate-800">
            <Recycle className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
                WasteLens <span className="text-emerald-600">0.1</span>
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
              Circular Resource Intelligence
            </p>
          </div>
        </NavLink>

        {/* Desktop Navigation — single row on lg+, zero wrapping at 1024px–1280px+ */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-1 rounded-lg border border-slate-200/80 bg-slate-100/80 p-1"
        >
          {visibleNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex items-center gap-2 whitespace-nowrap rounded-md px-3.5 py-1.5 text-[13px] font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/70'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right Controls: Always-accessible API status + Mobile Drawer Toggle */}
        <div className="flex shrink-0 items-center gap-2.5">
          {user ? <button type="button" onClick={signOut} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">Sign out</button> : <NavLink to="/login" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">Sign in</NavLink>}
          <div
            className={`hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${statusConfig.pill}`}
            title="FastAPI Backend Status"
            role="status"
            aria-live="polite"
          >
            <span className={`h-2 w-2 rounded-full ${statusConfig.dot}`} />
            <span className="hidden sm:inline">{statusConfig.label}</span>
            <span className="sm:hidden">{statusConfig.shortLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden"
        >
          <div className="flex flex-col gap-1">
            {visibleNavItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
