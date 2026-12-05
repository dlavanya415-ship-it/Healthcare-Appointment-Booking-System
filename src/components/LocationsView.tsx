import {
  ArrowRight,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
} from 'lucide-react';
import type {
  ClinicBranch,
  ClinicLocation,
  Doctor,
  UserLocation,
} from '../types/healthcare';
import { formatDistanceLabel, getDirectionsUrl } from '../utils/dateUtils';
import { getBranchPinColor, SPECIALTY_THEMES } from '../utils/specialtyTheme';

interface LocationsViewProps {
  doctors: Doctor[];
  activeBranches: ClinicLocation[];
  userLocation: UserLocation;
  getDistanceToBranchKm: (branch: ClinicBranch) => number;
  onSelectBranch: (branch: ClinicBranch) => void;
}

export function LocationsView({
  doctors,
  activeBranches,
  userLocation,
  getDistanceToBranchKm,
  onSelectBranch,
}: LocationsViewProps) {
  const sorted = [...activeBranches].sort(
    (a, b) => getDistanceToBranchKm(a.name) - getDistanceToBranchKm(b.name)
  );
  const activeCityName = userLocation.label.split('·')[0].trim();

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-indigo-600 to-teal-600 rounded-2xl p-6 sm:p-8 text-white shadow-lg shadow-indigo-600/15 space-y-2">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/15 text-white">
          {activeBranches.length} Outpatient Clinics · {activeCityName}
        </span>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
          Clinic Locations & Departments
        </h1>
        <p className="text-sm sm:text-base text-indigo-100 max-w-2xl">
          Sorted nearest to {userLocation.label} ({userLocation.areaCode}). Every
          branch connects directly to our nationwide video telehealth network for
          seamless follow-up care.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {sorted.map((branch) => {
          const branchDoctors = doctors.filter(
            (d) =>
              d.branch === branch.name || d.secondaryBranch === branch.name
          );
          const dist = getDistanceToBranchKm(branch.name);
          const pinTheme = getBranchPinColor(branch.name, branch.colorIndex);

          return (
            <article
              key={branch.name}
              className="bg-white border border-indigo-100 rounded-2xl overflow-hidden shadow-sm shadow-indigo-500/5 flex flex-col justify-between"
            >
              <div className={`h-1.5 w-full ${pinTheme.bg}`} aria-hidden="true" />

              <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                      {formatDistanceLabel(dist)} · {branchDoctors.length}{' '}
                      {branchDoctors.length === 1 ? 'Physician' : 'Physicians'}
                    </span>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      {branch.shortName} · {branch.name}
                    </h2>
                  </div>

                  <div className="space-y-2.5 text-sm text-slate-600 border-y border-slate-100 py-4">
                    <div className="flex items-start gap-2.5">
                      <MapPin
                        className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{branch.address}</span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Clock
                        className="w-4 h-4 text-teal-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{branch.hours}</span>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Phone
                        className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">{branch.phone}</span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-500">
                      Available Departments
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {branch.departments.map((dept) => {
                        const t = SPECIALTY_THEMES[dept];
                        return (
                          <span
                            key={dept}
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${t.badgeBg} ${t.badgeText} ${t.badgeBorder}`}
                          >
                            {dept}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectBranch(branch.name)}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white ${pinTheme.bg} hover:brightness-95 rounded-xl shadow-xs transition-all`}
                  >
                    View Physicians Here
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <a
                    href={getDirectionsUrl(branch.address, branch.lat, branch.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-[#F5F7FF] border border-indigo-100 hover:bg-indigo-50 rounded-xl transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    Get Directions
                    <ExternalLink className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
