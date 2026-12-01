import * as THREE from 'three';
import { ProceduralTextureSet } from './materials';
import { NpcArchetype } from './types';

export interface NpcRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  accentObjects: THREE.Object3D[];
  bodyMeshes: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  animate: (
    aiState: string,
    elapsed: number,
    moveSpeed: number,
    attackPhase: number,
    hitFlash: number,
    frozenRatio: number,
    deathProgress: number,
    dt: number
  ) => void;
}

export function createNpcRig(archetype: NpcArchetype, textures: ProceduralTextureSet): NpcRig {
  const root = new THREE.Group();
  const bodyMeshes: THREE.Mesh[] = [];
  const accentObjects: THREE.Object3D[] = [];

  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  const scaleFactor = archetype === 'bruiser' ? 1.24 : archetype === 'assassin' ? 0.92 : 1.0;
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = archetype === 'energy' || archetype === 'gravity' ? 1.35 : 1.05 * scaleFactor;
  bodyGroup.scale.setScalar(scaleFactor);
  root.add(bodyGroup);

  const makeMat = (color: number, roughness = 0.65, metalness = 0.15, emissive = 0x000000, emissiveIntensity = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });

  const registerMesh = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    bodyMeshes.push(m);
    return m;
  };

  // Core colors per archetype
  const palette: Record<NpcArchetype, { primary: number; secondary: number; accent: number }> = {
    pyro: { primary: 0x261414, secondary: 0x7c2d12, accent: 0xf97316 },
    electro: { primary: 0x162033, secondary: 0x1e3a5f, accent: 0x38bdf8 },
    ice: { primary: 0x1c2c38, secondary: 0x67e8f9, accent: 0xa5f3fc },
    bruiser: { primary: 0x2f2924, secondary: 0x57534e, accent: 0xf59e0b },
    energy: { primary: 0x231736, secondary: 0x581c87, accent: 0xc084fc },
    gravity: { primary: 0x181930, secondary: 0x312e81, accent: 0x818cf8 },
    assassin: { primary: 0x13141a, secondary: 0x3b0d1b, accent: 0xfb7185 },
    demolitionist: { primary: 0x292b28, secondary: 0x78350f, accent: 0xef4444 },
  };
  const pal = palette[archetype];

  const primaryMat = makeMat(pal.primary, 0.72, 0.22);
  const secondaryMat = makeMat(pal.secondary, 0.45, 0.45);
  const accentMat = makeMat(pal.accent, 0.3, 0.3, pal.accent, 0.85);

  // Torso
  const torsoWidth = archetype === 'bruiser' ? 0.56 : archetype === 'assassin' ? 0.34 : 0.42;
  const torsoMesh = registerMesh(
    new THREE.Mesh(new THREE.CylinderGeometry(torsoWidth, torsoWidth * 0.76, 0.82, 10), primaryMat)
  );
  torsoMesh.position.y = 0.36;
  bodyGroup.add(torsoMesh);

  // Head
  const head = new THREE.Group();
  head.position.y = 0.92;
  bodyGroup.add(head);
  const headMesh = registerMesh(new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), primaryMat));
  head.add(headMesh);

  // Visor / Eye glow
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.14), accentMat);
  visor.position.set(0, 0.02, 0.15);
  head.add(visor);

  // Limbs
  const leftArm = new THREE.Group();
  leftArm.position.set(-(torsoWidth + 0.11), 0.68, 0);
  bodyGroup.add(leftArm);
  const lArmMesh = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.68, 8), primaryMat));
  lArmMesh.position.y = -0.32;
  leftArm.add(lArmMesh);

  const rightArm = new THREE.Group();
  rightArm.position.set(torsoWidth + 0.11, 0.68, 0);
  bodyGroup.add(rightArm);
  const rArmMesh = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.68, 8), primaryMat));
  rArmMesh.position.y = -0.32;
  rightArm.add(rArmMesh);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.18, -0.05, 0);
  bodyGroup.add(leftLeg);
  const lLegMesh = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.82, 8), primaryMat));
  lLegMesh.position.y = -0.42;
  leftLeg.add(lLegMesh);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.18, -0.05, 0);
  bodyGroup.add(rightLeg);
  const rLegMesh = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.82, 8), primaryMat));
  rLegMesh.position.y = -0.42;
  rightLeg.add(rLegMesh);

  // Archetype-Specific Silhouette & Equipment (ensures all 8 NPCs are visually distinct!)
  if (archetype === 'pyro') {
    // Crimson charred coat tails + flaming gauntlets + ember horn crown
    const coat = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 0.72, 10, 1, true), secondaryMat));
    coat.position.y = -0.18;
    bodyGroup.add(coat);

    [-1, 1].forEach((s) => {
      const horn = registerMesh(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 6), accentMat));
      horn.position.set(s * 0.16, 0.22, 0.04);
      horn.rotation.z = s * -0.35;
      head.add(horn);
    });

    [leftArm, rightArm].forEach((arm) => {
      const gauntlet = registerMesh(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), accentMat));
      gauntlet.position.y = -0.62;
      arm.add(gauntlet);
    });

    const fireOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), accentMat);
    fireOrb.position.set(0, 1.35, -0.2);
    bodyGroup.add(fireOrb);
    accentObjects.push(fireOrb);
  } else if (archetype === 'electro') {
    // Twin shoulder Tesla coils + spinning electric arc ring
    [-1, 1].forEach((s) => {
      const coil = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 8), secondaryMat));
      coil.position.set(s * 0.46, 0.86, -0.08);
      coil.rotation.z = s * -0.28;
      bodyGroup.add(coil);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), accentMat);
      tip.position.set(0, 0.24, 0);
      coil.add(tip);
    });

    const arcRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.03, 6, 24), accentMat);
    arcRing.position.y = 0.45;
    bodyGroup.add(arcRing);
    accentObjects.push(arcRing);
  } else if (archetype === 'ice') {
    // Jagged ice crystal pauldrons + cryo crown + long frost halberd in right hand
    [-1, 1].forEach((s) => {
      const crystal = registerMesh(new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.56, 5), accentMat));
      crystal.position.set(s * 0.52, 0.78, 0);
      crystal.rotation.z = s * -0.45;
      bodyGroup.add(crystal);
    });

    const lanceShaft = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8), secondaryMat));
    lanceShaft.rotation.x = Math.PI / 2;
    lanceShaft.position.set(0, -0.62, 0.45);
    rightArm.add(lanceShaft);

    const lanceHead = registerMesh(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 5), accentMat));
    lanceHead.rotation.x = Math.PI / 2;
    lanceHead.position.set(0, -0.62, 1.65);
    rightArm.add(lanceHead);
  } else if (archetype === 'bruiser') {
    // Hulking spiked iron gauntlets + heavy chest armor
    const chestPlate = registerMesh(new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.55, 0.62), secondaryMat));
    chestPlate.position.y = 0.48;
    bodyGroup.add(chestPlate);

    [leftArm, rightArm].forEach((arm) => {
      const fist = registerMesh(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.36), secondaryMat));
      fist.position.y = -0.65;
      arm.add(fist);
      const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.18), accentMat);
      knuckle.position.set(0, -0.68, 0.14);
      arm.add(knuckle);
    });
  } else if (archetype === 'energy') {
    // Floating mage robes + twin counter-rotating arcane rings + energy staff
    const robe = registerMesh(new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.3, 12, 1, true), secondaryMat));
    robe.position.y = -0.05;
    bodyGroup.add(robe);
    lLegMesh.visible = false;
    rLegMesh.visible = false;

    const halo1 = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.04, 8, 32), accentMat);
    halo1.position.set(0, 0.65, -0.25);
    bodyGroup.add(halo1);
    accentObjects.push(halo1);

    const staff = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8), primaryMat));
    staff.position.set(0, -0.4, 0.25);
    rightArm.add(staff);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), accentMat);
    orb.position.y = 1.02;
    staff.add(orb);
    accentObjects.push(orb);
  } else if (archetype === 'gravity') {
    // Levitating sentinel with 3 tilted planetary orbital rings + core
    lLegMesh.visible = false;
    rLegMesh.visible = false;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), accentMat);
    core.position.set(0, 0.46, 0.24);
    bodyGroup.add(core);

    for (let r = 0; r < 3; r++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.74 + r * 0.16, 0.028, 6, 28), r === 1 ? accentMat : secondaryMat);
      ring.position.y = 0.42;
      ring.rotation.set(r * 0.7, r * 0.5, 0);
      bodyGroup.add(ring);
      accentObjects.push(ring);
    }
  } else if (archetype === 'assassin') {
    // Hooded shinobi + flowing scarf + dual curved blades + green venom vials
    const hood = registerMesh(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 8), secondaryMat));
    hood.position.set(0, 0.14, -0.04);
    hood.rotation.x = -0.22;
    head.add(hood);

    const scarf = registerMesh(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.9), secondaryMat));
    scarf.position.set(0, 0.78, -0.45);
    scarf.rotation.x = -0.28;
    bodyGroup.add(scarf);
    accentObjects.push(scarf);

    [leftArm, rightArm].forEach((arm) => {
      const blade = registerMesh(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.85), accentMat));
      blade.position.set(0, -0.66, 0.35);
      arm.add(blade);
    });

    // Venom-green belt vials (signals Poison threat)
    const poisonMat = makeMat(0x22c55e, 0.2, 0.1, 0x22c55e, 0.9);
    for (let v = -1; v <= 1; v += 2) {
      const vial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 6), poisonMat);
      vial.position.set(v * 0.26, 0.02, 0.22);
      bodyGroup.add(vial);
    }
  } else if (archetype === 'demolitionist') {
    // Heavy hazard blast armor + shoulder mortar tube + bandolier mines
    const pack = registerMesh(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.65, 0.36), secondaryMat));
    pack.position.set(0, 0.46, -0.34);
    bodyGroup.add(pack);

    const mortar = registerMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.78, 10), primaryMat));
    mortar.position.set(0.46, 0.92, -0.1);
    mortar.rotation.x = 0.65;
    bodyGroup.add(mortar);

    const muzzleGlow = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 16), accentMat);
    muzzleGlow.position.y = 0.38;
    muzzleGlow.rotation.x = Math.PI / 2;
    mortar.add(muzzleGlow);

    for (let m = -1; m <= 1; m++) {
      const mine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8), accentMat);
      mine.rotation.x = Math.PI / 2;
      mine.position.set(m * 0.18, 0.44, 0.28);
      bodyGroup.add(mine);
    }
  }

  const baseBodyY = bodyGroup.position.y;
  const origEmissives = bodyMeshes.map((m) => (m.material as THREE.MeshStandardMaterial).emissive.getHex());

  const animate = (
    aiState: string,
    elapsed: number,
    moveSpeed: number,
    attackPhase: number,
    hitFlash: number,
    frozenRatio: number,
    deathProgress: number,
    dt: number
  ) => {
    const k = Math.min(1, dt * 12);

    // Hit flash & frost visual feedback
    bodyMeshes.forEach((m, idx) => {
      const mat = m.material as THREE.MeshStandardMaterial;
      if (hitFlash > 0.05) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = hitFlash * 1.4;
      } else if (frozenRatio > 0.05) {
        mat.emissive.setHex(0x38bdf8);
        mat.emissiveIntensity = frozenRatio * 0.45;
      } else {
        mat.emissive.setHex(origEmissives[idx]);
        mat.emissiveIntensity = origEmissives[idx] !== 0 ? 0.85 : 0;
      }
    });

    // Spin archetype accents
    accentObjects.forEach((obj, i) => {
      if (archetype === 'gravity' || archetype === 'electro' || archetype === 'energy') {
        obj.rotation.z += dt * (2.2 + i * 0.8);
        obj.rotation.y += dt * (1.1 + i * 0.4);
      } else if (archetype === 'pyro') {
        obj.position.y = 1.35 + Math.sin(elapsed * 5) * 0.12;
        obj.rotation.y += dt * 3.5;
      }
    });

    if (deathProgress > 0) {
      bodyGroup.position.y = THREE.MathUtils.lerp(baseBodyY, 0.22, deathProgress);
      bodyGroup.rotation.x = THREE.MathUtils.lerp(0, 1.45, deathProgress);
      root.scale.setScalar(Math.max(0.01, 1 - deathProgress * 0.45));
      return;
    }

    const bob = archetype === 'energy' || archetype === 'gravity' ? Math.sin(elapsed * 3.2) * 0.14 : 0;
    const stride = moveSpeed > 0.4 ? Math.sin(elapsed * (6 + moveSpeed * 0.6)) * 0.65 : 0;

    let lArmX = -stride * 0.7;
    let rArmX = stride * 0.7;
    let pitch = moveSpeed > 1 ? 0.12 : 0;

    if (aiState === 'windup') {
      const w = Math.sin(attackPhase * Math.PI * 0.5);
      lArmX = -1.6 * w;
      rArmX = -1.6 * w;
      pitch = -0.18 * w;
    } else if (aiState === 'attack') {
      rArmX = -1.4 + attackPhase * 2.2;
      lArmX = -1.1 + attackPhase * 1.8;
      pitch = 0.28;
    } else if (aiState === 'hit') {
      pitch = -0.35;
      lArmX = 0.4;
      rArmX = 0.4;
    }

    bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, baseBodyY + bob, k);
    bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, pitch, k);
    leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, lArmX, k);
    rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, rArmX, k);
    leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, stride, k);
    rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -stride, k);
  };

  return {
    root,
    bodyGroup,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    accentObjects,
    bodyMeshes,
    contactShadow,
    animate,
  };
}
