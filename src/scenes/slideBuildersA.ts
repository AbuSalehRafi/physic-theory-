import * as THREE from 'three';
import {
  GRAVITY,
  calculateKineticEnergy,
  calculatePotentialEnergy,
  calculateWork,
} from '../physics/mechanics';
import {
  createAsphaltRoadTexture,
  createContactShadowDisc,
  createScaleRulerTexture,
} from './materials';
import { TEAM_MEMBERS } from '../data/slides';

export interface SimulationState {
  // Slide 3: Work
  workForce: number;
  workDistance: number;
  workAngle: number;
  workAnimProgress: number;
  // Slide 4: Energy
  energyMass: number;
  energyHeight: number;
  energyPhase: number;
  energyLiveKE: number;
  energyLivePE: number;
  energyLiveSpeed: number;
  // Slide 5: Work-Energy
  carMass: number;
  carSpeed: number;
  carInitialSpeed: number;
  carWorkTotal: number;
  carThrustFlash: number;
  // Slide 6: Conservation of Energy
  skateFriction: boolean;
  skateMass: number;
  skateMaxHeight: number;
  skatePhase: number;
  skateAmplitude: number;
  skateThermalLoss: number;
  skateLiveKE: number;
  skateLivePE: number;
  skateLiveTotal: number;
  // Slide 7: Momentum
  truckMass: number;
  truckVel: number;
  bikeMass: number;
  bikeVel: number;
  // Slide 8: Impulse
  impulseWithAirbag: boolean;
  impulseSpeed: number;
  impulseTime: number;
  impulseRunning: boolean;
  impulseShowBat: boolean;
  // Slide 9: Collisions
  collisionElastic: boolean;
  ball1Mass: number;
  ball1U: number;
  ball2Mass: number;
  ball2U: number;
  collisionTime: number;
  collisionPhase: 'approach' | 'after';
  collisionV1: number;
  collisionV2: number;
  collisionPBefore: number;
  collisionPAfter: number;
}

export interface SlideSceneHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number, state: SimulationState) => void;
}

export interface BuilderResources {
  contactShadowTex: THREE.CanvasTexture;
  metalBumpTex: THREE.CanvasTexture;
  maxAnisotropy: number;
  isSoftwareGl: boolean;
}

const _dummy = new THREE.Object3D();

/**
 * Helper: build a composite 5-ball Newton's Cradle assembly (frame + rods + metallic spheres).
 */
export function createNewtonsCradle(
  scale: number,
  resources: BuilderResources,
): {
  group: THREE.Group;
  pivots: THREE.Group[];
  updateSwing: (elapsed: number, amplitude?: number) => void;
} {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f1a33,
    roughness: 0.45,
    metalness: 0.65,
    bumpMap: resources.metalBumpTex,
    bumpScale: 0.01,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.18,
    metalness: 0.92,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.5,
  });
  const sphereMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.08,
    metalness: 0.98,
  });
  const goldSphereMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.14,
    metalness: 0.95,
  });
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.8,
  });

  // Base plinth (primary silhouette)
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.18, 1.35), baseMat);
  base.position.y = 0.09;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Luminous trim strip around plinth
  const trim = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.035, 1.39), accentMat);
  trim.position.y = 0.17;
  group.add(trim);

  // 4 corner posts + 2 top rails
  const postGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.05, 16);
  const railGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.48, 16);
  const postCoords = [
    [-1.2, -0.55],
    [1.2, -0.55],
    [-1.2, 0.55],
    [1.2, 0.55],
  ];
  for (const [px, pz] of postCoords) {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(px, 1.18, pz);
    post.castShadow = true;
    group.add(post);
  }
  for (const rz of [-0.55, 0.55]) {
    const rail = new THREE.Mesh(railGeo, frameMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0, 2.18, rz);
    group.add(rail);
  }

  // 5 swinging spheres with dual V-strings
  const pivots: THREE.Group[] = [];
  const ballRadius = 0.21;
  const spacing = ballRadius * 2.03;
  const stringLen = 1.42;
  const wireGeo = new THREE.CylinderGeometry(0.008, 0.008, Math.hypot(stringLen, 0.55), 8);
  const ballGeo = new THREE.SphereGeometry(ballRadius, 28, 24);

  for (let i = 0; i < 5; i++) {
    const pivot = new THREE.Group();
    pivot.position.set((i - 2) * spacing, 2.18, 0);

    const ball = new THREE.Mesh(
      ballGeo,
      i === 0 || i === 4 ? goldSphereMat : sphereMat,
    );
    ball.position.y = -stringLen;
    ball.castShadow = true;
    pivot.add(ball);

    const w1 = new THREE.Mesh(wireGeo, wireMat);
    w1.position.set(0, -stringLen / 2, -0.275);
    w1.rotation.x = Math.atan2(0.55, stringLen);
    pivot.add(w1);

    const w2 = new THREE.Mesh(wireGeo, wireMat);
    w2.position.set(0, -stringLen / 2, 0.275);
    w2.rotation.x = -Math.atan2(0.55, stringLen);
    pivot.add(w2);

    group.add(pivot);
    pivots.push(pivot);
  }

  group.scale.setScalar(scale);

  return {
    group,
    pivots,
    updateSwing: (elapsed: number, amplitude = 0.62) => {
      const wave = Math.sin(elapsed * 2.8);
      pivots[0].rotation.z = wave < 0 ? wave * amplitude : 0;
      pivots[4].rotation.z = wave > 0 ? wave * amplitude : 0;
      // Subtle sympathetic impulse on inner spheres
      pivots[1].rotation.z = wave < 0 ? wave * 0.03 : 0;
      pivots[3].rotation.z = wave > 0 ? wave * 0.03 : 0;
    },
  };
}

/**
 * Helper: procedural extruded involute-style gear geometry.
 */
function createGearGeometry(
  teeth: number,
  outerR: number,
  innerR: number,
  holeR: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.42;
    const a3 = a0 + step * 0.6;
    const pts: [number, number][] = [
      [Math.cos(a0) * innerR, Math.sin(a0) * innerR],
      [Math.cos(a1) * outerR, Math.sin(a1) * outerR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * innerR, Math.sin(a3) * innerR],
    ];
    if (i === 0) shape.moveTo(pts[0][0], pts[0][1]);
    else shape.lineTo(pts[0][0], pts[0][1]);
    shape.lineTo(pts[1][0], pts[1][1]);
    shape.lineTo(pts[2][0], pts[2][1]);
    shape.lineTo(pts[3][0], pts[3][1]);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, holeR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/**
 * Helper: composite 3D Glowing Vector Arrow (shaft + collar + cone head).
 */
export function createGlowingArrow(colorHex: number): {
  group: THREE.Group;
  setLength: (len: number) => void;
} {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.15,
    roughness: 0.25,
    metalness: 0.3,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: colorHex,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.8,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1, 16), mat);
  shaft.rotation.z = -Math.PI / 2;
  shaft.position.x = 0.5;
  group.add(shaft);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 10, 20), collarMat);
  collar.rotation.y = Math.PI / 2;
  collar.position.x = 1.0;
  group.add(collar);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.45, 20), mat);
  head.rotation.z = -Math.PI / 2;
  head.position.x = 1.22;
  group.add(head);

  return {
    group,
    setLength: (len: number) => {
      const clamped = Math.max(0.35, len);
      const shaftLen = Math.max(0.15, clamped - 0.45);
      shaft.scale.set(1, shaftLen, 1);
      shaft.position.x = shaftLen / 2;
      collar.position.x = shaftLen;
      head.position.x = shaftLen + 0.22;
    },
  };
}

/**
 * SLIDE 1: Title — Glowing Atom Orbital Model + Central Rotating Newton's Cradle + Particles
 */
export function buildTitleScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();

  // Central pedestal + Newton's cradle
  const pedestalMat = new THREE.MeshStandardMaterial({
    color: 0x0b1530,
    roughness: 0.5,
    metalness: 0.6,
    bumpMap: resources.metalBumpTex,
    bumpScale: 0.012,
  });
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.5, 0.24, 48), pedestalMat);
  pedestal.position.y = 0.12;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  const pedRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.25, 0.03, 12, 64),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    }),
  );
  pedRing.rotation.x = Math.PI / 2;
  pedRing.position.y = 0.25;
  group.add(pedRing);

  const cradle = createNewtonsCradle(0.86, resources);
  cradle.group.position.set(0, 0.24, 0);
  group.add(cradle.group);

  // 3 tilted glowing atomic orbital rings with orbiting electrons
  const orbitGroup = new THREE.Group();
  orbitGroup.position.set(0, 1.35, 0);
  group.add(orbitGroup);

  const orbitConfigs = [
    { rx: 0.42, rz: 0.25, color: 0x22d3ee, r: 3.1, speed: 0.9 },
    { rx: -0.55, rz: 0.68, color: 0x3b82f6, r: 3.5, speed: -0.72 },
    { rx: 1.05, rz: -0.42, color: 0xf5b942, r: 3.9, speed: 0.58 },
  ];

  const electrons: { mesh: THREE.Mesh; r: number; speed: number; parent: THREE.Group }[] = [];

  orbitConfigs.forEach((cfg) => {
    const ringPivot = new THREE.Group();
    ringPivot.rotation.set(cfg.rx, 0, cfg.rz);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.r, 0.022, 12, 96),
      new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 1.4,
        roughness: 0.2,
        metalness: 0.5,
      }),
    );
    ringPivot.add(ring);

    const electron = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 18, 16),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: cfg.color,
        emissiveIntensity: 2.0,
        roughness: 0.1,
      }),
    );
    ringPivot.add(electron);
    orbitGroup.add(ringPivot);
    electrons.push({ mesh: electron, r: cfg.r, speed: cfg.speed, parent: ringPivot });
  });

  // Instanced floating quantum particles
  const particleCount = 110;
  const pGeo = new THREE.OctahedronGeometry(0.036, 0);
  const pMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const particles = new THREE.InstancedMesh(pGeo, pMat, particleCount);
  particles.frustumCulled = false;
  const pData: { angle: number; radius: number; y: number; speed: number; scale: number }[] = [];
  for (let i = 0; i < particleCount; i++) {
    pData.push({
      angle: Math.random() * Math.PI * 2,
      radius: 3.0 + Math.random() * 2.8,
      y: 0.4 + Math.random() * 3.8,
      speed: (Math.random() * 0.22 + 0.08) * (i % 2 === 0 ? 1 : -1),
      scale: 0.55 + Math.random() * 0.75,
    });
  }
  group.add(particles);
  group.add(createContactShadowDisc(2.8, resources.contactShadowTex));

  return {
    group,
    update: (_dt, elapsed) => {
      cradle.group.rotation.y = elapsed * 0.22;
      cradle.updateSwing(elapsed, 0.58);

      orbitGroup.rotation.y = elapsed * 0.15;
      for (let i = 0; i < electrons.length; i++) {
        const e = electrons[i];
        const a = elapsed * e.speed * 1.4 + i * 2.1;
        e.mesh.position.set(Math.cos(a) * e.r, Math.sin(a) * e.r, 0);
      }

      for (let i = 0; i < particleCount; i++) {
        const p = pData[i];
        const a = p.angle + elapsed * p.speed;
        _dummy.position.set(
          Math.cos(a) * p.radius,
          p.y + Math.sin(elapsed * 1.2 + i) * 0.22,
          Math.sin(a) * p.radius,
        );
        _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        particles.setMatrixAt(i, _dummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;
    },
  };
}

/**
 * SLIDE 2: Our Team — Floating Rotating Precision Gears, Spheres & Orbit Rings
 */
export function buildTeamScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();

  const gearCyan = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.26,
    metalness: 0.88,
    bumpMap: resources.metalBumpTex,
    bumpScale: 0.015,
  });
  const gearGold = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.2,
    metalness: 0.94,
  });
  const gearSteel = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.32,
    metalness: 0.85,
  });

  const gears: { mesh: THREE.Mesh; speed: number }[] = [];
  const specs = [
    { teeth: 16, oR: 1.55, iR: 1.32, hR: 0.45, pos: [-2.8, 1.9, -3.2], mat: gearCyan, speed: 0.45 },
    { teeth: 12, oR: 1.15, iR: 0.95, hR: 0.34, pos: [-0.35, 2.6, -3.2], mat: gearGold, speed: -0.6 },
    { teeth: 18, oR: 1.7, iR: 1.46, hR: 0.52, pos: [2.5, 1.75, -3.4], mat: gearSteel, speed: 0.38 },
    { teeth: 10, oR: 0.95, iR: 0.78, hR: 0.26, pos: [4.7, 2.6, -3.2], mat: gearCyan, speed: -0.7 },
    { teeth: 14, oR: 1.25, iR: 1.05, hR: 0.38, pos: [-4.9, 2.65, -3.3], mat: gearGold, speed: -0.52 },
  ];

  for (const s of specs) {
    const geo = createGearGeometry(s.teeth, s.oR, s.iR, s.hR, 0.28);
    const mesh = new THREE.Mesh(geo, s.mat);
    mesh.position.set(s.pos[0], s.pos[1], s.pos[2]);
    mesh.castShadow = true;
    group.add(mesh);
    gears.push({ mesh, speed: s.speed });
  }

  // Concentric orbit rings & glossy floating spheres
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.025, 12, 96),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.2,
    }),
  );
  ring1.position.set(0, 1.55, -2.6);
  ring1.rotation.x = Math.PI / 2.6;
  group.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(5.6, 0.02, 12, 96),
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xf5b942,
      emissiveIntensity: 1.0,
    }),
  );
  ring2.position.set(0, 1.55, -2.6);
  ring2.rotation.set(Math.PI / 3.2, 0.3, -0.2);
  group.add(ring2);

  const spheres: { mesh: THREE.Mesh; base: THREE.Vector3; phase: number }[] = [];
  const sphereColors = [0x22d3ee, 0x3b82f6, 0xf5b942, 0x34d399];
  for (let i = 0; i < 8; i++) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22 + (i % 3) * 0.06, 24, 20),
      new THREE.MeshStandardMaterial({
        color: sphereColors[i % 4],
        roughness: 0.12,
        metalness: 0.9,
      }),
    );
    const base = new THREE.Vector3(
      (i - 3.5) * 1.65,
      0.55 + (i % 2) * 2.5,
      -2.2 - (i % 3) * 0.9,
    );
    mesh.position.copy(base);
    group.add(mesh);
    spheres.push({ mesh, base, phase: i * 0.9 });
  }

  // 4 floating 3D holographic metallic portrait medallions (exact original aspect ratio preserved)
  const texLoader = new THREE.TextureLoader();
  const medallions: {
    root: THREE.Group;
    orbitA: THREE.Mesh;
    orbitB: THREE.Mesh;
    baseY: number;
    phase: number;
  }[] = [];

  const medallionPositions: [number, number, number][] = [
    [-4.35, 2.75, -1.55],
    [-1.65, 3.08, -1.85],
    [1.65, 3.08, -1.85],
    [4.35, 2.75, -1.55],
  ];

  TEAM_MEMBERS.forEach((member, idx) => {
    const accentHex = new THREE.Color(member.accent).getHex();
    const medRoot = new THREE.Group();
    const [mx, my, mz] = medallionPositions[idx] || [0, 2.9, -1.7];
    medRoot.position.set(mx, my, mz);

    // Metallic turned bezel housing
    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.052, 16, 48),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 0.5,
        roughness: 0.22,
        metalness: 0.88,
      }),
    );
    medRoot.add(bezel);

    // Brushed titanium backing cylinder so medallion has real 3D thickness from any orbit angle
    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 0.09, 40),
      new THREE.MeshStandardMaterial({
        color: 0x0f1a33,
        roughness: 0.35,
        metalness: 0.85,
        bumpMap: resources.metalBumpTex,
        bumpScale: 0.01,
      }),
    );
    backing.rotation.x = Math.PI / 2;
    backing.position.z = -0.055;
    medRoot.add(backing);

    // Aspect-preserving circular portrait texture (MeshBasicMaterial keeps natural colors with zero specular glare)
    const photoMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
    });
    texLoader.load(member.photo, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = resources.maxAnisotropy;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      const img = tex.image as HTMLImageElement | undefined;
      if (img && img.width > 0 && img.height > 0) {
        const aspect = img.width / img.height;
        if (aspect < 1) {
          // Portrait image inside 1:1 disc: keep full width, frame upper face cleanly without stretching
          tex.repeat.set(1, aspect);
          tex.offset.set(0, Math.max(0, 1 - aspect));
        } else {
          tex.repeat.set(1 / aspect, 1);
          tex.offset.set((1 - 1 / aspect) * 0.5, 0);
        }
      }
      tex.needsUpdate = true;
      photoMat.map = tex;
      photoMat.needsUpdate = true;
    });

    const portraitDisc = new THREE.Mesh(new THREE.CircleGeometry(0.58, 48), photoMat);
    portraitDisc.position.z = 0.005;
    medRoot.add(portraitDisc);

    // Twin tilted glowing 3D orbital gyro rings around each portrait medallion
    const orbitA = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.015, 10, 48),
      new THREE.MeshStandardMaterial({
        color: accentHex,
        emissive: accentHex,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      }),
    );
    orbitA.rotation.set(0.65, 0.35, 0);
    medRoot.add(orbitA);

    const orbitB = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.011, 10, 48),
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: accentHex,
        emissiveIntensity: 0.6,
        roughness: 0.25,
      }),
    );
    orbitB.rotation.set(-0.55, -0.42, 0.3);
    medRoot.add(orbitB);

    group.add(medRoot);
    medallions.push({
      root: medRoot,
      orbitA,
      orbitB,
      baseY: my,
      phase: idx * 1.45,
    });
  });

  return {
    group,
    update: (_dt, elapsed) => {
      for (const g of gears) {
        g.mesh.rotation.z = elapsed * g.speed;
      }
      ring1.rotation.z = elapsed * 0.25;
      ring2.rotation.z = -elapsed * 0.18;
      for (const s of spheres) {
        s.mesh.position.y = s.base.y + Math.sin(elapsed * 1.4 + s.phase) * 0.28;
      }
      for (const m of medallions) {
        m.root.position.y = m.baseY + Math.sin(elapsed * 1.15 + m.phase) * 0.14;
        m.root.rotation.y = Math.sin(elapsed * 0.75 + m.phase) * 0.24;
        m.orbitA.rotation.z = elapsed * 0.8 + m.phase;
        m.orbitB.rotation.z = -elapsed * 0.62 + m.phase;
      }
    },
  };
}

/**
 * SLIDE 3: Work — Tilted/Flat Lab Track, Beveled Crate, Hydraulic Piston & Dynamic Force Arrow
 */
export function buildWorkScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(1.2, 0, 0);

  // Heavy lab base table
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.6,
    metalness: 0.5,
    bumpMap: resources.metalBumpTex,
    bumpScale: 0.01,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.2, 2.5), baseMat);
  base.position.y = 0.1;
  base.receiveShadow = true;
  group.add(base);

  // Pivot group for adjustable incline ramp (rotates from left hinge)
  const rampPivot = new THREE.Group();
  rampPivot.position.set(-2.9, 0.24, 0);
  group.add(rampPivot);

  const rulerTex = createScaleRulerTexture(resources.maxAnisotropy);
  const rampDeck = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.16, 2.0),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.55,
    }),
  );
  rampDeck.position.set(3.1, 0.08, 0);
  rampDeck.receiveShadow = true;
  rampDeck.castShadow = true;
  rampPivot.add(rampDeck);

  // Scale ruler strip offset +0.015 on top to avoid Z-fighting
  const rulerStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 0.36),
    new THREE.MeshStandardMaterial({
      map: rulerTex,
      roughness: 0.4,
      metalness: 0.2,
    }),
  );
  rulerStrip.rotation.x = -Math.PI / 2;
  rulerStrip.position.set(3.1, 0.175, 0.72);
  rampPivot.add(rulerStrip);

  // Side guide rails
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.7,
  });
  for (const rz of [-0.95, 0.95]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.08, 0.08), railMat);
    rail.position.set(3.1, 0.2, rz);
    rampPivot.add(rail);
  }

  // Support jack strut under right end of ramp
  const jackMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.25,
    metalness: 0.9,
  });
  const jack = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1, 16), jackMat);
  group.add(jack);

  // Composite beveled scientific cargo crate (6 distinct parts)
  const crate = new THREE.Group();
  const crateCore = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.76, 0.92),
    new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.52,
      metalness: 0.35,
    }),
  );
  crateCore.position.y = 0.44;
  crateCore.castShadow = true;
  crate.add(crateCore);

  // Metallic corner frame + top handle + gold mass badge
  const frameStripMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.92,
  });
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.98), frameStripMat);
  topCap.position.y = 0.84;
  crate.add(topCap);

  const bottomSkid = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.98), frameStripMat);
  bottomSkid.position.y = 0.04;
  crate.add(bottomSkid);

  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.24, 0.96),
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xd97706,
      emissiveIntensity: 0.4,
      roughness: 0.22,
      metalness: 0.85,
    }),
  );
  badge.position.y = 0.45;
  crate.add(badge);

  crate.position.set(1.2, 0.16, 0);
  rampPivot.add(crate);

  // Glowing horizontal force arrow + displacement ghost marker
  const forceArrow = createGlowingArrow(0x22d3ee);
  forceArrow.group.position.set(0.5, 0.62, 0);
  rampPivot.add(forceArrow.group);

  // Effective force component arrow (gold, along ramp)
  const effectiveArrow = createGlowingArrow(0xf5b942);
  effectiveArrow.group.position.set(1.72, 0.62, 0);
  rampPivot.add(effectiveArrow.group);

  group.add(createContactShadowDisc(3.5, resources.contactShadowTex));

  return {
    group,
    update: (dt, _elapsed, state) => {
      const rad = THREE.MathUtils.degToRad(state.workAngle);
      rampPivot.rotation.z = THREE.MathUtils.damp(rampPivot.rotation.z, rad, 7, dt);

      // Update hydraulic support jack height
      const tipX = -2.9 + Math.cos(rampPivot.rotation.z) * 5.6;
      const tipY = 0.24 + Math.sin(rampPivot.rotation.z) * 5.6;
      const jackH = Math.max(0.08, tipY - 0.18);
      jack.scale.set(1, jackH, 1);
      jack.position.set(tipX, 0.18 + jackH / 2, 0);

      // Animate crate smoothly sliding over configured distance
      state.workAnimProgress = (state.workAnimProgress + dt * 0.34) % 1;
      const ease = 0.5 - 0.5 * Math.cos(state.workAnimProgress * Math.PI * 2);
      const maxSlide = (state.workDistance / 10) * 3.8;
      const crateX = 1.15 + ease * maxSlide;
      crate.position.x = crateX;

      // Force arrow pulls/pushes horizontally (world horizontal) vs ramp angle
      const fLen = 0.75 + (state.workForce / 200) * 1.85;
      forceArrow.setLength(fLen);
      forceArrow.group.position.set(crateX - 0.52 - fLen, 0.62, 0);

      const { effectiveForce } = calculateWork(
        state.workForce,
        state.workDistance,
        state.workAngle,
      );
      const effLen = Math.max(0.35, (effectiveForce / 200) * 1.75);
      effectiveArrow.setLength(effLen);
      effectiveArrow.group.position.set(crateX + 0.52, 0.62, 0);
    },
  };
}

/**
 * SLIDE 4: Energy — Tall Laboratory Pendulum Rig + Live 3D KE (Red) & PE (Blue) Columns
 */
export function buildEnergyScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(1.25, 0, 0);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
    bumpMap: resources.metalBumpTex,
    bumpScale: 0.01,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x0f1a33,
    roughness: 0.52,
    metalness: 0.55,
  });

  // Heavy circular lab plinth
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.24, 48), baseMat);
  plinth.position.y = 0.12;
  plinth.receiveShadow = true;
  group.add(plinth);

  // A-frame twin towers + overhead axle
  const towerGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.1, 16);
  const leftTower = new THREE.Mesh(towerGeo, steelMat);
  leftTower.position.set(-1.35, 2.15, -0.5);
  leftTower.rotation.z = -0.14;
  leftTower.castShadow = true;
  group.add(leftTower);

  const rightTower = new THREE.Mesh(towerGeo, steelMat);
  rightTower.position.set(1.35, 2.15, -0.5);
  rightTower.rotation.z = 0.14;
  rightTower.castShadow = true;
  group.add(rightTower);

  const crossBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.4, 20), steelMat);
  crossBeam.rotation.z = Math.PI / 2;
  crossBeam.position.set(0, 4.1, -0.5);
  group.add(crossBeam);

  // Forward pivot arm
  const pivotArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 16), steelMat);
  pivotArm.rotation.x = Math.PI / 2;
  pivotArm.position.set(0, 4.1, 0);
  group.add(pivotArm);

  // Pendulum assembly
  const pivot = new THREE.Group();
  pivot.position.set(0, 4.1, 0.35);
  group.add(pivot);

  const rodLen = 2.9;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, rodLen, 14), steelMat);
  rod.position.y = -rodLen / 2;
  pivot.add(rod);

  // Composite pendulum bob (core sphere + equatorial energy ring + top collar)
  const bobGroup = new THREE.Group();
  bobGroup.position.y = -rodLen;
  const bobMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x2563eb,
    emissiveIntensity: 0.7,
    roughness: 0.14,
    metalness: 0.9,
  });
  const bobCore = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 24), bobMat);
  bobCore.castShadow = true;
  bobGroup.add(bobCore);

  const bobHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.04, 12, 36),
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xf5b942,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    }),
  );
  bobHalo.rotation.x = Math.PI / 2;
  bobGroup.add(bobHalo);
  pivot.add(bobGroup);

  // Swept arc guide under pendulum
  const arcCurve = new THREE.TorusGeometry(rodLen, 0.018, 10, 48, Math.PI * 0.72);
  const arcGuide = new THREE.Mesh(
    arcCurve,
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.5,
    }),
  );
  arcGuide.position.set(0, 4.1, 0.35);
  arcGuide.rotation.z = -Math.PI * 0.86;
  group.add(arcGuide);

  // 3D Glowing KE (Red-Orange) & PE (Electric Blue) energy columns on right side
  const barBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.8,
  });
  const keHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.14, 24), barBaseMat);
  keHousing.position.set(2.45, 0.07, 0.6);
  group.add(keHousing);

  const peHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.14, 24), barBaseMat);
  peHousing.position.set(3.2, 0.07, 0.6);
  group.add(peHousing);

  const keCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 1, 20),
    new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    }),
  );
  keCol.position.set(2.45, 0.64, 0.6);
  group.add(keCol);

  const peCol = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 1, 20),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    }),
  );
  peCol.position.set(3.2, 0.64, 0.6);
  group.add(peCol);

  group.add(createContactShadowDisc(3.2, resources.contactShadowTex));

  const keColor = new THREE.Color(0xf43f5e);
  const peColor = new THREE.Color(0x38bdf8);

  return {
    group,
    update: (dt, _elapsed, state) => {
      const maxAngle = THREE.MathUtils.clamp(
        0.25 + (state.energyHeight / 10) * 0.82,
        0.25,
        1.07,
      );
      const omega = Math.sqrt(GRAVITY / 3.2);
      state.energyPhase += dt * omega;
      const theta = maxAngle * Math.cos(state.energyPhase);
      pivot.rotation.z = theta;

      // Scale bob subtly with mass
      const bobScale = 0.72 + (state.energyMass / 20) * 0.65;
      bobGroup.scale.setScalar(bobScale);

      // Compute instantaneous normalized height (0 at bottom, 1 at peak swing)
      const hRatio = (1 - Math.cos(theta)) / Math.max(1e-4, 1 - Math.cos(maxAngle));
      const currentHeight = state.energyHeight * hRatio;
      const totalE = calculatePotentialEnergy(state.energyMass, state.energyHeight);
      const pe = calculatePotentialEnergy(state.energyMass, currentHeight);
      const ke = Math.max(0, totalE - pe);
      const speed = Math.sqrt((2 * ke) / Math.max(0.1, state.energyMass));

      state.energyLiveKE = ke;
      state.energyLivePE = pe;
      state.energyLiveSpeed = speed;

      // Color-blend the bob between blue (PE at peaks) and crimson-gold (KE at bottom)
      const keFrac = totalE > 0 ? ke / totalE : 0;
      bobMat.color.lerpColors(peColor, keColor, keFrac);
      bobMat.emissive.lerpColors(peColor, keColor, keFrac);

      // Scale 3D KE and PE columns
      const maxColH = 2.9;
      const peH = Math.max(0.08, (1 - keFrac) * maxColH * (0.4 + 0.6 * (state.energyHeight / 10)));
      const keH = Math.max(0.08, keFrac * maxColH * (0.4 + 0.6 * (state.energyHeight / 10)));

      keCol.scale.set(1, keH, 1);
      keCol.position.y = 0.14 + keH / 2;
      peCol.scale.set(1, peH, 1);
      peCol.position.y = 0.14 + peH / 2;
    },
  };
}

/**
 * SLIDE 5: Work–Energy Theorem — Composite 3D Futuristic Coupe on Moving Highway + Thrust Rings
 */
export function buildWorkEnergyScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(1.1, 0, 0);

  // Moving asphalt highway
  const roadTex = createAsphaltRoadTexture(resources.maxAnisotropy);
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 24),
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.78,
      metalness: 0.12,
    }),
  );
  road.rotation.x = -Math.PI / 2;
  road.rotation.z = Math.PI / 2;
  road.position.y = 0.03;
  road.receiveShadow = true;
  group.add(road);

  // Side light pylons scrolling with car speed
  const pylonCount = 12;
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const pylonGeo = new THREE.BoxGeometry(0.12, 1.35, 0.12);
  const pylons: THREE.Mesh[] = [];
  for (let i = 0; i < pylonCount; i++) {
    const m = new THREE.Mesh(pylonGeo, pylonMat);
    const side = i % 2 === 0 ? -2.05 : 2.05;
    m.position.set(-10 + Math.floor(i / 2) * 4, 0.68, side);
    group.add(m);
    pylons.push(m);
  }

  // Composite 10-part futuristic coupe car
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d4ed8,
    roughness: 0.18,
    metalness: 0.82,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.3,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0ea5e9,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.72,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.82,
    metalness: 0.1,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.2,
    metalness: 0.95,
  });

  // Lower chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.52, 1.48), bodyMat);
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = true;
  car.add(chassis);

  // Sculpted front hood slope
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 1.42), bodyMat);
  nose.position.set(1.38, 0.48, 0);
  nose.rotation.z = -0.18;
  car.add(nose);

  // Aerodynamic cabin canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.46, 1.24), glassMat);
  cabin.position.set(-0.15, 0.98, 0);
  car.add(cabin);

  // Rear wing spoiler
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 1.54), trimMat);
  spoiler.position.set(-1.55, 1.04, 0);
  car.add(spoiler);

  // Glowing LED headlight bar + tail light bar
  const headlight = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.12, 1.28),
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
    }),
  );
  headlight.position.set(1.82, 0.54, 0);
  car.add(headlight);

  const taillight = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.12, 1.32),
    new THREE.MeshStandardMaterial({
      color: 0xfca5a5,
      emissive: 0xef4444,
      emissiveIntensity: 2.0,
    }),
  );
  taillight.position.set(-1.62, 0.64, 0);
  car.add(taillight);

  // 4 rotating wheels with golden rims
  const wheels: THREE.Group[] = [];
  const wheelCoords = [
    [1.02, 0.34, 0.78],
    [1.02, 0.34, -0.78],
    [-1.02, 0.34, 0.78],
    [-1.02, 0.34, -0.78],
  ];
  const tireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 24);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 6);

  for (const [wx, wy, wz] of wheelCoords) {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(tireGeo, wheelMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    wg.add(rim);
    car.add(wg);
    wheels.push(wg);
  }

  // Glowing work-thrust energy cone behind car
  const thrustMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
    transparent: true,
    opacity: 0.0,
  });
  const thrustCone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.6, 20), thrustMat);
  thrustCone.rotation.z = Math.PI / 2;
  thrustCone.position.set(-2.4, 0.52, 0);
  car.add(thrustCone);

  // Forward velocity arrow above car
  const velArrow = createGlowingArrow(0x22d3ee);
  velArrow.group.position.set(0.4, 1.55, 0);
  car.add(velArrow.group);

  car.add(createContactShadowDisc(2.15, resources.contactShadowTex, 0.05));
  group.add(car);

  return {
    group,
    update: (dt, elapsed, state) => {
      const speed = state.carSpeed;
      // Scroll road texture & roadside pylons proportional to velocity
      roadTex.offset.y -= dt * speed * 0.22;
      for (const p of pylons) {
        p.position.x -= dt * speed * 0.55;
        if (p.position.x < -10) p.position.x += 24;
      }

      // Spin wheels
      const wheelRot = dt * speed * 1.4;
      for (const w of wheels) {
        w.rotation.z -= wheelRot;
      }

      // Subtle engine vibration & acceleration pitch
      car.position.y = Math.sin(elapsed * (6 + speed * 0.4)) * 0.012;
      car.rotation.z = THREE.MathUtils.damp(
        car.rotation.z,
        state.carThrustFlash > 0.05 ? 0.045 : 0,
        6,
        dt,
      );

      // Thrust pulse decay
      state.carThrustFlash = Math.max(0, state.carThrustFlash - dt * 1.8);
      thrustMat.opacity = state.carThrustFlash * 0.85;
      thrustCone.scale.set(1, 0.7 + state.carThrustFlash * 0.9, 1);

      // Update glowing velocity arrow length with KE/speed
      const ke = calculateKineticEnergy(state.carMass, speed);
      const arrowLen = 0.5 + Math.min(2.6, (speed / 40) * 2.4 + (ke > 0 ? 0.2 : 0));
      velArrow.setLength(arrowLen);
      velArrow.group.visible = speed > 0.2;
    },
  };
}
