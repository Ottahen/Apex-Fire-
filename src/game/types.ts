export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameMode = 'battle_royale' | 'blitz_arena';

export type Difficulty = 'recruit' | 'veteran' | 'apex';

export type WeaponId =
  | 'k9_pistol'
  | 'vektor_smg'
  | 'striker_shotgun'
  | 'falcon_ar'
  | 'ember_lmg'
  | 'raptor_dmr';

export type Rarity = 'common' | 'rare' | 'epic';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  category: string;
  damage: number;
  fireRate: number; // shots per second
  reloadTime: number; // seconds
  magSize: number;
  pellets: number;
  spreadRad: number; // base spread in radians
  moveSpreadBonus: number;
  bulletSpeed: number;
  range: number;
  recoilKick: number;
  shake: number;
  moveSpeedMult: number;
  tracerColor: string;
  tracerLength: number;
  bodyLength: number;
  bodyWidth: number;
  auto: boolean;
  critChance: number;
  armorPierce: number; // 0..1 fraction that bypasses shield slightly
}

export interface WeaponInstance {
  specId: WeaponId;
  rarity: Rarity;
  ammoInMag: number;
}

export interface Obstacle {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind:
    | 'container_rust'
    | 'container_teal'
    | 'container_olive'
    | 'wall'
    | 'barrier'
    | 'tank'
    | 'crate'
    | 'barrel'
    | 'tree'
    | 'crane'
    | 'roof_edge';
  hp?: number;
  maxHp?: number;
  blocksBullets: boolean;
  blocksMovement: boolean;
  height: number; // sun shadow scale
  destructible?: boolean;
  explosive?: boolean;
  radius?: number; // for circular obstacles (tanks, barrels, trees)
  hitFlash?: number;
  label?: string;
}

export interface FloorZone {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'concrete' | 'asphalt' | 'interior' | 'dock' | 'helipad' | 'water' | 'sand_patch';
  label?: string;
}

export interface LootItem {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'weapon' | 'medkit' | 'shield' | 'ammo';
  weaponId?: WeaponId;
  rarity?: Rarity;
  amount?: number;
  bobPhase: number;
}

export interface AirDrop {
  active: boolean;
  x: number;
  y: number;
  altitude: number; // drops from 1 to 0
  opened: boolean;
  smokeTimer: number;
}

export interface Actor {
  id: number;
  name: string;
  isPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  color: string;
  accentColor: string;
  slots: (WeaponInstance | null)[];
  activeSlot: number;
  reserveAmmo: number;
  medkits: number;
  shieldPlates: number;
  fireCooldown: number;
  reloadTimer: number;
  reloadDuration: number;
  healTimer: number;
  healDuration: number;
  healKind: 'medkit' | 'shield' | null;
  dashTimer: number;
  dashCooldown: number;
  dashDirX: number;
  dashDirY: number;
  hitFlash: number;
  kills: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  lootOpened: number;
  muzzleFlash: number;
  recoilOffset: number;
  walkPhase: number;
  lastStepDist: number;
  // AI fields
  aiState: 'loot' | 'roam' | 'combat' | 'rotate' | 'heal';
  aiTimer: number;
  aiTargetX: number;
  aiTargetY: number;
  aiStrafeDir: number;
  aiEnemyId: number | null;
  aiReactionTimer: number;
  aiAvoidAngle: number;
  lastHitById: number | null;
}

export interface Bullet {
  id: number;
  ownerId: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  height: number;
  prevHeight: number;
  vy3: number;
  damage: number;
  color: string;
  length: number;
  life: number;
  maxLife: number;
  crit: boolean;
  armorPierce: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  endSize: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  drag: number;
  kind: 'circle' | 'spark' | 'smoke' | 'ring';
}

export interface Decal {
  x: number;
  y: number;
  angle: number;
  kind: 'shell' | 'scorch' | 'splinter' | 'blood';
  size: number;
  alpha: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  time: number;
  involvesPlayer: boolean;
}

export interface DamageIndicator {
  angle: number;
  life: number;
  maxLife: number;
}

export interface GunfirePing {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  isPlayer: boolean;
}

export interface StormState {
  phase: number;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetRadius: number;
  startX: number;
  startY: number;
  startRadius: number;
  shrinking: boolean;
  timer: number;
  phaseDuration: number;
  damagePerSec: number;
}

export interface HudSnapshot {
  gameState: GameState;
  mode: GameMode;
  difficulty: Difficulty;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  aliveCount: number;
  totalCount: number;
  kills: number;
  damageDealt: number;
  shotsFired: number;
  shotsHit: number;
  lootOpened: number;
  survivalTime: number;
  placement: number;
  victory: boolean;
  eliminatedBy: string;
  activeSlot: number;
  slots: ({
    id: WeaponId;
    name: string;
    shortName: string;
    rarity: Rarity;
    ammoInMag: number;
    magSize: number;
  } | null)[];
  reserveAmmo: number;
  medkits: number;
  shieldPlates: number;
  reloading: boolean;
  reloadProgress: number;
  healing: boolean;
  healKind: 'medkit' | 'shield' | null;
  healProgress: number;
  dashReady: boolean;
  dashCooldownRatio: number;
  stormPhase: number;
  stormShrinking: boolean;
  stormTimer: number;
  inStorm: boolean;
  zoneLabel: string;
  nearbyLootLabel: string | null;
  killFeed: KillFeedEntry[];
  airDropIncoming: boolean;
  hitStreakText: string | null;
  cameraMode?: 'tactical' | 'close' | 'aerial';
  pointerLocked?: boolean;
  adsActive?: boolean;
  scopedDmr?: boolean;
}

export interface CareerStats {
  matchesPlayed: number;
  wins: number;
  totalKills: number;
  bestPlacement: number | null;
  highestDamage: number;
  muted: boolean;
}

export interface VirtualInputState {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  firing: boolean;
}

export interface DifficultyConfig {
  label: string;
  botAccuracySpread: number;
  botReactionTime: number;
  botFireRateMult: number;
  botDamageMult: number;
  botHpBonus: number;
  botAggression: number;
}
