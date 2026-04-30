/**
 * WorldMap - A reusable interactive world map component
 * @author Holger Hou
 * @license MIT
 */

import { worldGeoJSON } from './world-geojson.js';

/**
 * Default configuration options
 */
const DEFAULTS = {
  container: null,
  width: 800,
  height: 500,
  baseColor: '#3b82f6',
  hoverColor: '#60a5fa',
  selectedColor: '#1d4ed8',
  backgroundColor: '#1e293b',
  oceanColor: '#0f172a',
  strokeColor: '#475569',
  strokeWidth: 0.5,
  minZoom: 1,
  maxZoom: 8,
  zoomSpeed: 1.1,
  enablePan: true,
  enableZoom: true,
  enableHover: true,
  enableClick: true,
  showTooltip: true,
  projection: 'mercator',
  onError: (error) => console.error('[WorldMap]', error),
  enableBounds: true,
  boundsPadding: 50
};

const COUNTRY_CODE_FALLBACKS = {
  Argentina: 'AR', Australia: 'AU', Austria: 'AT', Bangladesh: 'BD', Brazil: 'BR',
  Canada: 'CA', Chile: 'CL', China: 'CN', Colombia: 'CO', Egypt: 'EG',
  France: 'FR', Germany: 'DE', India: 'IN', Indonesia: 'ID', Iran: 'IR',
  Italy: 'IT', Japan: 'JP', Kenya: 'KE', Mexico: 'MX', Netherlands: 'NL',
  Nigeria: 'NG', Pakistan: 'PK', Poland: 'PL', Russia: 'RU',
  'Saudi Arabia': 'SA', 'South Africa': 'ZA', 'South Korea': 'KR', Spain: 'ES',
  Sweden: 'SE', Taiwan: 'TW', Thailand: 'TH', Turkey: 'TR', Ukraine: 'UA',
  'United Kingdom': 'GB', 'United States of America': 'US', 'United States': 'US',
  Vietnam: 'VN', 'Czech Republic': 'CZ', 'United Arab Emirates': 'AE'
};

/**
 * WorldMap Class
 * Creates an interactive, zoomable, pannable world map
 */
export class WorldMap {
  constructor(options = {}) {
    this.options = { ...DEFAULTS, ...options };
    this.container = this._resolveContainer(this.options.container);

    // State
    this.scale = 1;
    this.translateX = 0;
    this.translateY = 0;
    this.isDragging = false;
    this.startX = 0;
    this.startY = 0;
    this.selectedCountry = null;
    this.hoveredCountry = null;
    this.countryData = new Map();
    this._countryIndex = new Map(); // id/code/name -> countryData

    // Event callbacks
    this._listeners = new Map();

    // Initialize
    this._init();
  }

  /**
   * Resolve container element from selector or element
   */
  _resolveContainer(container) {
    if (!container) {
      throw new Error('Container element is required');
    }
    if (typeof container === 'string') {
      const el = document.querySelector(container);
      if (!el) {
        throw new Error(`Container "${container}" not found`);
      }
      return el;
    }
    return container;
  }

  /**
   * Initialize the map
   */
  _init() {
    this._createSVG();
    this._renderMap();
    this._bindEvents();
    this._updateTransform();
  }

  /**
   * Create SVG element with accessibility attributes
   */
  _createSVG() {
    const { width, height, backgroundColor } = this.options;

    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('width', '100%');
    this.svg.setAttribute('height', '100%');
    this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    // Accessibility attributes
    this.svg.setAttribute('role', 'img');
    this.svg.setAttribute('aria-label', 'Interactive world map');
    this.svg.setAttribute('tabindex', '0');
    this.svg.setAttribute('aria-describedby', 'world-map-description');

    this.svg.style.cssText = `
      background-color: ${backgroundColor};
      cursor: grab;
      user-select: none;
      touch-action: none;
      outline: none;
    `;

    // Add title for accessibility
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
    title.textContent = 'Interactive World Map';
    this.svg.appendChild(title);

    // Add description
    const desc = document.createElementNS('http://www.w3.org/2000/svg', 'desc');
    desc.id = 'world-map-description';
    desc.textContent = 'An interactive world map showing country boundaries. Click on a country to select it. Use scroll to zoom, drag to pan. Arrow keys for panning, +/- for zoom, 0 to reset view.';
    this.svg.appendChild(desc);

    this.container.appendChild(this.svg);

    // Create main group for transforms
    this.g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    this.svg.appendChild(this.g);

    // Create ocean background
    this._createOcean();
  }

  /**
   * Create ocean background
   */
  _createOcean() {
    const { width, height, oceanColor } = this.options;
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('width', width);
    rect.setAttribute('height', height);
    rect.setAttribute('fill', oceanColor);
    this.g.appendChild(rect);
  }

  /**
   * Render map from GeoJSON data
   * @param {Object} [geoJSON] - Optional custom GeoJSON data (defaults to worldGeoJSON)
   */
  _renderMap(geoJSON = worldGeoJSON) {
    const { projection } = this.options;

    // Clear existing paths
    const existingPaths = this.g.querySelectorAll('path[data-id]');
    existingPaths.forEach(path => path.remove());
    this.countryData.clear();
    this._countryIndex.clear();

    // Project GeoJSON to SVG coordinates
    const features = geoJSON.features;

    features.forEach((feature, index) => {
      const pathData = this._projectFeature(feature, projection);
      if (!pathData) return;

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', pathData);
      path.setAttribute('fill', this.options.baseColor);
      path.setAttribute('stroke', this.options.strokeColor);
      path.setAttribute('stroke-width', this.options.strokeWidth);
      path.style.cssText = 'transition: fill 0.15s ease;';

      // Store country data
      const countryId = `country-${index}`;
      path.setAttribute('data-id', countryId);

      const inferredCode = feature.properties.iso_a2 || feature.properties.ISO_A2 || COUNTRY_CODE_FALLBACKS[feature.properties.name || feature.properties.NAME || ''] || '';
      const countryInfo = {
        id: countryId,
        name: feature.properties.name || feature.properties.NAME || '',
        code: inferredCode,
        feature: feature
      };

      this.countryData.set(countryId, countryInfo);

      // Build index for fast lookup
      this._countryIndex.set(countryId, countryInfo);
      if (countryInfo.code) this._countryIndex.set(String(countryInfo.code).toUpperCase(), countryInfo);
      if (countryInfo.name) this._countryIndex.set(countryInfo.name, countryInfo);

      this.g.appendChild(path);
    });

    // Create tooltip if not exists
    if (this.options.showTooltip && !this.tooltip) {
      this._createTooltip();
    }
  }

  /**
   * Load GeoJSON data from URL
   * @param {string} url - URL to GeoJSON file
   * @returns {Promise<Object>} - Loaded GeoJSON data
   */
  async loadGeoJSON(url) {
    // Validate URL
    try {
      const parsedUrl = new URL(url, window.location.origin);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Invalid URL protocol');
      }
    } catch (e) {
      this._emitError('loadGeoJSON', new Error(`Invalid URL: ${url}`));
      throw e;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const geojson = await response.json();

      // Validate GeoJSON structure
      if (!geojson || typeof geojson !== 'object') {
        throw new Error('Invalid GeoJSON: not an object');
      }
      if (!Array.isArray(geojson.features)) {
        throw new Error('Invalid GeoJSON: missing features array');
      }

      // Re-render with new data
      this._renderMap(geojson);

      // Emit event
      this._emit('dataLoaded', {
        source: url,
        features: geojson.features.length
      });

      return geojson;
    } catch (error) {
      this._emitError('loadGeoJSON', error);
      throw error;
    }
  }

  /**
   * Project GeoJSON feature to SVG path
   */
  _projectFeature(feature, projection) {
    const { width, height } = this.options;
    const projector = this._getProjector(projection, width, height);

    const geometry = feature.geometry;
    if (geometry.type === 'Polygon') {
      return this._projectCoordinates(geometry.coordinates, projector);
    } else if (geometry.type === 'MultiPolygon') {
      const paths = geometry.coordinates.map(coords =>
        this._projectCoordinates(coords, projector)
      );
      return paths.join(' ');
    }
    return null;
  }

  /**
   * Get projection function
   */
  _getProjector(projection, width, height) {
    // Padding to prevent countries from touching edges
    const padding = 20;
    const availWidth = width - padding * 2;
    const availHeight = height - padding * 2;

    if (projection === 'equirectangular') {
      // Simple equidistant cylindrical projection
      const scaleX = availWidth / 360;
      const scaleY = availHeight / 180;
      const cx = width / 2;
      const cy = height / 2;

      return (lon, lat) => ({
        x: cx + (lon * scaleX),
        y: cy - (lat * scaleY)
      });
    }

    // Default: Mercator projection (better for navigation, preserves angles)
    // World map bounds: longitude -180 to 180, latitude -85 to 85 (clamped)
    const maxLat = 85.0511; // Mercator latitude limit
    const cx = width / 2;
    const cy = height / 2;

    // Calculate scale to fit the world within the viewport
    // For Mercator, we need to calculate the projected Y range in radians
    const maxMercY = Math.log(Math.tan(Math.PI / 4 + (maxLat * Math.PI / 180) / 2));
    const minMercY = -maxMercY;
    const mercRange = maxMercY - minMercY; // ~3.67 radians

    // Scale factors: X is pixels per degree, Y is pixels per mercator radian
    // To preserve shape, we need consistent scaling
    // The key: convert degrees longitude to same "unit" as mercator Y
    const scale = availWidth / 360;  // base scale: pixels per degree

    // Calculate the required Y scale to preserve aspect ratio
    // The mercator range in "radians" needs to be scaled to match the height
    const mercatorHeight = mercRange * scale * (180 / Math.PI);  // convert to equivalent degrees

    // Adjust scale so the mercator height fits in availHeight
    const adjustedScale = Math.min(scale, availHeight / mercatorHeight * scale);

    return (lon, lat) => {
      // Clamp latitude to avoid infinity
      const clampedLat = Math.max(-maxLat, Math.min(maxLat, lat));
      const latRad = clampedLat * Math.PI / 180;
      const mercY = Math.log(Math.tan(Math.PI / 4 + latRad / 2));

      const x = cx + (lon * adjustedScale);
      const y = cy - (mercY * adjustedScale * (180 / Math.PI));
      return { x, y };
    };
  }

  /**
   * Project coordinate array to SVG path data
   */
  _projectCoordinates(coordinates, projector) {
    let pathData = '';

    // Latitude limit to prevent extreme Mercator distortion
    // Antarctica and high-latitude regions will be clipped
    const minLat = -60;
    const maxLat = 85;

    for (let i = 0; i < coordinates.length; i++) {
      const ring = coordinates[i];
      if (ring.length === 0) continue;

      const points = ring.map(coord => {
        // Skip points outside latitude range to avoid polar distortion
        if (coord[1] < minLat || coord[1] > maxLat) {
          return null;
        }
        const pos = projector(coord[0], coord[1]);
        // Filter out extreme values
        if (!isFinite(pos.x) || !isFinite(pos.y) || Math.abs(pos.y) > 10000) {
          return null;
        }
        return pos;
      }).filter(p => p !== null);

      if (points.length < 3) continue;

      // Use higher precision for smoother country outlines
      pathData += `M ${points[0].x.toFixed(3)} ${points[0].y.toFixed(3)} `;
      for (let j = 1; j < points.length; j++) {
        pathData += `L ${points[j].x.toFixed(3)} ${points[j].y.toFixed(3)} `;
      }
      pathData += 'Z ';
    }

    return pathData.trim();
  }

  /**
   * Create tooltip element
   */
  _createTooltip() {
    this.tooltip = document.createElement('div');
    this.tooltip.style.cssText = `
      position: absolute;
      pointer-events: none;
      background: rgba(0, 0, 0, 0.85);
      color: white;
      padding: 6px 10px;
      border-radius: 4px;
      font-size: 12px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      z-index: 1000;
      opacity: 0;
      transition: opacity 0.15s ease;
      white-space: nowrap;
    `;
    this.container.style.position = 'relative';
    this.container.appendChild(this.tooltip);
  }

  /**
   * Bind event listeners
   */
  _bindEvents() {
    // Store bound handlers for cleanup
    this._boundMouseDown = (e) => this._onMouseDown(e);
    this._boundMouseMove = (e) => this._onMouseMove(e);
    this._boundMouseUp = () => this._onMouseUp();
    this._boundMouseLeave = () => this._onMouseUp();
    this._boundWheel = (e) => this._onWheel(e);
    this._boundTouchStart = (e) => this._onTouchStart(e);
    this._boundTouchMove = (e) => this._onTouchMove(e);
    this._boundTouchEnd = () => this._onMouseUp();
    this._boundKeyDown = (e) => this._onKeyDown(e);
    this._boundContextMenu = (e) => e.preventDefault();

    // Mouse events
    this.svg.addEventListener('mousedown', this._boundMouseDown);
    this.svg.addEventListener('mousemove', this._boundMouseMove);
    this.svg.addEventListener('mouseup', this._boundMouseUp);
    this.svg.addEventListener('mouseleave', this._boundMouseLeave);
    this.svg.addEventListener('wheel', this._boundWheel, { passive: false });

    // Touch events
    this.svg.addEventListener('touchstart', this._boundTouchStart);
    this.svg.addEventListener('touchmove', this._boundTouchMove);
    this.svg.addEventListener('touchend', this._boundTouchEnd);

    // Keyboard events for accessibility
    document.addEventListener('keydown', this._boundKeyDown);

    // Prevent context menu
    this.svg.addEventListener('contextmenu', this._boundContextMenu);
  }

  /**
   * Handle mouse down
   */
  _onMouseDown(e) {
    if (e.button !== 0) return; // Only left click
    this.isDragging = true;
    this.startX = e.clientX - this.translateX;
    this.startY = e.clientY - this.translateY;
    this.svg.style.cursor = 'grabbing';
    e.preventDefault();
  }

  /**
   * Handle mouse move
   */
  _onMouseMove(e) {
    const rect = this.svg.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (this.isDragging && this.options.enablePan) {
      this.translateX = e.clientX - this.startX;
      this.translateY = e.clientY - this.startY;
      this._updateTransform();
      this._emit('pan', { x: this.translateX, y: this.translateY });
    }

    if (this.options.enableHover) {
      this._handleHover(mouseX, mouseY);
    }
  }

  /**
   * Handle mouse up
   */
  _onMouseUp() {
    this.isDragging = false;
    if (this.svg) {
      this.svg.style.cursor = 'grab';
    }
  }

  /**
   * Handle wheel for zoom
   */
  _onWheel(e) {
    if (!this.options.enableZoom) return;
    e.preventDefault();

    const rect = this.svg.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const delta = e.deltaY > 0 ? 1 / this.options.zoomSpeed : this.options.zoomSpeed;
    this._zoomAt(delta, mouseX, mouseY);
  }

  /**
   * Handle touch start
   */
  _onTouchStart(e) {
    if (e.touches.length === 1) {
      this.isDragging = true;
      this.startX = e.touches[0].clientX - this.translateX;
      this.startY = e.touches[0].clientY - this.translateY;
    } else if (e.touches.length === 2) {
      this._touchStartDistance = this._getTouchDistance(e.touches);
      this._touchStartScale = this.scale;
    }
  }

  /**
   * Handle touch move
   */
  _onTouchMove(e) {
    if (e.touches.length === 1 && this.isDragging && this.options.enablePan) {
      this.translateX = e.touches[0].clientX - this.startX;
      this.translateY = e.touches[0].clientY - this.startY;
      this._updateTransform();
    } else if (e.touches.length === 2 && this.options.enableZoom) {
      const distance = this._getTouchDistance(e.touches);
      const delta = distance / this._touchStartDistance;
      this._zoomAt(this._touchStartScale * delta,
        (e.touches[0].clientX + e.touches[1].clientX) / 2,
        (e.touches[0].clientY + e.touches[1].clientY) / 2
      );
    }
  }

  /**
   * Get distance between two touches
   */
  _getTouchDistance(touches) {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Handle keyboard events
   */
  _onKeyDown(e) {
    if (!this.options.enablePan && !this.options.enableZoom) return;

    // Ignore if focus is outside the map (avoid conflicts with other keyboard handlers)
    if (!this.svg.contains(document.activeElement) && document.activeElement !== this.svg) return;

    const step = 20;
    const zoomFactor = 1.2;

    switch (e.key) {
      case 'ArrowLeft':
        if (this.options.enablePan) {
          this.translateX += step;
          this._updateTransform();
        }
        break;
      case 'ArrowRight':
        if (this.options.enablePan) {
          this.translateX -= step;
          this._updateTransform();
        }
        break;
      case 'ArrowUp':
        if (this.options.enablePan) {
          this.translateY += step;
          this._updateTransform();
        }
        break;
      case 'ArrowDown':
        if (this.options.enablePan) {
          this.translateY -= step;
          this._updateTransform();
        }
        break;
      case '+':
      case '=':
        if (this.options.enableZoom) {
          this._zoomAt(this.scale * zoomFactor);
        }
        break;
      case '-':
        if (this.options.enableZoom) {
          this._zoomAt(this.scale / zoomFactor);
        }
        break;
      case '0':
        if (this.options.enableZoom) {
          this.resetView();
        }
        break;
    }
  }

  /**
   * Handle country hover with throttling for performance
   */
  _handleHover(mouseX, mouseY) {
    // Skip if currently dragging (performance optimization)
    if (this.isDragging) return;

    // Cancel any pending hover check
    if (this._hoverRAF) {
      cancelAnimationFrame(this._hoverRAF);
    }

    // Schedule hover check on next animation frame
    this._hoverRAF = requestAnimationFrame(() => {
      this._performHoverCheck(mouseX, mouseY);
      this._hoverRAF = null;
    });
  }

  /**
   * Perform actual hover detection
   * @private
   */
  _performHoverCheck(mouseX, mouseY) {
    const paths = this.g.querySelectorAll('path[data-id]');
    let hoveredPath = null;

    for (const path of paths) {
      if (this._isPointInPath(path, mouseX, mouseY)) {
        hoveredPath = path;
        break;
      }
    }

    const countryId = hoveredPath?.getAttribute('data-id');
    const country = countryId ? this.countryData.get(countryId) : null;

    if (country && country !== this.hoveredCountry) {
      // Reset previous hover
      if (this.hoveredCountry && this.hoveredCountry !== this.selectedCountry) {
        const prevPath = this.g.querySelector(`path[data-id="${this.hoveredCountry.id}"]`);
        if (prevPath) prevPath.setAttribute('fill', this.options.baseColor);
      }

      // Set new hover
      if (country !== this.selectedCountry) {
        hoveredPath.setAttribute('fill', this.options.hoverColor);
      }

      this.hoveredCountry = country;

      if (this.tooltip && this.options.showTooltip) {
        this._showTooltip(country, mouseX, mouseY);
      }

      this._emit('countryHover', country);
    } else if (!country && this.hoveredCountry) {
      if (this.hoveredCountry !== this.selectedCountry) {
        const prevPath = this.g.querySelector(`path[data-id="${this.hoveredCountry.id}"]`);
        if (prevPath) prevPath.setAttribute('fill', this.options.baseColor);
      }

      this.hoveredCountry = null;

      if (this.tooltip) {
        this._hideTooltip();
      }

      this._emit('countryLeave', null);
    }
  }

  /**
   * Check if point is in SVG path
   */
  _isPointInPath(pathElement, x, y) {
    // Use native SVG hit testing
    const pt = this.svg.createSVGPoint();
    pt.x = x;
    pt.y = y;

    try {
      const ctm = pathElement.getCTM();
      if (!ctm) return false;
      const svgP = pt.matrixTransform(ctm.inverse());
      return pathElement.isPointInFill(svgP);
    } catch {
      return false;
    }
  }

  /**
   * Show tooltip
   */
  _showTooltip(country, x, y) {
    if (!this.tooltip) return;

    const safeName = this._escapeHtml(country.name);
    const safeCode = country.code ? this._escapeHtml(country.code) : '';
    this.tooltip.innerHTML = `<strong>${safeName}</strong>${safeCode ? `<br/><small>${safeCode}</small>` : ''}`;
    this.tooltip.style.left = `${x + 15}px`;
    this.tooltip.style.top = `${y + 15}px`;
    this.tooltip.style.opacity = '1';
  }

  /**
   * Hide tooltip
   */
  _hideTooltip() {
    if (!this.tooltip) return;
    this.tooltip.style.opacity = '0';
  }

  /**
   * Zoom at a specific point
   */
  _zoomAt(newScale, centerX, centerY) {
    const { minZoom, maxZoom } = this.options;

    // Clamp scale
    newScale = Math.max(minZoom, Math.min(maxZoom, newScale));

    if (centerX !== undefined && centerY !== undefined) {
      // Zoom toward mouse/touch position
      const scaleRatio = newScale / this.scale;
      this.translateX = centerX - (centerX - this.translateX) * scaleRatio;
      this.translateY = centerY - (centerY - this.translateY) * scaleRatio;
    }

    this.scale = newScale;
    this._updateTransform();
    this._emit('zoom', { scale: this.scale });
  }

  /**
   * Update SVG transform with bounds constraint
   */
  _updateTransform() {
    if (this.g) {
      // Apply bounds constraint if enabled
      if (this.options.enableBounds) {
        const padding = this.options.boundsPadding;
        const { width, height } = this.options;

        // Calculate maximum translation based on current scale
        // When scale = 1, translation should be 0 (no panning at base zoom)
        // When scale > 1, allow panning within bounds
        const maxTranslateX = Math.max(0, (this.scale - 1) * width / 2 + padding);
        const maxTranslateY = Math.max(0, (this.scale - 1) * height / 2 + padding);

        // Clamp translation values
        this.translateX = Math.max(-maxTranslateX, Math.min(maxTranslateX, this.translateX));
        this.translateY = Math.max(-maxTranslateY, Math.min(maxTranslateY, this.translateY));
      }

      this.g.setAttribute('transform',
        `translate(${this.translateX.toFixed(2)}, ${this.translateY.toFixed(2)}) scale(${this.scale.toFixed(3)})`);
    }
  }

  /**
   * Reset view to initial state
   */
  resetView() {
    this.scale = 1;
    this.translateX = 0;
    this.translateY = 0;
    this._updateTransform();
    this._emit('reset', {});
  }

  /**
   * Select a country by ID or code
   */
  selectCountry(identifier) {
    // Deselect previous
    if (this.selectedCountry) {
      const prevPath = this.g.querySelector(`path[data-id="${this.selectedCountry.id}"]`);
      if (prevPath) prevPath.setAttribute('fill', this.options.baseColor);
      this.selectedCountry = null;
    }

    // Find country using index (O(1) instead of O(n))
    const country = this._countryIndex.get(identifier)
      || this._countryIndex.get(typeof identifier === 'string' ? identifier.toUpperCase() : identifier);

    if (country) {
      const path = this.g.querySelector(`path[data-id="${country.id}"]`);
      if (path) {
        path.setAttribute('fill', this.options.selectedColor);
        this.selectedCountry = country;
        this._emit('countrySelect', country);
      }
    }

    return country || null;
  }

  /**
   * Get country data
   */
  getCountry(identifier) {
    return this._countryIndex.get(identifier)
      || this._countryIndex.get(typeof identifier === 'string' ? identifier.toUpperCase() : identifier)
      || null;
  }

  /**
   * Validate color value
   * @private
   */
  _validateColor(color) {
    if (typeof color !== 'string') return false;
    const s = color.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return true;
    if (/^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/.test(s)) return true;
    if (/^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*[\d.]+\s*\)$/.test(s)) return true;
    if (/^hsl\(\s*\d+\s*,\s*\d+%?\s*,\s*\d+%?\s*\)$/.test(s)) return true;
    if (/^hsla\(\s*\d+\s*,\s*\d+%?\s*,\s*\d+%?\s*,\s*[\d.]+\s*\)$/.test(s)) return true;
    return false;
  }

  /**
   * Set color for a specific country
   */
  setCountryColor(identifier, color) {
    // Validate color
    if (!this._validateColor(color)) {
      this._emitError('setCountryColor', new Error(`Invalid color value: ${color}`));
      return;
    }

    const country = this.getCountry(identifier);
    if (country) {
      const path = this.g.querySelector(`path[data-id="${country.id}"]`);
      if (path) {
        path.setAttribute('fill', color);
      }
    }
  }

  /**
   * Reset all country colors
   */
  resetCountryColors() {
    const paths = this.g.querySelectorAll('path[data-id]');
    paths.forEach(path => {
      path.setAttribute('fill', this.options.baseColor);
    });
    this.selectedCountry = null;
    this.hoveredCountry = null;
  }

  /**
   * Set country data for visualization
   * @param {Object} dataMap - Object with country codes as keys and values
   * @param {Function} colorScale - Function that maps normalized value (0-1) to color
   */
  setData(dataMap, colorScale) {
    // Validate parameters
    if (!dataMap || typeof dataMap !== 'object' || Array.isArray(dataMap)) {
      this._emitError('setData', new Error('dataMap must be a plain object'));
      return;
    }
    if (typeof colorScale !== 'function') {
      this._emitError('setData', new Error('colorScale must be a function'));
      return;
    }

    const values = Object.values(dataMap);
    if (values.length === 0) {
      this._emitError('setData', new Error('dataMap is empty'));
      return;
    }

    const min = Math.min(...values);
    const max = Math.max(...values);

    for (const [code, value] of Object.entries(dataMap)) {
      const normalized = (value - min) / (max - min || 1);
      try {
        const color = colorScale(normalized, value);
        const country = this.getCountry(code);
        if (country) {
          this.setCountryColor(country.id, color);
        }
      } catch (e) {
        this._emitError('setData', new Error(`Failed to get color for ${code}: ${e.message}`));
      }
    }
  }

  /**
   * Event listener management
   */
  on(event, callback) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, []);
    }
    this._listeners.get(event).push(callback);
    return this;
  }

  off(event, callback) {
    if (!this._listeners.has(event)) return this;

    const handlers = this._listeners.get(event);
    const index = handlers.indexOf(callback);
    if (index > -1) {
      handlers.splice(index, 1);
    }
    return this;
  }

  _emit(event, data) {
    if (!this._listeners.has(event)) return;

    this._listeners.get(event).forEach(callback => {
      try {
        callback(data);
      } catch (e) {
        this._emitError('_emit', e);
      }
    });
  }

  /**
   * Emit error event
   * @private
   */
  _emitError(method, error) {
    const errorMessage = new Error(`[${method}] ${error.message}`);
    errorMessage.originalError = error;
    errorMessage.method = method;

    // Call user-provided error handler
    if (this.options.onError) {
      try {
        this.options.onError(errorMessage);
      } catch (e) {
        console.error('Error in onError handler:', e);
      }
    }

    // Also emit as event for programmatic handling
    this._emit('error', { method, error: errorMessage });
  }

  /**
   * Escape HTML to prevent XSS
   * @private
   */
  _escapeHtml(str) {
    if (typeof str !== 'string') return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  /**
   * Destroy the map instance and clean up all resources
   */
  destroy() {
    // Cancel any pending animation frames
    if (this._hoverRAF) {
      cancelAnimationFrame(this._hoverRAF);
      this._hoverRAF = null;
    }

    // Remove document-level event listeners
    if (this._boundKeyDown) {
      document.removeEventListener('keydown', this._boundKeyDown);
    }

    // Remove SVG event listeners
    if (this.svg) {
      if (this._boundMouseDown) this.svg.removeEventListener('mousedown', this._boundMouseDown);
      if (this._boundMouseMove) this.svg.removeEventListener('mousemove', this._boundMouseMove);
      if (this._boundMouseUp) this.svg.removeEventListener('mouseup', this._boundMouseUp);
      if (this._boundMouseLeave) this.svg.removeEventListener('mouseleave', this._boundMouseLeave);
      if (this._boundWheel) this.svg.removeEventListener('wheel', this._boundWheel);
      if (this._boundTouchStart) this.svg.removeEventListener('touchstart', this._boundTouchStart);
      if (this._boundTouchMove) this.svg.removeEventListener('touchmove', this._boundTouchMove);
      if (this._boundTouchEnd) this.svg.removeEventListener('touchend', this._boundTouchEnd);
      if (this._boundContextMenu) this.svg.removeEventListener('contextmenu', this._boundContextMenu);
    }

    // Clean up DOM
    if (this.tooltip?.parentNode) {
      this.tooltip.parentNode.removeChild(this.tooltip);
    }
    if (this.container?.contains(this.svg)) {
      this.container.removeChild(this.svg);
    }

    // Clean up data structures
    this._listeners.clear();
    this.countryData.clear();
    this._countryIndex.clear();

    // Reset references to help garbage collection
    this.svg = null;
    this.g = null;
    this.tooltip = null;
    this.container = null;
    this.selectedCountry = null;
    this.hoveredCountry = null;

    // Clear bound handlers
    this._boundMouseDown = null;
    this._boundMouseMove = null;
    this._boundMouseUp = null;
    this._boundMouseLeave = null;
    this._boundWheel = null;
    this._boundTouchStart = null;
    this._boundTouchMove = null;
    this._boundTouchEnd = null;
    this._boundKeyDown = null;
    this._boundContextMenu = null;

    // Mark as destroyed
    this._isDestroyed = true;
  }

  /**
   * Get current state
   */
  getState() {
    return {
      scale: this.scale,
      translateX: this.translateX,
      translateY: this.translateY,
      selectedCountry: this.selectedCountry,
      hoveredCountry: this.hoveredCountry
    };
  }

  /**
   * Export map as SVG string
   * @returns {string} - SVG markup
   */
  exportSVG() {
    if (!this.svg) {
      this._emitError('exportSVG', new Error('Map not initialized'));
      return null;
    }
    return new XMLSerializer().serializeToString(this.svg);
  }

  /**
   * Export map as PNG data URL
   * @param {Object} [options] - Export options
   * @param {number} [options.scale=2] - Output scale multiplier
   * @param {string} [options.backgroundColor] - Override background color
   * @returns {Promise<string>} - PNG data URL
   */
  async exportPNG(options = {}) {
    if (!this.svg) {
      this._emitError('exportPNG', new Error('Map not initialized'));
      return null;
    }

    const {
      scale = 2,
      backgroundColor = this.options.backgroundColor
    } = options;

    const { width, height } = this.options;
    const scaledWidth = width * scale;
    const scaledHeight = height * scale;

    // Create canvas
    const canvas = document.createElement('canvas');
    canvas.width = scaledWidth;
    canvas.height = scaledHeight;
    const ctx = canvas.getContext('2d');

    // Fill background
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, scaledWidth, scaledHeight);

    // Serialize SVG
    const svgData = this.exportSVG();
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, scaledWidth, scaledHeight);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        this._emitError('exportPNG', new Error('Failed to render SVG to canvas'));
        reject(err);
      };
      img.src = url;
    });
  }

  /**
   * Download export as file
   * @param {string} dataUrlOrSvg - PNG data URL or SVG string
   * @param {string} filename - Output filename
   */
  downloadExport(dataUrlOrSvg, filename) {
    const link = document.createElement('a');
    link.download = filename;

    if (dataUrlOrSvg.startsWith('data:')) {
      // PNG data URL
      link.href = dataUrlOrSvg;
    } else {
      // SVG string
      const blob = new Blob([dataUrlOrSvg], { type: 'image/svg+xml;charset=utf-8' });
      link.href = URL.createObjectURL(blob);
    }

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

export default WorldMap;
