import * as THREE from 'three';

export interface ProceduralTextureSet {
  mahoragaSkin: THREE.CanvasTexture;
  mahoragaFireMarkings: THREE.CanvasTexture;
  asphaltAlbedo: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  buildingConcrete: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  crackDecal: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

  // 1. Mahoraga pale alabaster skin with dark ritual markings
  const skinCanvas = document.createElement('canvas');
  skinCanvas.width = 512;
  skinCanvas.height = 512;
  const sCtx = skinCanvas.getContext('2d')!;
  sCtx.fillStyle = '#e7e8ec';
  sCtx.fillRect(0, 0, 512, 512);
  // Subtle anatomical shading & pores
  for (let i = 0; i < 600; i++) {
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(180,185,196,0.14)' : 'rgba(255,255,255,0.12)';
    sCtx.fillRect(Math.random() * 512, Math.random() * 512, 6, 3);
  }
  // Dark cursed symmetrical body markings
  sCtx.strokeStyle = '#191b22';
  sCtx.lineWidth = 10;
  sCtx.lineCap = 'round';
  for (let y = 70; y <= 430; y += 72) {
    sCtx.beginPath();
    sCtx.moveTo(40, y);
    sCtx.quadraticCurveTo(150, y - 28, 220, y + 8);
    sCtx.stroke();

    sCtx.beginPath();
    sCtx.moveTo(472, y);
    sCtx.quadraticCurveTo(362, y - 28, 292, y + 8);
    sCtx.stroke();
  }
  const mahoragaSkin = new THREE.CanvasTexture(skinCanvas);
  mahoragaSkin.colorSpace = THREE.SRGBColorSpace;
  mahoragaSkin.anisotropy = maxAniso;

  // 2. Fire-adapted ember marking emissive map
  const fireCanvas = document.createElement('canvas');
  fireCanvas.width = 256;
  fireCanvas.height = 256;
  const fCtx = fireCanvas.getContext('2d')!;
  fCtx.fillStyle = '#000000';
  fCtx.fillRect(0, 0, 256, 256);
  fCtx.strokeStyle = '#ff6b1a';
  fCtx.lineWidth = 5;
  for (let y = 35; y <= 215; y += 36) {
    fCtx.beginPath();
    fCtx.moveTo(20, y);
    fCtx.quadraticCurveTo(75, y - 14, 110, y + 4);
    fCtx.stroke();
    fCtx.beginPath();
    fCtx.moveTo(236, y);
    fCtx.quadraticCurveTo(181, y - 14, 146, y + 4);
    fCtx.stroke();
  }
  const mahoragaFireMarkings = new THREE.CanvasTexture(fireCanvas);
  mahoragaFireMarkings.colorSpace = THREE.SRGBColorSpace;

  // 3. Cracked Shibuya Asphalt & Road markings
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rCtx = roadCanvas.getContext('2d')!;
  rCtx.fillStyle = '#22252e';
  rCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const shade = 26 + Math.floor(Math.random() * 24);
    rCtx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    rCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  // Faint crosswalk / road lane lines
  rCtx.fillStyle = 'rgba(205, 198, 175, 0.22)';
  rCtx.fillRect(246, 20, 20, 140);
  rCtx.fillRect(246, 200, 20, 140);
  rCtx.fillRect(246, 380, 20, 110);
  // Cracks
  rCtx.strokeStyle = '#111318';
  rCtx.lineWidth = 2.5;
  for (let c = 0; c < 18; c++) {
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    rCtx.beginPath();
    rCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 65;
      cy += (Math.random() - 0.5) * 65;
      rCtx.lineTo(cx, cy);
    }
    rCtx.stroke();
  }
  const asphaltAlbedo = new THREE.CanvasTexture(roadCanvas);
  asphaltAlbedo.colorSpace = THREE.SRGBColorSpace;
  asphaltAlbedo.wrapS = THREE.RepeatWrapping;
  asphaltAlbedo.wrapT = THREE.RepeatWrapping;
  asphaltAlbedo.repeat.set(10, 10);
  asphaltAlbedo.anisotropy = maxAniso;

  // Bump map for asphalt
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 90 + Math.floor(Math.random() * 75);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const asphaltBump = new THREE.CanvasTexture(bumpCanvas);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.repeat.set(14, 14);

  // 4. Ruined Shibuya building facade (concrete panels + dark shattered windows)
  const bldgCanvas = document.createElement('canvas');
  bldgCanvas.width = 512;
  bldgCanvas.height = 512;
  const bcCtx = bldgCanvas.getContext('2d')!;
  bcCtx.fillStyle = '#333845';
  bcCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 6; col++) {
      const wx = 20 + col * 80;
      const wy = 18 + row * 62;
      const lit = Math.random() < 0.12;
      bcCtx.fillStyle = lit ? '#473628' : '#141720';
      bcCtx.fillRect(wx, wy, 56, 40);
      bcCtx.strokeStyle = '#242834';
      bcCtx.lineWidth = 3;
      bcCtx.strokeRect(wx, wy, 56, 40);
    }
  }
  // Scorch streaks
  const grad = bcCtx.createLinearGradient(0, 260, 0, 512);
  grad.addColorStop(0, 'rgba(12,13,18,0)');
  grad.addColorStop(1, 'rgba(12,13,18,0.68)');
  bcCtx.fillStyle = grad;
  bcCtx.fillRect(0, 260, 512, 252);
  const buildingConcrete = new THREE.CanvasTexture(bldgCanvas);
  buildingConcrete.colorSpace = THREE.SRGBColorSpace;
  buildingConcrete.wrapS = THREE.RepeatWrapping;
  buildingConcrete.wrapT = THREE.RepeatWrapping;
  buildingConcrete.anisotropy = maxAniso;

  // 5. Soft radial contact shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.75)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // 6. Soft additive glow sprite
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 128;
  gCanvas.height = 128;
  const gCtx = gCanvas.getContext('2d')!;
  const gGrad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  gGrad.addColorStop(0, 'rgba(255,255,255,1)');
  gGrad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  gGrad.addColorStop(1, 'rgba(255,255,255,0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 128, 128);
  const glowSprite = new THREE.CanvasTexture(gCanvas);
  glowSprite.colorSpace = THREE.SRGBColorSpace;

  // 7. Radial ground impact crack decal
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 256;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.clearRect(0, 0, 256, 256);
  const cg = cCtx.createRadialGradient(128, 128, 4, 128, 128, 118);
  cg.addColorStop(0, 'rgba(10,10,14,0.85)');
  cg.addColorStop(0.55, 'rgba(15,16,22,0.4)');
  cg.addColorStop(1, 'rgba(15,16,22,0)');
  cCtx.fillStyle = cg;
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.strokeStyle = '#090a0e';
  cCtx.lineWidth = 3;
  for (let a = 0; a < 14; a++) {
    const ang = (a / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
    let r = 12;
    cCtx.beginPath();
    cCtx.moveTo(128 + Math.cos(ang) * r, 128 + Math.sin(ang) * r);
    for (let s = 0; s < 4; s++) {
      r += 24;
      const jitter = (Math.random() - 0.5) * 0.24;
      cCtx.lineTo(128 + Math.cos(ang + jitter) * r, 128 + Math.sin(ang + jitter) * r);
    }
    cCtx.stroke();
  }
  const crackDecal = new THREE.CanvasTexture(cCanvas);
  crackDecal.colorSpace = THREE.SRGBColorSpace;

  return {
    mahoragaSkin,
    mahoragaFireMarkings,
    asphaltAlbedo,
    asphaltBump,
    buildingConcrete,
    contactShadow,
    glowSprite,
    crackDecal,
    dispose: () => {
      mahoragaSkin.dispose();
      mahoragaFireMarkings.dispose();
      asphaltAlbedo.dispose();
      asphaltBump.dispose();
      buildingConcrete.dispose();
      contactShadow.dispose();
      glowSprite.dispose();
      crackDecal.dispose();
    },
  };
}
