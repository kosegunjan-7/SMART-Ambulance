import React, { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft, KeyRound, ShieldCheck, AlertTriangle, Globe } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../i18n/LanguageContext';
import AadhaarSection from '../../components/common/AadhaarSection';

export default function AuthPortalPage() {
  const { role = 'user' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { saveSession } = useAuth();
  const { addToast } = useToast();
  const { language, setLanguage, languageOptions, t } = useLanguage();

  const ROLE_META = {
    user: { label: t('roles.user'), bg: 'bg-[#D32F2F]', ring: 'focus:ring-red-500', btn: 'bg-[#D32F2F] hover:bg-red-700' },
    driver: { label: t('roles.driver'), bg: 'bg-[#1565C0]', ring: 'focus:ring-blue-500', btn: 'bg-[#1565C0] hover:bg-blue-800' },
    hospital: { label: t('roles.hospital'), bg: 'bg-[#00897B]', ring: 'focus:ring-teal-500', btn: 'bg-[#00897B] hover:bg-teal-800' },
    admin: { label: t('roles.admin'), bg: 'bg-[#3949AB]', ring: 'focus:ring-indigo-500', btn: 'bg-[#3949AB] hover:bg-indigo-800' },
  };

  const meta = ROLE_META[role] || ROLE_META.user;
  const initialMode = role === 'admin' ? 'login' : searchParams.get('mode') === 'register' ? 'register' : 'login';

  const [mode, setMode] = useState(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);
  const [otpNotice, setOtpNotice] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Common registration state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('1995-01-01');
  const [gender, setGender] = useState('Male');
  const [address, setAddress] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');

  // Driver specific (NO profile photo field)
  const [drivingLicenceNumber, setDrivingLicenceNumber] = useState('');
  const [drivingLicenceDoc, setDrivingLicenceDoc] = useState('');
  const [vehicleRcDoc, setVehicleRcDoc] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [ambulanceType, setAmbulanceType] = useState('BLS');
  const [ambulanceModel, setAmbulanceModel] = useState('Force Traveller');

  // Hospital specific (Indore defaults)
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalRegNo, setHospitalRegNo] = useState('');
  const [category, setCategory] = useState('Private');
  const [representativeName, setRepresentativeName] = useState('');
  const [representativePhone, setRepresentativePhone] = useState('');
  const [supportingDocs, setSupportingDocs] = useState('');
  const [hospLat, setHospLat] = useState('22.7196');
  const [hospLng, setHospLng] = useState('75.8577');

  // Aadhaar development verification state
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarConsent, setAadhaarConsent] = useState(false);
  const [aadhaarDemoAction, setAadhaarDemoAction] = useState('verify');

  const handleLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post(`/auth/login/${role}`, {
        identifier,
        password,
        otpCode: requires2FA ? otpCode : undefined,
      });
      if (data.requires2FA) {
        setRequires2FA(true);
        setOtpNotice('Two-factor OTP verification has been initiated for this account.');
        addToast('Enter your two-factor OTP to complete login.', 'info');
        return;
      }
      saveSession(data.token, data.account, role);
      addToast('Signed in successfully!', 'success');
      navigate(`/portal/${role}`);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      let payload = {
        fullName,
        phone,
        email,
        password,
        dateOfBirth,
        gender,
        address,
        aadhaarNumber,
        aadhaarConsent,
        aadhaarDemoAction,
        preferredLanguage: language,
      };

      if (role === 'user') {
        payload.bloodGroup = bloodGroup;
      } else if (role === 'driver') {
        payload = {
          ...payload,
          drivingLicenceNumber,
          drivingLicenceDoc,
          vehicleRcDoc,
          registrationNumber,
          ambulanceType,
          ambulanceModel,
        };
      } else if (role === 'hospital') {
        payload = {
          hospitalName,
          registrationNumber: hospitalRegNo,
          category,
          address,
          lat: Number(hospLat),
          lng: Number(hospLng),
          contactNumber: phone,
          email,
          representativeName,
          representativePhone,
          supportingDocs,
          aadhaarNumber,
          aadhaarConsent,
          aadhaarDemoAction,
          password,
          preferredLanguage: language,
        };
      }

      const { data } = await api.post(`/auth/register/${role}`, payload);
      saveSession(data.token, data.account, role);
      addToast(data.message || 'Account created successfully!', 'success');
      navigate(`/portal/${role}`);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (purpose = 'forgot-password') => {
    try {
      await api.post('/auth/otp/request', { role, identifier, purpose });
      setOtpNotice('OTP verification code sent to the registered contact channel.');
      addToast('OTP request processed.', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/auth/forgot-password/reset', {
        role,
        identifier,
        otpCode,
        newPassword,
      });
      addToast('Password reset successfully. Please sign in.', 'success');
      setMode('login');
      setOtpNotice('');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col justify-center py-8 px-4">
      <div className="max-w-2xl w-full mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
            <ArrowLeft className="w-4 h-4" /> {t('auth.backToHome')}
          </Link>
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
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
        </div>

        <div className="bg-white rounded-3xl shadow-md border border-slate-200 overflow-hidden">
          <div className={`${meta.bg} text-white px-6 py-5 flex items-center justify-between flex-wrap gap-3`}>
            <div>
              <div className="text-xs uppercase tracking-wider opacity-85 font-semibold">{t('appName')}</div>
              <h1 className="text-xl font-extrabold">{meta.label}</h1>
            </div>
            {role !== 'admin' ? (
              <div className="flex bg-white/15 rounded-xl p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`px-3 py-1.5 rounded-lg ${mode === 'login' ? 'bg-white text-slate-900' : 'text-white'}`}
                >
                  {t('landing.loginBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className={`px-3 py-1.5 rounded-lg ${mode === 'register' ? 'bg-white text-slate-900' : 'text-white'}`}
                >
                  {t('landing.registerBtn')}
                </button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" /> {t('landing.adminControlledNote')}
              </span>
            )}
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {role === 'admin' && (
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
                {t('landing.adminControlledNote')}. Public admin registration is disabled.
              </div>
            )}

            {otpNotice && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-900">
                {otpNotice}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">{t('auth.loginTitle')}</h2>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {role === 'driver' ? t('auth.driverIdentifierLabel') : t('auth.identifierLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={role === 'driver' ? 'Email, phone, or driving licence number' : 'Email or phone number'}
                    className={`w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${meta.ring}`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('auth.password')}</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 ${meta.ring}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {requires2FA && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Two-Factor OTP</label>
                    <input
                      type="text"
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="6-digit OTP"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setMode('forgot')}
                    className="font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> {t('auth.forgotPassword')}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-3 rounded-xl text-white font-bold text-sm ${meta.btn} disabled:opacity-50`}
                >
                  {submitting ? t('common.loading') : t('landing.loginBtn')}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">{t('auth.resetPassword')}</h2>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('auth.identifierLabel')}</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleRequestOtp('forgot-password')}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold"
                    >
                      {t('auth.sendOtp')}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('auth.verifyOtp')}</label>
                  <input
                    type="text"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setMode('login')} className="px-4 py-2.5 rounded-xl border text-sm font-semibold">
                    {t('common.cancel')}
                  </button>
                  <button type="submit" disabled={submitting} className={`flex-1 py-2.5 rounded-xl text-white font-bold text-sm ${meta.btn}`}>
                    {t('auth.resetPassword')}
                  </button>
                </div>
              </form>
            )}

            {mode === 'register' && role !== 'admin' && (
              <form onSubmit={handleRegister} className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">{t('auth.registerTitle')}</h2>

                {role === 'hospital' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Hospital Name *</label>
                      <input type="text" required value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Registration Number *</label>
                      <input type="text" required value={hospitalRegNo} onChange={(e) => setHospitalRegNo(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
                      <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        <option value="Private">Private</option>
                        <option value="Government">Government</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Authorised Representative *</label>
                      <input type="text" required value={representativeName} onChange={(e) => setRepresentativeName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Representative Phone *</label>
                      <input type="text" required value={representativePhone} onChange={(e) => setRepresentativePhone(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Latitude (Indore default)</label>
                      <input type="text" value={hospLat} onChange={(e) => setHospLat(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Longitude (Indore default)</label>
                      <input type="text" value={hospLng} onChange={(e) => setHospLng(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Supporting Document Reference *</label>
                      <input type="text" required placeholder="e.g. hospital_reg_certificate.pdf" value={supportingDocs} onChange={(e) => setSupportingDocs(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                      <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth *</label>
                      <input type="date" required value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                      <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    {role === 'user' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
                        <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                          {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((bg) => (
                            <option key={bg} value={bg}>{bg}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {role === 'driver' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Driving Licence Number *</label>
                      <input type="text" required value={drivingLicenceNumber} onChange={(e) => setDrivingLicenceNumber(e.target.value)} placeholder="MP-09-2026001" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ambulance Reg. Number</label>
                      <input type="text" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} placeholder="MP-09-AMB-9999" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Driving Licence Document Ref</label>
                      <input type="text" placeholder="dl_certificate.pdf" value={drivingLicenceDoc} onChange={(e) => setDrivingLicenceDoc(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle RC Document Ref</label>
                      <input type="text" placeholder="rc_certificate.pdf" value={vehicleRcDoc} onChange={(e) => setVehicleRcDoc(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ambulance Category</label>
                      <select value={ambulanceType} onChange={(e) => setAmbulanceType(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                        <option value="BLS">BLS (Basic Life Support)</option>
                        <option value="ALS">ALS (Advanced Life Support)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Model</label>
                      <input type="text" value={ambulanceModel} onChange={(e) => setAmbulanceModel(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number *</label>
                    <input type="text" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91-9876543210" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label>
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Address *</label>
                    <input type="text" required={role === 'hospital'} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t('auth.password')} (min 6 chars) *</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <AadhaarSection
                  aadhaarNumber={aadhaarNumber}
                  setAadhaarNumber={setAadhaarNumber}
                  consentGiven={aadhaarConsent}
                  setConsentGiven={setAadhaarConsent}
                  demoAction={aadhaarDemoAction}
                  setDemoAction={setAadhaarDemoAction}
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-3 rounded-xl text-white font-bold text-sm ${meta.btn} disabled:opacity-50`}
                >
                  {submitting ? t('common.loading') : t('landing.registerBtn')}
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="text-center text-xs text-red-700 font-semibold flex items-center justify-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5" /> {t('emergencyNotice')}
        </div>
      </div>
    </div>
  );
}
