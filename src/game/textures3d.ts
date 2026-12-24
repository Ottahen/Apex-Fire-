import * as THREE from 'three';

export interface TextureBundle {
  sandMap: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  helipadMap: THREE.CanvasTexture;
  containerRustMap: THREE.CanvasTexture;
  containerTealMap: THREE.CanvasTexture;
  containerOliveMap: THREE.CanvasTexture;
  containerBump: THREE.CanvasTexture;
  crateMap: THREE.CanvasTexture;
  crateBump: THREE.CanvasTexture;
  barrelMap: THREE.CanvasTexture;
  wallMap: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  softShadowMap: THREE.CanvasTexture;
  smokeMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Crisp painted-brush helper for clean Valorant-style architectural surfaces
function addBrushWashes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  lightColor: string,
  darkColor: string
): void {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const rw = 22 + Math.random() * 64;
    const rh = 10 + Math.random() * 24;
    ctx.fillStyle = Math.random() > 0.5 ? lightColor : darkColor;
    ctx.fillRect(x, y, rw, rh);
  }
}

export function createProceduralTextures(maxAnisotropy: number): TextureBundle {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Luminous anime coastal sand (clean cel-friendly warm ivory-gold)
  const [sandC, sg] = makeCanvas(512, 512);
  const [sandBC, sbg] = makeCanvas(512, 512);
  sg.fillStyle = '#F2E2BF';
  sg.fillRect(0, 0, 512, 512);
  sbg.fillStyle = '#808080';
  sbg.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 24) {
    const g = sg.createLinearGradient(0, y, 0, y + 24);
    g.addColorStop(0, 'rgba(255,252,240,0.22)');
    g.addColorStop(0.55, 'rgba(218,186,138,0.14)');
    g.addColorStop(1, 'rgba(255,252,240,0)');
    sg.fillStyle = g;
    sg.fillRect(0, y, 512, 24);
    sbg.fillStyle = y % 48 === 0 ? 'rgba(195,195,195,0.18)' : 'rgba(72,72,72,0.14)';
    sbg.fillRect(0, y, 512, 9);
  }
  addBrushWashes(sg, 512, 512, 32, 'rgba(255,255,244,0.16)', 'rgba(196,168,122,0.1)');
  const sandMap = configureTex(sandC, aniso, true, 14, 14);
  const sandBump = configureTex(sandBC, aniso, false, 14, 14);

  // 2. Crisp anime architectural concrete slabs with clean navy-slate ink joints
  const [concC, cg] = makeCanvas(512, 512);
  const [concBC, cbg] = makeCanvas(512, 512);
  cg.fillStyle = '#DDD9CE';
  cg.fillRect(0, 0, 512, 512);
  cbg.fillStyle = '#888888';
  cbg.fillRect(0, 0, 512, 512);
  const slabTones = ['#E3DFD4', '#D7D3C7', '#DFDBD0', '#D2CEC2'];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      cg.fillStyle = slabTones[(r * 3 + c) % 4];
      cg.fillRect(c * 128 + 3, r * 128 + 3, 122, 122);
      cg.fillStyle = 'rgba(255,255,255,0.42)';
      cg.fillRect(c * 128 + 3, r * 128 + 3, 122, 4);
      cg.fillRect(c * 128 + 3, r * 128 + 3, 4, 122);
    }
  }
  addBrushWashes(cg, 512, 512, 24, 'rgba(255,255,252,0.08)', 'rgba(58,68,94,0.07)');
  cg.strokeStyle = 'rgba(28,34,56,0.46)';
  cg.lineWidth = 4;
  cbg.strokeStyle = 'rgba(20,20,20,0.65)';
  cbg.lineWidth = 5;
  for (let p = 0; p <= 512; p += 128) {
    cg.beginPath();
    cg.moveTo(p, 0);
    cg.lineTo(p, 512);
    cg.moveTo(0, p);
    cg.lineTo(512, p);
    cg.stroke();
    cbg.beginPath();
    cbg.moveTo(p, 0);
    cbg.lineTo(p, 512);
    cbg.moveTo(0, p);
    cbg.lineTo(512, p);
    cbg.stroke();
  }
  const concreteMap = configureTex(concC, aniso, true, 4, 4);
  const concreteBump = configureTex(concBC, aniso, false, 4, 4);

  // 3. Anime cool indigo-slate road asphalt with crisp yellow/white lane graphics
  const [aspC, ag] = makeCanvas(256, 256);
  ag.fillStyle = '#3C4861';
  ag.fillRect(0, 0, 256, 256);
  addBrushWashes(ag, 256, 256, 22, 'rgba(130,156,196,0.12)', 'rgba(24,30,48,0.12)');
  ag.fillStyle = 'rgba(248,250,252,0.8)';
  ag.fillRect(8, 0, 7, 256);
  ag.fillRect(241, 0, 7, 256);
  ag.fillStyle = '#FFD166';
  ag.fillRect(123, 18, 10, 88);
  ag.fillRect(123, 148, 10, 88);
  const asphaltMap = configureTex(aspC, aniso, true, 1, 6);

  // 4. Crisp anime Tactical Helipad pad
  const [hpC, hg] = makeCanvas(512, 512);
  hg.fillStyle = '#4A5B75';
  hg.fillRect(0, 0, 512, 512);
  hg.strokeStyle = '#FF4D5A';
  hg.lineWidth = 22;
  hg.beginPath();
  hg.arc(256, 256, 186, 0, Math.PI * 2);
  hg.stroke();
  hg.strokeStyle = '#F8FAFC';
  hg.lineWidth = 9;
  hg.strokeRect(24, 24, 464, 464);
  hg.fillStyle = '#FACC15';
  hg.fillRect(24, 24, 72, 16);
  hg.fillRect(416, 24, 72, 16);
  hg.fillRect(24, 472, 72, 16);
  hg.fillRect(416, 472, 72, 16);
  hg.fillStyle = '#FFFFFF';
  hg.fillRect(184, 152, 34, 208);
  hg.fillRect(294, 152, 34, 208);
  hg.fillRect(204, 238, 104, 34);
  const helipadMap = configureTex(hpC, aniso, true, 1, 1);
  helipadMap.wrapS = THREE.ClampToEdgeWrapping;
  helipadMap.wrapT = THREE.ClampToEdgeWrapping;

  // 5. Saturated anime cel-shaded cargo containers with crisp dark ink grooves
  const makeContainer = (
    base: string,
    ridgeLight: string,
    ridgeDark: string,
    stripe: string,
    code: string
  ) => {
    const [c, g] = makeCanvas(512, 256);
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 28) {
      g.fillStyle = ridgeLight;
      g.fillRect(x, 22, 10, 212);
      g.fillStyle = ridgeDark;
      g.fillRect(x + 15, 22, 6, 212);
    }
    // Crisp dark navy ink border framing
    g.fillStyle = '#181A2C';
    g.fillRect(0, 0, 512, 22);
    g.fillRect(0, 234, 512, 22);
    g.fillRect(0, 0, 16, 256);
    g.fillRect(496, 0, 16, 256);
    // Bold anime livery stripe
    g.fillStyle = stripe;
    g.fillRect(28, 42, 186, 18);
    g.fillStyle = '#181A2C';
    g.font = 'bold 46px "Arial Narrow", sans-serif';
    g.fillText(code, 31, 110);
    g.fillStyle = '#FFFFFF';
    g.fillText(code, 28, 107);
    return configureTex(c, aniso, true, 1, 1);
  };

  // Vibrant anime color triad: Coral-Vermilion, Aqua-Teal, Cobalt-Indigo!
  const containerRustMap = makeContainer('#EC5A45', '#FF7862', '#B83424', '#FFFFFF', 'XB-01');
  const containerTealMap = makeContainer('#1797A8', '#33BFD1', '#0E6272', '#FFE066', 'RAD-4');
  const containerOliveMap = makeContainer('#3D5FA0', '#5A80C9', '#253C6E', '#FF5566', 'BAY-X');

  const [cBumpC, cbg2] = makeCanvas(512, 256);
  cbg2.fillStyle = '#808080';
  cbg2.fillRect(0, 0, 512, 256);
  for (let x = 0; x < 512; x += 28) {
    cbg2.fillStyle = '#F0F0F0';
    cbg2.fillRect(x, 22, 10, 212);
    cbg2.fillStyle = '#262626';
    cbg2.fillRect(x + 14, 22, 8, 212);
  }
  const containerBump = configureTex(cBumpC, aniso, false, 1, 1);

  // 6. Crisp anime teal tech supply crate with dark ink frame
  const [crC, crg] = makeCanvas(256, 256);
  const [crBC, crbg] = makeCanvas(256, 256);
  crg.fillStyle = '#1B4B5E';
  crg.fillRect(0, 0, 256, 256);
  crbg.fillStyle = '#888888';
  crbg.fillRect(0, 0, 256, 256);
  crg.fillStyle = '#26738A';
  crg.fillRect(28, 28, 200, 200);
  crg.strokeStyle = '#141828';
  crg.lineWidth = 24;
  crg.strokeRect(12, 12, 232, 232);
  crbg.strokeStyle = '#FFFFFF';
  crbg.lineWidth = 24;
  crbg.strokeRect(12, 12, 232, 232);
  crg.strokeStyle = '#141828';
  crg.lineWidth = 12;
  crg.beginPath();
  crg.moveTo(26, 26);
  crg.lineTo(230, 230);
  crg.moveTo(230, 26);
  crg.lineTo(26, 230);
  crg.stroke();
  crg.fillStyle = '#2DD4BF';
  crg.fillRect(82, 110, 92, 36);
  crg.fillStyle = '#ECFEFF';
  crg.fillRect(94, 120, 68, 16);
  const crateMap = configureTex(crC, aniso, true, 1, 1);
  const crateBump = configureTex(crBC, aniso, false, 1, 1);

  // 7. Crisp anime crimson explosive barrel with bold hazard chevron band
  const [brC, brg] = makeCanvas(256, 256);
  brg.fillStyle = '#FF3B53';
  brg.fillRect(0, 0, 256, 256);
  brg.fillStyle = '#9E142A';
  brg.fillRect(0, 72, 256, 12);
  brg.fillRect(0, 172, 256, 12);
  brg.fillStyle = '#FFE066';
  brg.fillRect(0, 106, 256, 44);
  brg.fillStyle = '#181A2C';
  for (let x = -32; x < 288; x += 40) {
    brg.beginPath();
    brg.moveTo(x, 106);
    brg.lineTo(x + 20, 106);
    brg.lineTo(x + 2, 150);
    brg.lineTo(x - 18, 150);
    brg.closePath();
    brg.fill();
  }
  const barrelMap = configureTex(brC, aniso, true, 1, 1);

  // 8. Bright anime stucco-concrete compound walls with crisp navy wainscoting & coral accent line
  const [wlC, wg] = makeCanvas(256, 256);
  wg.fillStyle = '#ECE6D8';
  wg.fillRect(0, 0, 256, 256);
  wg.fillStyle = '#384664';
  wg.fillRect(0, 184, 256, 72);
  wg.fillStyle = '#FF5247';
  wg.fillRect(0, 174, 256, 10);
  wg.strokeStyle = 'rgba(24,26,44,0.45)';
  wg.lineWidth = 6;
  wg.strokeRect(3, 3, 122, 250);
  wg.strokeRect(131, 3, 122, 250);
  const wallMap = configureTex(wlC, aniso, true, 2, 1);

  // 9. Stylized anime coastal water ripple bump
  const [wbC, wbg] = makeCanvas(256, 256);
  wbg.fillStyle = '#808080';
  wbg.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const rx = 20 + Math.random() * 34;
    const ry = 5 + Math.random() * 9;
    const g = wbg.createRadialGradient(x, y, 1, x, y, rx);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(245,245,245,0.34)' : 'rgba(30,30,30,0.22)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    wbg.save();
    wbg.scale(1, ry / rx);
    wbg.fillStyle = g;
    wbg.beginPath();
    wbg.arc(x, (y * rx) / ry, rx, 0, Math.PI * 2);
    wbg.fill();
    wbg.restore();
  }
  const waterBump = configureTex(wbC, aniso, false, 6, 12);

  // 10. Crisp radial contact shadow (indigo-tinted anime shadow)
  const [shC, shg] = makeCanvas(128, 128);
  const shGrad = shg.createRadialGradient(64, 64, 14, 64, 64, 58);
  shGrad.addColorStop(0, 'rgba(22,28,58,0.68)');
  shGrad.addColorStop(0.65, 'rgba(22,28,58,0.34)');
  shGrad.addColorStop(1, 'rgba(22,28,58,0)');
  shg.fillStyle = shGrad;
  shg.fillRect(0, 0, 128, 128);
  const softShadowMap = configureTex(shC, 1, true, 1, 1);
  softShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  softShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Crisp cel-edged anime smoke puff
  const [smC, smg] = makeCanvas(128, 128);
  const smGrad = smg.createRadialGradient(64, 64, 34, 64, 64, 56);
  smGrad.addColorStop(0, 'rgba(255,255,255,0.98)');
  smGrad.addColorStop(0.75, 'rgba(255,255,255,0.88)');
  smGrad.addColorStop(1, 'rgba(255,255,255,0)');
  smg.fillStyle = smGrad;
  smg.fillRect(0, 0, 128, 128);
  const smokeMap = configureTex(smC, 1, true, 1, 1);
  smokeMap.wrapS = THREE.ClampToEdgeWrapping;
  smokeMap.wrapT = THREE.ClampToEdgeWrapping;

  const all = [
    sandMap,
    sandBump,
    concreteMap,
    concreteBump,
    asphaltMap,
    helipadMap,
    containerRustMap,
    containerTealMap,
    containerOliveMap,
    containerBump,
    crateMap,
    crateBump,
    barrelMap,
    wallMap,
    waterBump,
    softShadowMap,
    smokeMap,
  ];

  return {
    sandMap,
    sandBump,
    concreteMap,
    concreteBump,
    asphaltMap,
    helipadMap,
    containerRustMap,
    containerTealMap,
    containerOliveMap,
    containerBump,
    crateMap,
    crateBump,
    barrelMap,
    wallMap,
    waterBump,
    softShadowMap,
    smokeMap,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
