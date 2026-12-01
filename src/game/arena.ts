import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ProceduralTextureSet } from './materials';

export interface ArenaObstacle {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
}

export interface ReactiveDebrisChunk {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  baseY: number;
}

export interface GroundCrackEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

export interface DynamicLightFlash {
  light: THREE.PointLight;
  age: number;
  maxAge: number;
  baseIntensity: number;
}

export interface ArenaContext {
  group: THREE.Group;
  obstacles: ArenaObstacle[];
  reactiveDebris: ReactiveDebrisChunk[];
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  ambientParticles: THREE.Points;
  playableRadius: number;
  spawnGroundCrack: (x: number, z: number, scale: number) => void;
  spawnLightFlash: (x: number, y: number, z: number, color: number, intensity: number, distance: number, duration?: number) => void;
  applyImpulseToDebris: (origin: THREE.Vector3, radius: number, force: number, lift?: number) => void;
  setUltimateAtmosphere: (dimAmount: number) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const _tmpVec = new THREE.Vector3();

export function createShibuyaArena(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): ArenaContext {
  // Studio / environment reflections for metallic golden wheel & PBR armor
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  // Shibuya Dusk sky & horizon fog
  const baseBgColor = new THREE.Color(0x161925);
  const ultBgColor = new THREE.Color(0x06070c);
  scene.background = baseBgColor.clone();
  scene.fog = new THREE.FogExp2(0x161925, 0.0085);

  const group = new THREE.Group();
  scene.add(group);

  // 3-Point Shibuya Dusk Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0x6376a8, 0x261c1a, 0.95);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffb074, 2.35);
  keyLight.position.set(36, 48, 28);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  keyLight.shadow.camera.near = 5;
  keyLight.shadow.camera.far = 140;
  const shadowExtent = 54;
  keyLight.shadow.camera.left = -shadowExtent;
  keyLight.shadow.camera.right = shadowExtent;
  keyLight.shadow.camera.top = shadowExtent;
  keyLight.shadow.camera.bottom = -shadowExtent;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7c8cff, 1.05);
  rimLight.position.set(-42, 26, -34);
  scene.add(rimLight);

  // Extended Outer Ground Plane (prevents floating void)
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x171a22,
    roughness: 0.95,
    metalness: 0.05,
  });
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.04;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Playable Cracked Shibuya Plaza
  const plazaMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltAlbedo,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.12,
    roughness: 0.86,
    metalness: 0.08,
  });
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(72, 64), plazaMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0;
  plaza.receiveShadow = true;
  group.add(plaza);

  // Central shattered Shibuya intersection emblem / crossing slabs
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x2c303c,
    roughness: 0.82,
    metalness: 0.1,
  });
  const ringSlab = new THREE.Mesh(new THREE.RingGeometry(15.5, 16.4, 48), slabMat);
  ringSlab.rotation.x = -Math.PI / 2;
  ringSlab.position.y = 0.025;
  ringSlab.receiveShadow = true;
  group.add(ringSlab);

  const obstacles: ArenaObstacle[] = [];
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x3a3f4d,
    roughness: 0.88,
    metalness: 0.08,
  });
  const rebarMat = new THREE.MeshStandardMaterial({
    color: 0x56392c,
    roughness: 0.5,
    metalness: 0.78,
  });
  const buildingMat = new THREE.MeshStandardMaterial({
    map: textures.buildingConcrete,
    roughness: 0.82,
    metalness: 0.12,
  });

  // Helper to add composite ruined structures with collision
  const addRuinedPillar = (x: number, z: number, w: number, h: number, d: number, tiltX = 0, tiltZ = 0) => {
    const pillarGroup = new THREE.Group();
    pillarGroup.position.set(x, 0, z);

    const base = new THREE.Mesh(new THREE.BoxGeometry(w * 1.18, 0.7, d * 1.18), concreteMat);
    base.position.y = 0.35;
    base.castShadow = true;
    base.receiveShadow = true;
    pillarGroup.add(base);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), concreteMat);
    shaft.position.y = h * 0.5 + 0.4;
    shaft.rotation.set(tiltX, 0, tiltZ);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pillarGroup.add(shaft);

    // Exposed rebar rods at top
    for (let r = 0; r < 3; r++) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.3, 6), rebarMat);
      rod.position.set((r - 1) * (w * 0.25), h + 0.85, (r % 2 === 0 ? 1 : -1) * d * 0.18);
      rod.rotation.set((Math.random() - 0.5) * 0.35, 0, (Math.random() - 0.5) * 0.35);
      pillarGroup.add(rod);
    }

    group.add(pillarGroup);
    obstacles.push({ x, z, halfW: w * 0.55, halfD: d * 0.55, height: h });
  };

  // Mid-arena shattered highway / concrete pillars (give cover & line-of-sight breaks without crowding center)
  addRuinedPillar(-22, -18, 2.8, 7.5, 2.8, 0.04, -0.05);
  addRuinedPillar(24, -16, 3.0, 6.2, 3.0, -0.05, 0.03);
  addRuinedPillar(-24, 20, 2.8, 5.8, 2.8, 0.03, 0.04);
  addRuinedPillar(22, 22, 3.1, 8.4, 3.1, -0.04, -0.04);

  // Broken Overpass Bridge Segment on North-West flank
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-34, 0, -28);
  bridgeGroup.rotation.y = 0.52;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(24, 1.5, 7.5), concreteMat);
  deck.position.set(0, 6.2, 0);
  deck.rotation.z = -0.18;
  deck.castShadow = true;
  deck.receiveShadow = true;
  bridgeGroup.add(deck);
  const supportL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.2, 5.4), concreteMat);
  supportL.position.set(-6, 3.6, 0);
  supportL.castShadow = true;
  supportL.receiveShadow = true;
  bridgeGroup.add(supportL);
  const supportR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.0, 5.4), concreteMat);
  supportR.position.set(6, 2.5, 0);
  supportR.castShadow = true;
  supportR.receiveShadow = true;
  bridgeGroup.add(supportR);
  group.add(bridgeGroup);
  obstacles.push({ x: -34, z: -28, halfW: 6.5, halfD: 4.5, height: 7 });

  // Perimeter Ruined Shibuya Towers (natural perimeter framing the 60m combat zone)
  const buildingSpecs = [
    { x: -58, z: -48, w: 18, h: 36, d: 16, ry: 0.2 },
    { x: -16, z: -64, w: 22, h: 44, d: 18, ry: -0.08 },
    { x: 26, z: -62, w: 19, h: 32, d: 17, ry: 0.14 },
    { x: 60, z: -42, w: 18, h: 40, d: 18, ry: -0.3 },
    { x: 64, z: 4, w: 16, h: 28, d: 20, ry: 0.12 },
    { x: 56, z: 48, w: 20, h: 38, d: 18, ry: -0.22 },
    { x: 14, z: 64, w: 24, h: 30, d: 16, ry: 0.05 },
    { x: -30, z: 62, w: 18, h: 42, d: 18, ry: -0.15 },
    { x: -62, z: 36, w: 18, h: 34, d: 20, ry: 0.28 },
    { x: -66, z: -8, w: 16, h: 26, d: 22, ry: -0.1 },
    // Outer skyline depth silhouettes
    { x: -95, z: -80, w: 28, h: 62, d: 26, ry: 0.1 },
    { x: 4, z: -98, w: 30, h: 72, d: 24, ry: -0.05 },
    { x: 92, z: -76, w: 26, h: 58, d: 26, ry: 0.24 },
    { x: 96, z: 68, w: 28, h: 64, d: 26, ry: -0.2 },
    { x: -88, z: 82, w: 30, h: 56, d: 24, ry: 0.18 },
  ];

  buildingSpecs.forEach((b) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, 0, b.z);
    bGroup.rotation.y = b.ry;

    const main = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), buildingMat);
    main.position.y = b.h * 0.5;
    main.castShadow = true;
    main.receiveShadow = true;
    bGroup.add(main);

    // Jagged ruined crown
    const crown = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.62, b.h * 0.18, b.d * 0.72), concreteMat);
    crown.position.set(-b.w * 0.14, b.h + b.h * 0.07, 0);
    crown.rotation.z = 0.08;
    bGroup.add(crown);

    group.add(bGroup);
  });

  // Concrete Jersey Barriers & Streetlight Posts around mid-perimeter
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.3;
    const dist = 36 + (i % 2) * 5;
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;

    const barrier = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.15, 0.85), concreteMat);
    barrier.position.set(bx, 0.575, bz);
    barrier.rotation.y = -ang + Math.PI / 2;
    barrier.castShadow = true;
    barrier.receiveShadow = true;
    group.add(barrier);
    obstacles.push({ x: bx, z: bz, halfW: 1.5, halfD: 1.5, height: 1.2 });

    // Bent streetlight pole every 2nd barrier
    if (i % 2 === 0) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.2, 8), rebarMat);
      pole.position.set(bx + 2.2, 3.0, bz + 1.2);
      pole.rotation.z = (i % 4 === 0 ? 1 : -1) * 0.16;
      pole.castShadow = true;
      group.add(pole);
    }
  }

  // Instanced scattered concrete rubble (140 pieces)
  const rubbleCount = 140;
  const rubbleGeo = new THREE.DodecahedronGeometry(0.45, 0);
  const rubbleMat = new THREE.MeshStandardMaterial({
    color: 0x3b404d,
    roughness: 0.92,
    metalness: 0.05,
  });
  const rubbleInst = new THREE.InstancedMesh(rubbleGeo, rubbleMat, rubbleCount);
  rubbleInst.castShadow = !isSoftwareGl;
  rubbleInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < rubbleCount; i++) {
    const rad = 12 + Math.random() * 48;
    const ang = Math.random() * Math.PI * 2;
    const s = 0.45 + Math.random() * 1.15;
    dummy.position.set(Math.cos(ang) * rad, s * 0.22, Math.sin(ang) * rad);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    dummy.scale.set(s * (0.8 + Math.random() * 0.6), s * 0.55, s * (0.8 + Math.random() * 0.6));
    dummy.updateMatrix();
    rubbleInst.setMatrixAt(i, dummy.matrix);
    const shade = 0.22 + Math.random() * 0.12;
    color.setRGB(shade, shade * 1.03, shade * 1.12);
    rubbleInst.setColorAt(i, color);
  }
  rubbleInst.instanceMatrix.needsUpdate = true;
  if (rubbleInst.instanceColor) rubbleInst.instanceColor.needsUpdate = true;
  rubbleInst.computeBoundingSphere();
  group.add(rubbleInst);

  // Reactive Physics Debris Chunks (affected by explosions, slams & gravity pulls)
  const reactiveDebris: ReactiveDebrisChunk[] = [];
  const chunkGeo = new THREE.DodecahedronGeometry(0.55, 0);
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + 0.15;
    const rad = 8 + (i % 4) * 7.5;
    const mesh = new THREE.Mesh(chunkGeo, concreteMat);
    const sc = 0.6 + (i % 3) * 0.28;
    mesh.scale.set(sc, sc * 0.68, sc * 0.9);
    const baseY = sc * 0.28;
    const pos = new THREE.Vector3(Math.cos(ang) * rad, baseY, Math.sin(ang) * rad);
    mesh.position.copy(pos);
    mesh.rotation.set(i, i * 0.7, 0);
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = true;
    group.add(mesh);
    reactiveDebris.push({
      mesh,
      pos,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      baseY,
    });
  }

  // Atmospheric Dusk Ash / Ember Particles
  const ashCount = 260;
  const ashPositions = new Float32Array(ashCount * 3);
  for (let i = 0; i < ashCount; i++) {
    ashPositions[i * 3] = (Math.random() - 0.5) * 95;
    ashPositions[i * 3 + 1] = 0.4 + Math.random() * 20;
    ashPositions[i * 3 + 2] = (Math.random() - 0.5) * 95;
  }
  const ashGeo = new THREE.BufferGeometry();
  ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPositions, 3));
  const ashMat = new THREE.PointsMaterial({
    size: 0.32,
    map: textures.glowSprite,
    color: 0xffb37a,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ambientParticles = new THREE.Points(ashGeo, ashMat);
  group.add(ambientParticles);

  // Pooled Ground Crack Decals
  const crackPool: GroundCrackEffect[] = [];
  const activeCracks: GroundCrackEffect[] = [];
  const crackMatBase = new THREE.MeshBasicMaterial({
    map: textures.crackDecal,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const spawnGroundCrack = (x: number, z: number, scale: number) => {
    let item = crackPool.pop();
    if (!item) {
      if (activeCracks.length >= 18) {
        item = activeCracks.shift()!;
      } else {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), crackMatBase.clone());
        mesh.rotation.x = -Math.PI / 2;
        group.add(mesh);
        item = { mesh, age: 0, maxAge: 10 };
      }
    }
    item.mesh.position.set(x, 0.035, z);
    item.mesh.rotation.z = Math.random() * Math.PI * 2;
    item.mesh.scale.setScalar(scale);
    item.mesh.visible = true;
    (item.mesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
    item.age = 0;
    item.maxAge = 9.0;
    activeCracks.push(item);
  };

  // Pooled Dynamic Surface Illumination Flashes (Fire / Explosion / Lightning / Positive Energy)
  const flashPool: DynamicLightFlash[] = [];
  for (let i = 0; i < 4; i++) {
    const light = new THREE.PointLight(0xffffff, 0, 18, 1.8);
    scene.add(light);
    flashPool.push({ light, age: 1, maxAge: 1, baseIntensity: 0 });
  }

  const spawnLightFlash = (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    intensity: number,
    distance: number,
    duration = 0.45
  ) => {
    // Pick oldest/finished flash light
    let chosen = flashPool[0];
    for (const f of flashPool) {
      if (f.age >= f.maxAge) {
        chosen = f;
        break;
      }
      if (f.age / f.maxAge > chosen.age / chosen.maxAge) {
        chosen = f;
      }
    }
    chosen.light.color.setHex(colorHex);
    chosen.light.position.set(x, y, z);
    chosen.light.distance = distance;
    chosen.light.intensity = intensity;
    chosen.baseIntensity = intensity;
    chosen.age = 0;
    chosen.maxAge = duration;
  };

  const applyImpulseToDebris = (origin: THREE.Vector3, radius: number, force: number, lift = 5.5) => {
    for (const chunk of reactiveDebris) {
      _tmpVec.subVectors(chunk.pos, origin);
      const dist = _tmpVec.length();
      if (dist < radius && dist > 0.01) {
        const falloff = 1 - dist / radius;
        _tmpVec.y = 0;
        _tmpVec.normalize();
        chunk.vel.addScaledVector(_tmpVec, force * falloff);
        chunk.vel.y += lift * falloff;
        chunk.rotVel.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      }
    }
  };

  const setUltimateAtmosphere = (dimAmount: number) => {
    const t = THREE.MathUtils.clamp(dimAmount, 0, 1);
    (scene.background as THREE.Color).copy(baseBgColor).lerp(ultBgColor, t);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(scene.background as THREE.Color);
      scene.fog.density = THREE.MathUtils.lerp(0.0085, 0.016, t);
    }
    keyLight.intensity = THREE.MathUtils.lerp(2.35, 0.55, t);
    hemiLight.intensity = THREE.MathUtils.lerp(0.95, 0.32, t);
    rimLight.intensity = THREE.MathUtils.lerp(1.05, 1.75, t);
  };

  const update = (dt: number, elapsed: number) => {
    // Drift ash particles slowly
    const posAttr = ashGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < ashCount; i++) {
      let y = posAttr.getY(i) + dt * (0.45 + (i % 5) * 0.12);
      let x = posAttr.getX(i) + Math.sin(elapsed * 0.4 + i) * dt * 0.35;
      if (y > 22) y = 0.5;
      if (x > 48) x = -48;
      if (x < -48) x = 48;
      posAttr.setXY(i, x, y);
    }
    posAttr.needsUpdate = true;

    // Update reactive debris chunks
    for (const chunk of reactiveDebris) {
      if (chunk.vel.lengthSq() > 0.001 || chunk.pos.y > chunk.baseY + 0.01) {
        chunk.vel.y -= 24 * dt;
        chunk.pos.addScaledVector(chunk.vel, dt);
        chunk.mesh.rotation.x += chunk.rotVel.x * dt;
        chunk.mesh.rotation.y += chunk.rotVel.y * dt;
        chunk.mesh.rotation.z += chunk.rotVel.z * dt;
        if (chunk.pos.y <= chunk.baseY) {
          chunk.pos.y = chunk.baseY;
          chunk.vel.y *= -0.25;
          chunk.vel.x *= 0.72;
          chunk.vel.z *= 0.72;
          chunk.rotVel.multiplyScalar(0.6);
          if (Math.abs(chunk.vel.y) < 0.4) chunk.vel.y = 0;
        }
        // Keep inside playable zone
        const rSq = chunk.pos.x * chunk.pos.x + chunk.pos.z * chunk.pos.z;
        if (rSq > 54 * 54) {
          const r = Math.sqrt(rSq);
          chunk.pos.x = (chunk.pos.x / r) * 54;
          chunk.pos.z = (chunk.pos.z / r) * 54;
          chunk.vel.multiplyScalar(-0.4);
        }
        chunk.mesh.position.copy(chunk.pos);
      }
    }

    // Fade crack decals
    for (let i = activeCracks.length - 1; i >= 0; i--) {
      const c = activeCracks[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        c.mesh.visible = false;
        activeCracks.splice(i, 1);
        crackPool.push(c);
      } else if (c.age > c.maxAge * 0.65) {
        const fade = 1 - (c.age - c.maxAge * 0.65) / (c.maxAge * 0.35);
        (c.mesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.9;
      }
    }

    // Decay light flashes
    for (const f of flashPool) {
      if (f.age < f.maxAge) {
        f.age += dt;
        const k = Math.max(0, 1 - f.age / f.maxAge);
        f.light.intensity = f.baseIntensity * k * k;
      } else {
        f.light.intensity = 0;
      }
    }
  };

  const dispose = () => {
    envTex.dispose();
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
  };

  return {
    group,
    obstacles,
    reactiveDebris,
    keyLight,
    hemiLight,
    rimLight,
    ambientParticles,
    playableRadius: 56,
    spawnGroundCrack,
    spawnLightFlash,
    applyImpulseToDebris,
    setUltimateAtmosphere,
    update,
    dispose,
  };
}
