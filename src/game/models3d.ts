import * as THREE from 'three';
import { TextureBundle } from './textures3d';
import { Rarity, WeaponId } from './types';
import { RARITY_COLOR } from './weapons';

// Shared 4-band stepped cel-shading gradient map (authentic anime light bands!)
let _sharedToonGradient: THREE.DataTexture | null = null;
export function getToonGradientMap(): THREE.DataTexture {
  if (_sharedToonGradient) return _sharedToonGradient;
  const bands = new Uint8Array([84, 152, 214, 255]);
  const tex = new THREE.DataTexture(bands, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _sharedToonGradient = tex;
  return tex;
}

const INK_COLOR = 0x161829;
const _inkMatCache = new Map<number, THREE.MeshBasicMaterial>();
function getInkMaterial(color = INK_COLOR): THREE.MeshBasicMaterial {
  let mat = _inkMatCache.get(color);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    _inkMatCache.set(color, mat);
  }
  return mat;
}

/** Adds an inverted-hull dark ink outline shell to give crisp anime linework. */
export function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.045,
  color = INK_COLOR
): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, getInkMaterial(color));
  outline.scale.setScalar(thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

/** Helper to construct a cel-shaded MeshToonMaterial sharing the stepped ramp. */
export function toonMat(params: THREE.MeshToonMaterialParameters): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    gradientMap: getToonGradientMap(),
    ...params,
  });
}

/** Builds a crisp 4-point anime star muzzle flash mesh. */
export function createAnimeMuzzleStar(color = 0xfff08a): THREE.Group {
  const g = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.98,
    depthWrite: false,
  });
  const rayMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const s1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), rayMat);
  s1.scale.set(2.4, 0.35, 0.35);
  const s2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), rayMat);
  s2.scale.set(0.35, 2.4, 0.35);
  const s3 = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), coreMat);
  s3.scale.set(0.95, 0.95, 1.4);
  g.add(s1, s2, s3);
  return g;
}

export interface OperatorRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  scarfTail: THREE.Mesh;
  weaponPivot: THREE.Group;
  muzzleFlash: THREE.Group;
  bodyMats: THREE.MeshToonMaterial[];
  hpBarGroup: THREE.Group;
  hpFill: THREE.Mesh;
  shieldFill: THREE.Mesh;
  selectionRing: THREE.Mesh | null;
  currentWeaponId: WeaponId;
  setWeapon: (id: WeaponId) => void;
}

function buildWeaponMesh(id: WeaponId, detailed = false): THREE.Group {
  const g = new THREE.Group();
  const gunMetal = toonMat({ color: 0x2b3348 });
  const gunLight = toonMat({ color: 0x4b5978 });
  const polymer = toonMat({ color: 0x1b2032 });
  const accent = toonMat({ color: 0xff5247 });
  const teal = toonMat({ color: 0x2dd4bf, emissive: 0x0f766e, emissiveIntensity: 0.4 });
  const inkScale = detailed ? 1.04 : 1.06;

  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, outline = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    if (outline) addInkOutline(m, inkScale);
    g.add(m);
    return m;
  };

  if (id === 'k9_pistol') {
    part(new THREE.BoxGeometry(0.11, 0.11, 0.44), gunLight, 0, 0.05, 0.2);
    part(new THREE.BoxGeometry(0.115, 0.032, 0.34), teal, 0, 0.105, 0.22, 0, 0, 0, false);
    part(new THREE.BoxGeometry(0.088, 0.22, 0.11), polymer, 0, -0.08, 0.05, -0.18);
    part(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8), gunMetal, 0, 0.05, 0.46, Math.PI / 2);
    // Crisp iron sights
    part(new THREE.BoxGeometry(0.024, 0.03, 0.03), accent, 0, 0.125, 0.39, 0, 0, 0, false);
    part(new THREE.BoxGeometry(0.075, 0.028, 0.03), polymer, 0, 0.122, 0.03, 0, 0, 0, false);
  } else if (id === 'vektor_smg') {
    part(new THREE.BoxGeometry(0.13, 0.17, 0.6), polymer, 0, 0.04, 0.26);
    part(new THREE.BoxGeometry(0.138, 0.05, 0.36), teal, 0, 0.07, 0.28, 0, 0, 0, false);
    part(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8), gunMetal, 0, 0.06, 0.68, Math.PI / 2);
    part(new THREE.BoxGeometry(0.068, 0.28, 0.09), gunLight, 0, -0.14, 0.3, 0.12);
    // Compact red-dot frame
    part(new THREE.BoxGeometry(0.088, 0.085, 0.1), gunMetal, 0, 0.16, 0.22);
    part(new THREE.BoxGeometry(0.056, 0.048, 0.015), new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.45 }), 0, 0.165, 0.22, 0, 0, 0, false);
    if (detailed) {
      part(new THREE.BoxGeometry(0.03, 0.03, 0.03), accent, 0, 0.165, 0.22, 0, 0, 0, false);
    }
  } else if (id === 'striker_shotgun') {
    part(new THREE.BoxGeometry(0.15, 0.17, 0.72), gunMetal, 0, 0.04, 0.34);
    part(new THREE.BoxGeometry(0.158, 0.045, 0.38), accent, 0, 0.09, 0.38, 0, 0, 0, false);
    part(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 10), polymer, 0, -0.035, 0.56, Math.PI / 2);
    part(new THREE.BoxGeometry(0.12, 0.18, 0.34), polymer, 0, -0.02, -0.14);
    part(new THREE.CylinderGeometry(0.052, 0.052, 0.56, 10), gunLight, 0, 0.09, 0.82, Math.PI / 2);
    part(new THREE.CylinderGeometry(0.036, 0.036, 0.48, 8), polymer, 0, 0.01, 0.74, Math.PI / 2);
    part(new THREE.BoxGeometry(0.025, 0.035, 0.03), accent, 0, 0.155, 0.96, 0, 0, 0, false);
  } else if (id === 'ember_lmg') {
    part(new THREE.BoxGeometry(0.19, 0.21, 0.84), gunMetal, 0, 0.05, 0.38);
    part(new THREE.BoxGeometry(0.2, 0.045, 0.36), accent, 0, 0.16, 0.42, 0, 0, 0, false);
    part(new THREE.CylinderGeometry(0.135, 0.135, 0.16, 12), polymer, 0, -0.14, 0.34, 0, 0, Math.PI / 2);
    part(new THREE.CylinderGeometry(0.045, 0.05, 0.52, 8), gunLight, 0, 0.08, 1.0, Math.PI / 2);
    part(new THREE.BoxGeometry(0.16, 0.06, 0.34), polymer, 0, -0.02, 0.72);
    part(new THREE.BoxGeometry(0.08, 0.075, 0.12), gunMetal, 0, 0.18, 0.24);
  } else if (id === 'raptor_dmr') {
    part(new THREE.BoxGeometry(0.12, 0.15, 0.92), polymer, 0, 0.04, 0.4);
    part(new THREE.BoxGeometry(0.128, 0.04, 0.52), gunLight, 0, 0.09, 0.48, 0, 0, 0, false);
    part(new THREE.BoxGeometry(0.13, 0.032, 0.34), accent, 0, 0.04, 0.62, 0, 0, 0, false);
    part(new THREE.CylinderGeometry(0.028, 0.036, 0.74, 8), gunMetal, 0, 0.06, 1.14, Math.PI / 2);
    // Long tactical sniper scope
    part(new THREE.CylinderGeometry(0.052, 0.048, 0.38, 10), gunMetal, 0, 0.18, 0.36, Math.PI / 2);
    part(new THREE.CylinderGeometry(0.062, 0.054, 0.09, 10), gunLight, 0, 0.18, 0.55, Math.PI / 2);
    part(new THREE.CylinderGeometry(0.048, 0.048, 0.015, 10), new THREE.MeshBasicMaterial({ color: 0xff5247 }), 0, 0.18, 0.59, Math.PI / 2, 0, 0, false);
  } else {
    // falcon_ar default
    part(new THREE.BoxGeometry(0.13, 0.17, 0.76), polymer, 0, 0.04, 0.32);
    part(new THREE.BoxGeometry(0.138, 0.06, 0.42), gunLight, 0, 0.09, 0.36, 0, 0, 0, false);
    part(new THREE.BoxGeometry(0.142, 0.028, 0.3), teal, 0, 0.03, 0.44, 0, 0, 0, false);
    part(new THREE.CylinderGeometry(0.032, 0.036, 0.46, 8), gunMetal, 0, 0.06, 0.86, Math.PI / 2);
    part(new THREE.BoxGeometry(0.075, 0.25, 0.1), gunLight, 0, -0.14, 0.38, 0.22);
    // Clean anime holographic sight
    part(new THREE.BoxGeometry(0.09, 0.088, 0.14), gunMetal, 0, 0.168, 0.24);
    part(new THREE.BoxGeometry(0.062, 0.056, 0.014), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 }), 0, 0.172, 0.24, 0, 0, 0, false);
    if (detailed) {
      part(new THREE.BoxGeometry(0.016, 0.016, 0.02), new THREE.MeshBasicMaterial({ color: 0xff4655 }), 0, 0.172, 0.24, 0, 0, 0, false);
    }
  }
  return g;
}

export interface ViewmodelSpec {
  hipPos: THREE.Vector3;
  adsPos: THREE.Vector3;
  adsFov: number;
  muzzleZ: number;
  handOffset: THREE.Vector3;
}

export const VIEWMODEL_SPECS: Record<WeaponId, ViewmodelSpec> = {
  k9_pistol: {
    hipPos: new THREE.Vector3(0.26, -0.24, -0.52),
    adsPos: new THREE.Vector3(0.0, -0.122, -0.42),
    adsFov: 54,
    muzzleZ: 0.56,
    handOffset: new THREE.Vector3(-0.08, -0.1, 0.04),
  },
  vektor_smg: {
    hipPos: new THREE.Vector3(0.25, -0.25, -0.52),
    adsPos: new THREE.Vector3(0.0, -0.165, -0.38),
    adsFov: 50,
    muzzleZ: 0.88,
    handOffset: new THREE.Vector3(-0.09, -0.06, 0.28),
  },
  striker_shotgun: {
    hipPos: new THREE.Vector3(0.27, -0.26, -0.54),
    adsPos: new THREE.Vector3(0.0, -0.155, -0.42),
    adsFov: 52,
    muzzleZ: 1.12,
    handOffset: new THREE.Vector3(-0.09, -0.07, 0.42),
  },
  falcon_ar: {
    hipPos: new THREE.Vector3(0.26, -0.26, -0.54),
    adsPos: new THREE.Vector3(0.0, -0.172, -0.36),
    adsFov: 44,
    muzzleZ: 1.12,
    handOffset: new THREE.Vector3(-0.1, -0.06, 0.34),
  },
  ember_lmg: {
    hipPos: new THREE.Vector3(0.29, -0.29, -0.56),
    adsPos: new THREE.Vector3(0.0, -0.18, -0.38),
    adsFov: 46,
    muzzleZ: 1.28,
    handOffset: new THREE.Vector3(-0.11, -0.08, 0.42),
  },
  raptor_dmr: {
    hipPos: new THREE.Vector3(0.26, -0.26, -0.56),
    adsPos: new THREE.Vector3(0.0, -0.18, -0.28),
    adsFov: 24,
    muzzleZ: 1.54,
    handOffset: new THREE.Vector3(-0.1, -0.06, 0.44),
  },
};

export interface ViewmodelRig {
  root: THREE.Group;
  weaponPivot: THREE.Group;
  muzzleFlash: THREE.Group;
  currentWeaponId: WeaponId;
  setWeapon: (id: WeaponId) => void;
}

/** First-person anime gloved hands + cel-shaded weapon rig (rendered in a dedicated depth-cleared pass). */
export function createViewmodelRig(): ViewmodelRig {
  const root = new THREE.Group();
  const weaponPivot = new THREE.Group();
  root.add(weaponPivot);

  // Anime character sleeve/glove materials (matching player operator palette)
  const sleeveMat = toonMat({ color: 0x223044 });
  const cuffMat = toonMat({ color: 0x2dd4bf, emissive: 0x0f766e, emissiveIntensity: 0.25 });
  const gloveMat = toonMat({ color: 0x161926 });
  const skinMat = toonMat({ color: 0xf4c7a8 });

  // Right firing hand + sleek anime jacket forearm
  const rightArm = new THREE.Group();
  const rForearm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.11, 0.46), sleeveMat);
  rForearm.position.set(0.06, -0.15, -0.12);
  rForearm.rotation.set(0.24, -0.18, 0.12);
  addInkOutline(rForearm, 1.06);
  const rCuff = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.122, 0.06), cuffMat);
  rCuff.position.set(0.025, -0.1, 0.07);
  rCuff.rotation.set(0.24, -0.18, 0.12);
  addInkOutline(rCuff, 1.06);
  const rGlove = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.105, 0.13), gloveMat);
  rGlove.position.set(0.01, -0.09, 0.14);
  addInkOutline(rGlove, 1.07);
  const rKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.04, 0.06), skinMat);
  rKnuckle.position.set(0.01, -0.045, 0.17);
  rightArm.add(rForearm, rCuff, rGlove, rKnuckle);
  weaponPivot.add(rightArm);

  // Left support hand + forearm
  const leftArm = new THREE.Group();
  const lForearm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.105, 0.48), sleeveMat);
  lForearm.position.set(-0.22, -0.16, 0.12);
  lForearm.rotation.set(0.18, 0.56, -0.16);
  addInkOutline(lForearm, 1.06);
  const lCuff = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.118, 0.06), cuffMat);
  lCuff.position.set(-0.1, -0.12, 0.28);
  lCuff.rotation.set(0.18, 0.56, -0.16);
  addInkOutline(lCuff, 1.06);
  const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.095, 0.125), gloveMat);
  lGlove.position.set(0, -0.08, 0.34);
  addInkOutline(lGlove, 1.07);
  leftArm.add(lForearm, lCuff, lGlove);
  weaponPivot.add(leftArm);

  // Rotate weapon mesh so local +Z points forward (-Z in camera view space)
  const gunHolder = new THREE.Group();
  gunHolder.rotation.y = Math.PI;
  weaponPivot.add(gunHolder);

  let currentWeaponId: WeaponId = 'falcon_ar';
  let gunMesh = buildWeaponMesh(currentWeaponId, true);
  gunHolder.add(gunMesh);

  const muzzleFlash = createAnimeMuzzleStar(0xffe066);
  muzzleFlash.position.set(0, 0.07, -VIEWMODEL_SPECS[currentWeaponId].muzzleZ);
  muzzleFlash.visible = false;
  weaponPivot.add(muzzleFlash);

  const syncLeftHand = (id: WeaponId) => {
    const ho = VIEWMODEL_SPECS[id].handOffset;
    leftArm.position.set(ho.x, ho.y, -ho.z * 0.65);
    leftArm.visible = id !== 'k9_pistol';
  };
  syncLeftHand(currentWeaponId);

  const rig: ViewmodelRig = {
    root,
    weaponPivot,
    muzzleFlash,
    currentWeaponId,
    setWeapon: (id: WeaponId) => {
      if (rig.currentWeaponId === id) return;
      gunHolder.remove(gunMesh);
      gunMesh = buildWeaponMesh(id, true);
      gunHolder.add(gunMesh);
      muzzleFlash.position.z = -VIEWMODEL_SPECS[id].muzzleZ;
      syncLeftHand(id);
      rig.currentWeaponId = id;
    },
  };
  return rig;
}

export function createOperatorModel(
  isPlayer: boolean,
  bodyColor: string,
  accentColor: string,
  textures: TextureBundle
): OperatorRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({
      map: textures.softShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  let selectionRing: THREE.Mesh | null = null;
  if (isPlayer) {
    selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.32, 32),
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.06;
    root.add(selectionRing);
  } else {
    // Bold anime enemy ground ring for instant FPP contrast
    const enemyRing = new THREE.Mesh(
      new THREE.RingGeometry(1.04, 1.24, 28),
      new THREE.MeshBasicMaterial({
        color: 0xff3b53,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    enemyRing.rotation.x = -Math.PI / 2;
    enemyRing.position.y = 0.06;
    root.add(enemyRing);
  }

  const armorMat = toonMat({ color: new THREE.Color(bodyColor) });
  const accentMat = toonMat({
    color: new THREE.Color(accentColor),
    emissive: isPlayer ? 0x0f766e : 0x881337,
    emissiveIntensity: 0.25,
  });
  const pantsMat = toonMat({ color: isPlayer ? 0x202a3d : 0x26293d });
  const bootMat = toonMat({ color: 0x161926 });
  const visorMat = new THREE.MeshBasicMaterial({
    color: isPlayer ? 0x5eead4 : 0xff4d6d,
  });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.32, 0.78, 0.34);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.22, 0.42, 0);
  leftLeg.castShadow = true;
  addInkOutline(leftLeg, 1.06);
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.46), bootMat);
  leftBoot.position.set(0, -0.31, 0.06);
  leftLeg.add(leftBoot);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.22, 0.42, 0);
  rightLeg.castShadow = true;
  addInkOutline(rightLeg, 1.06);
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.46), bootMat);
  rightBoot.position.set(0, -0.31, 0.06);
  rightLeg.add(rightBoot);
  body.add(leftLeg, rightLeg);

  // Stylized cropped anime tactical jacket torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.9, 0.52), armorMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  addInkOutline(torso, 1.05);
  body.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.6), accentMat);
  chest.position.y = 1.32;
  addInkOutline(chest, 1.04);
  body.add(chest);

  // Iconic anime scarf / collar + flowing tail strip
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.2, 10), accentMat);
  collar.position.y = 1.72;
  addInkOutline(collar, 1.06);
  body.add(collar);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.08), accentMat);
  scarfTail.position.set(0.14, 1.36, -0.34);
  scarfTail.rotation.x = 0.24;
  addInkOutline(scarfTail, 1.07);
  body.add(scarfTail);

  // Shoulder pauldrons
  const pGeo = new THREE.BoxGeometry(0.34, 0.3, 0.52);
  const leftPad = new THREE.Mesh(pGeo, accentMat);
  leftPad.position.set(-0.56, 1.54, 0);
  addInkOutline(leftPad, 1.06);
  const rightPad = new THREE.Mesh(pGeo, accentMat);
  rightPad.position.set(0.56, 1.54, 0);
  addInkOutline(rightPad, 1.06);
  body.add(leftPad, rightPad);

  // Backpack + antenna
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.3), bootMat);
  pack.position.set(0, 1.28, -0.36);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 6), bootMat);
  antenna.position.set(-0.22, 1.88, -0.42);
  body.add(pack, antenna);

  // Expressive anime helmet + crisp glowing visor (clear headshot zone at y >= 1.66!)
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), armorMat);
  helmet.scale.set(0.96, 1.02, 1.08);
  helmet.position.set(0, 2.02, 0.02);
  helmet.castShadow = true;
  addInkOutline(helmet, 1.07);
  body.add(helmet);

  // Sleek anime ear/fin silhouette accents on helmet
  const finGeo = new THREE.BoxGeometry(0.08, 0.28, 0.32);
  const leftFin = new THREE.Mesh(finGeo, accentMat);
  leftFin.position.set(-0.37, 2.16, -0.05);
  leftFin.rotation.set(-0.3, 0, 0.2);
  addInkOutline(leftFin, 1.08);
  const rightFin = new THREE.Mesh(finGeo, accentMat);
  rightFin.position.set(0.37, 2.16, -0.05);
  rightFin.rotation.set(-0.3, 0, -0.2);
  addInkOutline(rightFin, 1.08);
  body.add(leftFin, rightFin);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.24), visorMat);
  visor.position.set(0, 1.98, 0.32);
  addInkOutline(visor, 1.05);
  body.add(visor);

  // Arms / Weapon pivot
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.34, 1.32, 0.36);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.62), armorMat);
  arm.position.set(0, -0.02, 0.04);
  addInkOutline(arm, 1.06);
  weaponPivot.add(arm);

  let weaponMesh = buildWeaponMesh('falcon_ar', false);
  weaponMesh.position.set(0, 0.02, 0.16);
  weaponPivot.add(weaponMesh);

  const muzzleFlash = createAnimeMuzzleStar(0xff5247);
  muzzleFlash.scale.setScalar(1.3);
  muzzleFlash.position.set(0, 0.08, 1.35);
  muzzleFlash.visible = false;
  weaponPivot.add(muzzleFlash);
  body.add(weaponPivot);

  // Floating 3D health/shield bar for damaged enemies
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.95, 0);
  hpBarGroup.visible = false;
  const barBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.28),
    new THREE.MeshBasicMaterial({ color: 0x141726, side: THREE.DoubleSide })
  );
  const shieldFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  shieldFill.position.set(0, 0.055, 0.01);
  const hpFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 0.105),
    new THREE.MeshBasicMaterial({ color: 0xff3b53, side: THREE.DoubleSide })
  );
  hpFill.position.set(0, -0.055, 0.01);
  hpBarGroup.add(barBg, shieldFill, hpFill);
  root.add(hpBarGroup);

  const rig: OperatorRig = {
    root,
    body,
    leftLeg,
    rightLeg,
    scarfTail,
    weaponPivot,
    muzzleFlash,
    bodyMats: [armorMat, accentMat],
    hpBarGroup,
    hpFill,
    shieldFill,
    selectionRing,
    currentWeaponId: 'falcon_ar',
    setWeapon: (id: WeaponId) => {
      if (rig.currentWeaponId === id) return;
      weaponPivot.remove(weaponMesh);
      weaponMesh = buildWeaponMesh(id, false);
      weaponMesh.position.set(0, 0.02, 0.16);
      weaponPivot.add(weaponMesh);
      muzzleFlash.position.z =
        id === 'raptor_dmr' ? 1.72 : id === 'ember_lmg' ? 1.56 : id === 'k9_pistol' ? 0.85 : 1.32;
      rig.currentWeaponId = id;
    },
  };

  return rig;
}

export function createContainerModel(
  w: number,
  d: number,
  h: number,
  tex: THREE.CanvasTexture,
  bump: THREE.CanvasTexture
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = toonMat({ map: tex, bumpMap: bump, bumpScale: 0.08 });
  const frameMat = toonMat({ color: 0x1e2438 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  addInkOutline(body, 1.018);
  g.add(body);

  const cGeo = new THREE.BoxGeometry(0.28, h + 0.12, 0.28);
  const corners = [
    [-w / 2 + 0.08, -d / 2 + 0.08],
    [w / 2 - 0.08, -d / 2 + 0.08],
    [-w / 2 + 0.08, d / 2 - 0.08],
    [w / 2 - 0.08, d / 2 - 0.08],
  ];
  for (const [cx, cz] of corners) {
    const corner = new THREE.Mesh(cGeo, frameMat);
    corner.position.set(cx, h / 2, cz);
    g.add(corner);
  }
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.16, d + 0.1), frameMat);
  topCap.position.y = h + 0.02;
  g.add(topCap);

  return g;
}

export function createFuelTankModel(radius: number): THREE.Group {
  const g = new THREE.Group();
  const height = 7.4;
  const steelMat = toonMat({ color: 0xa6b8d0 });
  const darkMat = toonMat({ color: 0x262e45 });
  const stripeMat = toonMat({ color: 0xffc83b });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.25, radius + 0.35, 0.45, 24), darkMat);
  plinth.position.y = 0.22;
  plinth.receiveShadow = true;
  g.add(plinth);

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 28), steelMat);
  hull.position.y = height / 2 + 0.2;
  hull.castShadow = true;
  hull.receiveShadow = true;
  addInkOutline(hull, 1.022);
  g.add(hull);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.05, radius + 0.05, 0.52, 28), stripeMat);
  band.position.y = height - 1.2;
  g.add(band);

  const dome = new THREE.Mesh(new THREE.ConeGeometry(radius + 0.14, 1.4, 28), steelMat);
  dome.position.y = height + 0.85;
  dome.castShadow = true;
  addInkOutline(dome, 1.025);
  g.add(dome);

  const rail = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.92, 0.07, 8, 28), darkMat);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = height + 0.6;
  g.add(rail);

  return g;
}

export function createCrateModel(textures: TextureBundle): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = toonMat({ map: textures.crateMap, bumpMap: textures.crateBump, bumpScale: 0.06 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
  const capMat = toonMat({ color: 0x162238 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.95, 2.3), bodyMat);
  box.position.y = 0.98;
  box.castShadow = true;
  box.receiveShadow = true;
  addInkOutline(box, 1.036);
  g.add(box);

  const glowBand = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.14, 2.36), glowMat);
  glowBand.position.y = 1.62;
  g.add(glowBand);

  const topLid = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 2.4), capMat);
  topLid.position.y = 1.92;
  g.add(topLid);
  return g;
}

export function createBarrelModel(textures: TextureBundle): THREE.Group {
  const g = new THREE.Group();
  const mat = toonMat({ map: textures.barrelMap });
  const rimMat = toonMat({ color: 0x3b1220 });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.1, 18), mat);
  cyl.position.y = 1.05;
  cyl.castShadow = true;
  cyl.receiveShadow = true;
  addInkOutline(cyl, 1.045);
  g.add(cyl);
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 8, 18), rimMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 2.08;
  g.add(topRim);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 8), rimMat);
  cap.position.set(0.32, 2.12, 0.2);
  g.add(cap);
  return g;
}

export function createTreeModel(scaleR: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = toonMat({ color: 0x8b6240 });
  const leafDark = toonMat({ color: 0x268e66 });
  const leafLight = toonMat({ color: 0x45c488 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scaleR, 0.44 * scaleR, 2.9 * scaleR, 8), trunkMat);
  trunk.position.y = 1.45 * scaleR;
  trunk.rotation.z = 0.06;
  trunk.castShadow = true;
  addInkOutline(trunk, 1.06);
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.65 * scaleR, 1), leafDark);
  c1.scale.set(1.15, 0.72, 1.05);
  c1.position.set(0, 3.0 * scaleR, 0);
  c1.castShadow = true;
  addInkOutline(c1, 1.05);
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25 * scaleR, 1), leafLight);
  c2.scale.set(1.1, 0.68, 1.0);
  c2.position.set(-0.75 * scaleR, 3.55 * scaleR, 0.45 * scaleR);
  c2.castShadow = true;
  addInkOutline(c2, 1.05);
  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05 * scaleR, 1), leafLight);
  c3.scale.set(1.05, 0.65, 1.1);
  c3.position.set(0.8 * scaleR, 3.3 * scaleR, -0.4 * scaleR);
  c3.castShadow = true;
  addInkOutline(c3, 1.05);
  g.add(c1, c2, c3);
  return g;
}

export function createGantryCraneModel(): THREE.Group {
  const g = new THREE.Group();
  const orangeMat = toonMat({ color: 0xf46036 });
  const darkSteel = toonMat({ color: 0x262e45 });

  const legGeo = new THREE.BoxGeometry(0.95, 22, 0.95);
  const legPos = [
    [-3.5, -5.5],
    [3.5, -5.5],
    [-3.5, 5.5],
    [3.5, 5.5],
  ];
  for (const [lx, lz] of legPos) {
    const leg = new THREE.Mesh(legGeo, orangeMat);
    leg.position.set(lx, 11, lz);
    leg.castShadow = true;
    addInkOutline(leg, 1.05);
    g.add(leg);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.2, 12.2), orangeMat);
  cross.position.y = 14;
  addInkOutline(cross, 1.03);
  g.add(cross);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(36, 1.5, 2.8), orangeMat);
  boom.position.set(12, 22.2, 0);
  boom.castShadow = true;
  addInkOutline(boom, 1.025);
  g.add(boom);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 3.6), darkSteel);
  cab.position.set(2.5, 19.8, 2.2);
  addInkOutline(cab, 1.04);
  g.add(cab);
  const cableGeo = new THREE.CylinderGeometry(0.14, 0.14, 24, 6);
  const c1 = new THREE.Mesh(cableGeo, darkSteel);
  c1.position.set(14, 27, 0);
  c1.rotation.z = 1.15;
  g.add(c1);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(1.4, 14, 6.5), orangeMat);
  mast.position.set(-1.5, 28, 0);
  addInkOutline(mast, 1.04);
  g.add(mast);
  return g;
}

export function createCargoShipModel(textures: TextureBundle): THREE.Group {
  const g = new THREE.Group();
  const hullMat = toonMat({ color: 0x2a3d5c });
  const redHullMat = toonMat({ color: 0xd93848 });
  const deckMat = toonMat({ color: 0x5c6e8a });
  const bridgeMat = toonMat({ color: 0xf5f3ed });

  const keel = new THREE.Mesh(new THREE.BoxGeometry(14, 3.2, 54), redHullMat);
  keel.position.y = 0.6;
  const hull = new THREE.Mesh(new THREE.BoxGeometry(14.4, 4.4, 56), hullMat);
  hull.position.y = 3.2;
  hull.castShadow = true;
  addInkOutline(hull, 1.018);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.6, 54), deckMat);
  deck.position.y = 5.6;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(7.2, 12, 4), hullMat);
  bow.rotation.x = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.0, 1.0, 0.65);
  bow.position.set(0, 3.2, -32);
  addInkOutline(bow, 1.03);
  g.add(keel, hull, deck, bow);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.5, 11.5, 8.5), bridgeMat);
  bridge.position.set(0, 11.2, 18);
  bridge.castShadow = true;
  addInkOutline(bridge, 1.025);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(10.6, 1.8, 0.6),
    new THREE.MeshBasicMaterial({ color: 0x1b2640 })
  );
  glass.position.set(0, 15, 13.7);
  g.add(bridge, glass);

  const cTex = [textures.containerRustMap, textures.containerTealMap, textures.containerOliveMap];
  for (let row = 0; row < 4; row++) {
    for (let col = -1; col <= 1; col++) {
      const m = toonMat({ map: cTex[(row + col + 3) % 3] });
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 7.2), m);
      box.position.set(col * 3.8, 7.2 + (row % 2) * 1.4, -18 + row * 9.2);
      addInkOutline(box, 1.03);
      g.add(box);
    }
  }
  return g;
}

export function createAirDropModel(): { group: THREE.Group; canopy: THREE.Mesh; beacon: THREE.Mesh } {
  const group = new THREE.Group();
  const slate = toonMat({ color: 0x1f2842 });
  const orange = toonMat({ color: 0xff6b35 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.4, 2.8), slate);
  box.position.y = 1.2;
  box.castShadow = true;
  addInkOutline(box, 1.04);
  const bandX = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.58, 2.92), orange);
  bandX.position.y = 1.2;
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xff9f1c })
  );
  beacon.position.y = 2.65;
  group.add(box, bandX, beacon);

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(4.2, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    toonMat({ color: 0xffffff, side: THREE.DoubleSide })
  );
  canopy.position.y = 6.2;
  group.add(canopy);
  return { group, canopy, beacon };
}

export function createLootModel(
  kind: 'weapon' | 'medkit' | 'shield' | 'ammo',
  weaponId?: WeaponId,
  rarity: Rarity = 'common'
): THREE.Group {
  const g = new THREE.Group();
  const haloHex =
    kind === 'weapon'
      ? new THREE.Color(RARITY_COLOR[rarity]).getHex()
      : kind === 'shield'
        ? 0x38bdf8
        : kind === 'medkit'
          ? 0x10b981
          : 0xfbbf24;

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.08, 24),
    new THREE.MeshBasicMaterial({
      color: haloHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.08;
  g.add(halo);

  const pivot = new THREE.Group();
  pivot.position.y = 0.85;
  pivot.name = 'spinner';

  if (kind === 'medkit') {
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.7, 0.45),
      toonMat({ color: 0xffffff })
    );
    addInkOutline(bag, 1.07);
    const crossMat = toonMat({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.55 });
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.5), crossMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.5), crossMat);
    pivot.add(bag, c1, c2);
  } else if (kind === 'shield') {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.42, 0.24, 6),
      toonMat({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
    );
    plate.rotation.x = Math.PI / 2;
    addInkOutline(plate, 1.07);
    pivot.add(plate);
  } else if (kind === 'ammo') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.56, 0.56),
      toonMat({ color: 0x3b4e48 })
    );
    addInkOutline(box, 1.07);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.18, 0.58),
      toonMat({ color: 0xfacc15, emissive: 0x92400e, emissiveIntensity: 0.45 })
    );
    pivot.add(box, stripe);
  } else if (weaponId) {
    const wMesh = buildWeaponMesh(weaponId, false);
    wMesh.scale.setScalar(1.4);
    wMesh.position.set(0, 0, -0.45);
    pivot.add(wMesh);
    const baseGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.08, 0.9),
      new THREE.MeshBasicMaterial({ color: haloHex, transparent: true, opacity: 0.42 })
    );
    baseGlow.position.y = -0.35;
    pivot.add(baseGlow);
  }

  g.add(pivot);
  return g;
}
