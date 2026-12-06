import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertCircle,
  Clock,
  Crosshair,
  ExternalLink,
  Loader2,
  Navigation,
  Phone,
  Radio,
  Search,
  Star,
  Video,
} from 'lucide-react';
import type {
  ClinicBranch,
  ClinicLocation,
  ConsultationMode,
  Doctor,
  SlotOccurrence,
  UserLocation,
} from '../types/healthcare';
import {
  calculateDistanceKm,
  formatDistanceLabel,
  formatReadableDate,
  formatSlotForTimezone,
  getClinicOpenStatus,
  getDirectionsUrl,
} from '../utils/dateUtils';
import { forwardGeocodeQuery, reverseGeocodeCoords } from '../utils/geocoding';
import { getBranchPinColor, SPECIALTY_THEMES } from '../utils/specialtyTheme';
import { DoctorAvatar } from './DoctorAvatar';

interface ClinicMapViewProps {
  doctors: Doctor[];
  activeBranches: ClinicLocation[];
  selectedHospitalId?: string | 'All';
  onSelectHospital?: (hospitalId: string | 'All') => void;
  onViewHospitalDoctors?: (hospitalId: string) => void;
  userLocation: UserLocation;
  radiusKm: number;
  onUpdateRadiusKm?: (km: number) => void;
  timezoneId: string;
  showTimezoneConverted: boolean;
  onUpdateLocation: (loc: UserLocation) => void;
  getDistanceToBranchKm: (branch: ClinicBranch) => number;
  getNextAvailableSlots: (
    doctorId: string,
    limit?: number,
    requiredMode?: ConsultationMode
  ) => SlotOccurrence[];
  onOpenBooking: (
    doctor: Doctor,
    slot?: SlotOccurrence,
    mode?: ConsultationMode,
    branch?: ClinicBranch
  ) => void;
}

const PIN_HEX_COLORS = [
  '#4F46E5', // Indigo
  '#7C3AED', // Violet
  '#059669', // Emerald
  '#E11D48', // Rose
  '#0284C7', // Sky
  '#D97706', // Amber
];

function getPinHex(colorIndex?: number, name = ''): string {
  if (typeof colorIndex === 'number' && colorIndex >= 0) {
    return PIN_HEX_COLORS[colorIndex % PIN_HEX_COLORS.length];
  }
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PIN_HEX_COLORS[h % PIN_HEX_COLORS.length];
}

function buildUserDivIcon(label: string): L.DivIcon {
  const safeShort = label.replace(/[<>&"']/g, '').slice(0, 26);
  return L.divIcon({
    className: 'leaflet-div-icon',
    iconSize: [152, 48],
    iconAnchor: [76, 22],
    popupAnchor: [0, -18],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
          <span class="mediconnect-user-pulse" style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.38);"></span>
          <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#2563EB;border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(37,99,235,0.5);"></span>
        </div>
        <span style="margin-top:2px;padding:2px 8px;border-radius:9999px;background:#1E3A8A;color:#FFFFFF;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.28);">
          You Are Here${safeShort ? ` · ${safeShort}` : ''}
        </span>
      </div>
    `,
  });
}

function buildHospitalDivIcon(
  shortName: string,
  distanceKm: number,
  hex: string,
  isSelected: boolean
): L.DivIcon {
  const safeName = shortName.replace(/[<>&"']/g, '');
  const distText = `${distanceKm.toFixed(1)} km`;
  const bg = isSelected ? hex : '#FFFFFF';
  const textColor = isSelected ? '#FFFFFF' : '#0F172A';
  const subColor = isSelected ? 'rgba(255,255,255,0.9)' : '#475569';
  const borderColor = isSelected ? '#FFFFFF' : hex;
  const badgeBg = isSelected ? '#FFFFFF' : hex;
  const badgeColor = isSelected ? hex : '#FFFFFF';
  const ringShadow = isSelected
    ? `0 0 0 4px ${hex}40, 0 8px 18px rgba(15,23,42,0.25)`
    : '0 4px 12px rgba(15,23,42,0.16)';

  return L.divIcon({
    className: 'leaflet-div-icon',
    iconSize: [164, 44],
    iconAnchor: [82, 40],
    popupAnchor: [0, -36],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <div style="background:${bg};color:${textColor};border:2px solid ${borderColor};border-radius:12px;padding:4px 9px;box-shadow:${ringShadow};display:flex;align-items:center;gap:6px;white-space:nowrap;transition:transform 150ms;">
          <span style="width:18px;height:18px;border-radius:6px;background:${badgeBg};color:${badgeColor};display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;line-height:1;flex-shrink:0;">+</span>
          <div style="line-height:1.15;text-align:left;">
            <div style="font-size:11px;font-weight:700;">${safeName}</div>
            <div style="font-size:10px;font-weight:600;color:${subColor};font-variant-numeric:tabular-nums;">${distText}</div>
          </div>
        </div>
        <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:6px solid ${borderColor};margin-top:-1px;"></div>
      </div>
    `,
  });
}

const RADIUS_STEPS = [2, 5, 10, 25];

export function ClinicMapView({
  doctors,
  activeBranches,
  selectedHospitalId = 'All',
  onSelectHospital,
  onViewHospitalDoctors,
  userLocation,
  radiusKm,
  onUpdateRadiusKm,
  timezoneId,
  showTimezoneConverted,
  onUpdateLocation,
  getDistanceToBranchKm,
  getNextAvailableSlots,
  onOpenBooking,
}: ClinicMapViewProps) {
  const sortedBranches = useMemo(() => {
    return [...activeBranches].sort(
      (a, b) => getDistanceToBranchKm(a.name) - getDistanceToBranchKm(b.name)
    );
  }, [activeBranches, getDistanceToBranchKm]);

  const [selectedBranchName, setSelectedBranchName] = useState<ClinicBranch>(() => {
    if (selectedHospitalId && selectedHospitalId !== 'All') {
      const match = activeBranches.find((b) => b.id === selectedHospitalId);
      if (match) return match.name;
    }
    return sortedBranches[0]?.name ?? '';
  });
  const [isWatchingGps, setIsWatchingGps] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);
  const [quickSearch, setQuickSearch] = useState('');
  const [searchingFallback, setSearchingFallback] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const branchMarkersRef = useRef<Record<string, L.Marker>>({});
  const watchIdRef = useRef<number | null>(null);
  const watchTimeoutRef = useRef<number | null>(null);
  const lastGeocodedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const lastFittedViewKeyRef = useRef<string>('');

  const onOpenBookingRef = useRef(onOpenBooking);
  onOpenBookingRef.current = onOpenBooking;
  const getNextSlotsRef = useRef(getNextAvailableSlots);
  getNextSlotsRef.current = getNextAvailableSlots;
  const onUpdateLocationRef = useRef(onUpdateLocation);
  onUpdateLocationRef.current = onUpdateLocation;
  const onSelectHospitalRef = useRef(onSelectHospital);
  onSelectHospitalRef.current = onSelectHospital;
  const onViewHospitalDoctorsRef = useRef(onViewHospitalDoctors);
  onViewHospitalDoctorsRef.current = onViewHospitalDoctors;

  useEffect(() => {
    if (selectedHospitalId && selectedHospitalId !== 'All') {
      const match = activeBranches.find((b) => b.id === selectedHospitalId);
      if (match && match.name !== selectedBranchName) {
        setSelectedBranchName(match.name);
        return;
      }
    }
    if (
      sortedBranches.length > 0 &&
      !sortedBranches.some((b) => b.name === selectedBranchName)
    ) {
      setSelectedBranchName(sortedBranches[0].name);
    }
  }, [activeBranches, selectedBranchName, selectedHospitalId, sortedBranches]);

  const selectedBranch: ClinicLocation | undefined =
    (selectedHospitalId && selectedHospitalId !== 'All'
      ? activeBranches.find((b) => b.id === selectedHospitalId)
      : undefined) ??
    activeBranches.find((b) => b.name === selectedBranchName) ??
    sortedBranches[0];

  const branchDoctors = useMemo(
    () =>
      selectedBranch
        ? doctors.filter((d) => d.hospitalId === selectedBranch.id)
        : [],
    [doctors, selectedBranch]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [userLocation.lat, userLocation.lng],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = group;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
      userMarkerRef.current = null;
      branchMarkersRef.current = {};
    };
  }, []);

  // Stop live GPS watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (watchTimeoutRef.current !== null) {
        window.clearTimeout(watchTimeoutRef.current);
        watchTimeoutRef.current = null;
      }
    };
  }, []);

  // Sync markers, radius circle, and interactive DOM popups
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    branchMarkersRef.current = {};

    // 1. Radius circle around current position
    const radiusCircle = L.circle([userLocation.lat, userLocation.lng], {
      radius: radiusKm * 1000,
      color: '#2563EB',
      weight: 2,
      dashArray: '6 6',
      fillColor: '#3B82F6',
      fillOpacity: 0.08,
    }).addTo(group);

    // 2. "You Are Here" live marker
    const userMarker = L.marker([userLocation.lat, userLocation.lng], {
      icon: buildUserDivIcon(userLocation.areaCode),
      zIndexOffset: 900,
    }).addTo(group);

    const userPopup = document.createElement('div');
    userPopup.className = 'space-y-1 text-xs';
    const userTitle = document.createElement('div');
    userTitle.className = 'font-bold text-slate-900 text-sm';
    userTitle.textContent = 'You Are Here';
    const userLocLine = document.createElement('div');
    userLocLine.className = 'text-slate-700 font-medium';
    userLocLine.textContent =
      userLocation.source === 'gps'
        ? `Detected: ${userLocation.label} (${userLocation.areaCode})`
        : `${userLocation.label} (${userLocation.areaCode})`;
    const userMetaLine = document.createElement('div');
    userMetaLine.className = 'text-[11px] text-slate-500 tabular-nums';
    userMetaLine.textContent = `${userLocation.lat.toFixed(5)}, ${userLocation.lng.toFixed(5)} · ${
      isWatchingGps
        ? 'Live GPS Watch Active'
        : userLocation.source === 'gps'
          ? 'Live GPS Coordinates'
          : userLocation.source === 'demo'
            ? 'Demo Location'
            : 'Manual Search'
    }`;
    userPopup.append(userTitle, userLocLine, userMetaLine);
    userMarker.bindPopup(userPopup);
    userMarkerRef.current = userMarker;

    // 3. Color-coded hospital/clinic pins with popups & Book Appointment action
    activeBranches.forEach((branch) => {
      const dist = getDistanceToBranchKm(branch.name);
      const isSelected = selectedBranch?.name === branch.name;
      const hex = getPinHex(branch.colorIndex, branch.name);
      const openStatus = getClinicOpenStatus(branch.hours);
      const docsAtBranch = doctors.filter((d) => d.hospitalId === branch.id);

      const marker = L.marker([branch.lat, branch.lng], {
        icon: buildHospitalDivIcon(branch.shortName, dist, hex, isSelected),
        zIndexOffset: isSelected ? 800 : 400,
      }).addTo(group);

      marker.on('click', () => {
        setSelectedBranchName(branch.name);
        onSelectHospitalRef.current?.(branch.id);
      });

      // Build safe DOM popup with distance, 24/7 or open status, and "View Doctors" button
      const popupEl = document.createElement('div');
      popupEl.style.fontFamily = 'DM Sans, system-ui, sans-serif';
      popupEl.style.minWidth = '235px';

      const badgesRow = document.createElement('div');
      badgesRow.style.display = 'flex';
      badgesRow.style.flexWrap = 'wrap';
      badgesRow.style.gap = '6px';
      badgesRow.style.marginBottom = '6px';

      const distBadge = document.createElement('span');
      distBadge.textContent = `${dist.toFixed(1)} km away`;
      distBadge.style.cssText =
        'padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:700;background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;';

      const statusBadge = document.createElement('span');
      statusBadge.textContent = openStatus.is24Hours ? '24/7 Open' : openStatus.statusLabel;
      statusBadge.style.cssText = openStatus.is24Hours
        ? 'padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:700;background:#EEF2FF;color:#4338CA;border:1px solid #C7D2FE;'
        : openStatus.isOpen
          ? 'padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:700;background:#F0FDFA;color:#0F766E;border:1px solid #99F6E4;'
          : 'padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:700;background:#FFF1F2;color:#BE123C;border:1px solid #FECDD3;';

      badgesRow.append(distBadge, statusBadge);

      const titleEl = document.createElement('div');
      titleEl.textContent = branch.name;
      titleEl.style.cssText =
        'font-weight:700;font-size:13px;color:#0F172A;line-height:1.3;';

      const addrEl = document.createElement('div');
      addrEl.textContent = branch.address;
      addrEl.style.cssText =
        'font-size:11px;color:#475569;margin-top:3px;line-height:1.35;';

      const countLine = document.createElement('div');
      countLine.textContent = `${docsAtBranch.length} ${
        docsAtBranch.length === 1 ? 'specialist' : 'specialists'
      } practicing here`;
      countLine.style.cssText =
        'font-size:11px;font-weight:600;color:#4338CA;margin-top:6px;';

      const actionWrap = document.createElement('div');
      actionWrap.style.cssText =
        'margin-top:9px;padding-top:8px;border-top:1px solid #E2E8F0;display:flex;gap:6px;';

      const viewDoctorsBtn = document.createElement('button');
      viewDoctorsBtn.type = 'button';
      viewDoctorsBtn.textContent = 'View Doctors';
      viewDoctorsBtn.style.cssText = `flex:1;padding:8px 12px;border:none;border-radius:10px;background:${hex};color:#FFFFFF;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 2px 8px rgba(15,23,42,0.18);`;
      viewDoctorsBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setSelectedBranchName(branch.name);
        onSelectHospitalRef.current?.(branch.id);
        onViewHospitalDoctorsRef.current?.(branch.id);
      });

      actionWrap.appendChild(viewDoctorsBtn);
      popupEl.append(badgesRow, titleEl, addrEl, countLine, actionWrap);

      marker.bindPopup(popupEl, { maxWidth: 290 });
      branchMarkersRef.current[branch.name] = marker;
    });

    // Fit map bounds when location or radius changes
    const viewKey = `${userLocation.cityId}_${userLocation.lat.toFixed(3)}_${userLocation.lng.toFixed(3)}_${radiusKm}_${activeBranches.length}`;
    if (lastFittedViewKeyRef.current !== viewKey) {
      lastFittedViewKeyRef.current = viewKey;
      const bounds = radiusCircle.getBounds();
      activeBranches.forEach((b) => bounds.extend([b.lat, b.lng]));
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 13 });
    }
  }, [
    activeBranches,
    doctors,
    getDistanceToBranchKm,
    isWatchingGps,
    radiusKm,
    selectedBranch?.name,
    userLocation,
  ]);

  const stopLiveWatch = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (watchTimeoutRef.current !== null) {
      window.clearTimeout(watchTimeoutRef.current);
      watchTimeoutRef.current = null;
    }
    setIsWatchingGps(false);
  };

  const handleToggleLiveWatch = () => {
    setGpsErrorMsg(null);
    if (isWatchingGps) {
      stopLiveWatch();
      setGpsStatusMsg('Live GPS tracking paused.');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsErrorMsg(
        'Live GPS is unavailable in this browser preview — enter a city or PIN code below.'
      );
      return;
    }

    setIsWatchingGps(true);
    setGpsStatusMsg('Listening for live GPS updates...');

    let gotFirstFix = false;
    watchTimeoutRef.current = window.setTimeout(() => {
      if (!gotFirstFix) {
        stopLiveWatch();
        setGpsErrorMsg(
          'Live GPS timed out or blocked by browser preview — using current city fallback. Search any city or PIN below.'
        );
      }
    }, 8500);

    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        async (pos) => {
          gotFirstFix = true;
          if (watchTimeoutRef.current !== null) {
            window.clearTimeout(watchTimeoutRef.current);
            watchTimeoutRef.current = null;
          }

          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));

          const prevGeo = lastGeocodedCoordsRef.current;
          const movedFar =
            !prevGeo || calculateDistanceKm(prevGeo.lat, prevGeo.lng, lat, lng) >= 0.3;

          if (movedFar) {
            lastGeocodedCoordsRef.current = { lat, lng };
            const resolved = await reverseGeocodeCoords(lat, lng);
            onUpdateLocationRef.current(resolved);
            setGpsStatusMsg(`Detected: ${resolved.label}`);
          } else {
            onUpdateLocationRef.current({
              ...userLocation,
              lat,
              lng,
              source: 'gps',
            });
          }
        },
        (err) => {
          stopLiveWatch();
          if (err.code === err.PERMISSION_DENIED) {
            setGpsErrorMsg(
              `Location permission denied or blocked in preview${err.message ? ` (${err.message})` : ''}. Search any city, area, or PIN code below.`
            );
          } else if (err.code === err.TIMEOUT) {
            setGpsErrorMsg(
              'Live GPS timed out waiting for coordinates. Enter your city, area, or PIN code below.'
            );
          } else {
            setGpsErrorMsg(
              `Unable to track live GPS movement${err.message ? ` (${err.message})` : ''} — use the city/PIN search below.`
            );
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 5000,
        }
      );
    } catch {
      stopLiveWatch();
      setGpsErrorMsg(
        'Live GPS blocked by browser preview — enter a city, area, or PIN code below.'
      );
    }
  };

  const handleCenterOnLiveLocation = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.flyTo([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), 13), {
      duration: 0.6,
    });
    window.setTimeout(() => {
      userMarkerRef.current?.openPopup();
    }, 350);
  };

  const handleFocusBranchOnMap = (branch: ClinicLocation) => {
    setSelectedBranchName(branch.name);
    onSelectHospital?.(branch.id);
    const map = mapInstanceRef.current;
    const marker = branchMarkersRef.current[branch.name];
    if (map) {
      map.flyTo([branch.lat, branch.lng], Math.max(map.getZoom(), 13), {
        duration: 0.45,
      });
    }
    if (marker) {
      window.setTimeout(() => marker.openPopup(), 250);
    }
  };

  const handleQuickFallbackSearch = async () => {
    const raw = quickSearch.trim();
    if (!raw || searchingFallback) return;
    setSearchingFallback(true);
    setGpsErrorMsg(null);
    try {
      const resolved = await forwardGeocodeQuery(raw);
      onUpdateLocation(resolved);
      setGpsStatusMsg(`Map centered on ${resolved.label} (${resolved.areaCode}).`);
      setQuickSearch('');
    } finally {
      setSearchingFallback(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Live Interactive Leaflet Map */}
      <div className="lg:col-span-7 bg-white border border-indigo-100 rounded-2xl shadow-md shadow-indigo-500/5 overflow-hidden flex flex-col">
        <div className="px-4 sm:px-5 py-3.5 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#F5F7FF] to-[#F0FDFA]">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-slate-900 truncate">
              Live Hospital & Clinic Map (OpenStreetMap)
            </h2>
            <p className="text-xs text-slate-600 truncate tabular-nums">
              {userLocation.source === 'gps' ? 'Detected: ' : ''}
              {userLocation.label} ({userLocation.areaCode}) · {radiusKm} km radius ·{' '}
              {activeBranches.length}{' '}
              {activeBranches.length === 1 ? 'clinic' : 'clinics'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onUpdateRadiusKm && (
              <div
                role="group"
                aria-label="Map distance radius"
                className="inline-flex items-center p-0.5 bg-white border border-indigo-200 rounded-xl"
              >
                {RADIUS_STEPS.map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => onUpdateRadiusKm(km)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg tabular-nums transition-colors ${
                      radiusKm === km
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:text-indigo-700'
                    }`}
                  >
                    {km} km
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleLiveWatch}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                isWatchingGps
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
              }`}
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              {isWatchingGps ? 'Live GPS On' : 'Live GPS Watch'}
            </button>

            <button
              type="button"
              onClick={handleCenterOnLiveLocation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl shadow-xs whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              Center on My Live Location
            </button>
          </div>
        </div>

        {(gpsErrorMsg || gpsStatusMsg) && (
          <div
            className={`px-4 py-2.5 border-b text-xs flex flex-wrap items-center justify-between gap-2 ${
              gpsErrorMsg
                ? 'bg-amber-50/90 border-amber-200 text-amber-950'
                : 'bg-teal-50/80 border-teal-200 text-teal-900'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {gpsErrorMsg && (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
              )}
              <span>{gpsErrorMsg ?? gpsStatusMsg}</span>
            </span>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleQuickFallbackSearch();
                }}
                placeholder="City or PIN fallback..."
                aria-label="Manual city or PIN code search fallback"
                className="h-7 w-40 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
              />
              <button
                type="button"
                disabled={searchingFallback}
                onClick={() => void handleQuickFallbackSearch()}
                className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                {searchingFallback ? (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-3 h-3" aria-hidden="true" />
                )}
                Go
              </button>
            </div>
          </div>
        )}

        {/* Leaflet Map Container */}
        <div className="relative flex-1 min-h-[420px] sm:min-h-[470px] bg-slate-100">
          <div
            ref={mapContainerRef}
            className="w-full h-full min-h-[420px] sm:min-h-[470px]"
            aria-label="Interactive OpenStreetMap clinic locator"
          />

          {/* Floating Center Button on Map Canvas */}
          <button
            type="button"
            onClick={handleCenterOnLiveLocation}
            title="Center on My Live Location"
            aria-label="Center map on my live location"
            className="absolute bottom-4 left-4 z-[400] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-white/95 hover:bg-white border border-indigo-200 rounded-xl shadow-lg backdrop-blur-xs transition-colors"
          >
            <Crosshair className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            Center on Me
          </button>

          {/* Compact Map Legend */}
          <div className="absolute top-3 right-3 z-[400] px-3 py-1.5 rounded-xl bg-white/95 border border-indigo-100 shadow-sm text-[11px] text-slate-700 flex items-center gap-3 backdrop-blur-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
              You
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span className="w-3.5 h-3.5 rounded bg-teal-600 text-white inline-flex items-center justify-center text-[10px] font-bold leading-none">
                +
              </span>
              Hospitals ({activeBranches.length})
            </span>
            <span className="tabular-nums text-slate-500">
              {radiusKm} km ring
            </span>
          </div>
        </div>
      </div>

      {/* Selected Clinic Quick-Book Sidebar */}
      <div className="lg:col-span-5 bg-white border border-indigo-100 rounded-2xl shadow-md shadow-indigo-500/5 p-5 sm:p-6 flex flex-col justify-between gap-5">
        {!selectedBranch ? (
          <div className="my-auto text-center py-10 space-y-2">
            <h3 className="font-display text-base font-bold text-slate-900">
              No clinics inside your {radiusKm} km radius
            </h3>
            <p className="text-xs text-slate-600">
              Use the distance slider above or search another city/PIN to view nearby
              hospitals.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {sortedBranches.map((branch) => {
                const active = branch.name === selectedBranch.name;
                const pinStyle = getBranchPinColor(branch.name, branch.colorIndex);
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => handleFocusBranchOnMap(branch)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all ${
                      active
                        ? `${pinStyle.bg} text-white shadow-sm`
                        : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                    }`}
                  >
                    {branch.shortName} ·{' '}
                    {formatDistanceLabel(getDistanceToBranchKm(branch.name))}
                  </button>
                );
              })}
            </div>

            {(() => {
              const openStatus = getClinicOpenStatus(selectedBranch.hours);
              return (
                <div className="pb-4 border-b border-indigo-50 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                          {formatDistanceLabel(
                            getDistanceToBranchKm(selectedBranch.name)
                          )}{' '}
                          · {selectedBranch.neighborhood}
                        </span>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            openStatus.is24Hours
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : openStatus.isOpen
                                ? 'bg-teal-50 text-teal-700 border-teal-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {openStatus.statusLabel}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 mt-1.5">
                        {selectedBranch.name}
                      </h3>
                    </div>
                    <a
                      href={getDirectionsUrl(
                        selectedBranch.address,
                        selectedBranch.lat,
                        selectedBranch.lng
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-xl whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                      Directions
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>

                  <p className="text-xs text-slate-600">{selectedBranch.address}</p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" aria-hidden="true" />
                      {selectedBranch.hours}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                      {selectedBranch.phone}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Doctors at {selectedBranch.shortName} ({branchDoctors.length})
                </h4>
                {onViewHospitalDoctors && (
                  <button
                    type="button"
                    onClick={() => onViewHospitalDoctors(selectedBranch.id)}
                    className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-2"
                  >
                    Filter Doctor Directory
                  </button>
                )}
              </div>

              {branchDoctors.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  No doctors match your active filters at this branch.
                </p>
              ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                  {branchDoctors.map((doc) => {
                    const slots = getNextAvailableSlots(doc.id, 2);
                    const theme = SPECIALTY_THEMES[doc.specialty];
                    return (
                      <div
                        key={doc.id}
                        className="p-3.5 rounded-2xl border border-indigo-100/80 bg-[#F5F7FF]/60 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <DoctorAvatar
                              src={doc.photoUrl}
                              name={doc.name}
                              specialty={doc.specialty}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-display text-sm font-bold text-slate-900 truncate">
                                {doc.name}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                                >
                                  {doc.specialty}
                                </span>
                                <span className="text-xs font-semibold text-slate-700 tabular-nums">
                                  ${doc.consultationFee}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 tabular-nums mt-1">
                                <span className="inline-flex items-center gap-0.5 text-slate-800 font-semibold">
                                  <Star
                                    className="w-3 h-3 fill-amber-400 text-amber-400"
                                    aria-hidden="true"
                                  />
                                  {doc.rating.toFixed(1)}
                                </span>
                                {doc.modes.includes('Telehealth') && (
                                  <span className="inline-flex items-center gap-1 text-violet-700 font-medium">
                                    <Video className="w-3 h-3" aria-hidden="true" />
                                    Video ${doc.telehealthFee}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onOpenBooking(
                                doc,
                                slots[0],
                                'In-Clinic',
                                selectedBranch.name
                              )
                            }
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl shadow-xs whitespace-nowrap shrink-0"
                          >
                            Quick Book
                          </button>
                        </div>

                        {slots.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {slots.map((s) => {
                              const tzFormatted = showTimezoneConverted
                                ? formatSlotForTimezone(s.time, timezoneId)
                                : null;
                              return (
                                <button
                                  key={`${s.date}-${s.time}`}
                                  type="button"
                                  onClick={() =>
                                    onOpenBooking(
                                      doc,
                                      s,
                                      'In-Clinic',
                                      selectedBranch.name
                                    )
                                  }
                                  className="px-2.5 py-1 text-[11px] font-semibold text-indigo-800 bg-white border border-indigo-100 hover:border-indigo-500 hover:bg-indigo-50 rounded-full tabular-nums transition-colors"
                                >
                                  {s.isToday
                                    ? 'Today'
                                    : formatReadableDate(s.date).split(',')[0]}{' '}
                                  ·{' '}
                                  {tzFormatted
                                    ? `${tzFormatted.time} ${tzFormatted.shortCode}`
                                    : s.time}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
