import React, { useEffect, useState } from 'react';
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
  const [complaintsData, setComplaintsData] = useState({ complaints: [], flaggedRequests: [], reportedRatings: [], warnings: [] });
  const [fareConfig, setFareConfig] = useState({});
  const [reports, setReports] = useState({ trips: [], requests: [], complaints: [], ratings: [], drivers: [], hospitals: [] });
  const [auditLogs, setAuditLogs] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Quick Add Forms
  const [newAmb, setNewAmb] = useState({ registrationNumber: '', type: 'BLS', modelName: '', lat: '28.625', lng: '77.215' });
  const [newHosp, setNewHosp] = useState({ hospitalName: '', registrationNumber: '', category: 'Private', address: '', contactNumber: '', email: '', representativeName: '' });
  const [announcement, setAnnouncement] = useState({ targetGroup: 'all', title: '', message: '' });

  // Complaint action modal state
  const [complaintAction, setComplaintAction] = useState({ open: false, item: null, status: 'Resolved', remarks: '', issueWarning: false, fineAmount: 0, suspendTarget: false });

  const navItems = [
    { key: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { key: 'monitor', label: t('nav.liveMonitor'), icon: Map },
    { key: 'users', label: t('nav.usersManage'), icon: Users },
    { key: 'drivers', label: t('nav.driversManage'), icon: Ambulance },
    { key: 'hospitals', label: t('nav.hospitalsManage'), icon: Building2 },
    { key: 'complaints', label: t('nav.complaintsManage'), icon: ShieldAlert },
    { key: 'fares', label: t('nav.fareConfig'), icon: IndianRupee },
    { key: 'reports', label: t('nav.reports'), icon: FileBarChart },
    { key: 'announcements', label: t('nav.announcements'), icon: Megaphone },
    { key: 'notifications', label: t('nav.notifications'), icon: Bell },
    { key: 'profile', label: t('nav.profile'), icon: User },
  ];

  const loadAll = async () => {
    try {
      const [dRes, mRes, uRes, drRes, hRes, cRes, fRes, rRes, aRes, nRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/live-monitor'),
        api.get('/admin/users'),
        api.get('/admin/drivers'),
        api.get('/admin/hospitals'),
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

  const verifyHospital = async (id, verificationStatus) => {
    try {
      await api.patch(`/admin/hospitals/${id}/verify`, { verificationStatus });
      addToast(`Hospital marked ${verificationStatus}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const addAmbulance = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/ambulances', newAmb);
      addToast('Ambulance added to fleet.', 'success');
      setNewAmb({ registrationNumber: '', type: 'BLS', modelName: '', lat: '28.625', lng: '77.215' });
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const addHospital = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/hospitals', newHosp);
      addToast('Hospital created and approved.', 'success');
      setNewHosp({ hospitalName: '', registrationNumber: '', category: 'Private', address: '', contactNumber: '', email: '', representativeName: '' });
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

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

  const s = dash.stats || {};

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
                  ['Active SOS', s.activeRequests, 'text-red-600'],
                  ['Completed Trips', s.completedTrips, 'text-slate-900'],
                  ['Pending Drivers', s.pendingDriverVerifications, 'text-amber-700'],
                  ['Pending Hospitals', s.pendingHospitalVerifications, 'text-amber-700'],
                  ['Complaints', s.totalComplaints, 'text-red-700'],
                  ['Flagged SOS', s.flaggedSosCount, 'text-orange-700'],
                  ['Avg Response', `${s.avgResponseMinutes || 8} min`, 'text-indigo-700'],
                  ['Cancellations', s.cancelledCount, 'text-slate-600'],
                ].map(([label, val, color]) => (
                  <div key={label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                    <div className="text-[11px] font-medium text-slate-500">{label}</div>
                    <div className={`text-lg font-extrabold mt-1 ${color}`}>{val ?? 0}</div>
                  </div>
                ))}
              </div>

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

          {/* LIVE MONITORING MAP */}
          {activeTab === 'monitor' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-extrabold text-lg text-slate-900">Live Fleet, Active SOS & Hospital Monitor (DEMO DATA)</h2>
                  <p className="text-xs text-slate-500">
                    Blue: Available • Amber: Busy • Slate: Offline • Green Pin: Hospitals • Red Pin: Active SOS
                  </p>
                </div>
              </div>
              <AmbulanceMap
                center={[28.6139, 77.209]}
                ambulances={monitor.ambulances}
                hospitals={monitor.hospitals}
                pickupLocation={
                  monitor.activeRequests[0]?.pickupLocation?.coordinates
                    ? {
                        lat: monitor.activeRequests[0].pickupLocation.coordinates[1],
                        lng: monitor.activeRequests[0].pickupLocation.coordinates[0],
                      }
                    : null
                }
                height="460px"
              />
            </div>
          )}

          {/* USERS MANAGEMENT */}
          {activeTab === 'users' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h2 className="font-extrabold text-lg text-slate-900">Registered Users Management</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 uppercase">
                    <tr>
                      <th className="p-3">Name</th>
                      <th className="p-3">Contact</th>
                      <th className="p-3">Aadhaar (Masked)</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u._id}>
                        <td className="p-3 font-bold">{u.fullName}</td>
                        <td className="p-3">{u.email} • {u.phone}</td>
                        <td className="p-3">{u.aadhaar?.maskedNumber || 'None'} ({u.aadhaar?.verificationStatus})</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded-full font-bold ${u.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                            {u.status}
                          </span>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u)}
                            className={`px-3 py-1 rounded-lg font-bold ${u.status === 'active' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}
                          >
                            {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DRIVERS & AMBULANCE FLEET */}
          {activeTab === 'drivers' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">Driver Verification & Moderation</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="p-3">Driver</th>
                        <th className="p-3">DL & RC Docs</th>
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
                            <div className="text-slate-500">{d.drivingLicenceDoc} | {d.vehicleRcDoc}</div>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full font-bold ${d.verificationStatus === 'Approved' ? 'bg-emerald-100 text-emerald-800' : d.verificationStatus === 'Rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                              {d.verificationStatus}
                            </span>
                          </td>
                          <td className="p-3">{d.ratingAverage?.toFixed(1) || '0'}★ • Warn: {d.warningsCount} (₹{d.finesTotal})</td>
                          <td className="p-3 flex flex-wrap gap-1.5">
                            <button onClick={() => verifyDriver(d._id, 'Approved')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">Approve</button>
                            <button onClick={() => verifyDriver(d._id, 'Rejected')} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Reject</button>
                            <button onClick={() => toggleDriverSuspend(d)} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
                              {d.status === 'active' ? 'Suspend' : 'Reactivate'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form onSubmit={addAmbulance} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-bold text-sm text-slate-900">Add New Ambulance Record</h3>
                <div className="grid sm:grid-cols-5 gap-2.5 text-xs">
                  <input required placeholder="Reg No (DL-01-AMB-2001)" value={newAmb.registrationNumber} onChange={(e) => setNewAmb((a) => ({ ...a, registrationNumber: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <select value={newAmb.type} onChange={(e) => setNewAmb((a) => ({ ...a, type: e.target.value }))} className="rounded-lg border px-3 py-2">
                    <option value="BLS">BLS</option>
                    <option value="ALS">ALS</option>
                  </select>
                  <input required placeholder="Model Name" value={newAmb.modelName} onChange={(e) => setNewAmb((a) => ({ ...a, modelName: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <input placeholder="Lat" value={newAmb.lat} onChange={(e) => setNewAmb((a) => ({ ...a, lat: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <button type="submit" className="rounded-lg bg-[#3949AB] text-white font-bold px-3 py-2">Add Ambulance</button>
                </div>
              </form>
            </div>
          )}

          {/* HOSPITALS MANAGEMENT */}
          {activeTab === 'hospitals' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">Hospitals Verification & Facilities</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 uppercase text-slate-600">
                      <tr>
                        <th className="p-3">Hospital</th>
                        <th className="p-3">Reg & Docs</th>
                        <th className="p-3">Facilities (DEMO)</th>
                        <th className="p-3">Verification</th>
                        <th className="p-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {hospitals.map((h) => (
                        <tr key={h._id}>
                          <td className="p-3">
                            <div className="font-bold">{h.hospitalName}</div>
                            <div className="text-slate-500">{h.category} • {h.ratingAverage?.toFixed(1) || '0'}★</div>
                          </td>
                          <td className="p-3">{h.registrationNumber}<div className="text-slate-500">{(h.supportingDocs || []).join(', ')}</div></td>
                          <td className="p-3">
                            ER: {h.facility?.emergencyBeds?.available ?? 0} | ICU: {h.facility?.icuBeds?.available ?? 0}
                            <div className="text-[10px] text-slate-400">Updated: {h.facility?.lastUpdatedAt ? new Date(h.facility.lastUpdatedAt).toLocaleString() : 'N/A'}</div>
                          </td>
                          <td className="p-3">
                            <span className={`px-2 py-0.5 rounded-full font-bold ${h.verificationStatus === 'Approved' ? 'bg-emerald-100 text-emerald-800' : h.verificationStatus === 'Rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                              {h.verificationStatus}
                            </span>
                          </td>
                          <td className="p-3 flex gap-1.5">
                            <button onClick={() => verifyHospital(h._id, 'Approved')} className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">Approve</button>
                            <button onClick={() => verifyHospital(h._id, 'Rejected')} className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Reject</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <form onSubmit={addHospital} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-bold text-sm text-slate-900">Add Hospital Directly (Auto-Approved)</h3>
                <div className="grid sm:grid-cols-4 gap-2.5 text-xs">
                  <input required placeholder="Hospital Name" value={newHosp.hospitalName} onChange={(e) => setNewHosp((h) => ({ ...h, hospitalName: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <input required placeholder="Reg Number" value={newHosp.registrationNumber} onChange={(e) => setNewHosp((h) => ({ ...h, registrationNumber: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <select value={newHosp.category} onChange={(e) => setNewHosp((h) => ({ ...h, category: e.target.value }))} className="rounded-lg border px-3 py-2">
                    <option value="Private">Private</option>
                    <option value="Government">Government</option>
                  </select>
                  <input required placeholder="Address" value={newHosp.address} onChange={(e) => setNewHosp((h) => ({ ...h, address: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <input required placeholder="Phone" value={newHosp.contactNumber} onChange={(e) => setNewHosp((h) => ({ ...h, contactNumber: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <input required type="email" placeholder="Email" value={newHosp.email} onChange={(e) => setNewHosp((h) => ({ ...h, email: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <input required placeholder="Rep Name" value={newHosp.representativeName} onChange={(e) => setNewHosp((h) => ({ ...h, representativeName: e.target.value }))} className="rounded-lg border px-3 py-2" />
                  <button type="submit" className="rounded-lg bg-[#3949AB] text-white font-bold px-3 py-2">Add Hospital</button>
                </div>
              </form>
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
                      <button
                        type="button"
                        onClick={() => setComplaintAction({ open: true, item: c, status: 'Resolved', remarks: '', issueWarning: false, fineAmount: 0, suspendTarget: false })}
                        className="px-3.5 py-2 rounded-xl bg-[#3949AB] text-white font-bold"
                      >
                        Investigate / Act
                      </button>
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
              {notifications.map((n) => (
                <div key={n._id} className="p-3.5 rounded-xl border border-slate-200 text-xs">
                  <div className="font-bold">{n.title}</div>
                  <p className="text-slate-600">{n.message}</p>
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
              <div><strong>Aadhaar (Masked Demo):</strong> {account?.aadhaar?.maskedNumber || 'N/A'} ({account?.aadhaar?.verificationStatus})</div>
            </div>
          )}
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
    </DashboardLayout>
  );
}
