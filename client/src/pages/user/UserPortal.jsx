import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Siren,
  Navigation,
  Building2,
  History,
  User,
  Star,
  Bell,
  MapPin,
  Phone,
  Share2,
  XCircle,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Receipt,
  Plus,
  Trash2,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../i18n/LanguageContext';
import DashboardLayout from '../../components/layout/DashboardLayout';
import AmbulanceMap from '../../components/map/AmbulanceMap';
import StatusTimeline from '../../components/common/StatusTimeline';
import ConfirmModal from '../../components/common/ConfirmModal';
import InvoiceModal from '../../components/common/InvoiceModal';
import RatingStars from '../../components/common/RatingStars';
import AadhaarSection from '../../components/common/AadhaarSection';
import EmptyState from '../../components/common/EmptyState';

export default function UserPortal() {
  const { account, setAccount } = useAuth();
  const { socket } = useSocket();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(true);

  // Map & preview state
  const [pickup, setPickup] = useState({ lat: 28.6289, lng: 77.2165 });
  const [pickupAddress, setPickupAddress] = useState('Connaught Place, New Delhi (Demo GPS)');
  const [previewData, setPreviewData] = useState({ availableAmbulances: [], recommendedHospitals: [], fareEstimate: null });

  // Active SOS / Trip
  const [activeData, setActiveData] = useState({ activeRequest: null, activeTrip: null, timeline: [], hospitalRecommendations: [] });
  const [shareUrl, setShareUrl] = useState('');

  // SOS Form State
  const [emergencyType, setEmergencyType] = useState('Cardiac Emergency');
  const [otherDescription, setOtherDescription] = useState('');
  const [priority, setPriority] = useState('High');
  const [bookingForSelf, setBookingForSelf] = useState(true);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState('Prefer not to say');
  const [shareMedConsent, setShareMedConsent] = useState(true);
  const [preferredHospitalCategory, setPreferredHospitalCategory] = useState('Any');
  const [preferredAmbulanceType, setPreferredAmbulanceType] = useState('Auto');
  const [dispatching, setDispatching] = useState(false);

  // Cancel modal
  const [cancelModal, setCancelModal] = useState({ open: false, preview: null, reason: '' });

  // History, Invoices, Ratings, Complaints, Notifications
  const [historyData, setHistoryData] = useState({ requests: [], trips: [], invoices: [] });
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [ratingModal, setRatingModal] = useState({ open: false, trip: null, driverRating: 5, ambulanceRating: 5, hospitalRating: 5, comment: '' });
  const [complaints, setComplaints] = useState([]);
  const [complaintForm, setComplaintForm] = useState({ tripId: '', category: 'Delayed Response', description: '', supportingInfo: '' });
  const [notifications, setNotifications] = useState([]);

  // Profile & Medical History
  const [profileForm, setProfileForm] = useState({
    fullName: '', phone: '', address: '', gender: 'Prefer not to say', bloodGroup: 'O+', profilePicture: '', dateOfBirth: '',
    emergencyContacts: [],
  });
  const [medForm, setMedForm] = useState({ allergies: '', chronicConditions: '', currentMedications: '', notes: '' });
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarConsent, setAadhaarConsent] = useState(false);
  const [aadhaarDemoAction, setAadhaarDemoAction] = useState('verify');
  const [savingProfile, setSavingProfile] = useState(false);

  const navItems = [
    { key: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { key: 'sos', label: t('nav.sosBooking'), icon: Siren },
    { key: 'tracking', label: t('nav.activeTrip'), icon: Navigation },
    { key: 'hospitals', label: t('nav.hospitals'), icon: Building2 },
    { key: 'history', label: t('nav.history'), icon: History },
    { key: 'ratings', label: t('nav.ratingsComplaints'), icon: Star },
    { key: 'profile', label: t('nav.profile'), icon: User },
    { key: 'notifications', label: t('nav.notifications'), icon: Bell },
  ];

  const loadPreview = async (coords = pickup, type = emergencyType, prio = priority, hospCat = preferredHospitalCategory, ambType = preferredAmbulanceType) => {
    try {
      const { data } = await api.post('/user/sos/preview', {
        lat: coords.lat,
        lng: coords.lng,
        emergencyType: type,
        priority: prio,
        preferredHospitalCategory: hospCat,
        preferredAmbulanceType: ambType,
      });
      setPreviewData(data);
    } catch {
      // ignore
    }
  };

  const loadActive = async () => {
    try {
      const { data } = await api.get('/user/active');
      setActiveData(data);
    } catch {
      // ignore
    }
  };

  const loadHistory = async () => {
    try {
      const { data } = await api.get('/user/history');
      setHistoryData(data);
    } catch {
      // ignore
    }
  };

  const loadComplaints = async () => {
    try {
      const { data } = await api.get('/complaints/mine');
      setComplaints(data.complaints || []);
    } catch {
      // ignore
    }
  };

  const loadNotifications = async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // ignore
    }
  };

  const loadProfile = async () => {
    try {
      const { data } = await api.get('/user/profile');
      const p = data.profile;
      const m = data.medicalHistory;
      setProfileForm({
        fullName: p.fullName || '',
        phone: p.phone || '',
        address: p.address || '',
        gender: p.gender || 'Prefer not to say',
        bloodGroup: p.bloodGroup || 'O+',
        profilePicture: p.profilePicture || '',
        dateOfBirth: p.dateOfBirth ? p.dateOfBirth.slice(0, 10) : '',
        emergencyContacts: p.emergencyContacts || [],
      });
      setMedForm({
        allergies: (m?.allergies || []).join(', '),
        chronicConditions: (m?.chronicConditions || []).join(', '),
        currentMedications: (m?.currentMedications || []).join(', '),
        notes: m?.notes || '',
      });
      setAccount((prev) => ({ ...prev, ...p }));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    Promise.all([loadActive(), loadPreview(), loadHistory(), loadComplaints(), loadNotifications(), loadProfile()]).finally(() =>
      setLoading(false)
    );
  }, []);

  useEffect(() => {
    loadPreview(pickup, emergencyType, priority, preferredHospitalCategory, preferredAmbulanceType);
  }, [pickup.lat, pickup.lng, emergencyType, priority, preferredHospitalCategory, preferredAmbulanceType]);

  useEffect(() => {
    if (!socket) return;
    const onLocation = (payload) => {
      setActiveData((prev) => {
        if (!prev.activeTrip || String(prev.activeTrip._id) !== String(payload.tripId)) return prev;
        return {
          ...prev,
          activeTrip: {
            ...prev.activeTrip,
            currentAmbulanceLocation: payload.location,
            estimatedEtaMinutes: payload.etaMinutes ?? prev.activeTrip.estimatedEtaMinutes,
          },
        };
      });
    };
    const onStatus = (payload) => {
      addToast(`Trip Update: ${payload.status}`, 'info');
      loadActive();
      loadHistory();
    };
    const onHospitalDecision = (payload) => {
      addToast(`Hospital ${payload.hospitalDecision} incoming ambulance`, 'info');
      loadActive();
    };

    socket.on('trip:location_update', onLocation);
    socket.on('trip:status_update', onStatus);
    socket.on('hospital:decision_update', onHospitalDecision);
    return () => {
      socket.off('trip:location_update', onLocation);
      socket.off('trip:status_update', onStatus);
      socket.off('hospital:decision_update', onHospitalDecision);
    };
  }, [socket]);

  const detectGps = () => {
    if (!navigator.geolocation) {
      addToast('Browser Geolocation unavailable. Using map selection.', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPickup(next);
        setPickupAddress(`Live GPS (${next.lat.toFixed(4)}, ${next.lng.toFixed(4)})`);
        addToast('Current GPS location detected!', 'success');
      },
      () => {
        addToast('Location permission denied; click on map to choose pickup.', 'warning');
      },
      { timeout: 6000 }
    );
  };

  const handleDispatchSos = async (e) => {
    e.preventDefault();
    setDispatching(true);
    try {
      const { data } = await api.post('/user/sos', {
        lat: pickup.lat,
        lng: pickup.lng,
        pickupAddress,
        emergencyType,
        otherDescription,
        priority,
        bookingForSelf,
        patientName,
        patientPhone,
        patientAge: patientAge ? Number(patientAge) : undefined,
        patientGender,
        shareMedicalHistoryConsent: shareMedConsent,
        preferredHospitalCategory,
        preferredAmbulanceType,
      });
      addToast(data.message, 'success');
      await loadActive();
      await loadHistory();
      setActiveTab('tracking');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setDispatching(false);
    }
  };

  const openCancelDialog = async (reqId) => {
    try {
      const { data } = await api.get(`/user/sos/${reqId}/cancel-preview`);
      setCancelModal({ open: true, preview: data, requestId: reqId, reason: 'Emergency resolved / alternate arranged' });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const confirmCancelSos = async () => {
    try {
      const { data } = await api.post(`/user/sos/${cancelModal.requestId}/cancel`, { reason: cancelModal.reason });
      addToast(data.message, 'info');
      setCancelModal({ open: false, preview: null, reason: '' });
      await loadActive();
      await loadHistory();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const createShareLink = async (tripId) => {
    try {
      const { data } = await api.post(`/user/trips/${tripId}/share`, { hours: 4 });
      const url = `${window.location.origin}${data.sharePath}`;
      setShareUrl(url);
      navigator.clipboard?.writeText(url).catch(() => {});
      addToast('Expiring 4-hour live tracking link generated & copied!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const submitRating = async (e) => {
    e.preventDefault();
    try {
      await api.post('/ratings', {
        tripId: ratingModal.trip._id,
        driverRating: ratingModal.driverRating,
        ambulanceRating: ratingModal.ambulanceRating,
        hospitalRating: ratingModal.hospitalRating,
        comment: ratingModal.comment,
      });
      addToast('Thank you! Your ratings have been recorded.', 'success');
      setRatingModal({ open: false, trip: null, driverRating: 5, ambulanceRating: 5, hospitalRating: 5, comment: '' });
      loadHistory();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const submitComplaint = async (e) => {
    e.preventDefault();
    try {
      await api.post('/complaints', complaintForm);
      addToast('Complaint submitted to Admin review.', 'success');
      setComplaintForm({ tripId: '', category: 'Delayed Response', description: '', supportingInfo: '' });
      loadComplaints();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.put('/user/profile', {
        ...profileForm,
        medicalHistory: {
          allergies: medForm.allergies.split(',').map((s) => s.trim()).filter(Boolean),
          chronicConditions: medForm.chronicConditions.split(',').map((s) => s.trim()).filter(Boolean),
          currentMedications: medForm.currentMedications.split(',').map((s) => s.trim()).filter(Boolean),
          notes: medForm.notes,
        },
      });
      addToast('Profile and medical history updated.', 'success');
      await loadProfile();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const runAadhaarDemo = async () => {
    setSavingProfile(true);
    try {
      await api.post('/auth/aadhaar-demo-verify', {
        aadhaarNumber,
        consentGiven: aadhaarConsent,
        demoVerifyAction: aadhaarDemoAction,
      });
      addToast('Aadhaar mock demo verification updated (last 4 digits only).', 'success');
      await loadProfile();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const activeTrip = activeData.activeTrip;
  const activeReq = activeData.activeRequest;
  const ambCoords = activeTrip?.currentAmbulanceLocation?.coordinates || activeTrip?.ambulanceId?.location?.coordinates;
  const pickCoords = activeReq?.pickupLocation?.coordinates;
  const hospCoords = activeTrip?.hospitalLocation?.coordinates || activeReq?.recommendedHospitalId?.location?.coordinates;

  return (
    <DashboardLayout role="user" navItems={navItems} activeTab={activeTab} setActiveTab={setActiveTab}>
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>
      ) : (
        <div className="space-y-6">
          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Prominent SOS Banner */}
              <div className="bg-white rounded-2xl border border-red-200 shadow-xs p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-5">
                <div className="space-y-1.5 text-center md:text-left">
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Welcome, {account?.fullName}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {activeReq
                      ? `Active SOS ${activeReq.requestCode} is currently "${activeTrip?.currentStatus || activeReq.status}".`
                      : 'Trigger Emergency SOS for automatic nearest verified ambulance allocation & hospital recommendation.'}
                  </p>
                  <p className="text-xs font-semibold text-red-700">{t('emergencyNotice')}</p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  {activeReq ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('tracking')}
                      className="px-6 py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm shadow-lg flex items-center gap-2"
                    >
                      <Navigation className="w-5 h-5" /> View Live Tracking
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        detectGps();
                        setActiveTab('sos');
                      }}
                      className="sos-pulse px-8 py-4 rounded-2xl bg-[#D32F2F] hover:bg-red-700 text-white font-extrabold text-base shadow-xl flex items-center gap-2.5"
                    >
                      <Siren className="w-6 h-6" /> {t('sos.buttonLabel')}
                    </button>
                  )}
                </div>
              </div>

              {/* Central Map + Nearby Available Ambulances */}
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="font-bold text-slate-900 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#D32F2F]" /> Live Nearby Ambulances & Hospitals (DEMO DATA)
                    </h3>
                    <button
                      type="button"
                      onClick={detectGps}
                      className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#D32F2F] text-xs font-bold border border-red-200"
                    >
                      {t('sos.detectGps')}
                    </button>
                  </div>
                  <AmbulanceMap
                    center={[pickup.lat, pickup.lng]}
                    pickupLocation={pickup}
                    onSelectLocation={(coords) => {
                      setPickup(coords);
                      setPickupAddress(`Selected Pin (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`);
                    }}
                    ambulances={previewData.availableAmbulances}
                    hospitals={previewData.recommendedHospitals}
                    routeFrom={
                      previewData.availableAmbulances[0]?.location?.coordinates
                        ? {
                            lat: previewData.availableAmbulances[0].location.coordinates[1],
                            lng: previewData.availableAmbulances[0].location.coordinates[0],
                          }
                        : null
                    }
                    routeTo={pickup}
                    height="400px"
                  />
                </div>

                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-slate-900">Nearby Available Ambulances</h3>
                      <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">DEMO</span>
                    </div>
                    {previewData.availableAmbulances.length === 0 ? (
                      <EmptyState title="No verified ambulances available nearby" subtitle="Please call 112 / 108 in emergencies." />
                    ) : (
                      <div className="space-y-2.5">
                        {previewData.availableAmbulances.slice(0, 4).map((a) => (
                          <div key={a.ambulanceId} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900">
                                {a.registrationNumber} ({a.type})
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                                ~{a.etaMinutes} min
                              </span>
                            </div>
                            <div className="text-slate-600">
                              Driver: {a.driverName} • {a.distanceKm} km away • {a.driverRating?.toFixed(1) || 'New'}★
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveTab('sos')}
                      className="w-full py-2.5 rounded-xl bg-[#D32F2F] hover:bg-red-700 text-white text-xs font-bold"
                    >
                      Proceed to Emergency SOS Booking
                    </button>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-slate-900">Top Hospital Match</h3>
                      <button onClick={() => setActiveTab('hospitals')} className="text-xs text-[#D32F2F] font-semibold hover:underline">
                        View all
                      </button>
                    </div>
                    {previewData.recommendedHospitals[0] ? (
                      <div className="text-xs space-y-1">
                        <div className="font-bold text-slate-900">
                          {previewData.recommendedHospitals[0].hospital.hospitalName}
                        </div>
                        <div className="text-slate-600">{previewData.recommendedHospitals[0].recommendationReason}</div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No verified hospitals loaded.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* EMERGENCY SOS BOOKING TAB */}
          {activeTab === 'sos' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleDispatchSos} className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold text-[#D32F2F] flex items-center gap-2">
                    <Siren className="w-5 h-5" /> Emergency SOS Dispatch Form
                  </h2>
                  <button
                    type="button"
                    onClick={detectGps}
                    className="px-3 py-1.5 rounded-lg bg-red-50 text-[#D32F2F] text-xs font-bold border border-red-200"
                  >
                    {t('sos.detectGps')}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pickup Location / Address</label>
                  <input
                    type="text"
                    required
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2 mt-2 text-xs">
                    <input
                      type="number"
                      step="0.0001"
                      value={pickup.lat}
                      onChange={(e) => setPickup((p) => ({ ...p, lat: Number(e.target.value) }))}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                      placeholder="Latitude"
                    />
                    <input
                      type="number"
                      step="0.0001"
                      value={pickup.lng}
                      onChange={(e) => setPickup((p) => ({ ...p, lng: Number(e.target.value) }))}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5"
                      placeholder="Longitude"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t('sos.emergencyType')}</label>
                    <select
                      value={emergencyType}
                      onChange={(e) => setEmergencyType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      <option value="Accident">Accident</option>
                      <option value="Cardiac Emergency">Cardiac Emergency</option>
                      <option value="Pregnancy Emergency">Pregnancy Emergency</option>
                      <option value="General Medical Emergency">General Medical Emergency</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t('sos.priority')}</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      <option value="Normal">Normal</option>
                      <option value="High">High</option>
                      <option value="Critical">Critical (Immediate / Non-blocking)</option>
                    </select>
                  </div>
                </div>

                {emergencyType === 'Other' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Describe Emergency</label>
                    <input
                      type="text"
                      required
                      value={otherDescription}
                      onChange={(e) => setOtherDescription(e.target.value)}
                      placeholder="Brief description of emergency"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ambulance Preference</label>
                    <select
                      value={preferredAmbulanceType}
                      onChange={(e) => setPreferredAmbulanceType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="Auto">Auto-Select Best Match</option>
                      <option value="BLS">BLS (Basic Life Support)</option>
                      <option value="ALS">ALS (Advanced Life Support / ICU)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hospital Category Preference</label>
                    <select
                      value={preferredHospitalCategory}
                      onChange={(e) => setPreferredHospitalCategory(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="Any">Any Verified Hospital</option>
                      <option value="Government">Government Hospital</option>
                      <option value="Private">Private Hospital</option>
                    </select>
                  </div>
                </div>

                {/* Book for someone else */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!bookingForSelf}
                      onChange={(e) => setBookingForSelf(!e.target.checked)}
                    />
                    Booking ambulance for someone else
                  </label>
                  {!bookingForSelf && (
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <input type="text" required placeholder="Patient Name" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="rounded-lg border px-3 py-2 text-xs bg-white" />
                      <input type="text" required placeholder="Patient Contact" value={patientPhone} onChange={(e) => setPatientPhone(e.target.value)} className="rounded-lg border px-3 py-2 text-xs bg-white" />
                      <input type="number" placeholder="Age" value={patientAge} onChange={(e) => setPatientAge(e.target.value)} className="rounded-lg border px-3 py-2 text-xs bg-white" />
                      <select value={patientGender} onChange={(e) => setPatientGender(e.target.value)} className="rounded-lg border px-3 py-2 text-xs bg-white">
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Explicit Medical History Consent */}
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareMedConsent}
                    onChange={(e) => setShareMedConsent(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Explicit Consent:</strong> Share my saved medical history (blood group, allergies, chronic conditions) with the receiving hospital during this active emergency.
                  </span>
                </label>

                {priority === 'Critical' && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800">
                    {t('sos.criticalNote')}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={dispatching}
                  className="w-full py-3.5 rounded-xl bg-[#D32F2F] hover:bg-red-700 text-white font-extrabold text-sm shadow-md disabled:opacity-50"
                >
                  {dispatching ? 'Allocating Nearest Ambulance...' : t('sos.confirmBooking')}
                </button>
              </form>

              {/* Fare Estimate & Map Preview */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">Estimated Fare & Auto-Allocation Preview</h3>
                  {previewData.fareEstimate ? (
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between"><span className="text-slate-600">Base Fare</span><span>₹{previewData.fareEstimate.baseFare}</span></div>
                      <div className="flex justify-between"><span className="text-slate-600">Distance Charge (~{previewData.fareEstimate.estimatedDistanceKm} km)</span><span>₹{previewData.fareEstimate.distanceCharge}</span></div>
                      <div className="flex justify-between"><span className="text-slate-600">Priority Surcharge ({priority})</span><span>₹{previewData.fareEstimate.prioritySurcharge}</span></div>
                      <div className="flex justify-between"><span className="text-slate-600">Equipment Charge ({previewData.fareEstimate.ambulanceType})</span><span>₹{previewData.fareEstimate.equipmentCharge}</span></div>
                      <hr />
                      <div className="flex justify-between font-extrabold text-sm text-[#D32F2F]">
                        <span>Total Estimated Fare</span>
                        <span>₹{previewData.fareEstimate.totalEstimatedFare}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Cancellation fee (after dispatch): ₹{previewData.fareEstimate.cancellationFee}
                      </div>
                    </div>
                  ) : null}

                  {previewData.availableAmbulances[0] && (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                      <div className="font-bold">Top Recommended Ambulance</div>
                      <div className="mt-1">{previewData.availableAmbulances[0].allocationReason}</div>
                    </div>
                  )}
                </div>

                <AmbulanceMap
                  center={[pickup.lat, pickup.lng]}
                  pickupLocation={pickup}
                  onSelectLocation={(coords) => {
                    setPickup(coords);
                    setPickupAddress(`Selected Pin (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`);
                  }}
                  ambulances={previewData.availableAmbulances}
                  hospitals={previewData.recommendedHospitals}
                  height="280px"
                />
              </div>
            </div>
          )}

          {/* LIVE TRACKING TAB */}
          {activeTab === 'tracking' && (
            <div className="space-y-5">
              {!activeReq ? (
                <EmptyState
                  icon={Navigation}
                  title="No active emergency request"
                  subtitle="When you submit an Emergency SOS, real-time ambulance location, driver info, and 6-step status timeline appear here."
                />
              ) : (
                <div className="grid lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-[#D32F2F]">{activeReq.requestCode}</span>
                        <h3 className="font-extrabold text-base text-slate-900">
                          {activeReq.emergencyType} ({activeReq.priority})
                        </h3>
                        <p className="text-xs text-slate-500">{activeReq.allocationReason}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {activeTrip && (
                          <button
                            type="button"
                            onClick={() => createShareLink(activeTrip._id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold border border-blue-200"
                          >
                            <Share2 className="w-3.5 h-3.5" /> Share Live Link
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openCancelDialog(activeReq._id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-bold border border-red-200"
                        >
                          <XCircle className="w-3.5 h-3.5" /> {t('sos.cancelTrip')}
                        </button>
                      </div>
                    </div>

                    {shareUrl && (
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                        <span className="truncate">
                          <strong>Expiring Family Link (4h):</strong> {shareUrl}
                        </span>
                      </div>
                    )}

                    <AmbulanceMap
                      center={
                        ambCoords
                          ? [ambCoords[1], ambCoords[0]]
                          : pickCoords
                          ? [pickCoords[1], pickCoords[0]]
                          : [28.6139, 77.209]
                      }
                      pickupLocation={pickCoords ? { lat: pickCoords[1], lng: pickCoords[0] } : null}
                      ambulances={
                        ambCoords && activeReq.assignedAmbulanceId
                          ? [{ ...activeReq.assignedAmbulanceId, status: 'Busy', location: { coordinates: ambCoords } }]
                          : []
                      }
                      hospitals={activeReq.recommendedHospitalId ? [activeReq.recommendedHospitalId] : []}
                      routeFrom={ambCoords ? { lat: ambCoords[1], lng: ambCoords[0] } : null}
                      routeTo={
                        activeTrip && ['Patient Onboard', 'Reached Hospital'].includes(activeTrip.currentStatus) && hospCoords
                          ? { lat: hospCoords[1], lng: hospCoords[0] }
                          : pickCoords
                          ? { lat: pickCoords[1], lng: pickCoords[0] }
                          : null
                      }
                      height="390px"
                    />
                  </div>

                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 text-xs">
                      <h3 className="font-bold text-sm text-slate-900">Assigned Ambulance & Driver</h3>
                      {activeReq.assignedDriverId ? (
                        <div className="space-y-1.5 text-slate-700">
                          <div><strong>Ambulance:</strong> {activeReq.assignedAmbulanceId?.registrationNumber} ({activeReq.assignedAmbulanceId?.type})</div>
                          <div><strong>Driver:</strong> {activeReq.assignedDriverId?.fullName} ({activeReq.assignedDriverId?.ratingAverage?.toFixed(1) || 'New'}★)</div>
                          <div className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {activeReq.assignedDriverId?.phone}</div>
                          <div className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> ETA: ~{activeTrip?.estimatedEtaMinutes ?? 6} min</div>
                          <div><strong>Target Hospital:</strong> {activeReq.recommendedHospitalId?.hospitalName || 'Pending'}</div>
                          {activeTrip && (
                            <div><strong>Hospital Response:</strong> <span className="font-bold">{activeTrip.hospitalDecision}</span></div>
                          )}
                        </div>
                      ) : (
                        <p className="text-amber-700 font-semibold">Status: {activeReq.status}</p>
                      )}
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-5">
                      <h3 className="font-bold text-sm text-slate-900 mb-3">Emergency Status Timeline</h3>
                      <StatusTimeline
                        currentStatus={activeTrip?.currentStatus || 'Request Accepted'}
                        logs={activeData.timeline}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* HOSPITALS RECOMMENDATION TAB */}
          {activeTab === 'hospitals' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-extrabold text-lg text-slate-900">Smart Hospital Recommendations (DEMO DATA)</h2>
                  <p className="text-xs text-slate-500">
                    Ranked by emergency specialty, ED status, bed counts, freshness timestamp, distance & rating. Bed availability is never assumed live if stale.
                  </p>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {(activeData.hospitalRecommendations?.length ? activeData.hospitalRecommendations : previewData.recommendedHospitals).map((rec) => (
                  <div key={rec.hospital._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                          {rec.hospital.category}
                        </span>
                        <h3 className="font-bold text-base text-slate-900 mt-1">{rec.hospital.hospitalName}</h3>
                        <p className="text-xs text-slate-500">{rec.hospital.address}</p>
                      </div>
                      <div className="text-right text-xs">
                        <div className="font-extrabold text-[#D32F2F]">{rec.distanceKm} km</div>
                        <div className="text-slate-500">~{rec.etaMinutes} min</div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <div><strong>Why Recommended:</strong> {rec.recommendationReason}</div>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <span>ER Beds: <strong>{rec.facility?.emergencyBeds?.available ?? 0}</strong></span>
                        <span>ICU Beds: <strong>{rec.facility?.icuBeds?.available ?? 0}</strong></span>
                        <span>Ventilators: <strong>{rec.facility?.ventilators?.available ?? 0}</strong></span>
                        <span>Rating: <strong>{rec.hospital.ratingAverage?.toFixed(1) || '4.5'}★</strong></span>
                      </div>
                    </div>

                    <div className={`text-[11px] px-3 py-1.5 rounded-lg flex items-center justify-between ${rec.isStale ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800'}`}>
                      <span>
                        {rec.isStale ? '⚠ Stale availability data (>6h old)' : 'Updated recently (DEMO)'} — Staff: {rec.updatedByStaffName}
                      </span>
                      <span>{new Date(rec.lastUpdatedAt).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* HISTORY & INVOICES TAB */}
          {activeTab === 'history' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">Emergency Trip History</h2>
                {historyData.trips.length === 0 ? (
                  <EmptyState title="No completed or past trips yet" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="p-3">Trip</th>
                          <th className="p-3">Driver & Ambulance</th>
                          <th className="p-3">Hospital</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Fare</th>
                          <th className="p-3">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {historyData.trips.map((tr) => (
                          <tr key={tr._id}>
                            <td className="p-3 font-bold">{tr.tripCode}<div className="text-[10px] text-slate-400">{new Date(tr.createdAt).toLocaleString()}</div></td>
                            <td className="p-3">{tr.driverId?.fullName} • {tr.ambulanceId?.registrationNumber}</td>
                            <td className="p-3">{tr.hospitalId?.hospitalName || '-'}</td>
                            <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-slate-100 font-semibold">{tr.currentStatus}</span></td>
                            <td className="p-3 font-bold">₹{tr.finalFareBreakdown?.totalAmount ?? 0}</td>
                            <td className="p-3">
                              {tr.currentStatus === 'Trip Completed' && !tr.hasRated && (
                                <button
                                  type="button"
                                  onClick={() => setRatingModal({ open: true, trip: tr, driverRating: 5, ambulanceRating: 5, hospitalRating: 5, comment: '' })}
                                  className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold hover:bg-amber-200"
                                >
                                  Rate Trip
                                </button>
                              )}
                              {tr.hasRated && <span className="text-emerald-700 font-semibold">Rated ✓</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">Invoices & Fare Breakdowns</h2>
                {historyData.invoices.length === 0 ? (
                  <EmptyState title="No invoices yet" />
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {historyData.invoices.map((inv) => (
                      <div key={inv._id} className="p-4 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{inv.invoiceNumber}</div>
                          <div className="text-slate-500">{inv.type} • {inv.status}</div>
                          <div className="font-extrabold text-[#D32F2F] mt-1">₹{inv.amount}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200"
                        >
                          <Receipt className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* RATINGS & COMPLAINTS TAB */}
          {activeTab === 'ratings' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <form onSubmit={submitComplaint} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">Submit Complaint / Feedback</h2>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Related Trip (Optional)</label>
                  <select
                    value={complaintForm.tripId}
                    onChange={(e) => setComplaintForm((c) => ({ ...c, tripId: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">General / No specific trip</option>
                    {historyData.trips.map((tr) => (
                      <option key={tr._id} value={tr._id}>{tr.tripCode} — {tr.currentStatus}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={complaintForm.category}
                    onChange={(e) => setComplaintForm((c) => ({ ...c, category: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Delayed Response">Delayed Response</option>
                    <option value="Driver Behavior">Driver Behavior</option>
                    <option value="Hospital Refusal / Care">Hospital Refusal / Care</option>
                    <option value="Billing / Fare Dispute">Billing / Fare Dispute</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
                  <textarea
                    required
                    rows={3}
                    value={complaintForm.description}
                    onChange={(e) => setComplaintForm((c) => ({ ...c, description: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Describe your issue or feedback..."
                  />
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#D32F2F] text-white text-xs font-bold">
                  Submit Complaint
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h2 className="font-extrabold text-lg text-slate-900">My Submitted Complaints</h2>
                {complaints.length === 0 ? (
                  <EmptyState title="No complaints submitted" />
                ) : (
                  <div className="space-y-3">
                    {complaints.map((c) => (
                      <div key={c._id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{c.complaintCode} — {c.category}</span>
                          <span className="text-blue-700">{c.status}</span>
                        </div>
                        <p className="text-slate-600">{c.description}</p>
                        {c.actionHistory?.length > 0 && (
                          <div className="text-[11px] text-emerald-700 font-semibold pt-1">
                            Latest Admin Note: {c.actionHistory[c.actionHistory.length - 1].remarks}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PROFILE & MEDICAL HISTORY TAB */}
          {activeTab === 'profile' && (
            <form onSubmit={saveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <h2 className="font-extrabold text-lg text-slate-900">User Profile, Emergency Contacts & Medical History</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input type="text" value={profileForm.fullName} onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input type="text" value={profileForm.phone} onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
                  <input type="date" value={profileForm.dateOfBirth} onChange={(e) => setProfileForm((p) => ({ ...p, dateOfBirth: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                  <select value={profileForm.gender} onChange={(e) => setProfileForm((p) => ({ ...p, gender: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Blood Group</label>
                  <select value={profileForm.bloodGroup} onChange={(e) => setProfileForm((p) => ({ ...p, bloodGroup: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'].map((bg) => <option key={bg} value={bg}>{bg}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                  <input type="text" value={profileForm.address} onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-red-50/60 border border-red-200 space-y-3">
                <h3 className="font-bold text-sm text-slate-900">Medical History (Shared ONLY during active emergency with your explicit consent)</h3>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Allergies (comma-separated)</label>
                    <input type="text" value={medForm.allergies} onChange={(e) => setMedForm((m) => ({ ...m, allergies: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Chronic Conditions</label>
                    <input type="text" value={medForm.chronicConditions} onChange={(e) => setMedForm((m) => ({ ...m, chronicConditions: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Current Medications</label>
                    <input type="text" value={medForm.currentMedications} onChange={(e) => setMedForm((m) => ({ ...m, currentMedications: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs" />
                  </div>
                </div>
              </div>

              {/* Emergency Contacts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm text-slate-900">Emergency Contacts</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setProfileForm((p) => ({
                        ...p,
                        emergencyContacts: [...p.emergencyContacts, { name: '', relation: 'Family', phone: '' }],
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-100 text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Contact
                  </button>
                </div>
                {profileForm.emergencyContacts.map((ec, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Name"
                      value={ec.name}
                      onChange={(e) => {
                        const copy = [...profileForm.emergencyContacts];
                        copy[idx].name = e.target.value;
                        setProfileForm((p) => ({ ...p, emergencyContacts: copy }));
                      }}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Relation"
                      value={ec.relation}
                      onChange={(e) => {
                        const copy = [...profileForm.emergencyContacts];
                        copy[idx].relation = e.target.value;
                        setProfileForm((p) => ({ ...p, emergencyContacts: copy }));
                      }}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Phone"
                      value={ec.phone}
                      onChange={(e) => {
                        const copy = [...profileForm.emergencyContacts];
                        copy[idx].phone = e.target.value;
                        setProfileForm((p) => ({ ...p, emergencyContacts: copy }));
                      }}
                      className="rounded-lg border px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setProfileForm((p) => ({
                          ...p,
                          emergencyContacts: p.emergencyContacts.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-red-600 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                ))}
              </div>

              <AadhaarSection
                aadhaarNumber={aadhaarNumber}
                setAadhaarNumber={setAadhaarNumber}
                consentGiven={aadhaarConsent}
                setConsentGiven={setAadhaarConsent}
                demoAction={aadhaarDemoAction}
                setDemoAction={setAadhaarDemoAction}
                existingAadhaar={account?.aadhaar}
                onVerifyExisting={runAadhaarDemo}
                saving={savingProfile}
              />

              <button type="submit" disabled={savingProfile} className="px-6 py-2.5 rounded-xl bg-[#D32F2F] text-white text-sm font-bold">
                {savingProfile ? 'Saving...' : t('common.save')}
              </button>
            </form>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-lg text-slate-900">{t('nav.notifications')}</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await api.patch('/notifications/read-all');
                    loadNotifications();
                  }}
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  {t('common.markAllRead')}
                </button>
              </div>
              {notifications.length === 0 ? (
                <EmptyState title="No notifications yet" />
              ) : (
                <div className="space-y-2.5">
                  {notifications.map((n) => (
                    <div key={n._id} className={`p-3.5 rounded-xl border text-xs ${n.isRead ? 'bg-white border-slate-200' : 'bg-red-50/40 border-red-200'}`}>
                      <div className="flex justify-between font-bold text-slate-900">
                        <span>{n.title}</span>
                        <span className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-600 mt-1">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Cancel Confirmation Modal (with cancellation charges displayed before confirmation) */}
      <ConfirmModal
        open={cancelModal.open}
        danger
        title="Confirm Emergency Cancellation"
        message={cancelModal.preview?.notice || 'Are you sure you want to cancel this emergency request?'}
        confirmText={`Cancel (Fee: ₹${cancelModal.preview?.cancellationFee ?? 0})`}
        onConfirm={confirmCancelSos}
        onCancel={() => setCancelModal({ open: false, preview: null, reason: '' })}
      >
        <input
          type="text"
          value={cancelModal.reason}
          onChange={(e) => setCancelModal((m) => ({ ...m, reason: e.target.value }))}
          placeholder="Cancellation reason"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />
      </ConfirmModal>

      {/* Rating Modal (Trip-verified only) */}
      {ratingModal.open && (
        <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={submitRating} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-lg text-slate-900">Rate Completed Trip ({ratingModal.trip?.tripCode})</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span>Ambulance Driver</span>
                <RatingStars value={ratingModal.driverRating} onChange={(v) => setRatingModal((r) => ({ ...r, driverRating: v }))} />
              </div>
              <div className="flex items-center justify-between">
                <span>Ambulance Service</span>
                <RatingStars value={ratingModal.ambulanceRating} onChange={(v) => setRatingModal((r) => ({ ...r, ambulanceRating: v }))} />
              </div>
              <div className="flex items-center justify-between">
                <span>Hospital</span>
                <RatingStars value={ratingModal.hospitalRating} onChange={(v) => setRatingModal((r) => ({ ...r, hospitalRating: v }))} />
              </div>
            </div>
            <textarea
              rows={3}
              value={ratingModal.comment}
              onChange={(e) => setRatingModal((r) => ({ ...r, comment: e.target.value }))}
              placeholder="Write your review or comments..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRatingModal({ ...ratingModal, open: false })} className="px-4 py-2 rounded-xl border text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#D32F2F] text-white text-xs font-bold">
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}

      <InvoiceModal invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
    </DashboardLayout>
  );
}
