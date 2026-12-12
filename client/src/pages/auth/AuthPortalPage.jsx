import React, { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft, KeyRound, ShieldCheck, AlertTriangle } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../i18n/LanguageContext';
import AadhaarSection from '../../components/common/AadhaarSection';

const ROLE_META = {
  user: { label: 'User / Patient Portal', bg: 'bg-[#D32F2F]', ring: 'focus:ring-red-500', btn: 'bg-[#D32F2F] hover:bg-red-700', demoEmail: 'aarav.user@demo.local', demoPass: 'Demo@1234' },
  driver: { label: 'Ambulance Driver Portal', bg: 'bg-[#1565C0]', ring: 'focus:ring-blue-500', btn: 'bg-[#1565C0] hover:bg-blue-800', demoEmail: 'vikram.driver@demo.local', demoPass: 'Demo@1234' },
  hospital: { label: 'Hospital Portal', bg: 'bg-[#00897B]', ring: 'focus:ring-teal-500', btn: 'bg-[#00897B] hover:bg-teal-800', demoEmail: 'metro.hospital@demo.local', demoPass: 'Demo@1234' },
  admin: { label: 'Admin Control Panel', bg: 'bg-[#3949AB]', ring: 'focus:ring-indigo-500', btn: 'bg-[#3949AB] hover:bg-indigo-800', demoEmail: 'admin@smartambulance.demo', demoPass: 'Admin@1234' },
};

export default function AuthPortalPage() {
  const { role = 'user' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { saveSession } = useAuth();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const meta = ROLE_META[role] || ROLE_META.user;
  const initialMode = role === 'admin' ? 'login' : searchParams.get('mode') === 'register' ? 'register' : 'login';

  const [mode, setMode] = useState(initialMode); // login | register | forgot
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Login / Forgot state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);
  const [demoOtpBanner, setDemoOtpBanner] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Common registration state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('1995-01-01');
  const [gender, setGender] = useState('Male');
  const [address, setAddress] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');

  // Driver specific
  const [drivingLicenceNumber, setDrivingLicenceNumber] = useState('');
  const [drivingLicenceDoc, setDrivingLicenceDoc] = useState('dl_document_demo.pdf');
  const [vehicleRcDoc, setVehicleRcDoc] = useState('rc_document_demo.pdf');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [ambulanceType, setAmbulanceType] = useState('BLS');
  const [ambulanceModel, setAmbulanceModel] = useState('Force Traveller');

  // Hospital specific
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalRegNo, setHospitalRegNo] = useState('');
  const [category, setCategory] = useState('Private');
  const [representativeName, setRepresentativeName] = useState('');
  const [representativePhone, setRepresentativePhone] = useState('');
  const [supportingDocs, setSupportingDocs] = useState('hospital_registration_doc.pdf');
  const [hospLat, setHospLat] = useState('28.6250');
  const [hospLng, setHospLng] = useState('77.2150');

  // Aadhaar demo state
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarConsent, setAadhaarConsent] = useState(false);
  const [aadhaarDemoAction, setAadhaarDemoAction] = useState('verify');

  const fillDemo = () => {
    setIdentifier(meta.demoEmail);
    setPassword(meta.demoPass);
    addToast(`Filled demo ${role} credentials.`, 'info');
  };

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
        setDemoOtpBanner(`Mock 2FA OTP (Demo): ${data.otpDemo?.code}`);
        addToast('Enter the Mock 2FA OTP shown above.', 'info');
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
        };
      }

      const { data } = await api.post(`/auth/register/${role}`, payload);
      saveSession(data.token, data.account, role);
      if (data.otpDemo?.code) {
        addToast(`Registered! Mock OTP (Demo): ${data.otpDemo.code}`, 'success');
      } else {
        addToast(data.message || 'Registered successfully!', 'success');
      }
      navigate(`/portal/${role}`);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestOtp = async (purpose = 'forgot-password') => {
    try {
      const { data } = await api.post('/auth/otp/request', { role, identifier, purpose });
      setDemoOtpBanner(`Mock OTP (Demo): ${data.otpDemo?.code}`);
      addToast(`Mock OTP generated: ${data.otpDemo?.code}`, 'info');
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
      addToast('Password reset! Sign in with your new password.', 'success');
      setMode('login');
      setDemoOtpBanner('');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col justify-center py-8 px-4">
      <div className="max-w-2xl w-full mx-auto space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="w-4 h-4" /> {t('auth.backToHome')}
        </Link>

        <div className="bg-white rounded-3xl shadow-md border border-slate-200 overflow-hidden">
          <div className={`${meta.bg} text-white px-6 py-5 flex items-center justify-between flex-wrap gap-3`}>
            <div>
              <div className="text-xs uppercase tracking-wider opacity-85 font-semibold">SMART AMBULANCE SYSTEM</div>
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
                <ShieldCheck className="w-4 h-4" /> Controlled Access Only
              </span>
            )}
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {role === 'admin' && (
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
                Public admin registration is disabled. Admin accounts are provisioned through controlled setup.
              </div>
            )}

            {demoOtpBanner && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-900">
                {demoOtpBanner} — Mock OTP Service (college demo only)
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">{t('auth.loginTitle')}</h2>
                  <button
                    type="button"
                    onClick={fillDemo}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                  >
                    {t('auth.demoCredentials')}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {role === 'driver' ? t('auth.driverIdentifierLabel') : t('auth.identifierLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={role === 'driver' ? 'Email, phone, or DL-01-DEMO-202601' : 'Email or phone number'}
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
                  <button
                    type="button"
                    onClick={() => handleRequestOtp('verification')}
                    className="font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Test Mock OTP
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-3 rounded-xl text-white font-bold text-sm ${meta.btn} disabled:opacity-50`}
                >
                  {submitting ? 'Signing in...' : t('landing.loginBtn')}
                </button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Forgot Password — Mock OTP Reset</h2>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Account Email / Phone</label>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mock OTP Code</label>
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
                    Cancel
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
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Latitude</label>
                      <input type="text" value={hospLat} onChange={(e) => setHospLat(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Longitude</label>
                      <input type="text" value={hospLng} onChange={(e) => setHospLng(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Supporting Document Reference *</label>
                      <input type="text" required value={supportingDocs} onChange={(e) => setSupportingDocs(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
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
                      <input type="text" required value={drivingLicenceNumber} onChange={(e) => setDrivingLicenceNumber(e.target.value)} placeholder="DL-01-2026001" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ambulance Reg. Number</label>
                      <input type="text" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} placeholder="DL-01-AMB-9999" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Driving Licence Document Ref</label>
                      <input type="text" value={drivingLicenceDoc} onChange={(e) => setDrivingLicenceDoc(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle RC Document Ref</label>
                      <input type="text" value={vehicleRcDoc} onChange={(e) => setVehicleRcDoc(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ambulance Type</label>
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Password (min 6 chars) *</label>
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
                  {submitting ? 'Creating Account...' : 'Create Account'}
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
