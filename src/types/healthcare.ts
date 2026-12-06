export type Specialty =
  | 'Cardiology'
  | 'Dermatology'
  | 'Pediatrics'
  | 'General Medicine'
  | 'Orthopedics'
  | 'Psychiatry';

export type ClinicBranch = string;

export type CityHubId =
  | 'hyderabad'
  | 'bengaluru'
  | 'mumbai'
  | 'delhi'
  | 'chennai'
  | 'visakhapatnam'
  | 'vijayawada'
  | 'sf'
  | 'custom';

export type ConsultationMode = 'In-Clinic' | 'Telehealth';

export type VisitModeFilter = 'all' | 'in-clinic' | 'telehealth';

export type SortOption = 'nearest' | 'earliest' | 'rating';

export type AppointmentStatus = 'Upcoming' | 'Completed' | 'Cancelled';

export type AvailabilityFilter = 'all' | 'today' | 'week';

export interface WeeklyScheduleItem {
  days: string;
  location: string;
  mode: ConsultationMode;
}

export interface Doctor {
  id: string;
  name: string;
  credentials: string;
  specialty: Specialty;
  hospitalId: string;
  hospitalIds: string[];
  branch: ClinicBranch;
  secondaryBranch?: ClinicBranch;
  branchAddress: string;
  cityName: string;
  experienceYears: number;
  rating: number;
  reviewCount: number;
  consultationFee: number; // In-Clinic fee
  telehealthFee: number; // Video consultation fee
  modes: ConsultationMode[];
  telehealthNationwide: boolean;
  photoUrl: string;
  bio: string;
  focusAreas: string[];
  careStyle: string;
  consultationHours: string;
  education: string;
  languages: string[];
  weeklySchedule: WeeklyScheduleItem[];
  baseSlots: string[];
  acceptingNewPatients: boolean;
}

export interface Appointment {
  id: string;
  referenceId: string;
  tokenNumber: string;
  doctorId: string;
  branch: ClinicBranch;
  date: string; // YYYY-MM-DD
  time: string; // Clinic base 12h time e.g., "10:30 AM"
  mode: ConsultationMode;
  status: AppointmentStatus;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  reason: string;
  insuranceProvider?: string;
  notes?: string;
  attachmentName?: string;
  attachmentSize?: string;
  reminderEnabled?: boolean;
  timezone?: string;
  createdAt: string;
}

export interface SlotOccurrence {
  date: string;
  time: string;
  isToday: boolean;
}

export interface BookingFormPayload {
  doctorId: string;
  branch: ClinicBranch;
  date: string;
  time: string;
  mode: ConsultationMode;
  patientName: string;
  patientPhone: string;
  patientEmail: string;
  reason: string;
  insuranceProvider?: string;
  notes?: string;
  attachmentName?: string;
  attachmentSize?: string;
  reminderEnabled?: boolean;
  timezone?: string;
}

export interface ClinicLocation {
  id: string;
  name: ClinicBranch;
  shortName: string;
  address: string;
  neighborhood: string;
  cityName: string;
  pinCode: string;
  lat: number;
  lng: number;
  hours: string;
  phone: string;
  departments: Specialty[];
  colorIndex?: number;
}

export interface UserLocation {
  label: string;
  cityName: string;
  stateName?: string;
  areaCode: string;
  cityId: CityHubId;
  lat: number;
  lng: number;
  source: 'gps' | 'manual' | 'demo';
}

export interface TimezoneOption {
  id: string;
  label: string;
  shortCode: string;
  offsetFromPTMinutes: number;
}
