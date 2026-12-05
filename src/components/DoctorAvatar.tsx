import { useState } from 'react';
import { Stethoscope } from 'lucide-react';
import type { Specialty } from '../types/healthcare';
import { SPECIALTY_THEMES } from '../utils/specialtyTheme';

interface DoctorAvatarProps {
  src: string;
  name: string;
  specialty?: Specialty;
  size?: 'sm' | 'md' | 'lg';
}

export function DoctorAvatar({
  src,
  name,
  specialty,
  size = 'md',
}: DoctorAvatarProps) {
  const [hasError, setHasError] = useState(false);

  const ringGradient = specialty
    ? SPECIALTY_THEMES[specialty].avatarRing
    : 'from-indigo-500 to-teal-500';

  const sizeClasses =
    size === 'sm'
      ? 'w-12 h-12 rounded-xl'
      : size === 'lg'
        ? 'w-20 h-20 rounded-2xl'
        : 'w-16 h-16 rounded-2xl';

  const innerRadius =
    size === 'sm' ? 'rounded-[10px]' : 'rounded-[14px]';

  if (hasError || !src) {
    const initials = name
      .replace(/^Dr\.\s*/i, '')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');

    return (
      <div
        className={`${sizeClasses} p-[2.5px] shrink-0 bg-gradient-to-br ${ringGradient} shadow-sm`}
        aria-label={name}
      >
        <div
          className={`w-full h-full ${innerRadius} bg-white flex flex-col items-center justify-center text-indigo-800 select-none`}
        >
          {initials ? (
            <span className="font-display font-bold text-sm tracking-tight">
              {initials}
            </span>
          ) : (
            <Stethoscope className="w-5 h-5 text-teal-700" aria-hidden="true" />
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${sizeClasses} p-[2.5px] shrink-0 bg-gradient-to-br ${ringGradient} shadow-sm`}
    >
      <img
        src={src}
        alt={`Portrait of ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className={`w-full h-full ${innerRadius} object-cover object-top bg-white`}
      />
    </div>
  );
}
