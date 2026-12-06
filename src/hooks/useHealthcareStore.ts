import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ALL_PRESET_BRANCHES,
  ALL_PRESET_DOCTORS,
  CITY_NETWORKS,
  DEFAULT_USER_LOCATION,
  generateDynamicCityNetwork,
  INITIAL_APPOINTMENTS,
  INITIAL_BLOCKED_SLOTS,
  NATIONWIDE_TELEHEALTH_DOCTORS,
} from '../data/mockHealthcareData';
import type {
  Appointment,
  AppointmentStatus,
  BookingFormPayload,
  ClinicBranch,
  ClinicLocation,
  ConsultationMode,
  Doctor,
  SlotOccurrence,
  UserLocation,
} from '../types/healthcare';
import {
  calculateDistanceKm,
  detectDefaultTimezoneId,
  generateReferenceId,
  generateTokenNumber,
  getRelativeDateISO,
  getTodayISO,
  getUpcomingDays,
  sortTimeSlots,
} from '../utils/dateUtils';
import { requestLiveBrowserLocation } from '../utils/geocoding';

const STORAGE_KEY = 'mediconnect_store_v1';

export type SlotModeCapability = 'Both' | 'In-Clinic' | 'Telehealth';

export interface GeoNoticeState {
  type: 'success' | 'fallback';
  message: string;
}

interface PersistedState {
  appointments: Appointment[];
  blockedSlots: Record<string, string[]>;
  customSlots: Record<string, string[]>;
  slotModeOverrides: Record<string, SlotModeCapability>;
  userLocation: UserLocation;
  radiusKm: number;
  timezoneId: string;
  customDoctorSnapshots: Record<string, Doctor>;
  customBranchSnapshots: Record<string, ClinicLocation>;
}

function normalizeDoctorSnapshot(doc: Doctor): Doctor {
  const primaryBranchMatch = ALL_PRESET_BRANCHES.find(
    (b) => b.name === doc.branch
  );
  const fallbackHospitalId =
    doc.hospitalId ||
    primaryBranchMatch?.id ||
    `branch-${doc.branch.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return {
    ...doc,
    hospitalId: fallbackHospitalId,
    hospitalIds: [fallbackHospitalId],
    secondaryBranch: undefined,
    focusAreas:
      Array.isArray(doc.focusAreas) && doc.focusAreas.length > 0
        ? doc.focusAreas
        : [doc.specialty, 'Preventive Care', 'Diagnostic Review'],
    careStyle:
      doc.careStyle ||
      'Provides unhurried, collaborative consultations focused on clear explanations and practical follow-up plans.',
    consultationHours:
      doc.consultationHours ||
      'Mon–Sat · 9:00 AM – 5:00 PM',
  };
}

function slotKey(doctorId: string, date: string): string {
  return `${doctorId}__${date}`;
}

function slotTimeKey(doctorId: string, date: string, time: string): string {
  return `${doctorId}__${date}__${time}`;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.appointments)) {
        const rawSnapshots = parsed.customDoctorSnapshots ?? {};
        const normalizedSnapshots: Record<string, Doctor> = {};
        for (const [id, doc] of Object.entries(rawSnapshots)) {
          if (doc) normalizedSnapshots[id] = normalizeDoctorSnapshot(doc);
        }

        return {
          appointments: parsed.appointments,
          blockedSlots: parsed.blockedSlots ?? {},
          customSlots: parsed.customSlots ?? {},
          slotModeOverrides: parsed.slotModeOverrides ?? {},
          userLocation:
            parsed.userLocation && typeof parsed.userLocation.lat === 'number'
              ? parsed.userLocation
              : DEFAULT_USER_LOCATION,
          radiusKm:
            typeof parsed.radiusKm === 'number' && parsed.radiusKm >= 2
              ? parsed.radiusKm
              : 10,
          timezoneId: parsed.timezoneId ?? detectDefaultTimezoneId(),
          customDoctorSnapshots: normalizedSnapshots,
          customBranchSnapshots: parsed.customBranchSnapshots ?? {},
        };
      }
    }
  } catch {
    // Fallback to seeded state
  }
  return {
    appointments: INITIAL_APPOINTMENTS,
    blockedSlots: INITIAL_BLOCKED_SLOTS,
    customSlots: {},
    slotModeOverrides: {},
    userLocation: DEFAULT_USER_LOCATION,
    radiusKm: 10,
    timezoneId: detectDefaultTimezoneId(),
    customDoctorSnapshots: {},
    customBranchSnapshots: {},
  };
}

export function useHealthcareStore() {
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [initialGeoLoading, setInitialGeoLoading] = useState(false);
  const [initialGeoNotice, setInitialGeoNotice] = useState<GeoNoticeState | null>(
    null
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  // On initial mount, automatically detect live GPS location if location is enabled or not manually overridden
  useEffect(() => {
    let cancelled = false;
    const initialSource = state.userLocation.source;
    if (initialSource === 'manual') return;

    const runAutoDetect = async () => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        if (!cancelled) {
          setInitialGeoNotice({
            type: 'fallback',
            message:
              'Browser geolocation is unavailable in this preview — showing default location. Enter your city, area, or PIN code or choose a city below.',
          });
        }
        return;
      }

      try {
        if (navigator.permissions?.query) {
          const perm = await navigator.permissions.query({
            name: 'geolocation' as PermissionName,
          });
          if (perm.state === 'denied') {
            if (!cancelled) {
              setInitialGeoNotice({
                type: 'fallback',
                message:
                  'Location permission denied or blocked in preview — showing default location. Enter your city, area, or PIN code or select a city below.',
              });
            }
            return;
          }
        }
      } catch {
        // Proceed to requestLiveBrowserLocation when Permissions API is unsupported
      }

      if (!cancelled) setInitialGeoLoading(true);
      const result = await requestLiveBrowserLocation();
      if (cancelled) return;
      setInitialGeoLoading(false);

      if (result.ok) {
        setState((prev) =>
          prev.userLocation.source === 'manual'
            ? prev
            : { ...prev, userLocation: result.location }
        );
        setInitialGeoNotice({
          type: 'success',
          message: `Detected: ${result.location.label} — distances and nearby clinics updated.`,
        });
      } else {
        setInitialGeoNotice({
          type: 'fallback',
          message: result.reason,
        });
      }
    };

    void runAutoDetect();

    return () => {
      cancelled = true;
    };
  }, []);

  const localNetwork = useMemo<{
    branches: ClinicLocation[];
    doctors: Doctor[];
  }>(() => {
    const cityId = state.userLocation.cityId;
    if (cityId !== 'custom' && CITY_NETWORKS[cityId]) {
      return {
        branches: CITY_NETWORKS[cityId].branches,
        doctors: CITY_NETWORKS[cityId].doctors,
      };
    }
    return generateDynamicCityNetwork(state.userLocation);
  }, [state.userLocation]);

  const localBranches = localNetwork.branches;
  const localDoctors = localNetwork.doctors;

  const getBranchInfo = useCallback(
    (branchName: ClinicBranch): ClinicLocation | undefined => {
      return (
        localBranches.find((b) => b.name === branchName) ??
        ALL_PRESET_BRANCHES.find((b) => b.name === branchName) ??
        state.customBranchSnapshots[branchName]
      );
    },
    [localBranches, state.customBranchSnapshots]
  );

  const getBranchById = useCallback(
    (hospitalId: string): ClinicLocation | undefined => {
      return (
        localBranches.find((b) => b.id === hospitalId) ??
        ALL_PRESET_BRANCHES.find((b) => b.id === hospitalId) ??
        Object.values(state.customBranchSnapshots).find((b) => b.id === hospitalId)
      );
    },
    [localBranches, state.customBranchSnapshots]
  );

  const getDistanceToBranchKm = useCallback(
    (branchName: ClinicBranch): number => {
      const branch = getBranchInfo(branchName);
      if (!branch) return 0;
      return calculateDistanceKm(
        state.userLocation.lat,
        state.userLocation.lng,
        branch.lat,
        branch.lng
      );
    },
    [getBranchInfo, state.userLocation.lat, state.userLocation.lng]
  );

  const branchesWithinRadius = useMemo<ClinicLocation[]>(() => {
    return localBranches
      .filter((b) => {
        const d = calculateDistanceKm(
          state.userLocation.lat,
          state.userLocation.lng,
          b.lat,
          b.lng
        );
        return d <= state.radiusKm;
      })
      .sort(
        (a, b) =>
          calculateDistanceKm(
            state.userLocation.lat,
            state.userLocation.lng,
            a.lat,
            a.lng
          ) -
          calculateDistanceKm(
            state.userLocation.lat,
            state.userLocation.lng,
            b.lat,
            b.lng
          )
      );
  }, [localBranches, state.radiusKm, state.userLocation.lat, state.userLocation.lng]);

  const getDoctorById = useCallback(
    (doctorId: string): Doctor | undefined => {
      return (
        localDoctors.find((d) => d.id === doctorId) ??
        ALL_PRESET_DOCTORS.find((d) => d.id === doctorId) ??
        state.customDoctorSnapshots[doctorId]
      );
    },
    [localDoctors, state.customDoctorSnapshots]
  );

  const setUserLocation = useCallback((location: UserLocation) => {
    setState((prev) => ({
      ...prev,
      userLocation: location,
    }));
  }, []);

  const setRadiusKm = useCallback((radiusKm: number) => {
    setState((prev) => ({
      ...prev,
      radiusKm: Math.max(2, Math.min(50, radiusKm)),
    }));
  }, []);

  const setTimezoneId = useCallback((timezoneId: string) => {
    setState((prev) => ({
      ...prev,
      timezoneId,
    }));
  }, []);

  const getAllSlotsForDate = useCallback(
    (doctorId: string, date: string): string[] => {
      const doctor = getDoctorById(doctorId);
      if (!doctor) return [];
      const key = slotKey(doctorId, date);
      const custom = state.customSlots[key] ?? [];
      return sortTimeSlots([...doctor.baseSlots, ...custom]);
    },
    [getDoctorById, state.customSlots]
  );

  const isSlotBlocked = useCallback(
    (doctorId: string, date: string, time: string): boolean => {
      const key = slotKey(doctorId, date);
      return (state.blockedSlots[key] ?? []).includes(time);
    },
    [state.blockedSlots]
  );

  const getSlotModeCapability = useCallback(
    (doctorId: string, date: string, time: string): SlotModeCapability => {
      const doctor = getDoctorById(doctorId);
      if (doctor) {
        if (!doctor.modes.includes('Telehealth')) return 'In-Clinic';
        if (!doctor.modes.includes('In-Clinic')) return 'Telehealth';
      }
      const key = slotTimeKey(doctorId, date, time);
      return state.slotModeOverrides[key] ?? 'Both';
    },
    [getDoctorById, state.slotModeOverrides]
  );

  const cycleSlotModeCapability = useCallback(
    (doctorId: string, date: string, time: string) => {
      const doctor = getDoctorById(doctorId);
      if (
        doctor &&
        (!doctor.modes.includes('Telehealth') || !doctor.modes.includes('In-Clinic'))
      ) {
        return;
      }
      const key = slotTimeKey(doctorId, date, time);
      setState((prev) => {
        const current = prev.slotModeOverrides[key] ?? 'Both';
        const next: SlotModeCapability =
          current === 'Both'
            ? 'In-Clinic'
            : current === 'In-Clinic'
              ? 'Telehealth'
              : 'Both';
        return {
          ...prev,
          slotModeOverrides: {
            ...prev.slotModeOverrides,
            [key]: next,
          },
        };
      });
    },
    [getDoctorById]
  );

  const getBookedAppointmentForSlot = useCallback(
    (doctorId: string, date: string, time: string): Appointment | undefined => {
      return state.appointments.find(
        (apt) =>
          apt.doctorId === doctorId &&
          apt.date === date &&
          apt.time === time &&
          apt.status !== 'Cancelled'
      );
    },
    [state.appointments]
  );

  const isSlotAvailable = useCallback(
    (
      doctorId: string,
      date: string,
      time: string,
      ignoreAppointmentId?: string,
      requiredMode?: ConsultationMode
    ): boolean => {
      if (isSlotBlocked(doctorId, date, time)) return false;
      if (requiredMode) {
        const cap = getSlotModeCapability(doctorId, date, time);
        if (cap !== 'Both' && cap !== requiredMode) return false;
      }
      const occupying = state.appointments.find(
        (apt) =>
          apt.id !== ignoreAppointmentId &&
          apt.doctorId === doctorId &&
          apt.date === date &&
          apt.time === time &&
          apt.status !== 'Cancelled'
      );
      return !occupying;
    },
    [getSlotModeCapability, isSlotBlocked, state.appointments]
  );

  const getAvailableSlotsForDate = useCallback(
    (
      doctorId: string,
      date: string,
      ignoreAppointmentId?: string,
      requiredMode?: ConsultationMode
    ): string[] => {
      const all = getAllSlotsForDate(doctorId, date);
      return all.filter((time) =>
        isSlotAvailable(doctorId, date, time, ignoreAppointmentId, requiredMode)
      );
    },
    [getAllSlotsForDate, isSlotAvailable]
  );

  const getNextAvailableSlots = useCallback(
    (
      doctorId: string,
      limit = 4,
      requiredMode?: ConsultationMode
    ): SlotOccurrence[] => {
      const days = getUpcomingDays(7);
      const today = getTodayISO();
      const results: SlotOccurrence[] = [];
      for (const day of days) {
        const available = getAvailableSlotsForDate(
          doctorId,
          day.iso,
          undefined,
          requiredMode
        );
        for (const time of available) {
          results.push({
            date: day.iso,
            time,
            isToday: day.iso === today,
          });
          if (results.length >= limit) return results;
        }
      }
      return results;
    },
    [getAvailableSlotsForDate]
  );

  const hasAvailabilityToday = useCallback(
    (doctorId: string, requiredMode?: ConsultationMode): boolean => {
      return (
        getAvailableSlotsForDate(
          doctorId,
          getTodayISO(),
          undefined,
          requiredMode
        ).length > 0
      );
    },
    [getAvailableSlotsForDate]
  );

  const hasAvailabilityThisWeek = useCallback(
    (doctorId: string, requiredMode?: ConsultationMode): boolean => {
      for (let i = 0; i < 7; i++) {
        if (
          getAvailableSlotsForDate(
            doctorId,
            getRelativeDateISO(i),
            undefined,
            requiredMode
          ).length > 0
        ) {
          return true;
        }
      }
      return false;
    },
    [getAvailableSlotsForDate]
  );

  const createAppointment = useCallback(
    (
      payload: BookingFormPayload
    ): { ok: true; appointment: Appointment } | { ok: false; error: string } => {
      const available = isSlotAvailable(
        payload.doctorId,
        payload.date,
        payload.time,
        undefined,
        payload.mode
      );

      if (!available) {
        return {
          ok: false,
          error:
            'This time slot is no longer available for the selected visit mode. Please choose another time.',
        };
      }

      const doctorSnapshot = getDoctorById(payload.doctorId);
      const branchSnapshot = getBranchInfo(payload.branch);

      const newAppointment: Appointment = {
        id: `apt-${Date.now()}`,
        referenceId: generateReferenceId(),
        tokenNumber: generateTokenNumber(payload.mode),
        doctorId: payload.doctorId,
        branch: payload.branch,
        date: payload.date,
        time: payload.time,
        mode: payload.mode,
        status: 'Upcoming',
        patientName: payload.patientName.trim(),
        patientPhone: payload.patientPhone.trim(),
        patientEmail: payload.patientEmail.trim(),
        reason: payload.reason.trim(),
        insuranceProvider: payload.insuranceProvider?.trim() || undefined,
        notes: payload.notes?.trim() || undefined,
        attachmentName: payload.attachmentName,
        attachmentSize: payload.attachmentSize,
        reminderEnabled: payload.reminderEnabled ?? true,
        timezone: payload.timezone ?? state.timezoneId,
        createdAt: getTodayISO(),
      };

      setState((prev) => ({
        ...prev,
        appointments: [newAppointment, ...prev.appointments],
        customDoctorSnapshots:
          doctorSnapshot &&
          !ALL_PRESET_DOCTORS.some((d) => d.id === doctorSnapshot.id)
            ? {
                ...prev.customDoctorSnapshots,
                [doctorSnapshot.id]: doctorSnapshot,
              }
            : prev.customDoctorSnapshots,
        customBranchSnapshots:
          branchSnapshot &&
          !ALL_PRESET_BRANCHES.some((b) => b.name === branchSnapshot.name)
            ? {
                ...prev.customBranchSnapshots,
                [branchSnapshot.name]: branchSnapshot,
              }
            : prev.customBranchSnapshots,
      }));

      return { ok: true, appointment: newAppointment };
    },
    [getBranchInfo, getDoctorById, isSlotAvailable, state.timezoneId]
  );

  const rescheduleAppointment = useCallback(
    (
      appointmentId: string,
      newDate: string,
      newTime: string,
      newMode?: ConsultationMode,
      newBranch?: ClinicBranch
    ): { ok: true; appointment: Appointment } | { ok: false; error: string } => {
      const target = state.appointments.find((a) => a.id === appointmentId);
      if (!target) {
        return { ok: false, error: 'Appointment not found.' };
      }
      const effectiveMode = newMode ?? target.mode;
      const available = isSlotAvailable(
        target.doctorId,
        newDate,
        newTime,
        appointmentId,
        effectiveMode
      );
      if (!available) {
        return {
          ok: false,
          error: 'Selected time slot is already booked or unavailable.',
        };
      }

      const updated: Appointment = {
        ...target,
        date: newDate,
        time: newTime,
        mode: effectiveMode,
        branch: newBranch ?? target.branch,
        tokenNumber:
          effectiveMode !== target.mode
            ? generateTokenNumber(effectiveMode)
            : target.tokenNumber,
        status: 'Upcoming',
      };

      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((apt) =>
          apt.id === appointmentId ? updated : apt
        ),
      }));

      return { ok: true, appointment: updated };
    },
    [isSlotAvailable, state.appointments]
  );

  const updateAppointmentStatus = useCallback(
    (appointmentId: string, status: AppointmentStatus) => {
      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((apt) =>
          apt.id === appointmentId ? { ...apt, status } : apt
        ),
      }));
    },
    []
  );

  const toggleSlotBlocked = useCallback(
    (doctorId: string, date: string, time: string) => {
      setState((prev) => {
        const key = slotKey(doctorId, date);
        const current = prev.blockedSlots[key] ?? [];
        const exists = current.includes(time);
        const nextList = exists
          ? current.filter((t) => t !== time)
          : [...current, time];
        return {
          ...prev,
          blockedSlots: {
            ...prev.blockedSlots,
            [key]: nextList,
          },
        };
      });
    },
    []
  );

  const addCustomSlot = useCallback(
    (
      doctorId: string,
      date: string,
      time: string
    ): { ok: boolean; error?: string } => {
      const formatted = time.trim().toUpperCase();
      if (!/^\d{1,2}:\d{2}\s*(AM|PM)$/.test(formatted)) {
        return {
          ok: false,
          error: 'Use 12-hour format such as "05:15 PM".',
        };
      }
      const existing = getAllSlotsForDate(doctorId, date);
      if (existing.includes(formatted)) {
        return {
          ok: false,
          error: 'That time slot already exists on this date.',
        };
      }

      setState((prev) => {
        const key = slotKey(doctorId, date);
        const currentCustom = prev.customSlots[key] ?? [];
        const currentBlocked = prev.blockedSlots[key] ?? [];
        return {
          ...prev,
          customSlots: {
            ...prev.customSlots,
            [key]: sortTimeSlots([...currentCustom, formatted]),
          },
          blockedSlots: {
            ...prev.blockedSlots,
            [key]: currentBlocked.filter((t) => t !== formatted),
          },
        };
      });
      return { ok: true };
    },
    [getAllSlotsForDate]
  );

  const resetDemoData = useCallback(() => {
    const fresh: PersistedState = {
      appointments: INITIAL_APPOINTMENTS,
      blockedSlots: INITIAL_BLOCKED_SLOTS,
      customSlots: {},
      slotModeOverrides: {},
      userLocation: DEFAULT_USER_LOCATION,
      radiusKm: 10,
      timezoneId: detectDefaultTimezoneId(),
      customDoctorSnapshots: {},
      customBranchSnapshots: {},
    };
    setState(fresh);
  }, []);

  return {
    localDoctors,
    nationwideTelehealthDoctors: NATIONWIDE_TELEHEALTH_DOCTORS,
    activeBranches: localBranches,
    branchesWithinRadius,
    appointments: state.appointments,
    userLocation: state.userLocation,
    initialGeoLoading,
    initialGeoNotice,
    radiusKm: state.radiusKm,
    timezoneId: state.timezoneId,
    setUserLocation,
    setRadiusKm,
    setTimezoneId,
    getDoctorById,
    getBranchInfo,
    getBranchById,
    getDistanceToBranchKm,
    getAllSlotsForDate,
    isSlotBlocked,
    getSlotModeCapability,
    cycleSlotModeCapability,
    getBookedAppointmentForSlot,
    isSlotAvailable,
    getAvailableSlotsForDate,
    getNextAvailableSlots,
    hasAvailabilityToday,
    hasAvailabilityThisWeek,
    createAppointment,
    rescheduleAppointment,
    updateAppointmentStatus,
    toggleSlotBlocked,
    addCustomSlot,
    resetDemoData,
  };
}
