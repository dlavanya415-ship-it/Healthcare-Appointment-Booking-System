import type {
  Appointment,
  ClinicBranch,
  ClinicLocation,
  Doctor,
  Specialty,
} from '../types/healthcare';
import { getRelativeDateISO } from '../utils/dateUtils';
import {
  CITY_NETWORKS,
  DEFAULT_USER_LOCATION,
  generateDynamicCityNetwork,
  NATIONWIDE_TELEHEALTH_DOCTORS,
  PRESET_LOCATIONS,
} from './cityNetworks';

export const SPECIALTIES: Specialty[] = [
  'Cardiology',
  'Dermatology',
  'Pediatrics',
  'General Medicine',
  'Orthopedics',
  'Psychiatry',
];

export {
  CITY_NETWORKS,
  DEFAULT_USER_LOCATION,
  generateDynamicCityNetwork,
  NATIONWIDE_TELEHEALTH_DOCTORS,
  PRESET_LOCATIONS,
};

export const ALL_PRESET_BRANCHES: ClinicLocation[] = Object.values(
  CITY_NETWORKS
).flatMap((net) => net.branches);

export const ALL_PRESET_DOCTORS: Doctor[] = [
  ...Object.values(CITY_NETWORKS).flatMap((net) => net.doctors),
  ...NATIONWIDE_TELEHEALTH_DOCTORS,
];

export const CLINIC_BRANCHES: ClinicLocation[] = CITY_NETWORKS.hyderabad.branches;
export const DOCTORS: Doctor[] = CITY_NETWORKS.hyderabad.doctors;
export const BRANCH_LIST: ClinicBranch[] = CLINIC_BRANCHES.map((b) => b.name);

export const INITIAL_APPOINTMENTS: Appointment[] = [
  {
    id: 'apt-1001',
    referenceId: 'MH-849201',
    tokenNumber: 'T-14',
    doctorId: 'hyd-dr-ananya-rao',
    branch: 'CARE Hospitals · Banjara Hills',
    date: getRelativeDateISO(0),
    time: '10:30 AM',
    mode: 'In-Clinic',
    status: 'Upcoming',
    patientName: 'Clara Henderson',
    patientPhone: '(415) 891-3420',
    patientEmail: 'clara.henderson@example.com',
    reason: 'Annual cardiac wellness check & blood pressure review',
    insuranceProvider: 'BlueCross BlueShield PPO',
    notes: 'Bringing recent home BP log.',
    reminderEnabled: true,
    timezone: 'Asia/Kolkata',
    createdAt: getRelativeDateISO(-2),
  },
  {
    id: 'apt-1002',
    referenceId: 'MH-849314',
    tokenNumber: 'V-08',
    doctorId: 'tele-dr-mira-natarajan',
    branch: 'DermaConnect Online · Chennai',
    date: getRelativeDateISO(1),
    time: '02:15 PM',
    mode: 'Telehealth',
    status: 'Upcoming',
    patientName: 'Clara Henderson',
    patientPhone: '(415) 891-3420',
    patientEmail: 'clara.henderson@example.com',
    reason: 'Follow-up on seasonal dermatitis treatment',
    insuranceProvider: 'BlueCross BlueShield PPO',
    reminderEnabled: true,
    timezone: 'Asia/Kolkata',
    createdAt: getRelativeDateISO(-1),
  },
  {
    id: 'apt-1003',
    referenceId: 'MH-847820',
    tokenNumber: 'T-09',
    doctorId: 'hyd-dr-meghana-choudhary',
    branch: 'Rainbow Children’s Clinic · Madhapur',
    date: getRelativeDateISO(0),
    time: '09:45 AM',
    mode: 'In-Clinic',
    status: 'Upcoming',
    patientName: 'Liam Patel',
    patientPhone: '(415) 402-7719',
    patientEmail: 'maya.patel@example.com',
    reason: 'School sports physical and immunization update',
    insuranceProvider: 'Aetna Choice POS',
    reminderEnabled: true,
    timezone: 'Asia/Kolkata',
    createdAt: getRelativeDateISO(-3),
  },
  {
    id: 'apt-1004',
    referenceId: 'MH-842109',
    tokenNumber: 'T-03',
    doctorId: 'hyd-dr-vikramaditya-nair',
    branch: 'Yashoda Specialty Center · Somajiguda',
    date: getRelativeDateISO(-4),
    time: '09:15 AM',
    mode: 'In-Clinic',
    status: 'Completed',
    patientName: 'Clara Henderson',
    patientPhone: '(415) 891-3420',
    patientEmail: 'clara.henderson@example.com',
    reason: 'Comprehensive preventive physical & lab panel',
    insuranceProvider: 'BlueCross BlueShield PPO',
    notes: 'Routine blood work completed; results reviewed.',
    attachmentName: 'CBC_Metabolic_Panel_2026.pdf',
    attachmentSize: '420 KB',
    timezone: 'Asia/Kolkata',
    createdAt: getRelativeDateISO(-10),
  },
  {
    id: 'apt-1005',
    referenceId: 'MH-844512',
    tokenNumber: 'V-19',
    doctorId: 'hyd-dr-siddharth-reddy',
    branch: 'Apollo Health City · Jubilee Hills',
    date: getRelativeDateISO(-2),
    time: '03:15 PM',
    mode: 'Telehealth',
    status: 'Cancelled',
    patientName: 'Clara Henderson',
    patientPhone: '(415) 891-3420',
    patientEmail: 'clara.henderson@example.com',
    reason: 'Right shoulder stiffness consultation',
    insuranceProvider: 'BlueCross BlueShield PPO',
    notes: 'Rescheduled due to work travel.',
    timezone: 'Asia/Kolkata',
    createdAt: getRelativeDateISO(-6),
  },
];

export const INITIAL_BLOCKED_SLOTS: Record<string, string[]> = {
  [`hyd-dr-vikramaditya-nair__${getRelativeDateISO(0)}`]: ['10:15 AM'],
  [`hyd-dr-siddharth-reddy__${getRelativeDateISO(0)}`]: [
    '08:30 AM',
    '09:30 AM',
    '11:00 AM',
    '02:00 PM',
    '03:15 PM',
    '04:30 PM',
  ],
};
