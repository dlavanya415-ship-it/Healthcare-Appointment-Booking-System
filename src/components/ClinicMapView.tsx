import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  ExternalLink,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  RotateCcw,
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
  formatDistanceLabel,
  formatReadableDate,
  formatSlotForTimezone,
  getDirectionsUrl,
} from '../utils/dateUtils';
import { getBranchPinColor, SPECIALTY_THEMES } from '../utils/specialtyTheme';
import { DoctorAvatar } from './DoctorAvatar';

interface ClinicMapViewProps {
  doctors: Doctor[];
  activeBranches: ClinicLocation[];
  userLocation: UserLocation;
  timezoneId: string;
  showTimezoneConverted: boolean;
  getDistanceToBranchKm: (branch: ClinicBranch) => number;
  getNextAvailableSlots: (
    doctorId: string,
    limit?: number,
    requiredMode?: ConsultationMode
  ) => SlotOccurrence[];
  onOpenBooking: (
    doctor: Doctor,
    slot?: SlotOccurrence,
    mode?: ConsultationMode
  ) => void;
}

interface MapBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

function computeMapBounds(
  branches: ClinicLocation[],
  userLocation: UserLocation,
  includeUser: boolean
): MapBounds {
  const points = includeUser
    ? [
        ...branches.map((b) => ({ lat: b.lat, lng: b.lng })),
        { lat: userLocation.lat, lng: userLocation.lng },
      ]
    : branches.map((b) => ({ lat: b.lat, lng: b.lng }));

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const rawMinLat = Math.min(...lats);
  const rawMaxLat = Math.max(...lats);
  const rawMinLng = Math.min(...lngs);
  const rawMaxLng = Math.max(...lngs);

  const latSpan = Math.max(0.03, rawMaxLat - rawMinLat);
  const lngSpan = Math.max(0.04, rawMaxLng - rawMinLng);

  return {
    minLat: rawMinLat - latSpan * 0.3,
    maxLat: rawMaxLat + latSpan * 0.3,
    minLng: rawMinLng - lngSpan * 0.25,
    maxLng: rawMaxLng + lngSpan * 0.25,
  };
}

function projectToPercent(
  lat: number,
  lng: number,
  bounds: MapBounds
): { x: number; y: number } {
  const rawX =
    ((lng - bounds.minLng) / Math.max(0.001, bounds.maxLng - bounds.minLng)) * 100;
  const rawY =
    ((bounds.maxLat - lat) / Math.max(0.001, bounds.maxLat - bounds.minLat)) * 100;
  return {
    x: Math.max(10, Math.min(90, rawX)),
    y: Math.max(14, Math.min(86, rawY)),
  };
}

export function ClinicMapView({
  doctors,
  activeBranches,
  userLocation,
  timezoneId,
  showTimezoneConverted,
  getDistanceToBranchKm,
  getNextAvailableSlots,
  onOpenBooking,
}: ClinicMapViewProps) {
  const sortedBranches = useMemo(() => {
    return [...activeBranches].sort(
      (a, b) => getDistanceToBranchKm(a.name) - getDistanceToBranchKm(b.name)
    );
  }, [activeBranches, getDistanceToBranchKm]);

  const [selectedBranchName, setSelectedBranchName] = useState<ClinicBranch>(
    sortedBranches[0]?.name ?? ''
  );
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    if (
      sortedBranches.length > 0 &&
      !sortedBranches.some((b) => b.name === selectedBranchName)
    ) {
      setSelectedBranchName(sortedBranches[0].name);
    }
  }, [selectedBranchName, sortedBranches]);

  const selectedBranch: ClinicLocation | undefined =
    activeBranches.find((b) => b.name === selectedBranchName) ??
    sortedBranches[0];

  const branchDoctors = useMemo(
    () =>
      selectedBranch
        ? doctors.filter(
            (d) =>
              d.branch === selectedBranch.name ||
              d.secondaryBranch === selectedBranch.name
          )
        : [],
    [doctors, selectedBranch]
  );

  const branchCenter = useMemo(() => {
    if (activeBranches.length === 0) {
      return { lat: userLocation.lat, lng: userLocation.lng };
    }
    return {
      lat:
        activeBranches.reduce((acc, b) => acc + b.lat, 0) / activeBranches.length,
      lng:
        activeBranches.reduce((acc, b) => acc + b.lng, 0) / activeBranches.length,
    };
  }, [activeBranches, userLocation.lat, userLocation.lng]);

  const isUserOutsideMetro =
    Math.abs(userLocation.lat - branchCenter.lat) > 0.45 ||
    Math.abs(userLocation.lng - branchCenter.lng) > 0.45;

  const mapBounds = useMemo(
    () => computeMapBounds(activeBranches, userLocation, !isUserOutsideMetro),
    [activeBranches, userLocation, isUserOutsideMetro]
  );

  const userPoint = projectToPercent(userLocation.lat, userLocation.lng, mapBounds);

  if (!selectedBranch) {
    return (
      <div className="bg-white border border-indigo-100 rounded-2xl p-10 text-center space-y-2 shadow-sm">
        <h2 className="font-display text-lg font-bold text-slate-900">
          No clinic branches within your selected radius
        </h2>
        <p className="text-sm text-slate-600">
          Increase the distance slider above (e.g., to 25 km or 50 km) to see local
          clinics on the map.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Interactive Spatial Map Canvas */}
      <div className="lg:col-span-7 bg-white border border-indigo-100 rounded-2xl shadow-md shadow-indigo-500/5 overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-indigo-100 flex items-center justify-between gap-4 bg-gradient-to-r from-[#F5F7FF] to-[#F0FDFA]">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-slate-900 truncate">
              Interactive Clinic Network Map
            </h2>
            <p className="text-xs text-slate-600 truncate">
              Origin: {userLocation.label} ({userLocation.areaCode}) · Click a color-coded
              pin to view doctors
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(1.35, Number((z + 0.15).toFixed(2))))
              }
              aria-label="Zoom in map"
              className="p-1.5 rounded-lg border border-indigo-100 bg-white text-slate-700 hover:bg-indigo-50"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))
              }
              aria-label="Zoom out map"
              className="p-1.5 rounded-lg border border-indigo-100 bg-white text-slate-700 hover:bg-indigo-50"
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              aria-label="Reset map zoom"
              className="p-1.5 rounded-lg border border-indigo-100 bg-white text-slate-700 hover:bg-indigo-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Map Viewport */}
        <div className="relative flex-1 min-h-[380px] sm:min-h-[440px] bg-indigo-50/40 overflow-hidden select-none">
          <div
            className="absolute inset-0 transition-transform duration-200 ease-out origin-center"
            style={{ transform: `scale(${zoom})` }}
          >
            <svg
              viewBox="0 0 800 500"
              preserveAspectRatio="none"
              className="w-full h-full"
              aria-hidden="true"
            >
              <rect width="800" height="500" fill="#F5F7FF" />
              <path
                d="M 0 0 L 800 0 L 800 130 C 710 108 615 86 490 88 C 350 90 190 66 0 92 Z"
                fill="#CCFBF1"
                opacity="0.7"
              />
              <rect x="65" y="138" width="135" height="58" rx="14" fill="#DCFCE7" />
              <rect x="585" y="340" width="150" height="52" rx="14" fill="#DCFCE7" />
              <circle cx="420" cy="255" r="34" fill="#DCFCE7" opacity="0.85" />

              <g stroke="#E0E7FF" strokeWidth="1.5">
                {[90, 150, 210, 270, 330, 390, 450].map((y) => (
                  <line key={`h-${y}`} x1="0" y1={y} x2="800" y2={y} />
                ))}
                {[100, 190, 280, 370, 460, 550, 640, 720].map((x) => (
                  <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="500" />
                ))}
              </g>

              <g stroke="#C7D2FE" strokeWidth="3">
                <line x1="0" y1="248" x2="800" y2="248" />
                <line x1="395" y1="0" x2="395" y2="500" />
                <line x1="180" y1="420" x2="680" y2="120" />
              </g>

              {!isUserOutsideMetro &&
                activeBranches.map((branch) => {
                  const pt = projectToPercent(branch.lat, branch.lng, mapBounds);
                  const isSelected = branch.name === selectedBranch.name;
                  return (
                    <line
                      key={`line-${branch.name}`}
                      x1={(userPoint.x / 100) * 800}
                      y1={(userPoint.y / 100) * 500}
                      x2={(pt.x / 100) * 800}
                      y2={(pt.y / 100) * 500}
                      stroke={isSelected ? '#4F46E5' : '#94A3B8'}
                      strokeWidth={isSelected ? '2.5' : '1.5'}
                      strokeDasharray="6 5"
                      opacity={isSelected ? 0.9 : 0.45}
                    />
                  );
                })}
            </svg>

            {/* User Origin Pin */}
            {!isUserOutsideMetro && (
              <div
                style={{ left: `${userPoint.x}%`, top: `${userPoint.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none flex flex-col items-center"
              >
                <div className="w-9 h-9 rounded-full bg-indigo-500/20 flex items-center justify-center">
                  <div className="w-4 h-4 rounded-full bg-indigo-600 border-2 border-white shadow-md" />
                </div>
                <span className="mt-1 px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-semibold whitespace-nowrap shadow-sm">
                  You ({userLocation.areaCode})
                </span>
              </div>
            )}

            {/* Color-Coded Clinic Pins */}
            {activeBranches.map((branch) => {
              const pt = projectToPercent(branch.lat, branch.lng, mapBounds);
              const isSelected = branch.name === selectedBranch.name;
              const dist = getDistanceToBranchKm(branch.name);
              const pinStyle = getBranchPinColor(branch.name, branch.colorIndex);
              const count = doctors.filter(
                (d) =>
                  d.branch === branch.name || d.secondaryBranch === branch.name
              ).length;

              return (
                <button
                  key={branch.name}
                  type="button"
                  onClick={() => setSelectedBranchName(branch.name)}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  aria-pressed={isSelected}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 focus-visible:outline-2 focus-visible:outline-indigo-600 rounded-2xl transition-all duration-150 ${
                    isSelected ? 'scale-105 z-30' : 'hover:scale-105'
                  }`}
                >
                  <div
                    className={`px-3 py-2 rounded-2xl border shadow-md text-left transition-all ${
                      isSelected
                        ? `${pinStyle.bg} ${pinStyle.border} text-white ring-4 ${pinStyle.ring}`
                        : 'bg-white border-indigo-100 text-slate-900 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <MapPin
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-white' : 'text-indigo-600'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-display text-xs font-bold">
                        {branch.shortName}
                      </span>
                    </div>
                    <div
                      className={`text-[11px] tabular-nums whitespace-nowrap mt-0.5 ${
                        isSelected ? 'text-white/90' : 'text-slate-500'
                      }`}
                    >
                      {formatDistanceLabel(dist)} · {count} docs
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {isUserOutsideMetro && (
            <div className="absolute bottom-3 left-3 right-3 bg-white/95 border border-indigo-100 rounded-xl px-3.5 py-2 text-xs text-slate-700 shadow-sm">
              Your coordinates are outside this metro hub. Distances shown reflect exact
              kilometers from {userLocation.label}.
            </div>
          )}
        </div>
      </div>

      {/* Selected Clinic Quick-Book Popover Card */}
      <div className="lg:col-span-5 bg-white border border-indigo-100 rounded-2xl shadow-md shadow-indigo-500/5 p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {sortedBranches.map((branch) => {
              const active = branch.name === selectedBranch.name;
              const pinStyle = getBranchPinColor(branch.name, branch.colorIndex);
              return (
                <button
                  key={branch.name}
                  type="button"
                  onClick={() => setSelectedBranchName(branch.name)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? `${pinStyle.bg} text-white shadow-sm`
                      : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  {branch.shortName} · {formatDistanceLabel(getDistanceToBranchKm(branch.name))}
                </button>
              );
            })}
          </div>

          <div className="pb-4 border-b border-indigo-50 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                  {formatDistanceLabel(getDistanceToBranchKm(selectedBranch.name))} ·{' '}
                  {selectedBranch.neighborhood}
                </span>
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

          <div className="space-y-3">
            <h4 className="font-display text-xs font-bold text-slate-500 uppercase tracking-wider">
              Quick-Book at {selectedBranch.shortName}
            </h4>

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
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" aria-hidden="true" />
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
                          onClick={() => onOpenBooking(doc, slots[0], 'In-Clinic')}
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
                                onClick={() => onOpenBooking(doc, s, 'In-Clinic')}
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
      </div>
    </div>
  );
}
