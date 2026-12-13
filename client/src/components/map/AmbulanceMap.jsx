import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Search, X, Crosshair, ZoomIn, ZoomOut, MapPin, AlertCircle, RotateCcw } from 'lucide-react';
import api from '../../api/client';
import { useLanguage } from '../../i18n/LanguageContext';

const INDORE_DEFAULT_CENTER = [22.7196, 75.8577];

function createDivIcon(label, bgColor, emoji) {
  return L.divIcon({
    className: 'custom-map-pin',
    html: `<div style="display:flex;align-items:center;gap:4px;background:${bgColor};color:#fff;padding:4px 8px;border-radius:9999px;font-size:11px;font-weight:700;box-shadow:0 3px 10px rgba(0,0,0,0.28);white-space:nowrap;border:2px solid #fff;">
      <span>${emoji}</span><span>${label}</span>
    </div>`,
    iconSize: [120, 28],
    iconAnchor: [24, 14],
  });
}

function ClickSelector({ onSelectLocation }) {
  useMapEvents({
    click(e) {
      if (onSelectLocation) {
        onSelectLocation({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    },
  });
  return null;
}

function MapController({ center, zoom, mapRef }) {
  const map = useMap();
  useEffect(() => {
    if (mapRef) mapRef.current = map;
  }, [map]);

  useEffect(() => {
    if (center && Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      map.setView(center, zoom || map.getZoom(), { animate: false });
    }
  }, [center?.[0], center?.[1], zoom]);

  return null;
}

/**
 * Interactive Leaflet + OpenStreetMap + Nominatim Search + OSRM Route Map (Indore & India Default)
 */
export default function AmbulanceMap({
  center = INDORE_DEFAULT_CENTER,
  zoom = 12,
  pickupLocation = null,
  pickupAddress = '',
  destinationLocation = null,
  destinationAddress = '',
  ambulances = [],
  hospitals = [],
  routeFrom = null,
  routeTo = null,
  extraRoutes = [], // Optional array of { from: {lat, lng}, to: {lat, lng} } for Admin live trips
  onSelectLocation = null,
  onSelectMarker = null,
  onDetectLocation = null,
  detectingGps = false,
  gpsError = '',
  enableSearch = false,
  searchPlaceholderOverride = '',
  height = '390px',
}) {
  const { t } = useLanguage();
  const mapRef = useRef(null);
  const [routeCoords, setRouteCoords] = useState([]);
  const [routeMeta, setRouteMeta] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchNotice, setSearchNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function fetchRoute() {
      if (!routeFrom || !routeTo) {
        setRouteCoords([]);
        setRouteMeta(null);
        return;
      }
      try {
        const { data } = await api.get('/public/route', {
          params: {
            fromLat: routeFrom.lat,
            fromLng: routeFrom.lng,
            toLat: routeTo.lat,
            toLng: routeTo.lng,
          },
        });
        const r = data.route;
        if (!cancelled && r) {
          const coords = (r.coordinates || []).map(([lng, lat]) => [lat, lng]);
          setRouteCoords(
            coords.length > 1
              ? coords
              : [
                  [routeFrom.lat, routeFrom.lng],
                  [routeTo.lat, routeTo.lng],
                ]
          );
          setRouteMeta({
            distanceKm: r.distanceKm,
            durationMin: r.etaMinutes,
            source: r.distanceSource,
          });
        }
      } catch {
        if (!cancelled) {
          setRouteCoords([
            [routeFrom.lat, routeFrom.lng],
            [routeTo.lat, routeTo.lng],
          ]);
        }
      }
    }
    fetchRoute();
    return () => {
      cancelled = true;
    };
  }, [routeFrom?.lat, routeFrom?.lng, routeTo?.lat, routeTo?.lng]);

  useEffect(() => {
    if (!enableSearch) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setSearchNotice('');
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchNotice('');
      try {
        const { data } = await api.get('/public/geocode/search', { params: { q } });
        const list = data.results || [];
        setSuggestions(list);
        if (list.length === 0) setSearchNotice(t('map.noSearchResults'));
      } catch {
        setSearchNotice('Search service temporarily unavailable.');
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, enableSearch]);

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchNotice('');
    try {
      const { data } = await api.get('/public/geocode/search', { params: { q } });
      const list = data.results || [];
      setSuggestions(list);
      if (list.length === 0) {
        setSearchNotice(t('map.noSearchResults'));
      } else if (list.length === 1) {
        selectSuggestion(list[0]);
      }
    } catch {
      setSearchNotice('Location search failed. You can click directly on the map.');
    } finally {
      setSearching(false);
    }
  };

  const selectSuggestion = (item) => {
    setSuggestions([]);
    setSearchQuery(item.displayName);
    setSearchNotice('');
    if (onSelectLocation) {
      onSelectLocation({ lat: item.lat, lng: item.lng, address: item.displayName });
    }
    if (mapRef.current) {
      mapRef.current.setView([item.lat, item.lng], 14, { animate: true });
    }
  };

  return (
    <div className="space-y-2.5">
      {enableSearch && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-2 relative z-[450]">
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholderOverride || t('map.searchPlaceholder')}
                className="w-full rounded-xl border border-slate-300 pl-9 pr-8 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSuggestions([]);
                    setSearchNotice('');
                  }}
                  title={t('map.clearSearch')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={searching}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
            >
              {searching ? '...' : t('map.searchBtn')}
            </button>

            {onDetectLocation && (
              <button
                type="button"
                onClick={onDetectLocation}
                disabled={detectingGps}
                className="px-3.5 py-2 rounded-xl bg-[#D32F2F] hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Crosshair className="w-3.5 h-3.5" />
                {detectingGps ? t('map.detecting') : t('map.detectMyLocation')}
              </button>
            )}
          </form>

          {suggestions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100 max-h-52 overflow-y-auto">
              {suggestions.map((item) => (
                <button
                  key={item.placeId}
                  type="button"
                  onClick={() => selectSuggestion(item)}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 flex items-start gap-2"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#D32F2F] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-slate-900">{item.displayName}</div>
                    <div className="text-[10px] text-slate-500">
                      {item.city ? `${item.city}, ` : ''}{item.state || 'India'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {searchNotice && <p className="text-xs text-amber-700 font-medium">{searchNotice}</p>}

          {gpsError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" /> {gpsError}
              </span>
              {onDetectLocation && (
                <button
                  type="button"
                  onClick={onDetectLocation}
                  className="px-2.5 py-1 rounded-lg bg-white border border-red-300 text-red-700 font-bold inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" /> {t('map.retryGps')}
                </button>
              )}
            </div>
          )}

          {pickupAddress && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-700 truncate">
                <strong>{t('map.selectedLocation')}:</strong> {pickupAddress}
              </span>
              {pickupLocation && (
                <span className="font-mono text-[11px] text-slate-500">
                  {pickupLocation.lat.toFixed(4)}, {pickupLocation.lng.toFixed(4)}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xs">
        {routeMeta && (
          <div className="absolute top-3 right-3 z-[400] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md">
            Route ({routeMeta.source}): {routeMeta.distanceKm} km • ~{routeMeta.durationMin} min
          </div>
        )}

        <div className="absolute top-3 left-3 z-[400] flex flex-col gap-1">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="p-1.5 rounded-lg bg-white border border-slate-200 shadow-sm hover:bg-slate-50 text-slate-700"
            title="Zoom In"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="p-1.5 rounded-lg bg-white border border-slate-200 shadow-sm hover:bg-slate-50 text-slate-700"
            title="Zoom Out"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
        </div>

        {onSelectLocation && (
          <div className="absolute bottom-3 left-3 z-[400] bg-white/95 border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-sm">
            {t('map.clickOrDrag')}
          </div>
        )}

        <MapContainer center={center} zoom={zoom} zoomControl={false} zoomAnimation={false} fadeAnimation={false} style={{ height, width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapController center={center} zoom={zoom} mapRef={mapRef} />
          <ClickSelector onSelectLocation={onSelectLocation} />

          {pickupLocation && (
            <Marker
              position={[pickupLocation.lat, pickupLocation.lng]}
              draggable={Boolean(onSelectLocation)}
              eventHandlers={{
                dragend: (e) => {
                  const pos = e.target.getLatLng();
                  onSelectLocation?.({ lat: pos.lat, lng: pos.lng });
                },
              }}
              icon={createDivIcon('Pickup', '#D32F2F', '📍')}
            >
              <Popup>
                <strong>Pickup Location</strong>
                <br />
                {pickupAddress || `${pickupLocation.lat.toFixed(4)}, ${pickupLocation.lng.toFixed(4)}`}
              </Popup>
            </Marker>
          )}

          {destinationLocation && (
            <Marker
              position={[destinationLocation.lat, destinationLocation.lng]}
              icon={createDivIcon('Destination', '#2E7D32', '🏁')}
            >
              <Popup>
                <strong>Destination</strong>
                <br />
                {destinationAddress || `${destinationLocation.lat.toFixed(4)}, ${destinationLocation.lng.toFixed(4)}`}
              </Popup>
            </Marker>
          )}

          {ambulances.map((amb) => {
            const coords = amb.location?.coordinates;
            if (!coords) return null;
            const color =
              amb.status === 'Available' ? '#1565C0' : amb.status === 'Busy' ? '#F9A825' : '#64748B';
            return (
              <Marker
                key={amb._id || amb.ambulanceId || amb.registrationNumber}
                position={[coords[1], coords[0]]}
                eventHandlers={{
                  click: () => onSelectMarker?.({ kind: 'ambulance', data: amb }),
                }}
                icon={createDivIcon(`${amb.type} ${amb.registrationNumber.slice(-4)}`, color, '🚑')}
              >
                <Popup>
                  <div className="text-xs space-y-1">
                    <div className="font-bold">
                      {amb.registrationNumber} ({amb.type})
                    </div>
                    <div>Status: {amb.status || 'Available'}</div>
                    {(amb.driverName || amb.driverId?.fullName) && (
                      <div>Driver: {amb.driverName || amb.driverId?.fullName}</div>
                    )}
                    {amb.distanceKm !== undefined && <div>Road Distance: {amb.distanceKm} km</div>}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {hospitals.map((h) => {
            const hosp = h.hospital || h;
            const coords = hosp.location?.coordinates;
            if (!coords) return null;
            return (
              <Marker
                key={hosp._id}
                position={[coords[1], coords[0]]}
                eventHandlers={{
                  click: () => onSelectMarker?.({ kind: 'hospital', data: h }),
                }}
                icon={createDivIcon(hosp.hospitalName.split(' ')[0], '#00897B', '🏥')}
              >
                <Popup>
                  <div className="text-xs space-y-1">
                    <div className="font-bold">{hosp.hospitalName}</div>
                    <div>Category: {hosp.category}</div>
                    <div>{hosp.address}</div>
                    {h.distanceKm !== undefined && <div>Road Distance: {h.distanceKm} km (~{h.etaMinutes} min)</div>}
                    {h.facility && (
                      <div className="text-teal-700 font-semibold">
                        ER Beds: {h.facility.emergencyBeds?.available ?? '?'} | ICU: {h.facility.icuBeds?.available ?? '?'}
                      </div>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })}

          {routeCoords.length > 1 && (
            <Polyline positions={routeCoords} pathOptions={{ color: '#1565C0', weight: 5, opacity: 0.85 }} />
          )}

          {extraRoutes.map((er, idx) =>
            er.from && er.to ? (
              <Polyline
                key={idx}
                positions={[
                  [er.from.lat, er.from.lng],
                  [er.to.lat, er.to.lng],
                ]}
                pathOptions={{ color: '#D32F2F', weight: 3, dashArray: '6 6', opacity: 0.8 }}
              />
            ) : null
          )}
        </MapContainer>
      </div>
    </div>
  );
}
