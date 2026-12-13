import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Map,
  Users,
  Ambulance,
  Building2,
  ShieldAlert,
  IndianRupee,
  FileBarChart,
  Megaphone,
  Bell,
  User,
  Download,
  FileText,
  CheckCircle2,
  XCircle,
  ClipboardList,
  Plus,
  Pencil,
  Trash2,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../i18n/LanguageContext';
import DashboardLayout from '../../components/layout/DashboardLayout';
import AmbulanceMap from '../../components/map/AmbulanceMap';
import EmptyState from '../../components/common/EmptyState';
import ConfirmModal from '../../components/common/ConfirmModal';
import { exportTripsPdfReport } from '../../utils/pdfReport';

const CHART_COLORS = ['#3949AB', '#1565C0', '#00897B', '#D32F2F', '#F9A825'];

export default function AdminPortal() {
  const { account } = useAuth();
  const { socket } = useSocket();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(true);

  const [dash, setDash] = useState({ stats: {}, charts: {} });
  const [monitor, setMonitor] = useState({ ambulances: [], activeRequests: [], activeTrips: [], hospitals: [] });
  const [users, setUsers] = useState([]);
  const [driversData, setDriversData] = useState({ drivers: [], ambulances: [] });
  const [hospitals, setHospitals] = useState([]);
  const [recordsData, setRecordsData] = useState({ requests: [], trips: [], notifications: [] });
  const [complaintsData, setComplaintsData] = useState({ complaints: [], flaggedRequests: [], reportedRatings: [], warnings: [] });
  const [fareConfig, setFareConfig] = useState({});
  const [reports, setReports] = useState({ trips: [], requests: [], complaints: [], ratings: [], drivers: [], hospitals: [] });
  const [auditLogs, setAuditLogs] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Live Monitor filters & info panel
  const [ambStatusFilter, setAmbStatusFilter] = useState('All');
  const [showHospitalsOnMap, setShowHospitalsOnMap] = useState(true);
  const [showRequestsOnMap, setShowRequestsOnMap] = useState(true);
  const [selectedMarker, setSelectedMarker] = useState(null);

  // Confirm delete modal
  const [confirmState, setConfirmState] = useState({ open: false, title: '', message: '', onConfirm: null });

  // User Create / Edit modal
  const [userModal, setUserModal] = useState({
    open: false,
    mode: 'create',
    id: null,
    fullName: '',
    phone: '',
    email: '',
    password: '',
    address: 'Vijay Nagar, Indore, MP',
    bloodGroup: 'O+',
    gender: 'Male',
    accountVerified: true,
  });

  // Driver Create / Edit modal
  const [driverModal, setDriverModal] = useState({
    open: false,
    mode: 'create',
    id: null,
    fullName: '',
    phone: '',
    email: '',
    password: '',
    drivingLicenceNumber: '',
    address: 'Indore, Madhya Pradesh',
    ambulanceId: '',
    verificationStatus: 'Approved',
  });

  // Ambulance Create / Edit modal
  const [ambModal, setAmbModal] = useState({
    open: false,
    mode: 'create',
    id: null,
    registrationNumber: '',
    type: 'BLS',
    modelName: 'Force Traveller Ambulance',
    city: 'Indore',
    status: 'Offline',
    allowBlsFallback: false,
    verificationStatus: 'Approved',
    driverId: '',
    lat: '22.7196',
    lng: '75.8577',
    equipment: {
      oxygenCylinder: true,
      defibrillator: false,
      stretcher: true,
      ventilator: false,
      firstAid: true,
    },
  });

  // Hospital Create / Edit modal
  const [hospModal, setHospModal] = useState({
    open: false,
    mode: 'create',
    id: null,
    hospitalName: '',
    registrationNumber: '',
    category: 'Private',
    address: '',
    city: 'Indore',
    contactNumber: '',
    email: '',
    representativeName: '',
    lat: '22.7196',
    lng: '75.8577',
  });

  // Facility Edit modal
  const [facModal, setFacModal] = useState({
    open: false,
    hospitalId: null,
    hospitalName: '',
    emergencyDepartmentOpen: true,
    emergencyBedsAvailable: 5,
    emergencyBedsTotal: 10,
    icuBedsAvailable: 2,
    icuBedsTotal: 5,
    ventilatorsAvailable: 1,
    ventilatorsTotal: 3,
    traumaCare: true,
    cardiacCare: true,
    maternityCare: true,
    updateHistory: [],
  });

  const [announcement, setAnnouncement] = useState({ targetGroup: 'all', title: '', message: '' });
  const [complaintAction, setComplaintAction] = useState({ open: false, item: null, status: 'Resolved', remarks: '', issueWarning: false, fineAmount: 0, suspendTarget: false });

  const navItems = [
    { key: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { key: 'monitor', label: t('nav.liveMonitor'), icon: Map },
    { key: 'users', label: t('nav.usersManage'), icon: Users },
    { key: 'drivers', label: t('nav.driversManage'), icon: Ambulance },
    { key: 'hospitals', label: t('nav.hospitalsManage'), icon: Building2 },
    { key: 'records', label: t('nav.recordsManage'), icon: ClipboardList },
    { key: 'complaints', label: t('nav.complaintsManage'), icon: ShieldAlert },
    { key: 'fares', label: t('nav.fareConfig'), icon: IndianRupee },
    { key: 'reports', label: t('nav.reports'), icon: FileBarChart },
    { key: 'announcements', label: t('nav.announcements'), icon: Megaphone },
    { key: 'notifications', label: t('nav.notifications'), icon: Bell },
    { key: 'profile', label: t('nav.profile'), icon: User },
  ];

  const loadAll = async () => {
    try {
      const [dRes, mRes, uRes, drRes, hRes, recRes, cRes, fRes, rRes, aRes, nRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/live-monitor'),
        api.get('/admin/users'),
        api.get('/admin/drivers'),
        api.get('/admin/hospitals'),
        api.get('/admin/records'),
        api.get('/admin/complaints'),
        api.get('/admin/fare-config'),
        api.get('/admin/reports/summary'),
        api.get('/admin/audit-logs'),
        api.get('/notifications'),
      ]);
      setDash(dRes.data);
      setMonitor(mRes.data);
      setUsers(uRes.data.users || []);
      setDriversData(drRes.data);
      setHospitals(hRes.data.hospitals || []);
      setRecordsData(recRes.data);
      setComplaintsData(cRes.data);
      setFareConfig(fRes.data.config || {});
      setReports(rRes.data);
      setAuditLogs(aRes.data.logs || []);
      setNotifications(nRes.data.notifications || []);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadAll().finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!socket) return;
    const refreshMonitor = () => {
      api.get('/admin/live-monitor').then((r) => setMonitor(r.data)).catch(() => {});
      api.get('/admin/dashboard').then((r) => setDash(r.data)).catch(() => {});
    };
    socket.on('admin:sos_created', refreshMonitor);
    socket.on('trip:status_update', refreshMonitor);
    socket.on('ambulance:location_update', refreshMonitor);
    return () => {
      socket.off('admin:sos_created', refreshMonitor);
      socket.off('trip:status_update', refreshMonitor);
      socket.off('ambulance:location_update', refreshMonitor);
    };
  }, [socket]);

  const askConfirm = (title, message, onConfirm) => {
    setConfirmState({ open: true, title, message, onConfirm });
  };

  // --- USERS CRUD ---
  const saveUserModal = async (e) => {
    e.preventDefault();
    try {
      if (userModal.mode === 'create') {
        await api.post('/admin/users', userModal);
        addToast('User created successfully.', 'success');
      } else {
        await api.put(`/admin/users/${userModal.id}`, userModal);
        addToast('User updated successfully.', 'success');
      }
      setUserModal((m) => ({ ...m, open: false }));
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleUserStatus = async (user) => {
    const next = user.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/users/${user._id}/status`, { status: next, reason: next === 'suspended' ? 'Admin moderation' : '' });
      addToast(`User ${next}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleUserVerify = async (user) => {
    try {
      await api.patch(`/admin/users/${user._id}/status`, { accountVerified: !user.accountVerified });
      addToast(user.accountVerified ? 'User verification revoked.' : 'User account verified.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteUser = (user) => {
    askConfirm('Remove User Account', `Remove ${user.fullName} from active records? Completed trip history will remain preserved.`, async () => {
      try {
        await api.delete(`/admin/users/${user._id}`);
        addToast('User removed from active roster.', 'success');
        setConfirmState((c) => ({ ...c, open: false }));
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    });
  };

  // --- DRIVERS CRUD ---
  const saveDriverModal = async (e) => {
    e.preventDefault();
    try {
      if (driverModal.mode === 'create') {
        await api.post('/admin/drivers', driverModal);
        addToast('Driver added.', 'success');
      } else {
        await api.put(`/admin/drivers/${driverModal.id}`, driverModal);
        addToast('Driver updated.', 'success');
      }
      setDriverModal((m) => ({ ...m, open: false }));
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const verifyDriver = async (id, verificationStatus) => {
    try {
      await api.patch(`/admin/drivers/${id}/verify`, { verificationStatus });
      addToast(`Driver marked ${verificationStatus}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleDriverSuspend = async (driver) => {
    const next = driver.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/drivers/${driver._id}/verify`, { status: next, reason: next === 'suspended' ? 'Admin suspension' : '' });
      addToast(`Driver ${next}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteDriver = (driver) => {
    askConfirm('Remove Driver Record', `Remove ${driver.fullName} from active driver fleet? Historical trips will be preserved.`, async () => {
      try {
        await api.delete(`/admin/drivers/${driver._id}`);
        addToast('Driver record removed.', 'success');
        setConfirmState((c) => ({ ...c, open: false }));
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    });
  };

  // --- AMBULANCES CRUD ---
  const saveAmbModal = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        registrationNumber: ambModal.registrationNumber,
        type: ambModal.type,
        modelName: ambModal.modelName,
        city: ambModal.city,
        status: ambModal.status,
        allowBlsFallback: ambModal.allowBlsFallback,
        verificationStatus: ambModal.verificationStatus,
        driverId: ambModal.driverId || null,
        lat: Number(ambModal.lat) || 22.7196,
        lng: Number(ambModal.lng) || 75.8577,
        equipment: ambModal.equipment,
      };
      if (ambModal.mode === 'create') {
        await api.post('/admin/ambulances', payload);
        addToast('Ambulance added to fleet.', 'success');
      } else {
        await api.put(`/admin/ambulances/${ambModal.id}`, payload);
        addToast('Ambulance updated.', 'success');
      }
      setAmbModal((m) => ({ ...m, open: false }));
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteAmbulance = (amb) => {
    askConfirm('Remove Ambulance', `Deactivate and remove ambulance ${amb.registrationNumber}?`, async () => {
      try {
        await api.delete(`/admin/ambulances/${amb._id}`);
        addToast('Ambulance removed.', 'success');
        setConfirmState((c) => ({ ...c, open: false }));
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    });
  };

  // --- HOSPITALS & FACILITIES CRUD ---
  const saveHospModal = async (e) => {
    e.preventDefault();
    try {
      if (hospModal.mode === 'create') {
        await api.post('/admin/hospitals', hospModal);
        addToast('Hospital registered and approved.', 'success');
      } else {
        await api.put(`/admin/hospitals/${hospModal.id}`, hospModal);
        addToast('Hospital details updated.', 'success');
      }
      setHospModal((m) => ({ ...m, open: false }));
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const verifyHospital = async (id, verificationStatus) => {
    try {
      await api.patch(`/admin/hospitals/${id}/verify`, { verificationStatus });
      addToast(`Hospital marked ${verificationStatus}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleHospitalStatus = async (h) => {
    const next = h.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/hospitals/${h._id}/verify`, { status: next });
      addToast(`Hospital ${next}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const verifyFacilitiesStatus = async (hospId, facilityVerificationStatus) => {
    try {
      await api.patch(`/admin/hospitals/${hospId}/verify-facilities`, {
        facilityVerificationStatus,
        notes: facilityVerificationStatus === 'Flagged for Review' ? 'Flagged by System Admin for verification' : 'Verified by System Admin',
      });
      addToast(`Facilities status updated to ${facilityVerificationStatus}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveFacModal = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/admin/hospitals/${facModal.hospitalId}/facilities`, {
        emergencyDepartmentOpen: facModal.emergencyDepartmentOpen,
        emergencyBeds: { available: Number(facModal.emergencyBedsAvailable), total: Number(facModal.emergencyBedsTotal) },
        icuBeds: { available: Number(facModal.icuBedsAvailable), total: Number(facModal.icuBedsTotal) },
        ventilators: { available: Number(facModal.ventilatorsAvailable), total: Number(facModal.ventilatorsTotal) },
        traumaCare: facModal.traumaCare,
        cardiacCare: facModal.cardiacCare,
        maternityCare: facModal.maternityCare,
      });
      addToast('Hospital facilities updated and verified by Admin.', 'success');
      setFacModal((m) => ({ ...m, open: false }));
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteHospital = (hosp) => {
    askConfirm('Remove Hospital Record', `Remove ${hosp.hospitalName} from active directory? Completed emergency history stays preserved.`, async () => {
      try {
        await api.delete(`/admin/hospitals/${hosp._id}`);
        addToast('Hospital removed.', 'success');
        setConfirmState((c) => ({ ...c, open: false }));
        loadAll();
      } catch (err) {
        addToast(err.message, 'error');
      }
    });
  };

  // --- COMPLAINTS, SOS FRAUD, FARES, ANNOUNCEMENTS ---
  const submitComplaintAction = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/admin/complaints/${complaintAction.item._id}/action`, {
        status: complaintAction.status,
        remarks: complaintAction.remarks,
        issueWarning: complaintAction.issueWarning,
        fineAmount: Number(complaintAction.fineAmount) || 0,
        suspendTarget: complaintAction.suspendTarget,
      });
      addToast('Complaint action & audit log recorded.', 'success');
      setComplaintAction({ open: false, item: null, status: 'Resolved', remarks: '', issueWarning: false, fineAmount: 0, suspendTarget: false });
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const reviewSuspiciousSos = async (reqId, decision) => {
    try {
      await api.post(`/admin/sos/${reqId}/fraud-review`, {
        decision,
        notes: decision === 'Cleared' ? 'Verified legitimate emergency by Admin.' : 'Confirmed false emergency SOS after Admin review.',
        penaltyAmount: decision === 'Confirmed Fake SOS' ? fareConfig.defaultFakeSosPenalty : 0,
      });
      addToast(`SOS flagged case marked: ${decision}`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveFareConfig = async (e) => {
    e.preventDefault();
    try {
      await api.put('/admin/fare-config', fareConfig);
      addToast('Fare & fine configuration updated and audited.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const sendAnnouncement = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/admin/announcements', announcement);
      addToast(data.message, 'success');
      setAnnouncement({ targetGroup: 'all', title: '', message: '' });
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const downloadCsv = async () => {
    try {
      const res = await api.get('/admin/reports/export', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'smart-ambulance-trips-report.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  // Filtered Live Monitoring Data
  const filteredAmbulances = useMemo(() => {
    const list = monitor.ambulances || [];
    if (ambStatusFilter === 'All') return list;
    return list.filter((a) => a.status === ambStatusFilter);
  }, [monitor.ambulances, ambStatusFilter]);

  const activeTripRoutes = useMemo(() => {
    return (monitor.activeTrips || [])
      .map((tr) => {
        const ambCoords = tr.currentAmbulanceLocation?.coordinates || tr.ambulanceId?.location?.coordinates;
        const pickCoords = tr.pickupLocation?.coordinates;
        const hospCoords = tr.hospitalLocation?.coordinates || tr.hospitalId?.location?.coordinates;
        const goingToHosp = ['Patient Onboard', 'Reached Hospital'].includes(tr.currentStatus) && hospCoords;
        const toCoords = goingToHosp ? hospCoords : pickCoords;
        if (!ambCoords || !toCoords) return null;
        return {
          from: { lat: ambCoords[1], lng: ambCoords[0] },
          to: { lat: toCoords[1], lng: toCoords[0] },
          color: goingToHosp ? '#00897B' : '#3949AB',
        };
      })
      .filter(Boolean);
  }, [monitor.activeTrips]);

  const s = dash.stats || {};
  const avgResponseDisplay =
    s.avgResponseMinutes !== null && s.avgResponseMinutes !== undefined
      ? `${s.avgResponseMinutes} min (${s.measuredResponseCount || 0} trips)`
      : 'N/A';

  return (
    <DashboardLayout role="admin" navItems={navItems} activeTab={activeTab} setActiveTab={setActiveTab}>
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>
      ) : (
        <div className="space-y-6">
          {/* ADMIN DASHBOARD KPIs + CHARTS */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                {[
                  ['Registered Users', s.totalUsers, 'text-[#3949AB]'],
                  ['Drivers', s.totalDrivers, 'text-blue-700'],
                  ['Ambulances (Avail/Busy/Off)', `${s.totalAmbulances || 0} (${s.availableAmbulances || 0}/${s.busyAmbulances || 0}/${s.offlineAmbulances || 0})`, 'text-emerald-700'],
                  ['Hospitals', s.totalHospitals, 'text-teal-700'],
                  ['Active Requests', s.activeRequests, 'text-red-600'],
                  ['Completed Trips', s.completedTrips, 'text-slate-900'],
                  ['Pending Drivers', s.pendingDriverVerifications, 'text-amber-700'],
                  ['Pending Hospitals', s.pendingHospitalVerifications, 'text-amber-700'],
                  ['Complaints', s.totalComplaints, 'text-red-700'],
                  ['Flagged SOS', s.flaggedSosCount, 'text-orange-700'],
                  [t('admin.responseTimeLabel'), avgResponseDisplay, 'text-indigo-700'],
                  ['Cancellations', s.cancelledCount, 'text-slate-600'],
                ].map(([label, val, color]) => (
                  <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="text-[11px] font-medium text-slate-500">{label}</div>
                    <div className={`text-base font-extrabold mt-1 ${color}`}>{val ?? 0}</div>
                  </div>
                ))}
              </div>

              {s.measuredResponseCount > 0 && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-xl px-4 py-2.5 text-xs text-indigo-900 flex flex-wrap gap-4">
                  <span><strong>Actual Dispatch Response Analytics (Request Submitted → Driver Accepted):</strong></span>
                  <span>Average: <strong>{s.avgResponseMinutes} min</strong></span>
                  <span>Fastest: <strong>{s.minResponseMinutes} min</strong></span>
                  <span>Max: <strong>{s.maxResponseMinutes} min</strong></span>
                  <span>Sample Size: <strong>{s.measuredResponseCount} accepted requests</strong></span>
                </div>
              )}

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-bold text-sm text-slate-900 mb-3">Emergency Requests by Category</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dash.charts?.emergencyByType || []}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="value" fill="#3949AB" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5">
                  <h3 className="font-bold text-sm text-slate-900 mb-3">Fleet Availability Breakdown</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={dash.charts?.ambulanceStatus || []}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label
                        >
                          {(dash.charts?.ambulanceStatus || []).map((_, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* INDORE LIVE MONITORING MAP */}
          {activeTab === 'monitor' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-extrabold text-lg text-slate-900">{t('admin.liveMonitorTitle')}</h2>
                  <p className="text-xs text-slate-500">
                    Indore Live View • Blue: Available • Amber: Busy • Slate: Offline • Green Pin: Hospitals • Red Pin: Active Pickups
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={ambStatusFilter}
                    onChange={(e) => setAmbStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold"
                  >
                    <option value="All">All Ambulances ({monitor.ambulances?.length || 0})</option>
                    <option value="Available">Available Only</option>
                    <option value="Busy">Busy Only</option>
                    <option value="Offline">Offline Only</option>
                  </select>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold cursor-pointer">
                    <input type="checkbox" checked={showHospitalsOnMap} onChange={(e) => setShowHospitalsOnMap(e.target.checked)} />
                    Hospitals ({monitor.hospitals?.length || 0})
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold cursor-pointer">
                    <input type="checkbox" checked={showRequestsOnMap} onChange={(e) => setShowRequestsOnMap(e.target.checked)} />
                    Active Requests ({monitor.activeRequests?.length || 0})
                  </label>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2">
                  <AmbulanceMap
                    center={[22.7196, 75.8577]}
                    zoom={12}
                    ambulances={filteredAmbulances}
                    hospitals={showHospitalsOnMap ? monitor.hospitals : []}
                    pickupLocation={
                      showRequestsOnMap && monitor.activeRequests[0]?.pickupLocation?.coordinates
                        ? {
                            lat: monitor.activeRequests[0].pickupLocation.coordinates[1],
                            lng: monitor.activeRequests[0].pickupLocation.coordinates[0],
                          }
                        : null
                    }
                    pickupAddress={monitor.activeRequests[0]?.pickupAddress}
                    extraRoutes={activeTripRoutes}
                    onSelectMarker={(item) => setSelectedMarker(item)}
                    height="480px"
                  />
                </div>

                {/* Clickable Marker Detail & Active Dispatch Panel */}
                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-sm text-slate-900">Selected Map Details</h3>
                      {selectedMarker && (
                        <button type="button" onClick={() => setSelectedMarker(null)} className="text-slate-400 hover:text-slate-700">
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {!selectedMarker ? (
                      <p className="text-slate-500">Click any ambulance or hospital marker on the map to inspect details.</p>
                    ) : selectedMarker.kind === 'ambulance' ? (
                      <div className="space-y-1.5">
                        <div className="font-bold text-sm text-[#3949AB]">{selectedMarker.data.registrationNumber} ({selectedMarker.data.type})</div>
                        <div>Model: {selectedMarker.data.modelName}</div>
                        <div>City: {selectedMarker.data.city || 'Indore'}</div>
                        <div>Status: <strong>{selectedMarker.data.status}</strong></div>
                        <div>Driver: {selectedMarker.data.driverId?.fullName || 'Unassigned'} ({selectedMarker.data.driverId?.phone || 'N/A'})</div>
                        <div>Driver Rating: {selectedMarker.data.driverId?.ratingAverage?.toFixed(1) || '0'}★</div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="font-bold text-sm text-teal-700">{selectedMarker.data.hospitalName}</div>
                        <div>Category: <strong>{selectedMarker.data.category}</strong> • {selectedMarker.data.city || 'Indore'}</div>
                        <div>Address: {selectedMarker.data.address}</div>
                        <div>Registration Verification: <strong>{selectedMarker.data.verificationStatus}</strong></div>
                        <div>Rating: {selectedMarker.data.ratingAverage?.toFixed(1) || '0'}★</div>
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 max-h-72 overflow-y-auto text-xs">
                    <h3 className="font-bold text-sm text-slate-900">Active Requests & Trips ({monitor.activeRequests?.length || 0})</h3>
                    {(monitor.activeRequests || []).length === 0 ? (
                      <p className="text-slate-500">No active requests right now.</p>
                    ) : (
                      monitor.activeRequests.map((r) => (
                        <div key={r._id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-0.5">
                          <div className="font-bold text-slate-900">{r.requestCode} — {r.bookingType} ({r.priority})</div>
                          <div className="text-slate-600">{r.emergencyType} • {r.pickupAddress}</div>
                          <div className="text-[#3949AB] font-semibold">
                            Status: {r.status} {r.assignedAmbulanceId ? `• ${r.assignedAmbulanceId.registrationNumber}` : ''}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* USERS MANAGEMENT (FULL CRUD) */}
          {activeTab === 'users' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-extrabold text-lg text-slate-900">Registered Users Management</h2>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setUserModal({
                        open: true,
                        mode: 'create',
                        id: null,
                        fullName: '',
                        phone: '',
                        email: '',
                        password: '',
                        address: 'Vijay Nagar, Indore, MP',
                        bloodGroup: 'O+',
                        gender: 'Male',
                        accountVerified: true,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#3949AB] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add User
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const { data } = await api.post('/admin/seed-external-demo');
                        addToast(`${data.message} (${(data.sourcesUsed || []).join(', ')})`, 'success');
                        loadAll();
                      } catch (err) {
                        addToast(err.message, 'error');
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-[#3949AB] border border-indigo-200 text-xs font-bold"
                  >
                    + Import Profiles (RandomUser / FakerAPI)
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-3">Name</th>
                      <th className="p-3">Contact</th>
                      <th className="p-3">Aadhaar (Masked)</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u._id}>
                        <td className="p-3 font-bold">
                          {u.fullName}
                          <div className="text-[10px] font-normal text-slate-500">{u.bloodGroup} • {u.accountVerified ? 'Verified' : 'Unverified'}</div>
                        </td>
                        <td className="p-3">{u.email} • {u.phone}</td>
                        <td className="p-3">{u.aadhaar?.maskedNumber || 'None'} ({u.aadhaar?.verificationStatus})</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full font-bold ${u.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                            {u.status}
                          </span>
                        </td>
                        <td className="p-3 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setUserModal({
                                open: true,
                                mode: 'edit',
                                id: u._id,
                                fullName: u.fullName || '',
                                phone: u.phone || '',
                                email: u.email || '',
                                password: '',
                                address: u.address || '',
                                bloodGroup: u.bloodGroup || 'Unknown',
                                gender: u.gender || 'Male',
                                accountVerified: Boolean(u.accountVerified),
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button type="button" onClick={() => toggleUserVerify(u)} className="px-2.5 py-1 rounded-lg bg-indigo-50 text-[#3949AB] font-bold">
                            {u.accountVerified ? 'Unverify' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u)}
                            className={`px-2.5 py-1 rounded-lg font-bold ${u.status === 'active' ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                          <button type="button" onClick={() => deleteUser(u)} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold inline-flex items-center gap-1">
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DRIVERS & AMBULANCE FLEET (FULL CRUD) */}
          {activeTab === 'drivers' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-extrabold text-lg text-slate-900">Driver Verification & Management</h2>
                  <button
                    type="button"
                    onClick={() =>
                      setDriverModal({
                        open: true,
                        mode: 'create',
                        id: null,
                        fullName: '',
                        phone: '',
                        email: '',
                        password: '',
                        drivingLicenceNumber: '',
                        address: 'Indore, Madhya Pradesh',
                        ambulanceId: '',
                        verificationStatus: 'Approved',
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#3949AB] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Driver
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="p-3">Driver</th>
                        <th className="p-3">DL & Assigned Ambulance</th>
                        <th className="p-3">Verification</th>
                        <th className="p-3">Rating / Warnings</th>
                        <th className="p-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {driversData.drivers.map((d) => (
                        <tr key={d._id}>
                          <td className="p-3">
                            <div className="font-bold">{d.fullName}</div>
                            <div className="text-slate-500">{d.phone} • {d.availabilityStatus}</div>
                          </td>
                          <td className="p-3">
                            <div>DL: <strong>{d.drivingLicenceNumber}</strong></div>
                            <div className="text-slate-500">{d.ambulanceId?.registrationNumber || 'No vehicle'} ({d.ambulanceId?.type || '-'})</div>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full font-bold ${d.verificationStatus === 'Approved' ? 'bg-emerald-100 text-emerald-800' : d.verificationStatus === 'Rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                              {d.verificationStatus}
                            </span>
                          </td>
                          <td className="p-3">{d.ratingAverage?.toFixed(1) || '0'}★ • Warn: {d.warningsCount} (₹{d.finesTotal})</td>
                          <td className="p-3 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDriverModal({
                                  open: true,
                                  mode: 'edit',
                                  id: d._id,
                                  fullName: d.fullName || '',
                                  phone: d.phone || '',
                                  email: d.email || '',
                                  password: '',
                                  drivingLicenceNumber: d.drivingLicenceNumber || '',
                                  address: d.address || '',
                                  ambulanceId: d.ambulanceId?._id || '',
                                  verificationStatus: d.verificationStatus || 'Approved',
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold"
                            >
                              Edit
                            </button>
                            <button onClick={() => verifyDriver(d._id, 'Approved')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">Approve</button>
                            <button onClick={() => verifyDriver(d._id, 'Rejected')} className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-bold">Reject</button>
                            <button onClick={() => toggleDriverSuspend(d)} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                              {d.status === 'active' ? 'Suspend' : 'Reactivate'}
                            </button>
                            <button onClick={() => deleteDriver(d)} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Delete</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-extrabold text-lg text-slate-900">Indore & Fleet Ambulances ({driversData.ambulances?.length || 0})</h2>
                  <button
                    type="button"
                    onClick={() =>
                      setAmbModal({
                        open: true,
                        mode: 'create',
                        id: null,
                        registrationNumber: '',
                        type: 'BLS',
                        modelName: 'Force Traveller Ambulance',
                        city: 'Indore',
                        status: 'Offline',
                        allowBlsFallback: false,
                        verificationStatus: 'Approved',
                        driverId: '',
                        lat: '22.7196',
                        lng: '75.8577',
                        equipment: { oxygenCylinder: true, defibrillator: false, stretcher: true, ventilator: false, firstAid: true },
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#3949AB] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Ambulance
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="p-3">Reg Number & Model</th>
                        <th className="p-3">Category & City</th>
                        <th className="p-3">Equipment</th>
                        <th className="p-3">Assigned Driver</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(driversData.ambulances || []).map((a) => (
                        <tr key={a._id}>
                          <td className="p-3">
                            <div className="font-bold">{a.registrationNumber}</div>
                            <div className="text-slate-500">{a.modelName}</div>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full font-bold ${a.type === 'ALS' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
                              {a.type}
                            </span>
                            <div className="text-[10px] text-slate-500 mt-0.5">{a.city || 'Indore'} {a.allowBlsFallback ? '• BLS Fallback OK' : ''}</div>
                          </td>
                          <td className="p-3 text-[11px] text-slate-600">
                            {Object.entries(a.equipment || {})
                              .filter(([k, v]) => typeof v === 'boolean' && v && k !== 'otherEquipment')
                              .map(([k]) => k)
                              .join(', ') || 'Basic'}
                          </td>
                          <td className="p-3">{a.driverId?.fullName || 'Unassigned'}</td>
                          <td className="p-3 font-bold">{a.status} ({a.verificationStatus || 'Approved'})</td>
                          <td className="p-3 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setAmbModal({
                                  open: true,
                                  mode: 'edit',
                                  id: a._id,
                                  registrationNumber: a.registrationNumber || '',
                                  type: a.type || 'BLS',
                                  modelName: a.modelName || '',
                                  city: a.city || 'Indore',
                                  status: a.status || 'Offline',
                                  allowBlsFallback: Boolean(a.allowBlsFallback),
                                  verificationStatus: a.verificationStatus || 'Approved',
                                  driverId: a.driverId?._id || '',
                                  lat: String(a.location?.coordinates?.[1] ?? 22.7196),
                                  lng: String(a.location?.coordinates?.[0] ?? 75.8577),
                                  equipment: {
                                    oxygenCylinder: Boolean(a.equipment?.oxygenCylinder),
                                    defibrillator: Boolean(a.equipment?.defibrillator),
                                    stretcher: Boolean(a.equipment?.stretcher),
                                    ventilator: Boolean(a.equipment?.ventilator),
                                    firstAid: Boolean(a.equipment?.firstAid),
                                  },
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold"
                            >
                              Edit
                            </button>
                            <button onClick={() => deleteAmbulance(a)} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Delete</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* HOSPITALS & FACILITIES MANAGEMENT (FULL CRUD + INDEPENDENT VERIFICATION) */}
          {activeTab === 'hospitals' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-lg text-slate-900">Hospitals Verification & Facilities Review</h2>
                    <p className="text-xs text-slate-500">Hospital Registration Approval is distinct from Independent Facility Verification.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setHospModal({
                        open: true,
                        mode: 'create',
                        id: null,
                        hospitalName: '',
                        registrationNumber: '',
                        category: 'Private',
                        address: '',
                        city: 'Indore',
                        contactNumber: '',
                        email: '',
                        representativeName: '',
                        lat: '22.7196',
                        lng: '75.8577',
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#3949AB] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Hospital
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="p-3">Hospital & Source</th>
                        <th className="p-3">Facilities & Staff Update</th>
                        <th className="p-3">Facility Verification</th>
                        <th className="p-3">Account Verification</th>
                        <th className="p-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {hospitals.map((h) => (
                        <tr key={h._id}>
                          <td className="p-3">
                            <div className="font-bold">{h.hospitalName}</div>
                            <div className="text-slate-500">{h.category} • {h.city || 'Indore'} • {h.registrationNumber}</div>
                            <div className="text-[10px] text-slate-400">{h.dataSource || 'Hospital Portal'}</div>
                          </td>
                          <td className="p-3">
                            <div>ER: {h.facility?.emergencyBeds?.available ?? 0}/{h.facility?.emergencyBeds?.total ?? 0} | ICU: {h.facility?.icuBeds?.available ?? 0}/{h.facility?.icuBeds?.total ?? 0} | Vent: {h.facility?.ventilators?.available ?? 0}</div>
                            <div className="text-[10px] text-slate-500">
                              By: {h.facility?.updatedByStaffName || 'N/A'} ({h.facility?.updatedByStaffRole || '-'}) • {h.facility?.lastUpdatedAt ? new Date(h.facility.lastUpdatedAt).toLocaleString() : 'N/A'}
                            </div>
                          </td>
                          <td className="p-3 space-y-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full font-bold ${
                                h.facility?.facilityVerificationStatus === 'Verified by Admin'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : h.facility?.facilityVerificationStatus === 'Flagged for Review'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {h.facility?.facilityVerificationStatus || 'Pending Verification'}
                            </span>
                            {h.facility?.flagReason && <div className="text-[10px] text-red-700">{h.facility.flagReason}</div>}
                          </td>
                          <td className="p-3">
                            <span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full font-bold ${h.verificationStatus === 'Approved' ? 'bg-emerald-100 text-emerald-800' : h.verificationStatus === 'Rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                              {h.verificationStatus} ({h.status})
                            </span>
                          </td>
                          <td className="p-3 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setHospModal({
                                  open: true,
                                  mode: 'edit',
                                  id: h._id,
                                  hospitalName: h.hospitalName || '',
                                  registrationNumber: h.registrationNumber || '',
                                  category: h.category || 'Private',
                                  address: h.address || '',
                                  city: h.city || 'Indore',
                                  contactNumber: h.contactNumber || '',
                                  email: h.email || '',
                                  representativeName: h.authorisedRepresentative?.name || '',
                                  lat: String(h.location?.coordinates?.[1] ?? 22.7196),
                                  lng: String(h.location?.coordinates?.[0] ?? 75.8577),
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setFacModal({
                                  open: true,
                                  hospitalId: h._id,
                                  hospitalName: h.hospitalName,
                                  emergencyDepartmentOpen: Boolean(h.facility?.emergencyDepartmentOpen ?? true),
                                  emergencyBedsAvailable: h.facility?.emergencyBeds?.available ?? 0,
                                  emergencyBedsTotal: h.facility?.emergencyBeds?.total ?? 0,
                                  icuBedsAvailable: h.facility?.icuBeds?.available ?? 0,
                                  icuBedsTotal: h.facility?.icuBeds?.total ?? 0,
                                  ventilatorsAvailable: h.facility?.ventilators?.available ?? 0,
                                  ventilatorsTotal: h.facility?.ventilators?.total ?? 0,
                                  traumaCare: Boolean(h.facility?.traumaCare),
                                  cardiacCare: Boolean(h.facility?.cardiacCare),
                                  maternityCare: Boolean(h.facility?.maternityCare),
                                  updateHistory: h.facility?.updateHistory || [],
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 font-bold"
                            >
                              Facilities
                            </button>
                            <button onClick={() => verifyFacilitiesStatus(h._id, 'Verified by Admin')} className="px-2.5 py-1 rounded-lg bg-indigo-50 text-[#3949AB] font-bold inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" /> Verify Fac
                            </button>
                            <button onClick={() => verifyHospital(h._id, 'Approved')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">Approve</button>
                            <button onClick={() => verifyHospital(h._id, 'Rejected')} className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-bold">Reject</button>
                            <button onClick={() => toggleHospitalStatus(h)} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                              {h.status === 'active' ? 'Suspend' : 'Reactivate'}
                            </button>
                            <button onClick={() => deleteHospital(h)} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Delete</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* EMERGENCY REQUESTS, TRIPS & NOTIFICATIONS MANAGEMENT */}
          {activeTab === 'records' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-slate-900">Emergency & Normal Requests ({recordsData.requests?.length || 0})</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="p-3">Code & Mode</th>
                        <th className="p-3">Patient & Category</th>
                        <th className="p-3">Pickup</th>
                        <th className="p-3">Status & Assigned</th>
                        <th className="p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(recordsData.requests || []).map((req) => (
                        <tr key={req._id}>
                          <td className="p-3 font-bold">{req.requestCode} ({req.bookingType})</td>
                          <td className="p-3">{req.patientName} • {req.emergencyType} ({req.ambulancePreference})</td>
                          <td className="p-3">{req.pickupAddress}</td>
                          <td className="p-3 font-semibold">{req.status} {req.assignedAmbulanceId ? `• ${req.assignedAmbulanceId.registrationNumber}` : ''}</td>
                          <td className="p-3">
                            {req.status !== 'Completed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  askConfirm('Archive Request', `Archive non-completed request ${req.requestCode}?`, async () => {
                                    await api.delete(`/admin/requests/${req._id}`);
                                    addToast('Request archived.', 'success');
                                    setConfirmState((c) => ({ ...c, open: false }));
                                    loadAll();
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold"
                              >
                                Archive
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-slate-900">Trip History (Preserved Audit Records)</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="p-3">Trip Code</th>
                        <th className="p-3">Patient</th>
                        <th className="p-3">Driver & Ambulance</th>
                        <th className="p-3">Hospital</th>
                        <th className="p-3">Current Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(recordsData.trips || []).map((tr) => (
                        <tr key={tr._id}>
                          <td className="p-3 font-bold">{tr.tripCode}</td>
                          <td className="p-3">{tr.userId?.fullName || 'N/A'}</td>
                          <td className="p-3">{tr.driverId?.fullName || '-'} ({tr.ambulanceId?.registrationNumber || '-'})</td>
                          <td className="p-3">{tr.hospitalId?.hospitalName || 'Pending Assignment'}</td>
                          <td className="p-3 font-semibold text-indigo-700">{tr.currentStatus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* COMPLAINTS & SUSPICIOUS SOS REVIEW */}
          {activeTab === 'complaints' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-slate-900">Suspicious & Fake SOS Flags (Admin Human Review Required)</h2>
                <p className="text-xs text-slate-500">Users are never automatically punished by fraud flags. Review each flagged case before clearing or imposing an approved penalty.</p>
                {complaintsData.flaggedRequests.length === 0 ? (
                  <EmptyState title="No suspicious SOS requests flagged" />
                ) : (
                  complaintsData.flaggedRequests.map((req) => (
                    <div key={req._id} className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-bold text-slate-900">
                          {req.requestCode} — {req.userId?.fullName} ({req.fraudReviewStatus})
                        </div>
                        {(req.suspiciousFlags || []).map((f, idx) => (
                          <div key={idx} className="text-amber-900">• [{f.rule}] {f.description}</div>
                        ))}
                      </div>
                      {req.fraudReviewStatus === 'Pending Review' && (
                        <div className="flex gap-2">
                          <button onClick={() => reviewSuspiciousSos(req._id, 'Cleared')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Clear Flag
                          </button>
                          <button onClick={() => reviewSuspiciousSos(req._id, 'Confirmed Fake SOS')} className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold inline-flex items-center gap-1">
                            <XCircle className="w-3.5 h-3.5" /> Confirm Fake SOS & Fine
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-slate-900">Complaints Investigation</h2>
                {complaintsData.complaints.length === 0 ? (
                  <EmptyState title="No complaints" />
                ) : (
                  complaintsData.complaints.map((c) => (
                    <div key={c._id} className="p-4 rounded-xl border border-slate-200 text-xs flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 max-w-2xl">
                        <div className="font-bold text-sm text-slate-900">{c.complaintCode} — {c.category} ({c.status})</div>
                        <div>Submitted by: <strong>{c.submittedByName}</strong> ({c.submittedByRole})</div>
                        <p className="text-slate-600">{c.description}</p>
                        {c.actionHistory?.length > 0 && (
                          <div className="pt-1 text-indigo-800 font-medium">
                            History: {c.actionHistory.map((h) => `${h.action}: "${h.remarks}" (${h.adminName})`).join(' → ')}
                          </div>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setComplaintAction({ open: true, item: c, status: 'Resolved', remarks: '', issueWarning: false, fineAmount: 0, suspendTarget: false })}
                          className="px-3.5 py-2 rounded-xl bg-[#3949AB] text-white font-bold"
                        >
                          Investigate / Act
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm('Delete Complaint', `Delete complaint ${c.complaintCode}?`, async () => {
                              await api.delete(`/admin/complaints/${c._id}`);
                              addToast('Complaint deleted.', 'success');
                              setConfirmState((st) => ({ ...st, open: false }));
                              loadAll();
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-red-50 text-red-700 font-bold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-slate-900">Reported Review Comments Moderation</h2>
                {(complaintsData.reportedRatings || []).length === 0 ? (
                  <EmptyState title="No reported comments awaiting moderation" />
                ) : (
                  complaintsData.reportedRatings.map((r) => (
                    <div key={r._id} className="p-4 rounded-xl border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-bold">By {r.userId?.fullName} — Reason: {r.reportReason}</div>
                        <p className="text-slate-600 mt-0.5">"{r.comment}"</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/admin/ratings/${r._id}/moderate`, { hide: false, note: 'Reviewed and kept visible' });
                            addToast('Review kept visible.', 'info');
                            loadAll();
                          }}
                          className="px-3 py-1.5 rounded-lg border text-slate-700 font-bold"
                        >
                          Keep Visible
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.patch(`/admin/ratings/${r._id}/moderate`, { hide: true, note: 'Hidden by admin moderation' });
                            addToast('Inappropriate review hidden.', 'success');
                            loadAll();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                        >
                          Hide Comment
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* FARE & FINE CONFIGURATION */}
          {activeTab === 'fares' && (
            <form onSubmit={saveFareConfig} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 max-w-2xl">
              <h2 className="font-extrabold text-lg text-slate-900">Fare & Fine Configuration (Audited)</h2>
              <p className="text-xs text-slate-500">
                Last updated by: <strong>{fareConfig.updatedByAdminName || 'System'}</strong>
              </p>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                {[
                  ['baseFare', 'Base Ambulance Fare (₹)'],
                  ['perKmRate', 'Per-Kilometre Charge (₹)'],
                  ['highPrioritySurcharge', 'High Priority Surcharge (₹)'],
                  ['criticalPrioritySurcharge', 'Critical Priority Surcharge (₹)'],
                  ['alsEquipmentCharge', 'ALS Equipment Charge (₹)'],
                  ['cancellationFee', 'Cancellation Charge (₹)'],
                  ['defaultFakeSosPenalty', 'Approved Fake SOS Penalty (₹)'],
                ].map(([field, label]) => (
                  <div key={field}>
                    <label className="block font-semibold text-slate-700 mb-1">{label}</label>
                    <input
                      type="number"
                      min={0}
                      value={fareConfig[field] ?? 0}
                      onChange={(e) => setFareConfig((fc) => ({ ...fc, [field]: Number(e.target.value) }))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>
              <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#3949AB] text-white text-sm font-bold">
                Save Fare & Fine Rules
              </button>
            </form>
          )}

          {/* REPORTS & EXPORT */}
          {activeTab === 'reports' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-extrabold text-lg text-slate-900">Operational Reports & Analytics</h2>
                  <p className="text-xs text-slate-500">Export complete trip, utilization, rating, and complaint summaries.</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={downloadCsv} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5">
                    <Download className="w-4 h-4" /> Export CSV
                  </button>
                  <button
                    onClick={() => exportTripsPdfReport({ trips: reports.trips, stats: s })}
                    className="px-4 py-2 rounded-xl bg-[#3949AB] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <FileText className="w-4 h-4" /> Export PDF Report
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 uppercase text-slate-600">
                    <tr>
                      <th className="p-3">Driver</th>
                      <th className="p-3">Completed / Total Trips</th>
                      <th className="p-3">Rating</th>
                      <th className="p-3">Earnings</th>
                      <th className="p-3">Warnings / Fines</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(reports.drivers || []).map((d) => (
                      <tr key={d._id}>
                        <td className="p-3 font-bold">{d.fullName}</td>
                        <td className="p-3">{d.completedTrips} / {d.totalTrips}</td>
                        <td className="p-3">{d.ratingAverage?.toFixed(1) || '0'}★</td>
                        <td className="p-3">₹{d.totalEarnings}</td>
                        <td className="p-3">{d.warningsCount} / ₹{d.finesTotal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ANNOUNCEMENTS & AUDIT LOGS */}
          {activeTab === 'announcements' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <form onSubmit={sendAnnouncement} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">Broadcast Announcement</h2>
                <select value={announcement.targetGroup} onChange={(e) => setAnnouncement((a) => ({ ...a, targetGroup: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm">
                  <option value="all">All Portals (Users, Drivers, Hospitals)</option>
                  <option value="users">All Users</option>
                  <option value="drivers">All Ambulance Drivers</option>
                  <option value="hospitals">All Hospitals</option>
                </select>
                <input required placeholder="Announcement Title" value={announcement.title} onChange={(e) => setAnnouncement((a) => ({ ...a, title: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                <textarea required rows={3} placeholder="Announcement message..." value={announcement.message} onChange={(e) => setAnnouncement((a) => ({ ...a, message: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#3949AB] text-white text-xs font-bold">
                  Send Real-Time Notification
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 max-h-[500px] overflow-y-auto">
                <h2 className="font-extrabold text-lg text-slate-900">Immutable Admin Audit Logs</h2>
                {auditLogs.map((log) => (
                  <div key={log._id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{log.action}</span>
                      <span className="text-slate-400">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                    <div className="text-slate-600">Actor: {log.actorName} ({log.actorRole}) • Target: {log.targetType}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h2 className="font-extrabold text-lg text-slate-900">{t('nav.notifications')}</h2>
              {(recordsData.notifications || notifications).map((n) => (
                <div key={n._id} className="p-3.5 rounded-xl border border-slate-200 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{n.title}</div>
                    <p className="text-slate-600">{n.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete(`/admin/notifications/${n._id}`);
                      addToast('Notification removed.', 'info');
                      loadAll();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ADMIN PROFILE */}
          {activeTab === 'profile' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3 max-w-xl text-sm">
              <h2 className="font-extrabold text-lg text-slate-900">Administrator Profile</h2>
              <div><strong>Name:</strong> {account?.fullName}</div>
              <div><strong>Email:</strong> {account?.email}</div>
              <div><strong>Department:</strong> {account?.department}</div>
              <div><strong>Aadhaar (Masked):</strong> {account?.aadhaar?.maskedNumber || 'N/A'} ({account?.aadhaar?.verificationStatus})</div>
            </div>
          )}
        </div>
      )}

      {/* User Create/Edit Modal */}
      {userModal.open && (
        <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={saveUserModal} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl text-xs">
            <h3 className="font-bold text-base text-slate-900">{userModal.mode === 'create' ? 'Add New User' : 'Edit User'}</h3>
            <input required placeholder="Full Name" value={userModal.fullName} onChange={(e) => setUserModal((m) => ({ ...m, fullName: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Phone" value={userModal.phone} onChange={(e) => setUserModal((m) => ({ ...m, phone: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <input required type="email" placeholder="Email" value={userModal.email} onChange={(e) => setUserModal((m) => ({ ...m, email: e.target.value }))} className="rounded-xl border px-3 py-2" />
            </div>
            {userModal.mode === 'create' && (
              <input type="password" placeholder="Password (default Pass@1234)" value={userModal.password} onChange={(e) => setUserModal((m) => ({ ...m, password: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            )}
            <input placeholder="Address" value={userModal.address} onChange={(e) => setUserModal((m) => ({ ...m, address: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <select value={userModal.bloodGroup} onChange={(e) => setUserModal((m) => ({ ...m, bloodGroup: e.target.value }))} className="rounded-xl border px-3 py-2">
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'].map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
              <select value={userModal.gender} onChange={(e) => setUserModal((m) => ({ ...m, gender: e.target.value }))} className="rounded-xl border px-3 py-2">
                {['Male', 'Female', 'Other', 'Prefer not to say'].map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setUserModal((m) => ({ ...m, open: false }))} className="px-4 py-2 rounded-xl border font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#3949AB] text-white font-bold">Save User</button>
            </div>
          </form>
        </div>
      )}

      {/* Driver Create/Edit Modal */}
      {driverModal.open && (
        <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={saveDriverModal} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl text-xs">
            <h3 className="font-bold text-base text-slate-900">{driverModal.mode === 'create' ? 'Add Driver' : 'Edit Driver'}</h3>
            <input required placeholder="Full Name" value={driverModal.fullName} onChange={(e) => setDriverModal((m) => ({ ...m, fullName: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Phone" value={driverModal.phone} onChange={(e) => setDriverModal((m) => ({ ...m, phone: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <input required type="email" placeholder="Email" value={driverModal.email} onChange={(e) => setDriverModal((m) => ({ ...m, email: e.target.value }))} className="rounded-xl border px-3 py-2" />
            </div>
            <input required placeholder="Driving Licence Number (e.g. MP-09-202605)" value={driverModal.drivingLicenceNumber} onChange={(e) => setDriverModal((m) => ({ ...m, drivingLicenceNumber: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            <input placeholder="Address" value={driverModal.address} onChange={(e) => setDriverModal((m) => ({ ...m, address: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            {driverModal.mode === 'edit' && (
              <select value={driverModal.ambulanceId} onChange={(e) => setDriverModal((m) => ({ ...m, ambulanceId: e.target.value }))} className="w-full rounded-xl border px-3 py-2">
                <option value="">No Assigned Ambulance</option>
                {(driversData.ambulances || []).map((a) => (
                  <option key={a._id} value={a._id}>{a.registrationNumber} ({a.type})</option>
                ))}
              </select>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDriverModal((m) => ({ ...m, open: false }))} className="px-4 py-2 rounded-xl border font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#3949AB] text-white font-bold">Save Driver</button>
            </div>
          </form>
        </div>
      )}

      {/* Ambulance Create/Edit Modal */}
      {ambModal.open && (
        <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={saveAmbModal} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl text-xs">
            <h3 className="font-bold text-base text-slate-900">{ambModal.mode === 'create' ? 'Add Ambulance' : 'Edit Ambulance'}</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Reg No (MP-09-AMB-1009)" value={ambModal.registrationNumber} onChange={(e) => setAmbModal((m) => ({ ...m, registrationNumber: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <select value={ambModal.type} onChange={(e) => setAmbModal((m) => ({ ...m, type: e.target.value }))} className="rounded-xl border px-3 py-2">
                <option value="BLS">BLS</option>
                <option value="ALS">ALS</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Model Name" value={ambModal.modelName} onChange={(e) => setAmbModal((m) => ({ ...m, modelName: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <input placeholder="City" value={ambModal.city} onChange={(e) => setAmbModal((m) => ({ ...m, city: e.target.value }))} className="rounded-xl border px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={ambModal.status} onChange={(e) => setAmbModal((m) => ({ ...m, status: e.target.value }))} className="rounded-xl border px-3 py-2">
                {['Available', 'Busy', 'Offline', 'Maintenance'].map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
              <select value={ambModal.verificationStatus} onChange={(e) => setAmbModal((m) => ({ ...m, verificationStatus: e.target.value }))} className="rounded-xl border px-3 py-2">
                {['Pending', 'Approved', 'Rejected'].map((vs) => <option key={vs} value={vs}>{vs}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Lat (22.7196)" value={ambModal.lat} onChange={(e) => setAmbModal((m) => ({ ...m, lat: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <input placeholder="Lng (75.8577)" value={ambModal.lng} onChange={(e) => setAmbModal((m) => ({ ...m, lng: e.target.value }))} className="rounded-xl border px-3 py-2" />
            </div>
            <select value={ambModal.driverId} onChange={(e) => setAmbModal((m) => ({ ...m, driverId: e.target.value }))} className="w-full rounded-xl border px-3 py-2">
              <option value="">Unassigned</option>
              {driversData.drivers.map((d) => <option key={d._id} value={d._id}>{d.fullName} ({d.drivingLicenceNumber})</option>)}
            </select>
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={ambModal.allowBlsFallback} onChange={(e) => setAmbModal((m) => ({ ...m, allowBlsFallback: e.target.checked }))} />
              Allow ALS ambulance to serve BLS fallback requests
            </label>
            <div className="flex flex-wrap gap-3">
              {[
                ['oxygenCylinder', 'Oxygen'],
                ['defibrillator', 'Defibrillator'],
                ['stretcher', 'Stretcher'],
                ['ventilator', 'Ventilator'],
                ['firstAid', 'First Aid'],
              ].map(([k, lbl]) => (
                <label key={k} className="inline-flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={Boolean(ambModal.equipment?.[k])}
                    onChange={(e) => setAmbModal((m) => ({ ...m, equipment: { ...m.equipment, [k]: e.target.checked } }))}
                  />
                  {lbl}
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAmbModal((m) => ({ ...m, open: false }))} className="px-4 py-2 rounded-xl border font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#3949AB] text-white font-bold">Save Ambulance</button>
            </div>
          </form>
        </div>
      )}

      {/* Hospital Create/Edit Modal */}
      {hospModal.open && (
        <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={saveHospModal} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl text-xs">
            <h3 className="font-bold text-base text-slate-900">{hospModal.mode === 'create' ? 'Add Indore / Partner Hospital' : 'Edit Hospital'}</h3>
            <input required placeholder="Hospital Name" value={hospModal.hospitalName} onChange={(e) => setHospModal((m) => ({ ...m, hospitalName: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input required disabled={hospModal.mode === 'edit'} placeholder="Reg Number" value={hospModal.registrationNumber} onChange={(e) => setHospModal((m) => ({ ...m, registrationNumber: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <select value={hospModal.category} onChange={(e) => setHospModal((m) => ({ ...m, category: e.target.value }))} className="rounded-xl border px-3 py-2">
                <option value="Private">Private</option>
                <option value="Government">Government</option>
              </select>
            </div>
            <input required placeholder="Address" value={hospModal.address} onChange={(e) => setHospModal((m) => ({ ...m, address: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            <div className="grid grid-cols-3 gap-2">
              <input placeholder="City (Indore)" value={hospModal.city} onChange={(e) => setHospModal((m) => ({ ...m, city: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <input placeholder="Lat" value={hospModal.lat} onChange={(e) => setHospModal((m) => ({ ...m, lat: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <input placeholder="Lng" value={hospModal.lng} onChange={(e) => setHospModal((m) => ({ ...m, lng: e.target.value }))} className="rounded-xl border px-3 py-2" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Contact Phone" value={hospModal.contactNumber} onChange={(e) => setHospModal((m) => ({ ...m, contactNumber: e.target.value }))} className="rounded-xl border px-3 py-2" />
              <input required type="email" placeholder="Email" value={hospModal.email} onChange={(e) => setHospModal((m) => ({ ...m, email: e.target.value }))} className="rounded-xl border px-3 py-2" />
            </div>
            <input placeholder="Representative Name" value={hospModal.representativeName} onChange={(e) => setHospModal((m) => ({ ...m, representativeName: e.target.value }))} className="w-full rounded-xl border px-3 py-2" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setHospModal((m) => ({ ...m, open: false }))} className="px-4 py-2 rounded-xl border font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#3949AB] text-white font-bold">Save Hospital</button>
            </div>
          </form>
        </div>
      )}

      {/* Facility Update & Staff History Review Modal */}
      {facModal.open && (
        <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={saveFacModal} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 shadow-2xl text-xs max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-base text-slate-900">Facilities — {facModal.hospitalName}</h3>
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={facModal.emergencyDepartmentOpen} onChange={(e) => setFacModal((m) => ({ ...m, emergencyDepartmentOpen: e.target.checked }))} />
              Emergency Department Open
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label>ER Available <input type="number" min={0} value={facModal.emergencyBedsAvailable} onChange={(e) => setFacModal((m) => ({ ...m, emergencyBedsAvailable: e.target.value }))} className="w-full rounded-xl border px-3 py-1.5 mt-0.5" /></label>
              <label>ER Total <input type="number" min={0} value={facModal.emergencyBedsTotal} onChange={(e) => setFacModal((m) => ({ ...m, emergencyBedsTotal: e.target.value }))} className="w-full rounded-xl border px-3 py-1.5 mt-0.5" /></label>
              <label>ICU Available <input type="number" min={0} value={facModal.icuBedsAvailable} onChange={(e) => setFacModal((m) => ({ ...m, icuBedsAvailable: e.target.value }))} className="w-full rounded-xl border px-3 py-1.5 mt-0.5" /></label>
              <label>ICU Total <input type="number" min={0} value={facModal.icuBedsTotal} onChange={(e) => setFacModal((m) => ({ ...m, icuBedsTotal: e.target.value }))} className="w-full rounded-xl border px-3 py-1.5 mt-0.5" /></label>
              <label>Ventilators Avail <input type="number" min={0} value={facModal.ventilatorsAvailable} onChange={(e) => setFacModal((m) => ({ ...m, ventilatorsAvailable: e.target.value }))} className="w-full rounded-xl border px-3 py-1.5 mt-0.5" /></label>
              <label>Ventilators Total <input type="number" min={0} value={facModal.ventilatorsTotal} onChange={(e) => setFacModal((m) => ({ ...m, ventilatorsTotal: e.target.value }))} className="w-full rounded-xl border px-3 py-1.5 mt-0.5" /></label>
            </div>
            <div className="flex gap-4">
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={facModal.traumaCare} onChange={(e) => setFacModal((m) => ({ ...m, traumaCare: e.target.checked }))} /> Trauma</label>
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={facModal.cardiacCare} onChange={(e) => setFacModal((m) => ({ ...m, cardiacCare: e.target.checked }))} /> Cardiac</label>
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={facModal.maternityCare} onChange={(e) => setFacModal((m) => ({ ...m, maternityCare: e.target.checked }))} /> Maternity</label>
            </div>
            {(facModal.updateHistory || []).length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1 max-h-32 overflow-y-auto">
                <div className="font-bold text-slate-800">Staff Facility Update History</div>
                {facModal.updateHistory.slice(0, 6).map((u, idx) => (
                  <div key={idx} className="text-[11px] text-slate-600">
                    • {u.staffName} ({u.staffRole || 'Staff'}) — {u.summary} ({new Date(u.updatedAt).toLocaleString()}) [{u.reviewStatus || (u.flagged ? 'Flagged' : 'Recorded')}]
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFacModal((m) => ({ ...m, open: false }))} className="px-4 py-2 rounded-xl border font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#3949AB] text-white font-bold">Save & Verify Facilities</button>
            </div>
          </form>
        </div>
      )}

      {/* Complaint Action Modal */}
      {complaintAction.open && (
        <div className="fixed inset-0 z-[9990] bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={submitComplaintAction} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="font-bold text-lg text-slate-900">Investigate {complaintAction.item?.complaintCode}</h3>
            <select value={complaintAction.status} onChange={(e) => setComplaintAction((c) => ({ ...c, status: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm">
              <option value="Under Investigation">Under Investigation</option>
              <option value="Resolved">Resolved</option>
              <option value="Dismissed">Dismissed</option>
            </select>
            <textarea required rows={3} placeholder="Investigation remarks..." value={complaintAction.remarks} onChange={(e) => setComplaintAction((c) => ({ ...c, remarks: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-xs" />
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={complaintAction.issueWarning} onChange={(e) => setComplaintAction((c) => ({ ...c, issueWarning: e.target.checked }))} />
              Issue Formal Warning / Fine to Reported Account
            </label>
            {complaintAction.issueWarning && (
              <div className="space-y-2">
                <input type="number" min={0} placeholder="Fine Amount (₹)" value={complaintAction.fineAmount} onChange={(e) => setComplaintAction((c) => ({ ...c, fineAmount: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-xs" />
                <label className="flex items-center gap-2 text-xs font-semibold text-red-700">
                  <input type="checkbox" checked={complaintAction.suspendTarget} onChange={(e) => setComplaintAction((c) => ({ ...c, suspendTarget: e.target.checked }))} />
                  Also Suspend Target Account
                </label>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setComplaintAction({ ...complaintAction, open: false })} className="px-4 py-2 rounded-xl border text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#3949AB] text-white text-xs font-bold">Record Decision</button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Dialog for Destructive Actions */}
      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        danger
        confirmText="Yes, Remove"
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((c) => ({ ...c, open: false }))}
      />
    </DashboardLayout>
  );
}
