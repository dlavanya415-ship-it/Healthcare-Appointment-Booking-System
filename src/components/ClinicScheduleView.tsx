import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarCheck,
  CheckCircle2,
  FileText,
  Lock,
  Plus,
  RotateCcw,
  Unlock,
  UserRound,
  Video,
  XCircle,
} from 'lucide-react';
import type { SlotModeCapability } from '../hooks/useHealthcareStore';
import type {
  Appointment,
  AppointmentStatus,
  ClinicBranch,
  ClinicLocation,
  Doctor,
} from '../types/healthcare';
import {
  formatReadableDate,
  getRelativeDateISO,
  getTodayISO,
} from '../utils/dateUtils';
import { SPECIALTY_THEMES } from '../utils/specialtyTheme';
import { DoctorAvatar } from './DoctorAvatar';

interface ClinicScheduleViewProps {
  doctors: Doctor[];
  activeBranches: ClinicLocation[];
  userCityName: string;
  appointments: Appointment[];
  getAllSlotsForDate: (doctorId: string, date: string) => string[];
  isSlotBlocked: (doctorId: string, date: string, time: string) => boolean;
  getSlotModeCapability: (
    doctorId: string,
    date: string,
    time: string
  ) => SlotModeCapability;
  onCycleSlotMode: (doctorId: string, date: string, time: string) => void;
  getBookedAppointmentForSlot: (
    doctorId: string,
    date: string,
    time: string
  ) => Appointment | undefined;
  onUpdateStatus: (appointmentId: string, status: AppointmentStatus) => void;
  onToggleSlotBlocked: (doctorId: string, date: string, time: string) => void;
  onAddCustomSlot: (
    doctorId: string,
    date: string,
    time: string
  ) => { ok: boolean; error?: string };
  onResetDemoData: () => void;
  onSwitchToPatientView: () => void;
}

export function ClinicScheduleView({
  doctors,
  activeBranches,
  userCityName,
  appointments,
  getAllSlotsForDate,
  isSlotBlocked,
  getSlotModeCapability,
  onCycleSlotMode,
  getBookedAppointmentForSlot,
  onUpdateStatus,
  onToggleSlotBlocked,
  onAddCustomSlot,
  onResetDemoData,
  onSwitchToPatientView,
}: ClinicScheduleViewProps) {
  const dateOptions = useMemo(() => {
    const list: { iso: string; label: string }[] = [];
    for (let offset = -4; offset <= 6; offset++) {
      const iso = getRelativeDateISO(offset);
      list.push({
        iso,
        label: formatReadableDate(iso),
      });
    }
    return list;
  }, []);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayISO());
  const [selectedBranch, setSelectedBranch] = useState<ClinicBranch | 'All'>('All');
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('All');
  const [tableStatusFilter, setTableStatusFilter] = useState<
    AppointmentStatus | 'All'
  >('All');
  const [newSlotInputs, setNewSlotInputs] = useState<Record<string, string>>({});
  const [slotErrors, setSlotErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (
      selectedBranch !== 'All' &&
      !activeBranches.some((b) => b.name === selectedBranch)
    ) {
      setSelectedBranch('All');
      setSelectedDoctorId('All');
    }
  }, [activeBranches, selectedBranch]);

  const selectedBranchId = useMemo(
    () => activeBranches.find((b) => b.name === selectedBranch)?.id,
    [activeBranches, selectedBranch]
  );

  const visibleDoctors = useMemo(() => {
    return doctors.filter((doc) => {
      if (
        selectedBranch !== 'All' &&
        doc.hospitalId !== selectedBranchId &&
        doc.branch !== selectedBranch
      ) {
        return false;
      }
      if (selectedDoctorId !== 'All' && doc.id !== selectedDoctorId) return false;
      return true;
    });
  }, [doctors, selectedBranch, selectedBranchId, selectedDoctorId]);

  const doctorById = useMemo(
    () => new Map(doctors.map((d) => [d.id, d])),
    [doctors]
  );

  const kpiSummary = useMemo(() => {
    const scoped = appointments.filter((a) => {
      if (selectedBranch !== 'All' && a.branch !== selectedBranch) return false;
      if (selectedDoctorId !== 'All' && a.doctorId !== selectedDoctorId) return false;
      return true;
    });
    const activeBookings = scoped.filter((a) => a.status !== 'Cancelled');
    return {
      totalBookings: scoped.length,
      inClinicCount: activeBookings.filter((a) => a.mode === 'In-Clinic').length,
      telehealthCount: activeBookings.filter((a) => a.mode === 'Telehealth').length,
      completed: scoped.filter((a) => a.status === 'Completed').length,
    };
  }, [appointments, selectedBranch, selectedDoctorId]);

  const managementAppointments = useMemo(() => {
    return appointments
      .filter((a) => {
        if (selectedBranch !== 'All' && a.branch !== selectedBranch) return false;
        if (selectedDoctorId !== 'All' && a.doctorId !== selectedDoctorId) return false;
        if (tableStatusFilter !== 'All' && a.status !== tableStatusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return a.time.localeCompare(b.time);
      });
  }, [appointments, selectedBranch, selectedDoctorId, tableStatusFilter]);

  const handleAddSlotSubmit = (doctorId: string) => {
    const raw = newSlotInputs[doctorId] ?? '';
    const res = onAddCustomSlot(doctorId, selectedDate, raw);
    if (!res.ok) {
      setSlotErrors((prev) => ({
        ...prev,
        [doctorId]: res.error ?? 'Invalid time format.',
      }));
      return;
    }
    setSlotErrors((prev) => ({ ...prev, [doctorId]: '' }));
    setNewSlotInputs((prev) => ({ ...prev, [doctorId]: '' }));
  };

  return (
    <div className="space-y-6">
      {/* Staff Workspace Header + Colorful Stats Cards */}
      <section className="bg-white border border-indigo-100 rounded-2xl p-6 sm:p-8 shadow-sm shadow-indigo-500/5 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gradient-to-r from-indigo-50 to-teal-50 text-indigo-700 border border-indigo-200">
              Clinic Staff & Physician Operations · {userCityName}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Staff & Doctor Schedule View
            </h1>
            <p className="text-sm text-slate-600">
              Review daily bookings across branches, toggle slot modes between In-Clinic
              and Video Telehealth, and update visit status.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onResetDemoData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset Demo Data
            </button>
            <button
              type="button"
              onClick={onSwitchToPatientView}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl shadow-sm transition-all"
            >
              <UserRound className="w-3.5 h-3.5" aria-hidden="true" />
              Switch to Patient View
            </button>
          </div>
        </div>

        {/* Colorful KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50 to-indigo-100/50 border border-indigo-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-indigo-800">Total Bookings</div>
              <div className="font-display text-2xl font-extrabold text-indigo-950 mt-1">
                {kpiSummary.totalBookings}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <CalendarCheck className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100/50 border border-teal-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-teal-800">In-Clinic</div>
              <div className="font-display text-2xl font-extrabold text-teal-950 mt-1">
                {kpiSummary.inClinicCount}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-50 to-purple-100/50 border border-violet-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-violet-800">
                Video Consults
              </div>
              <div className="font-display text-2xl font-extrabold text-violet-950 mt-1">
                {kpiSummary.telehealthCount}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-xs">
              <Video className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50 to-cyan-100/50 border border-sky-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-sky-800">Completed</div>
              <div className="font-display text-2xl font-extrabold text-sky-950 mt-1">
                {kpiSummary.completed}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Appointment Management Table */}
      <section className="bg-white border border-indigo-100 rounded-2xl overflow-hidden shadow-sm shadow-indigo-500/5">
        <div className="px-5 sm:px-6 py-4 border-b border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-[#F5F7FF] to-white">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Appointment Management Queue ({managementAppointments.length})
            </h2>
            <p className="text-xs text-slate-600">
              Mark patient visits Completed or Cancelled in real time across clinics and telehealth.
            </p>
          </div>
          <div
            role="group"
            aria-label="Filter appointment management table by status"
            className="inline-flex items-center p-1 bg-slate-100 rounded-xl gap-1 self-start sm:self-auto"
          >
            {(['All', 'Upcoming', 'Completed', 'Cancelled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setTableStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  tableStatusFilter === status
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {managementAppointments.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No appointments match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Ref / Token</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Doctor & Hospital</th>
                  <th className="py-3 px-4">Schedule</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Staff Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {managementAppointments.map((apt) => {
                  const doc = doctorById.get(apt.doctorId);
                  return (
                    <tr key={apt.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <div className="font-mono font-bold text-indigo-800 text-xs">
                          {apt.referenceId}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          Token {apt.tokenNumber}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{apt.patientName}</div>
                        <div className="text-xs text-slate-500 truncate max-w-[200px]">
                          {apt.reason}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {doc?.name ?? 'Assigned Specialist'}
                        </div>
                        <div className="text-xs text-slate-500">{apt.branch}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                        <div className="font-medium text-slate-900">
                          {formatReadableDate(apt.date)}
                        </div>
                        <div className="font-mono text-xs text-slate-500">{apt.time}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            apt.mode === 'Telehealth'
                              ? 'bg-violet-50 text-violet-700 border-violet-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {apt.mode === 'Telehealth' ? (
                            <Video className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Building2 className="w-3 h-3" aria-hidden="true" />
                          )}
                          {apt.mode}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            apt.status === 'Upcoming'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : apt.status === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {apt.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {apt.status === 'Upcoming' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(apt.id, 'Completed')}
                                className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors"
                              >
                                Complete
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateStatus(apt.id, 'Cancelled')}
                                className="px-2.5 py-1 text-xs font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg transition-colors"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {(apt.status === 'Completed' || apt.status === 'Cancelled') && (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(apt.id, 'Upcoming')}
                              className="px-2.5 py-1 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                            >
                              Reopen
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Schedule Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label
            htmlFor="staff-date-select"
            className="block text-xs font-semibold text-slate-600 mb-1"
          >
            Schedule Date
          </label>
          <select
            id="staff-date-select"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-indigo-100 rounded-xl text-slate-900 focus:outline-none focus:border-indigo-600 shadow-xs"
          >
            {dateOptions.map((opt) => (
              <option key={opt.iso} value={opt.iso}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="staff-branch-select"
            className="block text-xs font-semibold text-slate-600 mb-1"
          >
            Clinic Branch
          </label>
          <select
            id="staff-branch-select"
            value={selectedBranch}
            onChange={(e) => {
              setSelectedBranch(e.target.value as ClinicBranch | 'All');
              setSelectedDoctorId('All');
            }}
            className="w-full h-10 px-3 text-sm bg-white border border-indigo-100 rounded-xl text-slate-900 focus:outline-none focus:border-indigo-600 shadow-xs"
          >
            <option value="All">All {userCityName} Branches & Telehealth</option>
            {activeBranches.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="staff-doctor-select"
            className="block text-xs font-semibold text-slate-600 mb-1"
          >
            Physician
          </label>
          <select
            id="staff-doctor-select"
            value={selectedDoctorId}
            onChange={(e) => setSelectedDoctorId(e.target.value)}
            className="w-full h-10 px-3 text-sm bg-white border border-indigo-100 rounded-xl text-slate-900 focus:outline-none focus:border-indigo-600 shadow-xs"
          >
            <option value="All">All Physicians</option>
            {doctors
              .filter(
                (d) =>
                  selectedBranch === 'All' ||
                  (selectedBranchId && d.hospitalIds.includes(selectedBranchId)) ||
                  d.branch === selectedBranch ||
                  d.secondaryBranch === selectedBranch
              )
              .map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} ({doc.specialty})
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Physician Daily Rosters */}
      <div className="space-y-6">
        {visibleDoctors.map((doctor) => {
          const allSlots = getAllSlotsForDate(doctor.id, selectedDate);
          const slotInput = newSlotInputs[doctor.id] ?? '';
          const slotError = slotErrors[doctor.id] ?? '';
          const specTheme = SPECIALTY_THEMES[doctor.specialty];

          const cancelledForDay = appointments.filter(
            (a) =>
              a.doctorId === doctor.id &&
              a.date === selectedDate &&
              a.status === 'Cancelled'
          );

          return (
            <section
              key={doctor.id}
              className="bg-white border border-indigo-100 rounded-2xl overflow-hidden shadow-sm shadow-indigo-500/5"
            >
              <div
                className={`h-1 w-full bg-gradient-to-r ${specTheme.cardTopAccent}`}
                aria-hidden="true"
              />

              {/* Doctor Header + Add Slot Control */}
              <div className="px-5 py-4 bg-gradient-to-r from-[#F5F7FF] to-white border-b border-indigo-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <DoctorAvatar
                    src={doctor.photoUrl}
                    name={doctor.name}
                    specialty={doctor.specialty}
                    size="sm"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        {doctor.name}
                      </h2>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${specTheme.badgeBg} ${specTheme.badgeText} ${specTheme.badgeBorder}`}
                      >
                        {doctor.specialty}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {doctor.branch}
                      {doctor.secondaryBranch ? ` / ${doctor.secondaryBranch}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-start md:items-end gap-1">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={slotInput}
                      onChange={(e) => {
                        setNewSlotInputs((prev) => ({
                          ...prev,
                          [doctor.id]: e.target.value,
                        }));
                        if (slotError) {
                          setSlotErrors((prev) => ({ ...prev, [doctor.id]: '' }));
                        }
                      }}
                      placeholder="Add slot (e.g. 05:15 PM)"
                      aria-label={`Add custom time slot for ${doctor.name}`}
                      className="h-9 w-44 px-3 text-xs bg-white border border-indigo-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSlotSubmit(doctor.id)}
                      className="inline-flex items-center gap-1 h-9 px-3.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl transition-all whitespace-nowrap shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add Slot
                    </button>
                  </div>
                  {slotError && (
                    <span className="text-xs text-rose-700 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" aria-hidden="true" />
                      {slotError}
                    </span>
                  )}
                </div>
              </div>

              {/* Chronological Slot Table */}
              <div className="divide-y divide-slate-100">
                {allSlots.map((time) => {
                  const booked = getBookedAppointmentForSlot(
                    doctor.id,
                    selectedDate,
                    time
                  );
                  const blocked = isSlotBlocked(doctor.id, selectedDate, time);
                  const modeCap = getSlotModeCapability(
                    doctor.id,
                    selectedDate,
                    time
                  );

                  return (
                    <div
                      key={time}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F5F7FF]/50 transition-colors"
                    >
                      <div className="flex items-start sm:items-center gap-4 min-w-0">
                        <div className="w-20 shrink-0 font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {time}
                        </div>

                        {booked ? (
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                              <span className="font-bold text-slate-900">
                                {booked.patientName}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-mono text-[11px] font-bold">
                                {booked.tokenNumber}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  booked.mode === 'Telehealth'
                                    ? 'bg-violet-50 text-violet-700 border-violet-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {booked.mode === 'Telehealth' ? (
                                  <Video className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <Building2 className="w-3 h-3" aria-hidden="true" />
                                )}
                                {booked.mode}
                              </span>
                              <span className="font-mono text-xs text-slate-500">
                                {booked.referenceId}
                              </span>
                              {booked.attachmentName && (
                                <span className="inline-flex items-center gap-1 text-xs text-indigo-700 font-mono">
                                  <FileText className="w-3 h-3" aria-hidden="true" />
                                  Report
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 truncate">
                              {booked.reason}
                            </p>
                          </div>
                        ) : blocked ? (
                          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                            <Lock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            <span>Slot blocked by clinic staff</span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-teal-800">
                            <span>Open for booking</span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-slate-600 font-normal">
                              Mode:{' '}
                              <strong className="font-semibold text-indigo-800">
                                {modeCap === 'Both'
                                  ? 'In-Clinic or Telehealth'
                                  : `${modeCap} Only`}
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ml-4">
                        {booked ? (
                          <>
                            {booked.status === 'Upcoming' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 mr-1">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                Booked
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 mr-1">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                Completed
                              </span>
                            )}

                            {booked.status === 'Upcoming' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStatus(booked.id, 'Completed')
                                  }
                                  className="px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
                                >
                                  Mark Completed
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateStatus(booked.id, 'Cancelled')
                                  }
                                  className="px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap"
                                >
                                  Cancel Visit
                                </button>
                              </>
                            )}
                            {booked.status === 'Completed' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateStatus(booked.id, 'Upcoming')
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                              >
                                Reopen
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {!blocked && doctor.modes.includes('Telehealth') && (
                              <button
                                type="button"
                                onClick={() =>
                                  onCycleSlotMode(doctor.id, selectedDate, time)
                                }
                                className="px-2.5 py-1.5 text-xs font-semibold text-violet-800 bg-violet-50 border border-violet-200 hover:bg-violet-100 rounded-lg transition-colors whitespace-nowrap"
                              >
                                Mode: {modeCap}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onToggleSlotBlocked(doctor.id, selectedDate, time)
                              }
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                                blocked
                                  ? 'text-teal-800 bg-teal-50 border-teal-200 hover:bg-teal-100'
                                  : 'text-slate-600 bg-white border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {blocked ? (
                                <>
                                  <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                  Open Slot
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                  Block Slot
                                </>
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                {cancelledForDay.length > 0 && (
                  <div className="px-5 py-3 bg-rose-50/40 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-500">
                      Cancelled on {formatReadableDate(selectedDate)}
                    </div>
                    {cancelledForDay.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"
                      >
                        <div className="flex items-center gap-2">
                          <XCircle className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                          <span className="font-mono tabular-nums">{c.time}</span>
                          <span>·</span>
                          <span className="font-semibold text-slate-800">
                            {c.patientName}
                          </span>
                          <span>·</span>
                          <span className="font-mono">{c.referenceId}</span>
                        </div>
                        <span className="text-rose-700 font-semibold">
                          Cancelled (slot reopened)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
