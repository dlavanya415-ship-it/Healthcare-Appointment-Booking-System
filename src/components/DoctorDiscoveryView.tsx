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
  getClinicOpenStatus,
  getTimezoneOption,
  TIMEZONE_OPTIONS,
} from '../utils/dateUtils';
import { forwardGeocodeQuery, requestLiveBrowserLocation } from '../utils/geocoding';
import { getBranchPinColor, SPECIALTY_THEMES } from '../utils/specialtyTheme';
import type { GeoNoticeState } from '../hooks/useHealthcareStore';
import { ClinicMapView } from './ClinicMapView';
import { DoctorAvatar } from './DoctorAvatar';

interface DoctorDiscoveryViewProps {
  localDoctors: Doctor[];
  nationwideTelehealthDoctors: Doctor[];
  activeBranches: ClinicLocation[];
  branchesWithinRadius: ClinicLocation[];
  initialBranchFilter?: ClinicBranch | 'All';
  userLocation: UserLocation;
  initialGeoLoading?: boolean;
  initialGeoNotice?: GeoNoticeState | null;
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
  initialGeoLoading = false,
  initialGeoNotice = null,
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
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | 'All'>(() => {
    if (!initialBranchFilter || initialBranchFilter === 'All') return 'All';
    const match = activeBranches.find(
      (b) => b.name === initialBranchFilter || b.id === initialBranchFilter
    );
    return match ? match.id : 'All';
  });
  const [sortBy, setSortBy] = useState<SortOption>('nearest');
  const [showMap, setShowMap] = useState(true);
  const doctorDirectoryRef = useRef<HTMLDivElement | null>(null);

  const [geoLoading, setGeoLoading] = useState(false);
  const [manualSearching, setManualSearching] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [geoMessageType, setGeoMessageType] = useState<'success' | 'fallback'>('success');
  const [manualAreaInput, setManualAreaInput] = useState('');
  const [showLocationEditor, setShowLocationEditor] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const userInteractedGeoRef = useRef(false);

  useEffect(() => {
    if (!initialGeoNotice || userInteractedGeoRef.current) return;
    setGeoMessageType(initialGeoNotice.type);
    setGeoMessage(initialGeoNotice.message);
  }, [initialGeoNotice]);

  // Reset stale hospital selection whenever city or radius changes
  useEffect(() => {
    if (
      selectedHospitalId !== 'All' &&
      !branchesWithinRadius.some((b) => b.id === selectedHospitalId)
    ) {
      setSelectedHospitalId('All');
    }
  }, [branchesWithinRadius, selectedHospitalId]);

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

  const handleUseDemoLocation = () => {
    userInteractedGeoRef.current = true;
    setGeoLoading(false);
    onUpdateLocation({ ...DEFAULT_USER_LOCATION, source: 'demo' });
    setGeoMessageType('success');
    setGeoMessage(
      `Demo location set to ${DEFAULT_USER_LOCATION.label} (${DEFAULT_USER_LOCATION.areaCode}). Local clinics and doctors updated.`
    );
  };

  const handleUseCurrentLocation = async () => {
    if (geoLoading) return;
    userInteractedGeoRef.current = true;
    setGeoMessage(null);
    setGeoLoading(true);

    const result = await requestLiveBrowserLocation();
    setGeoLoading(false);

    if (result.ok) {
      onUpdateLocation(result.location);
      setGeoMessageType('success');
      setGeoMessage(
        `Detected: ${result.location.label} — showing local clinics and doctors within ${radiusKm} km.`
      );
      setShowLocationEditor(false);
      return;
    }

    if (userLocation.source === 'demo') {
      onUpdateLocation({ ...DEFAULT_USER_LOCATION, source: 'demo' });
    }
    setGeoMessageType('fallback');
    setGeoMessage(result.reason);
    setShowLocationEditor(true);
  };

  const handleManualLocationApply = async () => {
    const raw = manualAreaInput.trim();
    if (!raw || manualSearching) return;

    userInteractedGeoRef.current = true;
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

  const selectedHospital = useMemo(
    () =>
      selectedHospitalId === 'All'
        ? undefined
        : branchesWithinRadius.find((b) => b.id === selectedHospitalId) ??
          activeBranches.find((b) => b.id === selectedHospitalId),
    [activeBranches, branchesWithinRadius, selectedHospitalId]
  );

  const localDoctorIdSet = useMemo(
    () => new Set(localDoctors.map((d) => d.id)),
    [localDoctors]
  );

  const radiusBranchIdSet = useMemo(
    () => new Set(branchesWithinRadius.map((b) => b.id)),
    [branchesWithinRadius]
  );

  const doctorPracticesAtHospital = useCallback(
    (doc: Doctor, hospital: ClinicLocation): boolean => {
      return doc.hospitalId === hospital.id;
    },
    []
  );

  const getNearestBranchForDoctor = useCallback(
    (
      doc: Doctor
    ): {
      branch: ClinicBranch;
      distanceKm: number;
    } => {
      return {
        branch: doc.branch,
        distanceKm: getDistanceToBranchKm(doc.branch),
      };
    },
    [getDistanceToBranchKm]
  );

  const localDoctorsWithinRadius = useMemo(() => {
    return localDoctors.filter((doc) => {
      if (radiusBranchIdSet.has(doc.hospitalId)) return true;
      return getDistanceToBranchKm(doc.branch) <= radiusKm;
    });
  }, [getDistanceToBranchKm, localDoctors, radiusBranchIdSet, radiusKm]);

  const poolDoctors = useMemo(() => {
    if (visitMode === 'telehealth') {
      return nationwideTelehealthDoctors;
    }
    if (selectedHospitalId !== 'All') {
      return localDoctorsWithinRadius.filter((doc) => {
        if (doc.hospitalId !== selectedHospitalId) return false;
        return visitMode === 'in-clinic' ? doc.modes.includes('In-Clinic') : true;
      });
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
  }, [
    localDoctorsWithinRadius,
    nationwideTelehealthDoctors,
    selectedHospitalId,
    visitMode,
  ]);

  const matchesNonHospitalFilters = useCallback(
    (doc: Doctor): boolean => {
      const q = searchQuery.trim().toLowerCase();
      if (selectedSpecialty !== 'All' && doc.specialty !== selectedSpecialty) {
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
          doc.careStyle,
          ...doc.focusAreas,
          doc.credentials,
          ...doc.languages,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    },
    [
      availability,
      hasAvailabilityThisWeek,
      hasAvailabilityToday,
      requiredMode,
      searchQuery,
      selectedSpecialty,
    ]
  );

  const mapEligibleDoctors = useMemo(() => {
    return localDoctorsWithinRadius.filter((doc) => {
      if (visitMode === 'in-clinic' && !doc.modes.includes('In-Clinic')) {
        return false;
      }
      return matchesNonHospitalFilters(doc);
    });
  }, [localDoctorsWithinRadius, matchesNonHospitalFilters, visitMode]);

  const filteredDoctors = useMemo(() => {
    const list = poolDoctors.filter((doc) => matchesNonHospitalFilters(doc));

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
    getNearestBranchForDoctor,
    getNextAvailableSlots,
    localDoctorIdSet,
    matchesNonHospitalFilters,
    poolDoctors,
    requiredMode,
    sortBy,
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
    (selectedHospitalId !== 'All' ? 1 : 0);

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedSpecialty('All');
    setAvailability('all');
    setVisitMode('all');
    setSelectedHospitalId('All');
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
                Consult Anywhere (Telehealth)
              </button>
            </div>

            {/* Contextual Location / Timezone Controls */}
            {!isTelehealthAnywhere ? (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-xs font-medium text-teal-900">
                  {geoLoading || initialGeoLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin shrink-0" aria-hidden="true" />
                      <span>Detecting your location...</span>
                    </>
                  ) : (
                    <>
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
                      <span>
                        {userLocation.source === 'gps' ? 'Detected: ' : ''}
                        {userLocation.label}{' '}
                        <span className="text-teal-700 tabular-nums">
                          ({userLocation.areaCode})
                        </span>
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleUseCurrentLocation()}
                  disabled={geoLoading || initialGeoLoading}
                  aria-busy={geoLoading || initialGeoLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-75 rounded-full transition-colors whitespace-nowrap"
                >
                  {geoLoading || initialGeoLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {geoLoading || initialGeoLoading ? 'Detecting location...' : 'Use Live GPS'}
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
                      userInteractedGeoRef.current = true;
                      onUpdateLocation({ ...chosen, source: 'manual' });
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
                      {userLocation.source === 'gps' ? 'Detected: ' : ''}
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
                {geoMessageType === 'fallback' && !showLocationEditor && (
                  <button
                    type="button"
                    onClick={() => setShowLocationEditor(true)}
                    className="underline font-semibold hover:opacity-80"
                  >
                    Enter City / PIN
                  </button>
                )}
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
                      userInteractedGeoRef.current = true;
                      onUpdateLocation({ ...loc, source: 'manual' });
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
                  value={selectedHospitalId}
                  onChange={(e) => setSelectedHospitalId(e.target.value)}
                  aria-label="Filter by local hospital or clinic"
                  className="h-11 px-3.5 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:bg-white focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
                >
                  <option value="All">
                    All {userLocation.cityName} Hospitals ({branchesWithinRadius.length})
                  </option>
                  {branchesWithinRadius.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.shortName} (
                      {formatDistanceLabel(getDistanceToBranchKm(branch.name))})
                    </option>
                  ))}
                </select>

                <div
                  role="group"
                  aria-label="Filter clinics by distance radius"
                  className="h-11 px-2.5 rounded-xl bg-teal-50/70 border border-teal-200 flex items-center gap-1.5 shrink-0"
                >
                  <span className="text-xs font-semibold text-teal-900 whitespace-nowrap mr-1">
                    Radius:
                  </span>
                  {[2, 5, 10, 25].map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => onUpdateRadiusKm(km)}
                      className={`px-2.5 py-1 text-xs font-bold rounded-lg tabular-nums transition-colors ${
                        radiusKm === km
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-white text-teal-900 border border-teal-200 hover:bg-teal-100'
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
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
              <button
                type="button"
                onClick={() => setShowMap((v) => !v)}
                aria-pressed={showMap}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border shadow-xs whitespace-nowrap shrink-0 transition-colors ${
                  showMap
                    ? 'bg-teal-600 text-white border-teal-600'
                    : 'bg-white text-slate-700 border-indigo-100 hover:border-teal-400'
                }`}
              >
                {showMap ? (
                  <>
                    <List className="w-3.5 h-3.5" aria-hidden="true" />
                    Hide Map
                  </>
                ) : (
                  <>
                    <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    Show Live Map
                  </>
                )}
              </button>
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
                : selectedHospital
                  ? ` practicing at ${selectedHospital.shortName}`
                  : visitMode === 'in-clinic'
                    ? ` across ${branchesWithinRadius.length} ${
                        branchesWithinRadius.length === 1 ? 'hospital' : 'hospitals'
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

      {/* Interactive Leaflet Hospital Map (Shown in Near Me / All Modes) */}
      {!isTelehealthAnywhere && showMap && (
        <section aria-label="Interactive hospital map">
          <ClinicMapView
            doctors={mapEligibleDoctors}
            activeBranches={branchesWithinRadius}
            selectedHospitalId={selectedHospitalId}
            onSelectHospital={(id) => setSelectedHospitalId(id)}
            onViewHospitalDoctors={(hospitalId) => {
              setSelectedHospitalId(hospitalId);
              window.setTimeout(() => {
                doctorDirectoryRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                });
              }, 60);
            }}
            userLocation={userLocation}
            radiusKm={radiusKm}
            onUpdateRadiusKm={onUpdateRadiusKm}
            timezoneId={timezoneId}
            showTimezoneConverted={false}
            onUpdateLocation={onUpdateLocation}
            getDistanceToBranchKm={getDistanceToBranchKm}
            getNextAvailableSlots={(docId, limit) =>
              getNextAvailableSlots(docId, limit, requiredMode)
            }
            onOpenBooking={onOpenBooking}
          />
        </section>
      )}

      {/* Nearby Hospitals Selector Strip */}
      {!isTelehealthAnywhere && branchesWithinRadius.length > 0 && (
        <section aria-label="Nearby hospitals and clinics" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-slate-900">
                Nearby Hospitals & Clinics within {radiusKm} km ({branchesWithinRadius.length})
              </h2>
              <span className="text-xs text-slate-500 hidden sm:inline">
                Click a hospital to filter exclusively to its assigned doctors
              </span>
            </div>
            {selectedHospitalId !== 'All' && (
              <button
                type="button"
                onClick={() => triggerSmoothRefresh(() => setSelectedHospitalId('All'))}
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-2"
              >
                Show All Nearby Doctors
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {branchesWithinRadius.map((branch) => {
              const isSelected = selectedHospitalId === branch.id;
              const dist = getDistanceToBranchKm(branch.name);
              const openStatus = getClinicOpenStatus(branch.hours);
              const pinStyle = getBranchPinColor(branch.name, branch.colorIndex);
              const assignedDoctorCount = localDoctors.filter((d) =>
                doctorPracticesAtHospital(d, branch)
              ).length;

              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() =>
                    triggerSmoothRefresh(() =>
                      setSelectedHospitalId(isSelected ? 'All' : branch.id)
                    )
                  }
                  aria-pressed={isSelected}
                  className={`text-left rounded-2xl border p-3.5 transition-all flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-gradient-to-br from-indigo-50 via-white to-teal-50 border-indigo-500 ring-2 ring-indigo-500/25 shadow-md shadow-indigo-500/10'
                      : 'bg-white border-indigo-100 hover:border-indigo-300 hover:shadow-sm'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${pinStyle.bg}`}
                          aria-hidden="true"
                        />
                        <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
                          {formatDistanceLabel(dist)}
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                          openStatus.is24Hours
                            ? 'bg-indigo-50 text-indigo-700'
                            : openStatus.isOpen
                              ? 'bg-teal-50 text-teal-700'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {openStatus.is24Hours ? '24/7' : openStatus.isOpen ? 'Open' : 'Closed'}
                      </span>
                    </div>

                    <div className="font-display text-sm font-bold text-slate-900 leading-snug line-clamp-1">
                      {branch.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {branch.neighborhood} · {branch.departments.slice(0, 2).join(', ')}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] tabular-nums">
                    <span className="font-semibold text-indigo-700">
                      {assignedDoctorCount}{' '}
                      {assignedDoctorCount === 1 ? 'Doctor' : 'Doctors'}
                    </span>
                    <span className="font-semibold text-slate-500">
                      {isSelected ? 'Selected ✓' : 'Select'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Active Hospital Filter Banner & Doctor Directory */}
      <div ref={doctorDirectoryRef} className="space-y-4 scroll-mt-20">
        {!isTelehealthAnywhere && selectedHospital && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-teal-600 text-white shadow-sm shadow-indigo-600/15"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Building2 className="w-4 h-4 shrink-0 text-indigo-100" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-semibold truncate tabular-nums">
                Showing {filteredDoctors.length}{' '}
                {filteredDoctors.length === 1 ? 'doctor' : 'doctors'} practicing at{' '}
                <strong className="font-bold">{selectedHospital.name}</strong>
                <span className="font-normal text-indigo-100">
                  {' '}
                  · {formatDistanceLabel(getDistanceToBranchKm(selectedHospital.name))}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => triggerSmoothRefresh(() => setSelectedHospitalId('All'))}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold bg-white text-indigo-700 hover:bg-indigo-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Show All Nearby Doctors
            </button>
          </div>
        )}

      {isRefreshing ? (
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
            {!isTelehealthAnywhere && radiusKm < 25 && (
              <button
                type="button"
                onClick={() => onUpdateRadiusKm(25)}
                className="px-4 py-2.5 text-sm font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-xl"
              >
                Expand Radius to 25 km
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
              : visitMode === 'in-clinic' ||
                  (selectedHospital && doctor.modes.includes('In-Clinic'))
                ? 'In-Clinic'
                : doctor.modes[0];
            const preselectedBranchForCard = selectedHospital
              ? selectedHospital.name
              : nearest.branch;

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
                            onOpenBooking(
                              doctor,
                              undefined,
                              defaultBookingMode,
                              preselectedBranchForCard
                            )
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
                                Virtual Consultation · From {doctor.cityName}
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

                    {/* Bio snippet (2-line doctor description) & Clinical Focus */}
                    <div className="space-y-2">
                      <p
                        className="text-sm text-slate-700 leading-relaxed line-clamp-2"
                        title={doctor.bio}
                      >
                        {doctor.bio}
                      </p>
                      <div className="text-[11px] text-slate-500 truncate">
                        Focus: {doctor.focusAreas.slice(0, 3).join(' · ')}
                      </div>
                    </div>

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
                                  onOpenBooking(
                                    doctor,
                                    slot,
                                    defaultBookingMode,
                                    preselectedBranchForCard
                                  )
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
                        onOpenBooking(
                          doctor,
                          undefined,
                          defaultBookingMode,
                          preselectedBranchForCard
                        )
                      }
                      className="flex-1 px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-indigo-300 rounded-xl transition-colors whitespace-nowrap"
                    >
                      View Profile
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenBooking(
                          doctor,
                          nextSlots[0],
                          defaultBookingMode,
                          preselectedBranchForCard
                        )
                      }
                      className={`flex-1 px-3 py-2.5 text-xs sm:text-sm font-semibold text-white rounded-xl shadow-sm transition-all whitespace-nowrap ${
                        showAsNationwideVideo
                          ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 shadow-indigo-500/20'
                          : 'bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 shadow-indigo-500/20'
                      }`}
                    >
                      Book Appointment
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
