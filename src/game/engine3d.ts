import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SoundEngine } from './audio';
import { buildXBayMap, getZoneLabel, LAND_RIGHT_EDGE, WORLD_SIZE } from './mapGen';
import {
  addInkOutline,
  createAirDropModel,
  createBarrelModel,
  createCargoShipModel,
  createContainerModel,
  createCrateModel,
  createFuelTankModel,
  createGantryCraneModel,
  createLootModel,
  createOperatorModel,
  createTreeModel,
  createViewmodelRig,
  OperatorRig,
  toonMat,
  VIEWMODEL_SPECS,
  ViewmodelRig,
} from './models3d';
import { createProceduralTextures, TextureBundle } from './textures3d';
import {
  Actor,
  AirDrop,
  Bullet,
  DamageIndicator,
  Difficulty,
  FloatingText,
  FloorZone,
  GameMode,
  GameState,
  GunfirePing,
  HudSnapshot,
  KillFeedEntry,
  LootItem,
  Obstacle,
  Rarity,
  StormState,
  VirtualInputState,
  WeaponId,
  WeaponInstance,
} from './types';
import {
  BOT_CALLSIGNS,
  BOT_PALETTES,
  DIFFICULTY_CONFIG,
  RARITY_LABEL,
  RARITY_MULTIPLIER,
  WEAPONS,
} from './weapons';

const WORLD_SCALE = 0.0625; // 2400 game units -> 150 meters
const WORLD_HALF = WORLD_SIZE / 2;
const FIXED_MAX_DT = 0.05;
const BASE_PLAYER_SPEED = 248;
const BASE_BOT_SPEED = 196;
const DASH_SPEED = 660;
const DASH_DURATION = 0.17;
const DASH_COOLDOWN = 1.9;

const EYE_HEIGHT = 1.72;
const HIP_FOV = 68;
const HEADSHOT_HEIGHT = 1.66;
const ACTOR_TOP_HEIGHT = 2.38;
const MOUSE_SENS = 0.0022;
const PITCH_LIMIT = 1.12;

function gx(wx: number): number {
  return (wx - WORLD_HALF) * WORLD_SCALE;
}
function gz(wy: number): number {
  return (wy - WORLD_HALF) * WORLD_SCALE;
}
function gs(size: number): number {
  return size * WORLD_SCALE;
}

function getObstacleHeightMeters(o: Obstacle): number {
  switch (o.kind) {
    case 'barrier':
      return 1.55;
    case 'crate':
      return 1.95;
    case 'barrel':
      return 2.1;
    case 'container_rust':
    case 'container_teal':
    case 'container_olive':
      return 3.2;
    case 'tank':
      return 7.6;
    case 'tree':
      return 4.5;
    default:
      return 4.5;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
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

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { hit: boolean; t: number } {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks: [number, number][] = [
    [-dx, x1 - rx],
    [dx, rx + rw - x1],
    [-dy, y1 - ry],
    [dy, ry + rh - y1],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return { hit: false, t: 1 };
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return { hit: false, t: 1 };
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return { hit: false, t: 1 };
        if (r < t1) t1 = r;
      }
    }
  }
  return { hit: true, t: t0 };
}

function segmentIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): { hit: boolean; t: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-8) return { hit: fx * fx + fy * fy <= r * r, t: 0 };
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return { hit: false, t: 1 };
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return { hit: true, t: t1 };
  const t2 = (-b + disc) / (2 * a);
  if (t2 >= 0 && t2 <= 1) return { hit: true, t: t2 };
  return { hit: false, t: 1 };
}

interface FxParticle3D {
  mesh: THREE.Mesh | THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  life: number;
  maxLife: number;
  drag: number;
  gravity: number;
  kind: 'spark' | 'smoke' | 'ring' | 'debris';
}

// Reusable math objects (zero GC in render loop)
const _projVec = new THREE.Vector3();
const _bulletDir = new THREE.Vector3();
const _bulletTarget = new THREE.Vector3();
const _vmTargetPos = new THREE.Vector3();

export class ApexFire3DEngine {
  private mountEl: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private sound = new SoundEngine();
  private onHudUpdate: (s: HudSnapshot) => void;
  private onMatchEnd: (s: HudSnapshot) => void;
  private onContextLost?: () => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private muzzleLight: THREE.PointLight;
  private textures: TextureBundle;
  private waterMesh: THREE.Mesh | null = null;
  private cargoShip: THREE.Group | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;

  // Dedicated First-Person Viewmodel overlay scene (zero wall clipping!)
  private viewmodelScene: THREE.Scene;
  private viewmodelCamera: THREE.PerspectiveCamera;
  private viewmodelRig: ViewmodelRig;

  // Dynamic scene groups
  private mapGroup = new THREE.Group();
  private actorGroup = new THREE.Group();
  private lootGroup = new THREE.Group();
  private bulletGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private decalGroup = new THREE.Group();

  // Meshes keyed by entity id
  private obstacleMeshes = new Map<string, THREE.Object3D>();
  private actorRigs = new Map<number, OperatorRig>();
  private lootMeshes = new Map<number, THREE.Group>();
  private bulletMeshes = new Map<number, THREE.Mesh>();
  private fxList: FxParticle3D[] = [];
  private decalMeshes: THREE.Mesh[] = [];

  // Shared geometries & materials
  private bulletGeo = new THREE.BoxGeometry(0.09, 0.09, 1.8);
  private sparkGeo = new THREE.OctahedronGeometry(0.16, 0);
  private debrisGeo = new THREE.BoxGeometry(0.3, 0.14, 0.2);
  private ringGeo = new THREE.RingGeometry(0.75, 1.0, 32);
  private scorchGeo = new THREE.PlaneGeometry(7.2, 7.2);
  private shellGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.14, 6);
  private shellMat = toonMat({ color: 0xffd166 });

  // Storm ring 3D energy wall & safe preview ring
  private stormWall: THREE.Mesh;
  private stormShaderMat: THREE.ShaderMaterial;
  private safeRing: THREE.LineLoop;
  private airDropRig: { group: THREE.Group; canopy: THREE.Mesh; beacon: THREE.Mesh };
  private titleFlareTimer = 0;

  // Loop & state
  private frameId = 0;
  private destroyed = false;
  private lastTime = 0;
  private hudTimer = 0;
  private animTime = 0;
  private viewW = 1280;
  private viewH = 720;

  private gameState: GameState = 'TITLE_MENU';
  private mode: GameMode = 'battle_royale';
  private difficulty: Difficulty = 'veteran';

  private floors: FloorZone[] = [];
  private obstacles: Obstacle[] = [];
  private loot: LootItem[] = [];
  private actors: Actor[] = [];
  private bullets: Bullet[] = [];
  private floats: FloatingText[] = [];
  private killFeed: KillFeedEntry[] = [];
  private dmgIndicators: DamageIndicator[] = [];
  private gunfirePings: GunfirePing[] = [];
  private storm!: StormState;
  private airDrop!: AirDrop;
  private airDropSpawned = false;
  private pendingExplosions: { x: number; y: number; ownerId: number; delay: number }[] = [];

  private playerId = 1;
  private nextBulletId = 1;
  private nextLootId = 6000;
  private nextFeedId = 1;
  private totalCount = 16;
  private survivalTime = 0;
  private placement = 16;
  private victory = false;
  private eliminatedBy = '';

  // FPP camera state
  private yaw = 0;
  private pitch = 0;
  private recoilPitch = 0;
  private recoilKickZ = 0;
  private recoilRotX = 0;
  private swayX = 0;
  private swayY = 0;
  private adsBlend = 0;
  private adsActive = false;
  private camCurFov = HIP_FOV;
  private camRoll = 0;
  private viewBobPhase = 0;
  private pointerLocked = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private draggingLook = false;

  private shakeMag = 0;
  private hitstopTimer = 0;
  private hitmarkerTimer = 0;
  private hitmarkerCrit = false;
  private hitmarkerKill = false;
  private recoilBloom = 0;
  private killStreak = 0;
  private killStreakTimer = 0;

  private keys = new Set<string>();
  private mouseDown = false;
  private mouseJustPressed = false;
  private isTouchMode = false;
  private virtualInput: VirtualInputState = {
    moveX: 0,
    moveY: 0,
    aimX: 0,
    aimY: 0,
    firing: false,
  };

  constructor(
    mountEl: HTMLElement,
    overlayCanvas: HTMLCanvasElement,
    onHudUpdate: (s: HudSnapshot) => void,
    onMatchEnd: (s: HudSnapshot) => void,
    initialMuted = false,
    onContextLost?: () => void
  ) {
    this.mountEl = mountEl;
    this.overlayCanvas = overlayCanvas;
    const octx = overlayCanvas.getContext('2d');
    if (!octx) throw new Error('Could not initialize 2D overlay context');
    this.overlayCtx = octx;
    this.onHudUpdate = onHudUpdate;
    this.onMatchEnd = onMatchEnd;
    this.onContextLost = onContextLost;
    this.sound.setMuted(initialMuted);

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.autoClear = false;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.mountEl.appendChild(this.renderer.domElement);

    // Vibrant sunlit anime scene + soft pastel sky-blue aerial perspective fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd7ff);
    this.scene.fog = new THREE.FogExp2(0xc4e7ff, 0.0028);

    // Makoto Shinkai / modern anime sky dome with crisp cel-shaded cumulus clouds
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);

          // Vibrant anime gradient: warm peach-aqua horizon -> bright cyan -> deep cobalt zenith
          vec3 horizon = vec3(0.95, 0.94, 0.90);
          vec3 aqua = vec3(0.45, 0.80, 1.0);
          vec3 cerulean = vec3(0.16, 0.46, 0.92);
          vec3 zenith = vec3(0.08, 0.24, 0.62);

          vec3 col = mix(horizon, aqua, smoothstep(0.0, 0.22, h));
          col = mix(col, cerulean, smoothstep(0.18, 0.56, h));
          col = mix(col, zenith, smoothstep(0.52, 0.96, h));

          // Crisp anime sun halo & bright core disc
          vec3 sunDir = normalize(vec3(0.55, 0.48, -0.45));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 12.0) * 0.42;
          col = mix(col, vec3(1.0, 0.99, 0.94), smoothstep(0.995, 0.997, sunDot));

          // Crisp cel-stepped billowing cumulus cloud bank
          float p1 = sin(dir.x * 7.5 + uTime * 0.025) * cos(dir.z * 6.5 - uTime * 0.018);
          float p2 = sin((dir.x + dir.z) * 14.0 - uTime * 0.02) * 0.5;
          float cloudShape = p1 + p2 * 0.65;
          float band = smoothstep(0.08, 0.16, h) * (1.0 - smoothstep(0.42, 0.62, h));
          float cloudMask = smoothstep(0.18, 0.24, cloudShape) * band;
          float cloudHighlight = smoothstep(0.26, 0.48, cloudShape + (h - 0.18) * 1.6);
          vec3 cloudShadow = vec3(0.68, 0.80, 0.98);
          vec3 cloudLit = vec3(1.0, 0.99, 0.97);
          vec3 cloudCol = mix(cloudShadow, cloudLit, cloudHighlight);
          col = mix(col, cloudCol, cloudMask * 0.92);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(340, 32, 20), this.skyMat);
    this.scene.add(skyDome);

    // Main FPP world camera (rotation order YXZ for crisp FPS yaw/pitch)
    this.camera = new THREE.PerspectiveCamera(HIP_FOV, window.innerWidth / window.innerHeight, 0.25, 560);
    this.camera.rotation.order = 'YXZ';

    // Dedicated First-Person Viewmodel overlay scene & camera (never clips into walls!)
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.04, 12);
    const vmHemi = new THREE.HemisphereLight(0xbce8ff, 0x6b7290, 1.25);
    this.viewmodelScene.add(vmHemi);
    const vmKey = new THREE.DirectionalLight(0xfff5e0, 2.2);
    vmKey.position.set(2.5, 4.0, 2.2);
    this.viewmodelScene.add(vmKey);
    const vmRim = new THREE.DirectionalLight(0x5eead4, 0.75);
    vmRim.position.set(-2.5, 1.5, -1.5);
    this.viewmodelScene.add(vmRim);
    this.viewmodelRig = createViewmodelRig();
    this.viewmodelScene.add(this.viewmodelRig.root);

    // Selective subtle bloom on GPU (makes anime muzzle stars & storm rim pop cleanly)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2),
        0.24,
        0.32,
        0.92
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }

    // Procedural anime textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // High-contrast anime daylight rig (warm sunlit highlights vs cool periwinkle shadows!)
    const hemi = new THREE.HemisphereLight(0xaadfff, 0x8d88a8, 1.15);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d8, 2.35);
    this.sunLight.position.set(42, 58, 36);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 175;
    const sd = 48;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x6ac8ff, 0.78);
    rimLight.position.set(-45, 24, -32);
    this.scene.add(rimLight);

    // Transient dynamic muzzle/explosion light
    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 18, 2);
    this.scene.add(this.muzzleLight);

    this.scene.add(
      this.mapGroup,
      this.decalGroup,
      this.lootGroup,
      this.actorGroup,
      this.bulletGroup,
      this.fxGroup
    );

    // Cel-banded crimson anime storm ring energy wall
    this.stormShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float fadeBottom = 1.0 - smoothstep(0.0, 0.96, vUv.y);
          float baseBand = step(vUv.y, 0.08);
          float diagA = sin((vUv.x * 160.0 + vUv.y * 18.0) - uTime * 2.6);
          float diagB = sin((vUv.x * 160.0 - vUv.y * 18.0) + uTime * 2.0);
          float grid = step(0.86, max(diagA, diagB));
          vec3 magenta = vec3(1.0, 0.22, 0.36);
          vec3 bright = vec3(1.0, 0.88, 0.72);
          vec3 col = mix(magenta, bright, baseBand * 0.8 + grid * 0.45);
          float alpha = clamp(baseBand * 0.92 + fadeBottom * (0.2 + grid * 0.32), 0.0, 0.9);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.stormWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 22, 72, 1, true),
      this.stormShaderMat
    );
    this.stormWall.visible = false;
    this.scene.add(this.stormWall);

    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
    }
    this.safeRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(ringPts),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 })
    );
    this.safeRing.position.y = 0.22;
    this.safeRing.visible = false;
    this.scene.add(this.safeRing);

    this.airDropRig = createAirDropModel();
    this.airDropRig.group.visible = false;
    this.scene.add(this.airDropRig.group);

    this.buildExtendedCoastline();
    this.loadMapGeometry(true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResize();
    this.bindEvents();
    this.startLoop();
  }

  private buildExtendedCoastline(): void {
    const desert = new THREE.Mesh(
      new THREE.PlaneGeometry(520, 520),
      toonMat({ map: this.textures.sandMap })
    );
    desert.rotation.x = -Math.PI / 2;
    desert.position.set(-140, -0.05, 0);
    desert.receiveShadow = true;
    this.scene.add(desert);

    const waterEdgeX = gx(LAND_RIGHT_EDGE);
    const waterMat = toonMat({
      color: 0x1ca7dc,
      bumpMap: this.textures.waterBump,
      bumpScale: 0.14,
    });
    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(420, 560, 1, 1), waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.set(waterEdgeX + 210, -0.95, 0);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    const wallFace = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 2.4, 240),
      toonMat({ map: this.textures.wallMap })
    );
    wallFace.position.set(waterEdgeX - 0.8, -1.15, 0);
    wallFace.receiveShadow = true;
    this.scene.add(wallFace);

    const foam = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 240),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(waterEdgeX + 1.3, -0.9, 0);
    this.scene.add(foam);

    // Scenic cel-shaded sandstone mesas framing horizon
    const ridgeMat = toonMat({ color: 0xe2bc92 });
    const ridgeConfigs = [
      [-105, -108, 42, 18, 28],
      [-45, -118, 56, 24, 32],
      [12, -112, 36, 16, 24],
      [-115, -35, 38, 22, 44],
      [-120, 42, 42, 26, 52],
      [-92, 112, 48, 19, 30],
      [-12, 116, 62, 21, 28],
      [35, 112, 34, 15, 24],
    ];
    for (const [rx, rz, w, h, d] of ridgeConfigs) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), ridgeMat);
      m.scale.set(w * 0.72, h * 0.88, d * 0.72);
      m.position.set(rx, h * 0.16, rz);
      m.rotation.y = Math.random() * Math.PI;
      this.scene.add(m);
    }

    const crane1 = createGantryCraneModel();
    crane1.position.set(waterEdgeX - 4, 0, -24);
    this.scene.add(crane1);
    const crane2 = createGantryCraneModel();
    crane2.position.set(waterEdgeX - 4, 0, 26);
    crane2.scale.setScalar(0.92);
    this.scene.add(crane2);

    this.cargoShip = createCargoShipModel(this.textures);
    this.cargoShip.position.set(waterEdgeX + 26, -0.8, 2);
    this.scene.add(this.cargoShip);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private loadMapGeometry(forPreview = false): void {
    this.clearGroup(this.mapGroup);
    this.clearGroup(this.lootGroup);
    this.clearGroup(this.decalGroup);
    this.obstacleMeshes.clear();
    this.lootMeshes.clear();
    this.decalMeshes = [];

    const map = buildXBayMap();
    this.floors = map.floors;
    this.obstacles = map.obstacles;
    this.loot = forPreview ? [] : map.loot;

    for (const f of this.floors) {
      if (f.kind === 'water' || f.kind === 'sand_patch') continue;
      const w = gs(f.w);
      const d = gs(f.h);
      const cx = gx(f.x + f.w / 2);
      const cz = gz(f.y + f.h / 2);
      let mat: THREE.MeshToonMaterial;
      let y = 0.04;

      if (f.kind === 'concrete' || f.kind === 'dock') {
        const cmap = this.textures.concreteMap.clone();
        cmap.needsUpdate = true;
        cmap.repeat.set(Math.max(1, Math.round(w / 14)), Math.max(1, Math.round(d / 14)));
        mat = toonMat({ map: cmap });
        y = 0.05;
      } else if (f.kind === 'asphalt') {
        const amap = this.textures.asphaltMap.clone();
        amap.needsUpdate = true;
        const vertical = d > w;
        if (vertical) amap.repeat.set(1, Math.max(1, Math.round(d / 14)));
        else {
          amap.rotation = Math.PI / 2;
          amap.repeat.set(1, Math.max(1, Math.round(w / 14)));
        }
        mat = toonMat({ map: amap });
        y = 0.08;
      } else if (f.kind === 'helipad') {
        mat = toonMat({ map: this.textures.helipadMap });
        y = 0.11;
      } else {
        mat = toonMat({ color: 0x8d93a8 });
        y = 0.09;
      }

      const slab = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      slab.rotation.x = -Math.PI / 2;
      slab.position.set(cx, y, cz);
      slab.receiveShadow = true;
      this.mapGroup.add(slab);

      if (f.kind === 'dock') {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.25, d),
          toonMat({ color: 0xffc83b })
        );
        curb.position.set(gx(f.x + f.w - 6), 0.14, cz);
        curb.receiveShadow = true;
        this.mapGroup.add(curb);
      }
    }

    const wallMat = toonMat({ map: this.textures.wallMap });
    const copingMat = toonMat({ color: 0x262e45 });
    const barrierMat = toonMat({ color: 0xd0d4dc });

    for (const o of this.obstacles) {
      const w = gs(o.w);
      const d = gs(o.h);
      const cx = gx(o.x + o.w / 2);
      const cz = gz(o.y + o.h / 2);
      let obj: THREE.Object3D;

      if (o.kind === 'container_rust' || o.kind === 'container_teal' || o.kind === 'container_olive') {
        const tex =
          o.kind === 'container_rust'
            ? this.textures.containerRustMap
            : o.kind === 'container_teal'
              ? this.textures.containerTealMap
              : this.textures.containerOliveMap;
        obj = createContainerModel(w, d, 3.2, tex, this.textures.containerBump);
      } else if (o.kind === 'tank') {
        obj = createFuelTankModel(gs(o.radius || 50));
      } else if (o.kind === 'crate') {
        obj = createCrateModel(this.textures);
      } else if (o.kind === 'barrel') {
        obj = createBarrelModel(this.textures);
      } else if (o.kind === 'tree') {
        obj = createTreeModel(gs(o.w) * 0.25);
      } else if (o.kind === 'barrier') {
        const bg = new THREE.Group();
        const bMain = new THREE.Mesh(new THREE.BoxGeometry(w, 1.35, d), barrierMat);
        bMain.position.y = 0.68;
        bMain.castShadow = true;
        bMain.receiveShadow = true;
        addInkOutline(bMain, 1.028);
        const bTop = new THREE.Mesh(
          new THREE.BoxGeometry(Math.max(0.2, w - 0.16), 0.34, Math.max(0.2, d - 0.16)),
          copingMat
        );
        bTop.position.y = 1.44;
        bg.add(bMain, bTop);
        obj = bg;
      } else {
        const wg = new THREE.Group();
        const h = 4.4;
        const wm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        wm.position.y = h / 2;
        wm.castShadow = true;
        wm.receiveShadow = true;
        addInkOutline(wm, 1.012);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.24, d + 0.14), copingMat);
        cap.position.y = h + 0.08;
        wg.add(wm, cap);
        obj = wg;
      }

      obj.position.set(cx, 0, cz);
      this.mapGroup.add(obj);
      this.obstacleMeshes.set(o.id, obj);
    }

    for (const l of this.loot) {
      const m = createLootModel(l.kind, l.weaponId, l.rarity || 'common');
      m.position.set(gx(l.x), 0, gz(l.y));
      this.lootGroup.add(m);
      this.lootMeshes.set(l.id, m);
    }
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
  }

  public setTouchMode(enabled: boolean): void {
    this.isTouchMode = enabled;
  }

  public setVirtualInput(input: Partial<VirtualInputState>): void {
    Object.assign(this.virtualInput, input);
  }

  public cycleCameraMode(): void {
    // First-person mode is active
  }

  private requestAimLock(): void {
    if (this.isTouchMode || this.gameState !== 'PLAYING') return;
    if (document.pointerLockElement === this.renderer.domElement) return;
    try {
      const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          // Graceful fallback: drag-to-look remains active inside sandboxed iframes
        });
      }
    } catch {
      // Ignore pointer lock rejection
    }
  }

  private exitAimLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  public startMatch(mode: GameMode, difficulty: Difficulty): void {
    this.sound.unlock();
    this.mode = mode;
    this.difficulty = difficulty;
    this.totalCount = mode === 'battle_royale' ? 16 : 10;

    this.clearGroup(this.actorGroup);
    this.clearGroup(this.bulletGroup);
    this.clearGroup(this.fxGroup);
    this.actorRigs.clear();
    this.bulletMeshes.clear();
    this.fxList = [];
    this.bullets = [];
    this.floats = [];
    this.killFeed = [];
    this.dmgIndicators = [];
    this.gunfirePings = [];
    this.pendingExplosions = [];
    this.actors = [];

    this.loadMapGeometry(false);
    const map = buildXBayMap();
    const spawns = [...map.spawnPoints].sort(() => Math.random() - 0.5);

    this.survivalTime = 0;
    this.victory = false;
    this.eliminatedBy = '';
    this.placement = this.totalCount;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.hitmarkerTimer = 0;
    this.recoilBloom = 0;
    this.recoilPitch = 0;
    this.recoilKickZ = 0;
    this.recoilRotX = 0;
    this.adsActive = false;
    this.adsBlend = 0;
    this.camCurFov = HIP_FOV;
    this.camRoll = 0;
    this.killStreak = 0;
    this.killStreakTimer = 0;
    this.airDropSpawned = false;
    this.airDrop = {
      active: false,
      x: 1150,
      y: 1150,
      altitude: 1,
      opened: false,
      smokeTimer: 0,
    };
    this.airDropRig.group.visible = false;

    const centerX =
      mode === 'battle_royale'
        ? 1090 + (Math.random() - 0.5) * 320
        : 1140 + (Math.random() - 0.5) * 180;
    const centerY =
      mode === 'battle_royale'
        ? 1180 + (Math.random() - 0.5) * 320
        : 1160 + (Math.random() - 0.5) * 180;
    const startR = mode === 'battle_royale' ? 1480 : 1080;
    this.storm = {
      phase: 1,
      x: 1090,
      y: 1200,
      radius: startR,
      startX: 1090,
      startY: 1200,
      startRadius: startR,
      targetX: centerX,
      targetY: centerY,
      targetRadius: mode === 'battle_royale' ? 920 : 620,
      shrinking: false,
      timer: mode === 'battle_royale' ? 18 : 12,
      phaseDuration: mode === 'battle_royale' ? 20 : 14,
      damagePerSec: 3.5,
    };
    this.stormWall.visible = true;
    this.safeRing.visible = true;

    const pSpawn = mode === 'blitz_arena' ? { x: 1150, y: 1240 } : spawns[0];
    const player = this.createActor(1, 'YOU', true, pSpawn.x, pSpawn.y, '#223044', '#2DD4BF', 100, 50);
    if (mode === 'blitz_arena') {
      player.slots[0] = this.makeWeapon('falcon_ar', 'rare');
      player.slots[1] = this.makeWeapon('striker_shotgun', 'common');
      player.slots[2] = this.makeWeapon('k9_pistol', 'common');
      player.reserveAmmo = 110;
      player.shield = 75;
    } else {
      player.slots[0] = this.makeWeapon('falcon_ar', 'common');
      player.slots[1] = this.makeWeapon('k9_pistol', 'common');
      player.reserveAmmo = 96;
    }
    // Face player toward center of X Bay compound right on spawn!
    const toCenterAngle = Math.atan2(1200 - pSpawn.y, 1140 - pSpawn.x);
    player.angle = toCenterAngle;
    this.yaw = Math.atan2(-Math.cos(toCenterAngle), -Math.sin(toCenterAngle));
    this.pitch = 0;

    this.playerId = 1;
    this.actors.push(player);
    this.attachActorRig(player);

    const activeWep = player.slots[player.activeSlot];
    if (activeWep) this.viewmodelRig.setWeapon(activeWep.specId);

    const diff = DIFFICULTY_CONFIG[difficulty];
    const names = [...BOT_CALLSIGNS].sort(() => Math.random() - 0.5);
    const botPool = spawns.filter((s) => dist(s.x, s.y, pSpawn.x, pSpawn.y) > 280);
    for (let i = 1; i < this.totalCount; i++) {
      const sp = botPool[(i - 1) % botPool.length] || spawns[i % spawns.length];
      const pal = BOT_PALETTES[i % BOT_PALETTES.length];
      const botMaxHp = Math.max(70, 100 + diff.botHpBonus);
      const bot = this.createActor(
        i + 1,
        names[i % names.length],
        false,
        clamp(sp.x + (Math.random() - 0.5) * 32, 90, LAND_RIGHT_EDGE - 60),
        clamp(sp.y + (Math.random() - 0.5) * 32, 90, WORLD_SIZE - 90),
        pal.body,
        pal.accent,
        botMaxHp,
        mode === 'blitz_arena' ? 50 : 25
      );
      if (mode === 'blitz_arena') {
        const wPool: WeaponId[] = ['falcon_ar', 'vektor_smg', 'striker_shotgun', 'raptor_dmr'];
        bot.slots[0] = this.makeWeapon(
          wPool[Math.floor(Math.random() * wPool.length)],
          Math.random() > 0.7 ? 'rare' : 'common'
        );
        bot.reserveAmmo = 120;
      } else {
        bot.slots[0] = this.makeWeapon(Math.random() > 0.55 ? 'vektor_smg' : 'k9_pistol', 'common');
        bot.reserveAmmo = 80;
      }
      bot.aiTargetX = sp.x + (Math.random() - 0.5) * 360;
      bot.aiTargetY = sp.y + (Math.random() - 0.5) * 360;
      this.actors.push(bot);
      this.attachActorRig(bot);
    }

    this.gameState = 'PLAYING';
    this.emitHud();
    this.requestAimLock();
  }

  private attachActorRig(a: Actor): void {
    const rig = createOperatorModel(a.isPlayer, a.color, a.accentColor, this.textures);
    rig.root.position.set(gx(a.x), 0, gz(a.y));
    if (a.isPlayer) rig.root.visible = false; // True First-Person Perspective!
    const activeWep = a.slots[a.activeSlot];
    if (activeWep) rig.setWeapon(activeWep.specId);
    this.actorGroup.add(rig.root);
    this.actorRigs.set(a.id, rig);
  }

  public setPaused(paused: boolean): void {
    if (this.gameState !== 'PLAYING' && this.gameState !== 'PAUSED') return;
    this.gameState = paused ? 'PAUSED' : 'PLAYING';
    this.mouseDown = false;
    this.adsActive = false;
    this.draggingLook = false;
    this.keys.clear();
    if (paused) this.exitAimLock();
    else this.requestAimLock();
    this.emitHud();
  }

  public returnToTitle(): void {
    this.gameState = 'TITLE_MENU';
    this.mouseDown = false;
    this.adsActive = false;
    this.draggingLook = false;
    this.keys.clear();
    this.exitAimLock();
    this.stormWall.visible = false;
    this.safeRing.visible = false;
    this.clearGroup(this.actorGroup);
    this.clearGroup(this.bulletGroup);
    this.actorRigs.clear();
    this.bulletMeshes.clear();
    this.emitHud();
  }

  public triggerReload(): void {
    const p = this.getPlayer();
    if (p && p.alive && this.gameState === 'PLAYING') this.startReload(p);
  }
  public triggerDash(): void {
    const p = this.getPlayer();
    if (p && p.alive && this.gameState === 'PLAYING') this.tryDash(p);
  }
  public triggerQuickHeal(): void {
    const p = this.getPlayer();
    if (!p || !p.alive || this.gameState !== 'PLAYING' || p.healTimer > 0) return;
    if (p.hp < p.maxHp && p.medkits > 0) this.startHeal(p, 'medkit');
    else if (p.shield < p.maxShield && p.shieldPlates > 0) this.startHeal(p, 'shield');
  }
  public triggerPickup(): void {
    const p = this.getPlayer();
    if (p && p.alive && this.gameState === 'PLAYING') this.tryInteractLoot(p, true);
  }
  public selectWeaponSlot(slot: number): void {
    const p = this.getPlayer();
    if (!p || !p.alive || this.gameState !== 'PLAYING') return;
    if (slot >= 0 && slot < 3 && p.slots[slot] && p.activeSlot !== slot) {
      p.activeSlot = slot;
      p.reloadTimer = 0;
      p.healTimer = 0;
      this.viewmodelRig.setWeapon(p.slots[slot]!.specId);
      this.recoilKickZ = -0.18;
      this.sound.playReload();
      this.emitHud();
    }
  }

  private createActor(
    id: number,
    name: string,
    isPlayer: boolean,
    x: number,
    y: number,
    color: string,
    accentColor: string,
    maxHp: number,
    startShield: number
  ): Actor {
    return {
      id,
      name,
      isPlayer,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: 16,
      hp: maxHp,
      maxHp,
      shield: startShield,
      maxShield: 100,
      alive: true,
      color,
      accentColor,
      slots: [null, null, null],
      activeSlot: 0,
      reserveAmmo: 60,
      medkits: 1,
      shieldPlates: 1,
      fireCooldown: 0,
      reloadTimer: 0,
      reloadDuration: 1,
      healTimer: 0,
      healDuration: 1,
      healKind: null,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 0,
      dashDirY: 0,
      hitFlash: 0,
      kills: 0,
      damageDealt: 0,
      shotsFired: 0,
      shotsHit: 0,
      lootOpened: 0,
      muzzleFlash: 0,
      recoilOffset: 0,
      walkPhase: 0,
      lastStepDist: 0,
      aiState: 'loot',
      aiTimer: 0.4 + Math.random() * 0.8,
      aiTargetX: x,
      aiTargetY: y,
      aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
      aiEnemyId: null,
      aiReactionTimer: 0.25,
      aiAvoidAngle: 0,
      lastHitById: null,
    };
  }

  private makeWeapon(specId: WeaponId, rarity: Rarity): WeaponInstance {
    return { specId, rarity, ammoInMag: WEAPONS[specId].magSize };
  }
  private getPlayer(): Actor | undefined {
    return this.actors.find((a) => a.id === this.playerId);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  public destroy(): void {
    this.destroyed = true;
    this.exitAimLock();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.textures.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }

  private handleContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private handlePointerLockError = (): void => {
    this.pointerLocked = false;
    this.emitHud();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLost?.();
  };

  private handleResize = (): void => {
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
    this.viewmodelCamera.aspect = this.viewW / this.viewH;
    this.viewmodelCamera.updateProjectionMatrix();
    this.renderer.setSize(this.viewW, this.viewH);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    if (this.composer) {
      this.composer.setSize(this.viewW, this.viewH);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(this.viewW / 2, this.viewH / 2);
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.overlayCanvas.width = Math.floor(this.viewW * dpr);
    this.overlayCanvas.height = Math.floor(this.viewH * dpr);
    this.overlayCanvas.style.width = `${this.viewW}px`;
    this.overlayCanvas.style.height = `${this.viewH}px`;
    this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    this.keys.add(code);

    if (code === 'KeyP' || (code === 'Escape' && !this.pointerLocked)) {
      if (this.gameState === 'PLAYING') this.setPaused(true);
      else if (this.gameState === 'PAUSED') this.setPaused(false);
      return;
    }
    if (this.gameState !== 'PLAYING') return;
    this.sound.unlock();

    if (code === 'KeyR') this.triggerReload();
    else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') this.triggerDash();
    else if (code === 'KeyE' || code === 'KeyF') this.triggerPickup();
    else if (code === 'KeyQ' || code === 'KeyH') this.triggerQuickHeal();
    else if (code === 'Digit1') this.selectWeaponSlot(0);
    else if (code === 'Digit2') this.selectWeaponSlot(1);
    else if (code === 'Digit3') this.selectWeaponSlot(2);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.gameState !== 'PLAYING' || this.isTouchMode) return;
    const sensMult = this.adsActive ? 0.55 : 1.0;

    if (this.pointerLocked) {
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      this.yaw -= dx * MOUSE_SENS * sensMult;
      this.pitch = clamp(this.pitch - dy * MOUSE_SENS * sensMult, -PITCH_LIMIT, PITCH_LIMIT);
      this.swayX = clamp(this.swayX - dx * 0.0008, -0.045, 0.045);
      this.swayY = clamp(this.swayY + dy * 0.0008, -0.045, 0.045);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yaw -= dx * MOUSE_SENS * 1.35 * sensMult;
      this.pitch = clamp(this.pitch - dy * MOUSE_SENS * 1.35 * sensMult, -PITCH_LIMIT, PITCH_LIMIT);
      this.swayX = clamp(this.swayX - dx * 0.0008, -0.045, 0.045);
      this.swayY = clamp(this.swayY + dy * 0.0008, -0.045, 0.045);
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if ((e.target as HTMLElement)?.closest('button')) return;
    if (this.gameState !== 'PLAYING') return;
    this.sound.unlock();

    if (e.button === 2) {
      this.adsActive = true;
      this.emitHud();
      return;
    }
    if (e.button !== 0) return;

    if (!this.pointerLocked && !this.isTouchMode) {
      this.requestAimLock();
      this.draggingLook = true;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
    }
    this.mouseDown = true;
    this.mouseJustPressed = true;
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      this.adsActive = false;
      this.emitHud();
      return;
    }
    if (e.button === 0) {
      this.mouseDown = false;
      this.draggingLook = false;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.gameState !== 'PLAYING') return;
    const p = this.getPlayer();
    if (!p || !p.alive) return;
    const filled = [0, 1, 2].filter((idx) => p.slots[idx] !== null);
    if (filled.length <= 1) return;
    const cur = filled.indexOf(p.activeSlot);
    const next = filled[(cur + (e.deltaY > 0 ? 1 : -1) + filled.length) % filled.length];
    this.selectWeaponSlot(next);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.mouseDown = false;
    this.adsActive = false;
    this.draggingLook = false;
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.destroyed) return;
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), FIXED_MAX_DT);
      this.animTime += dt;
      if (this.skyMat) this.skyMat.uniforms.uTime.value = this.animTime;

      this.textures.waterBump.offset.y += dt * 0.06;
      this.textures.waterBump.offset.x += dt * 0.025;
      if (this.cargoShip) {
        this.cargoShip.position.y = -0.75 + Math.sin(this.animTime * 0.85) * 0.28;
        this.cargoShip.rotation.z = Math.sin(this.animTime * 0.65) * 0.015;
      }

      if (this.gameState === 'TITLE_MENU') {
        const a = this.animTime * 0.11;
        this.camera.rotation.order = 'YXZ';
        this.camera.position.set(Math.cos(a) * 58 + 10, 26 + Math.sin(a * 0.7) * 3, Math.sin(a) * 48);
        this.camera.lookAt(6, 2, 0);
        if (Math.abs(this.camera.fov - 46) > 0.1) {
          this.camera.fov = 46;
          this.camera.updateProjectionMatrix();
        }
        this.titleFlareTimer -= dt;
        if (this.titleFlareTimer <= 0) {
          this.titleFlareTimer = 0.22;
          this.spawnSmoke(0, 0.6, 0, 0xff5247, 1.4, 5.2, 2.8, 0.62);
        }
        this.updateFx(dt);
        this.overlayCtx.clearRect(0, 0, this.viewW, this.viewH);
      } else if (this.gameState === 'PLAYING') {
        if (this.hitstopTimer > 0) this.hitstopTimer -= dt;
        else this.update(dt);
        this.syncSceneMeshes(dt);
        this.renderOverlay();
      } else {
        this.renderOverlay();
      }

      // Render world pass
      if (this.composer && !this.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);
      }

      // Dedicated First-Person Viewmodel pass (cleared depth = ZERO wall clipping!)
      if (this.gameState === 'PLAYING') {
        const p = this.getPlayer();
        const activeWep = p?.slots[p.activeSlot];
        const hideForScope = Boolean(activeWep?.specId === 'raptor_dmr' && this.adsBlend > 0.72);
        this.viewmodelRig.root.visible = Boolean(p?.alive && !hideForScope);
        if (this.viewmodelRig.root.visible) {
          this.renderer.clearDepth();
          this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
        }
      }

      if (this.isSoftwareGl) this.afterDraw(tick);
      else this.frameId = requestAnimationFrame(tick);
    };
    tick();
  }

  private update(dt: number): void {
    this.survivalTime += dt;
    this.shakeMag = Math.max(0, this.shakeMag - dt * 28);
    this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    this.recoilBloom = Math.max(0, this.recoilBloom - dt * 2.8);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 12, dt);
    this.recoilKickZ = THREE.MathUtils.damp(this.recoilKickZ, 0, 14, dt);
    this.recoilRotX = THREE.MathUtils.damp(this.recoilRotX, 0, 12, dt);
    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 10, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 10, dt);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 36);
    if (this.killStreakTimer > 0) {
      this.killStreakTimer -= dt;
      if (this.killStreakTimer <= 0) this.killStreak = 0;
    }

    this.stormShaderMat.uniforms.uTime.value = this.animTime;
    this.updateStorm(dt);

    const aliveNow = this.actors.filter((a) => a.alive).length;
    if (!this.airDropSpawned && this.survivalTime > (this.mode === 'battle_royale' ? 28 : 16) && aliveNow >= 3) {
      this.airDropSpawned = true;
      this.airDrop = {
        active: true,
        x: clamp(this.storm.targetX + (Math.random() - 0.5) * 260, 260, LAND_RIGHT_EDGE - 180),
        y: clamp(this.storm.targetY + (Math.random() - 0.5) * 260, 260, WORLD_SIZE - 260),
        altitude: 1,
        opened: false,
        smokeTimer: 0,
      };
      this.airDropRig.group.visible = true;
      this.sound.playAirDropHorn();
      this.pushFeed('AIR DROP', 'INBOUND', 'X BAY', false);
    }
    if (this.airDrop.active && !this.airDrop.opened) {
      if (this.airDrop.altitude > 0) {
        this.airDrop.altitude = Math.max(0, this.airDrop.altitude - dt * 0.16);
        this.airDropRig.canopy.visible = true;
        if (this.airDrop.altitude === 0) {
          this.airDropRig.canopy.visible = false;
          this.shakeMag = Math.max(this.shakeMag, 6);
          this.spawnSmokeBurst(gx(this.airDrop.x), gz(this.airDrop.y), 10, 0xfff5e0);
        }
      } else {
        this.airDrop.smokeTimer -= dt;
        if (this.airDrop.smokeTimer <= 0) {
          this.airDrop.smokeTimer = 0.14;
          this.spawnSmoke(gx(this.airDrop.x), 1.4, gz(this.airDrop.y), 0xff6b35, 1.3, 4.4, 2.1, 0.65);
        }
      }
      this.airDropRig.group.position.set(gx(this.airDrop.x), this.airDrop.altitude * 32, gz(this.airDrop.y));
      this.airDropRig.beacon.visible = Math.sin(this.animTime * 9) > 0;
    }

    for (let i = this.pendingExplosions.length - 1; i >= 0; i--) {
      this.pendingExplosions[i].delay -= dt;
      if (this.pendingExplosions[i].delay <= 0) {
        const exp = this.pendingExplosions.splice(i, 1)[0];
        this.detonateExplosion(exp.x, exp.y, exp.ownerId);
      }
    }

    for (const actor of this.actors) {
      if (!actor.alive) continue;
      actor.fireCooldown = Math.max(0, actor.fireCooldown - dt);
      actor.dashCooldown = Math.max(0, actor.dashCooldown - dt);
      actor.hitFlash = Math.max(0, actor.hitFlash - dt * 5);
      actor.muzzleFlash = Math.max(0, actor.muzzleFlash - dt * 16);
      actor.recoilOffset = Math.max(0, actor.recoilOffset - dt * 36);

      if (actor.reloadTimer > 0) {
        actor.reloadTimer -= dt;
        if (actor.reloadTimer <= 0) this.finishReload(actor);
      }
      if (actor.healTimer > 0) {
        actor.healTimer -= dt;
        if (actor.healTimer <= 0) this.finishHeal(actor);
      }

      if (dist(actor.x, actor.y, this.storm.x, this.storm.y) > this.storm.radius) {
        this.applyDamage(actor, this.storm.damagePerSec * dt, null, 'Thermal Zone', false, true, true);
        if (!actor.alive) continue;
      }

      if (actor.isPlayer) this.updatePlayer(actor, dt);
      else this.updateBot(actor, dt);

      this.resolveActorCollisions(actor);

      if (this.airDrop.active && !this.airDrop.opened && this.airDrop.altitude === 0) {
        if (dist(actor.x, actor.y, this.airDrop.x, this.airDrop.y) < 48) {
          this.openAirDrop(actor);
        }
      }
    }

    this.mouseJustPressed = false;
    this.updateBullets(dt);
    this.updateFx(dt);

    for (const item of this.loot) {
      item.bobPhase += dt * 3.2;
      if (Math.abs(item.vx) > 2 || Math.abs(item.vy) > 2) {
        item.x = clamp(item.x + item.vx * dt, 70, LAND_RIGHT_EDGE - 45);
        item.y = clamp(item.y + item.vy * dt, 70, WORLD_SIZE - 70);
        item.vx *= Math.pow(0.05, dt);
        item.vy *= Math.pow(0.05, dt);
      }
    }

    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      if (f.life <= 0) this.floats.splice(i, 1);
      else f.y += f.vy * dt * 0.04;
    }
    for (let i = this.dmgIndicators.length - 1; i >= 0; i--) {
      this.dmgIndicators[i].life -= dt;
      if (this.dmgIndicators[i].life <= 0) this.dmgIndicators.splice(i, 1);
    }
    for (let i = this.gunfirePings.length - 1; i >= 0; i--) {
      this.gunfirePings[i].life -= dt;
      if (this.gunfirePings[i].life <= 0) this.gunfirePings.splice(i, 1);
    }
    while (this.killFeed.length > 4) this.killFeed.shift();
    this.killFeed = this.killFeed.filter((k) => this.survivalTime - k.time < 7.5);

    const player = this.getPlayer();
    const aliveActors = this.actors.filter((a) => a.alive);
    if (player && player.alive && aliveActors.length === 1) {
      this.finishMatch(true, 1, '');
      return;
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.05) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateStorm(dt: number): void {
    const s = this.storm;
    s.timer -= dt;
    if (!s.shrinking) {
      if (s.timer <= 0) {
        s.shrinking = true;
        s.timer = s.phaseDuration;
        s.startX = s.x;
        s.startY = s.y;
        s.startRadius = s.radius;
      }
    } else {
      const p = clamp(1 - s.timer / s.phaseDuration, 0, 1);
      s.x = lerp(s.startX, s.targetX, p);
      s.y = lerp(s.startY, s.targetY, p);
      s.radius = lerp(s.startRadius, s.targetRadius, p);
      if (s.timer <= 0) {
        s.shrinking = false;
        s.phase += 1;
        s.damagePerSec = Math.min(18, 2.5 + s.phase * 2.2);
        const nextRadius = Math.max(85, s.radius * 0.54);
        const maxOff = Math.max(0, s.radius - nextRadius - 20);
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * maxOff * 0.55;
        s.targetX = clamp(s.x + Math.cos(a) * d, 260, LAND_RIGHT_EDGE - 180);
        s.targetY = clamp(s.y + Math.sin(a) * d, 260, WORLD_SIZE - 260);
        s.targetRadius = nextRadius;
        s.phaseDuration = Math.max(11, 20 - s.phase * 2);
        s.timer = Math.max(8, 15 - s.phase * 1.5);
      }
    }
  }

  private updatePlayer(p: Actor, dt: number): void {
    // Touch aim stick smoothly rotates FPP yaw/pitch
    if (this.isTouchMode && Math.hypot(this.virtualInput.aimX, this.virtualInput.aimY) > 0.1) {
      this.yaw -= this.virtualInput.aimX * dt * 2.6;
      this.pitch = clamp(this.pitch - this.virtualInput.aimY * dt * 1.8, -PITCH_LIMIT, PITCH_LIMIT);
    }

    // Camera-relative FPP horizontal basis vectors
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const rz = -Math.sin(this.yaw);

    // Sync player 2D facing angle with FPP camera forward
    p.angle = Math.atan2(fz, fx);

    let forwardInput = 0;
    let rightInput = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rightInput += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rightInput -= 1;
    if (Math.hypot(this.virtualInput.moveX, this.virtualInput.moveY) > 0.08) {
      rightInput = this.virtualInput.moveX;
      forwardInput = -this.virtualInput.moveY;
    }

    let ix = fx * forwardInput + rx * rightInput;
    let iy = fz * forwardInput + rz * rightInput;
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDirX * DASH_SPEED;
      p.vy = p.dashDirY * DASH_SPEED;
      if (Math.random() < 0.6) {
        this.spawnSmoke(gx(p.x), 0.35, gz(p.y), 0xffffff, 0.5, 1.3, 0.3, 0.45);
      }
    } else {
      const curWep = p.slots[p.activeSlot];
      const wepMult = curWep ? WEAPONS[curWep.specId].moveSpeedMult : 1;
      const healMult = p.healTimer > 0 ? 0.55 : 1;
      const adsMult = this.adsActive ? 0.68 : 1;
      const speed = BASE_PLAYER_SPEED * wepMult * healMult * adsMult;
      p.vx = lerp(p.vx, ix * speed, Math.min(1, dt * 16));
      p.vy = lerp(p.vy, iy * speed, Math.min(1, dt * 16));
    }

    // Subtle strafe roll tilt for snappy anime FPS feel
    this.camRoll = THREE.MathUtils.damp(this.camRoll, -rightInput * 0.022, 10, dt);

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const moveSpd = Math.hypot(p.vx, p.vy);
    if (moveSpd > 32) {
      p.walkPhase += dt * 12;
      this.viewBobPhase += dt * 11 * clamp(moveSpd / BASE_PLAYER_SPEED, 0.4, 1.2);
    }

    this.tryInteractLoot(p, false);

    const activeWep = p.slots[p.activeSlot];
    if (activeWep) {
      this.viewmodelRig.setWeapon(activeWep.specId);
      const spec = WEAPONS[activeWep.specId];
      const wantsFire = this.isTouchMode
        ? this.virtualInput.firing
        : spec.auto
          ? this.mouseDown
          : this.mouseJustPressed || this.mouseDown;
      if (wantsFire && p.fireCooldown <= 0 && p.reloadTimer <= 0 && p.dashTimer <= 0) {
        if (activeWep.ammoInMag > 0) {
          p.healTimer = 0;
          this.fireWeapon(p, activeWep);
        } else {
          this.startReload(p);
        }
      }
    }
  }

  private updateBot(bot: Actor, dt: number): void {
    const diff = DIFFICULTY_CONFIG[this.difficulty];
    bot.aiTimer -= dt;

    const dToTarget = dist(bot.x, bot.y, this.storm.targetX, this.storm.targetY);
    const inStorm = dist(bot.x, bot.y, this.storm.x, this.storm.y) > this.storm.radius - 40;
    const mustRotate = inStorm || (this.storm.shrinking && dToTarget > this.storm.targetRadius - 30);

    let bestEnemy: Actor | null = null;
    let bestDist = 620;
    for (const other of this.actors) {
      if (!other.alive || other.id === bot.id) continue;
      const d = dist(bot.x, bot.y, other.x, other.y);
      if (d < bestDist && this.hasLineOfSight(bot.x, bot.y, other.x, other.y)) {
        bestEnemy = other;
        bestDist = d;
      }
    }

    if (bestEnemy) {
      if (bot.aiState !== 'combat' || bot.aiEnemyId !== bestEnemy.id) {
        bot.aiReactionTimer = diff.botReactionTime * (0.75 + Math.random() * 0.5);
      }
      bot.aiState = 'combat';
      bot.aiEnemyId = bestEnemy.id;
    } else if (mustRotate) {
      bot.aiState = 'rotate';
      bot.aiEnemyId = null;
    } else if (bot.hp < 52 && bot.medkits > 0 && bot.healTimer <= 0) {
      this.startHeal(bot, 'medkit');
      bot.aiState = 'heal';
    } else if (bot.shield < 40 && bot.shieldPlates > 0 && bot.healTimer <= 0) {
      this.startHeal(bot, 'shield');
      bot.aiState = 'heal';
    } else if (bot.aiTimer <= 0) {
      bot.aiTimer = 1.6 + Math.random() * 2.2;
      const nearLoot = this.findNearestLoot(bot, 300);
      if (nearLoot) {
        bot.aiState = 'loot';
        bot.aiTargetX = nearLoot.x;
        bot.aiTargetY = nearLoot.y;
      } else {
        bot.aiState = 'roam';
        const r = Math.random() * Math.max(120, this.storm.targetRadius * 0.8);
        const a = Math.random() * Math.PI * 2;
        bot.aiTargetX = clamp(this.storm.targetX + Math.cos(a) * r, 100, LAND_RIGHT_EDGE - 80);
        bot.aiTargetY = clamp(this.storm.targetY + Math.sin(a) * r, 100, WORLD_SIZE - 100);
      }
    }

    let moveX = 0;
    let moveY = 0;
    if (bot.aiState === 'combat' && bestEnemy) {
      const toEnemy = Math.atan2(bestEnemy.y - bot.y, bestEnemy.x - bot.x);
      bot.angle = lerpAngle(bot.angle, toEnemy, Math.min(1, dt * 8.5));
      if (bot.aiTimer <= 0) {
        bot.aiTimer = 0.6 + Math.random() * 1.1;
        bot.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
      }
      const wep = bot.slots[bot.activeSlot];
      const ideal = wep?.specId === 'striker_shotgun' ? 140 : wep?.specId === 'raptor_dmr' ? 370 : 250;
      const radial = bestDist > ideal + 55 ? 0.65 : bestDist < ideal - 55 ? -0.65 : 0;
      const strafe = toEnemy + (Math.PI / 2) * bot.aiStrafeDir;
      moveX = Math.cos(toEnemy) * radial + Math.cos(strafe) * 0.8;
      moveY = Math.sin(toEnemy) * radial + Math.sin(strafe) * 0.8;

      if (bot.aiReactionTimer > 0) bot.aiReactionTimer -= dt;
      else if (wep && bot.fireCooldown <= 0 && bot.reloadTimer <= 0 && bot.healTimer <= 0) {
        if (wep.ammoInMag > 0) {
          this.fireWeapon(bot, wep, diff.botAccuracySpread, diff.botDamageMult, diff.botFireRateMult);
        } else this.startReload(bot);
      }
    } else if (bot.aiState === 'rotate') {
      const a = Math.atan2(this.storm.targetY - bot.y, this.storm.targetX - bot.x);
      moveX = Math.cos(a);
      moveY = Math.sin(a);
      bot.angle = lerpAngle(bot.angle, a, Math.min(1, dt * 6));
    } else if (bot.aiState === 'loot' || bot.aiState === 'roam') {
      if (dist(bot.x, bot.y, bot.aiTargetX, bot.aiTargetY) > 24) {
        const a = Math.atan2(bot.aiTargetY - bot.y, bot.aiTargetX - bot.x);
        moveX = Math.cos(a);
        moveY = Math.sin(a);
        bot.angle = lerpAngle(bot.angle, a, Math.min(1, dt * 5.5));
      } else bot.aiTimer = 0;
    }

    if (Math.hypot(moveX, moveY) > 0.1) {
      const des = Math.atan2(moveY, moveX);
      if (this.pointBlocked(bot.x + Math.cos(des) * 44, bot.y + Math.sin(des) * 44, 14)) {
        const altL = des - 1.1;
        const altR = des + 1.1;
        const chosen = !this.pointBlocked(bot.x + Math.cos(altL) * 44, bot.y + Math.sin(altL) * 44, 14) ? altL : altR;
        moveX = Math.cos(chosen);
        moveY = Math.sin(chosen);
      }
      const m = Math.hypot(moveX, moveY);
      moveX /= m;
      moveY /= m;
    }

    const speed = BASE_BOT_SPEED * (inStorm ? 1.15 : 1) * (bot.healTimer > 0 ? 0.5 : 1);
    bot.vx = lerp(bot.vx, moveX * speed, Math.min(1, dt * 8));
    bot.vy = lerp(bot.vy, moveY * speed, Math.min(1, dt * 8));
    bot.x += bot.vx * dt;
    bot.y += bot.vy * dt;
    if (Math.hypot(bot.vx, bot.vy) > 35) bot.walkPhase += dt * 10;

    this.tryInteractLoot(bot, false);
  }

  private findNearestLoot(actor: Actor, maxDist: number): LootItem | null {
    let best: LootItem | null = null;
    let bd = maxDist;
    for (const item of this.loot) {
      const d = dist(actor.x, actor.y, item.x, item.y);
      if (d < bd) {
        if (item.kind === 'weapon' && !this.isWeaponUpgrade(actor, item)) continue;
        if (item.kind === 'medkit' && actor.medkits >= 3) continue;
        if (item.kind === 'shield' && actor.shieldPlates >= 3) continue;
        best = item;
        bd = d;
      }
    }
    return best;
  }

  private isWeaponUpgrade(actor: Actor, item: LootItem): boolean {
    if (!item.weaponId) return false;
    if (actor.slots.findIndex((s) => s === null) !== -1) return true;
    const rank: Record<WeaponId, number> = {
      k9_pistol: 1,
      vektor_smg: 2.5,
      striker_shotgun: 3,
      falcon_ar: 4,
      ember_lmg: 4.3,
      raptor_dmr: 4.6,
    };
    const cur = actor.slots[actor.activeSlot];
    return (
      !cur ||
      rank[item.weaponId] * RARITY_MULTIPLIER[item.rarity || 'common'] >
        rank[cur.specId] * RARITY_MULTIPLIER[cur.rarity]
    );
  }

  private removeLootMesh(id: number): void {
    const m = this.lootMeshes.get(id);
    if (m) {
      this.lootGroup.remove(m);
      this.lootMeshes.delete(id);
    }
  }

  private tryInteractLoot(actor: Actor, manualSwap: boolean): void {
    for (let i = this.loot.length - 1; i >= 0; i--) {
      const item = this.loot[i];
      if (dist(actor.x, actor.y, item.x, item.y) > (manualSwap ? 54 : 34)) continue;
      if (item.kind === 'ammo') {
        actor.reserveAmmo += item.amount || 36;
        if (actor.isPlayer) {
          this.sound.playPickup();
          this.addFloat(item.x, item.y, `+${item.amount || 36} Ammo`, '#FACC15', 0.9);
        }
        this.removeLootMesh(item.id);
        this.loot.splice(i, 1);
      } else if (item.kind === 'medkit' && actor.medkits < 4) {
        actor.medkits += 1;
        if (actor.isPlayer) {
          this.sound.playPickup();
          this.addFloat(item.x, item.y, '+1 Medkit', '#10B981', 0.95);
        }
        this.removeLootMesh(item.id);
        this.loot.splice(i, 1);
      } else if (item.kind === 'shield' && actor.shieldPlates < 4) {
        actor.shieldPlates += 1;
        if (actor.isPlayer) {
          this.sound.playPickup();
          this.addFloat(item.x, item.y, '+1 Shield Plate', '#38BDF8', 0.95);
        }
        this.removeLootMesh(item.id);
        this.loot.splice(i, 1);
      } else if (item.kind === 'weapon' && item.weaponId) {
        const empty = actor.slots.findIndex((s) => s === null);
        if (empty !== -1) {
          actor.slots[empty] = this.makeWeapon(item.weaponId, item.rarity || 'common');
          actor.reserveAmmo += WEAPONS[item.weaponId].magSize;
          if (actor.isPlayer) {
            if (actor.slots[actor.activeSlot]?.specId === 'k9_pistol' && item.weaponId !== 'k9_pistol') {
              actor.activeSlot = empty;
              this.viewmodelRig.setWeapon(item.weaponId);
            }
            this.sound.playPickup();
            this.addFloat(item.x, item.y, `${WEAPONS[item.weaponId].shortName}`, '#FFFFFF', 1.0);
          } else if (item.weaponId !== 'k9_pistol') {
            actor.activeSlot = empty;
          }
          this.removeLootMesh(item.id);
          this.loot.splice(i, 1);
        } else if (manualSwap || (!actor.isPlayer && this.isWeaponUpgrade(actor, item))) {
          const old = actor.slots[actor.activeSlot];
          actor.slots[actor.activeSlot] = this.makeWeapon(item.weaponId, item.rarity || 'common');
          actor.reloadTimer = 0;
          if (old) this.spawnLoot(actor.x, actor.y, 'weapon', old.specId, old.rarity);
          if (actor.isPlayer) {
            this.viewmodelRig.setWeapon(item.weaponId);
            this.sound.playPickup();
            this.addFloat(item.x, item.y, `Equipped ${WEAPONS[item.weaponId].shortName}`, '#FF6B35', 1.0);
          }
          this.removeLootMesh(item.id);
          this.loot.splice(i, 1);
          if (manualSwap) return;
        }
      }
    }
  }

  private fireWeapon(actor: Actor, wep: WeaponInstance, extraSpread = 0, dmgScale = 1, rateScale = 1): void {
    const spec = WEAPONS[wep.specId];
    wep.ammoInMag -= 1;
    actor.fireCooldown = 1 / (spec.fireRate * rateScale);
    actor.muzzleFlash = 1;
    actor.recoilOffset = Math.min(9, spec.recoilKick);
    actor.shotsFired += 1;

    const rarityMult = RARITY_MULTIPLIER[wep.rarity];
    const movingRatio = clamp(Math.hypot(actor.vx, actor.vy) / BASE_PLAYER_SPEED, 0, 1);
    const adsSpreadMult = actor.isPlayer && this.adsActive ? 0.35 : 1.0;
    const totalSpread =
      (spec.spreadRad +
        movingRatio * spec.moveSpreadBonus +
        (actor.isPlayer ? this.recoilBloom * 0.065 : 0)) *
        adsSpreadMult +
      extraSpread;

    const pRef = this.getPlayer();
    const dToCam = pRef ? dist(actor.x, actor.y, pRef.x, pRef.y) * WORLD_SCALE : 0;

    // 3D origin: player shoots dead-center from eye height; bots shoot from weapon height
    const startH = actor.isPlayer ? EYE_HEIGHT : 1.32;
    const basePitch = actor.isPlayer ? this.pitch + this.recoilPitch : -0.005;
    const mx = actor.isPlayer
      ? actor.x + Math.cos(actor.angle) * 14
      : actor.x + Math.cos(actor.angle) * (actor.radius + spec.bodyLength * 0.72);
    const my = actor.isPlayer
      ? actor.y + Math.sin(actor.angle) * 14
      : actor.y + Math.sin(actor.angle) * (actor.radius + spec.bodyLength * 0.72);

    if (dToCam < 28) {
      this.muzzleLight.position.set(gx(mx), startH, gz(my));
      this.muzzleLight.color.setHex(actor.isPlayer ? 0xffe066 : 0xff5247);
      this.muzzleLight.intensity = actor.isPlayer ? 4.2 : 5.5;
    }

    for (let i = 0; i < spec.pellets; i++) {
      const a = actor.angle + (Math.random() - 0.5) * 2 * totalSpread;
      const pitchJitter = basePitch + (Math.random() - 0.5) * 2 * totalSpread * 0.85;
      const crit = Math.random() < spec.critChance;
      const dmg = spec.damage * rarityMult * dmgScale * (crit ? 1.4 : 1);
      const speed = spec.bulletSpeed * (0.94 + Math.random() * 0.12);
      const cosP = Math.cos(pitchJitter);
      const vx = Math.cos(a) * speed * cosP;
      const vy = Math.sin(a) * speed * cosP;
      const vy3 = Math.sin(pitchJitter) * speed * WORLD_SCALE;

      const id = this.nextBulletId++;
      this.bullets.push({
        id,
        ownerId: actor.id,
        x: mx,
        y: my,
        prevX: actor.x,
        prevY: actor.y,
        vx,
        vy,
        height: startH,
        prevHeight: startH,
        vy3,
        damage: dmg,
        color: crit ? '#FACC15' : spec.tracerColor,
        length: spec.tracerLength,
        life: spec.range / speed,
        maxLife: spec.range / speed,
        crit,
        armorPierce: spec.armorPierce,
      });

      const bMesh = new THREE.Mesh(
        this.bulletGeo,
        new THREE.MeshBasicMaterial({
          color: crit ? 0xfacc15 : actor.isPlayer ? 0x5eead4 : 0xff3b53,
        })
      );
      bMesh.position.set(gx(mx), startH - (actor.isPlayer ? 0.14 : 0), gz(my));
      _bulletDir.set(vx * WORLD_SCALE, vy3, vy * WORLD_SCALE).normalize();
      _bulletTarget.copy(bMesh.position).add(_bulletDir);
      bMesh.lookAt(_bulletTarget);
      this.bulletGroup.add(bMesh);
      this.bulletMeshes.set(id, bMesh);
    }

    const ea = actor.angle + Math.PI * 0.55 + (Math.random() - 0.5) * 0.4;
    const shell = new THREE.Mesh(this.shellGeo, this.shellMat);
    shell.position.set(gx(actor.x + Math.cos(ea) * 14), 0.09, gz(actor.y + Math.sin(ea) * 14));
    shell.rotation.set(Math.PI / 2, Math.random() * Math.PI, 0);
    this.addDecalMesh(shell);

    this.gunfirePings.push({ x: actor.x, y: actor.y, life: 1.1, maxLife: 1.1, isPlayer: actor.isPlayer });

    const vol = actor.isPlayer ? 1 : clamp(1 - dToCam / 62, 0, 0.72);
    this.sound.playShot(spec.id, vol);

    if (actor.isPlayer) {
      this.shakeMag = Math.max(this.shakeMag, spec.shake * (this.adsActive ? 0.55 : 0.9));
      this.recoilBloom = Math.min(1.0, this.recoilBloom + 0.24);
      this.recoilPitch = Math.min(0.085, this.recoilPitch + spec.recoilKick * 0.0028);
      this.recoilKickZ = Math.min(0.16, this.recoilKickZ + 0.065 + spec.recoilKick * 0.006);
      this.recoilRotX = Math.min(0.22, this.recoilRotX + 0.09 + spec.recoilKick * 0.008);
    }
    if (wep.ammoInMag === 0 && actor.reserveAmmo > 0) this.startReload(actor);
  }

  private startReload(actor: Actor): void {
    const wep = actor.slots[actor.activeSlot];
    if (!wep || actor.reloadTimer > 0) return;
    const spec = WEAPONS[wep.specId];
    if (wep.ammoInMag >= spec.magSize || actor.reserveAmmo <= 0) return;
    actor.healTimer = 0;
    actor.reloadDuration = spec.reloadTime;
    actor.reloadTimer = spec.reloadTime;
    if (actor.isPlayer) this.sound.playReload();
  }
  private finishReload(actor: Actor): void {
    const wep = actor.slots[actor.activeSlot];
    if (!wep) return;
    const take = Math.min(WEAPONS[wep.specId].magSize - wep.ammoInMag, actor.reserveAmmo);
    wep.ammoInMag += take;
    actor.reserveAmmo -= take;
  }
  private startHeal(actor: Actor, kind: 'medkit' | 'shield'): void {
    actor.reloadTimer = 0;
    actor.healKind = kind;
    actor.healDuration = kind === 'medkit' ? 2.1 : 1.5;
    actor.healTimer = actor.healDuration;
  }
  private finishHeal(actor: Actor): void {
    if (actor.healKind === 'medkit' && actor.medkits > 0) {
      actor.medkits -= 1;
      actor.hp = Math.min(actor.maxHp, actor.hp + 55);
      if (actor.isPlayer) {
        this.sound.playHealComplete();
        this.addFloat(actor.x, actor.y, '+55 HP', '#10B981', 1.05);
      }
    } else if (actor.healKind === 'shield' && actor.shieldPlates > 0) {
      actor.shieldPlates -= 1;
      actor.shield = Math.min(actor.maxShield, actor.shield + 50);
      if (actor.isPlayer) {
        this.sound.playHealComplete();
        this.addFloat(actor.x, actor.y, '+50 Shield', '#38BDF8', 1.05);
      }
    }
    actor.healKind = null;
  }
  private tryDash(actor: Actor): void {
    if (actor.dashCooldown > 0 || actor.dashTimer > 0) return;
    let dx = actor.vx;
    let dy = actor.vy;
    if (Math.hypot(dx, dy) < 20) {
      dx = Math.cos(actor.angle);
      dy = Math.sin(actor.angle);
    }
    const len = Math.hypot(dx, dy) || 1;
    actor.dashDirX = dx / len;
    actor.dashDirY = dy / len;
    actor.dashTimer = DASH_DURATION;
    actor.dashCooldown = DASH_COOLDOWN;
    actor.healTimer = 0;
    if (actor.isPlayer) {
      this.sound.playDash();
      this.shakeMag = Math.max(this.shakeMag, 2.2);
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevHeight = b.height;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.height += b.vy3 * dt;
      b.life -= dt;

      const mesh = this.bulletMeshes.get(b.id);
      if (mesh) {
        mesh.position.set(gx(b.x), b.height, gz(b.y));
      }

      if (b.height <= 0.05) {
        this.spawnSparks(gx(b.x), 0.12, gz(b.y), 0xffe066, 3);
        this.removeBullet(i, b.id);
        continue;
      }

      if (b.life <= 0 || b.height > 28 || b.x < 0 || b.y < 0 || b.x > WORLD_SIZE || b.y > WORLD_SIZE) {
        this.removeBullet(i, b.id);
        continue;
      }

      let hitObs: Obstacle | null = null;
      let hitObsT = 1;
      for (const o of this.obstacles) {
        if (!o.blocksBullets) continue;
        const maxH = getObstacleHeightMeters(o);
        if (Math.min(b.prevHeight, b.height) > maxH) continue;
        if (o.radius && (o.kind === 'tank' || o.kind === 'barrel')) {
          const res = segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, o.x + o.w / 2, o.y + o.h / 2, o.radius);
          if (res.hit && res.t < hitObsT) {
            const hAtHit = lerp(b.prevHeight, b.height, res.t);
            if (hAtHit <= maxH) {
              hitObsT = res.t;
              hitObs = o;
            }
          }
        } else {
          const res = segmentIntersectsRect(b.prevX, b.prevY, b.x, b.y, o.x, o.y, o.w, o.h);
          if (res.hit && res.t < hitObsT) {
            const hAtHit = lerp(b.prevHeight, b.height, res.t);
            if (hAtHit <= maxH) {
              hitObsT = res.t;
              hitObs = o;
            }
          }
        }
      }

      let hitActor: Actor | null = null;
      let hitActorT = hitObsT;
      let hitHeight = 1.2;
      for (const a of this.actors) {
        if (!a.alive || a.id === b.ownerId) continue;
        const res = segmentIntersectsCircle(b.prevX, b.prevY, b.x, b.y, a.x, a.y, a.radius + 4);
        if (res.hit && res.t < hitActorT) {
          const hAtHit = lerp(b.prevHeight, b.height, res.t);
          if (hAtHit >= 0.0 && hAtHit <= ACTOR_TOP_HEIGHT) {
            hitActorT = res.t;
            hitActor = a;
            hitHeight = hAtHit;
          }
        }
      }

      if (hitActor) {
        const hx = lerp(b.prevX, b.x, hitActorT);
        const hy = lerp(b.prevY, b.y, hitActorT);
        const attacker = this.actors.find((a) => a.id === b.ownerId) || null;
        if (attacker) attacker.shotsHit += 1;
        const wName = attacker?.slots[attacker.activeSlot]
          ? WEAPONS[attacker.slots[attacker.activeSlot]!.specId].shortName
          : 'Gunfire';
        const isHeadshot = Boolean(attacker?.isPlayer && hitHeight >= HEADSHOT_HEIGHT);
        const finalDmg = isHeadshot ? b.damage * 1.75 : b.damage;
        const hadShield = hitActor.shield > 0;
        this.applyDamage(
          hitActor,
          finalDmg,
          attacker,
          wName,
          b.crit || isHeadshot,
          false,
          false,
          b.armorPierce,
          isHeadshot
        );
        this.spawnSparks(gx(hx), hitHeight, gz(hy), isHeadshot ? 0xfacc15 : hadShield ? 0x38bdf8 : 0xff6b81, isHeadshot ? 9 : 5);
        this.removeBullet(i, b.id);
      } else if (hitObs) {
        const hx = lerp(b.prevX, b.x, hitObsT);
        const hy = lerp(b.prevY, b.y, hitObsT);
        const hitH = lerp(b.prevHeight, b.height, hitObsT);
        this.damageObstacle(hitObs, b.damage, b.ownerId, hx, hy, hitH);
        this.removeBullet(i, b.id);
      }
    }
  }

  private removeBullet(idx: number, id: number): void {
    const m = this.bulletMeshes.get(id);
    if (m) {
      this.bulletGroup.remove(m);
      this.bulletMeshes.delete(id);
    }
    this.bullets.splice(idx, 1);
  }

  private damageObstacle(o: Obstacle, dmg: number, ownerId: number, hx: number, hy: number, hitH = 1.2): void {
    const color = o.kind === 'crate' ? 0x2dd4bf : o.kind === 'barrel' ? 0xff6b35 : 0xffe066;
    this.spawnSparks(gx(hx), hitH, gz(hy), color, 4);
    o.hitFlash = 1;
    if (!o.destructible || o.hp === undefined) return;
    o.hp -= dmg;
    if (o.hp <= 0) {
      const idx = this.obstacles.indexOf(o);
      if (idx !== -1) this.obstacles.splice(idx, 1);
      const mesh = this.obstacleMeshes.get(o.id);
      if (mesh) {
        this.mapGroup.remove(mesh);
        this.obstacleMeshes.delete(o.id);
      }
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      if (o.explosive) {
        this.detonateExplosion(cx, cy, ownerId);
      } else {
        const owner = this.actors.find((a) => a.id === ownerId);
        if (owner) owner.lootOpened += 1;
        this.spawnDebris(gx(cx), 1.0, gz(cy), 0x26738a, 8);
        this.spawnSmokeBurst(gx(cx), gz(cy), 6, 0x99f6e4);
        if (Math.random() < 0.58) {
          const wList: WeaponId[] = ['falcon_ar', 'striker_shotgun', 'vektor_smg', 'ember_lmg', 'raptor_dmr'];
          const pick = wList[Math.floor(Math.random() * wList.length)];
          const rar: Rarity = Math.random() > 0.8 ? 'epic' : Math.random() > 0.42 ? 'rare' : 'common';
          this.spawnLoot(cx, cy, 'weapon', pick, rar);
        }
        this.spawnLoot(cx + 12, cy - 8, Math.random() > 0.45 ? 'shield' : 'medkit');
        this.spawnLoot(cx - 10, cy + 10, 'ammo', undefined, undefined, 32);
      }
    }
  }

  private detonateExplosion(x: number, y: number, ownerId: number): void {
    const wx = gx(x);
    const wz = gz(y);
    const pRef = this.getPlayer();
    const dToCam = pRef ? Math.hypot(wx - gx(pRef.x), wz - gz(pRef.y)) : 0;
    this.sound.playExplosion(clamp(1 - dToCam / 72, 0.25, 1));
    this.shakeMag = Math.max(this.shakeMag, clamp(16 - dToCam / 4.5, 3, 16));
    if (dToCam < 40) this.hitstopTimer = Math.max(this.hitstopTimer, 0.028);

    this.muzzleLight.position.set(wx, 2.5, wz);
    this.muzzleLight.color.setHex(0xff7722);
    this.muzzleLight.intensity = 18;

    const scorch = new THREE.Mesh(
      this.scorchGeo,
      new THREE.MeshBasicMaterial({
        map: this.textures.softShadowMap,
        color: 0x161829,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(wx, 0.14, wz);
    this.addDecalMesh(scorch);

    const ring = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xff6b35,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wx, 0.3, wz);
    this.fxGroup.add(ring);
    this.fxList.push({
      mesh: ring,
      vx: 0,
      vy: 0,
      vz: 0,
      startScale: 1,
      endScale: 11,
      life: 0.42,
      maxLife: 0.42,
      drag: 1,
      gravity: 0,
      kind: 'ring',
    });

    this.spawnSparks(wx, 1.2, wz, 0xffe066, 16);
    this.spawnSmokeBurst(wx, wz, 10, 0x26293d);
    this.spawnSmokeBurst(wx, wz, 7, 0xff6b35);

    const radius = 148;
    const owner = this.actors.find((a) => a.id === ownerId) || null;
    for (const actor of this.actors) {
      if (!actor.alive) continue;
      const d = dist(x, y, actor.x, actor.y);
      if (d < radius) {
        const falloff = 1 - d / radius;
        this.applyDamage(actor, 92 * falloff, owner, 'Fuel Barrel', falloff > 0.55, false, false, 0.4);
      }
    }
    for (const o of [...this.obstacles]) {
      if (!o.destructible) continue;
      const ox = o.x + o.w / 2;
      const oy = o.y + o.h / 2;
      const d = dist(x, y, ox, oy);
      if (d < radius && d > 8) {
        if (o.explosive) {
          const idx = this.obstacles.indexOf(o);
          if (idx !== -1) this.obstacles.splice(idx, 1);
          const m = this.obstacleMeshes.get(o.id);
          if (m) {
            this.mapGroup.remove(m);
            this.obstacleMeshes.delete(o.id);
          }
          this.pendingExplosions.push({ x: ox, y: oy, ownerId, delay: 0.14 });
        } else {
          this.damageObstacle(o, 75, ownerId, ox, oy);
        }
      }
    }
  }

  private openAirDrop(actor: Actor): void {
    this.airDrop.opened = true;
    actor.lootOpened += 1;
    this.airDropRig.group.visible = false;
    this.spawnSmokeBurst(gx(this.airDrop.x), gz(this.airDrop.y), 10, 0xff6b35);
    const epics: WeaponId[] = ['raptor_dmr', 'ember_lmg', 'falcon_ar'];
    this.spawnLoot(
      this.airDrop.x - 18,
      this.airDrop.y + 12,
      'weapon',
      epics[Math.floor(Math.random() * epics.length)],
      'epic'
    );
    this.spawnLoot(this.airDrop.x + 20, this.airDrop.y + 10, 'shield');
    this.spawnLoot(this.airDrop.x, this.airDrop.y + 24, 'medkit');
    this.spawnLoot(this.airDrop.x + 12, this.airDrop.y - 18, 'ammo', undefined, undefined, 60);
    if (actor.isPlayer) {
      this.sound.playVictory();
      this.addFloat(this.airDrop.x, this.airDrop.y, 'Air Drop Opened', '#FF6B35', 1.15);
    }
  }

  private applyDamage(
    victim: Actor,
    rawAmount: number,
    attacker: Actor | null,
    weaponLabel: string,
    crit: boolean,
    silent = false,
    bypassShield = false,
    armorPierce = 0,
    isHeadshot = false
  ): void {
    if (!victim.alive) return;
    let remaining = rawAmount;
    let shieldDamaged = 0;
    let shieldBroke = false;

    if (!bypassShield && victim.shield > 0) {
      const pierce = remaining * armorPierce;
      const toShield = remaining - pierce;
      shieldDamaged = Math.min(victim.shield, toShield);
      victim.shield -= shieldDamaged;
      if (victim.shield <= 0.05) {
        victim.shield = 0;
        shieldBroke = true;
      }
      remaining = pierce + (toShield - shieldDamaged);
    }

    victim.hp -= remaining;
    victim.hitFlash = 1;
    if (attacker && attacker.id !== victim.id) {
      victim.lastHitById = attacker.id;
      attacker.damageDealt += Math.max(0, rawAmount);
    }

    if (victim.isPlayer && !silent) {
      this.sound.playPlayerHurt();
      if (shieldBroke) this.sound.playShieldBreak();
      this.shakeMag = Math.max(this.shakeMag, 4.2);
      if (attacker) {
        // Compute attacker angle RELATIVE to player's FPP forward angle!
        const worldAngle = Math.atan2(attacker.y - victim.y, attacker.x - victim.x);
        const relAngle = worldAngle - victim.angle;
        this.dmgIndicators.push({
          angle: relAngle,
          life: 0.55,
          maxLife: 0.55,
        });
      }
    }

    if (attacker?.isPlayer && !victim.isPlayer && !silent) {
      this.hitmarkerTimer = 0.16;
      this.hitmarkerCrit = crit;
      this.hitmarkerKill = victim.hp <= 0;
      if (shieldBroke) {
        this.sound.playShieldBreak();
        this.addFloat(victim.x, victim.y, 'CRACKED', '#38BDF8', 1.05);
      } else {
        this.sound.playHitmarker(crit, shieldDamaged > remaining);
      }
      const rounded = Math.max(1, Math.round(rawAmount));
      this.addFloat(
        victim.x + (Math.random() - 0.5) * 16,
        victim.y,
        isHeadshot ? `HEADSHOT ${rounded}!` : crit ? `${rounded}!` : `${rounded}`,
        isHeadshot ? '#FFE066' : crit ? '#FF6B35' : shieldDamaged > remaining ? '#38BDF8' : '#FFFFFF',
        isHeadshot ? 1.25 : crit ? 1.15 : 0.94
      );
    }

    if (victim.hp <= 0) {
      victim.hp = 0;
      victim.alive = false;
      this.handleElimination(victim, attacker, weaponLabel);
    }
  }

  private handleElimination(victim: Actor, attacker: Actor | null, weaponLabel: string): void {
    const aliveRemaining = this.actors.filter((a) => a.alive).length;
    const killerName = attacker && attacker.id !== victim.id ? attacker.name : 'Thermal Zone';
    this.pushFeed(killerName, victim.name, weaponLabel, victim.isPlayer || Boolean(attacker?.isPlayer));

    const rig = this.actorRigs.get(victim.id);
    if (rig) {
      this.actorGroup.remove(rig.root);
      this.actorRigs.delete(victim.id);
    }
    this.spawnSmokeBurst(gx(victim.x), gz(victim.y), 7, 0xff3b53);

    const bestWep = victim.slots.find((s) => s && s.specId !== 'k9_pistol') || victim.slots[0];
    if (bestWep) this.spawnLoot(victim.x, victim.y, 'weapon', bestWep.specId, bestWep.rarity);
    this.spawnLoot(victim.x + 14, victim.y - 10, 'shield');
    this.spawnLoot(victim.x - 14, victim.y + 10, 'medkit');
    this.spawnLoot(victim.x, victim.y + 16, 'ammo', undefined, undefined, 40);

    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      if (attacker.isPlayer) {
        this.sound.playElimination();
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
        this.shakeMag = Math.max(this.shakeMag, 8.0);
        this.killStreak += 1;
        this.killStreakTimer = 8;
        this.addFloat(victim.x, victim.y, 'ELIMINATED', '#FF6B35', 1.28);
      }
    }
    if (victim.isPlayer) this.finishMatch(false, aliveRemaining + 1, killerName);
  }

  private finishMatch(victory: boolean, placement: number, eliminatedBy: string): void {
    this.victory = victory;
    this.placement = placement;
    this.eliminatedBy = eliminatedBy;
    this.gameState = 'GAME_OVER';
    this.mouseDown = false;
    this.adsActive = false;
    this.draggingLook = false;
    this.keys.clear();
    this.exitAimLock();
    if (victory) this.sound.playVictory();
    const snap = this.buildSnapshot();
    this.onHudUpdate(snap);
    this.onMatchEnd(snap);
  }

  private spawnLoot(
    x: number,
    y: number,
    kind: LootItem['kind'],
    weaponId?: WeaponId,
    rarity?: Rarity,
    amount?: number
  ): void {
    const a = Math.random() * Math.PI * 2;
    const spd = 65 + Math.random() * 55;
    const id = this.nextLootId++;
    const item: LootItem = {
      id,
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      kind,
      weaponId,
      rarity,
      amount,
      bobPhase: Math.random() * Math.PI * 2,
    };
    this.loot.push(item);
    const mesh = createLootModel(kind, weaponId, rarity || 'common');
    mesh.position.set(gx(x), 0, gz(y));
    this.lootGroup.add(mesh);
    this.lootMeshes.set(id, mesh);
  }

  private spawnSparks(x: number, y: number, z: number, color: number, count: number): void {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.set(x, y, z);
      this.fxGroup.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 11;
      this.fxList.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 3 + Math.random() * 7,
        vz: Math.sin(a) * spd,
        startScale: 1.1,
        endScale: 0.1,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        drag: 0.92,
        gravity: 20,
        kind: 'spark',
      });
    }
  }

  private spawnDebris(x: number, y: number, z: number, color: number, count: number): void {
    const mat = toonMat({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.debrisGeo, mat);
      m.position.set(x, y, z);
      this.fxGroup.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 8;
      this.fxList.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 4 + Math.random() * 6,
        vz: Math.sin(a) * spd,
        startScale: 1,
        endScale: 0.6,
        life: 0.65,
        maxLife: 0.65,
        drag: 0.92,
        gravity: 22,
        kind: 'debris',
      });
    }
  }

  private spawnSmoke(
    x: number,
    y: number,
    z: number,
    color: number,
    startScale: number,
    endScale: number,
    maxLife: number,
    opacity = 0.68
  ): void {
    const mat = new THREE.SpriteMaterial({
      map: this.textures.smokeMap,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
    sp.scale.setScalar(startScale);
    this.fxGroup.add(sp);
    this.fxList.push({
      mesh: sp,
      vx: 0.6 + (Math.random() - 0.5) * 0.9,
      vy: 2.2 + Math.random() * 1.4,
      vz: (Math.random() - 0.5) * 0.9,
      startScale,
      endScale,
      life: maxLife,
      maxLife,
      drag: 0.95,
      gravity: 0,
      kind: 'smoke',
    });
  }

  private spawnSmokeBurst(x: number, z: number, count: number, color: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnSmoke(
        x + (Math.random() - 0.5) * 2.2,
        0.9 + Math.random() * 1.2,
        z + (Math.random() - 0.5) * 2.2,
        color,
        1.1,
        3.8 + Math.random() * 1.8,
        0.85 + Math.random() * 0.55,
        0.72
      );
    }
  }

  private updateFx(dt: number): void {
    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const f = this.fxList[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.fxGroup.remove(f.mesh);
        this.fxList.splice(i, 1);
        continue;
      }
      const t = 1 - f.life / f.maxLife;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.vy -= f.gravity * dt;
      if (f.mesh.position.y < 0.08 && f.kind === 'debris') {
        f.mesh.position.y = 0.08;
        f.vy *= -0.35;
      }
      const damp = Math.pow(f.drag, dt * 60);
      f.vx *= damp;
      f.vz *= damp;
      const sc = lerp(f.startScale, f.endScale, t);
      f.mesh.scale.setScalar(sc);
      if (f.kind === 'smoke' || f.kind === 'ring') {
        const mat = f.mesh.material as THREE.Material & { opacity?: number };
        if (mat.opacity !== undefined) mat.opacity = (1 - t) * (f.kind === 'ring' ? 0.95 : 0.72);
      }
      if (f.kind === 'debris' || f.kind === 'spark') {
        f.mesh.rotation.x += dt * 8;
        f.mesh.rotation.y += dt * 6;
      }
    }
  }

  private addDecalMesh(m: THREE.Mesh): void {
    this.decalGroup.add(m);
    this.decalMeshes.push(m);
    if (this.decalMeshes.length > 90) {
      const old = this.decalMeshes.shift();
      if (old) this.decalGroup.remove(old);
    }
  }

  private addFloat(x: number, y: number, text: string, color: string, scale = 1): void {
    this.floats.push({ x, y, vy: 58, text, color, life: 0.72, maxLife: 0.72, scale });
  }

  private pushFeed(killer: string, victim: string, weapon: string, involvesPlayer: boolean): void {
    this.killFeed.push({
      id: this.nextFeedId++,
      killer,
      victim,
      weapon,
      time: this.survivalTime,
      involvesPlayer,
    });
  }

  private resolveActorCollisions(actor: Actor): void {
    actor.x = clamp(actor.x, 44 + actor.radius, LAND_RIGHT_EDGE - 16 - actor.radius);
    actor.y = clamp(actor.y, 44 + actor.radius, WORLD_SIZE - 44 - actor.radius);

    for (const o of this.obstacles) {
      if (!o.blocksMovement) continue;
      if (o.radius && (o.kind === 'tank' || o.kind === 'barrel' || o.kind === 'tree')) {
        const cx = o.x + o.w / 2;
        const cy = o.y + o.h / 2;
        const dx = actor.x - cx;
        const dy = actor.y - cy;
        const d = Math.hypot(dx, dy);
        const minD = actor.radius + o.radius;
        if (d < minD) {
          const nx = d > 0.001 ? dx / d : 1;
          const ny = d > 0.001 ? dy / d : 0;
          actor.x = cx + nx * minD;
          actor.y = cy + ny * minD;
        }
      } else {
        const closestX = clamp(actor.x, o.x, o.x + o.w);
        const closestY = clamp(actor.y, o.y, o.y + o.h);
        const dx = actor.x - closestX;
        const dy = actor.y - closestY;
        const dSq = dx * dx + dy * dy;
        if (dSq < actor.radius * actor.radius) {
          const d = Math.sqrt(dSq);
          if (d > 0.001) {
            const push = actor.radius - d;
            actor.x += (dx / d) * push;
            actor.y += (dy / d) * push;
          } else actor.y = o.y - actor.radius;
        }
      }
    }

    for (const other of this.actors) {
      if (!other.alive || other.id <= actor.id) continue;
      const dx = other.x - actor.x;
      const dy = other.y - actor.y;
      const d = Math.hypot(dx, dy);
      const minD = actor.radius + other.radius;
      if (d < minD && d > 0.001) {
        const push = (minD - d) * 0.5;
        actor.x -= (dx / d) * push;
        actor.y -= (dy / d) * push;
        other.x += (dx / d) * push;
        other.y += (dy / d) * push;
      }
    }
  }

  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    for (const o of this.obstacles) {
      if (!o.blocksBullets || o.kind === 'crate' || o.kind === 'barrel' || o.kind === 'barrier') continue;
      if (o.radius && o.kind === 'tank') {
        if (segmentIntersectsCircle(x1, y1, x2, y2, o.x + o.w / 2, o.y + o.h / 2, o.radius).hit) return false;
      } else {
        if (segmentIntersectsRect(x1, y1, x2, y2, o.x, o.y, o.w, o.h).hit) return false;
      }
    }
    return true;
  }

  private pointBlocked(px: number, py: number, pad: number): boolean {
    if (px < 50 || px > LAND_RIGHT_EDGE - 30 || py < 50 || py > WORLD_SIZE - 50) return true;
    for (const o of this.obstacles) {
      if (!o.blocksMovement) continue;
      if (px > o.x - pad && px < o.x + o.w + pad && py > o.y - pad && py < o.y + o.h + pad) return true;
    }
    return false;
  }

  private syncSceneMeshes(dt: number): void {
    for (const a of this.actors) {
      if (!a.alive) continue;
      const rig = this.actorRigs.get(a.id);
      if (!rig) continue;
      if (a.isPlayer) {
        rig.root.visible = false;
        continue;
      }
      rig.root.position.set(gx(a.x), 0, gz(a.y));
      rig.body.rotation.y = Math.atan2(Math.cos(a.angle), Math.sin(a.angle));

      const activeWep = a.slots[a.activeSlot];
      if (activeWep) rig.setWeapon(activeWep.specId);

      const speedRatio = clamp(Math.hypot(a.vx, a.vy) / BASE_PLAYER_SPEED, 0, 1);
      rig.leftLeg.rotation.x = Math.sin(a.walkPhase) * 0.68 * speedRatio;
      rig.rightLeg.rotation.x = -Math.sin(a.walkPhase) * 0.68 * speedRatio;
      rig.body.position.y = Math.abs(Math.sin(a.walkPhase)) * 0.09 * speedRatio;
      // Bouncy anime scarf tail flutter
      rig.scarfTail.rotation.x = 0.24 + speedRatio * 0.55 + Math.sin(this.animTime * 8 + a.id) * 0.08;

      rig.weaponPivot.position.z = 0.36 - a.recoilOffset * 0.035;
      rig.muzzleFlash.visible = a.muzzleFlash > 0.12;
      if (rig.muzzleFlash.visible) {
        rig.muzzleFlash.rotation.z += dt * 32;
        rig.muzzleFlash.scale.setScalar(1.0 + a.muzzleFlash * 0.9);
      }

      for (const m of rig.bodyMats) {
        m.emissive.setHex(a.hitFlash > 0.25 ? 0xffffff : 0x000000);
        m.emissiveIntensity = a.hitFlash * 0.7;
      }

      const damaged = a.hp < a.maxHp || a.shield < a.maxShield;
      rig.hpBarGroup.visible = damaged;
      if (damaged) {
        rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
        rig.hpFill.scale.x = Math.max(0.01, a.hp / a.maxHp);
        rig.hpFill.position.x = -0.81 * (1 - rig.hpFill.scale.x);
        rig.shieldFill.scale.x = Math.max(0.001, a.shield / a.maxShield);
        rig.shieldFill.position.x = -0.81 * (1 - rig.shieldFill.scale.x);
      }
    }

    for (const item of this.loot) {
      const m = this.lootMeshes.get(item.id);
      if (!m) continue;
      m.position.set(gx(item.x), 0, gz(item.y));
      const sp = m.getObjectByName('spinner');
      if (sp) {
        sp.rotation.y += dt * 1.9;
        sp.position.y = 0.85 + Math.sin(item.bobPhase) * 0.14;
      }
    }

    this.stormWall.position.set(gx(this.storm.x), 11, gz(this.storm.y));
    const sr = Math.max(0.5, gs(this.storm.radius));
    this.stormWall.scale.set(sr, 1, sr);
    this.safeRing.position.set(gx(this.storm.targetX), 0.26, gz(this.storm.targetY));
    const tr = Math.max(0.5, gs(this.storm.targetRadius));
    this.safeRing.scale.set(tr, 1, tr);

    // First-Person Camera + Viewmodel animation sync
    const player = this.getPlayer();
    if (player && player.alive) {
      const activeWep = player.slots[player.activeSlot];
      const spec = activeWep ? VIEWMODEL_SPECS[activeWep.specId] : VIEWMODEL_SPECS.falcon_ar;

      this.adsBlend = THREE.MathUtils.damp(this.adsBlend, this.adsActive && player.reloadTimer <= 0 ? 1 : 0, 14, dt);
      const targetFov =
        lerp(HIP_FOV, spec.adsFov, this.adsBlend) + (player.dashTimer > 0 ? 10 : 0);
      if (Math.abs(this.camCurFov - targetFov) > 0.05) {
        this.camCurFov = THREE.MathUtils.damp(this.camCurFov, targetFov, 12, dt);
        this.camera.fov = this.camCurFov;
        this.camera.updateProjectionMatrix();
      }

      const px = gx(player.x);
      const pz = gz(player.y);
      const moveRatio = clamp(Math.hypot(player.vx, player.vy) / BASE_PLAYER_SPEED, 0, 1);
      const bobY = Math.abs(Math.sin(this.viewBobPhase)) * 0.055 * moveRatio * (1 - this.adsBlend * 0.8);
      const shakeX = (Math.random() - 0.5) * this.shakeMag * 0.012;
      const shakeY = (Math.random() - 0.5) * this.shakeMag * 0.012;

      this.camera.rotation.order = 'YXZ';
      this.camera.position.set(px + shakeX, EYE_HEIGHT + bobY + shakeY, pz);
      this.camera.rotation.set(
        clamp(this.pitch + this.recoilPitch, -PITCH_LIMIT - 0.1, PITCH_LIMIT + 0.1),
        this.yaw,
        this.camRoll
      );

      // Keep crisp shadow map centered around the player
      this.sunLight.position.set(px + 34, 52, pz + 28);
      this.sunLight.target.position.set(px, 0, pz);

      // Viewmodel position: lerp Hip -> ADS + walk bob + mouse sway + reload drop + recoil kick!
      _vmTargetPos.copy(spec.hipPos).lerp(spec.adsPos, this.adsBlend);
      const vmBobX = Math.cos(this.viewBobPhase) * 0.014 * moveRatio * (1 - this.adsBlend * 0.82);
      const vmBobY = Math.abs(Math.sin(this.viewBobPhase)) * 0.018 * moveRatio * (1 - this.adsBlend * 0.82);
      const reloadT = player.reloadTimer > 0 ? 1 - player.reloadTimer / player.reloadDuration : 0;
      const reloadDrop = player.reloadTimer > 0 ? Math.sin(reloadT * Math.PI) * 0.18 : 0;
      const reloadCant = player.reloadTimer > 0 ? Math.sin(reloadT * Math.PI) * 0.45 : 0;

      this.viewmodelRig.weaponPivot.position.set(
        _vmTargetPos.x + vmBobX + this.swayX * (1 - this.adsBlend * 0.72),
        _vmTargetPos.y - vmBobY + this.swayY * (1 - this.adsBlend * 0.72) - reloadDrop,
        _vmTargetPos.z + this.recoilKickZ
      );
      this.viewmodelRig.weaponPivot.rotation.set(
        this.recoilRotX - reloadDrop * 0.8,
        this.swayX * 0.8 * (1 - this.adsBlend * 0.7),
        reloadCant
      );

      // Crisp anime 4-point star muzzle flash on first-person gun
      this.viewmodelRig.muzzleFlash.visible = player.muzzleFlash > 0.14;
      if (this.viewmodelRig.muzzleFlash.visible) {
        this.viewmodelRig.muzzleFlash.rotation.z += dt * 45;
        const s = (0.75 + player.muzzleFlash * 0.9) * (this.adsActive ? 0.65 : 1.0);
        this.viewmodelRig.muzzleFlash.scale.setScalar(s);
      }
    }
  }

  private renderOverlay(): void {
    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);
    const p = this.getPlayer();
    const cx = this.viewW / 2;
    const cy = this.viewH / 2;

    // Anime radial speed lines during Dash!
    if (p && p.alive && p.dashTimer > 0) {
      const intensity = clamp(p.dashTimer / DASH_DURATION, 0, 1);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${intensity * 0.55})`;
      const numLines = 28;
      for (let i = 0; i < numLines; i++) {
        const a = (i / numLines) * Math.PI * 2 + Math.sin(this.animTime * 20 + i) * 0.08;
        const inner = Math.min(this.viewW, this.viewH) * (0.28 + (i % 3) * 0.06);
        const outer = Math.max(this.viewW, this.viewH) * 0.72;
        ctx.lineWidth = 1.5 + (i % 2) * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Project floating 3D damage numbers to screen coordinates
    for (const f of this.floats) {
      _projVec.set(gx(f.x), 2.55 + (1 - f.life / f.maxLife) * 1.4, gz(f.y));
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;
      const sx = (_projVec.x * 0.5 + 0.5) * this.viewW;
      const sy = (-_projVec.y * 0.5 + 0.5) * this.viewH;
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `700 ${Math.round(15 * f.scale)}px "Barlow Condensed", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#161829';
      ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx, sy);
      ctx.restore();
    }

    // FPP centered hit arcs, reload/heal arcs, storm pulse
    if (p && p.alive) {
      for (const ind of this.dmgIndicators) {
        const a = ind.life / ind.maxLife;
        // Convert relative yaw angle so behind = bottom (+PI/2), left = left (PI), right = right (0), ahead = top (-PI/2)
        const screenAngle = ind.angle - Math.PI / 2;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 59, 83, ${a * 0.92})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cx, cy, 86, screenAngle - 0.34, screenAngle + 0.34);
        ctx.stroke();
        ctx.restore();
      }

      if (p.reloadTimer > 0) {
        const prog = 1 - p.reloadTimer / p.reloadDuration;
        ctx.save();
        ctx.strokeStyle = 'rgba(22, 24, 41, 0.7)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#2DD4BF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
        ctx.stroke();
        ctx.restore();
      }

      if (p.healTimer > 0) {
        const prog = 1 - p.healTimer / p.healDuration;
        ctx.save();
        ctx.strokeStyle = p.healKind === 'shield' ? '#38BDF8' : '#10B981';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
        ctx.stroke();
        ctx.restore();
      }

      if (dist(p.x, p.y, this.storm.x, this.storm.y) > this.storm.radius) {
        ctx.strokeStyle = `rgba(255,59,83,${0.26 + Math.sin(this.animTime * 6) * 0.1})`;
        ctx.lineWidth = 32;
        ctx.strokeRect(0, 0, this.viewW, this.viewH);
      }
    }

    // Crisp tactical minimap with FPP FOV view cone (desktop)
    if (this.viewW >= 768 && this.gameState === 'PLAYING') {
      const size = 148;
      const mx = 20;
      const my = this.viewH - size - 20;
      const sc = size / WORLD_SIZE;
      ctx.save();
      ctx.fillStyle = 'rgba(20, 23, 38, 0.88)';
      ctx.fillRect(mx, my, size, size);
      ctx.beginPath();
      ctx.rect(mx, my, size, size);
      ctx.clip();
      ctx.fillStyle = '#4B5060';
      ctx.fillRect(mx, my, LAND_RIGHT_EDGE * sc, size);
      ctx.fillStyle = '#1C85AD';
      ctx.fillRect(mx + LAND_RIGHT_EDGE * sc, my, (WORLD_SIZE - LAND_RIGHT_EDGE) * sc, size);
      for (const f of this.floors) {
        if (f.kind === 'water' || f.kind === 'sand_patch') continue;
        ctx.fillStyle = f.kind === 'asphalt' ? '#2A3348' : f.kind === 'helipad' ? '#6D7F99' : '#6A6E7A';
        ctx.fillRect(mx + f.x * sc, my + f.y * sc, Math.max(1, f.w * sc), Math.max(1, f.h * sc));
      }
      for (const ping of this.gunfirePings) {
        if (ping.isPlayer) continue;
        const a = ping.life / ping.maxLife;
        ctx.fillStyle = `rgba(255,59,83,${a})`;
        ctx.beginPath();
        ctx.arc(mx + ping.x * sc, my + ping.y * sc, 3 + (1 - a) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (this.airDrop.active && !this.airDrop.opened) {
        ctx.fillStyle = '#FF6B35';
        ctx.fillRect(mx + this.airDrop.x * sc - 3, my + this.airDrop.y * sc - 3, 6, 6);
      }
      ctx.strokeStyle = '#FF3B53';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mx + this.storm.x * sc, my + this.storm.y * sc, this.storm.radius * sc, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(mx + this.storm.targetX * sc, my + this.storm.targetY * sc, this.storm.targetRadius * sc, 0, Math.PI * 2);
      ctx.stroke();
      if (p && p.alive) {
        ctx.save();
        ctx.translate(mx + p.x * sc, my + p.y * sc);
        ctx.rotate(p.angle);
        // Translucent FOV cone
        ctx.fillStyle = 'rgba(45, 212, 191, 0.22)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 26, -0.58, 0.58);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -3.5);
        ctx.lineTo(-2.2, 0);
        ctx.lineTo(-4, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(241,239,234,0.34)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(mx, my, size, size);
    }

    // Centered FPP Anime Tactical Crosshair
    const activeWep = p?.slots[p.activeSlot];
    const isScopedDmr = Boolean(activeWep?.specId === 'raptor_dmr' && this.adsBlend > 0.72);
    if (this.gameState === 'PLAYING' && p && p.alive && !isScopedDmr) {
      const movingGap = Math.hypot(p.vx, p.vy) > 40 ? 4 : 0;
      const gap = (5 + this.recoilBloom * 9 + movingGap) * (1 - this.adsBlend * 0.65);
      const arm = this.adsActive ? 5 : 7;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(22,24,41,0.85)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-gap - arm, 0);
      ctx.lineTo(-gap, 0);
      ctx.moveTo(gap, 0);
      ctx.lineTo(gap + arm, 0);
      ctx.moveTo(0, -gap - arm);
      ctx.lineTo(0, -gap);
      ctx.moveTo(0, gap);
      ctx.lineTo(0, gap + arm);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.fillStyle = '#2DD4BF';
      ctx.beginPath();
      ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
      ctx.fill();

      if (this.hitmarkerTimer > 0) {
        const a = clamp(this.hitmarkerTimer / 0.16, 0, 1);
        ctx.strokeStyle = this.hitmarkerKill
          ? `rgba(255,59,83,${a})`
          : this.hitmarkerCrit
            ? `rgba(255,224,102,${a})`
            : `rgba(255,255,255,${a})`;
        ctx.lineWidth = this.hitmarkerKill ? 3 : 2.2;
        const hm = this.hitmarkerKill ? 14 : 10;
        ctx.beginPath();
        ctx.moveTo(-hm, -hm);
        ctx.lineTo(-4, -4);
        ctx.moveTo(hm, -hm);
        ctx.lineTo(4, -4);
        ctx.moveTo(-hm, hm);
        ctx.lineTo(-4, 4);
        ctx.moveTo(hm, hm);
        ctx.lineTo(4, 4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private getNearbyLootLabel(p: Actor): string | null {
    let best: LootItem | null = null;
    let bd = 54;
    for (const l of this.loot) {
      if (l.kind !== 'weapon') continue;
      const d = dist(p.x, p.y, l.x, l.y);
      if (d < bd) {
        bd = d;
        best = l;
      }
    }
    if (!best || !best.weaponId) return null;
    return `${WEAPONS[best.weaponId].name} (${RARITY_LABEL[best.rarity || 'common']})`;
  }

  private buildSnapshot(): HudSnapshot {
    const p = this.getPlayer();
    const aliveCount = this.actors.filter((a) => a.alive).length;
    const inStorm = p ? dist(p.x, p.y, this.storm.x, this.storm.y) > this.storm.radius : false;
    const activeWep = p?.slots[p.activeSlot];
    return {
      gameState: this.gameState,
      mode: this.mode,
      difficulty: this.difficulty,
      hp: p ? Math.ceil(p.hp) : 0,
      maxHp: p ? p.maxHp : 100,
      shield: p ? Math.ceil(p.shield) : 0,
      maxShield: p ? p.maxShield : 100,
      aliveCount,
      totalCount: this.totalCount,
      kills: p ? p.kills : 0,
      damageDealt: p ? Math.round(p.damageDealt) : 0,
      shotsFired: p ? p.shotsFired : 0,
      shotsHit: p ? p.shotsHit : 0,
      lootOpened: p ? p.lootOpened : 0,
      survivalTime: this.survivalTime,
      placement: this.placement,
      victory: this.victory,
      eliminatedBy: this.eliminatedBy,
      activeSlot: p ? p.activeSlot : 0,
      slots: (p ? p.slots : [null, null, null]).map((w) =>
        w
          ? {
              id: w.specId,
              name: WEAPONS[w.specId].name,
              shortName: WEAPONS[w.specId].shortName,
              rarity: w.rarity,
              ammoInMag: w.ammoInMag,
              magSize: WEAPONS[w.specId].magSize,
            }
          : null
      ),
      reserveAmmo: p ? p.reserveAmmo : 0,
      medkits: p ? p.medkits : 0,
      shieldPlates: p ? p.shieldPlates : 0,
      reloading: Boolean(p && p.reloadTimer > 0),
      reloadProgress: p && p.reloadTimer > 0 ? 1 - p.reloadTimer / p.reloadDuration : 0,
      healing: Boolean(p && p.healTimer > 0),
      healKind: p ? p.healKind : null,
      healProgress: p && p.healTimer > 0 ? 1 - p.healTimer / p.healDuration : 0,
      dashReady: Boolean(p && p.dashCooldown <= 0),
      dashCooldownRatio: p ? 1 - clamp(p.dashCooldown / DASH_COOLDOWN, 0, 1) : 1,
      stormPhase: this.storm.phase,
      stormShrinking: this.storm.shrinking,
      stormTimer: Math.max(0, Math.ceil(this.storm.timer)),
      inStorm,
      zoneLabel: p ? getZoneLabel(p.x, p.y) : 'X Bay',
      nearbyLootLabel: p ? this.getNearbyLootLabel(p) : null,
      killFeed: [...this.killFeed],
      airDropIncoming: this.airDrop.active && !this.airDrop.opened,
      hitStreakText:
        this.killStreak >= 4
          ? 'Unstoppable'
          : this.killStreak === 3
            ? 'Triple Elimination'
            : this.killStreak === 2
              ? 'Double Elimination'
              : null,
      pointerLocked: this.pointerLocked,
      adsActive: this.adsActive,
      scopedDmr: Boolean(activeWep?.specId === 'raptor_dmr' && this.adsBlend > 0.72),
    };
  }

  private emitHud(): void {
    this.onHudUpdate(this.buildSnapshot());
  }
}
