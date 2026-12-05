import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Building2,
  Calendar,
  Compass,
  Globe,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Video,
  X,
} from 'lucide-react';
import {
  DEFAULT_USER_LOCATION,
  PRESET_LOCATIONS,
  SPECIALTIES,
} from '../data/mockHealthcareData';
import type {
  AvailabilityFilter,
  ClinicBranch,
  ClinicLocation,
  ConsultationMode,
  Doctor,
  SlotOccurrence,
  SortOption,
  Specialty,
  UserLocation,
  VisitModeFilter,
} from '../types/healthcare';
import {
  formatDistanceLabel,
  formatReadableDate,
  formatSlotForTimezone,
  getTimezoneOption,
  TIMEZONE_OPTIONS,
} from '../utils/dateUtils';
import { forwardGeocodeQuery, reverseGeocodeCoords } from '../utils/geocoding';
import { SPECIALTY_THEMES } from '../utils/specialtyTheme';
import { ClinicMapView } from './ClinicMapView';
import { DoctorAvatar } from './DoctorAvatar';

interface DoctorDiscoveryViewProps {
  localDoctors: Doctor[];
  nationwideTelehealthDoctors: Doctor[];
  activeBranches: ClinicLocation[];
  branchesWithinRadius: ClinicLocation[];
  initialBranchFilter?: ClinicBranch | 'All';
  userLocation: UserLocation;
  radiusKm: number;
  timezoneId: string;
  onUpdateLocation: (loc: UserLocation) => void;
  onUpdateRadiusKm: (km: number) => void;
  onUpdateTimezone: (tzId: string) => void;
  getDistanceToBranchKm: (branch: ClinicBranch) => number;
  onOpenBooking: (
    doctor: Doctor,
    preselectedSlot?: SlotOccurrence,
    preselectedMode?: ConsultationMode,
    preselectedBranch?: ClinicBranch
  ) => void;
  getNextAvailableSlots: (
    doctorId: string,
    limit?: number,
    requiredMode?: ConsultationMode
  ) => SlotOccurrence[];
  hasAvailabilityToday: (
    doctorId: string,
    requiredMode?: ConsultationMode
  ) => boolean;
  hasAvailabilityThisWeek: (
    doctorId: string,
    requiredMode?: ConsultationMode
  ) => boolean;
}

export function DoctorDiscoveryView({
  localDoctors,
  nationwideTelehealthDoctors,
  activeBranches,
  branchesWithinRadius,
  initialBranchFilter = 'All',
  userLocation,
  radiusKm,
  timezoneId,
  onUpdateLocation,
  onUpdateRadiusKm,
  onUpdateTimezone,
  getDistanceToBranchKm,
  onOpenBooking,
  getNextAvailableSlots,
  hasAvailabilityToday,
  hasAvailabilityThisWeek,
}: DoctorDiscoveryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState<Specialty | 'All'>('All');
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');
  const [visitMode, setVisitMode] = useState<VisitModeFilter>('all');
  const [selectedBranch, setSelectedBranch] = useState<ClinicBranch | 'All'>(
    initialBranchFilter
  );
  const [sortBy, setSortBy] = useState<SortOption>('nearest');
  const [layoutMode, setLayoutMode] = useState<'list' | 'map'>('list');

  const [geoLoading, setGeoLoading] = useState(false);
  const [manualSearching, setManualSearching] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [geoMessageType, setGeoMessageType] = useState<'success' | 'fallback'>('success');
  const [manualAreaInput, setManualAreaInput] = useState('');
  const [showLocationEditor, setShowLocationEditor] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const geoTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (geoTimeoutRef.current !== null) {
        window.clearTimeout(geoTimeoutRef.current);
      }
    };
  }, []);

  // Reset stale branch selection whenever city or radius changes
  useEffect(() => {
    if (
      selectedBranch !== 'All' &&
      !branchesWithinRadius.some((b) => b.name === selectedBranch)
    ) {
      setSelectedBranch('All');
    }
  }, [branchesWithinRadius, selectedBranch]);

  const requiredMode: ConsultationMode | undefined =
    visitMode === 'in-clinic'
      ? 'In-Clinic'
      : visitMode === 'telehealth'
        ? 'Telehealth'
        : undefined;

  const isTelehealthAnywhere = visitMode === 'telehealth';
  const activeTimezone = getTimezoneOption(timezoneId);

  const matchedPreset = PRESET_LOCATIONS.find(
    (p) =>
      p.areaCode === userLocation.areaCode &&
      p.cityId === userLocation.cityId &&
      p.label === userLocation.label
  );

  const applyFallbackDemoLocation = (reasonMessage: string) => {
    onUpdateLocation({ ...DEFAULT_USER_LOCATION, source: 'demo' });
    setGeoMessageType('fallback');
    setGeoMessage(reasonMessage);
    setShowLocationEditor(true);
  };

  const handleUseDemoLocation = () => {
    if (geoTimeoutRef.current !== null) {
      window.clearTimeout(geoTimeoutRef.current);
      geoTimeoutRef.current = null;
    }
    setGeoLoading(false);
    onUpdateLocation({ ...DEFAULT_USER_LOCATION, source: 'demo' });
    setGeoMessageType('success');
    setGeoMessage(
      `Demo location set to ${DEFAULT_USER_LOCATION.label} (${DEFAULT_USER_LOCATION.areaCode}). Local clinics and doctors updated.`
    );
  };

  const handleUseCurrentLocation = () => {
    if (geoLoading) return;
    setGeoMessage(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      applyFallbackDemoLocation(
        'Browser geolocation is unavailable in this preview — using Demo Location (Hyderabad · Banjara Hills, 500034), or select your city below.'
      );
      return;
    }

    setGeoLoading(true);
    let settled = false;

    if (geoTimeoutRef.current !== null) {
      window.clearTimeout(geoTimeoutRef.current);
    }

    geoTimeoutRef.current = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      geoTimeoutRef.current = null;
      setGeoLoading(false);
      applyFallbackDemoLocation(
        'Location access blocked or timed out by browser preview — using Demo Location (Hyderabad · Banjara Hills, 500034), or select your city below.'
      );
    }, 8500);

    try {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          if (settled) return;
          settled = true;
          if (geoTimeoutRef.current !== null) {
            window.clearTimeout(geoTimeoutRef.current);
            geoTimeoutRef.current = null;
          }
          const resolved = await reverseGeocodeCoords(
            pos.coords.latitude,
            pos.coords.longitude
          );
          setGeoLoading(false);
          onUpdateLocation(resolved);
          setGeoMessageType('success');
          setGeoMessage(
            `Detected GPS location: ${resolved.label} · showing local clinics & doctors within ${radiusKm} km.`
          );
        },
        (error) => {
          if (settled) return;
          settled = true;
          if (geoTimeoutRef.current !== null) {
            window.clearTimeout(geoTimeoutRef.current);
            geoTimeoutRef.current = null;
          }
          setGeoLoading(false);

          if (error.code === error.PERMISSION_DENIED) {
            applyFallbackDemoLocation(
              'Location access blocked by browser preview or permission denied — using Demo Location (Hyderabad · Banjara Hills, 500034), or select your city below.'
            );
          } else if (error.code === error.TIMEOUT) {
            applyFallbackDemoLocation(
              'Location request timed out — using Demo Location (Hyderabad · Banjara Hills, 500034), or select your city below.'
            );
          } else {
            applyFallbackDemoLocation(
              'Location unavailable — using Demo Location (Hyderabad · Banjara Hills, 500034), or select your city below.'
            );
          }
        },
        {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 60000,
        }
      );
    } catch {
      if (!settled) {
        settled = true;
        if (geoTimeoutRef.current !== null) {
          window.clearTimeout(geoTimeoutRef.current);
          geoTimeoutRef.current = null;
        }
        setGeoLoading(false);
        applyFallbackDemoLocation(
          'Location access blocked by browser preview — using Demo Location (Hyderabad · Banjara Hills, 500034), or select your city below.'
        );
      }
    }
  };

  const handleManualLocationApply = async () => {
    const raw = manualAreaInput.trim();
    if (!raw || manualSearching) return;

    setManualSearching(true);
    try {
      const resolved = await forwardGeocodeQuery(raw);
      onUpdateLocation(resolved);
      setGeoMessageType('success');
      setGeoMessage(
        resolved.cityId === 'custom'
          ? `Found ${resolved.label} · generated nearby local clinics & specialists within ${radiusKm} km.`
          : `Location updated to ${resolved.label} (${resolved.areaCode}) · showing local clinics & specialists.`
      );
      setManualAreaInput('');
      setShowLocationEditor(false);
    } finally {
      setManualSearching(false);
    }
  };

  const localDoctorIdSet = useMemo(
    () => new Set(localDoctors.map((d) => d.id)),
    [localDoctors]
  );

  const getNearestBranchForDoctor = useCallback(
    (
      doc: Doctor
    ): {
      branch: ClinicBranch;
      distanceKm: number;
    } => {
      const primaryDist = getDistanceToBranchKm(doc.branch);
      if (!doc.secondaryBranch) {
        return { branch: doc.branch, distanceKm: primaryDist };
      }
      const secondaryDist = getDistanceToBranchKm(doc.secondaryBranch);
      return secondaryDist < primaryDist
        ? { branch: doc.secondaryBranch, distanceKm: secondaryDist }
        : { branch: doc.branch, distanceKm: primaryDist };
    },
    [getDistanceToBranchKm]
  );

  const localDoctorsWithinRadius = useMemo(() => {
    return localDoctors.filter((doc) => {
      const nearest = getNearestBranchForDoctor(doc);
      return nearest.distanceKm <= radiusKm;
    });
  }, [getNearestBranchForDoctor, localDoctors, radiusKm]);

  const poolDoctors = useMemo(() => {
    if (visitMode === 'telehealth') {
      return nationwideTelehealthDoctors;
    }
    if (visitMode === 'in-clinic') {
      return localDoctorsWithinRadius.filter((d) =>
        d.modes.includes('In-Clinic')
      );
    }
    const existingIds = new Set(localDoctorsWithinRadius.map((d) => d.id));
    const nationwideExtras = nationwideTelehealthDoctors.filter(
      (td) => !existingIds.has(td.id)
    );
    return [...localDoctorsWithinRadius, ...nationwideExtras];
  }, [localDoctorsWithinRadius, nationwideTelehealthDoctors, visitMode]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = poolDoctors.filter((doc) => {
      if (selectedSpecialty !== 'All' && doc.specialty !== selectedSpecialty) {
        return false;
      }
      if (
        visitMode !== 'telehealth' &&
        selectedBranch !== 'All' &&
        doc.branch !== selectedBranch &&
        doc.secondaryBranch !== selectedBranch
      ) {
        return false;
      }
      if (availability === 'today' && !hasAvailabilityToday(doc.id, requiredMode)) {
        return false;
      }
      if (availability === 'week' && !hasAvailabilityThisWeek(doc.id, requiredMode)) {
        return false;
      }
      if (q) {
        const haystack = [
          doc.name,
          doc.specialty,
          doc.branch,
          doc.secondaryBranch ?? '',
          doc.cityName,
          doc.bio,
          doc.credentials,
          ...doc.languages,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'rating') {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.reviewCount - a.reviewCount;
      }
      if (sortBy === 'earliest') {
        const aSlot = getNextAvailableSlots(a.id, 1, requiredMode)[0];
        const bSlot = getNextAvailableSlots(b.id, 1, requiredMode)[0];
        if (!aSlot && !bSlot) return 0;
        if (!aSlot) return 1;
        if (!bSlot) return -1;
        if (aSlot.date !== bSlot.date) return aSlot.date.localeCompare(bSlot.date);
        return aSlot.time.localeCompare(bSlot.time);
      }

      const aIsLocal = localDoctorIdSet.has(a.id);
      const bIsLocal = localDoctorIdSet.has(b.id);
      if (aIsLocal !== bIsLocal) {
        return aIsLocal ? -1 : 1;
      }
      if (!aIsLocal && !bIsLocal) {
        return b.rating - a.rating;
      }
      const distA = getNearestBranchForDoctor(a).distanceKm;
      const distB = getNearestBranchForDoctor(b).distanceKm;
      return distA - distB;
    });
  }, [
    availability,
    getNearestBranchForDoctor,
    getNextAvailableSlots,
    hasAvailabilityThisWeek,
    hasAvailabilityToday,
    localDoctorIdSet,
    poolDoctors,
    requiredMode,
    searchQuery,
    selectedBranch,
    selectedSpecialty,
    sortBy,
    visitMode,
  ]);

  const localMatchingCount = useMemo(
    () => filteredDoctors.filter((d) => localDoctorIdSet.has(d.id)).length,
    [filteredDoctors, localDoctorIdSet]
  );

  const activeFiltersCount =
    (searchQuery.trim() ? 1 : 0) +
    (selectedSpecialty !== 'All' ? 1 : 0) +
    (availability !== 'all' ? 1 : 0) +
    (visitMode !== 'all' ? 1 : 0) +
    (selectedBranch !== 'All' ? 1 : 0);

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedSpecialty('All');
    setAvailability('all');
    setVisitMode('all');
    setSelectedBranch('All');
  };

  const triggerSmoothRefresh = (updater: () => void) => {
    setIsRefreshing(true);
    updater();
    window.setTimeout(() => setIsRefreshing(false), 140);
  };

  return (
    <div className="space-y-8">
      {/* Vibrant Gradient Hero + Floating Search & Smart Location Card */}
      <section className="relative">
        <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-teal-600 px-6 pt-8 pb-24 sm:px-10 sm:pt-10 sm:pb-28 text-white shadow-xl shadow-indigo-600/15 overflow-hidden">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold text-white tabular-nums">
              <span>
                {branchesWithinRadius.length}{' '}
                {branchesWithinRadius.length === 1 ? 'Clinic' : 'Clinics'} within{' '}
                {radiusKm} km of {userLocation.cityName} · Nationwide Video Care
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-extrabold tracking-tight leading-[1.12] [text-wrap:balance]">
              Find trusted doctors nearby, or consult online from anywhere.
            </h1>

            <p className="text-sm sm:text-base text-indigo-100 leading-relaxed max-w-2xl">
              Discover local hospitals and specialists in {userLocation.cityName},
              adjust your travel radius, or connect with nationwide telehealth doctors
              across six specialties.
            </p>

            {/* Quick Hero Specialty Pills */}
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-indigo-100 mr-1">
                Popular:
              </span>
              {SPECIALTIES.map((spec) => {
                const active = selectedSpecialty === spec;
                const theme = SPECIALTY_THEMES[spec];
                return (
                  <button
                    key={spec}
                    type="button"
                    onClick={() =>
                      triggerSmoothRefresh(() =>
                        setSelectedSpecialty(active ? 'All' : spec)
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${theme.dotColor}`}
                      aria-hidden="true"
                    />
                    {spec}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Floating Search & Visit Mode Card */}
        <div className="relative -mt-16 mx-2 sm:mx-6 bg-white rounded-2xl border border-indigo-100 shadow-xl shadow-indigo-500/10 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            {/* Visit Mode Switcher */}
            <div
              role="group"
              aria-label="Choose visit mode"
              className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl gap-1 self-start"
            >
              <button
                type="button"
                onClick={() => triggerSmoothRefresh(() => setVisitMode('all'))}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                  visitMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Doctors
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmoothRefresh(() => {
                    setVisitMode('in-clinic');
                    setSortBy('nearest');
                  })
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                  visitMode === 'in-clinic'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-teal-600/20'
                    : 'text-slate-600 hover:text-emerald-700'
                }`}
              >
                <Building2 className="w-4 h-4" aria-hidden="true" />
                Near Me (In-Clinic)
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmoothRefresh(() => {
                    setVisitMode('telehealth');
                    setLayoutMode('list');
                    setSortBy('earliest');
                  })
                }
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                  visitMode === 'telehealth'
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                    : 'text-slate-600 hover:text-violet-700'
                }`}
              >
                <Globe className="w-4 h-4" aria-hidden="true" />
                Consult Anywhere (Video)
              </button>
            </div>

            {/* Contextual Location / Timezone Controls */}
            {!isTelehealthAnywhere ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-xs font-medium text-teal-900">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                  <span>
                    {userLocation.label}{' '}
                    <span className="text-teal-700 tabular-nums">
                      ({userLocation.areaCode})
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={geoLoading}
                  aria-busy={geoLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-75 rounded-full transition-colors whitespace-nowrap"
                >
                  {geoLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {geoLoading ? 'Detecting location...' : 'Use My Current Location'}
                </button>

                <button
                  type="button"
                  onClick={handleUseDemoLocation}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-full transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Use Demo Location
                </button>

                <select
                  aria-label="Select preset city or neighborhood"
                  value={matchedPreset ? matchedPreset.areaCode : 'custom'}
                  onChange={(e) => {
                    const chosen = PRESET_LOCATIONS.find(
                      (p) => p.areaCode === e.target.value
                    );
                    if (chosen) {
                      onUpdateLocation(chosen);
                      setGeoMessageType('success');
                      setGeoMessage(
                        `Switched to ${chosen.label} (${chosen.areaCode}) · showing local clinics & doctors.`
                      );
                    }
                  }}
                  className="h-8 px-2.5 text-xs font-semibold bg-white border border-indigo-200 rounded-full text-slate-800 hover:border-indigo-400 focus:outline-none focus:border-indigo-600"
                >
                  {!matchedPreset && (
                    <option value="custom">
                      {userLocation.label} ({userLocation.areaCode})
                    </option>
                  )}
                  {PRESET_LOCATIONS.map((loc) => (
                    <option key={loc.areaCode} value={loc.areaCode}>
                      {loc.label} ({loc.areaCode})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowLocationEditor((v) => !v)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors whitespace-nowrap"
                >
                  {showLocationEditor ? 'Done' : 'Custom City / PIN'}
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-violet-50 border border-violet-200">
                <Video className="w-4 h-4 text-violet-700 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium text-violet-950">
                  Nationwide Video · Timezone:
                </span>
                <select
                  id="timezone-selector"
                  value={timezoneId}
                  onChange={(e) => onUpdateTimezone(e.target.value)}
                  aria-label="Select video consultation timezone"
                  className="h-7 px-2 text-xs font-semibold bg-white border border-violet-200 rounded-lg text-slate-900 focus:outline-none focus:border-violet-600"
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.id} value={tz.id}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {geoMessage && !isTelehealthAnywhere && (
            <div
              role="status"
              className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs ${
                geoMessageType === 'fallback'
                  ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                  : 'bg-[#F0FDFA] border-teal-200 text-teal-900'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {geoMessageType === 'fallback' && (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                )}
                <span>{geoMessage}</span>
              </span>
              <div className="flex items-center gap-3 shrink-0">
                {userLocation.source !== 'demo' && (
                  <button
                    type="button"
                    onClick={handleUseDemoLocation}
                    className="underline font-semibold hover:opacity-80"
                  >
                    Reset to Demo Location
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGeoMessage(null)}
                  aria-label="Dismiss location notice"
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {showLocationEditor && !isTelehealthAnywhere && (
            <div className="p-3.5 rounded-xl bg-[#F5F7FF] border border-indigo-100 space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {PRESET_LOCATIONS.map((loc) => (
                  <button
                    key={loc.areaCode}
                    type="button"
                    onClick={() => {
                      onUpdateLocation(loc);
                      setGeoMessageType('success');
                      setGeoMessage(
                        `Location updated to ${loc.label} (${loc.areaCode}) · showing local clinics & doctors.`
                      );
                      setShowLocationEditor(false);
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-full border transition-colors ${
                      userLocation.areaCode === loc.areaCode &&
                      userLocation.label === loc.label
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-indigo-100 hover:border-indigo-400'
                    }`}
                  >
                    {loc.label} · {loc.areaCode}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualAreaInput}
                  onChange={(e) => setManualAreaInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      void handleManualLocationApply();
                    }
                  }}
                  placeholder="Enter any city, town, or PIN code (e.g., Visakhapatnam, Vijayawada, Warangal, Pune, 522002)"
                  aria-label="Enter any city, town, or PIN code"
                  className="flex-1 h-9 px-3 text-xs bg-white border border-indigo-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
                />
                <button
                  type="button"
                  disabled={manualSearching}
                  onClick={() => void handleManualLocationApply()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70 rounded-xl whitespace-nowrap"
                >
                  {manualSearching && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  )}
                  {manualSearching ? 'Searching...' : 'Find Clinics'}
                </button>
              </div>
            </div>
          )}

          {/* Search Input + Clinic Branch + Radius Slider */}
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-indigo-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctor name, symptom, language, or specialty..."
                aria-label="Search doctors, specialties, languages, or symptoms"
                className="w-full h-11 pl-10 pr-10 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {!isTelehealthAnywhere && (
              <>
                <select
                  value={selectedBranch}
                  onChange={(e) =>
                    setSelectedBranch(e.target.value as ClinicBranch | 'All')
                  }
                  aria-label="Filter by local clinic branch"
                  className="h-11 px-3.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                >
                  <option value="All">
                    All {userLocation.cityName} Clinics ({branchesWithinRadius.length})
                  </option>
                  {branchesWithinRadius.map((branch) => (
                    <option key={branch.id} value={branch.name}>
                      {branch.shortName} (
                      {formatDistanceLabel(getDistanceToBranchKm(branch.name))})
                    </option>
                  ))}
                </select>

                <div className="h-11 px-3.5 rounded-xl bg-teal-50/70 border border-teal-200 flex items-center gap-3 shrink-0">
                  <label
                    htmlFor="radius-slider"
                    className="text-xs font-semibold text-teal-900 whitespace-nowrap tabular-nums"
                  >
                    Radius: {radiusKm} km
                  </label>
                  <input
                    id="radius-slider"
                    type="range"
                    min={5}
                    max={50}
                    step={5}
                    value={radiusKm}
                    onChange={(e) => onUpdateRadiusKm(Number(e.target.value))}
                    aria-label="Filter clinics by distance radius in kilometers"
                    className="w-24 sm:w-28 accent-teal-600 cursor-pointer"
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Color-Coded Specialty Pills + Sort + List/Map View Toolbar */}
      <section aria-label="Specialty and layout controls" className="space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Color-coded Specialty Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 xl:pb-0">
            <button
              type="button"
              onClick={() =>
                triggerSmoothRefresh(() => setSelectedSpecialty('All'))
              }
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-full border whitespace-nowrap shrink-0 transition-all ${
                selectedSpecialty === 'All'
                  ? 'bg-gradient-to-r from-indigo-600 to-teal-600 text-white border-transparent shadow-sm shadow-indigo-500/20'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-indigo-300'
              }`}
            >
              All Specialties
            </button>
            {SPECIALTIES.map((specialty) => {
              const active = selectedSpecialty === specialty;
              const theme = SPECIALTY_THEMES[specialty];
              return (
                <button
                  key={specialty}
                  type="button"
                  onClick={() =>
                    triggerSmoothRefresh(() => setSelectedSpecialty(specialty))
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-full border whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? theme.pillActive
                      : `${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder} hover:brightness-95`
                  }`}
                >
                  {!active && (
                    <span
                      className={`w-2 h-2 rounded-full ${theme.dotColor}`}
                      aria-hidden="true"
                    />
                  )}
                  {specialty}
                </button>
              );
            })}
          </div>

          {/* Right Controls: Availability, Sort, List/Map Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Filter by availability"
              className="inline-flex items-center p-1 bg-white border border-indigo-100 rounded-xl shadow-xs"
            >
              {(
                [
                  { id: 'all', label: 'Any Day' },
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: 'This Week' },
                ] as { id: AvailabilityFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    triggerSmoothRefresh(() => setAvailability(opt.id))
                  }
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    availability === opt.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5 bg-white border border-indigo-100 rounded-xl px-3 h-9 shadow-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-indigo-500" aria-hidden="true" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort doctors"
                className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none"
              >
                <option value="nearest">Nearest First</option>
                <option value="earliest">Earliest Available</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>

            {!isTelehealthAnywhere && (
              <div
                role="group"
                aria-label="Switch between list view and map view"
                className="inline-flex items-center p-1 bg-white border border-indigo-100 rounded-xl shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setLayoutMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    layoutMode === 'list'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                  List View
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode('map')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    layoutMode === 'map'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  Map View
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-indigo-500 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              Showing{' '}
              <strong className="font-bold text-slate-900">
                {filteredDoctors.length}
              </strong>{' '}
              {filteredDoctors.length === 1 ? 'doctor' : 'doctors'}
              {isTelehealthAnywhere
                ? ` nationwide via video · slots in ${activeTimezone.shortCode}`
                : visitMode === 'in-clinic'
                  ? ` across ${branchesWithinRadius.length} ${
                      branchesWithinRadius.length === 1 ? 'clinic' : 'clinics'
                    } within ${radiusKm} km of ${userLocation.label}`
                  : ` (${localMatchingCount} near ${userLocation.label} within ${radiusKm} km · ${
                      filteredDoctors.length - localMatchingCount
                    } nationwide video)`}
            </span>
          </div>
          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-4"
            >
              Clear all filters ({activeFiltersCount})
            </button>
          )}
        </div>
      </section>

      {/* Main Content: Map View or Vibrant Doctor Grid */}
      {layoutMode === 'map' && !isTelehealthAnywhere ? (
        <ClinicMapView
          doctors={filteredDoctors.filter((d) => localDoctorIdSet.has(d.id))}
          activeBranches={
            branchesWithinRadius.length > 0 ? branchesWithinRadius : activeBranches
          }
          userLocation={userLocation}
          radiusKm={radiusKm}
          timezoneId={timezoneId}
          showTimezoneConverted={false}
          onUpdateLocation={onUpdateLocation}
          getDistanceToBranchKm={getDistanceToBranchKm}
          getNextAvailableSlots={(docId, limit) =>
            getNextAvailableSlots(docId, limit, requiredMode)
          }
          onOpenBooking={onOpenBooking}
        />
      ) : isRefreshing ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-indigo-100 rounded-2xl p-6 space-y-5 animate-pulse"
            >
              <div className="flex items-start gap-4">
                <div className="w-16 h-16 rounded-2xl bg-indigo-100 shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-indigo-100 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                  <div className="h-3 bg-slate-100 rounded w-2/3" />
                </div>
              </div>
              <div className="h-10 bg-slate-100 rounded-xl" />
              <div className="h-20 bg-slate-100 rounded-xl" />
              <div className="h-10 bg-indigo-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredDoctors.length === 0 ? (
        <div className="bg-white border border-indigo-100 rounded-2xl p-10 text-center space-y-4 shadow-sm">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
            <Search className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="font-display text-lg font-bold text-slate-900">
              No physicians match your current filters
            </h3>
            <p className="text-sm text-slate-600">
              Try expanding your distance radius slider, switching to Consult Anywhere,
              or resetting filters.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {!isTelehealthAnywhere && radiusKm < 50 && (
              <button
                type="button"
                onClick={() => onUpdateRadiusKm(50)}
                className="px-4 py-2.5 text-sm font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-xl"
              >
                Expand Radius to 50 km
              </button>
            )}
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 rounded-xl shadow-sm"
            >
              Reset All Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredDoctors.map((doctor) => {
            const isLocalDoctor = localDoctorIdSet.has(doctor.id);
            const showAsNationwideVideo = isTelehealthAnywhere || !isLocalDoctor;
            const nextSlots = getNextAvailableSlots(doctor.id, 3, requiredMode);
            const offersTelehealth = doctor.modes.includes('Telehealth');
            const offersInClinic = doctor.modes.includes('In-Clinic');
            const nearest = getNearestBranchForDoctor(doctor);
            const theme = SPECIALTY_THEMES[doctor.specialty];
            const defaultBookingMode: ConsultationMode = showAsNationwideVideo
              ? 'Telehealth'
              : visitMode === 'in-clinic'
                ? 'In-Clinic'
                : doctor.modes[0];

            return (
              <article
                key={doctor.id}
                className={`bg-white border border-indigo-100/80 ${theme.cardHoverBorder} rounded-2xl overflow-hidden shadow-sm shadow-indigo-500/5 hover:shadow-md hover:shadow-indigo-500/10 flex flex-col justify-between transition-all duration-150`}
              >
                {/* Top Specialty Color Accent Bar */}
                <div
                  className={`h-1.5 w-full bg-gradient-to-r ${theme.cardTopAccent}`}
                  aria-hidden="true"
                />

                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    {/* Top Header */}
                    <div className="flex items-start gap-4">
                      <DoctorAvatar
                        src={doctor.photoUrl}
                        name={doctor.name}
                        specialty={doctor.specialty}
                        size="md"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenBooking(doctor, undefined, defaultBookingMode)
                          }
                          className="text-left group focus-visible:outline-2 focus-visible:outline-indigo-600 rounded max-w-full"
                        >
                          <h3 className="font-display text-base font-bold text-slate-900 group-hover:text-indigo-700 transition-colors truncate">
                            {doctor.name}
                          </h3>
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                          >
                            {doctor.specialty}
                          </span>
                          <span className="text-xs text-slate-500 font-medium">
                            {doctor.credentials}
                          </span>
                        </div>

                        {showAsNationwideVideo ? (
                          <div className="pt-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 text-violet-700 border border-violet-200">
                              <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                From {doctor.cityName} · Nationwide Video
                              </span>
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                              <MapPin className="w-3 h-3" aria-hidden="true" />
                              {formatDistanceLabel(nearest.distanceKm)}
                            </span>
                            <span className="text-xs text-slate-500 truncate">
                              {nearest.branch}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Experience, Languages & Dual Fees */}
                    <div className="p-3 rounded-xl bg-slate-50/80 border border-slate-100 space-y-2 text-xs text-slate-600 tabular-nums">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-bold text-slate-900">
                          <Star
                            className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                            aria-hidden="true"
                          />
                          {doctor.rating.toFixed(1)}
                          <span className="font-normal text-slate-500">
                            ({doctor.reviewCount})
                          </span>
                        </span>
                        <span className="text-slate-500 truncate">
                          {doctor.experienceYears} yrs exp ·{' '}
                          {doctor.languages.join(', ')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70">
                        {!showAsNationwideVideo && offersInClinic && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 font-semibold">
                            <Building2 className="w-3 h-3" aria-hidden="true" />
                            ${doctor.consultationFee} In-Clinic
                          </span>
                        )}
                        {offersTelehealth && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 font-semibold">
                            <Video className="w-3 h-3" aria-hidden="true" />
                            ${doctor.telehealthFee} Video
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bio snippet */}
                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {doctor.bio}
                    </p>

                    {/* Clickable Next-Available Slot Pills */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                          <Calendar
                            className="w-3.5 h-3.5 text-indigo-600"
                            aria-hidden="true"
                          />
                          Next available
                          {showAsNationwideVideo
                            ? ` (${activeTimezone.shortCode})`
                            : ''}
                        </span>
                        {nextSlots.length > 0 && (
                          <span className="text-teal-700 font-medium">
                            {nextSlots[0].isToday
                              ? 'Same-day open'
                              : formatReadableDate(nextSlots[0].date).split(',')[0]}
                          </span>
                        )}
                      </div>

                      {nextSlots.length > 0 ? (
                        <div className="grid grid-cols-3 gap-2">
                          {nextSlots.map((slot) => {
                            const tzDisplay = showAsNationwideVideo
                              ? formatSlotForTimezone(slot.time, timezoneId)
                              : null;

                            return (
                              <button
                                key={`${slot.date}-${slot.time}`}
                                type="button"
                                onClick={() =>
                                  onOpenBooking(doctor, slot, defaultBookingMode)
                                }
                                className={`px-2 py-2 text-center rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                                  showAsNationwideVideo
                                    ? 'border-violet-200 bg-violet-50/50 hover:bg-violet-600 hover:border-violet-600 hover:text-white group'
                                    : 'border-indigo-100 bg-[#F5F7FF] hover:bg-indigo-600 hover:border-indigo-600 hover:text-white group'
                                }`}
                              >
                                <div className="text-[11px] text-slate-500 group-hover:text-indigo-100 truncate">
                                  {slot.isToday
                                    ? 'Today'
                                    : formatReadableDate(slot.date).split(',')[0]}
                                  {tzDisplay?.dayShiftLabel
                                    ? ` (${tzDisplay.dayShiftLabel})`
                                    : ''}
                                </div>
                                <div className="text-xs font-bold text-slate-900 group-hover:text-white tabular-nums whitespace-nowrap">
                                  {tzDisplay ? tzDisplay.time : slot.time}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
                          No open slots this week — view profile
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="pt-1 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenBooking(doctor, undefined, defaultBookingMode)
                      }
                      className="flex-1 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-indigo-300 rounded-xl transition-colors whitespace-nowrap"
                    >
                      Profile & Schedule
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenBooking(doctor, nextSlots[0], defaultBookingMode)
                      }
                      className={`flex-1 px-3 py-2.5 text-xs sm:text-sm font-semibold text-white rounded-xl shadow-sm transition-all whitespace-nowrap ${
                        showAsNationwideVideo
                          ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 shadow-indigo-500/20'
                          : 'bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 shadow-indigo-500/20'
                      }`}
                    >
                      Book Visit
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
