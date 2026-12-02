import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Camera, Cpu, BarChart3, Recycle, Activity } from 'lucide-react';
import { checkApiHealth } from '../services/api';

const navItems = [
  {
    to: '/',
    label: 'View A: Capture & Log',
    shortLabel: 'Capture',
    icon: Camera,
    end: true,
  },
  {
    to: '/analysis',
    label: 'View B: AI Recovery Analysis',
    shortLabel: 'AI Analysis',
    icon: Cpu,
    end: false,
  },
  {
    to: '/dashboard',
    label: 'View C: Admin Dashboard',
    shortLabel: 'Dashboard',
    icon: BarChart3,
    end: false,
  },
];

export default function Navbar() {
  const [apiOnline, setApiOnline] = useState(null);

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

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <NavLink to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm transition-transform group-hover:scale-105">
            <Recycle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                WasteLense<span className="text-emerald-600">0.1</span>
              </span>
              <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 sm:inline-block">
                Circular DSS
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-500">
              Presidency University, Bengaluru
            </p>
          </div>
        </NavLink>

        {/* View Tabs (A, B, C) */}
        <nav className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          {navItems.map(({ to, label, shortLabel, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-slate-200/80'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden md:inline">{label}</span>
              <span className="md:hidden">{shortLabel}</span>
            </NavLink>
          ))}
        </nav>

        {/* Backend Status Indicator */}
        <div className="hidden items-center gap-2 lg:flex">
          <div
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
              apiOnline === true
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : apiOnline === false
                ? 'bg-rose-50 text-rose-700 ring-rose-200'
                : 'bg-slate-50 text-slate-500 ring-slate-200'
            }`}
            title="FastAPI Backend Status"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>
              {apiOnline === true
                ? 'API Connected'
                : apiOnline === false
                ? 'API Offline'
                : 'Checking API...'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
