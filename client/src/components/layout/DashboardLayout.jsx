import React, { useState } from 'react';
import { Menu, X, Globe, ChevronDown, User, Settings, LogOut, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';
import NotificationBell from '../common/NotificationBell';
import { useNavigate } from 'react-router-dom';

const THEME_CLASSES = {
  user: {
    brandBg: 'bg-[#D32F2F]',
    activeNav: 'bg-red-50 text-[#D32F2F] border-l-4 border-[#D32F2F]',
    badge: 'bg-red-100 text-[#D32F2F]',
    accentText: 'text-[#D32F2F]',
  },
  driver: {
    brandBg: 'bg-[#1565C0]',
    activeNav: 'bg-blue-50 text-[#1565C0] border-l-4 border-[#1565C0]',
    badge: 'bg-blue-100 text-[#1565C0]',
    accentText: 'text-[#1565C0]',
  },
  hospital: {
    brandBg: 'bg-[#00897B]',
    activeNav: 'bg-teal-50 text-[#00897B] border-l-4 border-[#00897B]',
    badge: 'bg-teal-100 text-[#00897B]',
    accentText: 'text-[#00897B]',
  },
  admin: {
    brandBg: 'bg-[#3949AB]',
    activeNav: 'bg-indigo-50 text-[#3949AB] border-l-4 border-[#3949AB]',
    badge: 'bg-indigo-100 text-[#3949AB]',
    accentText: 'text-[#3949AB]',
  },
};

export default function DashboardLayout({
  role,
  navItems,
  activeTab,
  setActiveTab,
  profileTabKey = 'profile',
  notificationsTabKey = 'notifications',
  children,
}) {
  const { account, logout } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const theme = THEME_CLASSES[role] || THEME_CLASSES.user;
  const displayName = account?.fullName || account?.hospitalName || 'Portal User';
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen flex bg-[#F5F7FA] text-[#212121]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className={`${theme.brandBg} text-white px-5 py-4 flex items-center justify-between`}>
          <div>
            <div className="font-extrabold text-sm tracking-wide">SMART AMBULANCE</div>
            <div className="text-[11px] opacity-90 font-medium">{t(`roles.${role}`)}</div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-white/90">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setActiveTab(item.key);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive ? theme.activeNav : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 m-3 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{t('emergencyNotice')}</span>
        </div>
      </aside>

      {/* Right Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${theme.badge}`}>
                {t(`roles.${role}`)}
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                {t('demoBadge')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Language Selector */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <Globe className="w-4 h-4 text-slate-500" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
                aria-label={t('common.language')}
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
              </select>
            </div>

            {/* Notification Bell */}
            <NotificationBell onOpenAll={() => setActiveTab(notificationsTabKey)} />

            {/* Profile Picture & Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen((o) => !o)}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50"
              >
                {account?.profilePicture ? (
                  <img
                    src={account.profilePicture}
                    alt={displayName}
                    className="w-8 h-8 rounded-full object-cover"
                  />
                ) : (
                  <div className={`w-8 h-8 rounded-full ${theme.brandBg} text-white text-xs font-bold flex items-center justify-center`}>
                    {initials || 'U'}
                  </div>
                )}
                <span className="hidden md:block text-xs font-semibold text-slate-800 max-w-[140px] truncate">
                  {displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      setActiveTab(profileTabKey);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                  >
                    <User className="w-4 h-4" /> {t('nav.profile')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      setActiveTab(profileTabKey);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                  >
                    <Settings className="w-4 h-4" /> {t('nav.settings')}
                  </button>
                  <hr className="my-1 border-slate-100" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full px-3.5 py-2 text-left hover:bg-red-50 flex items-center gap-2 text-red-600 font-semibold"
                  >
                    <LogOut className="w-4 h-4" /> {t('nav.logout')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Central Content Area */}
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
