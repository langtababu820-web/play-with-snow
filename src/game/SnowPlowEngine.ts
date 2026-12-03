import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { synthAudio } from '../audio/synthAudio';
import { getBlockForRound } from './levels';
import {
  createPerimeterForest,
  createSnowplowTruck,
  createStreetLamp,
  createTownBuilding,
  createTownPerimeterFence,
  SnowplowRig,
} from './models';
import { SnowGrid } from './snowGrid';
import { createRoadSurfaceTexture, createSnowSurfaceTexture } from './textures';
import {
  BuildingFootprint,
  GamePhase,
  HudSnapshot,
  PlowUpgrades,
  TownBlockConfig,
} from './types';

interface SnowChunkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface AmbientFlake {
  x: number;
  y: number;
  z: number;
  speed: number;
  driftPhase: number;
}

interface ActiveMound {
  x: number;
  z: number;
  radius: number;
  cleared: boolean;
  group: THREE.Group;
}

interface ChimneyEmitter {
  x: number;
  y: number;
  z: number;
}

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
  scale: number;
}

export interface TouchControlsState {
  throttle: number; // -1..1
  steer: number;    // -1..1
  drift: boolean;
}

// Pre-allocated scratch math objects (zero GC in render loop)
const _dummy = new THREE.Object3D();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();

const COMBO_STEPS = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0];

export class SnowPlowEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private sunLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private levelGroup = new THREE.Group();
  private snowTexture: THREE.CanvasTexture;
  private snowGrid: SnowGrid | null = null;
  private roadMesh: THREE.Mesh | null = null;
  private roadTexture: THREE.CanvasTexture | null = null;

  private truck: SnowplowRig;
  private currentBlock: TownBlockConfig;
  private activeMounds: ActiveMound[] = [];
  private chimneys: ChimneyEmitter[] = [];

  // Particle pools (InstancedMesh)
  private snowParticles: SnowChunkParticle[] = [];
  private snowParticleMesh: THREE.InstancedMesh;
  private ambientFlakes: AmbientFlake[] = [];
  private ambientFlakeMesh: THREE.InstancedMesh;
  private smokePuffs: SmokePuff[] = [];
  private smokeMesh: THREE.InstancedMesh;
  private smokeTimer = 0;

  // Skid / drift tire tracks (InstancedMesh)
  private trackMesh: THREE.InstancedMesh;
  private trackIndex = 0;
  private trackTimer = 0;
  private readonly maxTracks = 260;

  // Truck physics state
  private truckPos = new THREE.Vector3(0, 0, 18);
  private truckVel = new THREE.Vector2(0, 0);
  private truckHeading = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private bumpCooldown = 0;
  private shakeIntensity = 0;

  // Input state
  private keys = new Set<string>();
  private touchControls: TouchControlsState = { throttle: 0, steer: 0, drift: false };

  // Game & progression state
  private phase: GamePhase = 'title';
  private roundIndex = 0;
  private upgrades: PlowUpgrades = {
    bladeWidth: 1,
    enginePower: 1,
    saltSpreader: 0,
    driftGrip: 1,
  };
  private timeRemaining = 65;
  private lastTickSecond = -1;
  private score = 0;
  private roundScore = 0;
  private coins = 0;
  private comboIndex = 0;
  private comboTimer = 0;
  private driftCharge = 0;
  private maxComboReached = 1.0;
  private moundsCleared = 0;
  private lastRoundCoinsEarned = 0;
  private lastTimeBonus = 0;
  private lastPerfectBonus = 0;
  private cleanStreakAlert: string | null = null;
  private cleanStreakTimer = 0;

  // Camera
  private zoomFactor = 1.0;
  private readonly baseFrustum = 24;
  private titleOrbitAngle = 0.65;

  // Loop management
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private hudEmitTimer = 0;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Detect software WebGL
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    // Scene & cozy golden-twilight winter atmosphere
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xb8cee4);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xb8cee4, 0.0085);

    // Mandatory studio environment map for metallic plow/chrome gleam
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // True Isometric Orthographic Camera
    const aspect = width / height;
    this.camera = new THREE.OrthographicCamera(
      (-this.baseFrustum * aspect) / 2,
      (this.baseFrustum * aspect) / 2,
      this.baseFrustum / 2,
      -this.baseFrustum / 2,
      0.5,
      200
    );
    this.camera.position.set(24, 25, 24);
    this.camera.lookAt(0, 0, 0);

    // Warm/cool 3-point winter lighting rig
    const hemi = new THREE.HemisphereLight(0xcde4ff, 0x3b4d63, 0.92);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffe1b0, 1.85);
    this.sunLight.position.set(28, 38, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x9bc7ff, 0.55);
    rimLight.position.set(-25, 16, -24);
    this.scene.add(rimLight);

    // Infinite snowy alpine outer horizon plane
    this.snowTexture = createSnowSurfaceTexture(this.maxAnisotropy);
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 320),
      new THREE.MeshStandardMaterial({
        color: 0xe6eff8,
        roughness: 0.85,
        metalness: 0.02,
      })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.08;
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    this.scene.add(this.levelGroup);

    // Hero Snowplow Truck
    this.truck = createSnowplowTruck();
    this.truck.applyUpgrades(this.upgrades);
    this.scene.add(this.truck.root);

    // Particle InstancedMeshes
    const chunkGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const chunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.7,
    });
    this.snowParticleMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, 220);
    this.snowParticleMesh.frustumCulled = false;
    for (let i = 0; i < 220; i++) {
      this.snowParticles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.6,
        scale: 1,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.snowParticleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.snowParticleMesh);

    // Ambient gentle falling snow
    const flakeGeo = new THREE.SphereGeometry(0.09, 5, 5);
    const flakeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
    });
    this.ambientFlakeMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, 240);
    this.ambientFlakeMesh.frustumCulled = false;
    for (let i = 0; i < 240; i++) {
      this.ambientFlakes.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 26,
        z: (Math.random() - 0.5) * 90,
        speed: 2.2 + Math.random() * 2.1,
        driftPhase: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.ambientFlakeMesh);

    // Cozy chimney smoke puffs
    const smokeGeo = new THREE.SphereGeometry(0.32, 7, 7);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0xeef3f9,
      transparent: true,
      opacity: 0.45,
      roughness: 1,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, 60);
    this.smokeMesh.frustumCulled = false;
    for (let i = 0; i < 60; i++) {
      this.smokePuffs.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        life: 0,
        maxLife: 3.5,
        scale: 1,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.smokeMesh);

    // Drift tire skid marks
    const trackGeo = new THREE.PlaneGeometry(0.34, 0.85);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: 0x1a222d,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.trackMesh = new THREE.InstancedMesh(trackGeo, trackMat, this.maxTracks);
    this.trackMesh.frustumCulled = false;
    for (let i = 0; i < this.maxTracks; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.trackMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.trackMesh);

    // Load initial round 0 town block for live animated title backdrop
    this.currentBlock = getBlockForRound(0);
    this.buildLevel(this.currentBlock);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.attachEvents();
    this.emitHud();
    this.scheduleNextTick();
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.updateCameraProjection(width, height);
  };

  private updateCameraProjection(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    const frustum = this.baseFrustum / this.zoomFactor;
    this.camera.left = (-frustum * aspect) / 2;
    this.camera.right = (frustum * aspect) / 2;
    this.camera.top = frustum / 2;
    this.camera.bottom = -frustum / 2;
    this.camera.updateProjectionMatrix();
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }
    this.keys.add(code);
    synthAudio.init();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  public setTouchControls(next: TouchControlsState): void {
    this.touchControls = next;
    synthAudio.init();
  }

  public setZoom(delta: number): void {
    this.zoomFactor = THREE.MathUtils.clamp(this.zoomFactor + delta, 0.72, 1.45);
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.updateCameraProjection(width, height);
  }

  public startRound(roundIdx: number): void {
    synthAudio.init();
    this.roundIndex = roundIdx;
    this.currentBlock = getBlockForRound(roundIdx);
    this.buildLevel(this.currentBlock);

    this.phase = 'playing';
    this.timeRemaining = this.currentBlock.durationSec;
    this.lastTickSecond = Math.ceil(this.timeRemaining);
    this.roundScore = 0;
    this.comboIndex = 0;
    this.comboTimer = 0;
    this.driftCharge = 0;
    this.maxComboReached = 1.0;
    this.moundsCleared = 0;
    this.cleanStreakAlert = null;
    this.cleanStreakTimer = 0;

    // Clear initial patch directly beneath truck spawn
    if (this.snowGrid) {
      const sinH = Math.sin(this.truckHeading);
      const cosH = Math.cos(this.truckHeading);
      this.snowGrid.plowCircle(
        this.truckPos.x - sinH * 2.1,
        this.truckPos.z - cosH * 2.1,
        1.7,
        cosH,
        -sinH,
        false
      );
    }

    synthAudio.playRoundStart();
    this.emitHud();
  }

  public applyUpgrades(upgrades: PlowUpgrades, newCoins: number): void {
    this.upgrades = { ...upgrades };
    this.coins = newCoins;
    this.truck.applyUpgrades(this.upgrades);
    synthAudio.playUpgrade();
    this.emitHud();
  }

  private buildLevel(block: TownBlockConfig): void {
    // Clear previous level objects cleanly
    while (this.levelGroup.children.length > 0) {
      const child = this.levelGroup.children[0];
      this.levelGroup.remove(child);
    }
    if (this.snowGrid) {
      this.snowGrid.dispose();
      this.snowGrid = null;
    }
    if (this.roadTexture) {
      this.roadTexture.dispose();
      this.roadTexture = null;
    }
    if (this.roadMesh) {
      this.roadMesh.geometry.dispose();
      (this.roadMesh.material as THREE.Material).dispose();
      this.roadMesh = null;
    }

    // Reset skid tracks
    for (let i = 0; i < this.maxTracks; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.trackMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.trackMesh.instanceMatrix.needsUpdate = true;
    this.trackIndex = 0;

    // 1. Road & Cobblestone base surface
    this.roadTexture = createRoadSurfaceTexture(
      block.worldSize,
      block.buildings,
      this.maxAnisotropy
    );
    const roadGeo = new THREE.PlaneGeometry(block.worldSize, block.worldSize);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTexture,
      roughness: 0.42, // Slight icy wet sheen when cleared!
      metalness: 0.1,
    });
    this.roadMesh = new THREE.Mesh(roadGeo, roadMat);
    this.roadMesh.position.y = 0.0;
    this.roadMesh.receiveShadow = true;
    this.levelGroup.add(this.roadMesh);

    // 2. Dynamic 3D Snow Blanket
    this.snowGrid = new SnowGrid(
      block.worldSize,
      block.buildings,
      block.snowDepthMultiplier,
      this.snowTexture
    );
    this.levelGroup.add(this.snowGrid.mesh);

    // 3. Buildings & Chimneys
    this.chimneys = [];
    for (const b of block.buildings) {
      const { group, chimneyTop } = createTownBuilding(b, this.maxAnisotropy);
      this.levelGroup.add(group);
      if (chimneyTop) {
        this.chimneys.push({ x: chimneyTop.x, y: chimneyTop.y, z: chimneyTop.z });
      }
    }

    // 4. Streetlamps
    for (const lamp of block.lampPositions) {
      this.levelGroup.add(createStreetLamp(lamp.x, lamp.z));
    }

    // 5. Perimeter fence & pine grove
    this.levelGroup.add(createTownPerimeterFence(block.worldSize));
    this.levelGroup.add(createPerimeterForest(block.worldSize));

    // 6. Deep Drift Bonus Mounds
    this.activeMounds = [];
    const moundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.14,
      roughness: 0.65,
    });
    const sparkleRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });

    for (const m of block.mounds) {
      const group = new THREE.Group();
      group.position.set(m.x, 0, m.z);

      const mainPile = new THREE.Mesh(
        new THREE.SphereGeometry(m.radius * 0.62, 12, 8),
        moundMat
      );
      mainPile.scale.set(1.1, 0.45, 1.1);
      mainPile.position.y = 0.28;
      mainPile.castShadow = true;
      group.add(mainPile);

      const topPile = new THREE.Mesh(
        new THREE.SphereGeometry(m.radius * 0.4, 10, 7),
        moundMat
      );
      topPile.scale.set(1, 0.48, 1);
      topPile.position.set(0.25, 0.62, -0.15);
      group.add(topPile);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(m.radius * 0.68, m.radius * 0.8, 24),
        sparkleRingMat
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      group.add(ring);

      this.levelGroup.add(group);
      this.activeMounds.push({
        x: m.x,
        z: m.z,
        radius: m.radius,
        cleared: false,
        group,
      });
    }

    // 7. Reset truck transform
    this.truckPos.set(block.spawnPos.x, 0, block.spawnPos.z);
    this.truckHeading = block.spawnPos.heading;
    this.truckVel.set(0, 0);
    this.steerAngle = 0;
    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckHeading;
    _camLookAt.copy(this.truckPos);
  }

  private getComboMultiplier(): number {
    return COMBO_STEPS[Math.min(COMBO_STEPS.length - 1, this.comboIndex)];
  }

  private getComboDuration(): number {
    return 3.4 + this.upgrades.saltSpreader * 0.7;
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;

    this.updateAmbientSnow(dt, nowMs * 0.001);
    this.updateSmoke(dt);
    this.updateSnowParticles(dt);

    if (this.phase === 'playing') {
      this.updateGameplay(dt);
    } else {
      synthAudio.updateContinuous(false, 0, 0, 0);
      this.updateTitleOrbitCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateTitleOrbitCamera(dt: number): void {
    this.titleOrbitAngle += dt * 0.14;
    const r = 34;
    _targetCamPos.set(
      Math.cos(this.titleOrbitAngle) * r,
      25,
      Math.sin(this.titleOrbitAngle) * r
    );
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 3, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 3, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 3, dt);
    _camLookAt.set(0, 0.5, 0);
    this.camera.lookAt(_camLookAt);
    this.truck.beaconSpinner.rotation.y += dt * 4.5;
  }

  private updateGameplay(dt: number): void {
    // 1. Timer countdown
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    const wholeSec = Math.ceil(this.timeRemaining);
    if (wholeSec !== this.lastTickSecond && wholeSec <= 10 && wholeSec > 0) {
      this.lastTickSecond = wholeSec;
      synthAudio.playTick(wholeSec <= 4);
    }

    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.5);
    }
    if (this.cleanStreakTimer > 0) {
      this.cleanStreakTimer -= dt;
      if (this.cleanStreakTimer <= 0) {
        this.cleanStreakAlert = null;
      }
    }

    // 2. Read player inputs (keyboard + touch)
    let throttle = this.touchControls.throttle;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    throttle = THREE.MathUtils.clamp(throttle, -1, 1);

    let steerInput = this.touchControls.steer;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steerInput += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steerInput -= 1;
    steerInput = THREE.MathUtils.clamp(steerInput, -1, 1);

    const isHandbrake =
      this.touchControls.drift ||
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight');

    // 3. Truck Physics (forward + lateral drift model)
    const powerFactor = 1 + (this.upgrades.enginePower - 1) * 0.16;
    const maxSpeed = 14.5 * powerFactor;
    const accel = 26.0 * powerFactor;

    const fwdX = -Math.sin(this.truckHeading);
    const fwdZ = -Math.cos(this.truckHeading);
    const rightX = Math.cos(this.truckHeading);
    const rightZ = -Math.sin(this.truckHeading);

    const forwardSpeed = this.truckVel.x * fwdX + this.truckVel.y * fwdZ;
    let lateralSpeed = this.truckVel.x * rightX + this.truckVel.y * rightZ;

    // Snow resistance gently slows truck when plowing thick snow
    const bladeX = this.truckPos.x + fwdX * 2.15;
    const bladeZ = this.truckPos.z + fwdZ * 2.15;
    const snowAhead = this.snowGrid ? this.snowGrid.getSnowDepthAt(bladeX, bladeZ) : 0;
    const snowDrag = snowAhead > 0.15 ? Math.max(0.76, 1 - 0.16 / powerFactor) : 1.0;

    let nextFwd = forwardSpeed;
    if (throttle !== 0) {
      nextFwd += throttle * accel * dt;
    } else {
      nextFwd = THREE.MathUtils.damp(nextFwd, 0, 3.8, dt);
    }
    nextFwd = THREE.MathUtils.clamp(nextFwd, -maxSpeed * 0.55, maxSpeed * snowDrag);

    // Steering & Drift slip
    const speedRatio = Math.min(1, Math.abs(nextFwd) / 5.5);
    const turnDir = nextFwd >= -0.4 ? 1 : -1;
    const driftTurnBoost = isHandbrake ? 1.48 : 1.0;
    const gripTurnBonus = 1 + (this.upgrades.driftGrip - 1) * 0.08;
    const turnRate = 2.55 * driftTurnBoost * gripTurnBonus;

    this.truckHeading += steerInput * turnRate * speedRatio * turnDir * dt;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * 0.45, 12, dt);

    // Lateral grip (low grip when drifting -> juicy powerslide!)
    const lateralDamping = isHandbrake ? 2.1 : 7.8;
    lateralSpeed = THREE.MathUtils.damp(lateralSpeed, 0, lateralDamping, dt);

    const newFwdX = -Math.sin(this.truckHeading);
    const newFwdZ = -Math.cos(this.truckHeading);
    const newRightX = Math.cos(this.truckHeading);
    const newRightZ = -Math.sin(this.truckHeading);

    this.truckVel.set(
      newFwdX * nextFwd + newRightX * lateralSpeed,
      newFwdZ * nextFwd + newRightZ * lateralSpeed
    );

    const prevX = this.truckPos.x;
    const prevZ = this.truckPos.z;
    this.truckPos.x += this.truckVel.x * dt;
    this.truckPos.z += this.truckVel.y * dt;

    // 4. Collisions with perimeter fence and building curbs
    const bumped = this.resolveCollisions(prevX, prevZ);

    // 5. Snow Clearing & Salt Spreader
    const bladeRadius = 1.38 + (this.upgrades.bladeWidth - 1) * 0.34;
    const bladeWorldX = this.truckPos.x + newFwdX * 2.05;
    const bladeWorldZ = this.truckPos.z + newFwdZ * 2.05;

    let newlyCleared = 0;
    if (this.snowGrid) {
      newlyCleared += this.snowGrid.plowCircle(
        bladeWorldX,
        bladeWorldZ,
        bladeRadius,
        newRightX,
        newRightZ,
        true
      );
      // Secondary center pass under chassis for clean turns
      newlyCleared += this.snowGrid.plowCircle(
        this.truckPos.x + newFwdX * 0.65,
        this.truckPos.z + newFwdZ * 0.65,
        bladeRadius * 0.78,
        newRightX,
        newRightZ,
        false
      );

      // Heated Salt Spreader rear melt trail
      if (this.upgrades.saltSpreader > 0) {
        const meltRadius = 0.85 + this.upgrades.saltSpreader * 0.45;
        newlyCleared += this.snowGrid.plowCircle(
          this.truckPos.x - newFwdX * 1.45,
          this.truckPos.z - newFwdZ * 1.45,
          meltRadius,
          newRightX,
          newRightZ,
          false
        );
      }
    }

    // 6. Check Bonus Drift Mounds
    for (const m of this.activeMounds) {
      if (m.cleared) continue;
      const dist = Math.hypot(bladeWorldX - m.x, bladeWorldZ - m.z);
      if (dist < m.radius * 0.72 + bladeRadius * 0.5) {
        m.cleared = true;
        m.group.visible = false;
        this.moundsCleared++;
        this.timeRemaining = Math.min(this.currentBlock.durationSec + 15, this.timeRemaining + 2.5);
        this.bumpComboTier('Drift Mound +2.5s');
        const mult = this.getComboMultiplier();
        const pts = Math.round(250 * mult);
        this.roundScore += pts;
        this.score += pts;
        this.spawnSnowSpray(m.x, 0.5, m.z, 0, 1, 24, 9.5);
        synthAudio.playMoundBust();
      }
    }

    // 7. Drift Detection & Combo Multiplier Logic
    const speedMag = this.truckVel.length();
    const isDrifting =
      speedMag > 4.2 &&
      (Math.abs(lateralSpeed) > 2.2 || (isHandbrake && Math.abs(steerInput) > 0.25));

    if (newlyCleared > 0) {
      this.comboTimer = this.getComboDuration();
      const mult = this.getComboMultiplier();
      const pts = Math.round(newlyCleared * 6 * mult);
      this.roundScore += pts;
      this.score += pts;

      // Spawn crisp snow chunks spraying off angled blade
      const sprayCount = Math.min(7, Math.ceil(newlyCleared / 3));
      this.spawnSnowSpray(
        bladeWorldX,
        0.35,
        bladeWorldZ,
        newRightX * (steerInput >= 0 ? 1 : -1),
        newRightZ * (steerInput >= 0 ? 1 : -1),
        sprayCount,
        3.5 + speedMag * 0.35
      );

      synthAudio.playSnowChime(mult);

      // Clean-drift charge increases combo tier!
      const driftBonusRate = isDrifting
        ? 1.15 * (1 + (this.upgrades.driftGrip - 1) * 0.28)
        : 0.24;
      this.driftCharge += dt * driftBonusRate;
      if (this.driftCharge >= 1.0 && this.comboIndex < COMBO_STEPS.length - 1) {
        this.driftCharge = 0;
        this.bumpComboTier(isDrifting ? 'Clean Drift' : 'Clean Sweep');
      }
    } else if (isDrifting) {
      // Drifting preserves combo timer a little while sliding between patches
      this.comboTimer = Math.max(0, this.comboTimer - dt * 0.45);
    } else {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
    }

    if (this.comboTimer <= 0 && this.comboIndex > 0) {
      this.comboIndex = 0;
      this.driftCharge = 0;
    }

    // Spawn tire drift marks & spray while drifting
    if (isDrifting) {
      this.trackTimer += dt;
      if (this.trackTimer >= 0.045) {
        this.trackTimer = 0;
        this.placeDriftTrack(
          this.truckPos.x - newRightX * 0.78 - newFwdX * 0.95,
          this.truckPos.z - newRightZ * 0.78 - newFwdZ * 0.95,
          this.truckHeading
        );
        this.placeDriftTrack(
          this.truckPos.x + newRightX * 0.78 - newFwdX * 0.95,
          this.truckPos.z + newRightZ * 0.78 - newFwdZ * 0.95,
          this.truckHeading
        );
      }
    }

    // 8. Update Truck 3D Visual Kinematics (suspension roll, blade bounce, wheels, beacon)
    this.truck.root.position.copy(this.truckPos);
    this.truck.root.rotation.y = this.truckHeading;

    const targetRoll = THREE.MathUtils.clamp(-lateralSpeed * 0.025, -0.14, 0.14);
    const targetPitch = THREE.MathUtils.clamp(throttle * 0.035, -0.05, 0.05);
    this.truck.chassisGroup.rotation.z = THREE.MathUtils.damp(
      this.truck.chassisGroup.rotation.z,
      targetRoll,
      10,
      dt
    );
    this.truck.chassisGroup.rotation.x = THREE.MathUtils.damp(
      this.truck.chassisGroup.rotation.x,
      targetPitch,
      10,
      dt
    );
    this.truck.bladeGroup.position.y =
      0.42 + (newlyCleared > 0 ? Math.sin(performance.now() * 0.035) * 0.025 : 0);

    this.wheelSpin -= nextFwd * dt * 2.2;
    for (const w of this.truck.wheels) {
      w.rotation.x = this.wheelSpin;
    }
    for (const pivot of this.truck.frontSteerPivots) {
      pivot.rotation.y = this.steerAngle;
    }
    this.truck.beaconSpinner.rotation.y += dt * 7.5;
    if (this.upgrades.saltSpreader > 0) {
      this.truck.spreaderDisc.rotation.y += dt * 11;
    }

    // 9. Smooth Isometric Follow Camera + velocity lead + bump shake
    const leadX = this.truckVel.x * 0.24;
    const leadZ = this.truckVel.y * 0.24;
    _targetLookAt.set(this.truckPos.x + leadX, 0.5, this.truckPos.z + leadZ);
    _camLookAt.x = THREE.MathUtils.damp(_camLookAt.x, _targetLookAt.x, 5.5, dt);
    _camLookAt.y = 0.5;
    _camLookAt.z = THREE.MathUtils.damp(_camLookAt.z, _targetLookAt.z, 5.5, dt);

    const shakeX = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeZ = this.shakeIntensity > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    this.camera.position.set(
      _camLookAt.x + 24 + shakeX,
      25,
      _camLookAt.z + 24 + shakeZ
    );
    this.camera.lookAt(_camLookAt);

    // Update sun shadow box around truck/town center
    this.sunLight.position.set(_camLookAt.x + 28, 38, _camLookAt.z + 22);
    this.sunLight.target.position.copy(_camLookAt);

    // 10. Continuous synth audio modulation
    const clearIntensity = newlyCleared > 0 ? Math.min(1, newlyCleared / 6 + 0.35) : 0;
    const driftIntensity = isDrifting ? Math.min(1, Math.abs(lateralSpeed) / 5) : 0;
    synthAudio.updateContinuous(
      true,
      speedMag / 14.5,
      clearIntensity,
      driftIntensity
    );

    // 11. Check Round Win / Lose Conditions
    const clearedPct = this.snowGrid ? this.snowGrid.getClearedPct() : 0;
    if (clearedPct >= 99.5) {
      this.finishRound(true, true);
      return;
    }

    if (this.timeRemaining <= 0) {
      if (clearedPct >= this.currentBlock.targetClearPct) {
        this.finishRound(true, false);
      } else {
        this.finishRound(false, false);
      }
      return;
    }

    if (bumped && this.bumpCooldown <= 0) {
      this.bumpCooldown = 0.45;
      this.shakeIntensity = 0.45;
      this.comboIndex = 0;
      this.comboTimer = 0;
      this.driftCharge = 0;
      synthAudio.playBump();
    }

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private bumpComboTier(label: string): void {
    if (this.comboIndex < COMBO_STEPS.length - 1) {
      this.comboIndex++;
    }
    const mult = this.getComboMultiplier();
    this.maxComboReached = Math.max(this.maxComboReached, mult);
    this.comboTimer = this.getComboDuration();
    this.cleanStreakAlert = `${label} · ${mult.toFixed(1)}x`;
    this.cleanStreakTimer = 1.65;
    synthAudio.playDriftTierUp(mult);
  }

  private finishRound(won: boolean, isPerfect: boolean): void {
    synthAudio.updateContinuous(false, 0, 0, 0);
    if (won) {
      this.phase = 'round_clear';
      const timeBonus = Math.round(this.timeRemaining * 18);
      const perfectBonus = isPerfect ? 200 : 0;
      const scoreCoins = Math.round(this.roundScore / 45);
      const coinsEarned =
        this.currentBlock.coinRewardBase +
        scoreCoins +
        Math.round(timeBonus * 0.4) +
        (isPerfect ? 65 : 0);

      this.lastTimeBonus = timeBonus;
      this.lastPerfectBonus = perfectBonus;
      this.lastRoundCoinsEarned = coinsEarned;
      this.score += timeBonus + perfectBonus;
      this.coins += coinsEarned;

      synthAudio.playRoundComplete(isPerfect);
    } else {
      this.phase = 'round_fail';
      const consolation = Math.round(this.roundScore / 70);
      this.lastTimeBonus = 0;
      this.lastPerfectBonus = 0;
      this.lastRoundCoinsEarned = consolation;
      this.coins += consolation;
      synthAudio.playRoundFail();
    }
    this.emitHud();
  }

  private resolveCollisions(prevX: number, prevZ: number): boolean {
    let bumped = false;
    const half = this.currentBlock.worldSize / 2 - 1.5;

    if (Math.abs(this.truckPos.x) > half) {
      this.truckPos.x = THREE.MathUtils.clamp(this.truckPos.x, -half, half);
      this.truckVel.x *= -0.35;
      bumped = true;
    }
    if (Math.abs(this.truckPos.z) > half) {
      this.truckPos.z = THREE.MathUtils.clamp(this.truckPos.z, -half, half);
      this.truckVel.y *= -0.35;
      bumped = true;
    }

    const truckRadius = 1.42;
    for (const b of this.currentBlock.buildings) {
      const halfW = b.w / 2 + 0.55 + truckRadius;
      const halfD = b.d / 2 + 0.55 + truckRadius;
      const dx = this.truckPos.x - b.x;
      const dz = this.truckPos.z - b.z;

      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        const overlapX = halfW - Math.abs(dx);
        const overlapZ = halfD - Math.abs(dz);
        if (overlapX < overlapZ) {
          this.truckPos.x += dx >= 0 ? overlapX : -overlapX;
          this.truckVel.x *= -0.3;
        } else {
          this.truckPos.z += dz >= 0 ? overlapZ : -overlapZ;
          this.truckVel.y *= -0.3;
        }
        // Only count as combo-breaking bump if speed was meaningful
        if (Math.hypot(this.truckPos.x - prevX, this.truckPos.z - prevZ) > 0.02 || this.truckVel.length() > 3.5) {
          bumped = true;
        }
      }
    }

    return bumped;
  }

  private placeDriftTrack(x: number, z: number, heading: number): void {
    _dummy.position.set(x, 0.025, z);
    _dummy.rotation.set(0, heading, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    this.trackMesh.setMatrixAt(this.trackIndex, _dummy.matrix);
    this.trackMesh.instanceMatrix.needsUpdate = true;
    this.trackIndex = (this.trackIndex + 1) % this.maxTracks;
  }

  private spawnSnowSpray(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    count: number,
    force: number
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.snowParticles.length && spawned < count; i++) {
      const p = this.snowParticles[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 1.1;
        p.y = y + Math.random() * 0.25;
        p.z = z + (Math.random() - 0.5) * 1.1;
        const spreadAngle = (Math.random() - 0.5) * 1.5;
        const spd = force * (0.55 + Math.random() * 0.65);
        p.vx = (dirX * Math.cos(spreadAngle) - dirZ * Math.sin(spreadAngle)) * spd + (Math.random() - 0.5) * 2;
        p.vz = (dirX * Math.sin(spreadAngle) + dirZ * Math.cos(spreadAngle)) * spd + (Math.random() - 0.5) * 2;
        p.vy = 2.6 + Math.random() * 3.4;
        p.life = 0;
        p.maxLife = 0.42 + Math.random() * 0.35;
        p.scale = 0.65 + Math.random() * 0.85;
        spawned++;
      }
    }
  }

  private updateSnowParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.snowParticles.length; i++) {
      const p = this.snowParticles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.snowParticleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 12.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, Math.max(0.05, p.y), p.z);
      _dummy.rotation.set(p.life * 4, p.life * 3, 0);
      _dummy.scale.setScalar(p.scale * t);
      _dummy.updateMatrix();
      this.snowParticleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyChanged) {
      this.snowParticleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateAmbientSnow(dt: number, elapsed: number): void {
    for (let i = 0; i < this.ambientFlakes.length; i++) {
      const f = this.ambientFlakes[i];
      f.y -= f.speed * dt;
      f.x += Math.sin(elapsed * 0.9 + f.driftPhase) * 0.8 * dt;
      if (f.y < 0) {
        f.y = 24 + Math.random() * 4;
        f.x = _camLookAt.x + (Math.random() - 0.5) * 76;
        f.z = _camLookAt.z + (Math.random() - 0.5) * 76;
      }
      _dummy.position.set(f.x, f.y, f.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.ambientFlakeMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.ambientFlakeMesh.instanceMatrix.needsUpdate = true;
  }

  private updateSmoke(dt: number): void {
    this.smokeTimer += dt;
    if (this.smokeTimer >= 0.42 && this.chimneys.length > 0) {
      this.smokeTimer = 0;
      const c = this.chimneys[Math.floor(Math.random() * this.chimneys.length)];
      for (const puff of this.smokePuffs) {
        if (!puff.active) {
          puff.active = true;
          puff.x = c.x + (Math.random() - 0.5) * 0.25;
          puff.y = c.y;
          puff.z = c.z + (Math.random() - 0.5) * 0.25;
          puff.life = 0;
          puff.maxLife = 3.2;
          puff.scale = 0.65;
          break;
        }
      }
    }

    let anyChanged = false;
    for (let i = 0; i < this.smokePuffs.length; i++) {
      const puff = this.smokePuffs[i];
      if (!puff.active) continue;
      anyChanged = true;
      puff.life += dt;
      if (puff.life >= puff.maxLife) {
        puff.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const norm = puff.life / puff.maxLife;
      puff.y += 1.45 * dt;
      puff.x += 0.45 * dt;
      const s = puff.scale * (1 + norm * 1.4) * (1 - norm * 0.75);
      _dummy.position.set(puff.x, puff.y, puff.z);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyChanged) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public finishEarlyIfTargetMet(): void {
    if (this.phase !== 'playing') return;
    const pct = this.snowGrid ? this.snowGrid.getClearedPct() : 0;
    if (pct >= this.currentBlock.targetClearPct) {
      this.finishRound(true, pct >= 99.5);
    }
  }

  public emitHud(): void {
    const clearedPct = this.snowGrid ? this.snowGrid.getClearedPct() : 0;
    const speedMag = this.truckVel.length();
    const fwdX = -Math.sin(this.truckHeading);
    const fwdZ = -Math.cos(this.truckHeading);
    const rightX = Math.cos(this.truckHeading);
    const rightZ = -Math.sin(this.truckHeading);
    const lat = this.truckVel.x * rightX + this.truckVel.y * rightZ;
    const isDrifting =
      speedMag > 4.2 &&
      (Math.abs(lat) > 2.2 ||
        ((this.keys.has('Space') || this.touchControls.drift) &&
          Math.abs(this.steerAngle) > 0.1));

    // Keep unused fwdX/fwdZ referenced cleanly if needed
    void fwdX;
    void fwdZ;

    this.onHudUpdate({
      phase: this.phase,
      roundIndex: this.roundIndex,
      blockName: this.currentBlock.name,
      blockSubtitle: this.currentBlock.subtitle,
      clearedPct,
      targetPct: this.currentBlock.targetClearPct,
      timeRemaining: this.timeRemaining,
      totalDuration: this.currentBlock.durationSec,
      score: this.score,
      roundScore: this.roundScore,
      coins: this.coins,
      comboMultiplier: this.getComboMultiplier(),
      comboTimerNorm:
        this.comboIndex > 0 ? Math.min(1, this.comboTimer / this.getComboDuration()) : 0,
      isDrifting,
      speedKmh: Math.round(speedMag * 4.2),
      maxComboReached: this.maxComboReached,
      moundsCleared: this.moundsCleared,
      totalMounds: this.activeMounds.length,
      lastRoundCoinsEarned: this.lastRoundCoinsEarned,
      lastTimeBonus: this.lastTimeBonus,
      lastPerfectBonus: this.lastPerfectBonus,
      cleanStreakAlert: this.cleanStreakAlert,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    synthAudio.updateContinuous(false, 0, 0, 0);

    if (this.snowGrid) this.snowGrid.dispose();
    if (this.roadTexture) this.roadTexture.dispose();
    this.snowTexture.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
