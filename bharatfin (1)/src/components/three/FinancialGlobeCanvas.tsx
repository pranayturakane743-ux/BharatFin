import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Globe,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radar,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  COUNTRY_HUBS,
  GLOBE_FINISHES,
  createCelestialCompassTexture,
  createContactShadowTexture,
  createCurrencyMedallionTexture,
  createFresnelAtmosphereMaterial,
  createGlobeMaps,
  createLuxuryCoinFaceTexture,
  createSoftAuroraTexture,
  createSoftGlowDotTexture,
  latLonToVec3,
  type CountryHub,
  type GlobeFinishId,
} from './globeAssets';

export interface FinancialGlobeCanvasProps {
  variant?: 'hero' | 'ambient';
  className?: string;
}

type HologramMode = 'flow' | 'radar' | 'focus';

const GLOBE_RADIUS = 1.68;
const DEFAULT_CAM_DISTANCE = 6.25;
const FOCUS_CAM_DISTANCE = 4.42;
const MIN_CAM_DISTANCE = 3.45;
const MAX_CAM_DISTANCE = 8.4;

// Global cross-border corridors anchored around India + key international bridges
const CORRIDOR_PAIRS: Array<[string, string]> = [
  ['india', 'usa'],
  ['india', 'uae'],
  ['india', 'japan'],
  ['india', 'germany'],
  ['india', 'uk'],
  ['india', 'singapore'],
  ['india', 'switzerland'],
  ['india', 'saudi'],
  ['india', 'australia'],
  ['india', 'france'],
  ['india', 'canada'],
  ['uae', 'germany'],
  ['uae', 'uk'],
  ['singapore', 'japan'],
  ['usa', 'uk'],
  ['germany', 'japan'],
];

const DOCK_COUNTRY_IDS = [
  'india',
  'usa',
  'uae',
  'japan',
  'germany',
  'uk',
  'singapore',
  'switzerland',
  'saudi',
];

const TOUR_COUNTRY_IDS = ['india', 'uae', 'germany', 'usa', 'japan', 'singapore', 'uk', 'switzerland'];

// Pre-allocated math scratch objects (zero per-frame GC pressure)
const TMP_VEC_A = new THREE.Vector3();
const TMP_VEC_B = new THREE.Vector3();
const TMP_MID = new THREE.Vector3();
const TMP_NORMAL = new THREE.Vector3();
const TMP_WORLD_HUB = new THREE.Vector3();
const TMP_CAM_DIR = new THREE.Vector3();
const TMP_CAM_GOAL = new THREE.Vector3();
const TMP_LOCAL_HIT = new THREE.Vector3();
const TMP_UP = new THREE.Vector3(0, 1, 0);
const TMP_Z_AXIS = new THREE.Vector3(0, 0, 1);
const TMP_POINTER = new THREE.Vector2();

interface CorridorRuntime {
  fromId: string;
  toId: string;
  isIndiaCorridor: boolean;
  curve: THREE.QuadraticBezierCurve3;
  tubeMat: THREE.MeshStandardMaterial;
  leadPearl: THREE.Mesh;
  trailPearl: THREE.Mesh;
  speed: number;
  offset: number;
}

interface CountryBeaconRuntime {
  hub: CountryHub;
  group: THREE.Group;
  localPos: THREE.Vector3;
  baseRingMat: THREE.MeshStandardMaterial;
  spireMat: THREE.MeshBasicMaterial;
  crownMesh: THREE.Mesh;
  crownMat: THREE.MeshStandardMaterial;
  medallionSprite: THREE.Sprite;
  medallionMat: THREE.SpriteMaterial;
  medallionTex: THREE.CanvasTexture;
  hitProxy: THREE.Mesh;
}

interface SurfaceRippleRuntime {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  duration: number;
}

interface OrbitPearlRuntime {
  mesh: THREE.Mesh;
  ringIndex: 0 | 1;
  radius: number;
  angle: number;
  speed: number;
}

interface FloatingCoinRuntime {
  countryId: string;
  symbol: string;
  code: string;
  anchorGroup: THREE.Group;
  coinBody: THREE.Group;
  innerGyro: THREE.Mesh;
  outerGyro: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  faceTex: THREE.CanvasTexture;
  orbitRadius: number;
  baseAngle: number;
  baseY: number;
  orbitSpeed: number;
  bobPhase: number;
  bobAmp: number;
}

interface SilkRibbonRuntime {
  curve: THREE.CatmullRomCurve3;
  pearl: THREE.Mesh;
  speed: number;
  offset: number;
}

interface JewelryPendulumRuntime {
  group: THREE.Group;
  ring: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
}

interface CameraGlideState {
  active: boolean;
  startTime: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
}

export const FinancialGlobeCanvas: React.FC<FinancialGlobeCanvasProps> = ({
  variant = 'hero',
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [selectedCountry, setSelectedCountry] = useState<CountryHub>(COUNTRY_HUBS[0]);
  const [hoveredCountry, setHoveredCountry] = useState<CountryHub | null>(null);
  const [mode, setMode] = useState<HologramMode>('flow');
  const [finish, setFinish] = useState<GlobeFinishId>('gold');
  const [autoTour, setAutoTour] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(true);
  const [webglReady, setWebglReady] = useState(true);

  const modeRef = useRef<HologramMode>('flow');
  const finishRef = useRef<GlobeFinishId>('gold');
  const selectedIdRef = useRef<string>(COUNTRY_HUBS[0].id);
  const hoveredIdRef = useRef<string | null>(null);
  const autoTourRef = useRef<boolean>(false);
  const fullscreenRef = useRef<boolean>(false);

  const actionsRef = useRef<{
    focusCountry: (countryId: string, customDistance?: number, withRipple?: boolean) => void;
    zoomBy: (delta: number) => void;
    setZoomEnabled: (enabled: boolean) => void;
    resetView: () => void;
    applyFinish: (id: GlobeFinishId) => void;
  } | null>(null);

  useEffect(() => {
    modeRef.current = mode;
    if (mode === 'focus') {
      actionsRef.current?.focusCountry(selectedIdRef.current, FOCUS_CAM_DISTANCE, true);
    } else if (mode === 'radar') {
      actionsRef.current?.focusCountry(selectedIdRef.current, DEFAULT_CAM_DISTANCE, true);
    } else {
      actionsRef.current?.focusCountry(selectedIdRef.current, DEFAULT_CAM_DISTANCE, false);
    }
  }, [mode]);

  useEffect(() => {
    finishRef.current = finish;
    actionsRef.current?.applyFinish(finish);
  }, [finish]);

  useEffect(() => {
    autoTourRef.current = autoTour;
  }, [autoTour]);

  // Manage fullscreen body scroll lock, Escape key exit, and scroll-wheel zoom
  useEffect(() => {
    fullscreenRef.current = isFullscreen;
    actionsRef.current?.setZoomEnabled(isFullscreen);
    if (!isFullscreen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const handleSelectCountry = useCallback((countryId: string) => {
    const found = COUNTRY_HUBS.find((c) => c.id === countryId);
    if (!found) return;
    selectedIdRef.current = found.id;
    setSelectedCountry(found);
    setAutoTour(false);
    const targetDist = modeRef.current === 'focus' ? FOCUS_CAM_DISTANCE : DEFAULT_CAM_DISTANCE;
    actionsRef.current?.focusCountry(found.id, targetDist, true);
  }, []);

  const handleResetView = useCallback(() => {
    setAutoTour(false);
    setMode('flow');
    selectedIdRef.current = COUNTRY_HUBS[0].id;
    setSelectedCountry(COUNTRY_HUBS[0]);
    actionsRef.current?.resetView();
  }, []);

  // Gentle auto-tour cycling across global sovereign currencies (cancels immediately on drag)
  useEffect(() => {
    if (!autoTour || variant !== 'hero') return;
    let idx = TOUR_COUNTRY_IDS.indexOf(selectedIdRef.current);
    if (idx < 0) idx = 0;

    const stepTour = () => {
      idx = (idx + 1) % TOUR_COUNTRY_IDS.length;
      const nextId = TOUR_COUNTRY_IDS[idx];
      const found = COUNTRY_HUBS.find((c) => c.id === nextId);
      if (!found) return;
      selectedIdRef.current = found.id;
      setSelectedCountry(found);
      const targetDist = modeRef.current === 'focus' ? FOCUS_CAM_DISTANCE : DEFAULT_CAM_DISTANCE;
      actionsRef.current?.focusCountry(found.id, targetDist, true);
    };

    const timer = window.setInterval(stepTour, 4000);
    return () => window.clearInterval(timer);
  }, [autoTour, variant]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen/i.test(rendererName);
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // High-contrast studio PMREM reflections on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(variant === 'hero' ? 38 : 42, width / height, 0.1, 80);

    // Three-point luxury jewelry studio lighting
    const hemiLight = new THREE.HemisphereLight(0xf1f5ff, 0x0b162a, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4dc, 2.6);
    keyLight.position.set(5.4, 5.0, 5.4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfbbf24, 1.55);
    rimLight.position.set(-5.8, 2.2, -4.6);
    scene.add(rimLight);

    const accentFill = new THREE.PointLight(0x10b981, 1.65, 18, 1.4);
    accentFill.position.set(-3.5, -2.5, 3.8);
    scene.add(accentFill);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const rectLight = new THREE.RectAreaLight(0xfff6e5, 3.2, 5.6, 2.8);
      rectLight.position.set(2.5, 4.6, 3.4);
      rectLight.lookAt(0, 0, 0);
      scene.add(rectLight);
    }

    // OrbitControls — wheel zoom enabled automatically in fullscreen, button zoom always available
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.enablePan = false;
    controls.enableZoom = fullscreenRef.current;
    controls.minDistance = MIN_CAM_DISTANCE;
    controls.maxDistance = MAX_CAM_DISTANCE;
    controls.rotateSpeed = 0.65;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.maxPolarAngle = Math.PI * 0.86;
    controls.target.set(0, 0.04, 0);

    const disposables: Array<{ dispose: () => void }> = [envRT];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const initialPalette = GLOBE_FINISHES[finishRef.current];

    // Subtle deep-space circular starfield (pure radial glow sprites — ZERO square pixels)
    const starGlowTex = track(createSoftGlowDotTexture());
    const starCount = variant === 'hero' ? 160 : 80;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 9.5 + Math.random() * 8.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = track(
      new THREE.PointsMaterial({
        map: starGlowTex,
        color: initialPalette.fresnelColor,
        size: 0.14,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      })
    );
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    // Root sculptural assembly
    const rootGroup = new THREE.Group();
    rootGroup.position.set(0, 0.08, 0);
    scene.add(rootGroup);

    // Rotating globe assembly (Earth + beacons + currency medallions + corridors + surface ripples)
    const globeAssembly = new THREE.Group();
    rootGroup.add(globeAssembly);

    // 1. 2048px Holographic Crystal Globe Core
    const maps = createGlobeMaps(initialPalette, maxAnisotropy);
    let currentAlbedoMap = maps.albedoMap;
    let currentBumpMap = maps.bumpMap;

    const globeGeo = track(new THREE.SphereGeometry(GLOBE_RADIUS, 64, 64));
    const globeMat = track(
      new THREE.MeshPhysicalMaterial({
        map: currentAlbedoMap,
        bumpMap: currentBumpMap,
        bumpScale: 0.034,
        metalness: 0.24,
        roughness: 0.26,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        envMapIntensity: 1.45,
      })
    );
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    globeMesh.userData = { isGlobeSurface: true };
    globeMesh.layers.enable(1);
    globeAssembly.add(globeMesh);

    // 2. Dual-Layer Holographic Fresnel Corona
    const innerAtmoGeo = track(new THREE.SphereGeometry(GLOBE_RADIUS * 1.022, 48, 48));
    const innerAtmoMat = track(createFresnelAtmosphereMaterial(initialPalette.fresnelColor, 3.6, 0.82));
    globeAssembly.add(new THREE.Mesh(innerAtmoGeo, innerAtmoMat));

    const outerAtmoGeo = track(new THREE.SphereGeometry(GLOBE_RADIUS * 1.085, 48, 48));
    const outerAtmoMat = track(createFresnelAtmosphereMaterial(initialPalette.fresnelColor, 2.4, 0.36));
    globeAssembly.add(new THREE.Mesh(outerAtmoGeo, outerAtmoMat));

    // 3. Holographic Latitude Scanner Ring (sweeps pole-to-pole in Radar Scan mode)
    const scannerGroup = new THREE.Group();
    rootGroup.add(scannerGroup);

    const scannerCoreGeo = track(new THREE.TorusGeometry(1.0, 0.011, 16, 128));
    const scannerCoreMat = track(
      new THREE.MeshBasicMaterial({
        color: initialPalette.scannerColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const scannerCoreRing = new THREE.Mesh(scannerCoreGeo, scannerCoreMat);
    scannerCoreRing.rotation.x = Math.PI / 2;
    scannerGroup.add(scannerCoreRing);

    const scannerGlowGeo = track(new THREE.TorusGeometry(1.0, 0.04, 16, 128));
    const scannerGlowMat = track(
      new THREE.MeshBasicMaterial({
        color: initialPalette.fresnelColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const scannerGlowRing = new THREE.Mesh(scannerGlowGeo, scannerGlowMat);
    scannerGlowRing.rotation.x = Math.PI / 2;
    scannerGroup.add(scannerGlowRing);

    // 4. Precision Anisotropic Brushed-Metal Astrolabe Halo (smooth tori only — ZERO squares)
    const astrolabeGroup = new THREE.Group();
    rootGroup.add(astrolabeGroup);

    const primaryRingGeo = track(new THREE.TorusGeometry(2.26, 0.02, 24, 160));
    const primaryRingMat = track(
      new THREE.MeshPhysicalMaterial({
        color: initialPalette.ringMetal,
        metalness: 0.96,
        roughness: 0.16,
        anisotropy: 0.8,
        clearcoat: 0.8,
        clearcoatRoughness: 0.1,
        envMapIntensity: 1.75,
      })
    );
    const primaryRingGroup = new THREE.Group();
    primaryRingGroup.rotation.set(Math.PI * 0.43, 0.12, 0.18);
    primaryRingGroup.add(new THREE.Mesh(primaryRingGeo, primaryRingMat));
    astrolabeGroup.add(primaryRingGroup);

    const secondaryRingGeo = track(new THREE.TorusGeometry(2.12, 0.0095, 20, 160));
    const secondaryRingMat = track(
      new THREE.MeshPhysicalMaterial({
        color: initialPalette.secondaryRing,
        emissive: initialPalette.secondaryRing,
        emissiveIntensity: 0.38,
        metalness: 0.92,
        roughness: 0.2,
        transparent: true,
        opacity: 0.88,
      })
    );
    const secondaryRingGroup = new THREE.Group();
    secondaryRingGroup.rotation.set(-Math.PI * 0.36, 0.24, -0.32);
    secondaryRingGroup.add(new THREE.Mesh(secondaryRingGeo, secondaryRingMat));
    astrolabeGroup.add(secondaryRingGroup);

    const innerMeridianGeo = track(new THREE.TorusGeometry(1.96, 0.0055, 16, 128));
    const innerMeridianMat = track(
      new THREE.MeshStandardMaterial({
        color: initialPalette.tertiaryRing,
        emissive: initialPalette.tertiaryRing,
        emissiveIntensity: 0.48,
        metalness: 0.88,
        roughness: 0.22,
        transparent: true,
        opacity: 0.56,
      })
    );
    const innerMeridianRing = new THREE.Mesh(innerMeridianGeo, innerMeridianMat);
    innerMeridianRing.rotation.set(Math.PI * 0.5, 0, 0.06);
    astrolabeGroup.add(innerMeridianRing);

    // 5. Smooth Spherical Silk-Orbit Pearls riding along the astrolabe tracks
    const orbitPearls: OrbitPearlRuntime[] = [];
    const orbitPearlGeo = track(new THREE.SphereGeometry(0.02, 14, 14));
    const orbitPearlMatPrimary = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: initialPalette.ringMetal,
        emissiveIntensity: 1.65,
        metalness: 0.4,
        roughness: 0.14,
      })
    );
    const orbitPearlMatAccent = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: initialPalette.secondaryRing,
        emissiveIntensity: 1.7,
        metalness: 0.3,
        roughness: 0.14,
      })
    );

    const pearlCount = variant === 'hero' ? 16 : 8;
    for (let i = 0; i < pearlCount; i++) {
      const ringIndex: 0 | 1 = i % 2 === 0 ? 0 : 1;
      const radius = ringIndex === 0 ? 2.26 : 2.12;
      const mesh = new THREE.Mesh(orbitPearlGeo, ringIndex === 0 ? orbitPearlMatPrimary : orbitPearlMatAccent);
      mesh.scale.setScalar(i % 3 === 0 ? 1.25 : 0.85);
      if (ringIndex === 0) {
        primaryRingGroup.add(mesh);
      } else {
        secondaryRingGroup.add(mesh);
      }
      orbitPearls.push({
        mesh,
        ringIndex,
        radius,
        angle: (i / pearlCount) * Math.PI * 2,
        speed: ringIndex === 0 ? 0.23 : -0.29,
      });
    }

    // 6. Grounded Luxury Pedestal Shadow & Double Hairline Halo
    const contactShadowTex = track(createContactShadowTexture());
    const shadowGeo = track(new THREE.PlaneGeometry(4.8, 4.8));
    const shadowMat = track(
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.74,
        depthWrite: false,
      })
    );
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.14;
    rootGroup.add(shadowPlane);

    const pedestalRingGeo = track(new THREE.TorusGeometry(1.56, 0.0065, 16, 128));
    const pedestalRingMat = track(
      new THREE.MeshStandardMaterial({
        color: initialPalette.ringMetal,
        emissive: initialPalette.ringMetal,
        emissiveIntensity: 0.3,
        metalness: 0.95,
        roughness: 0.2,
        transparent: true,
        opacity: 0.48,
      })
    );
    const pedestalRing = new THREE.Mesh(pedestalRingGeo, pedestalRingMat);
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = -2.12;
    rootGroup.add(pedestalRing);

    const outerPedestalGeo = track(new THREE.TorusGeometry(1.88, 0.0035, 12, 128));
    const outerPedestalRing = new THREE.Mesh(outerPedestalGeo, pedestalRingMat);
    outerPedestalRing.rotation.x = Math.PI / 2;
    outerPedestalRing.position.y = -2.13;
    rootGroup.add(outerPedestalRing);

    // 6B. Panoramic Luxury Surroundings (Zero squares/cubes — sculpted curved horological & jewelry pieces)
    const luxurySurroundGroup = new THREE.Group();
    rootGroup.add(luxurySurroundGroup);

    // 6B-1. Engraved Circular Observatory Compass Dial floating beneath the globe
    let currentCompassTex = createCelestialCompassTexture(initialPalette, maxAnisotropy);
    const compassGeo = track(new THREE.PlaneGeometry(7.2, 7.2));
    const compassMat = track(
      new THREE.MeshBasicMaterial({
        map: currentCompassTex,
        transparent: true,
        opacity: variant === 'hero' ? 0.88 : 0.4,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const compassDialMesh = new THREE.Mesh(compassGeo, compassMat);
    compassDialMesh.rotation.x = -Math.PI / 2;
    compassDialMesh.position.y = -2.06;
    luxurySurroundGroup.add(compassDialMesh);

    // 6B-2. Sculpted Outer Crescent Observatory Arches with Hand-Turned Teardrop Finials
    const crescentGroup = new THREE.Group();
    luxurySurroundGroup.add(crescentGroup);

    const crescentArcGeo = track(new THREE.TorusGeometry(2.74, 0.011, 18, 96, Math.PI * 0.46));
    const crescentMat = track(
      new THREE.MeshPhysicalMaterial({
        color: initialPalette.ringMetal,
        emissive: initialPalette.ringMetal,
        emissiveIntensity: 0.25,
        metalness: 0.96,
        roughness: 0.16,
        anisotropy: 0.8,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.86,
      })
    );
    const fineCrescentGeo = track(new THREE.TorusGeometry(2.86, 0.0045, 14, 96, Math.PI * 0.36));
    const fineCrescentMat = track(
      new THREE.MeshStandardMaterial({
        color: initialPalette.secondaryRing,
        emissive: initialPalette.secondaryRing,
        emissiveIntensity: 0.52,
        metalness: 0.9,
        roughness: 0.2,
        transparent: true,
        opacity: 0.65,
      })
    );

    // Smooth hand-turned teardrop lathe profile (100% curved, zero sharp corners)
    const teardropPoints = [
      new THREE.Vector2(0.0, -0.09),
      new THREE.Vector2(0.022, -0.055),
      new THREE.Vector2(0.044, -0.01),
      new THREE.Vector2(0.036, 0.042),
      new THREE.Vector2(0.015, 0.085),
      new THREE.Vector2(0.0, 0.115),
    ];
    const teardropGeo = track(new THREE.LatheGeometry(teardropPoints, 28));
    const jewelMetalMat = track(
      new THREE.MeshPhysicalMaterial({
        color: initialPalette.ringMetal,
        emissive: initialPalette.ringMetal,
        emissiveIntensity: 0.32,
        metalness: 0.96,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.8,
      })
    );
    const jewelGlowMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: initialPalette.fresnelColor,
        emissiveIntensity: 1.5,
        metalness: 0.25,
        roughness: 0.12,
      })
    );
    const finialPearlGeo = track(new THREE.SphereGeometry(0.032, 16, 16));

    if (variant === 'hero') {
      const arcConfigs = [
        { rotX: 0.28, rotY: -0.35, rotZ: -0.72 },
        { rotX: -0.26, rotY: Math.PI - 0.35, rotZ: -0.72 },
      ];
      for (const cfg of arcConfigs) {
        const holder = new THREE.Group();
        holder.rotation.set(cfg.rotX, cfg.rotY, cfg.rotZ);
        holder.add(new THREE.Mesh(crescentArcGeo, crescentMat));

        const outerArc = new THREE.Mesh(fineCrescentGeo, fineCrescentMat);
        outerArc.rotation.z = Math.PI * 0.05;
        holder.add(outerArc);

        // Smooth crystal pearl + turned finial at both ends of each crescent arc
        for (const endAngle of [0, Math.PI * 0.46]) {
          const tip = new THREE.Mesh(finialPearlGeo, jewelGlowMat);
          tip.position.set(Math.cos(endAngle) * 2.74, Math.sin(endAngle) * 2.74, 0);
          holder.add(tip);
        }
        crescentGroup.add(holder);
      }
    }

    // 6B-3. Six Floating Sculpted 3D Minted Sovereign Currency Coins (₹, $, د.إ, ¥, €, £)
    const floatingCoins: FloatingCoinRuntime[] = [];
    const coinRimMat = track(
      new THREE.MeshPhysicalMaterial({
        color: initialPalette.ringMetal,
        emissive: initialPalette.ringMetal,
        emissiveIntensity: 0.22,
        metalness: 0.97,
        roughness: 0.15,
        anisotropy: 0.85,
        clearcoat: 0.85,
        envMapIntensity: 1.8,
      })
    );
    const coinGyroMat = track(
      new THREE.MeshStandardMaterial({
        color: initialPalette.ringMetal,
        emissive: initialPalette.fresnelColor,
        emissiveIntensity: 0.55,
        metalness: 0.92,
        roughness: 0.18,
        transparent: true,
        opacity: 0.78,
      })
    );
    const coinOuterGyroMat = track(
      new THREE.MeshBasicMaterial({
        color: initialPalette.scannerColor,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const coinCylinderGeo = track(new THREE.CylinderGeometry(0.285, 0.285, 0.044, 48));
    coinCylinderGeo.rotateX(Math.PI / 2); // Align disc faces along ±Z
    const coinFaceGeo = track(new THREE.CircleGeometry(0.278, 48));
    const coinInnerGyroGeo = track(new THREE.TorusGeometry(0.345, 0.0075, 16, 56));
    const coinOuterGyroGeo = track(new THREE.TorusGeometry(0.415, 0.0035, 12, 56));
    const coinHitGeo = track(new THREE.SphereGeometry(0.42, 12, 12));
    const coinHitMat = track(new THREE.MeshBasicMaterial({ visible: false }));

    const raycastTargets: THREE.Object3D[] = [globeMesh];

    if (variant === 'hero') {
      const sovereignCoinsSpec = [
        { countryId: 'india', symbol: '₹', code: 'INR', orbitRadius: 2.95, baseAngle: 0.28, baseY: 0.56, speed: 0.045 },
        { countryId: 'usa', symbol: '$', code: 'USD', orbitRadius: 3.32, baseAngle: 1.32, baseY: -0.38, speed: 0.038 },
        { countryId: 'uae', symbol: 'د.إ', code: 'AED', orbitRadius: 3.05, baseAngle: 2.38, baseY: 0.68, speed: 0.042 },
        { countryId: 'japan', symbol: '¥', code: 'JPY', orbitRadius: 3.38, baseAngle: 3.44, baseY: -0.48, speed: 0.04 },
        { countryId: 'germany', symbol: '€', code: 'EUR', orbitRadius: 3.12, baseAngle: 4.48, baseY: 0.46, speed: 0.044 },
        { countryId: 'uk', symbol: '£', code: 'GBP', orbitRadius: 3.42, baseAngle: 5.52, baseY: -0.28, speed: 0.036 },
      ];

      sovereignCoinsSpec.forEach((spec, idx) => {
        const anchorGroup = new THREE.Group();
        const coinBody = new THREE.Group();
        anchorGroup.add(coinBody);

        const rimMesh = new THREE.Mesh(coinCylinderGeo, coinRimMat);
        coinBody.add(rimMesh);

        const faceTex = createLuxuryCoinFaceTexture(spec.symbol, spec.code, initialPalette, maxAnisotropy);
        const faceMat = track(
          new THREE.MeshStandardMaterial({
            map: faceTex,
            metalness: 0.55,
            roughness: 0.24,
            emissive: initialPalette.fresnelColor,
            emissiveIntensity: 0.14,
          })
        );

        const frontFace = new THREE.Mesh(coinFaceGeo, faceMat);
        frontFace.position.z = 0.0235;
        coinBody.add(frontFace);

        const backFace = new THREE.Mesh(coinFaceGeo, faceMat);
        backFace.rotation.y = Math.PI;
        backFace.position.z = -0.0235;
        coinBody.add(backFace);

        const innerGyro = new THREE.Mesh(coinInnerGyroGeo, coinGyroMat);
        innerGyro.rotation.set(0.45, 0.22, 0);
        anchorGroup.add(innerGyro);

        const outerGyro = new THREE.Mesh(coinOuterGyroGeo, coinOuterGyroMat);
        outerGyro.rotation.set(-0.52, 0.6, 0.2);
        anchorGroup.add(outerGyro);

        const hitMesh = new THREE.Mesh(coinHitGeo, coinHitMat);
        hitMesh.layers.set(1);
        hitMesh.userData = { countryId: spec.countryId };
        anchorGroup.add(hitMesh);
        raycastTargets.push(hitMesh);

        luxurySurroundGroup.add(anchorGroup);
        floatingCoins.push({
          countryId: spec.countryId,
          symbol: spec.symbol,
          code: spec.code,
          anchorGroup,
          coinBody,
          innerGyro,
          outerGyro,
          faceMat,
          faceTex,
          orbitRadius: spec.orbitRadius,
          baseAngle: spec.baseAngle,
          baseY: spec.baseY,
          orbitSpeed: spec.speed,
          bobPhase: idx * 1.15,
          bobAmp: 0.14 + (idx % 3) * 0.03,
        });
      });
    }

    // 6B-4. Six Sweeping Silk-Ribbon Energy Streams curving gracefully through surrounding space
    const silkRibbons: SilkRibbonRuntime[] = [];
    const silkRibbonMatPrimary = track(
      new THREE.MeshBasicMaterial({
        color: initialPalette.fresnelColor,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const silkRibbonMatSecondary = track(
      new THREE.MeshBasicMaterial({
        color: initialPalette.secondaryRing,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const silkPearlGeo = track(new THREE.SphereGeometry(0.028, 14, 14));

    if (variant === 'hero') {
      for (let i = 0; i < 6; i++) {
        const baseA = (i / 6) * Math.PI * 2;
        const rInner = 2.62 + (i % 2) * 0.28;
        const rOuter = 3.78 + (i % 3) * 0.24;
        const yDir = i % 2 === 0 ? 1 : -1;
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= 6; s++) {
          const f = s / 6;
          const a = baseA + f * Math.PI * 1.18;
          const rad = THREE.MathUtils.lerp(rInner, rOuter, Math.sin(f * Math.PI));
          const y = Math.sin(f * Math.PI * 1.6 + i) * 1.12 * yDir;
          pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const tubeGeo = track(new THREE.TubeGeometry(curve, 64, 0.0055, 8, false));
        const mat = i % 2 === 0 ? silkRibbonMatPrimary : silkRibbonMatSecondary;
        luxurySurroundGroup.add(new THREE.Mesh(tubeGeo, mat));

        const pearl = new THREE.Mesh(silkPearlGeo, jewelGlowMat);
        luxurySurroundGroup.add(pearl);
        silkRibbons.push({
          curve,
          pearl,
          speed: 0.095 + (i % 3) * 0.022,
          offset: (i * 0.19) % 1,
        });
      }
    }

    // 6B-5. Eight Floating Turned Crystal-and-Metal Jewelry Teardrop Satellites (100% curved silhouettes)
    const jewelryPendulums: JewelryPendulumRuntime[] = [];
    const pendulumRingGeo = track(new THREE.TorusGeometry(0.115, 0.0045, 14, 42));
    if (variant === 'hero') {
      const pendulumCoords: Array<[number, number, number]> = [
        [-3.25, 1.15, -0.55],
        [3.32, 1.08, -0.4],
        [-3.58, -0.82, 0.38],
        [3.52, -0.76, 0.48],
        [-2.55, 1.32, 1.25],
        [2.65, -1.12, -1.4],
        [-2.65, -1.15, -1.35],
        [2.58, 1.28, 1.18],
      ];
      pendulumCoords.forEach(([bx, by, bz], idx) => {
        const group = new THREE.Group();
        group.position.set(bx, by, bz);

        const body = new THREE.Mesh(teardropGeo, jewelMetalMat);
        body.scale.setScalar(0.92 + (idx % 3) * 0.18);
        group.add(body);

        const ring = new THREE.Mesh(pendulumRingGeo, coinGyroMat);
        ring.rotation.set(0.65, idx * 0.5, 0.35);
        group.add(ring);

        const coreBead = new THREE.Mesh(finialPearlGeo, jewelGlowMat);
        coreBead.scale.setScalar(0.65);
        coreBead.position.y = 0.13;
        group.add(coreBead);

        luxurySurroundGroup.add(group);
        jewelryPendulums.push({
          group,
          ring,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          phase: idx * 0.92,
          speed: 0.85 + (idx % 4) * 0.18,
        });
      });
    }

    // 6B-6. Two Soft Atmospheric Radial Aurora Bokeh Halos in deep periphery
    const auroraTex = track(createSoftAuroraTexture());
    const auroraMatPrimary = track(
      new THREE.SpriteMaterial({
        map: auroraTex,
        color: initialPalette.fresnelColor,
        transparent: true,
        opacity: variant === 'hero' ? 0.24 : 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const auroraMatSecondary = track(
      new THREE.SpriteMaterial({
        map: auroraTex,
        color: initialPalette.secondaryRing,
        transparent: true,
        opacity: variant === 'hero' ? 0.18 : 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    if (variant === 'hero') {
      const leftAurora = new THREE.Sprite(auroraMatPrimary);
      leftAurora.position.set(-4.8, 0.9, -4.6);
      leftAurora.scale.set(6.8, 6.8, 1);
      scene.add(leftAurora);

      const rightAurora = new THREE.Sprite(auroraMatSecondary);
      rightAurora.position.set(4.9, -0.7, -4.4);
      rightAurora.scale.set(6.4, 6.4, 1);
      scene.add(rightAurora);
    }

    // 7. Twelve Sovereign Country Beacons with Rotating 3D Currency Medallions (₹, $, د.إ, ¥, €, ﷼, £...)
    const beacons: CountryBeaconRuntime[] = [];
    const beaconMap = new Map<string, CountryBeaconRuntime>();

    const sharedHitGeo = track(new THREE.SphereGeometry(0.24, 12, 12));
    const sharedHitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
    const sharedCrownGeo = track(new THREE.SphereGeometry(1, 18, 18));

    // Active country floating halo ring
    const activeHaloGeo = track(new THREE.TorusGeometry(0.11, 0.007, 14, 48));
    const activeHaloMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const activeCountryHalo = new THREE.Mesh(activeHaloGeo, activeHaloMat);
    globeAssembly.add(activeCountryHalo);

    for (const hub of COUNTRY_HUBS) {
      const isIndia = hub.id === 'india';
      const isFeatured = Boolean(hub.featuredCurrency);
      const localPos = latLonToVec3(hub.lat, hub.lon, GLOBE_RADIUS);
      TMP_NORMAL.copy(localPos).normalize();

      const group = new THREE.Group();
      group.position.copy(localPos);
      group.quaternion.setFromUnitVectors(TMP_UP, TMP_NORMAL);

      const baseRingGeo = track(new THREE.TorusGeometry(isIndia ? 0.058 : isFeatured ? 0.044 : 0.034, 0.0055, 12, 32));
      const baseRingMat = track(
        new THREE.MeshStandardMaterial({
          color: hub.color,
          emissive: hub.color,
          emissiveIntensity: isIndia ? 1.25 : 0.8,
          metalness: 0.88,
          roughness: 0.18,
        })
      );
      const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.006;
      group.add(baseRing);

      const spireHeight = isIndia ? 0.24 : isFeatured ? 0.17 : 0.11;
      const spireGeo = track(new THREE.CylinderGeometry(0.0022, 0.0075, spireHeight, 12));
      const spireMat = track(
        new THREE.MeshBasicMaterial({
          color: hub.color,
          transparent: true,
          opacity: isIndia ? 0.88 : isFeatured ? 0.72 : 0.56,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const spire = new THREE.Mesh(spireGeo, spireMat);
      spire.position.y = spireHeight * 0.5;
      group.add(spire);

      const crownRadius = isIndia ? 0.036 : isFeatured ? 0.026 : 0.02;
      const crownMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfffbeb,
          emissive: hub.color,
          emissiveIntensity: isIndia ? 1.85 : 1.25,
          metalness: 0.35,
          roughness: 0.14,
        })
      );
      const crownMesh = new THREE.Mesh(sharedCrownGeo, crownMat);
      crownMesh.scale.setScalar(crownRadius);
      crownMesh.position.y = spireHeight + crownRadius * 0.6;
      group.add(crownMesh);

      // Luminous circular holographic currency medallion (₹, $, د.إ, ¥, €, ﷼, £...) hovering above country
      const medallionTex = createCurrencyMedallionTexture(hub, initialPalette, maxAnisotropy);
      const medallionMat = track(
        new THREE.SpriteMaterial({
          map: medallionTex,
          transparent: true,
          opacity: 0.96,
          depthWrite: false,
          depthTest: true,
        })
      );
      const medallionSprite = new THREE.Sprite(medallionMat);
      const medallionScale = isIndia ? 0.46 : isFeatured ? 0.37 : 0.26;
      medallionSprite.scale.set(medallionScale, medallionScale, 1);
      medallionSprite.position.y = spireHeight + medallionScale * 0.58 + 0.04;
      group.add(medallionSprite);

      // Generous invisible Layer-1 raycast sphere covering both beacon & currency medallion
      const hitProxy = new THREE.Mesh(sharedHitGeo, sharedHitMat);
      hitProxy.position.y = spireHeight + 0.16;
      hitProxy.layers.set(1);
      hitProxy.userData = { countryId: hub.id };
      group.add(hitProxy);
      raycastTargets.push(hitProxy);

      globeAssembly.add(group);
      const entry: CountryBeaconRuntime = {
        hub,
        group,
        localPos,
        baseRingMat,
        spireMat,
        crownMesh,
        crownMat,
        medallionSprite,
        medallionMat,
        medallionTex,
        hitProxy,
      };
      beacons.push(entry);
      beaconMap.set(hub.id, entry);
    }

    // 8. Luminous Cross-Border Financial Corridors with Dual Smooth Comet Pearls
    const corridors: CorridorRuntime[] = [];
    const leadPearlGeo = track(new THREE.SphereGeometry(0.024, 14, 14));
    const trailPearlGeo = track(new THREE.SphereGeometry(0.014, 12, 12));

    CORRIDOR_PAIRS.forEach(([fromId, toId], idx) => {
      const fromBeacon = beaconMap.get(fromId);
      const toBeacon = beaconMap.get(toId);
      if (!fromBeacon || !toBeacon) return;

      const isIndiaCorridor = fromId === 'india' || toId === 'india';
      const start = fromBeacon.localPos.clone().normalize().multiplyScalar(GLOBE_RADIUS + 0.014);
      const end = toBeacon.localPos.clone().normalize().multiplyScalar(GLOBE_RADIUS + 0.014);
      const dist = start.distanceTo(end);

      TMP_MID.copy(start).add(end).multiplyScalar(0.5);
      const arcLift = GLOBE_RADIUS + Math.min(0.98, 0.26 + dist * 0.24);
      const controlPoint = TMP_MID.clone().normalize().multiplyScalar(arcLift);

      const curve = new THREE.QuadraticBezierCurve3(start, controlPoint, end);
      const tubeGeo = track(new THREE.TubeGeometry(curve, 52, isIndiaCorridor ? 0.0088 : 0.0056, 8, false));

      const arcColor = isIndiaCorridor
        ? idx % 2 === 0
          ? 0xf4cc70
          : 0xff9f43
        : 0x34d399;

      const tubeMat = track(
        new THREE.MeshStandardMaterial({
          color: arcColor,
          emissive: arcColor,
          emissiveIntensity: isIndiaCorridor ? 1.1 : 0.72,
          transparent: true,
          opacity: isIndiaCorridor ? 0.72 : 0.44,
          roughness: 0.22,
          metalness: 0.65,
        })
      );
      globeAssembly.add(new THREE.Mesh(tubeGeo, tubeMat));

      const pearlMat = track(
        new THREE.MeshBasicMaterial({
          color: isIndiaCorridor ? 0xfff7d6 : 0xa7f3d0,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const leadPearl = new THREE.Mesh(leadPearlGeo, pearlMat);
      const trailPearl = new THREE.Mesh(trailPearlGeo, pearlMat);
      globeAssembly.add(leadPearl);
      globeAssembly.add(trailPearl);

      corridors.push({
        fromId,
        toId,
        isIndiaCorridor,
        curve,
        tubeMat,
        leadPearl,
        trailPearl,
        speed: 0.16 + (idx % 5) * 0.032,
        offset: (idx * 0.23) % 1,
      });
    });

    // 9. Reusable Surface Ripple Pool (tactile click-to-ripple flush on the 3D globe surface)
    const ripplePool: SurfaceRippleRuntime[] = [];
    const sharedRippleGeo = track(new THREE.RingGeometry(0.036, 0.058, 48));
    for (let i = 0; i < 6; i++) {
      const mat = track(
        new THREE.MeshBasicMaterial({
          color: initialPalette.scannerColor,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(sharedRippleGeo, mat);
      mesh.visible = false;
      globeAssembly.add(mesh);
      ripplePool.push({
        mesh,
        material: mat,
        active: false,
        age: 0,
        duration: 1.35,
      });
    }

    let nextRippleIdx = 0;
    let corridorSurge = 0;

    const spawnSurfaceRipple = (localSurfacePos: THREE.Vector3, colorHex?: number) => {
      const slot = ripplePool[nextRippleIdx];
      nextRippleIdx = (nextRippleIdx + 1) % ripplePool.length;
      TMP_NORMAL.copy(localSurfacePos).normalize();
      slot.mesh.position.copy(TMP_NORMAL).multiplyScalar(GLOBE_RADIUS + 0.02);
      slot.mesh.quaternion.setFromUnitVectors(TMP_Z_AXIS, TMP_NORMAL);
      slot.mesh.scale.setScalar(0.5);
      slot.mesh.visible = true;
      slot.material.color.setHex(colorHex ?? GLOBE_FINISHES[finishRef.current].scannerColor);
      slot.material.opacity = 0.96;
      slot.active = true;
      slot.age = 0;
      corridorSurge = 1.0;
    };

    const computeCameraPosForLocalPoint = (
      localPos: THREE.Vector3,
      distance: number,
      out: THREE.Vector3
    ) => {
      TMP_WORLD_HUB.copy(localPos).applyQuaternion(globeAssembly.quaternion).normalize();
      TMP_WORLD_HUB.y = THREE.MathUtils.clamp(TMP_WORLD_HUB.y + 0.14, -0.58, 0.72);
      TMP_WORLD_HUB.normalize();
      out.copy(TMP_WORLD_HUB).multiplyScalar(distance);
      out.y += 0.06;
      return out;
    };

    const indiaBeacon = beaconMap.get('india')!;
    computeCameraPosForLocalPoint(indiaBeacon.localPos, DEFAULT_CAM_DISTANCE, camera.position);
    controls.update();

    const glide: CameraGlideState = {
      active: false,
      startTime: 0,
      duration: 0.9,
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
    };

    const startCameraGlide = (localPos: THREE.Vector3, distance: number) => {
      glide.startPos.copy(camera.position);
      computeCameraPosForLocalPoint(localPos, distance, glide.endPos);
      glide.startTime = performance.now();
      glide.active = true;
    };

    // Cancel camera glide & auto-tour immediately when user drags manually
    let isUserDragging = false;
    const onControlStart = () => {
      isUserDragging = true;
      glide.active = false;
      if (autoTourRef.current) {
        autoTourRef.current = false;
        setAutoTour(false);
      }
    };
    const onControlEnd = () => {
      isUserDragging = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    // Expose imperative controls to React HUD
    actionsRef.current = {
      focusCountry: (countryId: string, customDistance?: number, withRipple = true) => {
        const entry = beaconMap.get(countryId);
        if (!entry) return;
        startCameraGlide(entry.localPos, customDistance ?? DEFAULT_CAM_DISTANCE);
        if (withRipple) {
          spawnSurfaceRipple(entry.localPos, entry.hub.color);
        }
      },
      zoomBy: (delta: number) => {
        glide.startPos.copy(camera.position);
        const currentDist = camera.position.length();
        const nextDist = THREE.MathUtils.clamp(currentDist + delta, MIN_CAM_DISTANCE, MAX_CAM_DISTANCE);
        glide.endPos.copy(camera.position).normalize().multiplyScalar(nextDist);
        glide.startTime = performance.now();
        glide.active = true;
      },
      setZoomEnabled: (enabled: boolean) => {
        controls.enableZoom = enabled;
      },
      resetView: () => {
        startCameraGlide(indiaBeacon.localPos, DEFAULT_CAM_DISTANCE);
        spawnSurfaceRipple(indiaBeacon.localPos, indiaBeacon.hub.color);
      },
      applyFinish: (id: GlobeFinishId) => {
        const pal = GLOBE_FINISHES[id];
        const nextMaps = createGlobeMaps(pal, maxAnisotropy);
        globeMat.map = nextMaps.albedoMap;
        globeMat.bumpMap = nextMaps.bumpMap;
        globeMat.needsUpdate = true;
        currentAlbedoMap.dispose();
        currentBumpMap.dispose();
        currentAlbedoMap = nextMaps.albedoMap;
        currentBumpMap = nextMaps.bumpMap;

        primaryRingMat.color.setHex(pal.ringMetal);
        pedestalRingMat.color.setHex(pal.ringMetal);
        pedestalRingMat.emissive.setHex(pal.ringMetal);
        secondaryRingMat.color.setHex(pal.secondaryRing);
        secondaryRingMat.emissive.setHex(pal.secondaryRing);
        innerMeridianMat.color.setHex(pal.tertiaryRing);
        innerMeridianMat.emissive.setHex(pal.tertiaryRing);
        orbitPearlMatPrimary.emissive.setHex(pal.ringMetal);
        orbitPearlMatAccent.emissive.setHex(pal.secondaryRing);
        innerAtmoMat.uniforms.uColor.value.setHex(pal.fresnelColor);
        outerAtmoMat.uniforms.uColor.value.setHex(pal.fresnelColor);
        scannerCoreMat.color.setHex(pal.scannerColor);
        scannerGlowMat.color.setHex(pal.fresnelColor);
        starMat.color.setHex(pal.fresnelColor);

        // Sync panoramic luxury surroundings with chosen Gold / Silver / Emerald finish
        crescentMat.color.setHex(pal.ringMetal);
        crescentMat.emissive.setHex(pal.ringMetal);
        fineCrescentMat.color.setHex(pal.secondaryRing);
        fineCrescentMat.emissive.setHex(pal.secondaryRing);
        jewelMetalMat.color.setHex(pal.ringMetal);
        jewelMetalMat.emissive.setHex(pal.ringMetal);
        jewelGlowMat.emissive.setHex(pal.fresnelColor);
        coinRimMat.color.setHex(pal.ringMetal);
        coinRimMat.emissive.setHex(pal.ringMetal);
        coinGyroMat.color.setHex(pal.ringMetal);
        coinGyroMat.emissive.setHex(pal.fresnelColor);
        coinOuterGyroMat.color.setHex(pal.scannerColor);
        silkRibbonMatPrimary.color.setHex(pal.fresnelColor);
        silkRibbonMatSecondary.color.setHex(pal.secondaryRing);
        auroraMatPrimary.color.setHex(pal.fresnelColor);
        auroraMatSecondary.color.setHex(pal.secondaryRing);

        const nextCompass = createCelestialCompassTexture(pal, maxAnisotropy);
        compassMat.map = nextCompass;
        compassMat.needsUpdate = true;
        currentCompassTex.dispose();
        currentCompassTex = nextCompass;

        for (const fc of floatingCoins) {
          const freshCoinTex = createLuxuryCoinFaceTexture(fc.symbol, fc.code, pal, maxAnisotropy);
          fc.faceMat.map = freshCoinTex;
          fc.faceMat.emissive.setHex(pal.fresnelColor);
          fc.faceMat.needsUpdate = true;
          fc.faceTex.dispose();
          fc.faceTex = freshCoinTex;
        }

        // Refresh all 12 currency medallions with the chosen Gold / Silver / Emerald finish
        for (const b of beacons) {
          const freshTex = createCurrencyMedallionTexture(b.hub, pal, maxAnisotropy);
          b.medallionMat.map = freshTex;
          b.medallionMat.needsUpdate = true;
          b.medallionTex.dispose();
          b.medallionTex = freshTex;
        }
      },
    };

    // Raycasting on Layer 1 (country medallions prioritized over globe surface)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let pointerDownX = 0;
    let pointerDownY = 0;

    const getNormalizedPointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      TMP_POINTER.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      TMP_POINTER.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (variant !== 'hero' || isUserDragging) return;
      getNormalizedPointer(e.clientX, e.clientY);
      raycaster.setFromCamera(TMP_POINTER, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      const beaconHit = hits.find((h) => h.object.userData?.countryId);
      const hitCountryId = (beaconHit?.object.userData?.countryId as string | undefined) ?? null;

      if (hitCountryId !== hoveredIdRef.current) {
        hoveredIdRef.current = hitCountryId;
        renderer.domElement.style.cursor = hitCountryId ? 'pointer' : hits.length > 0 ? 'grab' : 'default';
        setHoveredCountry(hitCountryId ? beaconMap.get(hitCountryId)?.hub ?? null : null);
      } else if (!hitCountryId) {
        renderer.domElement.style.cursor = hits.length > 0 ? 'grab' : 'default';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (variant !== 'hero') return;
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved > 7) return;

      getNormalizedPointer(e.clientX, e.clientY);
      raycaster.setFromCamera(TMP_POINTER, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      if (hits.length === 0) return;

      const beaconHit = hits.find((h) => h.object.userData?.countryId);
      if (beaconHit?.object.userData?.countryId) {
        const clickedId = beaconHit.object.userData.countryId as string;
        const entry = beaconMap.get(clickedId);
        if (entry) {
          selectedIdRef.current = entry.hub.id;
          setSelectedCountry(entry.hub);
          setAutoTour(false);
          const dist = modeRef.current === 'focus' ? FOCUS_CAM_DISTANCE : DEFAULT_CAM_DISTANCE;
          startCameraGlide(entry.localPos, dist);
          spawnSurfaceRipple(entry.localPos, entry.hub.color);
          return;
        }
      }

      const surfaceHit = hits.find((h) => h.object.userData?.isGlobeSurface);
      if (surfaceHit) {
        TMP_LOCAL_HIT.copy(surfaceHit.point);
        globeAssembly.worldToLocal(TMP_LOCAL_HIT);
        spawnSurfaceRipple(TMP_LOCAL_HIT);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, entry.contentRect.width);
      const h = Math.max(1, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    let disposed = false;
    let rafId = 0;
    let softTimerId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const gl2 = isSoftwareGl && gl instanceof WebGL2RenderingContext ? gl : null;
    const afterDraw = (fn: () => void) => {
      if (disposed) return;
      if (gl2) {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl2.flush();
          const poll = () => {
            if (disposed) {
              gl2.deleteSync(sync);
              return;
            }
            const status = gl2.clientWaitSync(sync, 0, 0);
            if (status === gl2.TIMEOUT_EXPIRED) {
              softTimerId = window.setTimeout(poll, 16);
            } else {
              gl2.deleteSync(sync);
              softTimerId = window.setTimeout(fn, 80);
            }
          };
          softTimerId = window.setTimeout(poll, 16);
          return;
        }
      }
      rafId = window.requestAnimationFrame(fn);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!document.hidden && (isVisible || fullscreenRef.current)) {
        elapsed += dt;

        // Smooth Earth rotation (pauses while user drags, glides, or focuses closely)
        if (!isUserDragging && !glide.active && modeRef.current !== 'focus') {
          globeAssembly.rotation.y += dt * (variant === 'hero' ? 0.095 : 0.06);
        }

        // Slow celestial starfield drift
        starField.rotation.y = elapsed * 0.012;

        // Gentle sculptural levitation
        rootGroup.position.y = 0.08 + Math.sin(elapsed * 1.1) * 0.026;

        // Smooth camera glide (ease-out cubic)
        if (glide.active) {
          const t = Math.min(1, (now - glide.startTime) / (glide.duration * 1000));
          const ease = 1 - Math.pow(1 - t, 3);
          TMP_CAM_GOAL.lerpVectors(glide.startPos, glide.endPos, ease);
          const dist = THREE.MathUtils.lerp(glide.startPos.length(), glide.endPos.length(), ease);
          camera.position.copy(TMP_CAM_GOAL).normalize().multiplyScalar(dist);
          if (t >= 1) glide.active = false;
        }

        // Precision astrolabe halo drift
        primaryRingGroup.rotation.z = 0.18 + Math.sin(elapsed * 0.28) * 0.05;
        secondaryRingGroup.rotation.y = 0.24 + elapsed * 0.085;
        innerMeridianRing.rotation.z = 0.06 - elapsed * 0.068;

        // Smooth silk-orbit pearls along astrolabe rings
        for (let i = 0; i < orbitPearls.length; i++) {
          const p = orbitPearls[i];
          const a = p.angle + elapsed * p.speed;
          p.mesh.position.set(Math.cos(a) * p.radius, Math.sin(a) * p.radius, 0);
        }

        // Animate panoramic luxury surroundings (observatory compass, crescent arches, minted coins, silk ribbons, jewelry pendulums)
        compassDialMesh.rotation.z = elapsed * 0.032;
        crescentGroup.rotation.y = elapsed * 0.045;

        const selectedCountryId = selectedIdRef.current;
        const hoveredCountryId = hoveredIdRef.current;

        for (let i = 0; i < floatingCoins.length; i++) {
          const fc = floatingCoins[i];
          const orbitA = fc.baseAngle + elapsed * fc.orbitSpeed;
          const bobY = fc.baseY + Math.sin(elapsed * 1.05 + fc.bobPhase) * fc.bobAmp;
          fc.anchorGroup.position.set(
            Math.cos(orbitA) * fc.orbitRadius,
            bobY,
            Math.sin(orbitA) * fc.orbitRadius
          );
          // Regal coin turn & counter-rotating dual gyroscope rings
          fc.coinBody.rotation.y = elapsed * 0.55 + fc.bobPhase;
          fc.coinBody.rotation.x = Math.sin(elapsed * 0.65 + fc.bobPhase) * 0.14;
          fc.innerGyro.rotation.x = 0.45 + elapsed * 0.42;
          fc.innerGyro.rotation.y = 0.22 - elapsed * 0.34;
          fc.outerGyro.rotation.z = 0.2 + elapsed * 0.28;

          const activeCoin = fc.countryId === selectedCountryId || fc.countryId === hoveredCountryId;
          const targetCoinScale = activeCoin ? 1.24 : 1.0;
          fc.anchorGroup.scale.setScalar(
            THREE.MathUtils.lerp(fc.anchorGroup.scale.x, targetCoinScale, dt * 6)
          );
          fc.faceMat.emissiveIntensity = THREE.MathUtils.lerp(
            fc.faceMat.emissiveIntensity,
            activeCoin ? 0.42 : 0.14,
            dt * 6
          );
        }

        for (let i = 0; i < silkRibbons.length; i++) {
          const sr = silkRibbons[i];
          const t = (elapsed * sr.speed + sr.offset) % 1;
          sr.curve.getPointAt(t, TMP_VEC_A);
          sr.pearl.position.copy(TMP_VEC_A);
        }

        for (let i = 0; i < jewelryPendulums.length; i++) {
          const jp = jewelryPendulums[i];
          jp.group.position.y = jp.baseY + Math.sin(elapsed * jp.speed + jp.phase) * 0.16;
          jp.group.rotation.y = elapsed * 0.35 + jp.phase;
          jp.ring.rotation.x = 0.65 + elapsed * 0.5;
          jp.ring.rotation.z = 0.35 - elapsed * 0.38;
        }

        // Holographic Latitude Scanner Ring (sweeps poles in Radar Scan mode)
        const targetScannerOpacity = modeRef.current === 'radar' ? 0.94 : 0;
        scannerCoreMat.opacity = THREE.MathUtils.lerp(scannerCoreMat.opacity, targetScannerOpacity, dt * 4.5);
        scannerGlowMat.opacity = THREE.MathUtils.lerp(
          scannerGlowMat.opacity,
          targetScannerOpacity * 0.36,
          dt * 4.5
        );
        if (scannerCoreMat.opacity > 0.01) {
          const sweepNorm = Math.sin(elapsed * 0.9) * 0.92;
          const yPos = sweepNorm * GLOBE_RADIUS;
          const ringRadius = Math.sqrt(Math.max(0.06, 1 - sweepNorm * sweepNorm)) * (GLOBE_RADIUS + 0.032);
          scannerGroup.position.y = yPos;
          scannerCoreRing.scale.set(ringRadius, ringRadius, 1);
          scannerGlowRing.scale.set(ringRadius, ringRadius, 1);
        }

        // Camera forward direction for hemisphere visibility on rotating currency medallions
        TMP_CAM_DIR.copy(camera.position).normalize();

        const activeId = selectedIdRef.current;
        const hoveredId = hoveredIdRef.current;
        const isFocusMode = modeRef.current === 'focus';

        for (let i = 0; i < beacons.length; i++) {
          const b = beacons[i];
          const isSelected = b.hub.id === activeId;
          const isHovered = b.hub.id === hoveredId;
          const isFeatured = Boolean(b.hub.featuredCurrency);

          // Hemisphere facing score so currency symbols gleam brightly on front hemisphere and fade gracefully behind Earth
          TMP_WORLD_HUB.copy(b.localPos).applyQuaternion(globeAssembly.quaternion).normalize();
          const facing = TMP_WORLD_HUB.dot(TMP_CAM_DIR);
          const hemisphereAlpha = THREE.MathUtils.smoothstep(facing, -0.22, 0.25);

          const baseCrown = b.hub.id === 'india' ? 0.036 : isFeatured ? 0.026 : 0.02;
          const targetCrownScale =
            baseCrown * (isSelected ? 1.48 : isHovered ? 1.32 : isFocusMode ? 0.85 : 1.0);
          b.crownMesh.scale.setScalar(THREE.MathUtils.lerp(b.crownMesh.scale.x, targetCrownScale, dt * 7));

          // Currency medallion crisp scale & opacity
          const baseMedallion = b.hub.id === 'india' ? 0.46 : isFeatured ? 0.37 : 0.25;
          const targetMedallionScale =
            baseMedallion * (isSelected ? 1.24 : isHovered ? 1.15 : isFocusMode ? 0.78 : 1.0);
          const nextMedScale = THREE.MathUtils.lerp(b.medallionSprite.scale.x, targetMedallionScale, dt * 6.5);
          b.medallionSprite.scale.set(nextMedScale, nextMedScale, 1);

          const modeOpacity = isSelected ? 1.0 : isHovered ? 0.98 : isFocusMode ? 0.32 : isFeatured ? 0.96 : 0.74;
          b.medallionMat.opacity = THREE.MathUtils.lerp(
            b.medallionMat.opacity,
            modeOpacity * (0.14 + 0.86 * hemisphereAlpha),
            dt * 8
          );

          b.crownMat.emissiveIntensity = isSelected
            ? 2.4 + Math.sin(elapsed * 3.4) * 0.35
            : isHovered
            ? 2.1
            : isFocusMode
            ? 0.65
            : 1.3;
          b.spireMat.opacity = isSelected ? 0.98 : isHovered ? 0.88 : isFocusMode ? 0.28 : 0.66;

          if (isSelected) {
            TMP_NORMAL.copy(b.localPos).normalize();
            const haloHeight = GLOBE_RADIUS + (b.hub.id === 'india' ? 0.26 : isFeatured ? 0.19 : 0.14);
            activeCountryHalo.position.copy(TMP_NORMAL).multiplyScalar(haloHeight);
            activeCountryHalo.quaternion.setFromUnitVectors(TMP_Z_AXIS, TMP_NORMAL);
            activeCountryHalo.scale.setScalar(1 + Math.sin(elapsed * 2.8) * 0.12);
            activeHaloMat.color.setHex(b.hub.color);
          }
        }

        // Update luminous corridors & dual comet pearls
        corridorSurge = Math.max(0, corridorSurge - dt * 1.4);
        const speedBoost = modeRef.current === 'radar' ? 1.35 : 1.0;
        for (let i = 0; i < corridors.length; i++) {
          const c = corridors[i];
          const connectedToActive = c.fromId === activeId || c.toId === activeId;
          const targetOpacity = isFocusMode
            ? connectedToActive
              ? 0.94
              : 0.1
            : connectedToActive
            ? 0.88
            : c.isIndiaCorridor
            ? 0.56
            : 0.32;
          c.tubeMat.opacity = THREE.MathUtils.lerp(c.tubeMat.opacity, targetOpacity, dt * 5);
          c.tubeMat.emissiveIntensity =
            (connectedToActive ? 1.42 : 0.72) + corridorSurge * (connectedToActive ? 1.1 : 0.25);

          const tLead = (elapsed * c.speed * speedBoost + c.offset) % 1;
          const tTrail = (tLead - 0.045 + 1) % 1;
          c.curve.getPointAt(tLead, TMP_VEC_A);
          c.curve.getPointAt(tTrail, TMP_VEC_B);
          c.leadPearl.position.copy(TMP_VEC_A);
          c.trailPearl.position.copy(TMP_VEC_B);

          const pearlVisible = !isFocusMode || connectedToActive;
          c.leadPearl.visible = pearlVisible;
          c.trailPearl.visible = pearlVisible;
        }

        // Update tactile expanding surface ripples
        for (let i = 0; i < ripplePool.length; i++) {
          const r = ripplePool[i];
          if (!r.active) continue;
          r.age += dt;
          const p = r.age / r.duration;
          if (p >= 1) {
            r.active = false;
            r.mesh.visible = false;
            r.material.opacity = 0;
          } else {
            const easeOut = 1 - Math.pow(1 - p, 3);
            r.mesh.scale.setScalar(0.6 + easeOut * 6.6);
            r.material.opacity = (1 - easeOut) * 0.94;
          }
        }

        controls.update();
        renderer.render(scene, camera);
      }

      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(softTimerId);
      actionsRef.current = null;
      resizeObserver.disconnect();
      io.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      currentAlbedoMap.dispose();
      currentBumpMap.dispose();
      currentCompassTex.dispose();
      floatingCoins.forEach((fc) => fc.faceTex.dispose());
      beacons.forEach((b) => b.medallionTex.dispose());
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  const activeDisplayCountry = hoveredCountry ?? selectedCountry;
  const activePalette = GLOBE_FINISHES[finish];

  if (!webglReady) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-[#060E1F] text-sm text-slate-300 ${className}`}
      >
        Global Financial Hologram
      </div>
    );
  }

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen select-none overflow-hidden bg-[radial-gradient(circle_at_50%_44%,#142B52_0%,#081428_56%,#030812_100%)]'
          : `relative h-full w-full select-none overflow-hidden ${className}`
      }
    >
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Interactive 3D global currency hologram"
      />

      {variant === 'hero' && (
        <>
          {/* Minimal Top-Left Sovereign Currency Inspector */}
          <div className="pointer-events-none absolute top-5 left-5 z-10 max-w-[310px] rounded-xl border border-white/15 bg-[#060F20]/90 px-4 py-3 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] font-mono text-sm font-bold"
                  style={{ color: activePalette.accentHex }}
                >
                  {activeDisplayCountry.symbol}
                </span>
                <div>
                  <div className="text-sm font-semibold tracking-tight text-white">
                    {activeDisplayCountry.name}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {activeDisplayCountry.currencyLabel} · {activeDisplayCountry.currency}
                  </div>
                </div>
              </div>
              <span
                className="rounded-md border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold"
                style={{ color: activePalette.accentHex }}
              >
                {activePalette.shortLabel}
              </span>
            </div>
            <div className="mt-2 font-mono text-[11px] font-medium text-[#FF9F43]">
              {activeDisplayCountry.corridorMetric}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
              {activeDisplayCountry.role}
            </p>
          </div>

          {/* Top-Right Quick Fullscreen Exit when in Fullscreen Mode */}
          {isFullscreen && (
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="absolute top-5 right-5 z-10 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#060F20]/90 px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D1E3D] transition-colors cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>Exit Fullscreen (Esc)</span>
            </button>
          )}

          {/* Collapsible Luxury Bottom Control Dock */}
          <div className="absolute right-4 bottom-4 left-4 z-10 flex flex-col items-center">
            {controlsOpen ? (
              <div className="w-full max-w-[880px] rounded-2xl border border-white/15 bg-[#060F20]/92 px-3.5 py-3 shadow-2xl">
                {/* Row 1: Sovereign Currency & Country Quick-Select (₹, $, د.إ, ¥, € + Global) */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {DOCK_COUNTRY_IDS.map((id) => {
                    const country = COUNTRY_HUBS.find((c) => c.id === id);
                    if (!country) return null;
                    const active = selectedCountry.id === country.id;
                    return (
                      <button
                        key={country.id}
                        type="button"
                        onClick={() => handleSelectCountry(country.id)}
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#E6C15A] text-[#050C1A] font-semibold shadow-sm'
                            : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.14]'
                        }`}
                      >
                        <span className={`font-mono font-bold ${active ? 'text-[#050C1A]' : 'text-[#F4CC70]'}`}>
                          {country.symbol}
                        </span>
                        <span>{country.shortName}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setControlsOpen(false)}
                    title="Hide controls"
                    className="ml-auto shrink-0 rounded-lg bg-white/[0.06] p-1.5 text-slate-400 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Row 2: Holographic Modes · Gold / Silver / Emerald Finish Buttons · Zoom · Tour · Fullscreen */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-2.5">
                  {/* Segmented Mode Switch */}
                  <div className="inline-flex rounded-lg bg-white/[0.06] p-0.5">
                    {(
                      [
                        { id: 'flow', label: 'Global Flow', Icon: Globe },
                        { id: 'radar', label: 'Radar Scan', Icon: Radar },
                        { id: 'focus', label: 'Focus', Icon: Crosshair },
                      ] as const
                    ).map(({ id, label, Icon }) => {
                      const active = mode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setMode(id)}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#172B4D] text-[#F4CC70] shadow-sm'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Prominent Labeled Gold / Silver / Emerald Metallic Finish Buttons */}
                  <div className="inline-flex items-center gap-1 rounded-lg bg-white/[0.05] p-0.5">
                    {(['gold', 'silver', 'emerald'] as GlobeFinishId[]).map((id) => {
                      const pal = GLOBE_FINISHES[id];
                      const active = finish === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setFinish(id)}
                          aria-label={`Switch finish to ${pal.label}`}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#172B4D] text-white ring-1 ring-white/25 shadow-sm'
                              : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-white/40"
                            style={{ background: pal.swatchGradient }}
                          />
                          <span>{pal.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Zoom, Auto Tour, Fullscreen & Reset */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => actionsRef.current?.zoomBy(-0.65)}
                      title="Zoom in"
                      aria-label="Zoom in"
                      className="rounded-md bg-white/[0.06] p-1.5 text-slate-200 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => actionsRef.current?.zoomBy(0.65)}
                      title="Zoom out"
                      aria-label="Zoom out"
                      className="rounded-md bg-white/[0.06] p-1.5 text-slate-200 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setAutoTour((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        autoTour
                          ? 'bg-[#10B981]/20 text-[#34D399] ring-1 ring-[#10B981]/40'
                          : 'bg-white/[0.06] text-slate-200 hover:bg-white/[0.14]'
                      }`}
                    >
                      {autoTour ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      <span>Tour</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsFullscreen((v) => !v)}
                      title={isFullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isFullscreen
                          ? 'bg-[#E6C15A] text-[#050C1A]'
                          : 'bg-white/[0.08] text-[#F4CC70] hover:bg-white/[0.16]'
                      }`}
                    >
                      {isFullscreen ? (
                        <Minimize2 className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" />
                      )}
                      <span>{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetView}
                      title="Reset view"
                      aria-label="Reset globe view"
                      className="rounded-md bg-white/[0.06] p-1.5 text-slate-300 hover:bg-white/[0.14] hover:text-white transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setControlsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6C15A]/30 bg-[#060F20]/90 px-3.5 py-1.5 text-xs font-medium text-[#F4CC70] shadow-lg hover:bg-[#0B1933] transition-colors cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Show Hologram Controls</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default FinancialGlobeCanvas;
