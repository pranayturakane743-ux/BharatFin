import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface FinancialGlobeCanvasProps {
  variant?: 'hero' | 'ambient';
  className?: string;
}

const INDIAN_HUBS: Array<{ name: string; lat: number; lon: number; color: number }> = [
  { name: 'Mumbai', lat: 19.07, lon: 72.87, color: 0xff9933 },
  { name: 'Bengaluru', lat: 12.97, lon: 77.59, color: 0x10b981 },
  { name: 'Delhi NCR', lat: 28.61, lon: 77.2, color: 0xd4af37 },
  { name: 'GIFT City', lat: 23.16, lon: 72.68, color: 0xff9933 },
  { name: 'Hyderabad', lat: 17.38, lon: 78.48, color: 0xd4af37 },
  { name: 'Chennai', lat: 13.08, lon: 80.27, color: 0x10b981 },
  { name: 'Kolkata', lat: 22.57, lon: 88.36, color: 0xd4af37 },
  { name: 'Pune', lat: 18.52, lon: 73.85, color: 0xff9933 },
  { name: 'Singapore', lat: 1.35, lon: 103.82, color: 0x10b981 },
  { name: 'Dubai', lat: 25.2, lon: 55.27, color: 0xd4af37 },
  { name: 'London', lat: 51.5, lon: -0.12, color: 0x94a3b8 },
  { name: 'New York', lat: 40.71, lon: -74.0, color: 0x94a3b8 },
];

function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function createRupeeMedallionTexture(renderer: THREE.WebGLRenderer): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);

    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
    grad.addColorStop(0, 'rgba(212, 175, 55, 0.28)');
    grad.addColorStop(0.7, 'rgba(16, 27, 45, 0.85)');
    grad.addColorStop(1, 'rgba(255, 153, 51, 0.12)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 128, 112, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 153, 51, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(128, 128, 98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 124px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₹', 128, 136);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  return texture;
}

export function FinancialGlobeCanvas({
  variant = 'hero',
  className = '',
}: FinancialGlobeCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let isSoftwareGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) {
        setWebglFailed(true);
        return;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    const isMobile = width < 640;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080f1c, 0.048);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.65, variant === 'hero' ? 6.4 : 7.6);

    // 3-point warm/cool studio lighting rig
    const keyLight = new THREE.DirectionalLight(0xffd28a, 2.4);
    keyLight.position.set(5, 6, 5);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x080f1c, 0.9);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xff9933, 1.5);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);

    const emeraldFill = new THREE.PointLight(0x10b981, 1.2, 14);
    emeraldFill.position.set(3.5, -2.2, 2.5);
    scene.add(emeraldFill);

    // Master composite Financial Universe group
    const universe = new THREE.Group();
    if (variant === 'hero' && !isMobile) {
      universe.position.set(0.35, -0.05, 0);
    }
    scene.add(universe);

    const disposables: Array<{ dispose: () => void }> = [envTarget];
    const registerGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };
    const registerMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };

    // 1. Primary Globe Group (Composite multi-part model)
    const globeGroup = new THREE.Group();
    const globeRadius = variant === 'hero' ? 1.85 : 1.55;
    universe.add(globeGroup);

    // Rotate globe initially to center India toward viewer
    globeGroup.rotation.y = -2.25;
    globeGroup.rotation.x = 0.28;

    // 1a. Obsidian navy inner core sphere
    const coreGeo = registerGeo(new THREE.SphereGeometry(globeRadius * 0.96, 48, 36));
    const coreMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0b1629,
        roughness: 0.42,
        metalness: 0.25,
        clearcoat: 0.6,
        clearcoatRoughness: 0.25,
      })
    );
    globeGroup.add(new THREE.Mesh(coreGeo, coreMat));

    // 1b. Geodesic golden wireframe shell
    const latticeGeo = registerGeo(new THREE.IcosahedronGeometry(globeRadius, 3));
    const edgesGeo = registerGeo(new THREE.EdgesGeometry(latticeGeo, 1));
    const latticeMat = registerMat(
      new THREE.LineBasicMaterial({
        color: 0xd4af37,
        transparent: true,
        opacity: 0.26,
      })
    );
    globeGroup.add(new THREE.LineSegments(edgesGeo, latticeMat));

    // 1c. Brushed gold meridian & equatorial armature rings
    const goldMetalMat = registerMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd4af37,
        metalness: 0.92,
        roughness: 0.2,
        clearcoat: 0.4,
      })
    );
    const saffronRingMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xff9933,
        metalness: 0.78,
        roughness: 0.28,
        emissive: 0xff9933,
        emissiveIntensity: 0.16,
      })
    );
    const emeraldRingMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        metalness: 0.72,
        roughness: 0.3,
        emissive: 0x10b981,
        emissiveIntensity: 0.14,
      })
    );

    const equatorRing = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(globeRadius * 1.04, 0.016, 12, 96)),
      goldMetalMat
    );
    equatorRing.rotation.x = Math.PI / 2;
    globeGroup.add(equatorRing);

    const outerHaloSaffron = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(globeRadius * 1.32, 0.01, 10, 96)),
      saffronRingMat
    );
    outerHaloSaffron.rotation.set(Math.PI / 2.4, 0.35, 0.2);
    universe.add(outerHaloSaffron);

    const outerHaloEmerald = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(globeRadius * 1.5, 0.008, 10, 96)),
      emeraldRingMat
    );
    outerHaloEmerald.rotation.set(Math.PI / 1.85, -0.4, -0.25);
    universe.add(outerHaloEmerald);

    // 1d. Subtle chakra-inspired 12-spoke precision dial beneath the globe
    const chakraGroup = new THREE.Group();
    chakraGroup.position.y = -globeRadius * 1.15;
    chakraGroup.rotation.x = Math.PI / 2;
    const chakraRim = new THREE.Mesh(
      registerGeo(new THREE.TorusGeometry(globeRadius * 0.85, 0.009, 8, 64)),
      goldMetalMat
    );
    chakraGroup.add(chakraRim);
    const spokeGeo = registerGeo(new THREE.CylinderGeometry(0.004, 0.004, globeRadius * 1.68, 6));
    for (let i = 0; i < 12; i++) {
      const spoke = new THREE.Mesh(spokeGeo, goldMetalMat);
      spoke.rotation.z = (i * Math.PI) / 12;
      chakraGroup.add(spoke);
    }
    universe.add(chakraGroup);

    // 2. Indian Financial Hub Nodes + Orbital Data Arcs
    const hubVectors = INDIAN_HUBS.map((h) => ({
      ...h,
      pos: latLonToVec3(h.lat, h.lon, globeRadius * 1.015),
    }));

    const hubNodeGeo = registerGeo(new THREE.SphereGeometry(0.042, 14, 14));
    const hubRingGeo = registerGeo(new THREE.TorusGeometry(0.075, 0.008, 8, 24));

    hubVectors.forEach((hub) => {
      const mat = registerMat(
        new THREE.MeshStandardMaterial({
          color: hub.color,
          emissive: hub.color,
          emissiveIntensity: 0.75,
          roughness: 0.25,
          metalness: 0.4,
        })
      );
      const node = new THREE.Mesh(hubNodeGeo, mat);
      node.position.copy(hub.pos);
      globeGroup.add(node);

      const halo = new THREE.Mesh(hubRingGeo, mat);
      halo.position.copy(hub.pos);
      halo.lookAt(hub.pos.clone().multiplyScalar(2));
      globeGroup.add(halo);
    });

    // Connect Mumbai (0) and Bengaluru (1) and GIFT City (3) to other hubs with curved arcs
    const arcPairs: Array<[number, number, number]> = [
      [0, 1, 0xff9933],
      [0, 2, 0xd4af37],
      [0, 3, 0xff9933],
      [0, 8, 0x10b981],
      [0, 9, 0xd4af37],
      [1, 4, 0x10b981],
      [1, 5, 0x10b981],
      [2, 6, 0xd4af37],
      [3, 10, 0xff9933],
      [0, 11, 0xd4af37],
    ];

    const pulseBeads: Array<{ curve: THREE.QuadraticBezierCurve3; mesh: THREE.Mesh; speed: number; offset: number }> = [];
    const beadGeo = registerGeo(new THREE.SphereGeometry(0.024, 10, 10));

    arcPairs.forEach(([aIdx, bIdx, hexColor], idx) => {
      const start = hubVectors[aIdx].pos;
      const end = hubVectors[bIdx].pos;
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const dist = start.distanceTo(end);
      mid.normalize().multiplyScalar(globeRadius + 0.32 + dist * 0.22);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const tubeGeo = registerGeo(new THREE.TubeGeometry(curve, 32, 0.0065, 6, false));
      const tubeMat = registerMat(
        new THREE.MeshBasicMaterial({
          color: hexColor,
          transparent: true,
          opacity: 0.52,
        })
      );
      globeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      const beadMat = registerMat(
        new THREE.MeshBasicMaterial({
          color: 0xf8fafc,
        })
      );
      const bead = new THREE.Mesh(beadGeo, beadMat);
      globeGroup.add(bead);
      pulseBeads.push({
        curve,
        mesh: bead,
        speed: 0.22 + (idx % 4) * 0.07,
        offset: idx * 0.19,
      });
    });

    // 3. Floating Indian Rupee (₹) Medallions orbiting the globe
    const rupeeTex = createRupeeMedallionTexture(renderer);
    disposables.push(rupeeTex);
    const rupeeMat = registerMat(
      new THREE.SpriteMaterial({
        map: rupeeTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );

    const rupeeOrbiters: Array<{
      sprite: THREE.Sprite;
      radius: number;
      angle: number;
      speed: number;
      yBase: number;
    }> = [];
    const rupeeCount = variant === 'hero' ? 4 : 2;
    for (let i = 0; i < rupeeCount; i++) {
      const sprite = new THREE.Sprite(rupeeMat);
      const scale = 0.44 + (i % 2) * 0.1;
      sprite.scale.set(scale, scale, 1);
      universe.add(sprite);
      rupeeOrbiters.push({
        sprite,
        radius: globeRadius * (1.42 + (i % 2) * 0.24),
        angle: (i * Math.PI * 2) / rupeeCount + 0.4,
        speed: 0.16 + i * 0.03,
        yBase: (i - (rupeeCount - 1) / 2) * 0.65,
      });
    }

    // 4. Abstract 3D Financial Chart Ring (InstancedMesh bars)
    const barCount = 36;
    const barGeo = registerGeo(new THREE.BoxGeometry(0.045, 0.36, 0.045));
    const barMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 0.65,
        roughness: 0.28,
      })
    );
    const barInstanced = new THREE.InstancedMesh(barGeo, barMat, barCount);
    barInstanced.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const barHeights: number[] = [];

    for (let i = 0; i < barCount; i++) {
      const angle = (i / barCount) * Math.PI * 2;
      const r = globeRadius * 1.24;
      const h = 0.35 + 0.85 * Math.abs(Math.sin(i * 0.72));
      barHeights.push(h);

      dummy.position.set(Math.cos(angle) * r, -globeRadius * 0.92 + (h * 0.18), Math.sin(angle) * r);
      dummy.rotation.set(0, -angle, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      barInstanced.setMatrixAt(i, dummy.matrix);

      const paletteHex = i % 3 === 0 ? 0xff9933 : i % 3 === 1 ? 0xd4af37 : 0x10b981;
      tmpColor.setHex(paletteHex);
      barInstanced.setColorAt(i, tmpColor);
    }
    barInstanced.instanceMatrix.needsUpdate = true;
    if (barInstanced.instanceColor) barInstanced.instanceColor.needsUpdate = true;
    universe.add(barInstanced);

    // 5. Instanced Financial Data Particle Field
    const particleCount = isMobile ? 120 : variant === 'hero' ? 280 : 140;
    const pGeo = registerGeo(new THREE.OctahedronGeometry(0.022, 0));
    const pMat = registerMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
      })
    );
    const particleMesh = new THREE.InstancedMesh(pGeo, pMat, particleCount);
    particleMesh.frustumCulled = false;

    const particleData: Array<{ r: number; theta: number; y: number; speed: number; scale: number }> = [];
    for (let i = 0; i < particleCount; i++) {
      const r = globeRadius * (1.28 + Math.random() * 1.85);
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 3.8;
      const speed = 0.04 + Math.random() * 0.12;
      const scale = 0.5 + Math.random() * 1.1;
      particleData.push({ r, theta, y, speed, scale });

      dummy.position.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      particleMesh.setMatrixAt(i, dummy.matrix);

      const col = i % 5 === 0 ? 0xff9933 : i % 5 === 1 ? 0x10b981 : i % 2 === 0 ? 0xd4af37 : 0x94a3b8;
      tmpColor.setHex(col);
      particleMesh.setColorAt(i, tmpColor);
    }
    particleMesh.instanceMatrix.needsUpdate = true;
    if (particleMesh.instanceColor) particleMesh.instanceColor.needsUpdate = true;
    universe.add(particleMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Mouse parallax tracking
    const targetPointer = { x: 0, y: 0 };
    const currentPointer = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetPointer.x = THREE.MathUtils.clamp(nx, -1, 1);
      targetPointer.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 320);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation loop with Software WebGL pacing
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    const _beadPos = new THREE.Vector3();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function updateScene(delta: number, elapsed: number) {
      currentPointer.x = THREE.MathUtils.damp(currentPointer.x, targetPointer.x, 3.5, delta);
      currentPointer.y = THREE.MathUtils.damp(currentPointer.y, targetPointer.y, 3.5, delta);

      globeGroup.rotation.y += delta * 0.14;
      universe.rotation.y = currentPointer.x * 0.24;
      universe.rotation.x = currentPointer.y * 0.14;

      outerHaloSaffron.rotation.z += delta * 0.08;
      outerHaloEmerald.rotation.z -= delta * 0.06;
      chakraGroup.rotation.z += delta * 0.05;

      // Update data pulse beads along network curves
      for (let i = 0; i < pulseBeads.length; i++) {
        const b = pulseBeads[i];
        const t = (elapsed * b.speed + b.offset) % 1;
        b.curve.getPoint(t, _beadPos);
        b.mesh.position.copy(_beadPos);
      }

      // Orbit Rupee medallions
      for (let i = 0; i < rupeeOrbiters.length; i++) {
        const orb = rupeeOrbiters[i];
        const a = orb.angle + elapsed * orb.speed;
        orb.sprite.position.set(
          Math.cos(a) * orb.radius,
          orb.yBase + Math.sin(elapsed * 0.9 + i) * 0.18,
          Math.sin(a) * orb.radius
        );
      }

      // Orbit instanced particles
      for (let i = 0; i < particleCount; i++) {
        const p = particleData[i];
        const angle = p.theta + elapsed * p.speed;
        dummy.position.set(
          Math.cos(angle) * p.r,
          p.y + Math.sin(elapsed * 0.6 + i) * 0.08,
          Math.sin(angle) * p.r
        );
        dummy.rotation.set(elapsed * 0.5, angle, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        particleMesh.setMatrixAt(i, dummy.matrix);
      }
      particleMesh.instanceMatrix.needsUpdate = true;

      // Gentle financial bar ring pulse
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2 + elapsed * 0.08;
        const r = globeRadius * 1.24;
        const h = barHeights[i] * (0.85 + 0.25 * Math.sin(elapsed * 1.4 + i * 0.5));
        dummy.position.set(Math.cos(angle) * r, -globeRadius * 0.92 + h * 0.18, Math.sin(angle) * r);
        dummy.rotation.set(0, -angle, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        barInstanced.setMatrixAt(i, dummy.matrix);
      }
      barInstanced.instanceMatrix.needsUpdate = true;
    }

    if (prefersReducedMotion) {
      updateScene(0.016, 1.2);
      renderer.render(scene, camera);
    } else {
      const tick = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), 0.1);
        const elapsed = clock.getElapsedTime();
        updateScene(delta, elapsed);
        renderer.render(scene, camera);
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      resizeObserver.disconnect();
      disposables.forEach((item) => item.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  if (webglFailed) {
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden ${className}`}
        aria-label="BharatFin Indian Financial Network Illustration"
      >
        <svg viewBox="0 0 420 420" className="w-full max-w-[420px] h-auto opacity-90">
          <defs>
            <radialGradient id="bfGlobeGrad" cx="50%" cy="45%" r="50%">
              <stop offset="0%" stopColor="#1C2D47" />
              <stop offset="70%" stopColor="#101B2D" />
              <stop offset="100%" stopColor="#080F1C" />
            </radialGradient>
          </defs>
          <circle cx="210" cy="210" r="140" fill="url(#bfGlobeGrad)" stroke="#D4AF37" strokeWidth="1.5" strokeOpacity="0.55" />
          <ellipse cx="210" cy="210" rx="185" ry="58" fill="none" stroke="#FF9933" strokeWidth="1" strokeOpacity="0.45" transform="rotate(-18 210 210)" />
          <ellipse cx="210" cy="210" rx="195" ry="64" fill="none" stroke="#10B981" strokeWidth="1" strokeOpacity="0.35" transform="rotate(24 210 210)" />
          <ellipse cx="210" cy="210" rx="70" ry="140" fill="none" stroke="#D4AF37" strokeWidth="0.75" strokeOpacity="0.3" />
          <line x1="70" y1="210" x2="350" y2="210" stroke="#D4AF37" strokeWidth="0.75" strokeOpacity="0.3" />
          <text x="210" y="226" textAnchor="middle" fill="#D4AF37" fontSize="64" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            ₹
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full ${className}`}
      aria-label="Interactive 3D Indian Financial Globe"
    />
  );
}
