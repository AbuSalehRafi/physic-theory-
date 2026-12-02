import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SLIDES } from '../data/slides';
import {
  createBlueprintFloorTexture,
  createBrushedMetalBumpTexture,
  createContactShadowTexture,
  disposeObjectTree,
} from './materials';
import {
  BuilderResources,
  SimulationState,
  SlideSceneHandle,
  buildEnergyScene,
  buildTeamScene,
  buildTitleScene,
  buildWorkEnergyScene,
  buildWorkScene,
} from './slideBuildersA';
import {
  buildCollisionsScene,
  buildConservationScene,
  buildImpulseScene,
  buildMomentumScene,
  buildSummaryScene,
  buildThankYouScene,
} from './slideBuildersB';

export function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createInitialSimulationState(): SimulationState {
  return {
    workForce: 90,
    workDistance: 6,
    workAngle: 18,
    workAnimProgress: 0,

    energyMass: 5,
    energyHeight: 6,
    energyPhase: 0,
    energyLiveKE: 0,
    energyLivePE: 294.3,
    energyLiveSpeed: 0,

    carMass: 1200,
    carSpeed: 8,
    carInitialSpeed: 8,
    carWorkTotal: 0,
    carThrustFlash: 0,

    skateFriction: false,
    skateMass: 65,
    skateMaxHeight: 4.5,
    skatePhase: 0,
    skateAmplitude: 1.0,
    skateThermalLoss: 0,
    skateLiveKE: 0,
    skateLivePE: 2869.4,
    skateLiveTotal: 2869.4,

    truckMass: 3200,
    truckVel: 14,
    bikeMass: 65,
    bikeVel: 14,

    impulseWithAirbag: true,
    impulseSpeed: 22,
    impulseTime: 0,
    impulseRunning: true,
    impulseShowBat: false,

    collisionElastic: true,
    ball1Mass: 4,
    ball1U: 8,
    ball2Mass: 2,
    ball2U: -2,
    collisionTime: 0,
    collisionPhase: 'approach',
    collisionV1: 0,
    collisionV2: 0,
    collisionPBefore: 28,
    collisionPAfter: 28,
  };
}

export class PhysicsLabEngine {
  readonly isSoftwareGl: boolean;
  readonly state: SimulationState;
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private resources: BuilderResources;
  private currentSlideIndex = 1;
  private activeHandle: SlideSceneHandle | null = null;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private disposed = false;

  // Smooth cinematic camera transition state (pre-allocated)
  private camTransitionActive = false;
  private targetCamPos = new THREE.Vector3(0, 2.2, 9.2);
  private targetLookAt = new THREE.Vector3(0, 0.3, 0);

  // Subtle ambient lab stars
  private starField: THREE.Points;

  private onTelemetry?: (state: SimulationState, slideIndex: number) => void;
  private telemetryAccum = 0;

  constructor(
    container: HTMLElement,
    onTelemetry?: (state: SimulationState, slideIndex: number) => void,
  ) {
    this.container = container;
    this.onTelemetry = onTelemetry;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.state = createInitialSimulationState();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.setAttribute('data-testid', 'physics-3d-canvas');
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL context loss resilience
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.stopLoop();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.startLoop();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060b1c);
    this.scene.fog = new THREE.FogExp2(0x060b1c, 0.036);

    // Mandatory studio environment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 120);
    this.camera.position.set(0, 2.2, 9.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 16;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.set(0, 0.3, 0);

    // Cancel scripted camera fly-in immediately when user grabs OrbitControls
    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });

    // Studio warm/cool 3-point lighting rig (<= 1 shadow caster)
    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x0b1228, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(6, 10, 7);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.05);
    rimLight.position.set(-7, 5, -6);
    this.scene.add(rimLight);

    const goldAccentLight = new THREE.PointLight(0xf5b942, 1.8, 18, 1.8);
    goldAccentLight.position.set(4, 3.2, -3);
    this.scene.add(goldAccentLight);

    // Shared procedural resources
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.resources = {
      contactShadowTex: createContactShadowTexture(),
      metalBumpTex: createBrushedMetalBumpTexture(maxAnisotropy),
      maxAnisotropy,
      isSoftwareGl: this.isSoftwareGl,
    };

    // Permanent blueprint laboratory floor
    const floorTex = createBlueprintFloorTexture(maxAnisotropy);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 54),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.72,
        metalness: 0.25,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle deep-space floating particle field
    const starPositions = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 34;
      starPositions[i * 3 + 1] = 0.5 + Math.random() * 14;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 30 - 4;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0x7dd3fc,
        size: 0.085,
        transparent: true,
        opacity: 0.55,
      }),
    );
    this.scene.add(this.starField);

    // UnrealBloomPass on real GPUs (skipped on software WebGL per threejs skill)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.52,
        0.45,
        0.78,
      );
      this.composer.addPass(this.bloomPass);
    }

    this.loadSlide(1, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.startLoop();
  }

  private buildSlideHandle(slideIndex: number): SlideSceneHandle {
    switch (slideIndex) {
      case 1:
        return buildTitleScene(this.resources);
      case 2:
        return buildTeamScene(this.resources);
      case 3:
        return buildWorkScene(this.resources);
      case 4:
        return buildEnergyScene(this.resources);
      case 5:
        return buildWorkEnergyScene(this.resources);
      case 6:
        return buildConservationScene(this.resources);
      case 7:
        return buildMomentumScene(this.resources);
      case 8:
        return buildImpulseScene(this.resources);
      case 9:
        return buildCollisionsScene(this.resources);
      case 10:
        return buildSummaryScene(this.resources);
      case 11:
      default:
        return buildThankYouScene(this.resources);
    }
  }

  loadSlide(slideIndex: number, immediateCamera = false): void {
    const clamped = Math.max(1, Math.min(SLIDES.length, slideIndex));
    this.currentSlideIndex = clamped;

    // Cleanly dispose previous slide geometry/materials to keep memory flat
    if (this.activeHandle) {
      this.scene.remove(this.activeHandle.group);
      disposeObjectTree(this.activeHandle.group);
      this.activeHandle = null;
    }

    const handle = this.buildSlideHandle(clamped);
    this.activeHandle = handle;
    this.scene.add(handle.group);

    const slideMeta = SLIDES[clamped - 1];
    this.targetCamPos.set(...slideMeta.cameraPos);
    this.targetLookAt.set(...slideMeta.cameraTarget);

    if (immediateCamera) {
      this.camera.position.copy(this.targetCamPos);
      this.controls.target.copy(this.targetLookAt);
      this.controls.update();
      this.camTransitionActive = false;
    } else {
      this.camTransitionActive = true;
    }

    // Trigger immediate telemetry sync
    if (this.onTelemetry) {
      this.onTelemetry(this.state, this.currentSlideIndex);
    }
  }

  resetCamera(): void {
    const slideMeta = SLIDES[this.currentSlideIndex - 1];
    this.targetCamPos.set(...slideMeta.cameraPos);
    this.targetLookAt.set(...slideMeta.cameraTarget);
    this.camTransitionActive = true;
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer && this.bloomPass) {
      this.composer.setSize(width, height);
      this.bloomPass.resolution.set(width, height);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.06, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // Gentle camera orbital drift on Title & Thank You when not manually dragging
    if (
      !this.camTransitionActive &&
      (this.currentSlideIndex === 1 || this.currentSlideIndex === 11) &&
      !this.isSoftwareGl
    ) {
      const a = dt * 0.08;
      const x = this.camera.position.x;
      const z = this.camera.position.z;
      this.camera.position.x = x * Math.cos(a) - z * Math.sin(a);
      this.camera.position.z = x * Math.sin(a) + z * Math.cos(a);
    }

    // Smooth exponential camera damping between slides
    if (this.camTransitionActive) {
      const alpha = 1 - Math.exp(-5.2 * dt);
      this.camera.position.lerp(this.targetCamPos, alpha);
      this.controls.target.lerp(this.targetLookAt, alpha);
      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.03 &&
        this.controls.target.distanceTo(this.targetLookAt) < 0.03
      ) {
        this.camera.position.copy(this.targetCamPos);
        this.controls.target.copy(this.targetLookAt);
        this.camTransitionActive = false;
      }
    }

    this.controls.update();
    this.starField.rotation.y = this.elapsed * 0.018;

    if (this.activeHandle) {
      this.activeHandle.update(dt, this.elapsed, this.state);
    }

    // Throttled telemetry updates (~10Hz) to keep DOM crisp and fast
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.1 && this.onTelemetry) {
      this.telemetryAccum = 0;
      this.onTelemetry(this.state, this.currentSlideIndex);
    }

    if (this.isSoftwareGl || !this.composer) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.composer.render();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private startLoop(): void {
    this.lastTime = performance.now();
    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(this.tick, 16);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private stopLoop(): void {
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop();
    window.removeEventListener('resize', this.handleResize);
    if (this.activeHandle) {
      disposeObjectTree(this.activeHandle.group);
    }
    this.resources.contactShadowTex.dispose();
    this.resources.metalBumpTex.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
