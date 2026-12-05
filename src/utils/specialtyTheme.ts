import type { ClinicBranch, Specialty } from '../types/healthcare';

export interface SpecialtyTheme {
  label: Specialty;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  avatarRing: string;
  cardHoverBorder: string;
  cardTopAccent: string;
  pillActive: string;
  dotColor: string;
}

export const SPECIALTY_THEMES: Record<Specialty, SpecialtyTheme> = {
  Cardiology: {
    label: 'Cardiology',
    badgeBg: 'bg-rose-50',
    badgeText: 'text-rose-700',
    badgeBorder: 'border-rose-200',
    avatarRing: 'from-rose-500 to-orange-400',
    cardHoverBorder: 'hover:border-rose-300',
    cardTopAccent: 'from-rose-500 via-pink-500 to-orange-400',
    pillActive: 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-500/20',
    dotColor: 'bg-rose-500',
  },
  Pediatrics: {
    label: 'Pediatrics',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-200',
    avatarRing: 'from-amber-400 to-orange-500',
    cardHoverBorder: 'hover:border-amber-300',
    cardTopAccent: 'from-amber-400 via-orange-400 to-rose-400',
    pillActive: 'bg-amber-600 text-white border-amber-600 shadow-sm shadow-amber-500/20',
    dotColor: 'bg-amber-500',
  },
  Dermatology: {
    label: 'Dermatology',
    badgeBg: 'bg-violet-50',
    badgeText: 'text-violet-700',
    badgeBorder: 'border-violet-200',
    avatarRing: 'from-violet-500 to-fuchsia-500',
    cardHoverBorder: 'hover:border-violet-300',
    cardTopAccent: 'from-violet-500 via-purple-500 to-fuchsia-500',
    pillActive: 'bg-violet-600 text-white border-violet-600 shadow-sm shadow-violet-500/20',
    dotColor: 'bg-violet-500',
  },
  Orthopedics: {
    label: 'Orthopedics',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-700',
    badgeBorder: 'border-emerald-200',
    avatarRing: 'from-emerald-500 to-teal-500',
    cardHoverBorder: 'hover:border-emerald-300',
    cardTopAccent: 'from-emerald-500 via-teal-500 to-cyan-500',
    pillActive: 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-500/20',
    dotColor: 'bg-emerald-500',
  },
  'General Medicine': {
    label: 'General Medicine',
    badgeBg: 'bg-sky-50',
    badgeText: 'text-sky-700',
    badgeBorder: 'border-sky-200',
    avatarRing: 'from-sky-500 to-cyan-500',
    cardHoverBorder: 'hover:border-sky-300',
    cardTopAccent: 'from-sky-500 via-cyan-500 to-teal-500',
    pillActive: 'bg-sky-600 text-white border-sky-600 shadow-sm shadow-sky-500/20',
    dotColor: 'bg-sky-500',
  },
  Psychiatry: {
    label: 'Psychiatry',
    badgeBg: 'bg-indigo-50',
    badgeText: 'text-indigo-700',
    badgeBorder: 'border-indigo-200',
    avatarRing: 'from-indigo-500 to-violet-500',
    cardHoverBorder: 'hover:border-indigo-300',
    cardTopAccent: 'from-indigo-500 via-blue-500 to-violet-500',
    pillActive: 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/20',
    dotColor: 'bg-indigo-500',
  },
};

export interface BranchPinTheme {
  bg: string;
  border: string;
  ring: string;
  badge: string;
}

export const BRANCH_PIN_PALETTE: BranchPinTheme[] = [
  {
    bg: 'bg-gradient-to-r from-indigo-600 to-teal-600',
    border: 'border-indigo-700',
    ring: 'ring-indigo-300',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    bg: 'bg-gradient-to-r from-violet-600 to-fuchsia-600',
    border: 'border-violet-700',
    ring: 'ring-violet-300',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  {
    bg: 'bg-gradient-to-r from-emerald-600 to-teal-500',
    border: 'border-emerald-700',
    ring: 'ring-emerald-300',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    bg: 'bg-gradient-to-r from-rose-500 to-orange-500',
    border: 'border-rose-600',
    ring: 'ring-rose-300',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    bg: 'bg-gradient-to-r from-sky-600 to-indigo-600',
    border: 'border-sky-700',
    ring: 'ring-sky-300',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    bg: 'bg-gradient-to-r from-amber-500 to-orange-600',
    border: 'border-amber-600',
    ring: 'ring-amber-300',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
];

export function getBranchPinColor(
  branchName: ClinicBranch,
  colorIndex?: number
): BranchPinTheme {
  if (typeof colorIndex === 'number' && colorIndex >= 0) {
    return BRANCH_PIN_PALETTE[colorIndex % BRANCH_PIN_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < branchName.length; i++) {
    hash = (hash * 31 + branchName.charCodeAt(i)) >>> 0;
  }
  return BRANCH_PIN_PALETTE[hash % BRANCH_PIN_PALETTE.length];
}

