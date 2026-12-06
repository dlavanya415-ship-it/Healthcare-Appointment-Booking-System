import { useMemo, useState } from 'react';
import { BookingModal } from './components/BookingModal';
import { ClinicScheduleView } from './components/ClinicScheduleView';
import { DoctorDiscoveryView } from './components/DoctorDiscoveryView';
import { Header, type AppView } from './components/Header';
import { LocationsView } from './components/LocationsView';
import { MyAppointmentsView } from './components/MyAppointmentsView';
import { TelehealthRoomModal } from './components/TelehealthRoomModal';
import { useHealthcareStore } from './hooks/useHealthcareStore';
import type {
  Appointment,
  ClinicBranch,
  ConsultationMode,
  Doctor,
  SlotOccurrence,
} from './types/healthcare';

export default function App() {
  const store = useHealthcareStore();

  const [activeView, setActiveView] = useState<AppView>('discover');
  const [branchShortcut, setBranchShortcut] = useState<ClinicBranch | 'All'>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDoctor, setModalDoctor] = useState<Doctor | null>(null);
  const [preselectedSlot, setPreselectedSlot] = useState<SlotOccurrence | undefined>(
    undefined
  );
  const [preselectedMode, setPreselectedMode] = useState<
    ConsultationMode | undefined
  >(undefined);
  const [preselectedBranch, setPreselectedBranch] = useState<
    ClinicBranch | undefined
  >(undefined);
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(
    null
  );

  const [videoAppointment, setVideoAppointment] = useState<Appointment | null>(
    null
  );

  const upcomingCount = useMemo(
    () => store.appointments.filter((a) => a.status === 'Upcoming').length,
    [store.appointments]
  );

  const scheduleDoctors = useMemo(() => {
    const localIds = new Set(store.localDoctors.map((d) => d.id));
    return [
      ...store.localDoctors,
      ...store.nationwideTelehealthDoctors.filter((td) => !localIds.has(td.id)),
    ];
  }, [store.localDoctors, store.nationwideTelehealthDoctors]);

  const handleOpenBooking = (
    doctor: Doctor,
    slot?: SlotOccurrence,
    mode?: ConsultationMode,
    branch?: ClinicBranch
  ) => {
    setRescheduleTarget(null);
    setModalDoctor(doctor);
    setPreselectedSlot(slot);
    setPreselectedMode(mode);
    setPreselectedBranch(branch);
    setModalOpen(true);
  };

  const handleOpenReschedule = (appointment: Appointment) => {
    const doc = store.getDoctorById(appointment.doctorId);
    if (!doc) return;
    setRescheduleTarget(appointment);
    setModalDoctor(doc);
    setPreselectedSlot(undefined);
    setPreselectedMode(undefined);
    setPreselectedBranch(undefined);
    setModalOpen(true);
  };

  const handlePrimaryBook = () => {
    const firstDoctorWithSlot =
      store.localDoctors.find((d) => store.getNextAvailableSlots(d.id, 1).length > 0) ??
      store.localDoctors[0];
    if (activeView !== 'discover') {
      setActiveView('discover');
    } else if (firstDoctorWithSlot) {
      handleOpenBooking(firstDoctorWithSlot);
    }
  };

  const handleSelectBranchFromLocations = (branch: ClinicBranch) => {
    setBranchShortcut(branch);
    setActiveView('discover');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeView={activeView}
        onNavigate={(view) => {
          if (view === 'discover') {
            setBranchShortcut('All');
          }
          setActiveView(view);
        }}
        onPrimaryBook={handlePrimaryBook}
        upcomingCount={upcomingCount}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeView === 'discover' && (
          <DoctorDiscoveryView
            key={branchShortcut}
            localDoctors={store.localDoctors}
            nationwideTelehealthDoctors={store.nationwideTelehealthDoctors}
            activeBranches={store.activeBranches}
            branchesWithinRadius={store.branchesWithinRadius}
            initialBranchFilter={branchShortcut}
            userLocation={store.userLocation}
            initialGeoLoading={store.initialGeoLoading}
            initialGeoNotice={store.initialGeoNotice}
            radiusKm={store.radiusKm}
            timezoneId={store.timezoneId}
            onUpdateLocation={store.setUserLocation}
            onUpdateRadiusKm={store.setRadiusKm}
            onUpdateTimezone={store.setTimezoneId}
            getDistanceToBranchKm={store.getDistanceToBranchKm}
            onOpenBooking={handleOpenBooking}
            getNextAvailableSlots={store.getNextAvailableSlots}
            hasAvailabilityToday={store.hasAvailabilityToday}
            hasAvailabilityThisWeek={store.hasAvailabilityThisWeek}
          />
        )}

        {activeView === 'appointments' && (
          <MyAppointmentsView
            appointments={store.appointments}
            timezoneId={store.timezoneId}
            getDoctorById={store.getDoctorById}
            getBranchInfo={store.getBranchInfo}
            getDistanceToBranchKm={store.getDistanceToBranchKm}
            onReschedule={handleOpenReschedule}
            onCancel={(id) => store.updateAppointmentStatus(id, 'Cancelled')}
            onJoinVideoCall={(apt) => setVideoAppointment(apt)}
            onBookAgain={(doc) => handleOpenBooking(doc)}
            onFindDoctor={() => setActiveView('discover')}
          />
        )}

        {activeView === 'schedule' && (
          <ClinicScheduleView
            doctors={scheduleDoctors}
            activeBranches={store.activeBranches}
            userCityName={store.userLocation.cityName}
            appointments={store.appointments}
            getAllSlotsForDate={store.getAllSlotsForDate}
            isSlotBlocked={store.isSlotBlocked}
            getSlotModeCapability={store.getSlotModeCapability}
            onCycleSlotMode={store.cycleSlotModeCapability}
            getBookedAppointmentForSlot={store.getBookedAppointmentForSlot}
            onUpdateStatus={store.updateAppointmentStatus}
            onToggleSlotBlocked={store.toggleSlotBlocked}
            onAddCustomSlot={store.addCustomSlot}
            onResetDemoData={store.resetDemoData}
            onSwitchToPatientView={() => setActiveView('discover')}
          />
        )}

        {activeView === 'locations' && (
          <LocationsView
            doctors={store.localDoctors}
            activeBranches={store.activeBranches}
            userLocation={store.userLocation}
            getDistanceToBranchKm={store.getDistanceToBranchKm}
            onSelectBranch={handleSelectBranchFromLocations}
          />
        )}
      </main>

      <footer className="border-t border-indigo-100 bg-white mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-indigo-700">
              MediConnect
            </span>
            <span aria-hidden="true">·</span>
            <span>In-Clinic & Nationwide Telehealth Network</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('discover')}
              className="hover:text-indigo-700 transition-colors"
            >
              Find Care
            </button>
            <button
              type="button"
              onClick={() => setActiveView('appointments')}
              className="hover:text-indigo-700 transition-colors"
            >
              My Appointments
            </button>
            <button
              type="button"
              onClick={() => setActiveView('schedule')}
              className="hover:text-indigo-700 transition-colors"
            >
              Clinic Staff / Doctor View
            </button>
            <button
              type="button"
              onClick={() => setActiveView('locations')}
              className="hover:text-indigo-700 transition-colors"
            >
              Hospitals
            </button>
          </div>
        </div>
      </footer>

      <BookingModal
        isOpen={modalOpen}
        doctor={modalDoctor}
        preselectedSlot={preselectedSlot}
        preselectedMode={preselectedMode}
        preselectedBranch={preselectedBranch}
        rescheduleTarget={rescheduleTarget}
        timezoneId={store.timezoneId}
        onUpdateTimezone={store.setTimezoneId}
        getBranchInfo={store.getBranchInfo}
        getDistanceToBranchKm={store.getDistanceToBranchKm}
        onClose={() => setModalOpen(false)}
        getAllSlotsForDate={store.getAllSlotsForDate}
        isSlotAvailable={store.isSlotAvailable}
        isSlotBlocked={store.isSlotBlocked}
        onConfirmBooking={store.createAppointment}
        onConfirmReschedule={store.rescheduleAppointment}
        onCancelAppointment={(id) => store.updateAppointmentStatus(id, 'Cancelled')}
        onGoToAppointments={() => setActiveView('appointments')}
        onJoinVideoCall={(apt) => setVideoAppointment(apt)}
      />

      <TelehealthRoomModal
        isOpen={Boolean(videoAppointment)}
        appointment={videoAppointment}
        doctor={
          videoAppointment
            ? store.getDoctorById(videoAppointment.doctorId) ?? null
            : null
        }
        timezoneId={store.timezoneId}
        onClose={() => setVideoAppointment(null)}
      />
    </div>
  );
}
