import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Siren,
  CalendarClock,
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
  Clock,
  Receipt,
  Plus,
  Trash2,
  Search,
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

  // Pickup & Indore default focus
  const [pickup, setPickup] = useState({ lat: 22.7533, lng: 75.8937 });
  const [pickupAddress, setPickupAddress] = useState('Vijay Nagar Square, Indore, Madhya Pradesh');
  const [detectingGps, setDetectingGps] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [previewData, setPreviewData] = useState({
    availableAmbulances: [],
    recommendedHospitals: [],
    hospitalSearchSummary: null,
    fareEstimate: null,
  });

  // Normal Booking separate workflow state
  const [normalForm, setNormalForm] = useState({
    destLat: 22.7129,
    destLng: 75.8801,
    destinationAddress: 'Maharaja Yeshwantrao Hospital (MY Hospital), Indore, MP',
    preferredAmbulanceType: 'BLS',
    scheduledFor: '',
    bookingForSelf: true,
    patientName: '',
    patientPhone: '',
    notes: '',
  });
  const [destSearch, setDestSearch] = useState('');
  const [destSuggestions, setDestSuggestions] = useState([]);
  const [normalPreview, setNormalPreview] = useState({ availableAmbulances: [], tripRoute: null, fareEstimate: null });
  const [normalSubmitting, setNormalSubmitting] = useState(false);

  // Active SOS / Normal Trip
  const [activeData, setActiveData] = useState({
    activeRequest: null,
    activeTrip: null,
    timeline: [],
    hospitalRecommendations: [],
    hospitalSearchSummary: null,
  });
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
    { key: 'normalBooking', label: t('nav.normalBooking'), icon: CalendarClock },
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

  const loadNormalPreview = async (pCoords = pickup, nForm = normalForm) => {
    try {
      const { data } = await api.post('/user/bookings/normal/preview', {
        pickupLat: pCoords.lat,
        pickupLng: pCoords.lng,
        destLat: nForm.destLat,
        destLng: nForm.destLng,
        preferredAmbulanceType: nForm.preferredAmbulanceType,
      });
      setNormalPreview(data);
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
    Promise.all([loadActive(), loadPreview(), loadNormalPreview(), loadHistory(), loadComplaints(), loadNotifications(), loadProfile()]).finally(() =>
      setLoading(false)
    );
  }, []);

  useEffect(() => {
    loadPreview(pickup, emergencyType, priority, preferredHospitalCategory, preferredAmbulanceType);
  }, [pickup.lat, pickup.lng, emergencyType, priority, preferredHospitalCategory, preferredAmbulanceType]);

  useEffect(() => {
    loadNormalPreview(pickup, normalForm);
  }, [pickup.lat, pickup.lng, normalForm.destLat, normalForm.destLng, normalForm.preferredAmbulanceType]);

  // Destination search debounce for Normal Booking
  useEffect(() => {
    const q = destSearch.trim();
    if (q.length < 2) {
      setDestSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get('/public/geocode/search', { params: { q } });
        setDestSuggestions(data.results || []);
      } catch {
        setDestSuggestions([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [destSearch]);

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

    socket.on('trip:location_update', onLocation);
    socket.on('trip:status_update', onStatus);
    return () => {
      socket.off('trip:location_update', onLocation);
      socket.off('trip:status_update', onStatus);
    };
  }, [socket]);

  const handleMapSelectLocation = async ({ lat, lng, address }) => {
    setPickup({ lat, lng });
    setGpsError('');
    if (address) {
      setPickupAddress(address);
      return;
    }
    setPickupAddress(`Selected Pin (${lat.toFixed(4)}, ${lng.toFixed(4)}) — resolving address...`);
    try {
      const { data } = await api.get('/public/geocode/reverse', { params: { lat, lng } });
      if (data.address?.displayName) {
        setPickupAddress(data.address.displayName);
      }
    } catch {
      setPickupAddress(`Selected Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    }
  };

  const detectGps = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      const msg = 'Browser Geolocation is not supported here. Search an Indore/Indian location above or click on the map.';
      setGpsError(msg);
      addToast(msg, 'warning');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPickup(next);
        setPickupAddress(`GPS (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)}) — resolving address...`);
        try {
          const { data } = await api.get('/public/geocode/reverse', { params: { lat: next.lat, lng: next.lng } });
          setPickupAddress(data.address?.displayName || `Live GPS (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)})`);
        } catch {
          setPickupAddress(`Live GPS (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)})`);
        }
        setDetectingGps(false);
        addToast('Current GPS location detected and pickup updated!', 'success');
      },
      (err) => {
        setDetectingGps(false);
        const msg =
          err.code === 1
            ? 'Location permission denied. Allow location access and retry, or search/click on the map.'
            : 'GPS unavailable right now. Retry GPS or search an Indore location above.';
        setGpsError(msg);
        addToast(msg, 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleDispatchSos = async (e) => {
    e.preventDefault();
    if (dispatching) return;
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

  const handleSubmitNormalBooking = async (e) => {
    e.preventDefault();
    if (normalSubmitting) return;
    setNormalSubmitting(true);
    try {
      const { data } = await api.post('/user/bookings/normal', {
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        pickupAddress,
        destLat: normalForm.destLat,
        destLng: normalForm.destLng,
        destinationAddress: normalForm.destinationAddress,
        preferredAmbulanceType: normalForm.preferredAmbulanceType,
        scheduledFor: normalForm.scheduledFor || null,
        bookingForSelf: normalForm.bookingForSelf,
        patientName: normalForm.patientName,
        patientPhone: normalForm.patientPhone,
        notes: normalForm.notes,
      });
      addToast(data.message, 'success');
      await loadActive();
      await loadHistory();
      setActiveTab('tracking');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setNormalSubmitting(false);
    }
  };

  const openCancelDialog = async (reqId) => {
    try {
      const { data } = await api.get(`/user/sos/${reqId}/cancel-preview`);
      setCancelModal({ open: true, preview: data, requestId: reqId, reason: 'Booking cancelled by user' });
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
      addToast('Complaint submitted for investigation.', 'success');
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

  const runAadhaarVerification = async () => {
    setSavingProfile(true);
    try {
      await api.post('/auth/aadhaar-demo-verify', {
        aadhaarNumber,
        consentGiven: aadhaarConsent,
        demoVerifyAction: aadhaarDemoAction,
      });
      addToast('Aadhaar verification status updated (only masked last 4 digits stored).', 'success');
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
  const destCoords = activeReq?.destinationLocation?.coordinates;
  const clearTripStatus = activeTrip?.currentStatus === 'Trip Completed'
    ? 'Trip Completed'
    : activeTrip?.currentStatus || activeReq?.currentTimelineStatus || activeReq?.status;

  return (
    <DashboardLayout role="user" navItems={navItems} activeTab={activeTab} setActiveTab={setActiveTab}>
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>
      ) : (
        <div className="space-y-6">
          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Two Clear Booking Options: SOS Emergency + Normal Ambulance Booking */}
              <div className="bg-white rounded-2xl border border-red-200 shadow-xs p-5 sm:p-6 flex flex-col lg:flex-row items-center justify-between gap-5">
                <div className="space-y-1.5 text-center lg:text-left">
                  <h2 className="text-xl font-extrabold text-slate-900">
                    Welcome, {account?.fullName}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {activeReq
                      ? `Active ${activeReq.bookingType || 'SOS'} Booking (${activeReq.requestCode}) — Status: "${clearTripStatus}".`
                      : 'Choose SOS Emergency Booking for immediate critical dispatch, or Normal Booking for planned non-critical transport.'}
                  </p>
                  <p className="text-xs font-semibold text-red-700">{t('emergencyNotice')}</p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  {activeReq && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('tracking')}
                      className="px-5 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md flex items-center gap-2"
                    >
                      <Navigation className="w-5 h-5" /> {t('nav.activeTrip')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      detectGps();
                      setActiveTab('sos');
                    }}
                    className="sos-pulse px-7 py-3.5 rounded-2xl bg-[#D32F2F] hover:bg-red-700 text-white font-extrabold text-sm shadow-xl flex items-center gap-2"
                  >
                    <Siren className="w-5 h-5" /> {t('sos.buttonLabel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('normalBooking')}
                    className="px-6 py-3.5 rounded-2xl bg-[#1565C0] hover:bg-blue-800 text-white font-extrabold text-sm shadow-md flex items-center gap-2"
                  >
                    <CalendarClock className="w-5 h-5" /> {t('nav.normalBooking')}
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-3">
                  <h3 className="font-bold text-slate-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#D32F2F]" /> Nearby Ambulances & Hospitals (Indore & India)
                  </h3>
                  <AmbulanceMap
                    center={[pickup.lat, pickup.lng]}
                    zoom={13}
                    enableSearch
                    pickupLocation={pickup}
                    pickupAddress={pickupAddress}
                    onSelectLocation={handleMapSelectLocation}
                    onDetectLocation={detectGps}
                    detectingGps={detectingGps}
                    gpsError={gpsError}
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
                    <h3 className="font-bold text-sm text-slate-900">Available Ambulances Near Pickup</h3>
                    {previewData.availableAmbulances.length === 0 ? (
                      <EmptyState title="No verified ambulances available nearby" subtitle="Please call 112 or 108 in emergencies." />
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
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('sos')}
                        className="py-2.5 rounded-xl bg-[#D32F2F] hover:bg-red-700 text-white text-xs font-bold"
                      >
                        {t('nav.sosBooking')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('normalBooking')}
                        className="py-2.5 rounded-xl bg-[#1565C0] hover:bg-blue-800 text-white text-xs font-bold"
                      >
                        {t('nav.normalBooking')}
                      </button>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-slate-900">Nearest Hospital (≤ 20 km)</h3>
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
                      <p className="text-xs text-amber-700 font-medium">
                        {previewData.hospitalSearchSummary?.message || 'No verified hospital found within 20 km of selected pickup.'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SOS EMERGENCY BOOKING TAB */}
          {activeTab === 'sos' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleDispatchSos} className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#D32F2F] flex items-center gap-2">
                      <Siren className="w-5 h-5" /> {t('sos.buttonLabel')}
                    </h2>
                    <p className="text-xs text-slate-500">{t('sos.subLabel')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={detectGps}
                    className="px-3 py-1.5 rounded-lg bg-red-50 text-[#D32F2F] text-xs font-bold border border-red-200"
                  >
                    {detectingGps ? t('map.detecting') : t('sos.detectGps')}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pickup Location / Address *</label>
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
                      <option value="Accident">{t('sos.categories.Accident')}</option>
                      <option value="Cardiac Emergency">{t('sos.categories.Cardiac Emergency')}</option>
                      <option value="Pregnancy">{t('sos.categories.Pregnancy')}</option>
                      <option value="General Medical Emergency">{t('sos.categories.General Medical Emergency')}</option>
                      <option value="Other">{t('sos.categories.Other')}</option>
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ambulance Category</label>
                    <select
                      value={preferredAmbulanceType}
                      onChange={(e) => setPreferredAmbulanceType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="Auto">No Specific Preference (ALS + BLS)</option>
                      <option value="BLS">BLS Ambulance</option>
                      <option value="ALS">ALS Ambulance (Critical Care)</option>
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
                  {dispatching ? t('sos.submitting') : t('sos.confirmBooking')}
                </button>
              </form>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">Estimated Fare & Category Dispatch Preview</h3>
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

                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                    <div className="font-bold">
                      Matching Verified Ambulances ({preferredAmbulanceType === 'Auto' ? 'ALS + BLS' : preferredAmbulanceType}): {previewData.availableAmbulances.length}
                    </div>
                    {previewData.availableAmbulances[0] && (
                      <div className="mt-1">Nearest: {previewData.availableAmbulances[0].allocationReason}</div>
                    )}
                  </div>
                </div>

                <AmbulanceMap
                  center={[pickup.lat, pickup.lng]}
                  zoom={13}
                  enableSearch
                  pickupLocation={pickup}
                  pickupAddress={pickupAddress}
                  onSelectLocation={handleMapSelectLocation}
                  onDetectLocation={detectGps}
                  detectingGps={detectingGps}
                  gpsError={gpsError}
                  ambulances={previewData.availableAmbulances}
                  hospitals={previewData.recommendedHospitals}
                  height="280px"
                />
              </div>
            </div>
          )}

          {/* SEPARATE NORMAL AMBULANCE BOOKING TAB */}
          {activeTab === 'normalBooking' && (
            <div className="grid lg:grid-cols-12 gap-6">
              <form onSubmit={handleSubmitNormalBooking} className="lg:col-span-7 bg-white rounded-2xl border border-blue-200 p-6 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#1565C0] flex items-center gap-2">
                      <CalendarClock className="w-5 h-5" /> {t('sos.normalTitle')}
                    </h2>
                    <p className="text-xs text-slate-500">{t('sos.normalSub')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={detectGps}
                    className="px-3 py-1.5 rounded-lg bg-blue-50 text-[#1565C0] text-xs font-bold border border-blue-200"
                  >
                    {detectingGps ? t('map.detecting') : t('sos.detectGps')}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pickup Location *</label>
                  <input
                    type="text"
                    required
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="space-y-1.5 relative">
                  <label className="block text-xs font-semibold text-slate-700">Destination Location (Search Indore / India) *</label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={destSearch}
                      onChange={(e) => setDestSearch(e.target.value)}
                      placeholder="Search destination hospital or address in India..."
                      className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  {destSuggestions.length > 0 && (
                    <div className="bg-white border border-slate-200 rounded-xl shadow-lg divide-y max-h-44 overflow-y-auto">
                      {destSuggestions.map((d) => (
                        <button
                          key={d.placeId}
                          type="button"
                          onClick={() => {
                            setNormalForm((f) => ({ ...f, destLat: d.lat, destLng: d.lng, destinationAddress: d.displayName }));
                            setDestSearch(d.displayName);
                            setDestSuggestions([]);
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50"
                        >
                          {d.displayName}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    required
                    value={normalForm.destinationAddress}
                    onChange={(e) => setNormalForm((f) => ({ ...f, destinationAddress: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs bg-slate-50"
                    placeholder="Selected destination address"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ambulance Category</label>
                    <select
                      value={normalForm.preferredAmbulanceType}
                      onChange={(e) => setNormalForm((f) => ({ ...f, preferredAmbulanceType: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      <option value="BLS">BLS Ambulance</option>
                      <option value="ALS">ALS Ambulance</option>
                      <option value="Auto">No Specific Preference</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Advance Schedule Date & Time (Optional)</label>
                    <input
                      type="datetime-local"
                      value={normalForm.scheduledFor}
                      onChange={(e) => setNormalForm((f) => ({ ...f, scheduledFor: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!normalForm.bookingForSelf}
                      onChange={(e) => setNormalForm((f) => ({ ...f, bookingForSelf: !e.target.checked }))}
                    />
                    Booking for another patient
                  </label>
                  {!normalForm.bookingForSelf && (
                    <div className="grid sm:grid-cols-2 gap-2">
                      <input type="text" required placeholder="Patient Name" value={normalForm.patientName} onChange={(e) => setNormalForm((f) => ({ ...f, patientName: e.target.value }))} className="rounded-lg border px-3 py-2 text-xs bg-white" />
                      <input type="text" required placeholder="Patient Phone" value={normalForm.patientPhone} onChange={(e) => setNormalForm((f) => ({ ...f, patientPhone: e.target.value }))} className="rounded-lg border px-3 py-2 text-xs bg-white" />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Notes / Medical Requirement (Optional)</label>
                  <input
                    type="text"
                    value={normalForm.notes}
                    onChange={(e) => setNormalForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="e.g. Wheelchair assistance, scheduled hospital discharge"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={normalSubmitting}
                  className="w-full py-3.5 rounded-xl bg-[#1565C0] hover:bg-blue-800 text-white font-extrabold text-sm shadow-md disabled:opacity-50"
                >
                  {normalSubmitting ? t('sos.submitting') : t('sos.confirmNormalBooking')}
                </button>
              </form>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">Route, Available Ambulances & Fare</h3>
                  {normalPreview.tripRoute && (
                    <div className="text-xs bg-blue-50 border border-blue-200 rounded-xl p-3 flex justify-between">
                      <span>Road Distance: <strong>{normalPreview.tripRoute.distanceKm} km</strong></span>
                      <span>Est. Travel Time: <strong>~{normalPreview.tripRoute.etaMinutes} min</strong></span>
                    </div>
                  )}
                  {normalPreview.fareEstimate && (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between"><span>Base Fare</span><span>₹{normalPreview.fareEstimate.baseFare}</span></div>
                      <div className="flex justify-between"><span>Distance Charge</span><span>₹{normalPreview.fareEstimate.distanceCharge}</span></div>
                      <div className="flex justify-between"><span>Equipment ({normalPreview.fareEstimate.ambulanceType})</span><span>₹{normalPreview.fareEstimate.equipmentCharge}</span></div>
                      <hr />
                      <div className="flex justify-between font-extrabold text-sm text-[#1565C0]">
                        <span>Estimated Fare</span>
                        <span>₹{normalPreview.fareEstimate.totalEstimatedFare}</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <div className="text-xs font-bold text-slate-800">
                      Available {normalForm.preferredAmbulanceType === 'Auto' ? 'ALS / BLS' : normalForm.preferredAmbulanceType} Ambulances ({normalPreview.availableAmbulances.length})
                    </div>
                    {normalPreview.availableAmbulances.length === 0 ? (
                      <p className="text-xs text-amber-700">No ambulances available in this category right now.</p>
                    ) : (
                      normalPreview.availableAmbulances.slice(0, 3).map((a) => (
                        <div key={a.ambulanceId} className="p-2.5 rounded-xl bg-slate-50 border text-xs flex justify-between">
                          <span><strong>{a.registrationNumber}</strong> ({a.type}) — {a.driverName}</span>
                          <span>{a.distanceKm} km</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <AmbulanceMap
                  center={[pickup.lat, pickup.lng]}
                  zoom={12}
                  enableSearch
                  pickupLocation={pickup}
                  pickupAddress={pickupAddress}
                  destinationLocation={{ lat: normalForm.destLat, lng: normalForm.destLng }}
                  destinationAddress={normalForm.destinationAddress}
                  onSelectLocation={handleMapSelectLocation}
                  onDetectLocation={detectGps}
                  detectingGps={detectingGps}
                  gpsError={gpsError}
                  ambulances={normalPreview.availableAmbulances}
                  routeFrom={pickup}
                  routeTo={{ lat: normalForm.destLat, lng: normalForm.destLng }}
                  height="280px"
                />
              </div>
            </div>
          )}

          {/* LIVE TRACKING TAB (Clean Trip Details, NO Target Hospital / Hospital Response clutter on user side) */}
          {activeTab === 'tracking' && (
            <div className="space-y-5">
              {!activeReq ? (
                <EmptyState
                  icon={Navigation}
                  title="No active booking or emergency request"
                  subtitle="Submit an SOS Emergency or Normal Booking to view live ambulance tracking and timeline progress."
                />
              ) : (
                <div className="grid lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#D32F2F]">{activeReq.requestCode}</span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-800">
                            {activeReq.bookingType || 'SOS'} Booking
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${clearTripStatus === 'Trip Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>
                            {clearTripStatus}
                          </span>
                        </div>
                        <h3 className="font-extrabold text-base text-slate-900 mt-1">
                          {activeReq.emergencyType} ({activeReq.priority})
                        </h3>
                        <p className="text-xs text-slate-500">Pickup: {activeReq.pickupAddress}</p>
                        {activeReq.destinationAddress && (
                          <p className="text-xs text-slate-500">Destination: {activeReq.destinationAddress}</p>
                        )}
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
                        {clearTripStatus !== 'Trip Completed' && (
                          <button
                            type="button"
                            onClick={() => openCancelDialog(activeReq._id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 text-red-700 text-xs font-bold border border-red-200"
                          >
                            <XCircle className="w-3.5 h-3.5" /> {t('sos.cancelTrip')}
                          </button>
                        )}
                      </div>
                    </div>

                    {shareUrl && (
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                        <span className="truncate">
                          <strong>Expiring Family Tracking Link (4h):</strong> {shareUrl}
                        </span>
                      </div>
                    )}

                    <AmbulanceMap
                      center={
                        ambCoords
                          ? [ambCoords[1], ambCoords[0]]
                          : pickCoords
                          ? [pickCoords[1], pickCoords[0]]
                          : [22.7196, 75.8577]
                      }
                      zoom={13}
                      pickupLocation={pickCoords ? { lat: pickCoords[1], lng: pickCoords[0] } : null}
                      pickupAddress={activeReq.pickupAddress}
                      destinationLocation={destCoords ? { lat: destCoords[1], lng: destCoords[0] } : null}
                      destinationAddress={activeReq.destinationAddress}
                      ambulances={
                        ambCoords && activeReq.assignedAmbulanceId
                          ? [{ ...activeReq.assignedAmbulanceId, status: 'Busy', location: { coordinates: ambCoords } }]
                          : []
                      }
                      routeFrom={ambCoords ? { lat: ambCoords[1], lng: ambCoords[0] } : null}
                      routeTo={
                        destCoords && activeTrip && ['Patient Onboard', 'Reached Hospital'].includes(activeTrip.currentStatus)
                          ? { lat: destCoords[1], lng: destCoords[0] }
                          : pickCoords
                          ? { lat: pickCoords[1], lng: pickCoords[0] }
                          : null
                      }
                      height="390px"
                    />
                  </div>

                  <div className="space-y-4">
                    {/* Clear Trip Details Card (no Target Hospital / Hospital Response fields on user side) */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 text-xs">
                      <h3 className="font-bold text-sm text-slate-900">Trip & Ambulance Details</h3>
                      <div className="space-y-1.5 text-slate-700">
                        <div><strong>Booking Code:</strong> {activeReq.requestCode}</div>
                        {activeTrip && <div><strong>Trip ID:</strong> {activeTrip.tripCode}</div>}
                        <div><strong>Booking Type:</strong> {activeReq.bookingType || 'SOS'}</div>
                        <div><strong>Trip Status:</strong> <span className="font-bold text-blue-700">{clearTripStatus}</span></div>
                        <div><strong>Pickup:</strong> {activeReq.pickupAddress}</div>
                        {activeReq.destinationAddress && <div><strong>Destination:</strong> {activeReq.destinationAddress}</div>}
                        {activeReq.scheduledFor && (
                          <div><strong>Scheduled For:</strong> {new Date(activeReq.scheduledFor).toLocaleString()}</div>
                        )}
                        <div><strong>Estimated Fare:</strong> ₹{activeTrip?.finalFareBreakdown?.totalAmount ?? activeReq.estimatedFareBreakdown?.totalEstimatedFare ?? 0}</div>
                      </div>

                      {activeReq.assignedDriverId ? (
                        <div className="pt-2 border-t border-slate-100 space-y-1.5 text-slate-700">
                          <div><strong>Ambulance:</strong> {activeReq.assignedAmbulanceId?.registrationNumber} ({activeReq.assignedAmbulanceId?.type})</div>
                          <div><strong>Driver:</strong> {activeReq.assignedDriverId?.fullName} ({activeReq.assignedDriverId?.ratingAverage?.toFixed(1) || 'New'}★)</div>
                          <div className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {activeReq.assignedDriverId?.phone}</div>
                          <div className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> ETA: ~{activeTrip?.estimatedEtaMinutes ?? 6} min</div>
                        </div>
                      ) : (
                        <p className="text-amber-700 font-semibold pt-2 border-t border-slate-100">
                          {activeReq.status === 'Awaiting Driver'
                            ? 'Waiting for an eligible driver to accept...'
                            : `Current Status: ${activeReq.status}`}
                        </p>
                      )}
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-5">
                      <h3 className="font-bold text-sm text-slate-900 mb-3">{t('timeline.title')}</h3>
                      <StatusTimeline
                        currentStatus={clearTripStatus}
                        logs={activeData.timeline}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* NEAREST HOSPITALS TAB (Strict 20 km radius from patient pickup) */}
          {activeTab === 'hospitals' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-extrabold text-lg text-slate-900">Nearest Hospitals Within 20 km of Pickup</h2>
                  <p className="text-xs text-slate-500">
                    {(activeData.hospitalSearchSummary || previewData.hospitalSearchSummary)?.message ||
                      'Calculated from your selected pickup location via OSRM road distance and sorted nearest to farthest.'}
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
                  Pickup: {pickup.lat.toFixed(4)}, {pickup.lng.toFixed(4)}
                </span>
              </div>

              {(activeData.hospitalRecommendations?.length ? activeData.hospitalRecommendations : previewData.recommendedHospitals).length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="No suitable nearby hospital found within 20 km"
                  subtitle="For immediate life-threatening emergencies, please call 112 or 108."
                />
              ) : (
                <div className="grid md:grid-cols-2 gap-4">
                  {(activeData.hospitalRecommendations?.length ? activeData.hospitalRecommendations : previewData.recommendedHospitals).map((rec) => (
                    <div key={rec.hospital._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap gap-1.5">
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
                              {rec.hospital.category}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                rec.facilityVerificationStatus === 'Verified by Admin'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {rec.facilityVerificationStatus === 'Verified by Admin'
                                ? 'Facilities Verified'
                                : `Registered • Facilities ${rec.facilityVerificationStatus}`}
                            </span>
                          </div>
                          <h3 className="font-bold text-base text-slate-900 mt-1.5">{rec.hospital.hospitalName}</h3>
                          <p className="text-xs text-slate-500">{rec.hospital.address}</p>
                        </div>
                        <div className="text-right text-xs shrink-0">
                          <div className="font-extrabold text-[#D32F2F]">{rec.distanceKm} km</div>
                          <div className="text-slate-500">~{rec.etaMinutes} min</div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                        <div>{rec.recommendationReason}</div>
                        <div className="flex flex-wrap gap-3 pt-1">
                          <span>ED Status: <strong>{rec.edOpen ? 'Open' : 'Closed'}</strong></span>
                          <span>ER Beds: <strong>{rec.facility?.emergencyBeds?.available ?? 0}</strong></span>
                          <span>ICU Beds: <strong>{rec.facility?.icuBeds?.available ?? 0}</strong></span>
                          <span>Rating: <strong>{rec.hospital.ratingAverage?.toFixed(1) || '4.5'}★</strong></span>
                        </div>
                      </div>

                      <div className={`text-[11px] px-3 py-1.5 rounded-lg flex items-center justify-between ${rec.isStale ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800'}`}>
                        <span>
                          {rec.isStale ? '⚠ Facility update >6h old' : 'Recently updated'} — {rec.updatedByStaffName}
                        </span>
                        <span>{new Date(rec.lastUpdatedAt).toLocaleString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* HISTORY & INVOICES TAB */}
          {activeTab === 'history' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">Booking & Trip History</h2>
                {historyData.requests.length === 0 ? (
                  <EmptyState title="No bookings yet" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 uppercase">
                        <tr>
                          <th className="p-3">Request / Type</th>
                          <th className="p-3">Route</th>
                          <th className="p-3">Driver & Ambulance</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Est. Fare</th>
                          <th className="p-3">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {historyData.requests.map((rq) => {
                          const linkedTrip = historyData.trips.find((tr) => String(tr.requestId?._id || tr.requestId) === String(rq._id));
                          const displayStatus = linkedTrip?.currentStatus === 'Trip Completed'
                            ? 'Trip Completed'
                            : linkedTrip?.currentStatus || rq.status;
                          return (
                            <tr key={rq._id}>
                              <td className="p-3 font-bold">
                                {rq.requestCode}
                                <span className={`ml-1.5 px-1.5 py-0.5 rounded text-[10px] ${rq.bookingType === 'Normal' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}`}>
                                  {rq.bookingType || 'SOS'}
                                </span>
                                <div className="text-[10px] text-slate-400 font-normal">{new Date(rq.createdAt).toLocaleString()}</div>
                              </td>
                              <td className="p-3 max-w-[220px]">
                                <div className="truncate">{rq.pickupAddress}</div>
                                {rq.destinationAddress && <div className="text-slate-500 truncate">→ {rq.destinationAddress}</div>}
                              </td>
                              <td className="p-3">
                                {rq.assignedDriverId
                                  ? `${rq.assignedDriverId.fullName} • ${rq.assignedAmbulanceId?.registrationNumber || ''}`
                                  : 'Unassigned'}
                              </td>
                              <td className="p-3">
                                <span className={`px-2 py-0.5 rounded-full font-semibold ${displayStatus === 'Trip Completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-800'}`}>
                                  {displayStatus}
                                </span>
                              </td>
                              <td className="p-3 font-bold">₹{linkedTrip?.finalFareBreakdown?.totalAmount ?? rq.estimatedFareBreakdown?.totalEstimatedFare ?? 0}</td>
                              <td className="p-3">
                                {linkedTrip?.currentStatus === 'Trip Completed' && !linkedTrip.hasRated && (
                                  <button
                                    type="button"
                                    onClick={() => setRatingModal({ open: true, trip: linkedTrip, driverRating: 5, ambulanceRating: 5, hospitalRating: 5, comment: '' })}
                                    className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold hover:bg-amber-200"
                                  >
                                    Rate Trip
                                  </button>
                                )}
                                {linkedTrip?.hasRated && <span className="text-emerald-700 font-semibold">Rated ✓</span>}
                                {!['Completed', 'Cancelled'].includes(rq.status) && displayStatus !== 'Trip Completed' && (
                                  <button
                                    type="button"
                                    onClick={() => openCancelDialog(rq._id)}
                                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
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
                          <div className="text-slate-500">{inv.type} • {String(inv.status || '').replace(' (Demo)', '')}</div>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Profile Picture URL</label>
                  <input type="text" value={profileForm.profilePicture} onChange={(e) => setProfileForm((p) => ({ ...p, profilePicture: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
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
                <div className="sm:col-span-2 lg:col-span-3">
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
                onVerifyExisting={runAadhaarVerification}
                saving={savingProfile}
              />

              <button type="submit" disabled={savingProfile} className="px-6 py-2.5 rounded-xl bg-[#D32F2F] text-white text-sm font-bold">
                {savingProfile ? t('common.loading') : t('common.save')}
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
                <EmptyState title={t('common.noData')} />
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

      <ConfirmModal
        open={cancelModal.open}
        danger
        title="Confirm Request Cancellation"
        message={cancelModal.preview?.notice || 'Are you sure you want to cancel this booking?'}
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
                {t('common.cancel')}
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
