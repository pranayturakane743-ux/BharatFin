import * as THREE from 'three';

export type GlobeFinishId = 'gold' | 'silver' | 'emerald';

export interface GlobeFinishPalette {
  id: GlobeFinishId;
  label: string;
  shortLabel: string;
  swatch: string;
  swatchGradient: string;
  accentHex: string;
  coreColor: number;
  ringMetal: number;
  secondaryRing: number;
  tertiaryRing: number;
  fresnelColor: number;
  scannerColor: number;
  medallionStroke: string;
  medallionGlow: string;
  medallionText: string;
  landTint: string;
  landStroke: string;
  indiaTint: string;
  gridTint: string;
  oceanTop: string;
  oceanMid: string;
  oceanBottom: string;
  fogColor: number;
}

export const GLOBE_FINISHES: Record<GlobeFinishId, GlobeFinishPalette> = {
  gold: {
    id: 'gold',
    label: 'Imperial Gold',
    shortLabel: 'Gold',
    swatch: '#E6C15A',
    swatchGradient: 'linear-gradient(135deg, #FFF3C4 0%, #E6C15A 50%, #B8860B 100%)',
    accentHex: '#F4CC70',
    coreColor: 0x071226,
    ringMetal: 0xeac568,
    secondaryRing: 0xff9f43,
    tertiaryRing: 0x10b981,
    fresnelColor: 0xf4cc70,
    scannerColor: 0xfde68a,
    medallionStroke: '#F4CC70',
    medallionGlow: 'rgba(244, 204, 112, 0.48)',
    medallionText: '#FFF8DC',
    landTint: '#1D3559',
    landStroke: 'rgba(234, 197, 104, 0.48)',
    indiaTint: '#F59E0B',
    gridTint: 'rgba(234, 197, 104, 0.16)',
    oceanTop: '#0B1C38',
    oceanMid: '#050D1E',
    oceanBottom: '#08162C',
    fogColor: 0x050c19,
  },
  silver: {
    id: 'silver',
    label: 'Sterling Silver',
    shortLabel: 'Silver',
    swatch: '#E2E8F0',
    swatchGradient: 'linear-gradient(135deg, #FFFFFF 0%, #CBD5E1 52%, #64748B 100%)',
    accentHex: '#E2E8F0',
    coreColor: 0x0a101d,
    ringMetal: 0xe8eef5,
    secondaryRing: 0x60a5fa,
    tertiaryRing: 0x94a3b8,
    fresnelColor: 0xdbeafe,
    scannerColor: 0xe2e8f0,
    medallionStroke: '#E2E8F0',
    medallionGlow: 'rgba(226, 232, 240, 0.45)',
    medallionText: '#FFFFFF',
    landTint: '#222F44',
    landStroke: 'rgba(226, 232, 240, 0.45)',
    indiaTint: '#93C5FD',
    gridTint: 'rgba(203, 213, 225, 0.17)',
    oceanTop: '#0E1728',
    oceanMid: '#060A14',
    oceanBottom: '#0B1220',
    fogColor: 0x060912,
  },
  emerald: {
    id: 'emerald',
    label: 'Royal Emerald',
    shortLabel: 'Emerald',
    swatch: '#10B981',
    swatchGradient: 'linear-gradient(135deg, #A7F3D0 0%, #10B981 52%, #047857 100%)',
    accentHex: '#34D399',
    coreColor: 0x041a17,
    ringMetal: 0x34d399,
    secondaryRing: 0xd4af37,
    tertiaryRing: 0x10b981,
    fresnelColor: 0x34d399,
    scannerColor: 0x6ee7b7,
    medallionStroke: '#34D399',
    medallionGlow: 'rgba(52, 211, 153, 0.48)',
    medallionText: '#ECFDF5',
    landTint: '#0F3F36',
    landStroke: 'rgba(52, 211, 153, 0.48)',
    indiaTint: '#10B981',
    gridTint: 'rgba(52, 211, 153, 0.17)',
    oceanTop: '#06241F',
    oceanMid: '#031210',
    oceanBottom: '#051C18',
    fogColor: 0x03110f,
  },
};

export interface CountryHub {
  id: string;
  name: string;
  shortName: string;
  symbol: string;
  currency: string;
  currencyLabel: string;
  featuredCurrency?: boolean;
  lat: number;
  lon: number;
  color: number;
  corridorMetric: string;
  role: string;
}

export const COUNTRY_HUBS: CountryHub[] = [
  {
    id: 'india',
    name: 'India',
    shortName: 'India',
    symbol: '₹',
    currency: 'INR ₹',
    currencyLabel: 'Indian Rupee',
    featuredCurrency: true,
    lat: 20.6,
    lon: 78.9,
    color: 0xff9f43,
    corridorMetric: 'Primary Core · UPI & GIFT IFSC',
    role: 'Central financial intelligence, wealth & instant payment anchor',
  },
  {
    id: 'usa',
    name: 'United States',
    shortName: 'USA',
    symbol: '$',
    currency: 'USD $',
    currencyLabel: 'US Dollar',
    featuredCurrency: true,
    lat: 39.5,
    lon: -98.3,
    color: 0xf4cc70,
    corridorMetric: 'USD–INR Institutional Liquidity',
    role: 'Global equities, treasury benchmarks & cross-border settlements',
  },
  {
    id: 'uae',
    name: 'United Arab Emirates',
    shortName: 'UAE',
    symbol: 'د.إ',
    currency: 'AED د.إ',
    currencyLabel: 'Arab Dirham',
    featuredCurrency: true,
    lat: 24.4,
    lon: 54.4,
    color: 0xff9f43,
    corridorMetric: 'GCC–India Instant Remittance',
    role: 'High-volume Arab wealth inflow & bullion trade corridor',
  },
  {
    id: 'japan',
    name: 'Japan',
    shortName: 'Japan',
    symbol: '¥',
    currency: 'JPY ¥',
    currencyLabel: 'Japanese Yen',
    featuredCurrency: true,
    lat: 36.2,
    lon: 138.2,
    color: 0x34d399,
    corridorMetric: 'Indo-Pacific Bond & Tech Flow',
    role: 'East Asian fixed-income liquidity & trade finance link',
  },
  {
    id: 'germany',
    name: 'Germany',
    shortName: 'Germany',
    symbol: '€',
    currency: 'EUR €',
    currencyLabel: 'German Euro',
    featuredCurrency: true,
    lat: 51.1,
    lon: 10.4,
    color: 0xf4cc70,
    corridorMetric: 'Eurozone Industrial Settlement',
    role: 'Manufacturing trade credit & European treasury routing',
  },
  {
    id: 'uk',
    name: 'United Kingdom',
    shortName: 'UK',
    symbol: '£',
    currency: 'GBP £',
    currencyLabel: 'British Pound',
    lat: 54.0,
    lon: -2.5,
    color: 0xe9c46a,
    corridorMetric: 'London FX & Clearing Bridge',
    role: 'European treasury clearing & sovereign capital markets',
  },
  {
    id: 'singapore',
    name: 'Singapore',
    shortName: 'Singapore',
    symbol: 'S$',
    currency: 'SGD S$',
    currencyLabel: 'Singapore Dollar',
    lat: 1.35,
    lon: 103.82,
    color: 0x10b981,
    corridorMetric: 'GIFT–SGX Capital Bridge',
    role: 'ASEAN institutional wealth & cross-border UPI rail',
  },
  {
    id: 'switzerland',
    name: 'Switzerland',
    shortName: 'Switzerland',
    symbol: 'CHF',
    currency: 'CHF',
    currencyLabel: 'Swiss Franc',
    lat: 46.8,
    lon: 8.2,
    color: 0xe9c46a,
    corridorMetric: 'Private Wealth & Gold Custody',
    role: 'Sovereign reserve analytics & multi-currency risk hedging',
  },
  {
    id: 'saudi',
    name: 'Saudi Arabia',
    shortName: 'Saudi Arabia',
    symbol: '﷼',
    currency: 'SAR ﷼',
    currencyLabel: 'Saudi Riyal',
    featuredCurrency: true,
    lat: 23.9,
    lon: 45.1,
    color: 0xff9f43,
    corridorMetric: 'Arab Energy & Sovereign Wealth Link',
    role: 'Gulf trade settlement & sovereign fund corridor',
  },
  {
    id: 'australia',
    name: 'Australia',
    shortName: 'Australia',
    symbol: 'A$',
    currency: 'AUD A$',
    currencyLabel: 'Australian Dollar',
    lat: -25.3,
    lon: 133.8,
    color: 0x10b981,
    corridorMetric: 'Indo-Pacific Commodity Corridor',
    role: 'Resource trade & superannuation investment linkage',
  },
  {
    id: 'france',
    name: 'France',
    shortName: 'France',
    symbol: '€',
    currency: 'EUR €',
    currencyLabel: 'Euro',
    lat: 46.2,
    lon: 2.2,
    color: 0xe9c46a,
    corridorMetric: 'EU Capital & UPI Europe Link',
    role: 'Continental retail payment & wealth analytics corridor',
  },
  {
    id: 'canada',
    name: 'Canada',
    shortName: 'Canada',
    symbol: 'C$',
    currency: 'CAD C$',
    currencyLabel: 'Canadian Dollar',
    lat: 56.1,
    lon: -106.3,
    color: 0x94a3b8,
    corridorMetric: 'North American Pension & NRI Flow',
    role: 'Long-horizon institutional infrastructure capital',
  },
];

// Clean stylized global landmass silhouettes [lon, lat][]
const LAND_POLYGONS: Array<{ isIndia?: boolean; pts: Array<[number, number]> }> = [
  {
    isIndia: true,
    pts: [
      [68, 24], [70, 29], [74, 34], [78, 35], [81, 31], [88, 28], [95, 28],
      [94, 23], [89, 22], [85, 20], [80, 14], [77, 8], [74, 15], [72, 21], [68, 24],
    ],
  },
  {
    pts: [
      [28, 41], [35, 36], [48, 30], [56, 25], [64, 25], [68, 24], [74, 34], [81, 31],
      [95, 28], [102, 22], [109, 13], [104, 2], [100, 14], [116, 22], [122, 32],
      [130, 42], [142, 52], [160, 62], [172, 66], [130, 72], [85, 73], [55, 68],
      [32, 68], [24, 60], [28, 41],
    ],
  },
  {
    pts: [[130, 31], [136, 34], [141, 38], [144, 44], [140, 43], [135, 36], [130, 31]],
  },
  {
    pts: [[35, 30], [48, 30], [58, 22], [53, 16], [44, 13], [39, 21], [35, 30]],
  },
  {
    pts: [
      [-9, 37], [3, 43], [12, 44], [24, 38], [28, 41], [24, 60], [16, 68],
      [5, 61], [-5, 50], [-9, 43], [-9, 37],
    ],
  },
  {
    pts: [[-6, 50], [2, 51], [0, 58], [-6, 57], [-6, 50]],
  },
  {
    pts: [
      [-17, 15], [-6, 35], [10, 37], [32, 31], [43, 12], [51, 11], [40, -10],
      [33, -26], [20, -35], [13, -18], [9, 4], [-8, 5], [-17, 15],
    ],
  },
  {
    pts: [[114, -22], [129, -14], [142, -12], [153, -26], [148, -38], [134, -34], [115, -34], [114, -22]],
  },
  {
    pts: [[96, 5], [106, -6], [118, -8], [116, -2], [105, -2], [96, 5]],
  },
  {
    pts: [
      [-165, 64], [-135, 69], [-95, 70], [-64, 58], [-55, 47], [-75, 35],
      [-82, 25], [-97, 20], [-105, 19], [-117, 32], [-125, 49], [-145, 60], [-165, 64],
    ],
  },
  {
    pts: [
      [-80, 9], [-62, 10], [-35, -6], [-40, -22], [-58, -38], [-68, -54],
      [-74, -44], [-71, -18], [-81, -4], [-80, 9],
    ],
  },
];

export function latLonToVec3(lat: number, lon: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

function lonLatToCanvas(lon: number, lat: number, w: number, h: number): [number, number] {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return [x, y];
}

export function createGlobeMaps(
  palette: GlobeFinishPalette,
  maxAnisotropy: number
): { albedoMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const width = 2048;
  const height = 1024;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Silky deep holographic ocean depth gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, palette.oceanTop);
  oceanGrad.addColorStop(0.5, palette.oceanMid);
  oceanGrad.addColorStop(1, palette.oceanBottom);
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, width, height);

  // Ultra-fine engraved latitude / longitude graticule
  ctx.strokeStyle = palette.gridTint;
  ctx.lineWidth = 1.0;
  for (let lon = -180; lon <= 180; lon += 15) {
    const [x] = lonLatToCanvas(lon, 0, width, height);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const [, y] = lonLatToCanvas(0, lat, width, height);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Luminous golden/metallic equator hairline
  const [, eqY] = lonLatToCanvas(0, 0, width, height);
  ctx.strokeStyle = palette.landStroke;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, eqY);
  ctx.lineTo(width, eqY);
  ctx.stroke();

  // Render crisp landmasses with metallic edge bevels
  for (const poly of LAND_POLYGONS) {
    ctx.beginPath();
    bCtx.beginPath();
    poly.pts.forEach(([lon, lat], idx) => {
      const [x, y] = lonLatToCanvas(lon, lat, width, height);
      if (idx === 0) {
        ctx.moveTo(x, y);
        bCtx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bCtx.lineTo(x, y);
      }
    });
    ctx.closePath();
    bCtx.closePath();

    if (poly.isIndia) {
      const [ix, iy] = lonLatToCanvas(78.5, 21, width, height);
      const indiaGrad = ctx.createRadialGradient(ix, iy, 8, ix, iy, 120);
      indiaGrad.addColorStop(0, palette.indiaTint);
      indiaGrad.addColorStop(0.65, palette.medallionGlow);
      indiaGrad.addColorStop(1, 'rgba(233, 196, 106, 0.34)');
      ctx.fillStyle = indiaGrad;
      ctx.fill();
      ctx.strokeStyle = palette.medallionText;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      bCtx.fillStyle = '#F2F2F2';
      bCtx.fill();
    } else {
      ctx.fillStyle = palette.landTint;
      ctx.fill();
      ctx.strokeStyle = palette.landStroke;
      ctx.lineWidth = 1.9;
      ctx.stroke();

      bCtx.fillStyle = '#A8A8A8';
      bCtx.fill();
    }
  }

  // Soft glowing holographic halos + engraved country & currency typography on the globe
  for (const hub of COUNTRY_HUBS) {
    const [hx, hy] = lonLatToCanvas(hub.lon, hub.lat, width, height);
    const haloRadius = hub.id === 'india' ? 62 : hub.featuredCurrency ? 42 : 26;
    const glow = ctx.createRadialGradient(hx, hy, 2, hx, hy, haloRadius);
    glow.addColorStop(0, hub.id === 'india' ? 'rgba(255, 215, 110, 0.62)' : palette.medallionGlow);
    glow.addColorStop(1, 'rgba(233, 196, 106, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(hx, hy, haloRadius, 0, Math.PI * 2);
    ctx.fill();

    // Engraved country + currency mark on surface
    ctx.font =
      hub.id === 'india'
        ? '700 22px "Plus Jakarta Sans", sans-serif'
        : hub.featuredCurrency
        ? '700 17px "Plus Jakarta Sans", sans-serif'
        : '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = hub.featuredCurrency ? palette.medallionText : 'rgba(226, 232, 240, 0.72)';
    ctx.fillText(
      `${hub.shortName.toUpperCase()} ${hub.symbol}`,
      hx,
      hy + (hub.id === 'india' ? 14 : 11)
    );
  }

  const albedoMap = new THREE.CanvasTexture(colorCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = Math.min(maxAnisotropy, 8);
  albedoMap.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = Math.min(maxAnisotropy, 8);
  bumpMap.wrapS = THREE.RepeatWrapping;

  return { albedoMap, bumpMap };
}

/**
 * Generates a razor-sharp circular holographic currency medallion texture
 * (₹, $, د.إ, ¥, €, £, ﷼, etc.) with double metallic bezel rings and soft radial glow.
 */
export function createCurrencyMedallionTexture(
  hub: CountryHub,
  palette: GlobeFinishPalette,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Soft outer luminous halo (100% circular, zero box edges)
  const outerGlow = ctx.createRadialGradient(cx, cy, 46, cx, cy, 124);
  outerGlow.addColorStop(0, palette.medallionGlow);
  outerGlow.addColorStop(0.65, 'rgba(15, 23, 42, 0.16)');
  outerGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = outerGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fill();

  // Deep obsidian jewel core disc
  const coreRadius = hub.id === 'india' ? 88 : hub.featuredCurrency ? 82 : 72;
  const discGrad = ctx.createRadialGradient(cx - 18, cy - 22, 8, cx, cy, coreRadius);
  discGrad.addColorStop(0, 'rgba(24, 44, 78, 0.96)');
  discGrad.addColorStop(0.7, 'rgba(7, 16, 34, 0.96)');
  discGrad.addColorStop(1, 'rgba(4, 10, 22, 0.98)');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
  ctx.fill();

  // Outer brushed metallic bezel ring
  ctx.strokeStyle = hub.id === 'india' ? '#FFAE42' : palette.medallionStroke;
  ctx.lineWidth = hub.featuredCurrency ? 7 : 5;
  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Inner engraved concentric hairline ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, coreRadius - 11, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp glowing currency glyph (₹, $, د.إ, ¥, €)
  const isLongGlyph = hub.symbol.length >= 3;
  const fontSize = hub.id === 'india' ? 86 : isLongGlyph ? 54 : hub.featuredCurrency ? 78 : 64;
  ctx.save();
  ctx.shadowColor = palette.medallionStroke;
  ctx.shadowBlur = 16;
  ctx.fillStyle = palette.medallionText;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hub.symbol, cx, cy - 10);
  ctx.restore();

  // Subtle sovereign country micro-caption at bottom of medallion
  ctx.fillStyle = palette.medallionStroke;
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hub.shortName.toUpperCase().slice(0, 9), cx, cy + coreRadius * 0.56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  return tex;
}

/**
 * Generates a pure circular radial bokeh glow texture so ambient space stars are
 * smooth round pinpoints of light (never square points).
 */
export function createSoftGlowDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.32, 'rgba(255, 244, 214, 0.72)');
  grad.addColorStop(0.68, 'rgba(233, 196, 106, 0.16)');
  grad.addColorStop(1, 'rgba(233, 196, 106, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(233, 196, 106, 0.3)');
  grad.addColorStop(0.35, 'rgba(6, 14, 28, 0.54)');
  grad.addColorStop(0.72, 'rgba(6, 14, 28, 0.14)');
  grad.addColorStop(1, 'rgba(6, 14, 28, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFresnelAtmosphereMaterial(colorHex: number, power = 3.2, intensity = 0.85): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uPower: { value: power },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), uPower);
        gl_FragColor = vec4(uColor, fresnel * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Generates an ornate 512x512 haute-horlogerie / minted sovereign coin face texture
 * with guilloché radial waves, concentric beveled borders, and an embossed currency glyph.
 */
export function createLuxuryCoinFaceTexture(
  symbol: string,
  code: string,
  palette: GlobeFinishPalette,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Rich brushed-metal radial coin face gradient
  const faceGrad = ctx.createRadialGradient(cx - 56, cy - 64, 24, cx, cy, 248);
  faceGrad.addColorStop(0, '#1B345E');
  faceGrad.addColorStop(0.58, '#0A172E');
  faceGrad.addColorStop(0.88, '#060E1F');
  faceGrad.addColorStop(1, palette.medallionStroke);
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fill();

  // Subtle guilloché concentric wave rings
  ctx.strokeStyle = palette.gridTint;
  ctx.lineWidth = 1.5;
  for (let r = 68; r <= 206; r += 16) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fine watchmaker radial chapter ticks around outer bezel
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const isMajor = i % 5 === 0;
    const r1 = isMajor ? 204 : 214;
    const r2 = 228;
    ctx.strokeStyle = isMajor ? palette.medallionStroke : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }

  // Double engraved metallic inner & outer borders
  ctx.strokeStyle = palette.medallionStroke;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 238, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 194, 0, Math.PI * 2);
  ctx.stroke();

  // Soft interior glow behind currency symbol
  const centerGlow = ctx.createRadialGradient(cx, cy - 10, 12, cx, cy - 10, 150);
  centerGlow.addColorStop(0, palette.medallionGlow);
  centerGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = centerGlow;
  ctx.beginPath();
  ctx.arc(cx, cy - 10, 150, 0, Math.PI * 2);
  ctx.fill();

  // Embossed glowing currency glyph
  const fontSize = symbol.length >= 3 ? 116 : 168;
  ctx.save();
  ctx.shadowColor = palette.medallionStroke;
  ctx.shadowBlur = 24;
  ctx.fillStyle = palette.medallionText;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, cx, cy - 14);
  ctx.restore();

  // Engraved currency code caption along lower arc
  ctx.fillStyle = palette.medallionStroke;
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code.toUpperCase(), cx, cy + 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  return tex;
}

/**
 * Generates a circular 1024x1024 engraved sovereign observatory compass dial
 * with delicate radial degree marks, concentric filigree rings, and global currency crests.
 */
export function createCelestialCompassTexture(
  palette: GlobeFinishPalette,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Delicate translucent annular sheen (100% circular, zero corners)
  const ringGlow = ctx.createRadialGradient(cx, cy, 270, cx, cy, 504);
  ringGlow.addColorStop(0, 'rgba(255,255,255,0)');
  ringGlow.addColorStop(0.28, palette.gridTint);
  ringGlow.addColorStop(0.7, palette.medallionGlow.replace(/[\d.]+\)$/, '0.16)'));
  ringGlow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = ringGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, 504, 0, Math.PI * 2);
  ctx.fill();

  // Concentric hairline observatory orbits
  const radii = [295, 342, 418, 466, 492];
  radii.forEach((r, idx) => {
    ctx.strokeStyle = idx === 2 || idx === 4 ? palette.medallionStroke : palette.landStroke;
    ctx.lineWidth = idx === 4 ? 2.4 : 1.3;
    ctx.globalAlpha = idx === 4 ? 0.72 : 0.42;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  // Fine 144-division horological degree ticks
  for (let i = 0; i < 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    const isMajor = i % 12 === 0;
    const isMid = i % 6 === 0;
    const rStart = isMajor ? 430 : isMid ? 444 : 454;
    const rEnd = 466;
    ctx.strokeStyle = isMajor ? palette.medallionStroke : palette.landStroke;
    ctx.lineWidth = isMajor ? 2.6 : 1.2;
    ctx.globalAlpha = isMajor ? 0.85 : 0.36;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * rStart, cy + Math.sin(a) * rStart);
    ctx.lineTo(cx + Math.cos(a) * rEnd, cy + Math.sin(a) * rEnd);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Engraved radial degree markers & global currency crests around the compass ring
  const dialMarks = [
    '₹  INR',
    '45° E',
    'د.إ  AED',
    '135° E',
    '¥  JPY',
    '225° W',
    '$  USD',
    '€  EUR',
  ];
  dialMarks.forEach((label, idx) => {
    const a = (idx / dialMarks.length) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 380, cy + Math.sin(a) * 380);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = idx % 2 === 0 || idx === 7 ? palette.medallionText : palette.medallionStroke;
    ctx.globalAlpha = idx % 2 === 0 || idx === 7 ? 0.82 : 0.52;
    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  return tex;
}

/**
 * Pure radial atmospheric aurora glow sprite for subtle cinematic warmth in the wide periphery.
 */
export function createSoftAuroraTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  grad.addColorStop(0.4, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.03)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

