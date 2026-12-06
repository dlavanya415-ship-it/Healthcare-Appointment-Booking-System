import { useState } from 'react';
import { HeartPulse, Menu, Stethoscope, UserRound, X } from 'lucide-react';

export type AppView = 'discover' | 'appointments' | 'schedule' | 'locations';

interface HeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onPrimaryBook: () => void;
  upcomingCount: number;
}

export function Header({
  activeView,
  onNavigate,
  onPrimaryBook,
  upcomingCount,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isStaffView = activeView === 'schedule';

  const navItems: { id: AppView; label: string; badge?: number }[] = [
    { id: 'discover', label: 'Find Care' },
    {
      id: 'appointments',
      label: 'My Appointments',
      badge: upcomingCount > 0 ? upcomingCount : undefined,
    },
    { id: 'locations', label: 'Hospitals' },
  ];

  const handleNavClick = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-indigo-100/80 shadow-xs shadow-indigo-500/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('discover')}
          className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 rounded-lg"
        >
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-500 flex items-center justify-center text-white shadow-sm shadow-indigo-500/25">
            <HeartPulse className="w-4 h-4" aria-hidden="true" />
          </span>
          <span>MediConnect</span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-5"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-2 inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 ${
                  isActive
                    ? 'text-indigo-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[13px] h-0.5 rounded-full bg-gradient-to-r from-indigo-600 to-teal-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Top-Bar Role Switcher + Primary CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Switch between Patient Portal and Clinic Staff / Doctor View"
            className="hidden sm:inline-flex items-center p-1 bg-indigo-50/80 border border-indigo-100 rounded-xl"
          >
            <button
              type="button"
              onClick={() =>
                handleNavClick(isStaffView ? 'discover' : activeView)
              }
              className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                !isStaffView
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserRound className="w-3.5 h-3.5" aria-hidden="true" />
              Patient Portal
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('schedule')}
              className={`inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                isStaffView
                  ? 'bg-gradient-to-r from-indigo-600 to-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />
              Clinic Staff / Doctor View
            </button>
          </div>

          <button
            type="button"
            onClick={onPrimaryBook}
            className="hidden xl:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl shadow-sm shadow-indigo-500/20 transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Book Visit
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-indigo-100 bg-indigo-50/50 text-slate-700 hover:bg-indigo-100/60 focus-visible:outline-2 focus-visible:outline-indigo-600"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-indigo-100 bg-white px-4 py-3 space-y-1.5">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-800 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-600 text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleNavClick('schedule')}
            className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
              isStaffView
                ? 'bg-indigo-50 text-indigo-800 font-semibold'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            Clinic Staff / Doctor View
          </button>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onPrimaryBook();
              }}
              className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 rounded-xl shadow-sm"
            >
              Book Visit
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
