import * as THREE from 'three';
import { AdaptationSystem } from './adaptation';
import { ProceduralTextureSet } from './materials';
import { MahoragaAnimState } from './types';

export interface ArmRig {
  shoulder: THREE.Group;
  upperArm: THREE.Mesh;
  elbow: THREE.Group;
  forearm: THREE.Mesh;
  hand: THREE.Group;
}

export interface LegRig {
  hip: THREE.Group;
  thigh: THREE.Mesh;
  knee: THREE.Group;
  shin: THREE.Mesh;
  foot: THREE.Mesh;
}

export interface MahoragaRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hairSegments: THREE.Group[];
  arms: {
    upperLeft: ArmRig;
    upperRight: ArmRig;
    lowerLeft: ArmRig;
    lowerRight: ArmRig;
  };
  legs: {
    left: LegRig;
    right: LegRig;
  };
  wheelPivot: THREE.Group;
  wheelMeshGroup: THREE.Group;
  wheelTargetAngle: number;
  wheelCurrentAngle: number;
  wheelSpinBoost: number;
  swordGroup: THREE.Group;
  swordBladeMesh: THREE.Mesh;
  swordAuraMesh: THREE.Mesh;
  swordTipAnchor: THREE.Object3D;
  bodyMaterial: THREE.MeshStandardMaterial;
  wheelMaterial: THREE.MeshPhysicalMaterial;
  ultimateAuraMesh: THREE.Mesh;
  blastBarrierMesh: THREE.Mesh;
  electricArcRing: THREE.Mesh;
  gravityTetherRing: THREE.Mesh;
  frostNodes: THREE.Mesh[];
  blastBarrierFlash: number;
  contactShadow: THREE.Mesh;
  triggerWheelTurn: (steps?: number) => void;
  flashBlastBarrier: () => void;
  updateVisualAdaptations: (adapt: AdaptationSystem, elapsed: number, ultimateActive: boolean, positiveActive: boolean) => void;
  updateAnimation: (
    state: MahoragaAnimState,
    stateTime: number,
    elapsed: number,
    moveSpeed: number,
    dt: number,
    ultimateActive: boolean
  ) => void;
}

export function createMahoragaRig(textures: ProceduralTextureSet): MahoragaRig {
  const root = new THREE.Group();

  // Soft contact shadow directly under feet
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  // Materials
  const bodyMaterial = new THREE.MeshStandardMaterial({
    map: textures.mahoragaSkin,
    emissiveMap: textures.mahoragaFireMarkings,
    emissive: new THREE.Color(0xff5500),
    emissiveIntensity: 0,
    roughness: 0.56,
    metalness: 0.06,
  });

  const darkClothMat = new THREE.MeshStandardMaterial({
    color: 0x171923,
    roughness: 0.85,
    metalness: 0.08,
  });

  const accentGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a834,
    metalness: 0.94,
    roughness: 0.18,
    anisotropy: 0.85,
    emissive: new THREE.Color(0x5a3e00),
    emissiveIntensity: 0.25,
  });

  const crestMat = new THREE.MeshStandardMaterial({
    color: 0xecedf2,
    roughness: 0.42,
    metalness: 0.08,
  });

  // Pelvis (root pivot at y=1.32)
  const pelvis = new THREE.Group();
  pelvis.position.y = 1.32;
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.42, 12), darkClothMat);
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  // Hakama-style waist sash & cloth panels
  const sashRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 18), darkClothMat);
  sashRing.rotation.x = Math.PI / 2;
  sashRing.position.y = 0.16;
  pelvis.add(sashRing);

  for (let i = 0; i < 4; i++) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.72, 0.08), darkClothMat);
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    flap.position.set(Math.cos(ang) * 0.41, -0.26, Math.sin(ang) * 0.41);
    flap.rotation.y = -ang + Math.PI / 2;
    flap.rotation.x = 0.14;
    flap.castShadow = true;
    pelvis.add(flap);
  }

  // Muscular Torso
  const torso = new THREE.Group();
  torso.position.y = 0.22;
  pelvis.add(torso);

  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.37, 0.56, 12), bodyMaterial);
  abdomen.position.y = 0.26;
  abdomen.castShadow = true;
  torso.add(abdomen);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.49, 0.66, 14), bodyMaterial);
  chest.position.y = 0.76;
  chest.scale.set(1.18, 1, 0.78);
  chest.castShadow = true;
  torso.add(chest);

  // Pectoral & shoulder deltoid mass
  const trap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.58, 0.26, 12), bodyMaterial);
  trap.position.y = 1.12;
  trap.scale.set(1.25, 1, 0.75);
  torso.add(trap);

  // Subtle adaptation visual overlays on torso
  const ultimateAuraMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.48, 20, 16),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
    })
  );
  ultimateAuraMesh.position.y = 0.55;
  ultimateAuraMesh.scale.set(1.0, 1.45, 0.9);
  torso.add(ultimateAuraMesh);

  const blastBarrierMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.75, 1),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      wireframe: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  blastBarrierMesh.position.y = 0.5;
  torso.add(blastBarrierMesh);

  const electricArcRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.025, 6, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  electricArcRing.position.y = 0.72;
  electricArcRing.rotation.x = Math.PI / 2.6;
  torso.add(electricArcRing);

  const gravityTetherRing = new THREE.Mesh(
    new THREE.RingGeometry(1.25, 1.38, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  gravityTetherRing.rotation.x = -Math.PI / 2;
  gravityTetherRing.position.y = 0.06;
  root.add(gravityTetherRing);

  // Frost nodes (shrinks/sublimates when Ice adapted)
  const frostNodes: THREE.Mesh[] = [];
  const frostMat = new THREE.MeshPhysicalMaterial({
    color: 0xa5f3fc,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0,
  });
  for (let i = 0; i < 4; i++) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), frostMat);
    shard.position.set((i % 2 === 0 ? 1 : -1) * 0.62, 0.85 + Math.floor(i / 2) * 0.2, 0.15);
    torso.add(shard);
    frostNodes.push(shard);
  }

  // Head + Iconic Facial Wing Crests + Flowing White Tail Hair
  const head = new THREE.Group();
  head.position.set(0, 1.24, 0.04);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), crestMat);
  skull.scale.set(0.86, 1.22, 1.05);
  skull.position.y = 0.24;
  skull.castShadow = true;
  head.add(skull);

  // Elongated cursed jaw & dark grin seam
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.26), crestMat);
  jaw.position.set(0, 0.08, 0.08);
  head.add(jaw);

  const mouthSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.055, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x101218 })
  );
  mouthSeam.position.set(0, 0.11, 0.18);
  head.add(mouthSeam);

  // 4 Sweeping Wing-Like Facial Crests (2 per side)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.68, 0.28);
  wingShape.lineTo(0.86, 0.56);
  wingShape.lineTo(0.32, 0.24);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });

  [-1, 1].forEach((side) => {
    const upperWing = new THREE.Mesh(wingGeo, crestMat);
    upperWing.position.set(side * 0.14, 0.26, 0.02);
    upperWing.scale.x = side;
    upperWing.rotation.y = side * -0.42;
    upperWing.rotation.z = side * 0.12;
    upperWing.castShadow = true;
    head.add(upperWing);

    const lowerWing = new THREE.Mesh(wingGeo, crestMat);
    lowerWing.position.set(side * 0.12, 0.14, -0.02);
    lowerWing.scale.set(side * 0.8, 0.72, 0.9);
    lowerWing.rotation.y = side * -0.58;
    lowerWing.rotation.z = side * -0.18;
    head.add(lowerWing);
  });

  // Segmented Flowing White Hair / Tail Crest extending backward
  const hairSegments: THREE.Group[] = [];
  let parentHair: THREE.Object3D = head;
  for (let s = 0; s < 4; s++) {
    const segGroup = new THREE.Group();
    if (s === 0) {
      segGroup.position.set(0, 0.36, -0.18);
      segGroup.rotation.x = -0.55;
    } else {
      segGroup.position.set(0, 0, -0.44);
      segGroup.rotation.x = 0.22;
    }
    const radiusTop = 0.15 - s * 0.028;
    const radiusBot = Math.max(0.03, radiusTop - 0.025);
    const hairMesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusBot, radiusTop, 0.48, 8), crestMat);
    hairMesh.rotation.x = Math.PI / 2;
    hairMesh.position.z = -0.22;
    hairMesh.castShadow = true;
    segGroup.add(hairMesh);
    parentHair.add(segGroup);
    hairSegments.push(segGroup);
    parentHair = segGroup;
  }

  // Helper to construct muscular articulated arms
  const buildArm = (x: number, y: number, z: number, scale = 1.0): ArmRig => {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, y, z);
    torso.add(shoulder);

    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 10, 10), bodyMaterial);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scale, 0.12 * scale, 0.56 * scale, 10),
      bodyMaterial
    );
    upperArm.position.y = -0.28 * scale;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.56 * scale;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125 * scale, 0.095 * scale, 0.54 * scale, 10),
      bodyMaterial
    );
    forearm.position.y = -0.27 * scale;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Group();
    hand.position.y = -0.55 * scale;
    elbow.add(hand);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.16 * scale, 0.18 * scale, 0.16 * scale), bodyMaterial);
    fist.castShadow = true;
    hand.add(fist);

    return { shoulder, upperArm, elbow, forearm, hand };
  };

  // 4 Independently Animated Muscular Arms
  const upperLeft = buildArm(-0.78, 0.96, 0.04, 1.05);
  const upperRight = buildArm(0.78, 0.96, 0.04, 1.05);
  const lowerLeft = buildArm(-0.66, 0.52, -0.02, 0.96);
  const lowerRight = buildArm(0.66, 0.52, -0.02, 0.96);

  // Massive Sword of Extermination bound to Upper Right Forearm
  const swordGroup = new THREE.Group();
  swordGroup.position.set(0.06, -0.28, 0.08);
  swordGroup.rotation.x = Math.PI / 2;
  upperRight.elbow.add(swordGroup);

  const hiltWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.56, 8), darkClothMat);
  swordGroup.add(hiltWrap);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.18), accentGoldMat);
  guard.position.y = 0.3;
  swordGroup.add(guard);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.11, 0);
  bladeShape.lineTo(0.11, 0);
  bladeShape.lineTo(0.13, 1.45);
  bladeShape.lineTo(0, 1.95);
  bladeShape.lineTo(-0.13, 1.45);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  bladeGeo.center();
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6eaf2,
    metalness: 0.88,
    roughness: 0.16,
    emissive: new THREE.Color(0xffd76a),
    emissiveIntensity: 0.08,
  });
  const swordBladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  swordBladeMesh.position.y = 1.28;
  swordBladeMesh.rotation.y = Math.PI / 2;
  swordBladeMesh.castShadow = true;
  swordGroup.add(swordBladeMesh);

  // Positive Energy Glowing Blade Aura
  const swordAuraMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const swordAuraMesh = new THREE.Mesh(bladeGeo, swordAuraMat);
  swordAuraMesh.position.copy(swordBladeMesh.position);
  swordAuraMesh.rotation.copy(swordBladeMesh.rotation);
  swordAuraMesh.scale.set(1.38, 1.06, 2.2);
  swordGroup.add(swordAuraMesh);

  const swordTipAnchor = new THREE.Object3D();
  swordTipAnchor.position.set(0, 2.2, 0);
  swordGroup.add(swordTipAnchor);

  // Legs
  const buildLeg = (x: number): LegRig => {
    const hip = new THREE.Group();
    hip.position.set(x, -0.1, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.66, 10), darkClothMat);
    thigh.position.y = -0.33;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.66;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.11, 0.58, 10), bodyMaterial);
    shin.position.y = -0.29;
    shin.castShadow = true;
    knee.add(shin);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.38), bodyMaterial);
    foot.position.set(0, -0.58, 0.08);
    foot.castShadow = true;
    knee.add(foot);

    return { hip, thigh, knee, shin, foot };
  };

  const leftLeg = buildLeg(-0.27);
  const rightLeg = buildLeg(0.27);

  // Separate 3D Floating Eight-Handled Golden Wheel of Adaptation
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(0, 2.18, -0.26);
  torso.add(wheelPivot);

  const wheelMeshGroup = new THREE.Group();
  wheelMeshGroup.rotation.x = 0.24; // Iconic slight forward tilt above his head
  wheelPivot.add(wheelMeshGroup);

  const wheelMaterial = accentGoldMat.clone();
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.075, 12, 48), wheelMaterial);
  outerRing.castShadow = true;
  wheelMeshGroup.add(outerRing);

  const innerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 16), wheelMaterial);
  innerHub.rotation.x = Math.PI / 2;
  wheelMeshGroup.add(innerHub);

  // 8 Radial Spokes & 8 Heavy Spherical Handles
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 8), wheelMaterial);
    spoke.position.set(Math.cos(ang) * 0.46, Math.sin(ang) * 0.46, 0);
    spoke.rotation.z = ang - Math.PI / 2;
    spoke.castShadow = true;
    wheelMeshGroup.add(spoke);

    const handleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.22, 8), wheelMaterial);
    handleStem.position.set(Math.cos(ang) * 1.04, Math.sin(ang) * 1.04, 0);
    handleStem.rotation.z = ang - Math.PI / 2;
    wheelMeshGroup.add(handleStem);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), wheelMaterial);
    knob.position.set(Math.cos(ang) * 1.18, Math.sin(ang) * 1.18, 0);
    knob.castShadow = true;
    wheelMeshGroup.add(knob);
  }

  let wheelTargetAngle = 0;
  let wheelCurrentAngle = 0;
  let wheelSpinBoost = 0;
  let blastBarrierFlash = 0;

  const rig: MahoragaRig = {
    root,
    pelvis,
    torso,
    head,
    hairSegments,
    arms: { upperLeft, upperRight, lowerLeft, lowerRight },
    legs: { left: leftLeg, right: rightLeg },
    wheelPivot,
    wheelMeshGroup,
    wheelTargetAngle,
    wheelCurrentAngle,
    wheelSpinBoost,
    swordGroup,
    swordBladeMesh,
    swordAuraMesh,
    swordTipAnchor,
    bodyMaterial,
    wheelMaterial,
    ultimateAuraMesh,
    blastBarrierMesh,
    electricArcRing,
    gravityTetherRing,
    frostNodes,
    blastBarrierFlash,
    contactShadow,
    triggerWheelTurn: (steps = 1) => {
      rig.wheelTargetAngle += (Math.PI / 4) * steps;
      rig.wheelSpinBoost = 1.0;
    },
    flashBlastBarrier: () => {
      rig.blastBarrierFlash = 1.0;
    },
    updateVisualAdaptations: (adapt, elapsed, ultimateActive, positiveActive) => {
      const fireStage = adapt.getCategoryState('fire').stage;
      const elecStage = adapt.getCategoryState('electricity').stage;
      const iceStage = adapt.getCategoryState('ice').stage;
      const expStage = adapt.getCategoryState('explosions').stage;
      const gravStage = adapt.getCategoryState('gravity').stage;

      // Fire: glowing ember body markings
      bodyMaterial.emissiveIntensity = fireStage > 0 ? (fireStage / 5) * (0.45 + Math.sin(elapsed * 4) * 0.12) : 0;

      // Electricity: crackling orbiting arc ring
      const elecMat = electricArcRing.material as THREE.MeshBasicMaterial;
      elecMat.opacity = elecStage >= 2 ? (elecStage / 5) * (0.55 + Math.sin(elapsed * 18) * 0.25) : 0;
      electricArcRing.rotation.z = elapsed * 4.5;
      electricArcRing.rotation.y = Math.sin(elapsed * 3.1) * 0.4;

      // Ice: frost crystals fade/shrink as adaptation climbs
      frostNodes.forEach((node, idx) => {
        const mat = node.material as THREE.MeshPhysicalMaterial;
        if (iceStage >= 5) {
          mat.opacity = 0.12;
          node.scale.setScalar(0.35);
        } else if (iceStage > 0) {
          mat.opacity = 0.55 * (1 - iceStage * 0.12);
          node.scale.setScalar(1 - iceStage * 0.1);
          node.rotation.y = elapsed * (1 + idx * 0.5);
        } else {
          mat.opacity = 0;
        }
      });

      // Explosions: protective blast barrier flash on impact (or faint shimmer when complete)
      const blastMat = blastBarrierMesh.material as THREE.MeshBasicMaterial;
      if (rig.blastBarrierFlash > 0) {
        blastMat.opacity = rig.blastBarrierFlash * 0.55;
        blastBarrierMesh.rotation.y += 0.05;
      } else if (expStage >= 5) {
        blastMat.opacity = 0.08 + Math.sin(elapsed * 2.5) * 0.04;
      } else {
        blastMat.opacity = 0;
      }

      // Gravity: golden grounding tether ring
      const gravMat = gravityTetherRing.material as THREE.MeshBasicMaterial;
      gravMat.opacity = gravStage >= 2 ? (gravStage / 5) * 0.4 : 0;
      gravityTetherRing.rotation.z = -elapsed * 1.4;

      // Sword Positive Energy glow
      const sAuraMat = swordAuraMesh.material as THREE.MeshBasicMaterial;
      const sBladeMat = swordBladeMesh.material as THREE.MeshPhysicalMaterial;
      if (positiveActive || ultimateActive) {
        sAuraMat.opacity = 0.62 + Math.sin(elapsed * 14) * 0.15;
        sBladeMat.emissiveIntensity = 1.4;
      } else {
        sAuraMat.opacity = 0.06;
        sBladeMat.emissiveIntensity = 0.08;
      }

      // Ultimate golden aura envelope
      const ultMat = ultimateAuraMesh.material as THREE.MeshBasicMaterial;
      ultMat.opacity = ultimateActive ? 0.24 + Math.sin(elapsed * 9) * 0.07 : 0;
      wheelMaterial.emissiveIntensity = ultimateActive
        ? 1.45
        : 0.25 + rig.wheelSpinBoost * 0.9;
    },
    updateAnimation: (state, stateTime, elapsed, moveSpeed, dt, ultimateActive) => {
      const k = Math.min(1, dt * 15);
      rig.blastBarrierFlash = Math.max(0, rig.blastBarrierFlash - dt * 2.4);
      rig.wheelSpinBoost = Math.max(0, rig.wheelSpinBoost - dt * 1.8);

      // Wheel rotation (spring-like smooth turn or continuous spin in Ultimate / Ability 4)
      if (state === 'ability_adapt' || state === 'ultimate_intro') {
        rig.wheelTargetAngle += dt * (state === 'ultimate_intro' ? 14 : 9);
      } else if (ultimateActive) {
        rig.wheelTargetAngle += dt * 1.4;
      }
      rig.wheelCurrentAngle = THREE.MathUtils.damp(rig.wheelCurrentAngle, rig.wheelTargetAngle, 9, dt);
      wheelMeshGroup.rotation.z = rig.wheelCurrentAngle;
      wheelPivot.position.y = 2.18 + Math.sin(elapsed * 2.4) * 0.05;

      // Default target poses
      let pelvisY = 1.32;
      let torsoPitch = 0.04;
      let torsoYaw = 0;
      let torsoRoll = 0;

      // Upper Right (Sword arm)
      let urSX = -0.35, urSY = -0.25, urSZ = 0.35, urEX = -0.65;
      // Upper Left
      let ulSX = -0.22, ulSY = 0.2, ulSZ = -0.32, ulEX = -0.7;
      // Lower Right
      let lrSX = 0.1, lrSY = -0.15, lrSZ = 0.28, lrEX = -0.85;
      // Lower Left
      let llSX = 0.1, llSY = 0.15, llSZ = -0.28, llEX = -0.85;

      let legLX = 0, legRX = 0, kneeL = 0, kneeR = 0;

      // Locomotion blending
      if (state === 'idle') {
        const breath = Math.sin(elapsed * 2.2);
        pelvisY = 1.32 + breath * 0.025;
        urSX += breath * 0.04;
        ulSX -= breath * 0.04;
        lrSX += Math.sin(elapsed * 2.2 + 1) * 0.05;
        llSX += Math.sin(elapsed * 2.2 + 2) * 0.05;
      } else if (state === 'walk' || state === 'run' || state === 'sprint') {
        const freq = state === 'sprint' ? 12.5 : state === 'run' ? 9.2 : 6.0;
        const amp = state === 'sprint' ? 0.88 : state === 'run' ? 0.65 : 0.4;
        const cyc = elapsed * freq;
        pelvisY = 1.3 + Math.abs(Math.sin(cyc)) * (state === 'sprint' ? 0.11 : 0.06);
        torsoPitch = state === 'sprint' ? 0.32 : state === 'run' ? 0.18 : 0.08;
        torsoYaw = Math.sin(cyc) * 0.12;

        legLX = Math.sin(cyc) * amp;
        legRX = -Math.sin(cyc) * amp;
        kneeL = Math.max(0, -Math.cos(cyc)) * (amp * 1.15);
        kneeR = Math.max(0, Math.cos(cyc)) * (amp * 1.15);

        // Counter-swing 4 arms athletically
        ulSX = -Math.sin(cyc) * amp * 0.85;
        llSX = Math.sin(cyc) * amp * 0.65;
        lrSX = -Math.sin(cyc) * amp * 0.65;
        urSX = state === 'sprint' ? 0.45 : -0.15 + Math.sin(cyc) * 0.25;
        urSZ = state === 'sprint' ? 0.52 : 0.38;
      } else if (state === 'jump') {
        pelvisY = 1.38;
        torsoPitch = -0.08;
        legLX = -0.35;
        legRX = 0.45;
        kneeL = 0.75;
        kneeR = 0.35;
        ulSX = -0.9;
        urSX = -0.7;
        llSX = -0.4;
        lrSX = -0.4;
      } else if (state === 'land') {
        pelvisY = 1.08;
        torsoPitch = 0.28;
        legLX = -0.45;
        legRX = -0.45;
        kneeL = 0.9;
        kneeR = 0.9;
        ulSZ = -0.6;
        urSZ = 0.6;
      } else if (state === 'attack_light_1') {
        const p = Math.min(1, stateTime / 0.36);
        const swing = Math.sin(p * Math.PI);
        torsoYaw = -0.6 + p * 1.35;
        torsoPitch = 0.2;
        urSX = -1.25;
        urSY = -1.1 + p * 2.2;
        urSZ = 0.75;
        urEX = -0.25;
        ulSX = -0.5 - swing * 0.4;
        lrSX = -0.3 + swing * 0.6;
      } else if (state === 'attack_light_2') {
        const p = Math.min(1, stateTime / 0.36);
        torsoYaw = 0.7 - p * 1.5;
        torsoPitch = 0.24;
        urSX = -1.05;
        urSY = 1.15 - p * 2.35;
        urSZ = 0.65;
        urEX = -0.2;
        llSX = -0.9 * Math.sin(p * Math.PI);
      } else if (state === 'attack_light_3') {
        const p = Math.min(1, stateTime / 0.44);
        torsoPitch = -0.15 + p * 0.65;
        torsoYaw = Math.sin(p * Math.PI) * 0.5;
        urSX = -2.2 + p * 2.55;
        urSZ = 0.2;
        urEX = -0.15;
        ulSX = -1.4 + p * 1.4;
        llSX = -0.8;
        lrSX = -0.8;
      } else if (state === 'attack_heavy') {
        const p = Math.min(1, stateTime / 0.68);
        if (p < 0.38) {
          const w = p / 0.38;
          pelvisY = 1.38;
          torsoPitch = -0.28 * w;
          urSX = -2.5 * w;
          ulSX = -2.1 * w;
          lrSX = -1.4 * w;
          llSX = -1.4 * w;
        } else {
          const s = (p - 0.38) / 0.62;
          pelvisY = 1.15;
          torsoPitch = 0.48 * Math.sin(Math.min(1, s * 1.6) * (Math.PI / 2));
          urSX = -2.5 + s * 3.1;
          ulSX = -2.1 + s * 2.6;
          lrSX = -1.4 + s * 2.0;
          llSX = -1.4 + s * 2.0;
          urEX = -0.12;
        }
      } else if (state === 'ability_cleave') {
        const p = Math.min(1, stateTime / 0.62);
        torsoYaw = -1.35 + p * 2.85;
        torsoPitch = 0.26;
        urSX = -1.35;
        urSY = -1.4 + p * 2.9;
        urSZ = 1.1;
        urEX = -0.08;
        ulSX = -0.9;
        ulSZ = -0.95;
        llSX = 0.35;
        lrSX = 0.35;
      } else if (state === 'ability_strike') {
        // Coordinated 4-arm rapid pummel & ground slam
        const p = Math.min(1, stateTime / 0.85);
        torsoPitch = 0.38;
        const flurry = Math.sin(p * Math.PI * 6);
        ulSX = -1.35 + flurry * 0.75;
        llSX = -1.2 - flurry * 0.75;
        lrSX = -1.25 + flurry * 0.75;
        urSX = -1.35 - flurry * 0.6;
        ulEX = -0.35;
        llEX = -0.35;
        lrEX = -0.35;
        urEX = -0.35;
        if (p > 0.7) {
          pelvisY = 1.05;
          torsoPitch = 0.55;
        }
      } else if (state === 'ability_positive') {
        const p = Math.min(1, stateTime / 0.55);
        torsoPitch = -0.18;
        urSX = -1.85;
        urSZ = 0.1;
        urEX = -0.2;
        ulSX = -1.1;
        ulSY = 0.6;
        llSX = -0.6;
        lrSX = -0.6;
        torsoYaw = Math.sin(p * Math.PI) * 0.35;
      } else if (state === 'ability_adapt') {
        torsoPitch = -0.12;
        ulSX = -0.95;
        ulSY = -0.65;
        ulSZ = -0.25;
        urSX = -0.95;
        urSY = 0.65;
        urSZ = 0.25;
        llSX = -0.55;
        llSZ = -0.55;
        lrSX = -0.55;
        lrSZ = 0.55;
      } else if (state === 'ultimate_intro') {
        const p = Math.min(1, stateTime / 1.5);
        pelvisY = 1.25 + Math.sin(p * Math.PI) * 0.25;
        torsoPitch = p < 0.6 ? 0.22 : -0.35;
        ulSX = p < 0.6 ? -0.4 : -1.55;
        urSX = p < 0.6 ? -0.4 : -1.55;
        ulSZ = p < 0.6 ? -0.4 : -1.15;
        urSZ = p < 0.6 ? 0.4 : 1.15;
        llSX = p < 0.6 ? 0.2 : -0.85;
        lrSX = p < 0.6 ? 0.2 : -0.85;
        llSZ = -0.95;
        lrSZ = 0.95;
      } else if (state === 'hit_stagger' || state === 'knockback') {
        torsoPitch = -0.38;
        torsoRoll = 0.14;
        ulSX = 0.35;
        urSX = 0.4;
        ulSZ = -0.7;
        urSZ = 0.7;
      } else if (state === 'victory') {
        pelvisY = 1.36;
        torsoPitch = -0.1;
        urSX = -2.1;
        urSZ = 0.3;
        ulSX = -0.4;
        ulSZ = -0.55;
      } else if (state === 'defeat') {
        pelvisY = 0.46;
        torsoPitch = 1.18;
        ulSX = 0.8;
        urSX = 0.9;
        llSX = 0.6;
        lrSX = 0.6;
        legLX = -0.8;
        legRX = -0.8;
        kneeL = 1.4;
        kneeR = 1.4;
      }

      // Smoothly blend all joints
      pelvis.position.y = THREE.MathUtils.lerp(pelvis.position.y, pelvisY, k);
      torso.rotation.x = THREE.MathUtils.lerp(torso.rotation.x, torsoPitch, k);
      torso.rotation.y = THREE.MathUtils.lerp(torso.rotation.y, torsoYaw, k);
      torso.rotation.z = THREE.MathUtils.lerp(torso.rotation.z, torsoRoll, k);

      upperRight.shoulder.rotation.x = THREE.MathUtils.lerp(upperRight.shoulder.rotation.x, urSX, k);
      upperRight.shoulder.rotation.y = THREE.MathUtils.lerp(upperRight.shoulder.rotation.y, urSY, k);
      upperRight.shoulder.rotation.z = THREE.MathUtils.lerp(upperRight.shoulder.rotation.z, urSZ, k);
      upperRight.elbow.rotation.x = THREE.MathUtils.lerp(upperRight.elbow.rotation.x, urEX, k);

      upperLeft.shoulder.rotation.x = THREE.MathUtils.lerp(upperLeft.shoulder.rotation.x, ulSX, k);
      upperLeft.shoulder.rotation.y = THREE.MathUtils.lerp(upperLeft.shoulder.rotation.y, ulSY, k);
      upperLeft.shoulder.rotation.z = THREE.MathUtils.lerp(upperLeft.shoulder.rotation.z, ulSZ, k);
      upperLeft.elbow.rotation.x = THREE.MathUtils.lerp(upperLeft.elbow.rotation.x, ulEX, k);

      lowerRight.shoulder.rotation.x = THREE.MathUtils.lerp(lowerRight.shoulder.rotation.x, lrSX, k);
      lowerRight.shoulder.rotation.y = THREE.MathUtils.lerp(lowerRight.shoulder.rotation.y, lrSY, k);
      lowerRight.shoulder.rotation.z = THREE.MathUtils.lerp(lowerRight.shoulder.rotation.z, lrSZ, k);
      lowerRight.elbow.rotation.x = THREE.MathUtils.lerp(lowerRight.elbow.rotation.x, lrEX, k);

      lowerLeft.shoulder.rotation.x = THREE.MathUtils.lerp(lowerLeft.shoulder.rotation.x, llSX, k);
      lowerLeft.shoulder.rotation.y = THREE.MathUtils.lerp(lowerLeft.shoulder.rotation.y, llSY, k);
      lowerLeft.shoulder.rotation.z = THREE.MathUtils.lerp(lowerLeft.shoulder.rotation.z, llSZ, k);
      lowerLeft.elbow.rotation.x = THREE.MathUtils.lerp(lowerLeft.elbow.rotation.x, llEX, k);

      leftLeg.hip.rotation.x = THREE.MathUtils.lerp(leftLeg.hip.rotation.x, legLX, k);
      rightLeg.hip.rotation.x = THREE.MathUtils.lerp(rightLeg.hip.rotation.x, legRX, k);
      leftLeg.knee.rotation.x = THREE.MathUtils.lerp(leftLeg.knee.rotation.x, kneeL, k);
      rightLeg.knee.rotation.x = THREE.MathUtils.lerp(rightLeg.knee.rotation.x, kneeR, k);

      // Flowing segmented hair whip
      const speedRatio = Math.min(1, moveSpeed / 14);
      hairSegments.forEach((seg, idx) => {
        const wave = Math.sin(elapsed * (3.5 + speedRatio * 7) - idx * 0.7) * (0.06 + speedRatio * 0.14);
        seg.rotation.y = wave;
        if (idx === 0) {
          seg.rotation.x = -0.55 + speedRatio * 0.32;
        }
      });
    },
  };

  return rig;
}
