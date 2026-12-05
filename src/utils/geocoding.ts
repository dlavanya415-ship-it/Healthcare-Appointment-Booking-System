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
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name?: string;
  address?: NominatimAddress;
}

const CITY_CENTERS: { cityId: Exclude<CityHubId, 'custom'>; cityName: string; lat: number; lng: number }[] = [
  { cityId: 'hyderabad', cityName: 'Hyderabad', lat: 17.425, lng: 78.42 },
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
  maxDistanceKm = 35
): Exclude<CityHubId, 'custom'> | null {
  let bestId: Exclude<CityHubId, 'custom'> | null = null;
  let minKm = Infinity;
  for (const hub of CITY_CENTERS) {
    const d = calculateDistanceKm(lat, lng, hub.lat, hub.lng);
    if (d < minKm && d <= maxDistanceKm) {
      minKm = d;
      bestId = hub.cityId;
    }
  }
  return bestId;
}

function extractCityAndArea(
  addr: NominatimAddress | undefined,
  fallbackLabel: string
): { cityName: string; areaName: string; postcode?: string } {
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
    '';

  const cityName = cityRaw.trim();
  const areaName = areaRaw.trim();
  return {
    cityName,
    areaName,
    postcode: addr?.postcode?.trim(),
  };
}

async function fetchNominatimJSON<T>(url: string, timeoutMs = 5000): Promise<T | null> {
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
  const roundedLat = Number(lat.toFixed(4));
  const roundedLng = Number(lng.toFixed(4));
  const nearHubId = findNearestPresetHubWithinKm(roundedLat, roundedLng, 35);

  const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${roundedLat}&lon=${roundedLng}`;
  const data = await fetchNominatimJSON<NominatimResult>(url, 5000);

  if (data) {
    const { cityName, areaName, postcode } = extractCityAndArea(
      data.address,
      nearHubId ? CITY_NETWORKS[nearHubId].cityName : 'Current GPS Area'
    );
    const resolvedCity = nearHubId ? CITY_NETWORKS[nearHubId].cityName : cityName;
    const label =
      areaName && areaName.toLowerCase() !== resolvedCity.toLowerCase()
        ? `${resolvedCity} · ${areaName}`
        : resolvedCity;

    return {
      label,
      cityName: resolvedCity,
      areaCode: postcode || `${roundedLat.toFixed(2)}, ${roundedLng.toFixed(2)}`,
      cityId: nearHubId ?? 'custom',
      lat: roundedLat,
      lng: roundedLng,
      source: 'gps',
    };
  }

  if (nearHubId) {
    const hubCity = CITY_NETWORKS[nearHubId].cityName;
    return {
      label: `${hubCity} · GPS Location`,
      cityName: hubCity,
      areaCode: `${roundedLat.toFixed(2)}, ${roundedLng.toFixed(2)}`,
      cityId: nearHubId,
      lat: roundedLat,
      lng: roundedLng,
      source: 'gps',
    };
  }

  return {
    label: `Custom Area (${roundedLat.toFixed(2)}, ${roundedLng.toFixed(2)})`,
    cityName: `Area ${roundedLat.toFixed(2)}`,
    areaCode: `${roundedLat.toFixed(2)}, ${roundedLng.toFixed(2)}`,
    cityId: 'custom',
    lat: roundedLat,
    lng: roundedLng,
    source: 'gps',
  };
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

  // Deterministic coordinates inside India (or near major corridor) for offline custom town/PIN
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
  const results = await fetchNominatimJSON<NominatimResult[]>(url, 5500);

  if (results && results.length > 0) {
    const top = results[0];
    const lat = Number(parseFloat(top.lat).toFixed(4));
    const lng = Number(parseFloat(top.lon).toFixed(4));

    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      const nearHubId = findNearestPresetHubWithinKm(lat, lng, 35);
      const { cityName, areaName, postcode } = extractCityAndArea(top.address, raw);
      const resolvedCity = nearHubId
        ? CITY_NETWORKS[nearHubId].cityName
        : cityName || raw;
      const label =
        areaName && areaName.toLowerCase() !== resolvedCity.toLowerCase()
          ? `${resolvedCity} · ${areaName}`
          : resolvedCity;

      return {
        label,
        cityName: resolvedCity,
        areaCode:
          postcode || (/^\d{5,6}$/.test(raw) ? raw : `${lat.toFixed(2)}, ${lng.toFixed(2)}`),
        cityId: nearHubId ?? 'custom',
        lat,
        lng,
        source: 'manual',
      };
    }
  }

  return resolveManualLocationFallback(raw);
}
