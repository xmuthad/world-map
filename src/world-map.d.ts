/**
 * WorldMap Component - TypeScript Definitions
 * @version 1.1.0
 */

export type Projection = 'mercator' | 'equirectangular';

export type WorldMapEvent =
  | 'pan'
  | 'zoom'
  | 'reset'
  | 'countryHover'
  | 'countryLeave'
  | 'countrySelect'
  | 'countryDeselect'
  | 'dataLoaded'
  | 'error';

export interface WorldMapOptions {
  /** Container element or CSS selector */
  container: HTMLElement | string;

  // Dimensions
  /** Map width in pixels (default: 800) */
  width?: number;
  /** Map height in pixels (default: 500) */
  height?: number;

  // Colors
  /** Default country fill color (default: '#3b82f6') */
  baseColor?: string;
  /** Country fill color on hover (default: '#60a5fa') */
  hoverColor?: string;
  /** Country fill color when selected (default: '#1d4ed8') */
  selectedColor?: string;
  /** Container background color (default: '#1e293b') */
  backgroundColor?: string;
  /** Ocean background color (default: '#0f172a') */
  oceanColor?: string;
  /** Country border stroke color (default: '#475569') */
  strokeColor?: string;
  /** Country border stroke width (default: 0.5) */
  strokeWidth?: number;

  // Interaction
  /** Minimum zoom level (default: 1) */
  minZoom?: number;
  /** Maximum zoom level (default: 8) */
  maxZoom?: number;
  /** Zoom multiplier per wheel notch (default: 1.1) */
  zoomSpeed?: number;
  /** Enable panning (default: true) */
  enablePan?: boolean;
  /** Enable zoom on scroll (default: true) */
  enableZoom?: boolean;
  /** Enable hover effects (default: true) */
  enableHover?: boolean;
  /** Enable click selection (default: true) */
  enableClick?: boolean;
  /** Show tooltip on hover (default: true) */
  showTooltip?: boolean;

  // New in v1.1
  /** Global error handler callback (default: console.error) */
  onError?: (error: Error) => void;
  /** Enable bounds constraint to prevent infinite panning (default: true) */
  enableBounds?: boolean;
  /** Padding for bounds constraint in pixels (default: 50) */
  boundsPadding?: number;

  // Projection
  /** Map projection type (default: 'mercator') */
  projection?: Projection;
}

export interface CountryData {
  id: string;
  name: string;
  code: string;
  feature: GeoJSONFeature;
}

export interface GeoJSONFeature {
  type: 'Feature';
  properties: {
    name?: string;
    NAME?: string;
    iso_a2?: string;
    ISO_A2?: string;
    [key: string]: any;
  };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

export interface MapState {
  scale: number;
  translateX: number;
  translateY: number;
  selectedCountry: CountryData | null;
  hoveredCountry: CountryData | null;
}

export interface EventDataMap {
  pan: { x: number; y: number };
  zoom: { scale: number };
  reset: Record<string, never>;
  countryHover: CountryData;
  countryLeave: null;
  countrySelect: CountryData;
  countryDeselect: { previousCountry: CountryData };
  dataLoaded: { source: string; features: number };
  error: { method: string; error: Error };
}

export type EventHandler<E extends WorldMapEvent> = (data: EventDataMap[E]) => void;

export declare class WorldMap {
  constructor(options: WorldMapOptions);

  // Navigation
  /** Reset view to initial state */
  resetView(): void;

  // Country selection
  /** Select a country by ID, code, or name */
  selectCountry(identifier: string): CountryData | null;
  /** Get country data by identifier */
  getCountry(identifier: string): CountryData | null;
  /** Set color for a specific country */
  setCountryColor(identifier: string, color: string): void;
  /** Reset all country colors to base color */
  resetCountryColors(): void;

  /**
   * Set data for choropleth visualization
   * @param dataMap - Object with country codes as keys and values
   * @param colorScale - Function that maps normalized value (0-1) to color
   */
  setData(
    dataMap: Record<string, number>,
    colorScale: (normalized: number, value: number) => string
  ): void;

  // Data loading (new in v1.1)
  /**
   * Load GeoJSON data from URL
   * @param url - URL to GeoJSON file
   * @returns Promise resolving to loaded GeoJSON data
   * @throws Error if fetch fails or invalid GeoJSON
   */
  loadGeoJSON(url: string): Promise<{ type: string; features: GeoJSONFeature[] }>;

  // Export functionality (new in v1.1)
  /**
   * Export map as SVG string
   * @returns SVG markup or null if map not initialized
   */
  exportSVG(): string | null;
  /**
   * Export map as PNG data URL
   * @param options - Export options (scale, backgroundColor)
   * @returns Promise resolving to PNG data URL or null if map not initialized
   */
  exportPNG(options?: { scale?: number; backgroundColor?: string }): Promise<string | null>;
  /**
   * Download export as file (convenience method)
   * @param dataUrlOrSvg - PNG data URL or SVG string
   * @param filename - Output filename
   */
  downloadExport(dataUrlOrSvg: string, filename: string): void;

  // Event handling
  /** Register event listener with type safety */
  on<E extends WorldMapEvent>(event: E, callback: EventHandler<E>): this;
  /** Remove event listener */
  off<E extends WorldMapEvent>(event: E, callback: EventHandler<E>): this;

  // State
  /** Get current map state */
  getState(): MapState;

  // Cleanup
  /** Destroy the map instance and clean up all resources */
  destroy(): void;
}

export default WorldMap;
