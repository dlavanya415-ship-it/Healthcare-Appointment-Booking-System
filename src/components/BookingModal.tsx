import { type ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Building2,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  HeartHandshake,
  Languages,
  MapPin,
  Navigation,
  Paperclip,
  Sparkles,
  Star,
  Stethoscope,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type {
  Appointment,
  BookingFormPayload,
  ClinicBranch,
  ClinicLocation,
  ConsultationMode,
  Doctor,
  SlotOccurrence,
} from '../types/healthcare';
import {
  downloadICSReminder,
  formatDistanceLabel,
  formatReadableDate,
  formatSlotForTimezone,
  getDirectionsUrl,
  getTimezoneOption,
  getUpcomingDays,
  getVirtualMeetingLink,
  isValidEmail,
  isValidPhone,
  TIMEZONE_OPTIONS,
} from '../utils/dateUtils';
import { SPECIALTY_THEMES } from '../utils/specialtyTheme';
import { DoctorAvatar } from './DoctorAvatar';

type ModalStep = 'slot' | 'details' | 'review' | 'confirmed';

interface BookingModalProps {
  isOpen: boolean;
  doctor: Doctor | null;
  preselectedSlot?: SlotOccurrence;
  preselectedMode?: ConsultationMode;
  preselectedBranch?: ClinicBranch;
  rescheduleTarget?: Appointment | null;
  timezoneId: string;
  onUpdateTimezone: (tzId: string) => void;
  getBranchInfo: (branch: ClinicBranch) => ClinicLocation | undefined;
  getDistanceToBranchKm: (branch: ClinicBranch) => number;
  onClose: () => void;
  getAllSlotsForDate: (doctorId: string, date: string) => string[];
  isSlotAvailable: (
    doctorId: string,
    date: string,
    time: string,
    ignoreAppointmentId?: string,
    requiredMode?: ConsultationMode
  ) => boolean;
  isSlotBlocked: (doctorId: string, date: string, time: string) => boolean;
  onConfirmBooking: (
    payload: BookingFormPayload
  ) => { ok: true; appointment: Appointment } | { ok: false; error: string };
  onConfirmReschedule: (
    appointmentId: string,
    newDate: string,
    newTime: string,
    newMode?: ConsultationMode,
    newBranch?: ClinicBranch
  ) => { ok: true; appointment: Appointment } | { ok: false; error: string };
  onCancelAppointment: (appointmentId: string) => void;
  onGoToAppointments: () => void;
  onJoinVideoCall: (appointment: Appointment) => void;
}

const INSURANCE_OPTIONS = [
  'BlueCross BlueShield PPO',
  'Aetna Choice POS',
  'UnitedHealthcare Select',
  'Cigna Open Access',
  'Kaiser Permanente',
  'Medicare Part B',
  'Self-Pay / Out-of-Pocket',
];

const QUICK_REASONS = [
  'Annual wellness checkup',
  'New symptoms evaluation',
  'Follow-up consultation',
  'Prescription / lab review',
];

export function BookingModal({
  isOpen,
  doctor,
  preselectedSlot,
  preselectedMode,
  preselectedBranch,
  rescheduleTarget,
  timezoneId,
  onUpdateTimezone,
  getBranchInfo,
  getDistanceToBranchKm,
  onClose,
  getAllSlotsForDate,
  isSlotAvailable,
  isSlotBlocked,
  onConfirmBooking,
  onConfirmReschedule,
  onCancelAppointment,
  onGoToAppointments,
  onJoinVideoCall,
}: BookingModalProps) {
  const days = useMemo(() => getUpcomingDays(7), []);
  const [activeRescheduleTarget, setActiveRescheduleTarget] =
    useState<Appointment | null>(rescheduleTarget ?? null);
  const isReschedule = Boolean(activeRescheduleTarget);

  const [step, setStep] = useState<ModalStep>('slot');
  const [showFullBio, setShowFullBio] = useState(true);

  const [selectedMode, setSelectedMode] = useState<ConsultationMode>('In-Clinic');
  const [selectedBranch, setSelectedBranch] = useState<ClinicBranch>('Raja Hospital');
  const [selectedDate, setSelectedDate] = useState<string>(days[0].iso);
  const [selectedTime, setSelectedTime] = useState<string>('');

  const [patientName, setPatientName] = useState('Clara Henderson');
  const [patientPhone, setPatientPhone] = useState('(415) 891-3420');
  const [patientEmail, setPatientEmail] = useState('clara.henderson@example.com');
  const [reason, setReason] = useState('');
  const [insuranceProvider, setInsuranceProvider] = useState(
    'BlueCross BlueShield PPO'
  );
  const [notes, setNotes] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | undefined>(undefined);
  const [attachmentSize, setAttachmentSize] = useState<string | undefined>(undefined);
  const [reminderEnabled, setReminderEnabled] = useState(true);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<Appointment | null>(null);
  const [copiedMeetingLink, setCopiedMeetingLink] = useState(false);

  const getAllSlotsForDateRef = useMemo(() => ({ current: getAllSlotsForDate }), []);
  getAllSlotsForDateRef.current = getAllSlotsForDate;
  const getBranchInfoRef = useMemo(() => ({ current: getBranchInfo }), []);
  getBranchInfoRef.current = getBranchInfo;
  const isSlotAvailableRef = useMemo(() => ({ current: isSlotAvailable }), []);
  isSlotAvailableRef.current = isSlotAvailable;

  useEffect(() => {
    if (!isOpen || !doctor) return;

    setActiveRescheduleTarget(rescheduleTarget ?? null);
    setStep('slot');
    setShowFullBio(true);
    setFieldErrors({});
    setSubmitError(null);
    setConfirmedAppointment(null);

    if (rescheduleTarget) {
      setSelectedMode(rescheduleTarget.mode);
      setSelectedBranch(rescheduleTarget.branch);
      setSelectedDate(rescheduleTarget.date);
      setSelectedTime('');
      setPatientName(rescheduleTarget.patientName);
      setPatientPhone(rescheduleTarget.patientPhone);
      setPatientEmail(rescheduleTarget.patientEmail);
      setReason(rescheduleTarget.reason);
      setInsuranceProvider(rescheduleTarget.insuranceProvider ?? '');
      setNotes(rescheduleTarget.notes ?? '');
      setAttachmentName(rescheduleTarget.attachmentName);
      setAttachmentSize(rescheduleTarget.attachmentSize);
      setReminderEnabled(rescheduleTarget.reminderEnabled ?? true);
      return;
    }

    const defaultMode: ConsultationMode =
      preselectedMode && doctor.modes.includes(preselectedMode)
        ? preselectedMode
        : doctor.modes[0];
    setSelectedMode(defaultMode);
    const preselectedBranchInfo = preselectedBranch
      ? getBranchInfoRef.current(preselectedBranch)
      : undefined;
    const matchesHospitalId = preselectedBranchInfo
      ? doctor.hospitalIds.includes(preselectedBranchInfo.id) ||
        doctor.hospitalId === preselectedBranchInfo.id
      : false;

    const preferredBranch =
      preselectedBranch &&
      (preselectedBranch === doctor.branch ||
        preselectedBranch === doctor.secondaryBranch ||
        matchesHospitalId)
        ? preselectedBranch
        : doctor.branch;
    setSelectedBranch(preferredBranch);

    if (preselectedSlot) {
      setSelectedDate(preselectedSlot.date);
      setSelectedTime(preselectedSlot.time);
    } else {
      const firstOpenDay = days.find((d) => {
        const all = getAllSlotsForDateRef.current(doctor.id, d.iso);
        return all.some((t) =>
          isSlotAvailableRef.current(doctor.id, d.iso, t, undefined, defaultMode)
        );
      });
      setSelectedDate(firstOpenDay ? firstOpenDay.iso : days[0].iso);
      setSelectedTime('');
    }
    setReason('');
    setNotes('');
    setAttachmentName(undefined);
    setAttachmentSize(undefined);
    setReminderEnabled(true);
  }, [
    isOpen,
    doctor,
    preselectedSlot,
    preselectedMode,
    preselectedBranch,
    rescheduleTarget,
    days,
    getAllSlotsForDateRef,
    getBranchInfoRef,
    isSlotAvailableRef,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || !doctor) return null;

  const theme = SPECIALTY_THEMES[doctor.specialty];
  const branchOptions: ClinicBranch[] = doctor.secondaryBranch
    ? [doctor.branch, doctor.secondaryBranch]
    : [doctor.branch];

  const activeBranchInfo = getBranchInfo(selectedBranch);
  const activeBranchDistance = getDistanceToBranchKm(selectedBranch);
  const activeFee =
    selectedMode === 'Telehealth' ? doctor.telehealthFee : doctor.consultationFee;
  const activeTimezone = getTimezoneOption(timezoneId);

  const allSlotsForSelectedDate = getAllSlotsForDate(doctor.id, selectedDate);
  const openCountForDay = (iso: string) =>
    getAllSlotsForDate(doctor.id, iso).filter((t) =>
      isSlotAvailable(doctor.id, iso, t, activeRescheduleTarget?.id, selectedMode)
    ).length;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    setAttachmentName(file.name);
    setAttachmentSize(sizeLabel);
  };

  const validateDetails = (): boolean => {
    const errors: Record<string, string> = {};
    if (!patientName.trim() || patientName.trim().length < 2) {
      errors.patientName = 'Please enter the patient’s full name.';
    }
    if (!isValidPhone(patientPhone)) {
      errors.patientPhone = 'Enter a valid 10-digit phone number.';
    }
    if (!isValidEmail(patientEmail)) {
      errors.patientEmail = 'Enter a valid email address.';
    }
    if (!reason.trim() || reason.trim().length < 4) {
      errors.reason = 'Please describe your symptoms or reason for visit.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleContinueFromSlot = () => {
    setSubmitError(null);
    if (!selectedTime) {
      setSubmitError('Please select an available time slot to continue.');
      return;
    }
    if (
      !isSlotAvailable(
        doctor.id,
        selectedDate,
        selectedTime,
        activeRescheduleTarget?.id,
        selectedMode
      )
    ) {
      setSubmitError(
        'That slot is no longer available for the chosen mode. Please pick another time.'
      );
      return;
    }
    if (isReschedule) {
      setStep('review');
    } else {
      setStep('details');
    }
  };

  const handleContinueFromDetails = () => {
    setSubmitError(null);
    if (validateDetails()) {
      setStep('review');
    }
  };

  const handleFinalConfirm = () => {
    setSubmitError(null);
    if (isReschedule && activeRescheduleTarget) {
      const res = onConfirmReschedule(
        activeRescheduleTarget.id,
        selectedDate,
        selectedTime,
        selectedMode,
        selectedBranch
      );
      if (!res.ok) {
        setSubmitError(res.error);
        setStep('slot');
        return;
      }
      setConfirmedAppointment(res.appointment);
      setStep('confirmed');
      return;
    }

    const res = onConfirmBooking({
      doctorId: doctor.id,
      branch: selectedBranch,
      date: selectedDate,
      time: selectedTime,
      mode: selectedMode,
      patientName,
      patientPhone,
      patientEmail,
      reason,
      insuranceProvider: insuranceProvider || undefined,
      notes: notes || undefined,
      attachmentName,
      attachmentSize,
      reminderEnabled,
      timezone: timezoneId,
    });

    if (!res.ok) {
      setSubmitError(res.error);
      setStep('slot');
      return;
    }

    setConfirmedAppointment(res.appointment);
    setStep('confirmed');
  };

  const handleStartRescheduleFromConfirmation = () => {
    if (!confirmedAppointment) return;
    setActiveRescheduleTarget(confirmedAppointment);
    setStep('slot');
    setSelectedDate(confirmedAppointment.date);
    setSelectedTime('');
    setSubmitError(null);
  };

  const handleCancelFromConfirmation = () => {
    if (!confirmedAppointment) return;
    onCancelAppointment(confirmedAppointment.id);
    onClose();
    onGoToAppointments();
  };

  const stepLabels: { id: ModalStep; label: string }[] = isReschedule
    ? [
        { id: 'slot', label: '1. Select Mode & Time' },
        { id: 'review', label: '2. Confirm Change' },
      ]
    : [
        { id: 'slot', label: '1. Mode & Slot' },
        { id: 'details', label: '2. Patient Details' },
        { id: 'review', label: '3. Summary' },
      ];

  const selectedSlotDisplay =
    selectedMode === 'Telehealth' && selectedTime
      ? formatSlotForTimezone(selectedTime, timezoneId)
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-900/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div
        className={`bg-white w-full ${
          step === 'confirmed' ? 'sm:max-w-2xl' : 'sm:max-w-5xl'
        } h-full sm:h-auto sm:max-h-[92vh] sm:rounded-2xl border border-indigo-100 shadow-2xl flex flex-col overflow-hidden`}
      >
        {/* Specialty Gradient Top Bar */}
        <div
          className={`h-1.5 w-full bg-gradient-to-r ${theme.cardTopAccent} shrink-0`}
          aria-hidden="true"
        />

        {/* Modal Header: Physician Summary */}
        <div className="px-5 sm:px-6 py-4 border-b border-indigo-100/80 flex items-start justify-between gap-4 bg-gradient-to-r from-[#F5F7FF] to-[#F0FDFA] shrink-0">
          <div className="flex items-start gap-4 min-w-0">
            <DoctorAvatar
              src={doctor.photoUrl}
              name={doctor.name}
              specialty={doctor.specialty}
              size="md"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="booking-modal-title"
                  className="font-display text-lg font-bold text-slate-900 truncate"
                >
                  {doctor.name}
                </h2>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                >
                  {doctor.specialty}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                {doctor.modes.includes('In-Clinic')
                  ? `${doctor.credentials} · ${formatDistanceLabel(activeBranchDistance)} (${selectedBranch})`
                  : `${doctor.credentials} · From ${doctor.cityName} · Online Video Specialist`}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                  <Star
                    className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                  {doctor.rating.toFixed(1)} ({doctor.reviewCount})
                </span>
                <span aria-hidden="true">·</span>
                <span>{doctor.experienceYears} yrs exp</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-800">
                  {doctor.modes.includes('In-Clinic')
                    ? `$${doctor.consultationFee} In-Clinic${
                        doctor.modes.includes('Telehealth')
                          ? ` / $${doctor.telehealthFee} Video`
                          : ''
                      }`
                    : `$${doctor.telehealthFee} Video Consultation`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowFullBio((prev) => !prev)}
                  className="lg:hidden text-indigo-700 hover:text-indigo-900 font-semibold underline underline-offset-2 ml-1"
                >
                  {showFullBio ? 'Hide profile' : 'Show full profile'}
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-white/80 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Step Indicator */}
        {step !== 'confirmed' && (
          <div className="px-5 sm:px-6 py-3 border-b border-slate-200 flex items-center justify-between gap-4 bg-white shrink-0">
            <div className="flex items-center gap-4 overflow-x-auto">
              {stepLabels.map((item) => {
                const active = step === item.id;
                return (
                  <span
                    key={item.id}
                    className={`text-xs font-semibold whitespace-nowrap px-2.5 py-1 rounded-full ${
                      active
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {item.label}
                  </span>
                );
              })}
            </div>
            {isReschedule && activeRescheduleTarget && (
              <span className="text-xs font-mono font-semibold text-indigo-700 whitespace-nowrap">
                Rescheduling {activeRescheduleTarget.referenceId}
              </span>
            )}
          </div>
        )}

        {/* Scrollable Modal Body: Full Doctor Profile + Interactive Booking Steps */}
        <div className="overflow-y-auto flex-1">
          <div
            className={
              step !== 'confirmed'
                ? 'grid grid-cols-1 lg:grid-cols-12 items-stretch'
                : 'p-5 sm:p-6 space-y-6'
            }
          >
            {/* Full Doctor Profile Column (Always visible on desktop; expanded by default on mobile) */}
            {step !== 'confirmed' && (
              <aside
                aria-label="Full doctor profile"
                className={`${
                  showFullBio ? 'block' : 'hidden lg:block'
                } lg:col-span-5 bg-[#F5F7FF]/55 border-b lg:border-b-0 lg:border-r border-indigo-100 p-5 sm:p-6 space-y-5`}
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 uppercase tracking-wider">
                    <Stethoscope className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    <span>About {doctor.name}</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {doctor.bio}
                  </p>
                </div>

                {doctor.focusAreas && doctor.focusAreas.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-800">
                      Areas of Clinical Expertise
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {doctor.focusAreas.map((area) => (
                        <span
                          key={area}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {doctor.careStyle && (
                  <div className="p-3.5 rounded-xl bg-white border border-indigo-100/90 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900">
                      <HeartHandshake className="w-4 h-4 text-teal-600 shrink-0" aria-hidden="true" />
                      <span>Patient Care Approach</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {doctor.careStyle}
                    </p>
                  </div>
                )}

                <dl className="space-y-2.5 text-xs text-slate-700 pt-1 border-t border-indigo-100/80">
                  <div className="flex items-start gap-2">
                    <GraduationCap className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="font-semibold text-slate-900">Education & Training</dt>
                      <dd className="text-slate-600">{doctor.education} · {doctor.credentials}</dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Languages className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="font-semibold text-slate-900">Languages Spoken</dt>
                      <dd className="text-slate-600">{doctor.languages.join(', ')}</dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <dt className="font-semibold text-slate-900">Consultation Hours</dt>
                      <dd className="text-slate-600 tabular-nums">{doctor.consultationHours}</dd>
                    </div>
                  </div>
                </dl>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800">
                    Clinic & Telehealth Schedule
                  </div>
                  <div className="space-y-2">
                    {doctor.weeklySchedule.map((item, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-2 rounded-xl bg-white border border-indigo-100 text-xs flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">{item.days}</div>
                          <div className="text-slate-500 truncate">{item.location}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                            item.mode === 'Telehealth'
                              ? 'bg-violet-50 text-violet-700'
                              : 'bg-teal-50 text-teal-700'
                          }`}
                        >
                          {item.mode}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {activeBranchInfo && (
                  <div className="pt-2 border-t border-indigo-100/80 space-y-2 text-xs">
                    <div className="flex items-start gap-1.5 text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{activeBranchInfo.address}</span>
                    </div>
                    <a
                      href={getDirectionsUrl(
                        activeBranchInfo.address,
                        activeBranchInfo.lat,
                        activeBranchInfo.lng
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                    >
                      <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                      Get Clinic Directions
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                )}
              </aside>
            )}

            <div className={step !== 'confirmed' ? 'lg:col-span-7 p-5 sm:p-6 space-y-6' : 'space-y-6'}>
              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800"
                >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5 text-rose-600"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          {/* STEP 1: MODE, BRANCH/TIMEZONE, DATE & SLOT */}
          {step === 'slot' && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <label className="block text-sm font-bold text-slate-900">
                  Consultation Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!doctor.modes.includes('In-Clinic')}
                    onClick={() => {
                      setSelectedMode('In-Clinic');
                      setSelectedTime('');
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                      !doctor.modes.includes('In-Clinic')
                        ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                        : selectedMode === 'In-Clinic'
                          ? 'border-teal-600 bg-gradient-to-br from-emerald-50 to-teal-50 ring-2 ring-teal-500/30 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-teal-300'
                    }`}
                  >
                    <Building2
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        selectedMode === 'In-Clinic'
                          ? 'text-teal-700'
                          : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          In-Clinic Visit
                        </span>
                        {doctor.modes.includes('In-Clinic') && (
                          <span className="text-xs font-bold text-teal-800 tabular-nums">
                            ${doctor.consultationFee}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 truncate">
                        {doctor.modes.includes('In-Clinic')
                          ? `${formatDistanceLabel(activeBranchDistance)} · ${selectedBranch}`
                          : 'Online Video Only for this specialist'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!doctor.modes.includes('Telehealth')}
                    onClick={() => {
                      setSelectedMode('Telehealth');
                      setSelectedTime('');
                    }}
                    className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                      !doctor.modes.includes('Telehealth')
                        ? 'border-slate-200 bg-slate-50 opacity-55 cursor-not-allowed'
                        : selectedMode === 'Telehealth'
                          ? 'border-indigo-600 bg-gradient-to-br from-violet-50 to-indigo-50 ring-2 ring-indigo-500/30 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-violet-300'
                    }`}
                  >
                    <Video
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        selectedMode === 'Telehealth'
                          ? 'text-violet-700'
                          : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          Video from Anywhere
                        </span>
                        {doctor.modes.includes('Telehealth') && (
                          <span className="text-xs font-bold text-violet-800 tabular-nums">
                            ${doctor.telehealthFee}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {doctor.modes.includes('Telehealth')
                          ? 'Available nationwide · Instant video room'
                          : 'In-Clinic only for this specialist'}
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {selectedMode === 'In-Clinic' && branchOptions.length === 1 && (
                <div className="p-3 rounded-xl border border-teal-200 bg-teal-50/60 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-teal-800 uppercase tracking-wider">
                      Selected Hospital
                    </div>
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {selectedBranch}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-teal-800 tabular-nums shrink-0">
                    {formatDistanceLabel(activeBranchDistance)}
                  </span>
                </div>
              )}

              {selectedMode === 'In-Clinic' && branchOptions.length > 1 && (
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-slate-900">
                    Select Clinic Branch
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {branchOptions.map((bName) => {
                      const info = getBranchInfo(bName);
                      const dist = getDistanceToBranchKm(bName);
                      const active = selectedBranch === bName;
                      return (
                        <button
                          key={bName}
                          type="button"
                          onClick={() => setSelectedBranch(bName)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? 'border-teal-600 bg-teal-50/70'
                              : 'border-slate-200 bg-white hover:border-teal-300'
                          }`}
                        >
                          <div className="text-xs font-bold text-slate-900">
                            {bName}
                          </div>
                          <div className="text-[11px] text-teal-800 font-medium mt-0.5 tabular-nums">
                            {formatDistanceLabel(dist)} · {info?.neighborhood}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedMode === 'Telehealth' && (
                <div className="p-3.5 rounded-xl bg-violet-50/80 border border-violet-200 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-violet-950">
                    Video slots adjusted to your timezone:
                  </span>
                  <select
                    value={timezoneId}
                    onChange={(e) => onUpdateTimezone(e.target.value)}
                    aria-label="Consultation timezone"
                    className="h-8 px-2.5 text-xs font-semibold bg-white border border-violet-200 rounded-lg text-slate-900 focus:outline-none focus:border-violet-600"
                  >
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <option key={tz.id} value={tz.id}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Date Picker Strip */}
              <div className="space-y-2.5">
                <label className="block text-sm font-bold text-slate-900">
                  Select Date
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {days.map((day) => {
                    const count = openCountForDay(day.iso);
                    const isSelected = selectedDate === day.iso;
                    return (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() => {
                          setSelectedDate(day.iso);
                          setSelectedTime('');
                          setSubmitError(null);
                        }}
                        className={`px-2 py-2.5 rounded-xl border text-center transition-all ${
                          isSelected
                            ? 'border-transparent bg-gradient-to-br from-indigo-600 to-teal-600 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300'
                        }`}
                      >
                        <div
                          className={`text-[11px] font-medium ${
                            isSelected ? 'text-indigo-100' : 'text-slate-500'
                          }`}
                        >
                          {day.dayName}
                        </div>
                        <div className="text-xs font-bold mt-0.5 tabular-nums">
                          {day.shortDate}
                        </div>
                        <div
                          className={`text-[10px] mt-1 tabular-nums font-semibold ${
                            isSelected
                              ? 'text-white'
                              : count > 0
                                ? 'text-teal-700'
                                : 'text-slate-400'
                          }`}
                        >
                          {count > 0 ? `${count} open` : 'Full'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Slots */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-bold text-slate-900">
                    Available Times · {formatReadableDate(selectedDate)}
                    {selectedMode === 'Telehealth'
                      ? ` (${activeTimezone.shortCode})`
                      : ''}
                  </label>
                  <span className="text-xs font-semibold text-teal-700 tabular-nums">
                    {openCountForDay(selectedDate)} available
                  </span>
                </div>

                {allSlotsForSelectedDate.length === 0 ? (
                  <div className="p-6 rounded-xl border border-slate-200 bg-slate-50 text-center text-sm text-slate-600">
                    No consultation slots scheduled for this date.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {allSlotsForSelectedDate.map((time) => {
                      const available = isSlotAvailable(
                        doctor.id,
                        selectedDate,
                        time,
                        activeRescheduleTarget?.id,
                        selectedMode
                      );
                      const blocked = isSlotBlocked(doctor.id, selectedDate, time);
                      const isCurrentRescheduleSlot =
                        activeRescheduleTarget &&
                        activeRescheduleTarget.date === selectedDate &&
                        activeRescheduleTarget.time === time;
                      const isSelected = selectedTime === time;

                      const tzFormatted =
                        selectedMode === 'Telehealth'
                          ? formatSlotForTimezone(time, timezoneId)
                          : null;

                      return (
                        <button
                          key={time}
                          type="button"
                          disabled={!available}
                          onClick={() => {
                            setSelectedTime(time);
                            setSubmitError(null);
                          }}
                          className={`px-3 py-2.5 rounded-xl border text-sm font-semibold tabular-nums transition-all ${
                            !available
                              ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed line-through'
                              : isSelected
                                ? selectedMode === 'Telehealth'
                                  ? 'border-violet-600 bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-sm'
                                  : 'border-teal-600 bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                                : 'border-indigo-100 bg-[#F5F7FF] text-slate-800 hover:border-indigo-400 hover:bg-indigo-50'
                          }`}
                        >
                          <div>{tzFormatted ? tzFormatted.time : time}</div>
                          {tzFormatted?.dayShiftLabel && available && (
                            <div
                              className={`text-[10px] font-normal ${
                                isSelected ? 'text-indigo-100' : 'text-slate-500'
                              }`}
                            >
                              {tzFormatted.dayShiftLabel} ({tzFormatted.shortCode})
                            </div>
                          )}
                          {!available && (
                            <div className="text-[10px] no-underline font-normal">
                              {blocked ? 'Unavailable' : 'Booked'}
                            </div>
                          )}
                          {available && isCurrentRescheduleSlot && (
                            <div
                              className={`text-[10px] font-normal ${
                                isSelected ? 'text-indigo-100' : 'text-slate-500'
                              }`}
                            >
                              Current
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: PATIENT DETAILS & FILE UPLOAD */}
          {step === 'details' && (
            <div className="space-y-5">
              <div className="p-3.5 rounded-xl bg-gradient-to-r from-[#F5F7FF] to-[#F0FDFA] border border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                <span className="font-medium">
                  {formatReadableDate(selectedDate)} at{' '}
                  <strong className="font-bold text-indigo-800 tabular-nums">
                    {selectedSlotDisplay
                      ? `${selectedSlotDisplay.time} ${selectedSlotDisplay.shortCode}`
                      : selectedTime}
                  </strong>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-semibold ${
                    selectedMode === 'In-Clinic'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-violet-50 text-violet-700 border border-violet-200'
                  }`}
                >
                  {selectedMode === 'In-Clinic'
                    ? `In-Clinic · ${selectedBranch}`
                    : 'Video Consultation'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="patient-name"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    Patient Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="patient-name"
                    type="text"
                    value={patientName}
                    onChange={(e) => {
                      setPatientName(e.target.value);
                      if (fieldErrors.patientName) {
                        setFieldErrors((p) => ({ ...p, patientName: '' }));
                      }
                    }}
                    placeholder="e.g., Clara Henderson"
                    className={`w-full h-11 px-3.5 text-sm rounded-xl border bg-white text-slate-900 focus:outline-none focus:ring-2 ${
                      fieldErrors.patientName
                        ? 'border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-indigo-600 focus:ring-indigo-600/15'
                    }`}
                  />
                  {fieldErrors.patientName && (
                    <p className="mt-1 text-xs text-rose-700">
                      {fieldErrors.patientName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="patient-phone"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    Phone Number <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="patient-phone"
                    type="tel"
                    value={patientPhone}
                    onChange={(e) => {
                      setPatientPhone(e.target.value);
                      if (fieldErrors.patientPhone) {
                        setFieldErrors((p) => ({ ...p, patientPhone: '' }));
                      }
                    }}
                    placeholder="(415) 555-0199"
                    className={`w-full h-11 px-3.5 text-sm rounded-xl border bg-white text-slate-900 focus:outline-none focus:ring-2 ${
                      fieldErrors.patientPhone
                        ? 'border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-indigo-600 focus:ring-indigo-600/15'
                    }`}
                  />
                  {fieldErrors.patientPhone && (
                    <p className="mt-1 text-xs text-rose-700">
                      {fieldErrors.patientPhone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="patient-email"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    Email Address <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="patient-email"
                    type="email"
                    value={patientEmail}
                    onChange={(e) => {
                      setPatientEmail(e.target.value);
                      if (fieldErrors.patientEmail) {
                        setFieldErrors((p) => ({ ...p, patientEmail: '' }));
                      }
                    }}
                    placeholder="name@example.com"
                    className={`w-full h-11 px-3.5 text-sm rounded-xl border bg-white text-slate-900 focus:outline-none focus:ring-2 ${
                      fieldErrors.patientEmail
                        ? 'border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-indigo-600 focus:ring-indigo-600/15'
                    }`}
                  />
                  {fieldErrors.patientEmail && (
                    <p className="mt-1 text-xs text-rose-700">
                      {fieldErrors.patientEmail}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="visit-reason"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    Symptoms / Reason for Visit <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="visit-reason"
                    type="text"
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      if (fieldErrors.reason) {
                        setFieldErrors((p) => ({ ...p, reason: '' }));
                      }
                    }}
                    placeholder="Briefly describe symptoms or type of consultation"
                    className={`w-full h-11 px-3.5 text-sm rounded-xl border bg-white text-slate-900 focus:outline-none focus:ring-2 ${
                      fieldErrors.reason
                        ? 'border-rose-500 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-indigo-600 focus:ring-indigo-600/15'
                    }`}
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_REASONS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setReason(preset);
                          setFieldErrors((p) => ({ ...p, reason: '' }));
                        }}
                        className="px-2.5 py-1 text-xs font-medium rounded-full border border-indigo-100 bg-[#F5F7FF] text-indigo-800 hover:bg-indigo-100 transition-colors"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  {fieldErrors.reason && (
                    <p className="mt-1 text-xs text-rose-700">{fieldErrors.reason}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="insurance-provider"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    Insurance Provider (Optional)
                  </label>
                  <select
                    id="insurance-provider"
                    value={insuranceProvider}
                    onChange={(e) => setInsuranceProvider(e.target.value)}
                    className="w-full h-11 px-3 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                  >
                    <option value="">Select insurance or self-pay</option>
                    {INSURANCE_OPTIONS.map((ins) => (
                      <option key={ins} value={ins}>
                        {ins}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="patient-notes"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    Additional Notes (Optional)
                  </label>
                  <input
                    id="patient-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Allergies, medications, or preferences"
                    className="w-full h-11 px-3.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-indigo-600"
                  />
                </div>

                <div className="sm:col-span-2 space-y-2">
                  <label className="block text-sm font-semibold text-slate-800">
                    Medical Report or Prior Prescription (Optional)
                  </label>
                  {attachmentName ? (
                    <div className="px-3.5 py-2.5 rounded-xl border border-teal-200 bg-[#F0FDFA] flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText
                          className="w-4 h-4 text-teal-700 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-slate-900 truncate">
                          {attachmentName}
                        </span>
                        {attachmentSize && (
                          <span className="text-slate-500 tabular-nums shrink-0">
                            ({attachmentSize})
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachmentName(undefined);
                          setAttachmentSize(undefined);
                        }}
                        aria-label="Remove uploaded report"
                        className="p-1 text-slate-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-indigo-200 bg-[#F5F7FF]/60 hover:bg-indigo-50/70 cursor-pointer text-xs font-medium text-indigo-800 transition-colors">
                      <Paperclip className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                      <span>
                        Attach lab results, imaging PDF, or photo (.pdf, .jpg, .png)
                      </span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>

                <div className="sm:col-span-2 pt-1">
                  <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reminderEnabled}
                      onChange={(e) => setReminderEnabled(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
                    />
                    <Bell className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                    <span>Send SMS & email reminder 1 hour before visit</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: COLORFUL BOOKING SUMMARY */}
          {step === 'review' && (
            <div className="space-y-5">
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-slate-900">
                  {isReschedule
                    ? 'Review Updated Appointment'
                    : 'Review Appointment Summary'}
                </h3>
                <p className="text-sm text-slate-600">
                  Verify your consultation mode, date, location or video details, and
                  visit fee.
                </p>
              </div>

              <dl className="divide-y divide-indigo-100/80 border border-indigo-100 rounded-2xl bg-gradient-to-br from-[#F5F7FF] via-white to-[#F0FDFA] text-sm shadow-sm overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Physician</dt>
                  <dd className="font-semibold text-slate-900 text-right">
                    {doctor.name}, {doctor.credentials} · {doctor.specialty}
                  </dd>
                </div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Date & Time</dt>
                  <dd className="font-bold text-indigo-700 text-right tabular-nums">
                    {formatReadableDate(selectedDate)} ·{' '}
                    {selectedSlotDisplay
                      ? `${selectedSlotDisplay.time} ${selectedSlotDisplay.shortCode}`
                      : selectedTime}
                  </dd>
                </div>
                <div className="px-4 py-3.5 flex items-start justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Visit Location</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {selectedMode === 'In-Clinic' ? (
                      <span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mb-1">
                          In-Clinic · {selectedBranch}
                        </span>
                        {activeBranchInfo && (
                          <span className="block text-xs font-normal text-slate-500">
                            {activeBranchInfo.address}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-violet-50 text-violet-700 border border-violet-200 mb-1">
                          Video Consultation (Online)
                        </span>
                        <span className="block text-xs font-normal text-violet-700">
                          Secure video room link ready immediately after confirmation
                        </span>
                      </span>
                    )}
                  </dd>
                </div>
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Patient</dt>
                  <dd className="font-medium text-slate-900 text-right">
                    {patientName} · {patientPhone}
                  </dd>
                </div>
                <div className="px-4 py-3.5 flex items-start justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Reason</dt>
                  <dd className="text-slate-900 text-right">{reason}</dd>
                </div>
                {attachmentName && (
                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <dt className="text-slate-500">Attached Report</dt>
                    <dd className="text-slate-900 text-right font-mono text-xs">
                      {attachmentName}
                    </dd>
                  </div>
                )}
                <div className="px-4 py-4 flex items-center justify-between gap-4 bg-white">
                  <dt className="font-semibold text-slate-800">Consultation Fee</dt>
                  <dd className="font-display text-base font-extrabold text-teal-700 tabular-nums">
                    ${activeFee}.00 ({selectedMode})
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* STEP 4: CELEBRATORY CONFIRMATION CARD */}
          {step === 'confirmed' && confirmedAppointment && (
            <div className="space-y-6">
              <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/20 flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <Sparkles className="w-6 h-6 text-white" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-extrabold">
                    {isReschedule
                      ? 'Appointment Updated!'
                      : 'Booking Confirmed!'}
                  </h3>
                  <p className="text-sm text-emerald-50">
                    Confirmation sent to{' '}
                    <span className="font-semibold text-white">
                      {confirmedAppointment.patientEmail}
                    </span>
                    {confirmedAppointment.reminderEnabled
                      ? ' with 1-hour reminder active.'
                      : '.'}
                  </p>
                </div>
              </div>

              <div className="border border-indigo-100 rounded-2xl divide-y divide-indigo-100/70 overflow-hidden shadow-sm">
                <div className="px-4 py-4 grid grid-cols-2 gap-4 bg-[#F5F7FF]">
                  <div>
                    <span className="text-xs text-slate-500 block">
                      Booking Reference ID
                    </span>
                    <span className="font-mono text-base font-bold text-indigo-800 tracking-wide">
                      {confirmedAppointment.referenceId}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500 block">
                      Queue Token Number
                    </span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-900 font-mono text-sm font-bold mt-0.5">
                      {confirmedAppointment.tokenNumber}
                    </span>
                  </div>
                </div>

                <div className="px-4 py-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-white">
                  <div>
                    <div className="text-xs text-slate-500">Date & Time</div>
                    <div className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5 tabular-nums">
                      <Calendar className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                      {formatReadableDate(confirmedAppointment.date)} ·{' '}
                      {confirmedAppointment.mode === 'Telehealth'
                        ? (() => {
                            const tz = formatSlotForTimezone(
                              confirmedAppointment.time,
                              confirmedAppointment.timezone ?? timezoneId
                            );
                            return `${tz.time} ${tz.shortCode}`;
                          })()
                        : confirmedAppointment.time}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Consultation Type</div>
                    <div className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-teal-600" aria-hidden="true" />
                      {confirmedAppointment.mode}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Physician</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {doctor.name} ({doctor.specialty})
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Location / Access</div>
                    <div className="font-medium text-slate-900 mt-0.5">
                      {confirmedAppointment.mode === 'In-Clinic'
                        ? activeBranchInfo?.address ?? confirmedAppointment.branch
                        : 'Virtual Video Consultation Room'}
                    </div>
                  </div>
                </div>

                {confirmedAppointment.mode === 'Telehealth' && (
                  <div className="px-4 py-3 bg-violet-50/70 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-violet-800 uppercase tracking-wider block">
                        Virtual Meeting Link
                      </span>
                      <span className="font-mono text-xs font-semibold text-violet-950 truncate block">
                        {getVirtualMeetingLink(confirmedAppointment.referenceId)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const url = getVirtualMeetingLink(
                          confirmedAppointment.referenceId
                        );
                        void navigator.clipboard?.writeText(url);
                        setCopiedMeetingLink(true);
                        window.setTimeout(() => setCopiedMeetingLink(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-violet-800 bg-white border border-violet-200 hover:bg-violet-100 rounded-lg transition-colors shrink-0"
                    >
                      {copiedMeetingLink ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          Copy Link
                        </>
                      )}
                    </button>
                  </div>
                )}

                <div className="px-4 py-3.5 bg-slate-50/70 flex flex-wrap items-center gap-2.5">
                  {confirmedAppointment.mode === 'Telehealth' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onJoinVideoCall(confirmedAppointment);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 rounded-xl shadow-sm transition-all"
                    >
                      <Video className="w-3.5 h-3.5" aria-hidden="true" />
                      Join Video Consultation
                    </button>
                  ) : (
                    activeBranchInfo && (
                      <a
                        href={getDirectionsUrl(
                          activeBranchInfo.address,
                          activeBranchInfo.lat,
                          activeBranchInfo.lng
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-xl transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                        Get Clinic Directions
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      downloadICSReminder({
                        title: `MediConnect: ${doctor.name} (${confirmedAppointment.mode})`,
                        description: `Ref: ${confirmedAppointment.referenceId} | Token: ${confirmedAppointment.tokenNumber} | Reason: ${confirmedAppointment.reason}`,
                        location:
                          confirmedAppointment.mode === 'In-Clinic'
                            ? activeBranchInfo?.address ?? confirmedAppointment.branch
                            : getVirtualMeetingLink(confirmedAppointment.referenceId),
                        dateISO: confirmedAppointment.date,
                        time12h: confirmedAppointment.time,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    Add to Calendar (.ics)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleStartRescheduleFromConfirmation}
                    className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                  >
                    Reschedule
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelFromConfirmation}
                    className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-700 border border-rose-200 hover:bg-rose-50 rounded-xl transition-colors"
                  >
                    Cancel Visit
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
                  >
                    Book Another
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToAppointments();
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl shadow-sm transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    My Appointments
                  </button>
                </div>
              </div>
            </div>
          )}
            </div>
          </div>
        </div>

        {/* Modal Footer Navigation */}
        {step !== 'confirmed' && (
          <div className="px-5 sm:px-6 py-4 border-t border-indigo-100 bg-[#F5F7FF]/60 flex items-center justify-between gap-3 shrink-0">
            {step === 'slot' ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 rounded-xl"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStep(
                    step === 'review'
                      ? isReschedule
                        ? 'slot'
                        : 'details'
                      : 'slot'
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900 rounded-xl"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </button>
            )}

            {step === 'slot' && (
              <button
                type="button"
                onClick={handleContinueFromSlot}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl shadow-sm transition-all"
              >
                {isReschedule ? 'Review New Time' : 'Continue to Details'}
              </button>
            )}

            {step === 'details' && (
              <button
                type="button"
                onClick={handleContinueFromDetails}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl shadow-sm transition-all"
              >
                Review Summary
              </button>
            )}

            {step === 'review' && (
              <button
                type="button"
                onClick={handleFinalConfirm}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl shadow-sm transition-all"
              >
                {isReschedule ? 'Confirm Reschedule' : 'Confirm Appointment'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
