import { FloorZone, LootItem, Obstacle, Rarity, WeaponId } from './types';

export const WORLD_SIZE = 2400;
export const LAND_RIGHT_EDGE = 2180; // Coastal seawall edge; east of this is X Bay water

export interface MapData {
  floors: FloorZone[];
  obstacles: Obstacle[];
  loot: LootItem[];
  spawnPoints: { x: number; y: number }[];
  landmarks: { name: string; x: number; y: number }[];
}

export function buildXBayMap(): MapData {
  const floors: FloorZone[] = [];
  const obstacles: Obstacle[] = [];
  const loot: LootItem[] = [];
  let obsId = 1;
  let lootId = 1;

  const addObs = (o: Omit<Obstacle, 'id'>) => {
    obstacles.push({ ...o, id: `obs_${obsId++}` });
  };

  const addContainer = (
    x: number,
    y: number,
    horizontal: boolean,
    color: 'container_rust' | 'container_teal' | 'container_olive',
    label?: string
  ) => {
    addObs({
      x,
      y,
      w: horizontal ? 128 : 48,
      h: horizontal ? 48 : 128,
      kind: color,
      blocksBullets: true,
      blocksMovement: true,
      height: 1.15,
      label,
    });
  };

  const addWall = (x: number, y: number, w: number, h: number) => {
    addObs({
      x,
      y,
      w,
      h,
      kind: 'wall',
      blocksBullets: true,
      blocksMovement: true,
      height: 1.0,
    });
  };

  const addBarrier = (x: number, y: number, horizontal: boolean) => {
    addObs({
      x,
      y,
      w: horizontal ? 76 : 20,
      h: horizontal ? 20 : 76,
      kind: 'barrier',
      blocksBullets: true,
      blocksMovement: true,
      height: 0.45,
    });
  };

  const addCrate = (x: number, y: number) => {
    addObs({
      x: x - 20,
      y: y - 20,
      w: 40,
      h: 40,
      kind: 'crate',
      hp: 60,
      maxHp: 60,
      blocksBullets: true,
      blocksMovement: true,
      height: 0.6,
      destructible: true,
    });
  };

  const addBarrel = (x: number, y: number) => {
    addObs({
      x: x - 16,
      y: y - 16,
      w: 32,
      h: 32,
      radius: 16,
      kind: 'barrel',
      hp: 40,
      maxHp: 40,
      blocksBullets: true,
      blocksMovement: true,
      height: 0.55,
      destructible: true,
      explosive: true,
    });
  };

  const addTank = (x: number, y: number, r: number) => {
    addObs({
      x: x - r,
      y: y - r,
      w: r * 2,
      h: r * 2,
      radius: r,
      kind: 'tank',
      blocksBullets: true,
      blocksMovement: true,
      height: 1.65,
    });
  };

  const addTree = (x: number, y: number, r: number) => {
    addObs({
      x: x - r,
      y: y - r,
      w: r * 2,
      h: r * 2,
      radius: r * 0.48,
      kind: 'tree',
      blocksBullets: false,
      blocksMovement: true,
      height: 0.9,
    });
  };

  const addLoot = (
    x: number,
    y: number,
    kind: LootItem['kind'],
    weaponId?: WeaponId,
    rarity?: Rarity,
    amount?: number
  ) => {
    loot.push({
      id: lootId++,
      x,
      y,
      vx: 0,
      vy: 0,
      kind,
      weaponId,
      rarity,
      amount,
      bobPhase: Math.random() * Math.PI * 2,
    });
  };

  // --- FLOOR ZONES ---
  // X Bay ocean water on the east side
  floors.push({ x: LAND_RIGHT_EDGE, y: 0, w: WORLD_SIZE - LAND_RIGHT_EDGE, h: WORLD_SIZE, kind: 'water' });
  // Concrete seawall dock strip
  floors.push({ x: 1840, y: 240, w: 340, h: 1920, kind: 'dock', label: 'X BAY DOCKS' });
  // Main central asphalt highway
  floors.push({ x: 1080, y: 120, w: 150, h: 2160, kind: 'asphalt' });
  floors.push({ x: 120, y: 1120, w: 1820, h: 140, kind: 'asphalt' });

  // Central Cargo Yard concrete pad
  floors.push({ x: 760, y: 740, w: 800, h: 860, kind: 'concrete' });
  // Northwest Fuel Depot concrete pad
  floors.push({ x: 240, y: 260, w: 680, h: 640, kind: 'concrete' });
  // Southwest Old Hangar floor
  floors.push({ x: 240, y: 1480, w: 640, h: 520, kind: 'interior' });
  // North Helipad concrete square + pad
  floors.push({ x: 1380, y: 260, w: 420, h: 420, kind: 'concrete' });
  floors.push({ x: 1450, y: 330, w: 280, h: 280, kind: 'helipad' });
  // South Command Compound interior
  floors.push({ x: 1340, y: 1560, w: 440, h: 400, kind: 'interior' });

  // Soft sand patches for natural terrain breaks
  floors.push({ x: 260, y: 980, w: 340, h: 110, kind: 'sand_patch' });
  floors.push({ x: 960, y: 1920, w: 360, h: 200, kind: 'sand_patch' });
  floors.push({ x: 1040, y: 260, w: 240, h: 180, kind: 'sand_patch' });

  // --- LANDMARKS ---
  const landmarks = [
    { name: 'CARGO YARD', x: 1160, y: 1180 },
    { name: 'FUEL DEPOT', x: 580, y: 580 },
    { name: 'HELIPAD', x: 1590, y: 470 },
    { name: 'OLD HANGAR', x: 560, y: 1740 },
    { name: 'X BAY DOCKS', x: 2000, y: 1180 },
    { name: 'SOUTH COMMAND', x: 1560, y: 1760 },
  ];

  // --- PERIMETER WALLS (keep action crisp inside the compound) ---
  addWall(0, 0, LAND_RIGHT_EDGE, 44);
  addWall(0, WORLD_SIZE - 44, LAND_RIGHT_EDGE, 44);
  addWall(0, 0, 44, WORLD_SIZE);
  // Seawall guard rail blocks along east water edge (with dock openings)
  addWall(LAND_RIGHT_EDGE - 16, 0, 24, 340);
  addWall(LAND_RIGHT_EDGE - 16, 560, 24, 420);
  addWall(LAND_RIGHT_EDGE - 16, 1340, 24, 520);
  addWall(LAND_RIGHT_EDGE - 16, 2060, 24, 340);

  // --- CENTRAL CARGO YARD (High-action container maze matching hero art!) ---
  addContainer(860, 820, true, 'container_rust', 'XB-01');
  addContainer(860, 900, true, 'container_teal');
  addContainer(1270, 820, true, 'container_olive', 'XB-04');
  addContainer(1360, 960, false, 'container_rust');
  addContainer(820, 1340, true, 'container_teal', 'XB-09');
  addContainer(990, 1460, true, 'container_rust');
  addContainer(1300, 1360, true, 'container_teal');
  addContainer(1300, 1440, true, 'container_olive');

  // Mid courtyard tactical cover & barrels
  addBarrier(1060, 1080, true);
  addBarrier(1200, 1280, true);
  addBarrier(970, 1180, false);
  addBarrier(1330, 1140, false);
  addCrate(1040, 960);
  addCrate(1290, 1040);
  addCrate(1160, 1360);
  addCrate(910, 1480);
  addBarrel(1135, 1160);
  addBarrel(1185, 1190);
  addBarrel(1020, 895);
  addBarrel(1430, 1330);

  // --- NORTHWEST FUEL DEPOT ---
  addTank(430, 440, 62);
  addTank(620, 440, 62);
  addTank(430, 660, 56);
  addContainer(720, 540, false, 'container_rust', 'FUEL');
  addContainer(320, 790, true, 'container_olive');
  addBarrier(570, 650, true);
  addBarrier(570, 780, false);
  addCrate(520, 540);
  addCrate(760, 350);
  addCrate(300, 540);
  addBarrel(525, 440);
  addBarrel(520, 700);
  addBarrel(710, 480);
  addBarrel(690, 740);

  // --- SOUTHWEST OLD HANGAR (building with 4 tactical doorways) ---
  const hx = 240;
  const hy = 1480;
  const hw = 640;
  const hh = 520;
  const wt = 24;
  // Top wall (door center)
  addWall(hx, hy, 250, wt);
  addWall(hx + 390, hy, 250, wt);
  // Bottom wall (door center)
  addWall(hx, hy + hh - wt, 250, wt);
  addWall(hx + 390, hy + hh - wt, 250, wt);
  // Left wall (door center)
  addWall(hx, hy, wt, 200);
  addWall(hx, hy + 320, wt, 200);
  // Right wall (door center)
  addWall(hx + hw - wt, hy, wt, 190);
  addWall(hx + hw - wt, hy + 330, wt, 190);
  // Interior cover
  addContainer(390, 1660, true, 'container_teal', 'H-02');
  addContainer(610, 1790, true, 'container_rust');
  addBarrier(540, 1590, false);
  addCrate(320, 1560);
  addCrate(790, 1560);
  addCrate(340, 1900);
  addCrate(780, 1900);
  addBarrel(565, 1740);

  // --- NORTH HELIPAD ---
  addWall(1380, 260, 180, 20);
  addWall(1660, 260, 140, 20);
  addWall(1380, 660, 150, 20);
  addWall(1650, 660, 150, 20);
  addContainer(1390, 380, false, 'container_olive');
  addBarrier(1680, 440, false);
  addCrate(1460, 600);
  addCrate(1730, 340);
  addCrate(1590, 470);
  addBarrel(1710, 560);

  // --- SOUTH COMMAND COMPOUND ---
  const cx = 1340;
  const cy = 1560;
  const cw = 440;
  const ch = 400;
  addWall(cx, cy, 160, 22);
  addWall(cx + 280, cy, 160, 22);
  addWall(cx, cy + ch - 22, 160, 22);
  addWall(cx + 280, cy + ch - 22, 160, 22);
  addWall(cx, cy, 22, 150);
  addWall(cx, cy + 250, 22, 150);
  addWall(cx + cw - 22, cy, 22, 150);
  addWall(cx + cw - 22, cy + 250, 22, 150);
  // Interior desk/cover
  addBarrier(1510, 1720, true);
  addBarrier(1590, 1820, false);
  addCrate(1410, 1630);
  addCrate(1700, 1630);
  addCrate(1410, 1890);
  addCrate(1700, 1890);
  addBarrel(1555, 1640);

  // --- X BAY DOCKS (East waterfront containers) ---
  addContainer(1910, 420, false, 'container_teal', 'PORT');
  addContainer(1990, 420, false, 'container_rust');
  addContainer(1920, 760, false, 'container_olive');
  addContainer(1940, 1080, false, 'container_rust', 'BAY-X');
  addContainer(2020, 1140, false, 'container_teal');
  addContainer(1910, 1490, false, 'container_teal');
  addContainer(1990, 1720, false, 'container_rust');
  addBarrier(1870, 960, false);
  addBarrier(1870, 1340, false);
  addCrate(2080, 620);
  addCrate(2090, 1000);
  addCrate(2090, 1380);
  addCrate(2080, 1640);
  addCrate(1950, 1980);
  addBarrel(1960, 680);
  addBarrel(2040, 1290);
  addBarrel(1960, 1640);

  // --- SCATTERED ROADSIDE & PERIMETER COVER / TREES ---
  const roadBarriers: [number, number, boolean][] = [
    [1100, 420, true],
    [1170, 600, true],
    [1080, 1690, true],
    [1160, 1890, true],
    [700, 1140, false],
    [420, 1210, false],
    [1640, 1140, false],
    [1760, 1210, false],
  ];
  roadBarriers.forEach(([bx, by, h]) => addBarrier(bx, by, h));

  const trees: [number, number, number][] = [
    [140, 220, 34],
    [190, 410, 28],
    [130, 880, 38],
    [180, 1020, 30],
    [120, 1380, 34],
    [150, 2120, 40],
    [420, 2220, 36],
    [720, 2190, 30],
    [980, 2120, 34],
    [1380, 2180, 36],
    [1680, 2200, 32],
    [1010, 180, 32],
    [1280, 170, 28],
    [820, 160, 36],
    [1820, 180, 30],
    [640, 990, 26],
    [1580, 840, 28],
    [1680, 1020, 32],
    [1600, 1380, 26],
    [980, 1660, 30],
    [1220, 1720, 28],
    [1840, 2140, 32],
  ];
  trees.forEach(([tx, ty, r]) => addTree(tx, ty, r));

  // Extra scattered wooden crates in open lanes
  addCrate(960, 520);
  addCrate(1280, 620);
  addCrate(640, 1320);
  addCrate(1660, 1280);
  addCrate(1160, 2040);
  addCrate(480, 1030);

  // --- GROUND LOOT (rich & rewarding immediately after drop!) ---
  const groundWeapons: [number, number, WeaponId, Rarity][] = [
    [1140, 1020, 'falcon_ar', 'common'],
    [1220, 1210, 'striker_shotgun', 'common'],
    [950, 1120, 'vektor_smg', 'common'],
    [1410, 1190, 'falcon_ar', 'rare'],
    [540, 480, 'striker_shotgun', 'rare'],
    [680, 640, 'ember_lmg', 'common'],
    [350, 340, 'vektor_smg', 'rare'],
    [1590, 410, 'raptor_dmr', 'rare'],
    [1680, 520, 'falcon_ar', 'rare'],
    [560, 1680, 'striker_shotgun', 'rare'],
    [480, 1840, 'ember_lmg', 'rare'],
    [710, 1640, 'vektor_smg', 'common'],
    [1560, 1690, 'raptor_dmr', 'common'],
    [1460, 1800, 'falcon_ar', 'epic'],
    [1660, 1830, 'vektor_smg', 'rare'],
    [1980, 540, 'falcon_ar', 'common'],
    [2060, 880, 'raptor_dmr', 'rare'],
    [2050, 1260, 'ember_lmg', 'epic'],
    [1980, 1580, 'striker_shotgun', 'rare'],
    [2010, 1880, 'falcon_ar', 'rare'],
    [1140, 340, 'vektor_smg', 'common'],
    [1160, 1980, 'falcon_ar', 'common'],
  ];
  groundWeapons.forEach(([lx, ly, w, r]) => addLoot(lx, ly, 'weapon', w, r));

  // Shields, Medkits, Ammo packs
  const consumables: [number, number, 'shield' | 'medkit' | 'ammo', number][] = [
    [1190, 1080, 'shield', 1],
    [1040, 1270, 'medkit', 1],
    [1360, 1080, 'ammo', 48],
    [590, 560, 'shield', 1],
    [470, 770, 'medkit', 1],
    [350, 620, 'ammo', 48],
    [1520, 490, 'shield', 1],
    [1640, 360, 'medkit', 1],
    [1480, 370, 'ammo', 48],
    [360, 1600, 'shield', 1],
    [720, 1860, 'medkit', 1],
    [540, 1880, 'ammo', 48],
    [1460, 1660, 'shield', 1],
    [1640, 1730, 'medkit', 1],
    [1560, 1880, 'ammo', 48],
    [2060, 460, 'shield', 1],
    [1960, 920, 'medkit', 1],
    [2040, 1440, 'shield', 1],
    [1980, 1800, 'medkit', 1],
    [880, 1180, 'ammo', 40],
    [1140, 700, 'shield', 1],
    [1140, 1660, 'medkit', 1],
  ];
  consumables.forEach(([lx, ly, kind, amt]) => addLoot(lx, ly, kind, undefined, undefined, amt));

  // Balanced spawn points spread cleanly across all sectors of X Bay
  const spawnPoints = [
    { x: 1150, y: 1240 }, // central plaza
    { x: 960, y: 710 },
    { x: 1320, y: 690 },
    { x: 640, y: 720 },
    { x: 340, y: 390 },
    { x: 800, y: 360 },
    { x: 1520, y: 540 },
    { x: 1740, y: 400 },
    { x: 2060, y: 330 },
    { x: 2070, y: 810 },
    { x: 2070, y: 1470 },
    { x: 2040, y: 1940 },
    { x: 1620, y: 1640 },
    { x: 1450, y: 2040 },
    { x: 1120, y: 2080 },
    { x: 640, y: 1900 },
    { x: 340, y: 1600 },
    { x: 340, y: 1180 },
    { x: 1560, y: 1180 },
    { x: 820, y: 1660 },
  ];

  return { floors, obstacles, loot, spawnPoints, landmarks };
}

export function getZoneLabel(x: number, y: number): string {
  if (x > 1830) return 'X Bay Docks';
  if (x < 940 && y < 920) return 'Fuel Depot';
  if (x < 900 && y > 1440) return 'Old Hangar';
  if (x > 1340 && y < 710) return 'Helipad';
  if (x > 1310 && y > 1520) return 'South Command';
  if (x > 740 && x < 1580 && y > 720 && y < 1620) return 'Cargo Yard';
  return 'X Bay Outskirts';
}
