# World Map Component - 设计文档

## 1. 概述

### 1.1 项目简介
World Map 是一个轻量级、交互式的 JavaScript 世界地图组件，使用纯原生 JavaScript 和 SVG 技术构建。组件提供真实的地理边界数据（178 个国家），支持平移、缩放、国家选择和 choropleth 数据可视化功能。

### 1.2 设计目标
- **零依赖**: 不依赖任何第三方库（如 D3.js、Leaflet 等）
- **轻量级**: 核心组件 < 20KB，可选不同精度的地图数据
- **高性能**: 使用 SVG 渲染和 Douglas-Peucker 算法简化几何数据
- **易用性**: 简洁的 API 设计，支持模块化导入
- **可访问性**: 支持键盘操作和触摸设备

### 1.3 技术栈
| 技术 | 用途 |
|------|------|
| Vanilla JavaScript (ES2020) | 核心逻辑 |
| SVG | 地图渲染 |
| GeoJSON | 地理数据格式 |
| TypeScript | 类型定义 |
| Rollup | 构建打包 |

---

## 2. 系统架构

### 2.1 组件架构图

```
┌─────────────────────────────────────────────────────────┐
│                     WorldMap Class                       │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐     │
│  │   SVG       │  │   Event     │  │    State    │     │
│  │  Renderer   │  │   Handler   │  │   Manager   │     │
│  └─────────────┘  └─────────────┘  └─────────────┘     │
├─────────────────────────────────────────────────────────┤
│                    GeoJSON Data Layer                    │
│  (world-geojson.js - 178 countries, simplified)         │
└─────────────────────────────────────────────────────────┘
```

### 2.2 核心模块

```
src/
├── world-map.js          # 主组件类
├── world-map.d.ts        # TypeScript 定义
└── world-geojson.js      # 地理数据
```

---

## 3. 核心类设计

### 3.1 WorldMap 类

```typescript
class WorldMap {
  // 配置
  options: WorldMapOptions

  // 状态
  scale: number
  translateX: number
  translateY: number
  isDragging: boolean
  selectedCountry: CountryData | null
  hoveredCountry: CountryData | null

  // DOM 引用
  container: HTMLElement
  svg: SVGSVGElement
  g: SVGGElement
  tooltip: HTMLElement

  // 数据存储
  countryData: Map<string, CountryData>
  _listeners: Map<string, Function[]>

  // 核心方法
  constructor(options: WorldMapOptions)
  _init(): void
  _createSVG(): void
  _renderMap(): void
  _bindEvents(): void

  // 公共 API
  resetView(): void
  selectCountry(identifier: string): CountryData | null
  setData(dataMap: Object, colorScale: Function): void
  on(event: string, callback: Function): this
  destroy(): void
}
```

### 3.2 配置选项

```typescript
interface WorldMapOptions {
  // 必需
  container: HTMLElement | string

  // 尺寸
  width: number (default: 800)
  height: number (default: 500)

  // 颜色
  baseColor: string (default: '#3b82f6')
  hoverColor: string (default: '#60a5fa')
  selectedColor: string (default: '#1d4ed8')
  backgroundColor: string (default: '#1e293b')
  oceanColor: string (default: '#0f172a')
  strokeColor: string (default: '#475569')
  strokeWidth: number (default: 0.5)

  // 交互
  minZoom: number (default: 1)
  maxZoom: number (default: 8)
  zoomSpeed: number (default: 1.1)
  enablePan: boolean (default: true)
  enableZoom: boolean (default: true)
  enableHover: boolean (default: true)
  enableClick: boolean (default: true)
  showTooltip: boolean (default: true)

  // 投影
  projection: 'mercator' | 'equirectangular' (default: 'mercator')
}
```

### 3.3 数据结构

```typescript
// 国家数据
interface CountryData {
  id: string        // 内部 ID: 'country-0'
  name: string      // 国家名称: 'United States'
  code: string      // ISO 代码: 'US'
  feature: Feature  // GeoJSON Feature
}

// GeoJSON Feature
interface Feature {
  type: 'Feature'
  properties: {
    name: string
    iso_a2: string
  }
  geometry: {
    type: 'Polygon' | 'MultiPolygon'
    coordinates: number[][][] | number[][][][]
  }
}
```

---

## 4. 核心算法

### 4.1 地图投影

#### Mercator 投影（默认）
```javascript
function mercator(lon, lat) {
  const x = cx + (lon * scale);
  const sinLat = Math.sin(lat * Math.PI / 180);
  const y = cy - (scale * Math.log((1 + sinLat) / (1 - sinLat)) / 2);
  return { x, y };
}
```

#### Equirectangular 投影
```javascript
function equirectangular(lon, lat) {
  const x = cx + (lon * scale);
  const y = cy - (lat * scale);
  return { x, y };
}
```

### 4.2 GeoJSON 到 SVG 路径转换

```javascript
_projectFeature(feature, projection) {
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
}

_projectCoordinates(coordinates, projector) {
  let pathData = '';
  for (const ring of coordinates) {
    const points = ring.map(coord => projector(coord[0], coord[1]));
    pathData += `M ${points[0].x} ${points[0].y} `;
    for (let i = 1; i < points.length; i++) {
      pathData += `L ${points[i].x} ${points[i].y} `;
    }
    pathData += 'Z ';
  }
  return pathData.trim();
}
```

### 4.3 缩放算法（以鼠标为中心）

```javascript
_zoomAt(newScale, centerX, centerY) {
  // 限制缩放范围
  newScale = Math.max(minZoom, Math.min(maxZoom, newScale));

  // 计算缩放后新的平移量
  const scaleRatio = newScale / this.scale;
  this.translateX = centerX - (centerX - this.translateX) * scaleRatio;
  this.translateY = centerY - (centerY - this.translateY) * scaleRatio;

  this.scale = newScale;
  this._updateTransform();
}
```

### 4.4 点在路径内检测

```javascript
_isPointInPath(pathElement, x, y) {
  const pt = this.svg.createSVGPoint();
  pt.x = x;
  pt.y = y;

  const ctm = pathElement.getCTM();
  const svgP = pt.matrixTransform(ctm.inverse());

  return pathElement.isPointInFill(svgP);
}
```

---

## 5. 事件系统

### 5.1 事件类型

| 事件 | 触发时机 | 数据 |
|------|----------|------|
| `countryHover` | 鼠标移入国家 | `{ id, name, code, feature }` |
| `countryLeave` | 鼠标离开国家 | `null` |
| `countrySelect` | 点击选择国家 | `{ id, name, code, feature }` |
| `zoom` | 缩放变化 | `{ scale: number }` |
| `pan` | 平移变化 | `{ x, y }` |
| `reset` | 视图重置 | `{}` |

### 5.2 事件 API

```javascript
// 注册事件
map.on('countrySelect', (country) => {
  console.log('Selected:', country.name);
});

// 移除事件
map.off('countrySelect', callback);

// 内部实现
_listeners = new Map();

on(event, callback) {
  if (!this._listeners.has(event)) {
    this._listeners.set(event, []);
  }
  this._listeners.get(event).push(callback);
}

_emit(event, data) {
  this._listeners.get(event)?.forEach(cb => cb(data));
}
```

---

## 6. 数据处理

### 6.1 GeoJSON 简化流程

```
原始数据 (257 KB)
    ↓
Douglas-Peucker 简化 (ε=0.3)
    ↓
坐标精度降低 (3 位小数)
    ↓
中精度数据 (95 KB, 178 国, 4572 点)
```

### 6.2 Douglas-Peucker 算法

```python
def douglas_peucker(points, epsilon):
    """递归简化线/多边形边界"""
    if len(points) <= 2:
        return points

    # 找到距离首尾连线最远的点
    dmax = 0
    index = 0
    for i in range(1, len(points)-1):
        d = perpendicular_distance(points[i], points[0], points[-1])
        if d > dmax:
            index = i
            dmax = d

    # 如果最大距离超过阈值，递归处理
    if dmax > epsilon:
        left = douglas_peucker(points[:index+1], epsilon)
        right = douglas_peucker(points[index:], epsilon)
        return left[:-1] + right
    else:
        return [points[0], points[-1]]
```

### 6.3 数据精度对比

| 级别 | ε值 | 国家数 | 坐标点数 | 文件大小 | 用途 |
|------|-----|--------|----------|----------|------|
| 低 | 0.5 | 174 | 3,046 | 70 KB | 移动端/低带宽 |
| 中 | 0.3 | 178 | 4,572 | 95 KB | 默认/Web |
| 高 | 0.15 | 178 | 6,902 | 133 KB | 桌面端/展示 |

---

## 7. 性能优化

### 7.1 渲染优化
- **SVG 路径缓存**: GeoJSON 预转换为 SVG path 数据
- **最小重绘**: 仅更新 transform 属性，不重新渲染路径
- **CSS transition**: 悬停颜色过渡使用 CSS

### 7.2 事件优化
- **防抖处理**: wheel 事件使用 passive: false
- **委托检测**: 使用 SVG 原生 isPointInFill 进行点击检测

### 7.3 内存管理
- **引用清理**: destroy() 方法清理事件监听器
- **数据索引**: 使用 Map 存储国家数据，O(1) 查找

---

## 8. API 设计原则

### 8.1 链式调用
```javascript
map.on('zoom', handler)
   .on('pan', handler)
   .selectCountry('US');
```

### 8.2 方法命名约定
- `get*`: 获取数据（无副作用）
- `set*`: 设置数据（触发更新）
- `select*` / `reset*`: 触发动作
- `_private()`: 内部方法（下划线前缀）

### 8.3 错误处理
```javascript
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
```

---

## 9. 扩展性设计

### 9.1 支持自定义数据源
```javascript
// 未来可扩展为异步加载
async loadData(url) {
  const response = await fetch(url);
  const geojson = await response.json();
  this._renderMap(geojson);
}
```

### 9.2 支持自定义投影
```javascript
// 用户可传入自定义投影函数
const map = new WorldMap({
  projection: (lon, lat) => {
    // 自定义投影逻辑
    return { x, y };
  }
});
```

### 9.3 支持自定义渲染
```javascript
// 未来可扩展自定义国家渲染
map.setCountryRenderer('US', (country) => {
  return svg`<path d="..." fill="red" />`;
});
```

---

## 10. 构建与发布

### 10.1 构建流程
```bash
npm run build
```

输出：
```
dist/
├── world-map.js       # UMD 格式（含 sourcemap）
├── world-map.min.js   # UMD 压缩版
└── world-map.mjs      # ES Module 格式
```

### 10.2 Rollup 配置
```javascript
export default [
  {
    input: 'src/world-map.js',
    output: { file: 'dist/world-map.js', format: 'umd', name: 'WorldMap' },
    plugins: [resolve(), commonjs()]
  },
  {
    input: 'src/world-map.js',
    output: { file: 'dist/world-map.min.js', format: 'umd' },
    plugins: [resolve(), commonjs(), terser()]
  },
  {
    input: 'src/world-map.js',
    output: { file: 'dist/world-map.mjs', format: 'es' },
    plugins: [resolve(), commonjs()]
  }
];
```

---

## 11. 使用示例

### 11.1 基础用法
```html
<div id="map"></div>
<script type="module">
  import { WorldMap } from '@holger/world-map';

  const map = new WorldMap({
    container: '#map',
    width: 800,
    height: 500
  });
</script>
```

### 11.2 数据可视化
```javascript
const data = { 'US': 21.4, 'CN': 14.3, 'JP': 5.1 };

// 渐变色：蓝 -> 红
map.setData(data, (normalized) => {
  const r = Math.round(normalized * 255);
  const b = Math.round((1 - normalized) * 255);
  return `rgb(${r}, 50, ${b})`;
});
```

### 11.3 事件交互
```javascript
map.on('countrySelect', (country) => {
  fetch(`/api/country/${country.code}`)
    .then(res => res.json())
    .then(info => showDetails(info));
});

map.on('zoom', ({ scale }) => {
  console.log(`Zoom: ${scale.toFixed(2)}x`);
});
```

---

## 12. 浏览器兼容性

| 浏览器 | 最低版本 | 备注 |
|--------|----------|------|
| Chrome | 60+ | 完全支持 |
| Firefox | 55+ | 完全支持 |
| Safari | 12+ | 完全支持 |
| Edge | 79+ | Chromium 内核 |
| iOS Safari | 12+ | 触摸支持 |
| Android Chrome | 80+ | 触摸支持 |

---

## 13. 许可证

MIT License

---

## 附录 A: 完整国家列表（178 个）

详见 `data/countries.geo.json`

主要国家：中国、美国、俄罗斯、巴西、澳大利亚、印度、德国、法国、英国、日本、加拿大、墨西哥、印度尼西亚、南非、阿根廷、埃及、尼日利亚、肯尼亚、韩国、意大利、西班牙、沙特阿拉伯、土耳其、伊朗、巴基斯坦等。

---

*文档版本：1.0.0*
*最后更新：2026-03-03*
*作者：Holger Hou*
