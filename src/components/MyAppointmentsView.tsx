import { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Navigation,
  Search,
  Video,
  XCircle,
} from 'lucide-react';
import type {
  Appointment,
  AppointmentStatus,
  ClinicBranch,
  ClinicLocation,
  Doctor,
} from '../types/healthcare';
import {
  formatDistanceLabel,
  formatReadableDate,
  formatSlotForTimezone,
  getDirectionsUrl,
  getVirtualMeetingLink,
} from '../utils/dateUtils';
import { SPECIALTY_THEMES } from '../utils/specialtyTheme';
import { DoctorAvatar } from './DoctorAvatar';

interface MyAppointmentsViewProps {
  appointments: Appointment[];
  timezoneId: string;
  getDoctorById: (id: string) => Doctor | undefined;
  getBranchInfo: (branch: ClinicBranch) => ClinicLocation | undefined;
  getDistanceToBranchKm: (branch: ClinicBranch) => number;
  onReschedule: (appointment: Appointment) => void;
  onCancel: (appointmentId: string) => void;
  onJoinVideoCall: (appointment: Appointment) => void;
  onBookAgain: (doctor: Doctor) => void;
  onFindDoctor: () => void;
}

const TABS: {
  id: AppointmentStatus;
  label: string;
  activeClass: string;
}[] = [
  {
    id: 'Upcoming',
    label: 'Upcoming',
    activeClass: 'bg-gradient-to-r from-indigo-600 to-teal-600 text-white shadow-sm',
  },
  {
    id: 'Completed',
    label: 'Completed',
    activeClass: 'bg-emerald-600 text-white shadow-sm',
  },
  {
    id: 'Cancelled',
    label: 'Cancelled',
    activeClass: 'bg-rose-600 text-white shadow-sm',
  },
];

export function MyAppointmentsView({
  appointments,
  timezoneId,
  getDoctorById,
  getBranchInfo,
  getDistanceToBranchKm,
  onReschedule,
  onCancel,
  onJoinVideoCall,
  onBookAgain,
  onFindDoctor,
}: MyAppointmentsViewProps) {
  const [activeTab, setActiveTab] = useState<AppointmentStatus>('Upcoming');
  const [query, setQuery] = useState('');
  const [confirmingCancelId, setConfirmingCancelId] = useState<string | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    return {
      Upcoming: appointments.filter((a) => a.status === 'Upcoming').length,
      Completed: appointments.filter((a) => a.status === 'Completed').length,
      Cancelled: appointments.filter((a) => a.status === 'Cancelled').length,
    };
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return appointments
      .filter((apt) => apt.status === activeTab)
      .filter((apt) => {
        if (!q) return true;
        const doc = getDoctorById(apt.doctorId);
        const hay = [
          apt.referenceId,
          apt.tokenNumber,
          apt.patientName,
          apt.reason,
          apt.mode,
          apt.branch,
          doc?.name ?? '',
          doc?.specialty ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [activeTab, appointments, getDoctorById, query]);

  return (
    <div className="space-y-6">
      {/* Vibrant Page Header */}
      <div className="bg-white border border-indigo-100 rounded-2xl p-6 sm:p-8 shadow-sm shadow-indigo-500/5 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            Patient Visit Portal
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            My Appointments
          </h1>
          <p className="text-sm text-slate-600">
            View clinic directions for in-person visits or join online telehealth
            consultations in one click.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
          <div className="px-4 py-2.5 rounded-2xl bg-sky-50 border border-sky-200">
            <div className="font-display text-xl font-extrabold text-sky-700">
              {counts.Upcoming}
            </div>
            <div className="text-xs font-semibold text-sky-900">Upcoming</div>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200">
            <div className="font-display text-xl font-extrabold text-emerald-700">
              {counts.Completed}
            </div>
            <div className="text-xs font-semibold text-emerald-900">Completed</div>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-rose-50 border border-rose-200">
            <div className="font-display text-xl font-extrabold text-rose-700">
              {counts.Cancelled}
            </div>
            <div className="text-xs font-semibold text-rose-900">Cancelled</div>
          </div>
        </div>
      </div>

      {/* Color-Coded Tabs & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Appointment status filter"
          className="inline-flex items-center p-1 bg-white border border-indigo-100 rounded-xl shadow-xs self-start gap-1"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setConfirmingCancelId(null);
                }}
                className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all tabular-nums ${
                  active
                    ? tab.activeClass
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {tab.label} ({counts[tab.id]})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search
              className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by doctor, mode, or Ref ID..."
              aria-label="Filter appointments"
              className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-indigo-100 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15 shadow-xs"
            />
          </div>
          <button
            type="button"
            onClick={onFindDoctor}
            className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 rounded-xl shadow-sm whitespace-nowrap shrink-0 transition-all"
          >
            New Visit
          </button>
        </div>
      </div>

      {/* Appointments List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-indigo-100 rounded-2xl p-10 text-center space-y-4 shadow-sm">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-600">
            <Calendar className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="font-display text-lg font-bold text-slate-900">
              No {activeTab.toLowerCase()} appointments
            </h2>
            <p className="text-sm text-slate-600">
              {query
                ? 'No appointments matched your search filter.'
                : activeTab === 'Upcoming'
                  ? 'You have no upcoming visits scheduled right now.'
                  : `You don't have any ${activeTab.toLowerCase()} appointments in your history.`}
            </p>
          </div>
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="px-4 py-2 text-sm font-semibold text-slate-700 border border-slate-200 hover:bg-slate-50 rounded-xl"
            >
              Clear Search
            </button>
          ) : (
            <button
              type="button"
              onClick={onFindDoctor}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-teal-600 rounded-xl shadow-sm"
            >
              Find a Doctor
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((apt) => {
            const doctor = getDoctorById(apt.doctorId);
            const branchInfo = getBranchInfo(apt.branch);
            const branchDist = getDistanceToBranchKm(apt.branch);
            const isConfirmingCancel = confirmingCancelId === apt.id;
            const isTelehealth = apt.mode === 'Telehealth';
            const specTheme = doctor ? SPECIALTY_THEMES[doctor.specialty] : null;
            const tzFormatted = isTelehealth
              ? formatSlotForTimezone(apt.time, apt.timezone ?? timezoneId)
              : null;

            return (
              <article
                key={apt.id}
                className="bg-white border border-indigo-100/80 rounded-2xl overflow-hidden shadow-sm shadow-indigo-500/5"
              >
                <div
                  className={`h-1 w-full bg-gradient-to-r ${
                    isTelehealth
                      ? 'from-violet-500 to-indigo-500'
                      : 'from-emerald-500 to-teal-500'
                  }`}
                  aria-hidden="true"
                />

                <div className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="flex items-start gap-4 min-w-0">
                      <DoctorAvatar
                        src={doctor?.photoUrl ?? ''}
                        name={doctor?.name ?? 'Physician'}
                        specialty={doctor?.specialty}
                        size="md"
                      />
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {doctor?.name ?? 'Assigned Physician'}
                          </h3>
                          {specTheme && doctor && (
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${specTheme.badgeBg} ${specTheme.badgeText} ${specTheme.badgeBorder}`}
                            >
                              {doctor.specialty}
                            </span>
                          )}
                          <span className="font-mono text-xs text-slate-500">
                            Ref {apt.referenceId}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-mono text-[11px] font-bold">
                            Token {apt.tokenNumber}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <Calendar className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                            {formatReadableDate(apt.date)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <Clock className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                            {tzFormatted
                              ? `${tzFormatted.time} ${tzFormatted.shortCode}`
                              : apt.time}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              isTelehealth
                                ? 'bg-violet-50 text-violet-700 border-violet-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {isTelehealth ? (
                              <Video className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Building2 className="w-3 h-3" aria-hidden="true" />
                            )}
                            {isTelehealth
                              ? 'Video Telehealth'
                              : `In-Clinic · ${apt.branch} (${formatDistanceLabel(branchDist)})`}
                          </span>
                        </div>

                        {!isTelehealth && branchInfo ? (
                          <p className="text-xs text-slate-500">
                            Clinic Address: {branchInfo.address}
                          </p>
                        ) : (
                          isTelehealth &&
                          apt.status === 'Upcoming' && (
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="text-slate-500">Meeting Link:</span>
                              <span className="font-mono font-medium text-violet-800">
                                {getVirtualMeetingLink(apt.referenceId)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(
                                    getVirtualMeetingLink(apt.referenceId)
                                  );
                                  setCopiedId(apt.id);
                                  window.setTimeout(() => setCopiedId(null), 1800);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 hover:bg-violet-100 font-semibold transition-colors"
                              >
                                {copiedId === apt.id ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" aria-hidden="true" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </div>
                          )
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                          <span>
                            <span className="text-slate-500">Patient:</span>{' '}
                            <span className="font-semibold text-slate-800">
                              {apt.patientName}
                            </span>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">·</span>
                          <span>
                            <span className="text-slate-500">Reason:</span> {apt.reason}
                          </span>
                          {apt.attachmentName && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-1 text-xs font-mono text-indigo-700">
                                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                {apt.attachmentName}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Status Badge & Actions */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 shrink-0">
                      {apt.status === 'Upcoming' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Upcoming
                        </span>
                      )}
                      {apt.status === 'Completed' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Completed
                        </span>
                      )}
                      {apt.status === 'Cancelled' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Cancelled
                        </span>
                      )}

                      {apt.status === 'Upcoming' && !isConfirmingCancel && (
                        <div className="flex flex-wrap items-center gap-2">
                          {isTelehealth ? (
                            <button
                              type="button"
                              onClick={() => onJoinVideoCall(apt)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 rounded-xl shadow-xs transition-all whitespace-nowrap"
                            >
                              <Video className="w-3.5 h-3.5" aria-hidden="true" />
                              Join Call
                            </button>
                          ) : (
                            branchInfo && (
                              <a
                                href={getDirectionsUrl(
                                  branchInfo.address,
                                  branchInfo.lat,
                                  branchInfo.lng
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-xl transition-colors whitespace-nowrap"
                              >
                                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                                Directions
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => onReschedule(apt)}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:border-indigo-300 rounded-xl transition-colors whitespace-nowrap"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingCancelId(apt.id)}
                            className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-xl transition-colors whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {(apt.status === 'Completed' || apt.status === 'Cancelled') &&
                        doctor && (
                          <button
                            type="button"
                            onClick={() => onBookAgain(doctor)}
                            className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-xl transition-colors whitespace-nowrap"
                          >
                            Book Again
                          </button>
                        )}
                    </div>
                  </div>

                  {/* Inline Cancel Confirmation */}
                  {isConfirmingCancel && (
                    <div className="p-3.5 rounded-xl bg-rose-50/80 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs sm:text-sm text-rose-900">
                        Cancel appointment{' '}
                        <span className="font-mono font-semibold">{apt.referenceId}</span>?
                        This time slot will immediately reopen for other patients.
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmingCancelId(null)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                        >
                          Keep Visit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onCancel(apt.id);
                            setConfirmingCancelId(null);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                        >
                          Confirm Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
