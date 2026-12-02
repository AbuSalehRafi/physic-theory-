import * as THREE from 'three';
import {
  calculateConservationPartition,
  calculateImpulseScenario,
  calculateMomentum,
  solveCollision1D,
} from '../physics/mechanics';
import {
  createContactShadowDisc,
  createFormulaRingTexture,
} from './materials';
import {
  BuilderResources,
  SimulationState,
  SlideSceneHandle,
  createGlowingArrow,
  createNewtonsCradle,
} from './slideBuildersA';

const _dummy = new THREE.Object3D();

/**
 * SLIDE 6: Conservation of Energy — Curved Half-Pipe + Composite Skateboard + Energy Trail + Friction Sparks
 */
export function buildConservationScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(1.2, 0, 0);

  const halfPipeRadius = 3.1;
  const halfPipeWidth = 2.4;

  // Build smooth curved half-pipe profile (ExtrudeGeometry)
  const rampShape = new THREE.Shape();
  const outerR = halfPipeRadius + 0.32;
  const segments = 32;
  const startAngle = -Math.PI * 0.88;
  const endAngle = -Math.PI * 0.12;

  for (let i = 0; i <= segments; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    const x = Math.cos(a) * halfPipeRadius;
    const y = halfPipeRadius + 0.35 + Math.sin(a) * halfPipeRadius;
    if (i === 0) rampShape.moveTo(x, y);
    else rampShape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    const x = Math.cos(a) * outerR;
    const y = halfPipeRadius + 0.35 + Math.sin(a) * outerR;
    rampShape.lineTo(x, y);
  }
  rampShape.closePath();

  const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
    depth: halfPipeWidth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  rampGeo.translate(0, 0, -halfPipeWidth / 2);

  const rampMesh = new THREE.Mesh(
    rampGeo,
    new THREE.MeshStandardMaterial({
      color: 0x162447,
      roughness: 0.42,
      metalness: 0.62,
      bumpMap: resources.metalBumpTex,
      bumpScale: 0.015,
    }),
  );
  rampMesh.receiveShadow = true;
  rampMesh.castShadow = true;
  group.add(rampMesh);

  // Glowing cyan coping rails on both top edges
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.3,
    roughness: 0.2,
    metalness: 0.8,
  });
  const copingGeo = new THREE.CylinderGeometry(0.06, 0.06, halfPipeWidth + 0.12, 16);
  for (const angle of [startAngle, endAngle]) {
    const coping = new THREE.Mesh(copingGeo, copingMat);
    coping.rotation.x = Math.PI / 2;
    coping.position.set(
      Math.cos(angle) * halfPipeRadius,
      halfPipeRadius + 0.35 + Math.sin(angle) * halfPipeRadius,
      0,
    );
    group.add(coping);
  }

  // Structural steel supports positioned cleanly underneath the outer half-pipe shoulders
  const supportMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.7,
  });
  for (const sx of [-2.75, 2.75]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.35, halfPipeWidth * 0.88), supportMat);
    leg.position.set(sx, 0.68, 0);
    group.add(leg);
  }

  // Composite 7-part Skateboard (deck + nose/tail kick + 2 trucks + 4 glowing urethane wheels)
  const board = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.07, 0.44),
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      roughness: 0.32,
      metalness: 0.35,
    }),
  );
  deck.position.y = 0.22;
  deck.castShadow = true;
  board.add(deck);

  const gripTape = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.02, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.05 }),
  );
  gripTape.position.y = 0.26;
  board.add(gripTape);

  const truckMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.95,
  });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.95,
    roughness: 0.28,
  });
  const wheelGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.08, 16);

  for (const tx of [-0.36, 0.36]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 10), truckMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(tx, 0.09, 0);
    board.add(axle);

    for (const tz of [-0.21, 0.21]) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(tx, 0.09, tz);
      board.add(wheel);
    }
  }
  group.add(board);

  // Energy trail ribbon (32 instanced glowing dots trailing behind skateboard)
  const trailCount = 32;
  const trailMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.065, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.85,
    }),
    trailCount,
  );
  trailMesh.frustumCulled = false;
  const trailHistory: THREE.Vector3[] = Array.from(
    { length: trailCount },
    () => new THREE.Vector3(0, 0.6, 0),
  );
  group.add(trailMesh);

  // Thermal friction sparks (instanced gold particles visible only when Friction ON)
  const sparkCount = 24;
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.045, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf97316,
      emissiveIntensity: 2.0,
    }),
    sparkCount,
  );
  sparks.frustumCulled = false;
  group.add(sparks);

  group.add(createContactShadowDisc(3.8, resources.contactShadowTex));

  return {
    group,
    update: (dt, elapsed, state) => {
      const maxArc = Math.PI * 0.34;
      if (state.skateFriction) {
        state.skateAmplitude = Math.max(0.02, state.skateAmplitude * Math.exp(-dt * 0.22));
      } else {
        state.skateAmplitude = THREE.MathUtils.damp(state.skateAmplitude, 1.0, 3.0, dt);
      }

      state.skatePhase += dt * 1.95;
      const angleOffset = Math.sin(state.skatePhase) * maxArc * state.skateAmplitude;
      const worldAngle = -Math.PI / 2 + angleOffset;

      const r = halfPipeRadius - 0.06;
      const bx = Math.cos(worldAngle) * r;
      const by = halfPipeRadius + 0.35 + Math.sin(worldAngle) * r;

      board.position.set(bx, by, 0);
      board.rotation.z = worldAngle + Math.PI / 2;

      // Exact conservation energy accounting
      const maxH = state.skateMaxHeight;
      const totalE = state.skateMass * 9.81 * maxH;
      const mechanicalRatio = state.skateAmplitude * state.skateAmplitude;
      const thermalLoss = state.skateFriction ? totalE * (1 - mechanicalRatio) : 0;
      const normalizedH =
        (1 - Math.cos(angleOffset)) / Math.max(1e-4, 1 - Math.cos(maxArc));
      const curH = maxH * normalizedH;

      const part = calculateConservationPartition(
        state.skateMass,
        maxH,
        curH,
        thermalLoss,
      );
      state.skateThermalLoss = part.thermal;
      state.skateLiveKE = part.kinetic;
      state.skateLivePE = part.potential;
      state.skateLiveTotal = part.total;

      // Update trail ring buffer
      trailHistory.pop();
      trailHistory.unshift(new THREE.Vector3(bx, by + 0.14, 0));
      for (let i = 0; i < trailCount; i++) {
        const pt = trailHistory[i];
        const s = Math.max(0.15, 1 - i / trailCount);
        _dummy.position.copy(pt);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        trailMesh.setMatrixAt(i, _dummy.matrix);
      }
      trailMesh.instanceMatrix.needsUpdate = true;

      // Update thermal sparks when friction is active
      sparks.visible = state.skateFriction && state.skateAmplitude > 0.06;
      if (sparks.visible) {
        for (let i = 0; i < sparkCount; i++) {
          const t = ((elapsed * 2.4 + i * 0.19) % 1);
          const spreadX = (Math.sin(i * 7.3) * 0.8) * t;
          const spreadZ = (Math.cos(i * 5.1) * 0.5) * t;
          _dummy.position.set(bx + spreadX, by + 0.08 + t * 0.9, spreadZ);
          _dummy.scale.setScalar(Math.max(0.05, 1 - t));
          _dummy.rotation.set(elapsed * 4 + i, i, 0);
          _dummy.updateMatrix();
          sparks.setMatrixAt(i, _dummy.matrix);
        }
        sparks.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

/**
 * SLIDE 7: Momentum — Composite Heavy Cargo Truck vs. Sleek Bicycle + Live Momentum Vectors
 */
export function buildMomentumScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(1.15, 0, 0);

  // Twin parallel laboratory velocity tracks
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x0f1a33,
    roughness: 0.6,
    metalness: 0.45,
  });
  for (const tz of [-1.2, 1.2]) {
    const lane = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.12, 1.7), trackMat);
    lane.position.set(0, 0.06, tz);
    lane.receiveShadow = true;
    group.add(lane);
  }

  // --- VEHICLE 1: Composite Heavy Cargo Truck (9 parts) ---
  const truck = new THREE.Group();
  truck.position.set(-1.1, 0.12, -1.2);

  const trailer = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.38, 1.2),
    new THREE.MeshStandardMaterial({
      color: 0x1e40af,
      roughness: 0.38,
      metalness: 0.6,
      bumpMap: resources.metalBumpTex,
      bumpScale: 0.015,
    }),
  );
  trailer.position.set(-0.62, 1.05, 0);
  trailer.castShadow = true;
  truck.add(trailer);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.64, 0.16, 1.22),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
    }),
  );
  stripe.position.set(-0.62, 1.05, 0);
  truck.add(stripe);

  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 1.12, 1.14),
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.8,
      clearcoat: 0.8,
    }),
  );
  cab.position.set(1.26, 0.9, 0);
  cab.castShadow = true;
  truck.add(cab);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.45, 1.02),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.1, metalness: 0.5 }),
  );
  windshield.position.set(1.74, 1.12, 0);
  truck.add(windshield);

  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.36, 0.86),
    new THREE.MeshStandardMaterial({ color: 0xf5b942, roughness: 0.25, metalness: 0.92 }),
  );
  grille.position.set(1.78, 0.62, 0);
  truck.add(grille);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 18);
  const truckWheels: THREE.Mesh[] = [];
  for (const wx of [-1.45, -0.55, 1.26]) {
    for (const wz of [-0.62, 0.62]) {
      const w = new THREE.Mesh(wheelGeo, tireMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.32, wz);
      truck.add(w);
      truckWheels.push(w);
    }
  }
  const truckArrow = createGlowingArrow(0x22d3ee);
  truckArrow.group.position.set(1.9, 0.95, 0);
  truck.add(truckArrow.group);
  group.add(truck);

  // --- VEHICLE 2: Composite Sleek Bicycle (8 parts) ---
  const bike = new THREE.Group();
  bike.position.set(-1.1, 0.12, 1.2);

  const bikeFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.22,
    metalness: 0.9,
  });
  const bikeWheelGeo = new THREE.TorusGeometry(0.36, 0.045, 12, 28);
  const bikeTireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const bikeHubMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.8,
  });

  const rearWheel = new THREE.Group();
  rearWheel.position.set(-0.62, 0.39, 0);
  rearWheel.add(new THREE.Mesh(bikeWheelGeo, bikeTireMat));
  rearWheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12), bikeHubMat));
  bike.add(rearWheel);

  const frontWheel = new THREE.Group();
  frontWheel.position.set(0.62, 0.39, 0);
  frontWheel.add(new THREE.Mesh(bikeWheelGeo, bikeTireMat));
  frontWheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12), bikeHubMat));
  bike.add(frontWheel);

  // Diamond frame tubes
  const tubeGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.85, 10);
  const topTube = new THREE.Mesh(tubeGeo, bikeFrameMat);
  topTube.rotation.z = Math.PI / 2;
  topTube.position.set(0, 0.85, 0);
  bike.add(topTube);

  const seatTube = new THREE.Mesh(tubeGeo, bikeFrameMat);
  seatTube.position.set(-0.24, 0.64, 0);
  seatTube.rotation.z = 0.25;
  bike.add(seatTube);

  const fork = new THREE.Mesh(tubeGeo, bikeFrameMat);
  fork.position.set(0.45, 0.68, 0);
  fork.rotation.z = 0.32;
  bike.add(fork);

  const handlebar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.56, 10),
    bikeFrameMat,
  );
  handlebar.rotation.x = Math.PI / 2;
  handlebar.position.set(0.32, 1.08, 0);
  bike.add(handlebar);

  const saddle = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.08, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
  );
  saddle.position.set(-0.34, 1.06, 0);
  bike.add(saddle);

  const bikeArrow = createGlowingArrow(0xf5b942);
  bikeArrow.group.position.set(1.12, 0.75, 0);
  bike.add(bikeArrow.group);
  group.add(bike);

  group.add(createContactShadowDisc(4.2, resources.contactShadowTex));

  return {
    group,
    update: (dt, elapsed, state) => {
      const pTruck = calculateMomentum(state.truckMass, state.truckVel);
      const pBike = calculateMomentum(state.bikeMass, state.bikeVel);

      // Visual scale of truck slightly reflects mass
      const truckScale = 0.88 + (state.truckMass / 5000) * 0.28;
      truck.scale.setScalar(truckScale);

      // Gentle dynamic motion along lane
      truck.position.x = -1.6 + Math.sin(elapsed * (0.4 + state.truckVel * 0.04)) * 0.35;
      bike.position.x = -1.1 + Math.sin(elapsed * (0.5 + state.bikeVel * 0.05)) * 0.45;

      for (const w of truckWheels) w.rotation.y -= dt * state.truckVel * 0.5;
      rearWheel.rotation.z -= dt * state.bikeVel * 0.9;
      frontWheel.rotation.z -= dt * state.bikeVel * 0.9;

      // Momentum vector length (log-blended so both truck & bike stay readable while truck dominates)
      const truckLen = Math.min(3.4, 0.45 + (pTruck / 150000) * 3.0);
      const bikeLen = Math.min(2.6, 0.35 + (pBike / 3000) * 1.45);

      truckArrow.setLength(truckLen);
      truckArrow.group.visible = pTruck > 1;
      bikeArrow.setLength(bikeLen);
      bikeArrow.group.visible = pBike > 1;
    },
  };
}

/**
 * SLIDE 8: Impulse — Crash-Test Sled with Articulated Dummy + Deploying Airbag Cushion
 */
export function buildImpulseScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(0.8, 0, 0);

  // Crash test sled rail
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.16, 2.2),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.55,
      metalness: 0.55,
    }),
  );
  rail.position.y = 0.08;
  rail.receiveShadow = true;
  group.add(rail);

  // Reinforced yellow/black crash barrier on right end
  const barrier = new THREE.Group();
  barrier.position.set(2.85, 0.16, 0);
  const barrierWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 2.2, 2.1),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.72,
    }),
  );
  barrierWall.position.y = 1.1;
  barrierWall.castShadow = true;
  barrier.add(barrierWall);

  const hazardPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 1.9, 1.9),
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    }),
  );
  hazardPlate.position.set(-0.34, 1.05, 0);
  barrier.add(hazardPlate);
  group.add(barrier);

  // Crash-test sled + seat + steering wheel + articulated crash-test dummy (10 parts)
  const sled = new THREE.Group();
  sled.position.set(-2.4, 0.18, 0);

  const sledDeck = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.22, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.72 }),
  );
  sledDeck.position.y = 0.18;
  sledDeck.castShadow = true;
  sled.add(sledDeck);

  const seatBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.95, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 }),
  );
  seatBack.position.set(-0.52, 0.74, 0);
  seatBack.rotation.z = 0.16;
  sled.add(seatBack);

  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.72, 1.18),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 }),
  );
  dash.position.set(0.82, 0.64, 0);
  sled.add(dash);

  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.032, 10, 24),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 }),
  );
  wheelRim.position.set(0.58, 0.94, 0);
  wheelRim.rotation.y = Math.PI / 2;
  wheelRim.rotation.x = 0.35;
  sled.add(wheelRim);

  // Inflatable Airbag cushion mounted inside steering wheel
  const airbagMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
    roughness: 0.45,
    metalness: 0.05,
    transparent: true,
    opacity: 0.86,
  });
  const airbag = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), airbagMat);
  airbag.position.set(0.42, 0.98, 0);
  airbag.scale.set(0.01, 0.01, 0.01);
  sled.add(airbag);

  // Articulated crash-test dummy (pivots forward from hip on impact)
  const dummyPivot = new THREE.Group();
  dummyPivot.position.set(-0.22, 0.42, 0);
  const dummyMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.35,
    metalness: 0.4,
  });
  const dummyJointMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.5,
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.44, 8, 16), dummyMat);
  torso.position.y = 0.38;
  torso.castShadow = true;
  dummyPivot.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 18), dummyMat);
  head.position.y = 0.84;
  head.castShadow = true;
  dummyPivot.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), dummyJointMat);
  visor.position.set(0.11, 0.86, 0);
  dummyPivot.add(visor);
  sled.add(dummyPivot);

  // Impact shock flash ring at barrier
  const shockMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 2.0,
    transparent: true,
    opacity: 0,
  });
  const shockRing = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 12, 36), shockMat);
  shockRing.rotation.y = Math.PI / 2;
  shockRing.position.set(2.45, 0.85, 0);
  group.add(shockRing);

  group.add(sled);
  group.add(createContactShadowDisc(3.8, resources.contactShadowTex));

  return {
    group,
    update: (dt, _elapsed, state) => {
      if (state.impulseRunning) {
        state.impulseTime += dt;
        if (state.impulseTime > 2.6) {
          // Loop cleanly so user always sees live motion
          state.impulseTime = 0;
        }
      }

      const t = state.impulseTime;
      const scenario = calculateImpulseScenario(70, state.impulseSpeed, state.impulseWithAirbag);
      const impactStart = 0.85;
      const stopDuration = state.impulseWithAirbag ? 0.55 : 0.11;

      if (t < impactStart) {
        const p = t / impactStart;
        sled.position.x = THREE.MathUtils.lerp(-2.5, 1.3, p);
        dummyPivot.rotation.z = 0;
        airbag.scale.setScalar(0.01);
        shockMat.opacity = 0;
      } else {
        const impactT = Math.min(1, (t - impactStart) / stopDuration);
        const decel = 1 - (1 - impactT) * (1 - impactT);
        sled.position.x = 1.3 + decel * (state.impulseWithAirbag ? 0.22 : 0.08);

        if (state.impulseWithAirbag) {
          // Smooth cushion deployment catches dummy gently
          const inflate = Math.sin(Math.min(1, impactT * 1.4) * Math.PI * 0.5);
          airbag.scale.set(1.05 * inflate, 0.95 * inflate, 1.15 * inflate);
          dummyPivot.rotation.z = -0.34 * Math.sin(impactT * Math.PI * 0.65);
          shockMat.color.setHex(0x22d3ee);
          shockMat.emissive.setHex(0x22d3ee);
          shockMat.opacity = Math.max(0, (1 - impactT) * 0.5);
        } else {
          // Abrupt high-G whip without airbag
          airbag.scale.setScalar(0.01);
          const whip = impactT < 0.5 ? impactT * 2 : 1 - (impactT - 0.5) * 0.4;
          dummyPivot.rotation.z = -0.78 * whip;
          shockMat.color.setHex(0xf43f5e);
          shockMat.emissive.setHex(0xf43f5e);
          shockMat.opacity = Math.max(0, (1 - impactT) * 1.0);
        }
        shockRing.scale.setScalar(0.6 + impactT * 0.9 + (scenario.peakForceN > 20000 ? 0.25 : 0));
      }
    },
  };
}

/**
 * SLIDE 9: Conservation of Momentum — Realistic Newton's Cradle + Slate-Bed Billiard Collision Track
 */
export function buildCollisionsScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(1.15, 0, 0);

  // Rear: Realistic 5-ball metallic Newton's cradle
  const cradle = createNewtonsCradle(0.75, resources);
  cradle.group.position.set(0, 0.05, -1.75);
  group.add(cradle.group);

  // Front: Slate-bed billiard collision rail (5 parts)
  const tableGroup = new THREE.Group();
  tableGroup.position.set(0, 0, 0.95);

  const tableBase = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.24, 1.9),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.65 }),
  );
  tableBase.position.y = 0.12;
  tableBase.receiveShadow = true;
  tableGroup.add(tableBase);

  const felt = new THREE.Mesh(
    new THREE.BoxGeometry(6.3, 0.05, 1.45),
    new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.88, metalness: 0.05 }),
  );
  felt.position.y = 0.26;
  felt.receiveShadow = true;
  tableGroup.add(felt);

  const bumperMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 0.6,
    roughness: 0.25,
    metalness: 0.8,
  });
  for (const bz of [-0.78, 0.78]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.16, 0.1), bumperMat);
    rail.position.set(0, 0.34, bz);
    tableGroup.add(rail);
  }

  // Two glossy colliding billiard spheres with glowing equatorial stripes
  const ball1Group = new THREE.Group();
  const ball1Core = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 28, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
    }),
  );
  ball1Core.castShadow = true;
  ball1Group.add(ball1Core);
  const ball1Stripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.325, 0.025, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.0 }),
  );
  ball1Group.add(ball1Stripe);
  ball1Group.position.set(-1.9, 0.6, 0);
  tableGroup.add(ball1Group);

  const ball2Group = new THREE.Group();
  const ball2Core = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 28, 24),
    new THREE.MeshPhysicalMaterial({
      color: 0xf5b942,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
    }),
  );
  ball2Core.castShadow = true;
  ball2Group.add(ball2Core);
  const ball2Stripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.325, 0.025, 10, 28),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 1.0 }),
  );
  ball2Group.add(ball2Stripe);
  ball2Group.position.set(1.4, 0.6, 0);
  tableGroup.add(ball2Group);

  // Collision spark flash
  const impactGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.5,
    transparent: true,
    opacity: 0,
  });
  const impactFlash = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 16), impactGlowMat);
  impactFlash.position.set(0, 0.6, 0);
  tableGroup.add(impactFlash);

  group.add(tableGroup);
  group.add(createContactShadowDisc(4.0, resources.contactShadowTex));

  return {
    group,
    update: (dt, elapsed, state) => {
      cradle.updateSwing(elapsed, 0.56);

      // Compute exact 1D collision outcome
      const outcome = solveCollision1D(
        state.ball1Mass,
        state.ball1U,
        state.ball2Mass,
        state.ball2U,
        state.collisionElastic,
      );
      state.collisionV1 = outcome.v1;
      state.collisionV2 = outcome.v2;
      state.collisionPBefore = outcome.momentumBefore;
      state.collisionPAfter = outcome.momentumAfter;

      // Mass-proportional sphere radius
      const s1 = 0.72 + (state.ball1Mass / 8) * 0.55;
      const s2 = 0.72 + (state.ball2Mass / 8) * 0.55;
      ball1Group.scale.setScalar(s1);
      ball2Group.scale.setScalar(s2);
      const r1 = 0.32 * s1;
      const r2 = 0.32 * s2;
      ball1Group.position.y = 0.285 + r1;
      ball2Group.position.y = 0.285 + r2;

      // Cycle collision animation: 0..1.1s approach, 1.1..2.6s post-collision
      state.collisionTime = (state.collisionTime + dt) % 2.9;
      const tHit = 1.1;
      const contactX = 0;

      if (state.collisionTime < tHit) {
        state.collisionPhase = 'approach';
        const rem = tHit - state.collisionTime;
        const speedScale = 0.2;
        const x1 = THREE.MathUtils.clamp(contactX - r1 - state.ball1U * rem * speedScale, -2.7, contactX - r1);
        const x2 = THREE.MathUtils.clamp(contactX + r2 - state.ball2U * rem * speedScale, contactX + r2, 2.7);
        ball1Group.position.x = x1;
        ball2Group.position.x = x2;
        impactGlowMat.opacity = 0;
      } else {
        state.collisionPhase = 'after';
        const since = state.collisionTime - tHit;
        const speedScale = 0.2;
        const x1 = THREE.MathUtils.clamp(contactX - r1 + outcome.v1 * since * speedScale, -2.75, 2.75);
        const x2 = THREE.MathUtils.clamp(contactX + r2 + outcome.v2 * since * speedScale, -2.75, 2.75);
        ball1Group.position.x = x1;
        ball2Group.position.x = x2;

        const flash = Math.max(0, 1 - since * 3.5);
        impactGlowMat.opacity = flash * 0.75;
        impactFlash.scale.setScalar(0.5 + (1 - flash) * 1.1);
        impactFlash.position.x = contactX;
      }
    },
  };
}

/**
 * SLIDE 10: Quick Summary — Rotating Holographic Formula Ring & Gyroscope Core
 */
export function buildSummaryScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(0, 1.75, -0.5);

  const ringTex = createFormulaRingTexture(
    [
      'W = F·d·cosθ',
      'KE = ½mv²',
      'PE = mgh',
      'KE + PE = const',
      'p = m·v',
      'J = F·Δt = Δp',
    ],
    resources.maxAnisotropy,
  );

  const holoCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(3.85, 3.85, 0.78, 64, 1, true),
    new THREE.MeshBasicMaterial({
      map: ringTex,
      transparent: true,
      opacity: 0.95,
      side: THREE.FrontSide,
      depthWrite: false,
    }),
  );
  group.add(holoCylinder);

  // Inner concentric golden & cyan gyroscopic rings
  const gyro1 = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.045, 14, 72),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.85,
    }),
  );
  group.add(gyro1);

  const gyro2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.04, 14, 72),
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xd97706,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.9,
    }),
  );
  group.add(gyro2);

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.82, 1),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x1d4ed8,
      emissiveIntensity: 1.1,
      roughness: 0.18,
      metalness: 0.88,
      wireframe: false,
    }),
  );
  group.add(core);

  const wireCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.02, 1),
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    }),
  );
  group.add(wireCore);

  return {
    group,
    update: (_dt, elapsed) => {
      holoCylinder.rotation.y = elapsed * 0.22;
      gyro1.rotation.set(elapsed * 0.45, elapsed * 0.3, 0);
      gyro2.rotation.set(-elapsed * 0.35, elapsed * 0.55, 0.4);
      core.rotation.y = -elapsed * 0.5;
      wireCore.rotation.set(elapsed * 0.25, elapsed * 0.4, 0);
    },
  };
}

/**
 * SLIDE 11: Thank You — Spinning Glowing Atom + Fireworks-like Particle Bursts
 */
export function buildThankYouScene(resources: BuilderResources): SlideSceneHandle {
  const group = new THREE.Group();
  group.position.set(0, 1.5, 0);

  // Spinning luminous atom core
  const nucleus = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 28, 24),
    new THREE.MeshStandardMaterial({
      color: 0xf5b942,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.85,
    }),
  );
  group.add(nucleus);

  const orbits: THREE.Mesh[] = [];
  const colors = [0x22d3ee, 0x3b82f6, 0xf5b942];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.65 + i * 0.28, 0.032, 12, 72),
      new THREE.MeshStandardMaterial({
        color: colors[i],
        emissive: colors[i],
        emissiveIntensity: 1.4,
      }),
    );
    ring.rotation.set(i * 0.9, i * 0.7, 0);
    group.add(ring);
    orbits.push(ring);
  }

  // Fireworks-like radial instanced particle burst shells
  const burstCount = 160;
  const sparkMesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.065, 0),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
    burstCount,
  );
  sparkMesh.frustumCulled = false;

  const burstData: {
    dir: THREE.Vector3;
    phaseOffset: number;
    speed: number;
    shell: number;
  }[] = [];
  const palette = [
    new THREE.Color(0x22d3ee),
    new THREE.Color(0xf5b942),
    new THREE.Color(0x60a5fa),
    new THREE.Color(0x34d399),
  ];

  for (let i = 0; i < burstCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2 * Math.PI;
    const phi = Math.acos(2 * v - 1);
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi),
      Math.sin(phi) * Math.sin(theta),
    );
    burstData.push({
      dir,
      phaseOffset: (i % 4) * 0.25 + Math.random() * 0.06,
      speed: 2.8 + Math.random() * 2.2,
      shell: i % 4,
    });
    sparkMesh.setColorAt(i, palette[i % palette.length]);
  }
  if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
  group.add(sparkMesh);

  const shadow = createContactShadowDisc(2.8, resources.contactShadowTex, -1.48);
  group.add(shadow);

  return {
    group,
    update: (_dt, elapsed) => {
      nucleus.rotation.y = elapsed * 0.8;
      orbits[0].rotation.z = elapsed * 0.9;
      orbits[1].rotation.x = elapsed * 0.75;
      orbits[2].rotation.y = -elapsed * 0.65;

      for (let i = 0; i < burstCount; i++) {
        const b = burstData[i];
        const t = (elapsed * 0.42 + b.phaseOffset) % 1;
        const dist = 0.6 + Math.pow(t, 0.7) * b.speed;
        const gravityDrop = -0.65 * t * t;
        const scale = Math.sin(t * Math.PI) * 1.15;

        _dummy.position.set(
          b.dir.x * dist,
          b.dir.y * dist + gravityDrop,
          b.dir.z * dist,
        );
        _dummy.scale.setScalar(Math.max(0.02, scale));
        _dummy.rotation.set(elapsed * 3 + i, elapsed * 2, 0);
        _dummy.updateMatrix();
        sparkMesh.setMatrixAt(i, _dummy.matrix);
      }
      sparkMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
