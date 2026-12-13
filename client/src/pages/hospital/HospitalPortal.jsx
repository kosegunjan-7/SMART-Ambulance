import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  BedDouble,
  Ambulance,
  History,
  Building2,
  Bell,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../i18n/LanguageContext';
import DashboardLayout from '../../components/layout/DashboardLayout';
import AadhaarSection from '../../components/common/AadhaarSection';
import EmptyState from '../../components/common/EmptyState';

export default function HospitalPortal() {
  const { setAccount } = useAuth();
  const { socket } = useSocket();
  const { addToast } = useToast();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [dash, setDash] = useState({ hospital: null, facility: null, incomingTrips: [], stats: {} });
  const [historyData, setHistoryData] = useState({ trips: [], ratings: [] });
  const [notifications, setNotifications] = useState([]);
  const [staffData, setStaffData] = useState({ representative: null, authorizedStaff: [] });
  const [newStaff, setNewStaff] = useState({ name: '', role: 'Emergency Doctor', staffCode: '' });

  const [facForm, setFacForm] = useState({
    emergencyDepartmentOpen: true,
    emergencyBeds: { total: 20, available: 10 },
    icuBeds: { total: 10, available: 4 },
    ventilators: { total: 6, available: 3 },
    traumaCare: true,
    cardiacCare: true,
    maternityCare: false,
    otherFacilities: '',
    staffName: '',
    staffRole: 'Hospital Admin',
  });

  const [profileForm, setProfileForm] = useState({
    hospitalName: '',
    address: '',
    contactNumber: '',
    emergencyContact: '',
    workingHours: '24/7 Emergency Services',
    departments: '',
  });
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [aadhaarConsent, setAadhaarConsent] = useState(false);
  const [aadhaarDemoAction, setAadhaarDemoAction] = useState('verify');

  const navItems = [
    { key: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { key: 'facilities', label: t('nav.facilities'), icon: BedDouble },
    { key: 'staff', label: t('nav.staffAuth'), icon: UserPlus },
    { key: 'incoming', label: t('nav.incomingAmbulances'), icon: Ambulance },
    { key: 'history', label: t('nav.hospitalHistory'), icon: History },
    { key: 'profile', label: t('nav.profile'), icon: Building2 },
    { key: 'notifications', label: t('nav.notifications'), icon: Bell },
  ];

  const loadDashboard = async () => {
    try {
      const [dashRes, staffRes] = await Promise.all([api.get('/hospital/dashboard'), api.get('/hospital/staff')]);
      const data = dashRes.data;
      setDash(data);
      setStaffData(staffRes.data);
      setAccount((prev) => ({ ...prev, ...data.hospital }));
      if (data.facility) {
        setFacForm({
          emergencyDepartmentOpen: data.facility.emergencyDepartmentOpen,
          emergencyBeds: data.facility.emergencyBeds || { total: 20, available: 10 },
          icuBeds: data.facility.icuBeds || { total: 10, available: 4 },
          ventilators: data.facility.ventilators || { total: 6, available: 3 },
          traumaCare: Boolean(data.facility.traumaCare),
          cardiacCare: Boolean(data.facility.cardiacCare),
          maternityCare: Boolean(data.facility.maternityCare),
          otherFacilities: (data.facility.otherFacilities || []).join(', '),
          staffName: data.hospital?.authorisedRepresentative?.name || '',
          staffRole: 'Hospital Admin',
        });
      }
      if (data.hospital) {
        setProfileForm({
          hospitalName: data.hospital.hospitalName || '',
          address: data.hospital.address || '',
          contactNumber: data.hospital.contactNumber || '',
          emergencyContact: data.hospital.emergencyContact || '',
          workingHours: data.hospital.workingHours || '24/7 Emergency Services',
          departments: (data.hospital.departments || []).join(', '),
        });
      }
    } catch {
      // ignore
    }
  };

  const loadHistory = async () => {
    try {
      const { data } = await api.get('/hospital/history');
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
    const onIncoming = () => {
      addToast('Incoming ambulance assigned to your hospital!', 'warning');
      loadDashboard();
    };
    const onTripUpdate = () => loadDashboard();
    socket.on('hospital:incoming_ambulance', onIncoming);
    socket.on('trip:status_update', onTripUpdate);
    socket.on('connect', onTripUpdate);
    return () => {
      socket.off('hospital:incoming_ambulance', onIncoming);
      socket.off('trip:status_update', onTripUpdate);
      socket.off('connect', onTripUpdate);
    };
  }, [socket]);

  const updateFacilities = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/hospital/facilities', {
        ...facForm,
        otherFacilities: facForm.otherFacilities.split(',').map((s) => s.trim()).filter(Boolean),
      });
      addToast(data.message, data.facility?.flaggedForReview ? 'warning' : 'success');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const addAuthorizedStaff = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/hospital/staff', newStaff);
      addToast(data.message, 'success');
      setNewStaff({ name: '', role: 'Emergency Doctor', staffCode: '' });
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const reviewUpdateEntry = async (logId, decision) => {
    try {
      const { data } = await api.post(`/hospital/facilities/review/${logId}`, {
        decision,
        reviewerName: hospital?.authorisedRepresentative?.name || 'Hospital Admin',
      });
      addToast(data.message, 'info');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDecision = async (tripId, decision) => {
    try {
      const { data } = await api.post(`/hospital/trips/${tripId}/decision`, {
        decision,
        note: decision === 'Accepted' ? 'ER team notified and bay prepared.' : 'Capacity currently unavailable.',
      });
      addToast(data.message, decision === 'Accepted' ? 'success' : 'info');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/hospital/profile', {
        ...profileForm,
        departments: profileForm.departments.split(',').map((s) => s.trim()).filter(Boolean),
      });
      addToast('Hospital profile updated.', 'success');
      loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const hospital = dash.hospital;
  const facility = dash.facility;
  const isApproved = hospital?.verificationStatus === 'Approved';
  const lastUpdatedMs = facility?.lastUpdatedAt ? Date.now() - new Date(facility.lastUpdatedAt).getTime() : 0;
  const isStale = lastUpdatedMs > 6 * 60 * 60 * 1000;

  return (
    <DashboardLayout role="hospital" navItems={navItems} activeTab={activeTab} setActiveTab={setActiveTab}>
      {loading ? (
        <div className="p-10 text-center text-sm text-slate-500">{t('common.loading')}</div>
      ) : (
        <div className="space-y-6">
          {!isApproved && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Hospital Registration Verification: {hospital?.verificationStatus}</div>
                <p className="text-xs mt-0.5">System Admin verification is required before receiving emergency transfers or updating operational facilities.</p>
              </div>
            </div>
          )}

          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-teal-200 p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-50 text-[#00897B] text-xs font-bold border border-teal-200">
                      {hospital?.category} Hospital • {hospital?.registrationNumber}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        facility?.facilityVerificationStatus === 'Verified by Admin'
                          ? 'bg-emerald-100 text-emerald-800'
                          : facility?.facilityVerificationStatus === 'Flagged for Review'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      Facilities: {facility?.facilityVerificationStatus || 'Pending Verification'}
                    </span>
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1">{hospital?.hospitalName}</h2>
                  <p className="text-xs text-slate-500">{hospital?.address}</p>
                </div>
                <div className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${isStale ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-teal-50 border-teal-200 text-teal-900'}`}>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    {t('hospital.lastUpdated')}: {facility?.lastUpdatedAt ? new Date(facility.lastUpdatedAt).toLocaleString() : '—'}
                  </div>
                  <div className="text-[11px] font-medium mt-0.5">
                    By: {facility?.updatedByStaffName || 'N/A'} ({facility?.updatedByStaffRole || 'Staff'}) {isStale ? '— ⚠ Stale (>6h)' : ''}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">{t('nav.incomingAmbulances')}</div>
                  <div className="text-2xl font-extrabold text-[#00897B] mt-1">{dash.stats.totalIncoming ?? 0}</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">ER Beds Available</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">
                    {facility?.emergencyBeds?.available ?? 0} / {facility?.emergencyBeds?.total ?? 0}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">ICU Beds Available</div>
                  <div className="text-2xl font-extrabold text-blue-700 mt-1">
                    {facility?.icuBeds?.available ?? 0} / {facility?.icuBeds?.total ?? 0}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <div className="text-xs text-slate-500">Completed Records</div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-1">{dash.stats.completedRecords ?? 0}</div>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-slate-900">{t('hospital.incomingTitle')}</h3>
                    <button onClick={() => setActiveTab('incoming')} className="text-xs font-bold text-[#00897B] hover:underline">
                      Manage all
                    </button>
                  </div>
                  {dash.incomingTrips.length === 0 ? (
                    <EmptyState title="No active incoming ambulances" />
                  ) : (
                    dash.incomingTrips.map((tr) => (
                      <div key={tr._id} className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 text-xs space-y-1.5">
                        <div className="flex justify-between font-bold text-slate-900">
                          <span>{tr.ambulanceId?.registrationNumber} ({tr.ambulanceId?.type})</span>
                          <span>ETA ~{tr.estimatedEtaMinutes || 6} min</span>
                        </div>
                        <div>{t('sos.emergencyType')}: <strong>{t(`sos.categories.${tr.requestId?.emergencyType}`, { defaultValue: tr.requestId?.emergencyType })}</strong> ({tr.requestId?.priority})</div>
                        <div>{t('common.statusLabel')}: <strong>{t(`timeline.${tr.currentStatus}`, { defaultValue: tr.currentStatus })}</strong> • {tr.hospitalDecision}</div>
                      </div>
                    ))
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-bold text-sm text-slate-900">{t('hospital.updateHistory')}</h3>
                  {(facility?.updateHistory || []).length === 0 ? (
                    <EmptyState title={t('common.noData')} />
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {facility.updateHistory.map((u) => (
                        <div key={u._id} className={`p-3 rounded-xl border text-xs ${u.flagged ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
                          <div className="flex justify-between font-semibold gap-2">
                            <span>{u.staffName} ({u.staffRole || 'Staff'})</span>
                            <span className="text-slate-400">{new Date(u.updatedAt).toLocaleString()}</span>
                          </div>
                          <p className="text-slate-600 mt-0.5">{u.summary}</p>
                          {u.flagReason && <p className="text-red-700 font-semibold mt-0.5">⚠ {u.flagReason}</p>}
                          <div className="flex items-center justify-between pt-1.5">
                            <span className="text-[11px] font-bold">Review: {u.reviewStatus}</span>
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => reviewUpdateEntry(u._id, 'Approved')} className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                                Approve
                              </button>
                              <button type="button" onClick={() => reviewUpdateEntry(u._id, 'Flagged')} className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-bold">
                                Flag
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* EMERGENCY FACILITIES MANAGEMENT TAB */}
          {activeTab === 'facilities' && (
            <form onSubmit={updateFacilities} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 max-w-3xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-extrabold text-lg text-slate-900">{t('hospital.facilitiesTitle')}</h2>
                  <p className="text-xs text-slate-500">
                    Only authorized staff can submit updates. Counts are validated and flagged if anomalous; updates require verification.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-900 border border-teal-200 text-xs font-semibold">
                  Status: {facility?.facilityVerificationStatus || 'Pending Verification'}
                </span>
              </div>

              <div className="flex items-center gap-3 p-3.5 rounded-xl bg-teal-50 border border-teal-200">
                <input
                  type="checkbox"
                  id="edOpen"
                  checked={facForm.emergencyDepartmentOpen}
                  onChange={(e) => setFacForm((f) => ({ ...f, emergencyDepartmentOpen: e.target.checked }))}
                />
                <label htmlFor="edOpen" className="text-sm font-bold text-teal-900 cursor-pointer">
                  {t('hospital.edOpenLabel')}
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                {[
                  ['emergencyBeds', 'Emergency Beds'],
                  ['icuBeds', 'ICU Beds'],
                  ['ventilators', 'Ventilators'],
                ].map(([field, title]) => (
                  <div key={field} className="p-4 rounded-xl border border-slate-200 space-y-2">
                    <div className="font-bold text-xs text-slate-800">{title}</div>
                    <div>
                      <label className="text-[11px] text-slate-500">Available</label>
                      <input
                        type="number"
                        min={0}
                        value={facForm[field]?.available ?? 0}
                        onChange={(e) =>
                          setFacForm((f) => ({ ...f, [field]: { ...f[field], available: Number(e.target.value) } }))
                        }
                        className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Total Capacity</label>
                      <input
                        type="number"
                        min={0}
                        value={facForm[field]?.total ?? 0}
                        onChange={(e) =>
                          setFacForm((f) => ({ ...f, [field]: { ...f[field], total: Number(e.target.value) } }))
                        }
                        className="w-full rounded-lg border px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-semibold">
                {[
                  ['traumaCare', 'Trauma Care Available'],
                  ['cardiacCare', 'Cardiac Care / Cath Lab'],
                  ['maternityCare', 'Maternity / Obstetric Care'],
                ].map(([k, lbl]) => (
                  <label key={k} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={facForm[k]}
                      onChange={(e) => setFacForm((f) => ({ ...f, [k]: e.target.checked }))}
                    />
                    <span>{lbl}</span>
                  </label>
                ))}
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Other Facilities (comma-separated)</label>
                  <input type="text" value={facForm.otherFacilities} onChange={(e) => setFacForm((f) => ({ ...f, otherFacilities: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Authorized Staff Member Name *</label>
                  <input
                    type="text"
                    required
                    list="authorized-staff-list"
                    value={facForm.staffName}
                    onChange={(e) => setFacForm((f) => ({ ...f, staffName: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2 text-sm"
                    placeholder="Must match an authorized staff member"
                  />
                  <datalist id="authorized-staff-list">
                    {staffData.representative?.name && <option value={staffData.representative.name} />}
                    {(staffData.authorizedStaff || []).filter((s) => s.isAuthorized).map((s, i) => (
                      <option key={i} value={s.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t('hospital.staffRoleLabel')}</label>
                  <select value={facForm.staffRole} onChange={(e) => setFacForm((f) => ({ ...f, staffRole: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm">
                    <option value="Hospital Admin">Hospital Admin</option>
                    <option value="Emergency Doctor">Emergency Doctor</option>
                    <option value="Duty Officer">Duty Officer</option>
                    <option value="Head Nurse">Head Nurse</option>
                  </select>
                </div>
              </div>

              <button type="submit" disabled={!isApproved} className="px-6 py-2.5 rounded-xl bg-[#00897B] hover:bg-teal-800 text-white text-sm font-bold disabled:opacity-50">
                {t('hospital.saveFacilitiesBtn')}
              </button>
            </form>
          )}

          {/* AUTHORIZED STAFF MANAGEMENT TAB */}
          {activeTab === 'staff' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <form onSubmit={addAuthorizedStaff} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                <h2 className="font-extrabold text-lg text-slate-900">{t('hospital.staffAuthTitle')}</h2>
                <p className="text-xs text-slate-500">Only listed authorized staff members or the hospital representative can update facility & bed records.</p>
                <input
                  required
                  placeholder="Staff / Doctor Full Name"
                  value={newStaff.name}
                  onChange={(e) => setNewStaff((s) => ({ ...s, name: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select value={newStaff.role} onChange={(e) => setNewStaff((s) => ({ ...s, role: e.target.value }))} className="rounded-xl border px-3 py-2 text-sm">
                    <option value="Hospital Admin">Hospital Admin</option>
                    <option value="Emergency Doctor">Emergency Doctor</option>
                    <option value="Duty Officer">Duty Officer</option>
                    <option value="Head Nurse">Head Nurse</option>
                  </select>
                  <input
                    placeholder="Staff ID / Code"
                    value={newStaff.staffCode}
                    onChange={(e) => setNewStaff((s) => ({ ...s, staffCode: e.target.value }))}
                    className="rounded-xl border px-3 py-2 text-sm"
                  />
                </div>
                <button type="submit" disabled={!isApproved} className="px-5 py-2.5 rounded-xl bg-[#00897B] text-white text-xs font-bold">
                  Authorize Staff Member
                </button>
              </form>

              <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
                <h3 className="font-bold text-base text-slate-900">Verified Hospital Staff List</h3>
                {staffData.representative?.name && (
                  <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs flex justify-between">
                    <span><strong>{staffData.representative.name}</strong> (Primary Representative)</span>
                    <span className="text-teal-800 font-bold">Authorized</span>
                  </div>
                )}
                {(staffData.authorizedStaff || []).map((st, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex justify-between">
                    <span><strong>{st.name}</strong> — {st.role} ({st.staffCode})</span>
                    <span className={`font-bold ${st.isAuthorized ? 'text-emerald-700' : 'text-red-700'}`}>
                      {st.isAuthorized ? 'Authorized' : 'Revoked'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* INCOMING AMBULANCES TAB */}
          {activeTab === 'incoming' && (
            <div className="space-y-4">
              <h2 className="font-extrabold text-lg text-slate-900">{t('hospital.incomingTitle')}</h2>
              {dash.incomingTrips.length === 0 ? (
                <EmptyState title="No incoming ambulances currently assigned" />
              ) : (
                dash.incomingTrips.map((tr) => (
                  <div key={tr._id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-[#00897B]">{tr.tripCode}</span>
                        <h3 className="font-extrabold text-base text-slate-900">
                          {tr.ambulanceId?.registrationNumber} ({tr.ambulanceId?.type}) — {tr.requestId?.emergencyType} ({tr.requestId?.priority})
                        </h3>
                        <p className="text-xs text-slate-600">
                          Driver: {tr.driverId?.fullName} ({tr.driverId?.phone}) • ETA ~{tr.estimatedEtaMinutes || 6} min • Status: <strong>{tr.currentStatus}</strong>
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={!isApproved}
                          onClick={() => handleDecision(tr._id, 'Rejected')}
                          className="px-3.5 py-2 rounded-xl border border-red-300 text-red-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-4 h-4" /> {t('hospital.rejectIncoming')}
                        </button>
                        <button
                          type="button"
                          disabled={!isApproved}
                          onClick={() => handleDecision(tr._id, 'Accepted')}
                          className="px-4 py-2 rounded-xl bg-[#00897B] text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-4 h-4" /> {t('hospital.acceptIncoming')}
                        </button>
                      </div>
                    </div>

                    <div className="grid md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50 border">
                        <div className="font-bold text-slate-800 mb-1">Basic Patient Info</div>
                        <div>Name: {tr.requestId?.patientName}</div>
                        <div>Age / Gender: {tr.requestId?.patientAge || '-'} / {tr.requestId?.patientGender || '-'}</div>
                        <div>Hospital Decision: <strong>{tr.hospitalDecision}</strong></div>
                      </div>

                      <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200">
                        <div className="font-bold text-teal-900 mb-1 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" /> {t('hospital.consentedMedical')}
                        </div>
                        {tr.shareMedicalHistoryConsent && tr.consentedMedicalHistory ? (
                          <div className="space-y-0.5 text-teal-900">
                            <div>Blood Group: <strong>{tr.consentedMedicalHistory.bloodGroup}</strong></div>
                            <div>Allergies: {(tr.consentedMedicalHistory.allergies || []).join(', ') || 'None'}</div>
                            <div>Conditions: {(tr.consentedMedicalHistory.chronicConditions || []).join(', ') || 'None'}</div>
                            <div>Medications: {(tr.consentedMedicalHistory.currentMedications || []).join(', ') || 'None'}</div>
                          </div>
                        ) : (
                          <div className="text-slate-600">
                            Restricted: Patient did not grant explicit medical history sharing consent for this trip.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* HISTORY & REVIEWS TAB */}
          {activeTab === 'history' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-bold text-base text-slate-900">{t('hospital.recordsTitle')}</h3>
                {historyData.trips.length === 0 ? (
                  <EmptyState title={t('common.noData')} />
                ) : (
                  historyData.trips.map((tr) => (
                    <div key={tr._id} className="p-3 rounded-xl border border-slate-200 text-xs flex justify-between">
                      <div>
                        <div className="font-bold">{tr.tripCode} — {tr.requestId?.emergencyType}</div>
                        <div className="text-slate-500">Ambulance: {tr.ambulanceId?.registrationNumber} • Driver: {tr.driverId?.fullName}</div>
                      </div>
                      <span className="font-semibold text-teal-700">{t(`timeline.${tr.currentStatus}`, { defaultValue: tr.currentStatus })}</span>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-bold text-base text-slate-900">{t('hospital.ratingsTitle')} ({hospital?.ratingAverage?.toFixed(1) || '0.0'}★)</h3>
                {historyData.ratings.length === 0 ? (
                  <EmptyState title="No reviews yet" />
                ) : (
                  historyData.ratings.map((r) => (
                    <div key={r._id} className="p-3 rounded-xl bg-slate-50 border text-xs">
                      <div className="flex justify-between font-bold">
                        <span>{r.userId?.fullName}</span>
                        <span className="text-amber-600">{r.hospitalRating || r.driverRating}★</span>
                      </div>
                      <p className="text-slate-600 mt-1">{r.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* HOSPITAL PROFILE TAB */}
          {activeTab === 'profile' && (
            <form onSubmit={saveProfile} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 max-w-2xl">
              <h2 className="font-extrabold text-lg text-slate-900">{t('hospital.profileTitle')}</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('profile.hospitalName')}</label>
                  <input type="text" value={profileForm.hospitalName} onChange={(e) => setProfileForm((p) => ({ ...p, hospitalName: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('profile.contactNo')}</label>
                  <input type="text" value={profileForm.contactNumber} onChange={(e) => setProfileForm((p) => ({ ...p, contactNumber: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('profile.helpline')}</label>
                  <input type="text" value={profileForm.emergencyContact} onChange={(e) => setProfileForm((p) => ({ ...p, emergencyContact: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('profile.workingHours')}</label>
                  <input type="text" value={profileForm.workingHours} onChange={(e) => setProfileForm((p) => ({ ...p, workingHours: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">{t('profile.address')}</label>
                  <input type="text" value={profileForm.address} onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">{t('profile.departments')}</label>
                  <input type="text" value={profileForm.departments} onChange={(e) => setProfileForm((p) => ({ ...p, departments: e.target.value }))} className="w-full rounded-xl border px-3 py-2 text-sm" />
                </div>
              </div>

              <AadhaarSection
                aadhaarNumber={aadhaarNumber}
                setAadhaarNumber={setAadhaarNumber}
                consentGiven={aadhaarConsent}
                setConsentGiven={setAadhaarConsent}
                demoAction={aadhaarDemoAction}
                setDemoAction={setAadhaarDemoAction}
                existingAadhaar={hospital?.aadhaar}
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

              <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#00897B] text-white text-sm font-bold">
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
    </DashboardLayout>
  );
}
