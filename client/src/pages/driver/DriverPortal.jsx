import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Siren,
  Navigation,
  Ambulance,
  History,
  User,
  Bell,
  Power,
  CheckCircle2,
  XCircle,
  Volume2,
  AlertTriangle,
  Crosshair,
  MapPin,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../i18n/LanguageContext';
import DashboardLayout from '../../components/layout/DashboardLayout';
import AmbulanceMap from '../../components/map/AmbulanceMap';
import StatusTimeline from '../../components/common/StatusTimeline';
import AadhaarSection from '../../components/common/AadhaarSection';
import EmptyState from '../../components/common/EmptyState';
import { playEmergencyAlertSound } from '../../utils/audioAlert';

const TRIP_STEPS = [
  'Driver Accepted',
  'Ambulance On the Way',
  'Driver Reached Pickup Location',
  'Patient Onboard',
  'Reached Hospital',
  'Trip Completed',
];

export default function DriverPortal() {
  const { setAccount } = useAuth();
  const { socket } = useSocket();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [dash, setDash] = useState({ driver: null, ambulance: null, incomingRequests: [], activeTrip: null, timeline: [] });
  const [historyData, setHistoryData] = useState({ trips: [], ratings: [], warnings: [], rejectedRequests: [], summary: {} });
  const [notifications, setNotifications] = useState([]);

  // Driver GPS & manual fallback state
  const [gpsError, setGpsError] = useState('');
  const [detectingGps, setDetectingGps] = useState(false);

  // Incoming popup + countdown
  const [incomingPopup, setIncomingPopup] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Forms (NO driver profile photo fields)
  const [ambForm, setAmbForm] = useState({
    registrationNumber: '',
    type: 'BLS',
    modelName: '',
    equipment: {
      oxygenCylinder: true,
      defibrillator: false,
      stretcher: true,
      ventilator: false,
      firstAid: true,
      otherEquipment: [],
    },
  });
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '', address: '' });
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarConsent, setAadhaarConsent] = useState(false);
  const [aadhaarDemoAction, setAadhaarDemoAction] = useState('verify');

  const navItems = [
    { key: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { key: 'incoming', label: t('nav.incomingRequests'), icon: Siren },
    { key: 'navigation', label: t('nav.activeNavigation'), icon: Navigation },
    { key: 'ambulance', label: t('nav.ambulanceManage'), icon: Ambulance },
    { key: 'history', label: t('nav.earningsHistory'), icon: History },
    { key: 'profile', label: t('nav.profile'), icon: User },
    { key: 'notifications', label: t('nav.notifications'), icon: Bell },
  ];

  const loadDashboard = async () => {
    try {
      const { data } = await api.get('/driver/dashboard');
      setDash(data);
      setAccount((prev) => ({ ...prev, ...data.driver, profilePicture: '' }));
      setProfileForm({
        fullName: data.driver?.fullName || '',
        phone: data.driver?.phone || '',
        address: data.driver?.address || '',
      });
      if (data.ambulance) {
        setAmbForm({
          registrationNumber: data.ambulance.registrationNumber || '',
          type: data.ambulance.type || 'BLS',
          modelName: data.ambulance.modelName || '',
          equipment: data.ambulance.equipment || {
            oxygenCylinder: true,
            defibrillator: false,
            stretcher: true,
            ventilator: false,
            firstAid: true,
            otherEquipment: [],
          },
        });
      }
      if (data.incomingRequests?.[0] && !incomingPopup) {
        const req = data.incomingRequests[0];
        const rem = req.driverOfferExpiresAt
          ? Math.max(10, Math.round((new Date(req.driverOfferExpiresAt).getTime() - Date.now()) / 1000))
          : 45;
        setIncomingPopup({ request: req, distanceKm: req.distanceKm, etaMinutes: req.etaMinutes });
        setSecondsLeft(rem);
      }
    } catch {
      // ignore
    }
  };

  const loadHistory = async () => {
    try {
      const { data } = await api.get('/driver/history');
      setHistoryData(data);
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

  useEffect(() => {
    Promise.all([loadDashboard(), loadHistory(), loadNotifications()]).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onIncoming = (payload) => {
      playEmergencyAlertSound();
      addToast(`NEW ${payload.request?.bookingType === 'Normal' ? 'BOOKING' : payload.request?.priority || 'SOS'} REQUEST!`, 'warning');
      setIncomingPopup(payload);
      setSecondsLeft(payload.countdownSeconds || 45);
      loadDashboard();
    };
    const onCancelled = () => {
      addToast('Request was cancelled by the requester.', 'info');
      setIncomingPopup(null);
      loadDashboard();
    };
    const onRequestTaken = (payload) => {
      addToast(`Request ${payload.requestCode || ''} was assigned to another driver.`, 'info');
      setIncomingPopup((prev) =>
        prev?.request && String(prev.request._id) === String(payload.requestId) ? null : prev
      );
      loadDashboard();
    };
    const onLocation = (payload) => {
      setDash((prev) =>
        prev.activeTrip && String(prev.activeTrip._id) === String(payload.tripId)
          ? { ...prev, activeTrip: { ...prev.activeTrip, currentAmbulanceLocation: payload.location, estimatedEtaMinutes: payload.etaMinutes } }
          : prev
      );
    };
    const onStatusUpdate = (payload) => {
      if (payload?.status) {
        addToast(t(`timeline.${payload.status}`, { defaultValue: payload.status }), 'info');
      }
      loadDashboard();
      loadHistory();
    };
    const onReconnect = () => {
      loadDashboard();
      loadHistory();
    };
    socket.on('driver:incoming_request', onIncoming);
    socket.on('trip:cancelled', onCancelled);
    socket.on('driver:request_taken', onRequestTaken);
    socket.on('trip:location_update', onLocation);
    socket.on('trip:status_update', onStatusUpdate);
    socket.on('connect', onReconnect);
    return () => {
      socket.off('driver:incoming_request', onIncoming);
      socket.off('trip:cancelled', onCancelled);
      socket.off('driver:request_taken', onRequestTaken);
      socket.off('trip:location_update', onLocation);
      socket.off('trip:status_update', onStatusUpdate);
      socket.off('connect', onReconnect);
    };
  }, [socket]);

  useEffect(() => {
    if (!incomingPopup || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [incomingPopup, secondsLeft]);

  const toggleAvailability = async () => {
    try {
      const isOnline = dash.driver?.availabilityStatus === 'Available';
      const { data } = await api.patch('/driver/availability', { online: !isOnline });
      addToast(data.message, 'success');
      await loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const respondToRequest = async (requestId, accept) => {
    try {
      const url = accept ? `/driver/requests/${requestId}/accept` : `/driver/requests/${requestId}/reject`;
      const { data } = await api.post(url);
      addToast(data.message, accept ? 'success' : 'info');
      setIncomingPopup(null);
      await loadDashboard();
      await loadHistory();
      if (accept) setActiveTab('navigation');
    } catch (err) {
      addToast(err.message, 'error');
      setIncomingPopup(null);
      loadDashboard();
    }
  };

  const updateTripStatus = async (status) => {
    if (!dash.activeTrip) return;
    try {
      const { data } = await api.post(`/driver/trips/${dash.activeTrip._id}/status`, { status });
      addToast(data.message, 'success');
      await loadDashboard();
      await loadHistory();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const pushManualOrBrowserGps = async (manualCoords = null) => {
    setGpsError('');
    if (manualCoords) {
      try {
        await api.post('/driver/location', { lat: manualCoords.lat, lng: manualCoords.lng, isSimulatedDemo: false });
        addToast('Driver location updated manually on map.', 'success');
        loadDashboard();
      } catch (err) {
        addToast(err.message, 'error');
      }
      return;
    }

    if (!navigator.geolocation) {
      const msg = 'Browser Geolocation unavailable. Click anywhere on the map to update your position manually.';
      setGpsError(msg);
      addToast(msg, 'warning');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api.post('/driver/location', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            isSimulatedDemo: false,
          });
          addToast('Live GPS coordinates updated!', 'success');
          loadDashboard();
        } catch (err) {
          addToast(err.message, 'error');
        } finally {
          setDetectingGps(false);
        }
      },
      (err) => {
        setDetectingGps(false);
        const msg =
          err.code === 1
            ? 'GPS permission denied. Allow browser location access or click on the map to set your fallback position.'
            : 'GPS unavailable right now. Click on the map to set your position manually.';
        setGpsError(msg);
        addToast(msg, 'warning');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const saveAmbulance = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/driver/ambulance', ambForm);
      addToast(data.message, 'success');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/driver/profile', profileForm);
      addToast('Driver profile updated.', 'success');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const driver = dash.driver;
  const amb = dash.ambulance;
  const activeTrip = dash.activeTrip;
  const firstIncoming = dash.incomingRequests?.[0] || null;
  const isApproved = driver?.verificationStatus === 'Approved';
  const currentStepIdx = activeTrip ? TRIP_STEPS.indexOf(activeTrip.currentStatus) : -1;

  const ambCoords = activeTrip?.currentAmbulanceLocation?.coordinates || amb?.location?.coordinates;
  const pickCoords = activeTrip?.pickupLocation?.coordinates || firstIncoming?.pickupLocation?.coordinates;
  const hospCoords = activeTrip?.hospitalLocation?.coordinates;

  const driverPoint = ambCoords ? { lat: ambCoords[1], lng: ambCoords[0] } : { lat: 22.7196, lng: 75.8577 };
  const pickupPoint = pickCoords ? { lat: pickCoords[1], lng: pickCoords[0] } : null;
  const hospitalPoint = hospCoords ? { lat: hospCoords[1], lng: hospCoords[0] } : null;

  const isHeadingToHospital =
    activeTrip && ['Driver Reached Pickup Location', 'Patient Onboard', 'Reached Hospital'].includes(activeTrip.currentStatus);

  return (
    <DashboardLayout role="driver" navItems={navItems} activeTab={activeTab} setActiveTab={setActiveTab}>
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>
      ) : (
        <div className="space-y-6">
          {!isApproved && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Document Verification Status: {driver?.verificationStatus}</div>
                <p className="text-xs mt-0.5">
                  Admin must verify your driving licence ({driver?.drivingLicenceNumber}) and vehicle RC before you can go Online or accept requests.
                </p>
              </div>
            </div>
          )}

          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-blue-200 p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('driver.dutyStatus')}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        driver?.availabilityStatus === 'Available'
                          ? 'bg-emerald-100 text-emerald-800'
                          : driver?.availabilityStatus === 'Busy'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {driver?.availabilityStatus}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900">{driver?.fullName}</h2>
                  <p className="text-xs text-slate-500">
                    Ambulance: {amb ? `${amb.registrationNumber} (${amb.type})` : 'Not assigned'} • Rating: {driver?.ratingAverage?.toFixed(1) || 'New'}★
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => pushManualOrBrowserGps()}
                    disabled={detectingGps}
                    className="px-3.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#1565C0] border border-blue-200 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Crosshair className="w-4 h-4" /> {detectingGps ? t('map.detecting') : t('driver.pushGps')}
                  </button>
                  <button
                    type="button"
                    onClick={playEmergencyAlertSound}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Volume2 className="w-4 h-4" /> Alert Tone
                  </button>
                  <button
                    type="button"
                    disabled={!isApproved || driver?.availabilityStatus === 'Busy'}
                    onClick={toggleAvailability}
                    className={`px-6 py-3.5 rounded-2xl font-extrabold text-sm text-white shadow-md inline-flex items-center gap-2 disabled:opacity-50 ${
                      driver?.availabilityStatus === 'Available'
                        ? 'bg-slate-700 hover:bg-slate-800'
                        : 'bg-[#1565C0] hover:bg-blue-800'
                    }`}
                  >
                    <Power className="w-5 h-5" />
                    {driver?.availabilityStatus === 'Available' ? t('driver.goOffline') : t('driver.goOnline')}
                  </button>
                </div>
              </div>

              {gpsError && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                  {gpsError}
                </div>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">Completed Trips</div>
                  <div className="text-2xl font-extrabold text-[#1565C0] mt-1">{driver?.completedTrips ?? 0}</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">Total Earnings</div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-1">₹{driver?.totalEarnings ?? 0}</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">Average Rating</div>
                  <div className="text-2xl font-extrabold text-amber-600 mt-1">{driver?.ratingAverage?.toFixed(1) || '0.0'}★</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">Warnings / Fines</div>
                  <div className="text-2xl font-extrabold text-red-600 mt-1">
                    {driver?.warningsCount ?? 0} / ₹{driver?.finesTotal ?? 0}
                  </div>
                </div>
              </div>

              {/* Driver Map + Incoming Requests */}
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#1565C0]" /> {t('driver.pickupNavigation')}
                    </h3>
                    <span className="text-[11px] text-slate-500">Click map to adjust manual fallback GPS</span>
                  </div>
                  <AmbulanceMap
                    center={[driverPoint.lat, driverPoint.lng]}
                    zoom={12}
                    pickupLocation={pickupPoint}
                    pickupAddress={activeTrip?.requestId?.pickupAddress || firstIncoming?.pickupAddress || ''}
                    ambulances={amb ? [{ ...amb, location: { coordinates: [driverPoint.lng, driverPoint.lat] } }] : []}
                    hospitals={activeTrip?.hospitalId ? [activeTrip.hospitalId] : []}
                    routeFrom={driverPoint}
                    routeTo={isHeadingToHospital && hospitalPoint ? hospitalPoint : pickupPoint}
                    onSelectLocation={(coords) => pushManualOrBrowserGps(coords)}
                    height="330px"
                  />
                </div>

                <div className="space-y-4">
                  {activeTrip ? (
                    <div className="bg-white rounded-2xl border border-blue-200 p-5 space-y-3">
                      <div className="text-xs font-bold text-[#1565C0]">ACTIVE TRIP ({activeTrip.tripCode})</div>
                      <div className="font-bold text-slate-900">
                        Status: {activeTrip.currentStatus} • Patient: {activeTrip.requestId?.patientName}
                      </div>
                      <div className="text-xs text-slate-600">Pickup: {activeTrip.requestId?.pickupAddress}</div>
                      {activeTrip.hospitalId && (
                        <div className="text-xs text-teal-800 font-semibold">
                          Assigned Hospital: {activeTrip.hospitalId.hospitalName}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('navigation')}
                        className="px-4 py-2.5 rounded-xl bg-[#1565C0] text-white text-xs font-bold"
                      >
                        Open Trip Navigation & Controls
                      </button>
                    </div>
                  ) : (
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                      <h3 className="font-bold text-sm text-slate-900">
                        Incoming Requests ({dash.incomingRequests.length})
                      </h3>
                      {dash.incomingRequests.length === 0 ? (
                        <EmptyState title="No pending requests" subtitle="Stay Online and Available to receive SOS or Normal Booking requests matching your ambulance category." />
                      ) : (
                        dash.incomingRequests.map((req) => (
                          <div key={req._id} className="p-4 rounded-xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
                            <div className="text-xs space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-extrabold text-sm text-slate-900">
                                  {req.requestCode} — {req.emergencyType}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                                  {req.preferredAmbulanceType === 'Auto' ? 'Any Category' : `${req.preferredAmbulanceType} Required`}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold">
                                  {req.bookingType === 'Normal' ? 'Normal Booking' : req.priority}
                                </span>
                              </div>
                              <div>Patient: {req.patientName} ({req.patientPhone})</div>
                              <div>Pickup: {req.pickupAddress}</div>
                              <div>
                                Road Distance: <strong>{req.distanceKm ?? '-'} km</strong> (~{req.etaMinutes ?? '-'} min) •{' '}
                                {new Date(req.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <button onClick={() => respondToRequest(req._id, false)} className="px-4 py-2 rounded-xl bg-white border border-red-300 text-red-700 text-xs font-bold">
                                {t('driver.rejectRequest')}
                              </button>
                              <button onClick={() => respondToRequest(req._id, true)} className="px-4 py-2 rounded-xl bg-[#1565C0] text-white text-xs font-bold">
                                {t('driver.acceptRequest')}
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* INCOMING REQUESTS TAB */}
          {activeTab === 'incoming' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h2 className="font-extrabold text-lg text-slate-900">{t('nav.incomingRequests')}</h2>
              {dash.incomingRequests.length === 0 ? (
                <EmptyState title={t('driver.noIncoming')} />
              ) : (
                <div className="space-y-3">
                  {dash.incomingRequests.map((req) => (
                    <div key={req._id} className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap gap-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold">{req.priority}</span>
                          <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                            {req.preferredAmbulanceType === 'Auto' ? 'ALS / BLS Eligible' : `${req.preferredAmbulanceType} Required`}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 font-bold">
                            {req.bookingType || 'SOS'}
                          </span>
                        </div>
                        <h3 className="font-extrabold text-base text-slate-900">{req.emergencyType} — {req.requestCode}</h3>
                        <div><strong>Patient:</strong> {req.patientName} ({req.patientPhone})</div>
                        <div><strong>Pickup:</strong> {req.pickupAddress}</div>
                        {req.destinationAddress && <div><strong>Destination:</strong> {req.destinationAddress}</div>}
                        <div><strong>Distance & ETA:</strong> {req.distanceKm ?? '-'} km (~{req.etaMinutes ?? '-'} min)</div>
                        <div><strong>Estimated Fare:</strong> ₹{req.estimatedFareBreakdown?.totalEstimatedFare ?? 0}</div>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => respondToRequest(req._id, false)} className="px-4 py-2.5 rounded-xl border border-red-300 bg-white text-red-700 text-xs font-bold">
                          {t('driver.rejectRequest')}
                        </button>
                        <button onClick={() => respondToRequest(req._id, true)} className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                          {t('driver.acceptRequest')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* NAVIGATION & ONE-TAP TRIP CONTROLS TAB */}
          {activeTab === 'navigation' && (
            <div className="space-y-5">
              {!activeTrip ? (
                <EmptyState icon={Navigation} title={t('driver.noActiveTrip')} subtitle={t('driver.noActiveTripSub')} />
              ) : (
                <div className="grid lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-[#1565C0]">{activeTrip.tripCode}</span>
                        <h3 className="font-extrabold text-base text-slate-900">
                          {activeTrip.requestId?.emergencyType} ({activeTrip.requestId?.priority})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Patient: {activeTrip.requestId?.patientName} • {activeTrip.requestId?.patientPhone}
                        </p>
                        <p className="text-xs text-slate-700 mt-0.5">
                          <strong>Pickup Address:</strong> {activeTrip.requestId?.pickupAddress}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => pushManualOrBrowserGps()}
                        disabled={detectingGps}
                        className="px-3.5 py-2 rounded-xl bg-blue-50 text-[#1565C0] border border-blue-200 text-xs font-bold"
                      >
                        {detectingGps ? t('map.detecting') : t('driver.pushGps')}
                      </button>
                    </div>

                    <AmbulanceMap
                      center={[driverPoint.lat, driverPoint.lng]}
                      zoom={13}
                      pickupLocation={pickupPoint}
                      pickupAddress={activeTrip.requestId?.pickupAddress}
                      ambulances={amb ? [{ ...amb, status: 'Busy', location: { coordinates: [driverPoint.lng, driverPoint.lat] } }] : []}
                      hospitals={activeTrip.hospitalId ? [activeTrip.hospitalId] : []}
                      routeFrom={driverPoint}
                      routeTo={isHeadingToHospital && hospitalPoint ? hospitalPoint : pickupPoint}
                      onSelectLocation={(coords) => pushManualOrBrowserGps(coords)}
                      height="390px"
                    />
                  </div>

                  <div className="space-y-4">
                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                      <h3 className="font-bold text-sm text-slate-900">{t('driver.oneTapControls')}</h3>
                      <p className="text-[11px] text-slate-500">{t('driver.autoSyncNote')}</p>
                      <div className="grid grid-cols-1 gap-2">
                        {TRIP_STEPS.map((step, idx) => {
                          const completed = idx <= currentStepIdx;
                          const isNext = idx === currentStepIdx + 1;
                          return (
                            <button
                              key={step}
                              type="button"
                              disabled={completed || idx > currentStepIdx + 1}
                              onClick={() => updateTripStatus(step)}
                              className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold text-left flex items-center justify-between transition ${
                                completed
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : isNext
                                  ? 'bg-[#1565C0] hover:bg-blue-800 text-white shadow-sm'
                                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              <span>{idx + 1}. {t(`timeline.${step}`, { defaultValue: step })}</span>
                              {completed && <CheckCircle2 className="w-4 h-4" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-5 text-xs space-y-1.5">
                      <div className="font-bold text-sm text-slate-900">{t('driver.destHospital')}</div>
                      <div><strong>{activeTrip.hospitalId?.hospitalName || 'Auto-assigned upon reaching pickup'}</strong></div>
                      {activeTrip.hospitalId?.address && <div>{activeTrip.hospitalId.address}</div>}
                      <div>Hospital Decision: <strong>{activeTrip.hospitalDecision}</strong></div>
                      <div className="pt-2">
                        <StatusTimeline currentStatus={activeTrip.currentStatus} logs={dash.timeline} />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* AMBULANCE & EQUIPMENT MANAGEMENT TAB */}
          {activeTab === 'ambulance' && (
            <form onSubmit={saveAmbulance} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 max-w-2xl">
              <h2 className="font-extrabold text-lg text-slate-900">Ambulance & Medical Equipment</h2>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Registration Number</label>
                  <input type="text" required value={ambForm.registrationNumber} onChange={(e) => setAmbForm((a) => ({ ...a, registrationNumber: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category (BLS/ALS)</label>
                  <select value={ambForm.type} onChange={(e) => setAmbForm((a) => ({ ...a, type: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm">
                    <option value="BLS">BLS</option>
                    <option value="ALS">ALS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Model</label>
                  <input type="text" required value={ambForm.modelName} onChange={(e) => setAmbForm((a) => ({ ...a, modelName: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                <div className="font-bold text-xs text-slate-800">Available Medical Equipment Checklist</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  {[
                    ['oxygenCylinder', 'Oxygen Cylinder'],
                    ['defibrillator', 'Defibrillator'],
                    ['stretcher', 'Stretcher'],
                    ['ventilator', 'Ventilator'],
                    ['firstAid', 'First-Aid Kit'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(ambForm.equipment?.[key])}
                        onChange={(e) =>
                          setAmbForm((a) => ({
                            ...a,
                            equipment: { ...a.equipment, [key]: e.target.checked },
                          }))
                        }
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#1565C0] text-white text-sm font-bold">
                Save Ambulance Details
              </button>
            </form>
          )}

          {/* HISTORY, EARNINGS, REVIEWS & WARNINGS TAB */}
          {activeTab === 'history' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-slate-900">Trip History & Earnings</h2>
                {historyData.trips.length === 0 ? (
                  <EmptyState title="No trips completed yet" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 uppercase text-slate-600">
                        <tr>
                          <th className="p-3">Trip</th>
                          <th className="p-3">Emergency</th>
                          <th className="p-3">Hospital</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Fare</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {historyData.trips.map((tr) => (
                          <tr key={tr._id}>
                            <td className="p-3 font-bold">{tr.tripCode}</td>
                            <td className="p-3">{tr.requestId?.emergencyType} ({tr.requestId?.priority})</td>
                            <td className="p-3">{tr.hospitalId?.hospitalName || '-'}</td>
                            <td className="p-3">{tr.currentStatus}</td>
                            <td className="p-3 font-bold text-emerald-700">₹{tr.finalFareBreakdown?.totalAmount ?? 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">User Ratings & Reviews</h3>
                  {historyData.ratings.length === 0 ? (
                    <EmptyState title="No reviews yet" />
                  ) : (
                    historyData.ratings.map((r) => (
                      <div key={r._id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>{r.userId?.fullName || 'Patient'}</span>
                          <span className="text-amber-600">{r.driverRating}★</span>
                        </div>
                        <p className="text-slate-600">{r.comment || 'No comment'}</p>
                      </div>
                    ))
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">Warnings, Fines & Declined Requests</h3>
                  {historyData.warnings.map((w) => (
                    <div key={w._id} className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs">
                      <div className="font-bold text-red-800">{w.severity} {w.fineAmount > 0 ? `(₹${w.fineAmount})` : ''}</div>
                      <p className="text-red-700">{w.reason}</p>
                    </div>
                  ))}
                  {historyData.rejectedRequests.map((rq) => (
                    <div key={rq._id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                      Declined: <strong>{rq.requestCode}</strong> ({rq.emergencyType})
                    </div>
                  ))}
                  {historyData.warnings.length === 0 && historyData.rejectedRequests.length === 0 && (
                    <EmptyState title="Clean record — no warnings or rejections" />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DRIVER PROFILE TAB */}
          {activeTab === 'profile' && (
            <form onSubmit={saveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 max-w-2xl">
              <div>
                <h2 className="font-extrabold text-lg text-slate-900">{t('profile.driverTitle')}</h2>
                <p className="text-xs text-slate-500">{t('profile.driverSub')}</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border"><strong>{t('profile.dlNumber')}:</strong> {driver?.drivingLicenceNumber}</div>
                <div className="p-3 rounded-xl bg-slate-50 border"><strong>{t('profile.verification')}:</strong> {t(`status.${(driver?.verificationStatus || 'pending').toLowerCase()}`, { defaultValue: driver?.verificationStatus })}</div>
                <div className="p-3 rounded-xl bg-slate-50 border"><strong>{t('profile.age')}:</strong> {driver?.age || '-'}</div>
                <div className="p-3 rounded-xl bg-slate-50 border"><strong>{t('profile.email')}:</strong> {driver?.email}</div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('profile.fullName')}</label>
                  <input type="text" value={profileForm.fullName} onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('profile.phone')}</label>
                  <input type="text" value={profileForm.phone} onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">{t('profile.address')}</label>
                  <input type="text" value={profileForm.address} onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
              </div>

              <AadhaarSection
                aadhaarNumber={aadhaarNumber}
                setAadhaarNumber={setAadhaarNumber}
                consentGiven={aadhaarConsent}
                setConsentGiven={setAadhaarConsent}
                demoAction={aadhaarDemoAction}
                setDemoAction={setAadhaarDemoAction}
                existingAadhaar={driver?.aadhaar}
                onVerifyExisting={async () => {
                  try {
                    await api.post('/auth/aadhaar-demo-verify', { aadhaarNumber, consentGiven: aadhaarConsent, demoVerifyAction: aadhaarDemoAction });
                    addToast('Aadhaar verification status updated.', 'success');
                    loadDashboard();
                  } catch (err) {
                    addToast(err.message, 'error');
                  }
                }}
              />

              <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#1565C0] text-white text-sm font-bold">
                {t('common.save')}
              </button>
            </form>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="font-extrabold text-lg text-slate-900">{t('nav.notifications')}</h2>
              {notifications.length === 0 ? (
                <EmptyState title={t('common.noData')} />
              ) : (
                notifications.map((n) => (
                  <div key={n._id} className="p-3.5 rounded-xl border border-slate-200 text-xs">
                    <div className="font-bold">{n.title}</div>
                    <p className="text-slate-600 mt-0.5">{n.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Audible Incoming Request Popup Alert with Countdown & Category Badge */}
      {incomingPopup && (
        <div className="fixed inset-0 z-[9995] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border-4 border-[#1565C0] shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#1565C0] font-extrabold">
                <Siren className="w-6 h-6 animate-bounce" />
                <span>
                  {incomingPopup.request?.bookingType === 'Normal' ? 'NEW NORMAL BOOKING' : 'INCOMING SOS DISPATCH'}
                </span>
              </div>
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-700 font-extrabold text-xs">
                {secondsLeft}s
              </span>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-xs space-y-1.5">
              <div className="flex flex-wrap gap-1.5 pb-1">
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                  {incomingPopup.request?.preferredAmbulanceType === 'Auto'
                    ? 'Category: Any (ALS/BLS)'
                    : `Category: ${incomingPopup.request?.preferredAmbulanceType} Required`}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold">
                  {incomingPopup.request?.priority}
                </span>
              </div>
              <div className="font-extrabold text-sm text-slate-900">
                {incomingPopup.request?.emergencyType} — {incomingPopup.request?.requestCode}
              </div>
              <div><strong>Patient:</strong> {incomingPopup.request?.patientName} ({incomingPopup.request?.patientPhone})</div>
              <div><strong>Pickup:</strong> {incomingPopup.request?.pickupAddress}</div>
              {incomingPopup.request?.destinationAddress && (
                <div><strong>Destination:</strong> {incomingPopup.request?.destinationAddress}</div>
              )}
              {incomingPopup.distanceKm !== undefined && (
                <div><strong>Distance from you:</strong> {incomingPopup.distanceKm} km (~{incomingPopup.etaMinutes} min ETA)</div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => respondToRequest(incomingPopup.request._id, false)}
                className="py-3 rounded-xl border border-red-300 text-red-700 font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-4 h-4" /> {t('driver.rejectRequest')}
              </button>
              <button
                type="button"
                onClick={() => respondToRequest(incomingPopup.request._id, true)}
                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> {t('driver.acceptRequest')}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
