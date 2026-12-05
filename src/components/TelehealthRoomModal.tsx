import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Mic,
  MicOff,
  PhoneOff,
  ShieldCheck,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import type { Appointment, Doctor } from '../types/healthcare';
import { formatReadableDate, formatSlotForTimezone } from '../utils/dateUtils';
import { DoctorAvatar } from './DoctorAvatar';

interface TelehealthRoomModalProps {
  isOpen: boolean;
  appointment: Appointment | null;
  doctor: Doctor | null;
  timezoneId: string;
  onClose: () => void;
}

export function TelehealthRoomModal({
  isOpen,
  appointment,
  doctor,
  timezoneId,
  onClose,
}: TelehealthRoomModalProps) {
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [checkInDone, setCheckInDone] = useState(false);

  if (!isOpen || !appointment || !doctor) return null;

  const tzInfo = formatSlotForTimezone(
    appointment.time,
    appointment.timezone ?? timezoneId
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telehealth-room-title"
    >
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
        {/* Top Bar */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-sky-300">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Encrypted Telehealth Consultation Room</span>
            </div>
            <h2
              id="telehealth-room-title"
              className="font-display text-base font-bold truncate mt-0.5"
            >
              {doctor.name} · {doctor.specialty}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close video waiting room"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Video Preview Stage */}
        <div className="p-6 space-y-5">
          <div className="relative rounded-xl bg-slate-900 aspect-video overflow-hidden flex flex-col items-center justify-center p-6 text-center border border-slate-800">
            <DoctorAvatar src={doctor.photoUrl} name={doctor.name} size="lg" />
            <h3 className="font-display text-lg font-semibold text-white mt-4">
              {checkInDone
                ? `Checked in for ${doctor.name}`
                : 'Virtual Waiting Room Ready'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 max-w-md mt-1">
              {checkInDone
                ? `Your physician has been notified. Queue Token ${appointment.tokenNumber} is active.`
                : 'Test your microphone and camera settings below before your physician joins the session.'}
            </p>

            {/* Bottom Self-Check Overlay */}
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMicEnabled((m) => !m)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  micEnabled
                    ? 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-700'
                    : 'bg-red-600 text-white hover:bg-red-700'
                }`}
              >
                {micEnabled ? (
                  <Mic className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                )}
                {micEnabled ? 'Mic Ready' : 'Mic Muted'}
              </button>

              <button
                type="button"
                onClick={() => setCamEnabled((c) => !c)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  camEnabled
                    ? 'bg-slate-800 text-white hover:bg-slate-700 border border-slate-700'
                    : 'bg-red-600 text-white hover:bg-red-700'
                }`}
              >
                {camEnabled ? (
                  <Video className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <VideoOff className="w-4 h-4" aria-hidden="true" />
                )}
                {camEnabled ? 'Camera Preview On' : 'Camera Off'}
              </button>
            </div>
          </div>

          {/* Appointment Metadata Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 block">Booking Reference</span>
              <span className="font-mono font-semibold text-slate-900 mt-0.5 block">
                {appointment.referenceId} · Token {appointment.tokenNumber}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Scheduled Time</span>
              <span className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                {formatReadableDate(appointment.date)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Session Time</span>
              <span className="font-semibold text-slate-900 mt-0.5 flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                {tzInfo.time} {tzInfo.shortCode}
              </span>
            </div>
          </div>

          {/* Room Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-colors"
            >
              <PhoneOff className="w-4 h-4" aria-hidden="true" />
              Leave Waiting Room
            </button>

            <button
              type="button"
              onClick={() => setCheckInDone(true)}
              disabled={checkInDone}
              className={`inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-medium rounded-lg transition-colors ${
                checkInDone
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                  : 'bg-teal-700 hover:bg-teal-800 text-white'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              {checkInDone ? 'Checked In — Waiting for Physician' : 'Check In Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
