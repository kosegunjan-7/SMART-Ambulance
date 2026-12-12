import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';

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

function Recenter({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      map.setView(center, map.getZoom(), { animate: true });
    }
  }, [center?.[0], center?.[1]]);
  return null;
}

/**
 * Interactive Leaflet + OpenStreetMap + OSRM Route Map
 */
export default function AmbulanceMap({
  center = [28.6139, 77.209],
  pickupLocation = null, // { lat, lng }
  ambulances = [],
  hospitals = [],
  routeFrom = null, // { lat, lng }
  routeTo = null,   // { lat, lng }
  onSelectLocation = null,
  height = '380px',
}) {
  const [routeCoords, setRouteCoords] = useState([]);
  const [routeMeta, setRouteMeta] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchOsrmRoute() {
      if (!routeFrom || !routeTo) {
        setRouteCoords([]);
        setRouteMeta(null);
        return;
      }
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${routeFrom.lng},${routeFrom.lat};${routeTo.lng},${routeTo.lat}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const data = await res.json();
        if (!cancelled && data.routes?.[0]) {
          const coords = data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          setRouteCoords(coords);
          setRouteMeta({
            distanceKm: (data.routes[0].distance / 1000).toFixed(1),
            durationMin: Math.max(1, Math.round(data.routes[0].duration / 60)),
          });
        } else if (!cancelled) {
          setRouteCoords([
            [routeFrom.lat, routeFrom.lng],
            [routeTo.lat, routeTo.lng],
          ]);
        }
      } catch {
        // Fallback straight polyline if offline / OSRM unreachable
        if (!cancelled) {
          setRouteCoords([
            [routeFrom.lat, routeFrom.lng],
            [routeTo.lat, routeTo.lng],
          ]);
        }
      }
    }
    fetchOsrmRoute();
    return () => {
      cancelled = true;
    };
  }, [routeFrom?.lat, routeFrom?.lng, routeTo?.lat, routeTo?.lng]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xs">
      {routeMeta && (
        <div className="absolute top-3 right-3 z-[400] bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-md">
          OSRM Route: {routeMeta.distanceKm} km • ~{routeMeta.durationMin} min
        </div>
      )}
      {onSelectLocation && (
        <div className="absolute bottom-3 left-3 z-[400] bg-white/95 border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-sm">
          Click anywhere on map to set pickup location
        </div>
      )}

      <MapContainer center={center} zoom={13} style={{ height, width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter center={center} />
        <ClickSelector onSelectLocation={onSelectLocation} />

        {pickupLocation && (
          <Marker
            position={[pickupLocation.lat, pickupLocation.lng]}
            icon={createDivIcon('Pickup', '#D32F2F', '📍')}
          >
            <Popup>
              <strong>Pickup / Patient Location</strong>
              <br />
              {pickupLocation.lat.toFixed(4)}, {pickupLocation.lng.toFixed(4)}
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
              icon={createDivIcon(`${amb.type} ${amb.registrationNumber.slice(-4)}`, color, '🚑')}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <div className="font-bold">
                    {amb.registrationNumber} ({amb.type})
                  </div>
                  <div>Status: {amb.status || 'Available'}</div>
                  {amb.driverName && <div>Driver: {amb.driverName}</div>}
                  {amb.distanceKm !== undefined && <div>Distance: {amb.distanceKm} km</div>}
                  <div className="text-[10px] text-amber-700 font-semibold">DEMO GPS DATA</div>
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
              icon={createDivIcon(hosp.hospitalName.split(' ')[0], '#00897B', '🏥')}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <div className="font-bold">{hosp.hospitalName}</div>
                  <div>Category: {hosp.category}</div>
                  <div>{hosp.address}</div>
                  {h.facility && (
                    <div className="text-teal-700 font-semibold">
                      ER Beds: {h.facility.emergencyBeds?.available ?? '?'} | ICU: {h.facility.icuBeds?.available ?? '?'} (DEMO)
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
      </MapContainer>
    </div>
  );
}
