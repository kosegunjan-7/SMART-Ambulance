import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  UserCheck,
  Ambulance,
  Building2,
  PhoneCall,
  MapPin,
  Activity,
  Clock,
  Globe,
  AlertTriangle,
  ArrowRight,
  HeartPulse,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export default function LandingPage() {
  const { language, setLanguage, t } = useLanguage();

  const portals = [
    {
      role: 'admin',
      title: 'Admin Login',
      desc: 'Central oversight, driver & hospital verification, live fleet monitoring, fraud review, and analytics.',
      icon: ShieldCheck,
      accent: 'border-indigo-200 hover:border-indigo-400',
      iconBg: 'bg-indigo-100 text-[#3949AB]',
      btnBg: 'bg-[#3949AB] hover:bg-indigo-800',
      canRegister: false,
    },
    {
      role: 'user',
      title: 'User Login',
      desc: 'Emergency SOS booking, live GPS ambulance tracking, fare preview, hospital suggestions, and trip history.',
      icon: UserCheck,
      accent: 'border-red-200 hover:border-red-400',
      iconBg: 'bg-red-100 text-[#D32F2F]',
      btnBg: 'bg-[#D32F2F] hover:bg-red-700',
      canRegister: true,
    },
    {
      role: 'driver',
      title: 'Ambulance Driver Login',
      desc: 'Online/offline dispatch toggle, audible SOS alerts, 6-step trip status updates, and equipment management.',
      icon: Ambulance,
      accent: 'border-blue-200 hover:border-blue-400',
      iconBg: 'bg-blue-100 text-[#1565C0]',
      btnBg: 'bg-[#1565C0] hover:bg-blue-800',
      canRegister: true,
    },
    {
      role: 'hospital',
      title: 'Hospital Login',
      desc: 'Emergency & ICU bed updates with timestamps, incoming ambulance acceptance, and consented medical records.',
      icon: Building2,
      accent: 'border-teal-200 hover:border-teal-400',
      iconBg: 'bg-teal-100 text-[#00897B]',
      btnBg: 'bg-[#00897B] hover:bg-teal-800',
      canRegister: true,
    },
  ];

  const features = [
    {
      icon: HeartPulse,
      title: 'One-Tap Emergency SOS & Smart Allocation',
      desc: 'Automatically ranks verified available BLS/ALS ambulances by proximity, medical equipment, and ETA.',
    },
    {
      icon: MapPin,
      title: 'Live Leaflet GPS Tracking & OSRM Routing',
      desc: 'Real-time ambulance movement via Socket.IO with expiring family tracking links.',
    },
    {
      icon: Building2,
      title: 'Smart Hospital Recommendation',
      desc: 'Matches trauma, cardiac, or maternity emergencies against ED status, bed counts, and freshness timestamps.',
    },
    {
      icon: ShieldCheck,
      title: 'Verified Fleet & Privacy-First Compliance',
      desc: 'Admin-verified drivers and hospitals, consent-gated medical sharing, and masked Aadhaar demo verification.',
    },
  ];

  const steps = [
    { step: '01', title: 'Trigger SOS', desc: 'Patient detects GPS or selects pickup, emergency type, priority, and reviews estimated fare.' },
    { step: '02', title: 'Auto-Dispatch', desc: 'System alerts the closest suitable verified driver with an audible chime and countdown timer.' },
    { step: '03', title: 'Live Coordination', desc: 'Driver shares live route; Hospital accepts incoming transfer and prepares ED/ICU resources.' },
    { step: '04', title: 'Complete & Review', desc: 'Ambulance auto-returns to Available; user receives itemized invoice and submits trip ratings.' },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#212121]">
      {/* Prominent Emergency Notice Banner */}
      <div className="bg-[#D32F2F] text-white px-4 py-2.5 text-center text-xs sm:text-sm font-bold flex items-center justify-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>{t('emergencyNotice')}</span>
      </div>

      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D32F2F] text-white flex items-center justify-center shadow-sm">
              <Ambulance className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
                {t('appName')}
              </h1>
              <p className="text-xs text-slate-500 font-medium">{t('tagline')}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Globe className="w-4 h-4 text-slate-500" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
              </select>
            </div>
            <Link
              to="/auth/user"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D32F2F] hover:bg-red-700 text-white text-xs font-bold shadow-xs"
            >
              Quick SOS Login <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-8">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 text-[#D32F2F] text-xs font-bold border border-red-200">
              <Activity className="w-3.5 h-3.5" /> Real-Time Emergency Medical Coordination (Demo Platform)
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
              {t('landing.introTitle')}
            </h2>
            <p className="text-slate-600 text-sm sm:text-base max-w-2xl leading-relaxed">
              {t('landing.introDesc')}
            </p>
            <div className="flex flex-wrap gap-3 pt-2 text-xs text-slate-600">
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 font-semibold">Leaflet + OpenStreetMap + OSRM</span>
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 font-semibold">Socket.IO Live Sync</span>
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 font-semibold">English / हिन्दी Support</span>
              <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                DEMO DATA — Simulated Fleet & Beds
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 bg-red-50/70 border border-red-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-[#D32F2F] font-bold text-sm">
              <PhoneCall className="w-5 h-5" /> {t('landing.emergencyContactsTitle')}
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="bg-white rounded-xl p-3 border border-red-100">
                <div className="text-xl font-extrabold text-[#D32F2F]">112</div>
                <div className="text-[11px] text-slate-500 font-medium">National Emergency</div>
              </div>
              <div className="bg-white rounded-xl p-3 border border-red-100">
                <div className="text-xl font-extrabold text-[#D32F2F]">108</div>
                <div className="text-[11px] text-slate-500 font-medium">Ambulance Helpline</div>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              This platform demonstrates smart dispatch & coordination. It is not connected to live 108 fleets or real hospital bed databases.
            </p>
          </div>
        </div>
      </section>

      {/* Four Portal Role Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="mb-5">
          <h3 className="text-xl font-extrabold text-slate-900">Select Your Portal</h3>
          <p className="text-sm text-slate-500">Choose a role-specific portal to log in or register</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {portals.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.role}
                className={`bg-white rounded-2xl border-2 ${p.accent} p-6 shadow-xs flex flex-col justify-between transition-all hover:shadow-md`}
              >
                <div>
                  <div className={`w-12 h-12 rounded-2xl ${p.iconBg} flex items-center justify-center mb-4`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h4 className="text-lg font-bold text-slate-900">{p.title}</h4>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{p.desc}</p>
                </div>

                <div className="mt-6 space-y-2">
                  <Link
                    to={`/auth/${p.role}?mode=login`}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-sm font-bold ${p.btnBg}`}
                  >
                    {t('landing.loginBtn')} <ArrowRight className="w-4 h-4" />
                  </Link>
                  {p.canRegister ? (
                    <Link
                      to={`/auth/${p.role}?mode=register`}
                      className="w-full inline-flex items-center justify-center px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                    >
                      {t('landing.registerBtn')}
                    </Link>
                  ) : (
                    <div className="text-[11px] text-center text-slate-500 pt-1">
                      {t('landing.adminControlledNote')}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Key System Features */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <h3 className="text-xl font-extrabold text-slate-900 mb-5">{t('landing.featuresTitle')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-sm text-slate-900">{f.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How the System Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-14">
        <h3 className="text-xl font-extrabold text-slate-900 mb-5">{t('landing.howItWorksTitle')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((s) => (
            <div key={s.step} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
              <div className="text-xs font-extrabold text-[#D32F2F] mb-1">STEP {s.step}</div>
              <h4 className="font-bold text-sm text-slate-900">{s.title}</h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="bg-white border-t border-slate-200 py-5 px-4 text-center text-xs text-slate-500">
        SMART AMBULANCE SYSTEM — Demonstration Platform • Mock OTP, Mock Aadhaar Verification & Simulated GPS/Bed Data
      </footer>
    </div>
  );
}
