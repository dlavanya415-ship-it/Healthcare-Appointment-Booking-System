import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Mock Leaflet so interactive map components mount cleanly inside jsdom
vi.mock('leaflet', () => {
  const makeBounds = () => ({
    extend: vi.fn().mockReturnThis(),
  });

  const makeLayer = () => ({
    addTo: vi.fn().mockReturnThis(),
    bindPopup: vi.fn().mockReturnThis(),
    openPopup: vi.fn().mockReturnThis(),
    on: vi.fn().mockReturnThis(),
    getBounds: vi.fn(() => makeBounds()),
  });

  const makeLayerGroup = () => ({
    addTo: vi.fn().mockReturnThis(),
    clearLayers: vi.fn(),
  });

  const makeMap = () => ({
    invalidateSize: vi.fn(),
    remove: vi.fn(),
    fitBounds: vi.fn(),
    flyTo: vi.fn(),
    getZoom: vi.fn(() => 12),
  });

  const L = {
    map: vi.fn(() => makeMap()),
    tileLayer: vi.fn(() => ({ addTo: vi.fn().mockReturnThis() })),
    layerGroup: vi.fn(() => makeLayerGroup()),
    circle: vi.fn(() => makeLayer()),
    marker: vi.fn(() => makeLayer()),
    divIcon: vi.fn((opts: unknown) => opts),
  };

  return {
    default: L,
    ...L,
  };
});

beforeEach(() => {
  localStorage.clear();
  if (typeof window !== 'undefined' && window.HTMLElement) {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  }
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});
