import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  UserCheck,
  Ambulance,
  Building2,
  PhoneCall,
  MapPin,
  Globe,
  AlertTriangle,
  ArrowRight,
  HeartPulse,
  Languages,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

export default function LandingPage() {
  const { language, setLanguage, languageOptions, t } = useLanguage();

  const portals = [
    {
      role: 'user',
      title: t('landing.portalCards.userTitle'),
      desc: t('landing.portalCards.userDesc'),
      icon: UserCheck,
      accent: 'border-red-200 hover:border-red-400',
      iconBg: 'bg-red-100 text-[#D32F2F]',
      btnBg: 'bg-[#D32F2F] hover:bg-red-700',
      canRegister: true,
    },
    {
      role: 'driver',
      title: t('landing.portalCards.driverTitle'),
      desc: t('landing.portalCards.driverDesc'),
      icon: Ambulance,
      accent: 'border-blue-200 hover:border-blue-400',
      iconBg: 'bg-blue-100 text-[#1565C0]',
      btnBg: 'bg-[#1565C0] hover:bg-blue-800',
      canRegister: true,
    },
    {
      role: 'hospital',
      title: t('landing.portalCards.hospitalTitle'),
      desc: t('landing.portalCards.hospitalDesc'),
      icon: Building2,
      accent: 'border-teal-200 hover:border-teal-400',
      iconBg: 'bg-teal-100 text-[#00897B]',
      btnBg: 'bg-[#00897B] hover:bg-teal-800',
      canRegister: true,
    },
    {
      role: 'admin',
      title: t('landing.portalCards.adminTitle'),
      desc: t('landing.portalCards.adminDesc'),
      icon: ShieldCheck,
      accent: 'border-indigo-200 hover:border-indigo-400',
      iconBg: 'bg-indigo-100 text-[#3949AB]',
      btnBg: 'bg-[#3949AB] hover:bg-indigo-800',
      canRegister: false,
    },
  ];

  const features = [
    { icon: HeartPulse, title: t('landing.features.f1Title'), desc: t('landing.features.f1Desc') },
    { icon: MapPin, title: t('landing.features.f2Title'), desc: t('landing.features.f2Desc') },
    { icon: Building2, title: t('landing.features.f3Title'), desc: t('landing.features.f3Desc') },
    { icon: Languages, title: t('landing.features.f4Title'), desc: t('landing.features.f4Desc') },
  ];

  const steps = [
    { title: t('landing.steps.s1Title'), desc: t('landing.steps.s1Desc') },
    { title: t('landing.steps.s2Title'), desc: t('landing.steps.s2Desc') },
    { title: t('landing.steps.s3Title'), desc: t('landing.steps.s3Desc') },
    { title: t('landing.steps.s4Title'), desc: t('landing.steps.s4Desc') },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#212121]">
      {/* Emergency Notice Banner */}
      <div className="bg-[#D32F2F] text-white px-4 py-2 text-center text-xs sm:text-sm font-bold flex items-center justify-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>{t('emergencyNotice')}</span>
      </div>

      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#D32F2F] text-white flex items-center justify-center shadow-sm">
              <Ambulance className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
                {t('appName')}
              </h1>
              <p className="text-xs text-slate-500 font-medium hidden sm:block">{t('tagline')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <Globe className="w-4 h-4 text-slate-500" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none max-w-[155px]"
                aria-label={t('common.language')}
              >
                {languageOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName}
                  </option>
                ))}
              </select>
            </div>
            <Link
              to="/auth/user"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D32F2F] hover:bg-red-700 text-white text-xs font-bold shadow-xs"
            >
              {t('landing.quickSosLogin')} <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Focused Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-4">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 sm:p-8 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 text-[#D32F2F] text-xs font-bold border border-red-200">
              {t('networkBadge')}
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
              {t('landing.introTitle')}
            </h2>
            <p className="text-slate-600 text-sm sm:text-base max-w-2xl">
              {t('landing.introDesc')}
            </p>
          </div>

          <div className="lg:col-span-4 bg-red-50/70 border border-red-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[#D32F2F] font-bold text-sm">
              <PhoneCall className="w-4 h-4" /> {t('landing.emergencyContactsTitle')}
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="bg-white rounded-xl p-2.5 border border-red-100">
                <div className="text-lg font-extrabold text-[#D32F2F]">112</div>
                <div className="text-[11px] text-slate-500">National</div>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-red-100">
                <div className="text-lg font-extrabold text-[#D32F2F]">108</div>
                <div className="text-[11px] text-slate-500">Ambulance</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Four Portal Role Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="mb-4">
          <h3 className="text-xl font-extrabold text-slate-900">{t('landing.selectPortal')}</h3>
          <p className="text-sm text-slate-500">{t('landing.selectPortalSub')}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {portals.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.role}
                className={`bg-white rounded-2xl border-2 ${p.accent} p-5 shadow-xs flex flex-col justify-between transition-all hover:shadow-md`}
              >
                <div>
                  <div className={`w-11 h-11 rounded-2xl ${p.iconBg} flex items-center justify-center mb-3.5`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h4 className="text-base font-bold text-slate-900">{p.title}</h4>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{p.desc}</p>
                </div>

                <div className="mt-5 space-y-2">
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

      {/* Core Features */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <h3 className="text-lg font-extrabold text-slate-900 mb-4">{t('landing.featuresTitle')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h4 className="font-bold text-sm text-slate-900">{f.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-12">
        <h3 className="text-lg font-extrabold text-slate-900 mb-4">{t('landing.howItWorksTitle')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((s) => (
            <div key={s.title} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
              <h4 className="font-bold text-sm text-slate-900">{s.title}</h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="bg-white border-t border-slate-200 py-5 px-4 text-center text-xs text-slate-500">
        {t('landing.footerText')}
      </footer>
    </div>
  );
}
