# World Map Component

A lightweight, interactive world map JavaScript component built with vanilla JS and SVG. Features high-precision GeoJSON data with 178 countries. Perfect for data visualization, dashboards, and geographic applications.

## Features

- **High-Precision Data**: 178 countries with real GeoJSON boundaries (simplified with Douglas-Peucker algorithm)
- **Interactive**: Pan, zoom, and click on countries
- **Lightweight**: No external dependencies, pure vanilla JavaScript (~95KB GeoJSON data)
- **Customizable**: Colors, sizes, projections, and more
- **Touch Support**: Works on mobile devices with pinch-to-zoom
- **Keyboard Accessible**: Arrow keys for panning, +/- for zoom
- **TypeScript Support**: Full type definitions included
- **Event System**: Subscribe to pan, zoom, hover, and select events
- **Choropleth Maps**: Easy data visualization with color scales
- **Async Data Loading**: Load custom GeoJSON from URL
- **Bounds Constraint**: Prevent users from getting lost by constraining pan range
- **Error Handling**: Configurable error callbacks and validation

## Map Data

The component includes real world map data from [PublicaMundi/MappingAPI](https://github.com/PublicaMundi/MappingAPI):

| Detail Level | Countries | Points | File Size |
|--------------|-----------|--------|-----------|
| Low | 174 | 3,046 | 70 KB |
| Medium (default) | 178 | 4,572 | 95 KB |
| High | 178 | 6,902 | 133 KB |

## Installation

```bash
npm install @holger/world-map
```

Or include directly via CDN:

```html
<script src="https://unpkg.com/@holger/world-map/dist/world-map.min.js"></script>
```

## Quick Start

```html
<div id="map" style="width: 800px; height: 500px;"></div>

<script type="module">
  import { WorldMap } from '@holger/world-map';

  const map = new WorldMap({
    container: '#map',
    width: 800,
    height: 500
  });
</script>
```

## Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `container` | `string \| HTMLElement` | required | Container element or CSS selector |
| `width` | `number` | 800 | Map width in pixels |
| `height` | `number` | 500 | Map height in pixels |
| `baseColor` | `string` | `#3b82f6` | Default country fill color |
| `hoverColor` | `string` | `#60a5fa` | Country color on hover |
| `selectedColor` | `string` | `#1d4ed8` | Selected country color |
| `backgroundColor` | `string` | `#1e293b` | Container background |
| `oceanColor` | `string` | `#0f172a` | Ocean background color |
| `strokeColor` | `string` | `#475569` | Country border color |
| `strokeWidth` | `number` | 0.5 | Country border width |
| `minZoom` | `number` | 1 | Minimum zoom level |
| `maxZoom` | `number` | 8 | Maximum zoom level |
| `zoomSpeed` | `number` | 1.1 | Zoom multiplier per scroll |
| `enablePan` | `boolean` | true | Enable panning |
| `enableZoom` | `boolean` | true | Enable zoom on scroll |
| `enableHover` | `boolean` | true | Enable hover effects |
| `enableClick` | `boolean` | true | Enable click selection |
| `showTooltip` | `boolean` | true | Show country tooltip on hover |
| `projection` | `string` | `mercator` | Map projection (`mercator` or `equirectangular`) |
| `onError` | `function` | `console.error` | Global error handler callback |
| `enableBounds` | `boolean` | true | Constrain panning within bounds |
| `boundsPadding` | `number` | 50 | Padding for bounds constraint (pixels) |

## Methods

### `resetView()`
Reset zoom and pan to initial state.

### `selectCountry(identifier)`
Select a country by ID, ISO code, or name.
```javascript
map.selectCountry('US'); // by ISO code
map.selectCountry('United States'); // by name
```

### `getCountry(identifier)`
Get country data object.
```javascript
const country = map.getCountry('DE');
console.log(country); // { id, name, code, feature }
```

### `setCountryColor(identifier, color)`
Set a specific color for a country.
```javascript
map.setCountryColor('CN', '#ff0000');
```

### `resetCountryColors()`
Reset all countries to the base color.

### `setData(dataMap, colorScale)`
Create a choropleth map from data.
```javascript
const populationData = {
  'US': 331,
  'CN': 1440,
  'IN': 1380
};

map.setData(populationData, (normalized, value) => {
  // Return color based on normalized value (0-1)
  const r = Math.round(255 * normalized);
  const g = Math.round(255 * (1 - normalized));
  return `rgb(${r}, ${g}, 100)`;
});
```

### `loadGeoJSON(url)`
Load custom GeoJSON data from a URL.
```javascript
try {
  const geojson = await map.loadGeoJSON('/data/custom-map.json');
  console.log('Loaded', geojson.features.length, 'features');
} catch (error) {
  console.error('Failed to load:', error);
}
```

### `exportSVG()`
Export the map as SVG string.
```javascript
const svg = map.exportSVG();
map.downloadExport(svg, 'world-map.svg');
```

### `exportPNG(options)`
Export the map as PNG data URL.
```javascript
const png = await map.exportPNG({ scale: 2 }); // 2x resolution
map.downloadExport(png, 'world-map.png');
```

### `downloadExport(dataUrlOrSvg, filename)`
Download export as file (convenience method).
```javascript
const svg = map.exportSVG();
map.downloadExport(svg, 'my-map.svg');
```

### `on(event, callback)`
Register an event listener.

### `off(event, callback)`
Remove an event listener.

### `getState()`
Get current map state (scale, translation, selected/hovered countries).

### `destroy()`
Destroy the map instance and clean up resources. **Important:** Always call this when removing the map to prevent memory leaks.
```javascript
// In React/Vue/Angular
useEffect(() => {
  const map = new WorldMap({ container: '#map' });
  return () => map.destroy(); // Cleanup on unmount
}, []);
```

## Events

```javascript
// Country hover
map.on('countryHover', (country) => {
  console.log('Hovering:', country.name);
});

// Country leave
map.on('countryLeave', () => {
  console.log('No longer hovering a country');
});

// Country select
map.on('countrySelect', (country) => {
  console.log('Selected:', country.name);
});

// Zoom
map.on('zoom', (data) => {
  console.log('Zoom level:', data.scale);
});

// Pan
map.on('pan', (data) => {
  console.log('Position:', data.x, data.y);
});

// Reset
map.on('reset', () => {
  console.log('View reset');
});

// Data loaded (after loadGeoJSON)
map.on('dataLoaded', (data) => {
  console.log('Loaded', data.features, 'features from', data.source);
});

// Error handling
map.on('error', (data) => {
  console.error('Error in', data.method, ':', data.error);
});
```

## Keyboard Controls

| Key | Action |
|-----|--------|
| `Arrow Keys` | Pan the map |
| `+` / `=` | Zoom in |
| `-` | Zoom out |
| `0` | Reset view |

## Examples

### Basic Map
```javascript
import { WorldMap } from '@holger/world-map';

const map = new WorldMap({
  container: '#myMap',
  width: 1000,
  height: 600
});
```

### Dark Theme
```javascript
const map = new WorldMap({
  container: '#map',
  baseColor: '#475569',
  hoverColor: '#64748b',
  selectedColor: '#94a3b8',
  backgroundColor: '#020617',
  oceanColor: '#0f172a',
  strokeColor: '#334155'
});
```

### Data Visualization
```javascript
const gdpData = {
  'US': 21.4,
  'CN': 14.3,
  'JP': 5.1,
  'DE': 3.8
};

// Color scale: green (low) to red (high)
map.setData(gdpData, (normalized) => {
  const hue = (1 - normalized) * 120; // 120 = green, 0 = red
  return `hsl(${hue}, 70%, 50%)`;
});
```

### Custom Interactions
```javascript
map.on('countrySelect', (country) => {
  // Fetch and display country details
  fetch(`/api/countries/${country.code}`)
    .then(res => res.json())
    .then(data => updateUI(data));
});
```

## Development

### Setup
```bash
npm install
```

### Run Demo
```bash
npm run dev
# Open http://localhost:3000
```

### Build
```bash
npm run build
```

### Regenerate Map Data

If you need to regenerate the GeoJSON data with different simplification levels:

```bash
# Run the conversion script
python3 scripts/convert-geojson.py

# This creates:
# - src/world-geojson.js (medium detail - default)
# - data/world-countries-*.json (all detail levels)
```

## Data Source

Country boundary data is sourced from [PublicaMundi/MappingAPI](https://github.com/PublicaMundi/MappingAPI) and simplified using the Douglas-Peucker algorithm. The data is released under open data licenses.

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)
- Mobile browsers with touch support

## License

MIT License - feel free to use in your projects!

## Author

Holger Hou
