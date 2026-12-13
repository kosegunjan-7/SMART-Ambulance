import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Ambulance, Clock, MapPin, Phone } from 'lucide-react';
import api from '../../api/client';
import { useSocket } from '../../context/SocketContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { LANGUAGE_OPTIONS } from '../../i18n/translations';
import AmbulanceMap from '../../components/map/AmbulanceMap';
import StatusTimeline from '../../components/common/StatusTimeline';

export default function SharedTrackingPage() {
  const { token } = useParams();
  const { socket } = useSocket();
  const { t, lang, changeLanguage } = useLanguage();
  const [trip, setTrip] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get(`/public/track/${token}`);
      setTrip(data.trip);
      setTimeline(data.timeline || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  useEffect(() => {
    if (!socket || !token) return;
    socket.emit('track:join_token', token);
    const onLoc = (payload) => {
      setTrip((prev) => (prev ? { ...prev, currentAmbulanceLocation: payload.location, estimatedEtaMinutes: payload.etaMinutes } : prev));
    };
    const onStatus = () => load();
    socket.on('trip:location_update', onLoc);
    socket.on('trip:status_update', onStatus);
    return () => {
      socket.off('trip:location_update', onLoc);
      socket.off('trip:status_update', onStatus);
    };
  }, [socket, token]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center border border-slate-200 shadow-sm space-y-3">
          <h2 className="text-lg font-bold text-red-600">{t('nav.activeTrip')} Unavailable</h2>
          <p className="text-sm text-slate-600">{error}</p>
          <Link to="/" className="inline-block px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
            {t('auth.backToHome')}
          </Link>
        </div>
      </div>
    );
  }

  if (!trip) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">{t('common.loading')}</div>;
  }

  const ambLoc = trip.currentAmbulanceLocation?.coordinates || trip.ambulanceId?.location?.coordinates;
  const pickCoords = trip.pickupLocation?.coordinates;
  const hospCoords = trip.hospitalLocation?.coordinates;

  return (
    <div className="min-h-screen bg-[#F5F7FA] p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-red-100 text-red-600">
              <Ambulance className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-extrabold text-lg text-slate-900">{t('nav.activeTrip')} ({trip.tripCode})</h1>
              <p className="text-xs text-slate-500">
                Patient: {trip.requestId?.patientName} • {trip.requestId?.emergencyType} ({trip.requestId?.priority})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={lang}
              onChange={(e) => changeLanguage(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold bg-white"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>{opt.nativeName}</option>
              ))}
            </select>
            <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
              {t(`timeline.${trip.currentStatus}`, { defaultValue: trip.currentStatus })}
            </span>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            <AmbulanceMap
              center={ambLoc ? [ambLoc[1], ambLoc[0]] : [22.7196, 75.8577]}
              zoom={13}
              pickupLocation={pickCoords ? { lat: pickCoords[1], lng: pickCoords[0] } : null}
              ambulances={
                ambLoc
                  ? [
                      {
                        _id: trip.ambulanceId?._id,
                        registrationNumber: trip.ambulanceId?.registrationNumber || 'AMB',
                        type: trip.ambulanceId?.type || 'BLS',
                        status: 'Busy',
                        location: { coordinates: ambLoc },
                      },
                    ]
                  : []
              }
              hospitals={trip.hospitalId ? [trip.hospitalId] : []}
              routeFrom={ambLoc ? { lat: ambLoc[1], lng: ambLoc[0] } : null}
              routeTo={
                ['Patient Onboard', 'Reached Hospital'].includes(trip.currentStatus) && hospCoords
                  ? { lat: hospCoords[1], lng: hospCoords[0] }
                  : pickCoords
                  ? { lat: pickCoords[1], lng: pickCoords[0] }
                  : null
              }
              height="420px"
            />
          </div>

          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5 text-sm">
              <h3 className="font-bold text-slate-900">Assigned Ambulance & Driver</h3>
              <div className="text-xs text-slate-600 space-y-1">
                <div><strong>Vehicle:</strong> {trip.ambulanceId?.registrationNumber} ({trip.ambulanceId?.type})</div>
                <div><strong>Driver:</strong> {trip.driverId?.fullName}</div>
                <div className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {trip.driverId?.phone}</div>
                <div className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> ETA: ~{trip.estimatedEtaMinutes || 5} min</div>
                {trip.hospitalId?.hospitalName && (
                  <div className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {trip.hospitalId?.hospitalName}</div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-sm text-slate-900 mb-3">{t('timeline.title')}</h3>
              <StatusTimeline currentStatus={trip.currentStatus} logs={timeline} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
