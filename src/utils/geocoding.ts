import { CITY_NETWORKS, PRESET_LOCATIONS } from '../data/cityNetworks';
import type { CityHubId, UserLocation } from '../types/healthcare';
import { calculateDistanceKm } from './dateUtils';

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  suburb?: string;
  neighbourhood?: string;
  quarter?: string;
  residential?: string;
  city_district?: string;
  road?: string;
  county?: string;
  state_district?: string;
  state?: string;
  country?: string;
  postcode?: string;
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name?: string;
  address?: NominatimAddress;
}

const CITY_CENTERS: {
  cityId: Exclude<CityHubId, 'custom'>;
  cityName: string;
  lat: number;
  lng: number;
}[] = [
  { cityId: 'hyderabad', cityName: 'Hyderabad', lat: 17.4352, lng: 78.4357 },
  { cityId: 'bengaluru', cityName: 'Bengaluru', lat: 12.96, lng: 77.64 },
  { cityId: 'mumbai', cityName: 'Mumbai', lat: 19.07, lng: 72.83 },
  { cityId: 'delhi', cityName: 'Delhi', lat: 28.61, lng: 77.21 },
  { cityId: 'chennai', cityName: 'Chennai', lat: 13.05, lng: 80.24 },
  { cityId: 'visakhapatnam', cityName: 'Visakhapatnam', lat: 17.74, lng: 83.32 },
  { cityId: 'vijayawada', cityName: 'Vijayawada', lat: 16.506, lng: 80.648 },
  { cityId: 'sf', cityName: 'San Francisco', lat: 37.785, lng: -122.425 },
];

export function findNearestPresetHubWithinKm(
  lat: number,
  lng: number,
  maxDistanceKm = 20
): Exclude<CityHubId, 'custom'> | null {
  let bestId: Exclude<CityHubId, 'custom'> | null = null;
  let minKm = Infinity;
  for (const hub of CITY_CENTERS) {
    const branches = CITY_NETWORKS[hub.cityId]?.branches ?? [];
    const closestBranchKm = branches.reduce(
      (min, b) => Math.min(min, calculateDistanceKm(lat, lng, b.lat, b.lng)),
      Infinity
    );
    const centerKm = calculateDistanceKm(lat, lng, hub.lat, hub.lng);
    const effectiveMin = Math.min(closestBranchKm, centerKm);
    if (effectiveMin < minKm && effectiveMin <= maxDistanceKm) {
      minKm = effectiveMin;
      bestId = hub.cityId;
    }
  }
  return bestId;
}

function extractAddressParts(
  addr: NominatimAddress | undefined,
  fallbackLabel: string
): {
  cityName: string;
  areaName: string;
  stateName: string;
  postcode?: string;
} {
  const cityRaw =
    addr?.city ||
    addr?.town ||
    addr?.village ||
    addr?.municipality ||
    addr?.state_district ||
    addr?.county ||
    addr?.state ||
    fallbackLabel;

  const areaRaw =
    addr?.suburb ||
    addr?.neighbourhood ||
    addr?.quarter ||
    addr?.residential ||
    addr?.city_district ||
    '';

  const stateRaw = addr?.state || addr?.country || '';

  return {
    cityName: cityRaw.trim(),
    areaName: areaRaw.trim(),
    stateName: stateRaw.trim(),
    postcode: addr?.postcode?.trim(),
  };
}

function buildLocationDisplayLabel(
  areaName: string,
  cityName: string,
  stateName: string
): string {
  const parts: string[] = [];
  const pushUnique = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    if (!parts.some((p) => p.toLowerCase() === trimmed.toLowerCase())) {
      parts.push(trimmed);
    }
  };
  pushUnique(areaName);
  pushUnique(cityName);
  if (parts.length < 3) {
    pushUnique(stateName);
  }
  return parts.join(', ') || cityName;
}

async function fetchNominatimJSON<T>(
  url: string,
  timeoutMs = 6000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number
): Promise<UserLocation> {
  const preciseLat = Number(lat.toFixed(6));
  const preciseLng = Number(lng.toFixed(6));
  const nearHubId = findNearestPresetHubWithinKm(preciseLat, preciseLng, 20);

  const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${preciseLat}&lon=${preciseLng}`;
  const data = await fetchNominatimJSON<NominatimResult>(url, 6000);

  if (data) {
    const { cityName, areaName, stateName, postcode } = extractAddressParts(
      data.address,
      nearHubId ? CITY_NETWORKS[nearHubId].cityName : 'Current GPS Area'
    );

    const label = buildLocationDisplayLabel(areaName, cityName, stateName);

    return {
      label,
      cityName,
      stateName: stateName || undefined,
      areaCode:
        postcode || `${preciseLat.toFixed(3)}, ${preciseLng.toFixed(3)}`,
      cityId: nearHubId ?? 'custom',
      lat: preciseLat,
      lng: preciseLng,
      source: 'gps',
    };
  }

  if (nearHubId) {
    const hubCity = CITY_NETWORKS[nearHubId].cityName;
    return {
      label: `${hubCity} (${preciseLat.toFixed(3)}, ${preciseLng.toFixed(3)})`,
      cityName: hubCity,
      areaCode: `${preciseLat.toFixed(3)}, ${preciseLng.toFixed(3)}`,
      cityId: nearHubId,
      lat: preciseLat,
      lng: preciseLng,
      source: 'gps',
    };
  }

  return {
    label: `GPS Coordinates (${preciseLat.toFixed(3)}, ${preciseLng.toFixed(3)})`,
    cityName: `Area ${preciseLat.toFixed(2)}, ${preciseLng.toFixed(2)}`,
    areaCode: `${preciseLat.toFixed(3)}, ${preciseLng.toFixed(3)}`,
    cityId: 'custom',
    lat: preciseLat,
    lng: preciseLng,
    source: 'gps',
  };
}

export type GeolocationFailureCode =
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'TIMEOUT'
  | 'POSITION_UNAVAILABLE';

export type LiveLocationResult =
  | { ok: true; location: UserLocation }
  | { ok: false; code: GeolocationFailureCode; reason: string };

function getPositionOnce(
  options: PositionOptions,
  hardTimeoutMs: number
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject({ code: 3, message: 'Timed out waiting for browser location fix' });
    }, hardTimeoutMs);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve(pos);
        },
        (err) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          reject(err);
        },
        options
      );
    } catch (err) {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        reject(err);
      }
    }
  });
}

export async function requestLiveBrowserLocation(): Promise<LiveLocationResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      code: 'UNSUPPORTED',
      reason:
        'Browser geolocation is unavailable in this environment. Enter your city, area, or PIN code below.',
    };
  }

  try {
    const pos = await getPositionOnce(
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 },
      9500
    );
    const location = await reverseGeocodeCoords(
      pos.coords.latitude,
      pos.coords.longitude
    );
    return { ok: true, location };
  } catch (err) {
    const geoErr = err as { code?: number; message?: string } | undefined;

    if (geoErr?.code === 1) {
      const detail = geoErr.message ? ` (${geoErr.message})` : '';
      return {
        ok: false,
        code: 'PERMISSION_DENIED',
        reason: `Location permission denied or blocked in preview${detail}. Type your city, area, or PIN code below or pick a city from the list.`,
      };
    }

    // Retry once with standard network/Wi-Fi location if high-accuracy GPS timed out or was unavailable
    try {
      const fallbackPos = await getPositionOnce(
        { enableHighAccuracy: false, timeout: 7000, maximumAge: 30000 },
        7500
      );
      const location = await reverseGeocodeCoords(
        fallbackPos.coords.latitude,
        fallbackPos.coords.longitude
      );
      return { ok: true, location };
    } catch (retryErr) {
      const retryGeoErr = retryErr as
        | { code?: number; message?: string }
        | undefined;
      if (retryGeoErr?.code === 1) {
        return {
          ok: false,
          code: 'PERMISSION_DENIED',
          reason:
            'Location permission denied or blocked in preview. Type your city, area, or PIN code below or pick a city from the list.',
        };
      }
      if (retryGeoErr?.code === 3 || geoErr?.code === 3) {
        return {
          ok: false,
          code: 'TIMEOUT',
          reason:
            'Location request timed out before a fix was received. Enter your city, area, or PIN code below or choose a city from the dropdown.',
        };
      }
      const detail = retryGeoErr?.message || geoErr?.message || '';
      return {
        ok: false,
        code: 'POSITION_UNAVAILABLE',
        reason: `Unable to determine live coordinates${detail ? ` (${detail})` : ''}. Enter your city, area, or PIN code below or choose a city.`,
      };
    }
  }
}

function matchPresetQuery(raw: string): UserLocation | null {
  const q = raw.trim().toLowerCase();
  if (!q) return null;

  const exact = PRESET_LOCATIONS.find(
    (p) =>
      p.areaCode.toLowerCase() === q ||
      p.cityName.toLowerCase() === q ||
      p.label.toLowerCase() === q
  );
  if (exact) {
    return { ...exact, source: 'manual' };
  }

  if (q === 'vizag' || q.includes('visakhapatnam')) {
    const vtz = PRESET_LOCATIONS.find((p) => p.cityId === 'visakhapatnam');
    if (vtz) return { ...vtz, source: 'manual' };
  }
  if (q === 'bangalore' || q.includes('bengaluru')) {
    const blr = PRESET_LOCATIONS.find((p) => p.cityId === 'bengaluru');
    if (blr) return { ...blr, source: 'manual' };
  }
  if (q.includes('vijayawada') || q.includes('vijaywada')) {
    const vga = PRESET_LOCATIONS.find((p) => p.cityId === 'vijayawada');
    if (vga) return { ...vga, source: 'manual' };
  }
  if (q === 'sf' || q.includes('san francisco')) {
    const sf = PRESET_LOCATIONS.find((p) => p.cityId === 'sf');
    if (sf) return { ...sf, source: 'manual' };
  }

  return null;
}

function resolveManualLocationFallback(raw: string): UserLocation {
  const lower = raw.toLowerCase();

  let presetHub: Exclude<CityHubId, 'custom'> | null = null;
  if (/^56\d{4}$/.test(raw) || lower.includes('bengaluru') || lower.includes('bangalore')) {
    presetHub = 'bengaluru';
  } else if (/^40\d{4}$/.test(raw) || lower.includes('mumbai')) {
    presetHub = 'mumbai';
  } else if (/^11\d{4}$/.test(raw) || lower.includes('delhi')) {
    presetHub = 'delhi';
  } else if (/^60\d{4}$/.test(raw) || lower.includes('chennai')) {
    presetHub = 'chennai';
  } else if (/^53\d{4}$/.test(raw) || lower.includes('visakhapatnam') || lower.includes('vizag')) {
    presetHub = 'visakhapatnam';
  } else if (/^520\d{3}$/.test(raw) || lower.includes('vijayawada')) {
    presetHub = 'vijayawada';
  } else if (/^94\d{3}$/.test(raw) || lower.includes('san francisco')) {
    presetHub = 'sf';
  } else if (/^500\d{3}$/.test(raw) || lower.includes('hyderabad')) {
    presetHub = 'hyderabad';
  }

  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash * 31 + raw.charCodeAt(i)) % 10000;
  }

  if (presetHub) {
    const base =
      PRESET_LOCATIONS.find((p) => p.cityId === presetHub) ?? PRESET_LOCATIONS[0];
    const latOffset = ((hash % 41) - 20) * 0.0012;
    const lngOffset = (((hash * 7) % 41) - 20) * 0.0014;
    return {
      label: /^\d{5,6}$/.test(raw)
        ? `${base.cityName} · PIN ${raw}`
        : `${base.cityName} · ${raw}`,
      cityName: base.cityName,
      areaCode: /^\d{5,6}$/.test(raw) ? raw : base.areaCode,
      cityId: presetHub,
      lat: Number((base.lat + latOffset).toFixed(4)),
      lng: Number((base.lng + lngOffset).toFixed(4)),
      source: 'manual',
    };
  }

  const customLat = Number((15.8 + (hash % 120) * 0.09).toFixed(4));
  const customLng = Number((75.5 + ((hash * 13) % 100) * 0.08).toFixed(4));
  const displayCity = /^\d{5,6}$/.test(raw) ? `PIN ${raw} Area` : raw;

  return {
    label: displayCity,
    cityName: displayCity,
    areaCode: /^\d{5,6}$/.test(raw) ? raw : 'Custom',
    cityId: 'custom',
    lat: customLat,
    lng: customLng,
    source: 'manual',
  };
}

export async function forwardGeocodeQuery(
  rawInput: string
): Promise<UserLocation> {
  const raw = rawInput.trim();
  const preset = matchPresetQuery(raw);
  if (preset) {
    return preset;
  }

  const queryParam = /^\d{6}$/.test(raw) ? `${raw}, India` : raw;
  const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=${encodeURIComponent(
    queryParam
  )}`;
  const results = await fetchNominatimJSON<NominatimResult[]>(url, 6000);

  if (results && results.length > 0) {
    const top = results[0];
    const lat = Number(parseFloat(top.lat).toFixed(6));
    const lng = Number(parseFloat(top.lon).toFixed(6));

    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      const nearHubId = findNearestPresetHubWithinKm(lat, lng, 20);
      const { cityName, areaName, stateName, postcode } = extractAddressParts(
        top.address,
        raw
      );
      const label = buildLocationDisplayLabel(areaName, cityName, stateName);

      return {
        label,
        cityName,
        stateName: stateName || undefined,
        areaCode:
          postcode ||
          (/^\d{5,6}$/.test(raw) ? raw : `${lat.toFixed(3)}, ${lng.toFixed(3)}`),
        cityId: nearHubId ?? 'custom',
        lat,
        lng,
        source: 'manual',
      };
    }
  }

  return resolveManualLocationFallback(raw);
}
