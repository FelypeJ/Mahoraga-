import * as THREE from 'three';
import { ArenaContext } from './arena';
import { ProceduralTextureSet } from './materials';
import { AttackPattern, DamageContribution } from './types';

export interface ActiveProjectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  radius: number;
  damage: number;
  knockback: number;
  slowDuration: number;
  contributions: DamageContribution[];
  pattern: AttackPattern;
  color: number;
  age: number;
  maxAge: number;
  explodeRadius: number;
  homingStrength: number;
  canDeflect: boolean;
  fromPlayer: boolean;
}

export interface GroundHazard {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  delay: number; // >0 means telegraphing before detonation
  duration: number;
  age: number;
  tickTimer: number;
  damage: number;
  knockback: number;
  slowDuration: number;
  liftForce: number;
  pullForce: number;
  contributions: DamageContribution[];
  pattern: AttackPattern;
  color: number;
  isMine: boolean;
  detonated: boolean;
}

export interface IceWallObstacle {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  age: number;
  maxAge: number;
}

export interface SlashEffect {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  expandRate: number;
  startScale: number;
}

export interface ParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
}

export interface BeamEffect {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  length: number;
  width: number;
  age: number;
  maxAge: number;
  tickTimer: number;
  damagePerTick: number;
  contributions: DamageContribution[];
  pattern: AttackPattern;
}

export interface PlayerHitCallbacks {
  onHitPlayer: (
    rawDamage: number,
    contributions: DamageContribution[],
    pattern: AttackPattern,
    knockbackDir: THREE.Vector3,
    knockbackForce: number,
    slowDuration: number,
    liftForce?: number
  ) => boolean; // returns true if projectile was deflected
  onHitNpcArea: (
    center: THREE.Vector3,
    radius: number,
    damage: number,
    knockback: number
  ) => void;
}

const _tmpV = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();

export class CombatVfxManager {
  private scene: THREE.Scene;
  private arena: ArenaContext;
  private textures: ProceduralTextureSet;

  public projectiles: ActiveProjectile[] = [];
  public hazards: GroundHazard[] = [];
  public iceWalls: IceWallObstacle[] = [];
  public slashes: SlashEffect[] = [];
  public particles: ParticleBurst[] = [];
  public beams: BeamEffect[] = [];

  private sphereGeo = new THREE.SphereGeometry(1, 10, 8);
  private coneGeo = new THREE.ConeGeometry(0.28, 1.1, 6);
  private torusGeo = new THREE.TorusGeometry(1, 0.08, 8, 32);
  private ringGeo = new THREE.RingGeometry(0.75, 1, 28);
  private discGeo = new THREE.CircleGeometry(1, 28);
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);

  constructor(scene: THREE.Scene, arena: ArenaContext, textures: ProceduralTextureSet) {
    this.scene = scene;
    this.arena = arena;
    this.textures = textures;
  }

  public clearAll() {
    this.projectiles.forEach((p) => {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    });
    this.hazards.forEach((h) => {
      this.scene.remove(h.mesh);
      (h.mesh.material as THREE.Material).dispose();
    });
    this.iceWalls.forEach((w) => {
      this.scene.remove(w.mesh);
      (w.mesh.material as THREE.Material).dispose();
    });
    this.slashes.forEach((s) => {
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    });
    this.particles.forEach((p) => {
      this.scene.remove(p.points);
      p.points.geometry.dispose();
      (p.points.material as THREE.Material).dispose();
    });
    this.beams.forEach((b) => {
      this.scene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    });
    this.projectiles = [];
    this.hazards = [];
    this.iceWalls = [];
    this.slashes = [];
    this.particles = [];
    this.beams = [];
  }

  public spawnBurst(pos: THREE.Vector3, color: number, count = 18, speed = 8, size = 0.45, maxAge = 0.55) {
    if (this.particles.length > 26) {
      const oldest = this.particles.shift()!;
      this.scene.remove(oldest.points);
      oldest.points.geometry.dispose();
      (oldest.points.material as THREE.Material).dispose();
    }

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.85;
      const spd = speed * (0.4 + Math.random() * 0.8);
      velocities[i * 3] = Math.cos(theta) * Math.sin(phi) * spd;
      velocities[i * 3 + 1] = Math.cos(phi) * spd + 1.5;
      velocities[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * spd;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size,
      map: this.textures.glowSprite,
      color,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.particles.push({ points, velocities, age: 0, maxAge });
  }

  public spawnShockwaveRing(pos: THREE.Vector3, color: number, startScale = 0.8, expandRate = 18, maxAge = 0.45) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(pos.x, Math.max(0.08, pos.y), pos.z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);
    this.slashes.push({ mesh, age: 0, maxAge, expandRate, startScale });
  }

  public spawnSwordArc(pos: THREE.Vector3, yaw: number, pitchRoll: number, color: number, radius = 3.2, maxAge = 0.25) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const geo = new THREE.RingGeometry(radius * 0.55, radius, 20, 1, -Math.PI * 0.45, Math.PI * 0.9);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw + Math.PI / 2;
    mesh.rotation.x = -Math.PI / 2 + pitchRoll;
    this.scene.add(mesh);
    this.slashes.push({ mesh, age: 0, maxAge, expandRate: 3.5, startScale: 1 });
  }

  public spawnProjectile(opts: {
    origin: THREE.Vector3;
    velocity: THREE.Vector3;
    gravity?: number;
    radius: number;
    damage: number;
    knockback?: number;
    slowDuration?: number;
    contributions: DamageContribution[];
    pattern: AttackPattern;
    color: number;
    maxAge?: number;
    explodeRadius?: number;
    homingStrength?: number;
    shape?: 'sphere' | 'shard';
  }) {
    const mat = new THREE.MeshBasicMaterial({
      color: opts.color,
    });
    const mesh = new THREE.Mesh(opts.shape === 'shard' ? this.coneGeo : this.sphereGeo, mat);
    if (opts.shape !== 'shard') {
      mesh.scale.setScalar(opts.radius);
    } else {
      mesh.scale.setScalar(opts.radius * 1.6);
      mesh.rotation.x = Math.PI / 2;
    }
    mesh.position.copy(opts.origin);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos: opts.origin.clone(),
      vel: opts.velocity.clone(),
      gravity: opts.gravity ?? 0,
      radius: opts.radius,
      damage: opts.damage,
      knockback: opts.knockback ?? 6,
      slowDuration: opts.slowDuration ?? 0,
      contributions: opts.contributions,
      pattern: opts.pattern,
      color: opts.color,
      age: 0,
      maxAge: opts.maxAge ?? 3.6,
      explodeRadius: opts.explodeRadius ?? 0,
      homingStrength: opts.homingStrength ?? 0,
      canDeflect: true,
      fromPlayer: false,
    });
  }

  public spawnGroundHazard(opts: {
    pos: THREE.Vector3;
    radius: number;
    delay: number;
    duration: number;
    damage: number;
    knockback?: number;
    slowDuration?: number;
    liftForce?: number;
    pullForce?: number;
    contributions: DamageContribution[];
    pattern: AttackPattern;
    color: number;
    isMine?: boolean;
  }) {
    const mat = new THREE.MeshBasicMaterial({
      color: opts.color,
      transparent: true,
      opacity: opts.isMine ? 0.85 : 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(opts.isMine ? this.torusGeo : this.discGeo, mat);
    mesh.position.set(opts.pos.x, 0.08, opts.pos.z);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(opts.isMine ? 0.55 : opts.radius);
    this.scene.add(mesh);

    this.hazards.push({
      mesh,
      pos: new THREE.Vector3(opts.pos.x, 0, opts.pos.z),
      radius: opts.radius,
      delay: opts.delay,
      duration: opts.duration,
      age: 0,
      tickTimer: 0,
      damage: opts.damage,
      knockback: opts.knockback ?? 8,
      slowDuration: opts.slowDuration ?? 0,
      liftForce: opts.liftForce ?? 0,
      pullForce: opts.pullForce ?? 0,
      contributions: opts.contributions,
      pattern: opts.pattern,
      color: opts.color,
      isMine: !!opts.isMine,
      detonated: false,
    });
  }

  public spawnIceWall(pos: THREE.Vector3, yaw: number) {
    if (this.iceWalls.length >= 4) {
      const old = this.iceWalls.shift()!;
      this.scene.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x67e8f9,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.78,
    });
    const mesh = new THREE.Mesh(this.boxGeo, mat);
    mesh.scale.set(4.8, 3.2, 0.9);
    mesh.position.set(pos.x, 1.6, pos.z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    this.iceWalls.push({
      mesh,
      x: pos.x,
      z: pos.z,
      halfW: 2.2,
      halfD: 1.4,
      age: 0,
      maxAge: 7.5,
    });
  }

  public spawnEnergyBeam(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    length: number,
    width: number,
    color: number,
    damagePerTick: number,
    contributions: DamageContribution[],
    pattern: AttackPattern,
    duration = 1.25
  ) {
    const geo = new THREE.CylinderGeometry(width, width * 1.15, length, 10, 1, true);
    geo.translate(0, length * 0.5, 0);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    _tmpV.copy(origin).add(dir);
    mesh.lookAt(_tmpV);
    this.scene.add(mesh);

    this.beams.push({
      mesh,
      origin: origin.clone(),
      dir: dir.clone().normalize(),
      length,
      width,
      age: 0,
      maxAge: duration,
      tickTimer: 0,
      damagePerTick,
      contributions,
      pattern,
    });
  }

  public update(dt: number, playerPos: THREE.Vector3, callbacks: PlayerHitCallbacks) {
    // 1. Update Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.removeProjectile(i);
        continue;
      }

      if (p.homingStrength > 0 && !p.fromPlayer) {
        _tmpV.set(playerPos.x, playerPos.y + 1.5, playerPos.z).sub(p.pos).normalize();
        const spd = p.vel.length();
        p.vel.lerp(_tmpV.multiplyScalar(spd), Math.min(1, dt * p.homingStrength));
      }

      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);

      if (p.vel.lengthSq() > 0.1) {
        _tmpV.copy(p.pos).add(p.vel);
        p.mesh.lookAt(_tmpV);
      }

      let hit = false;

      // Ground collision
      if (p.pos.y <= 0.15) {
        hit = true;
      }

      // Arena pillar collision
      if (!hit) {
        for (const obs of this.arena.obstacles) {
          if (
            p.pos.y < obs.height &&
            Math.abs(p.pos.x - obs.x) < obs.halfW + p.radius &&
            Math.abs(p.pos.z - obs.z) < obs.halfD + p.radius
          ) {
            hit = true;
            break;
          }
        }
      }

      // Player collision
      if (!hit && !p.fromPlayer) {
        const dx = p.pos.x - playerPos.x;
        const dy = p.pos.y - (playerPos.y + 1.5);
        const dz = p.pos.z - playerPos.z;
        const hitDist = p.radius + 0.95;
        if (dx * dx + dy * dy + dz * dz < hitDist * hitDist) {
          _tmpDir.copy(p.vel).setY(0);
          if (_tmpDir.lengthSq() < 0.01) _tmpDir.set(0, 0, 1);
          else _tmpDir.normalize();

          const deflected = callbacks.onHitPlayer(
            p.damage,
            p.contributions,
            p.pattern,
            _tmpDir,
            p.knockback,
            p.slowDuration
          );
          if (deflected && p.canDeflect) {
            p.fromPlayer = true;
            p.canDeflect = false;
            p.vel.negate().multiplyScalar(1.45);
            p.color = 0xfacc15;
            (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
            this.spawnSwordArc(p.pos, Math.atan2(p.vel.x, p.vel.z), 0.3, 0xfacc15, 2.0, 0.2);
            continue;
          }
          hit = true;
        }
      }

      // Reflected projectile hitting NPCs
      if (p.fromPlayer) {
        callbacks.onHitNpcArea(p.pos, p.radius + 1.2, p.damage * 1.4, 8);
      }

      if (hit) {
        if (p.explodeRadius > 0) {
          this.spawnBurst(p.pos, p.color, 22, 11, 0.6, 0.55);
          this.spawnShockwaveRing(p.pos, p.color, 0.6, p.explodeRadius * 4.5, 0.38);
          this.arena.spawnLightFlash(p.pos.x, Math.max(1, p.pos.y), p.pos.z, p.color, 6, 18, 0.45);
          this.arena.applyImpulseToDebris(p.pos, p.explodeRadius * 1.8, 12, 6);

          if (!p.fromPlayer) {
            const distToPlayer = _tmpV.set(playerPos.x - p.pos.x, 0, playerPos.z - p.pos.z).length();
            if (distToPlayer < p.explodeRadius + 0.9) {
              _tmpDir.set(playerPos.x - p.pos.x, 0, playerPos.z - p.pos.z).normalize();
              callbacks.onHitPlayer(p.damage * 0.75, p.contributions, p.pattern, _tmpDir, p.knockback, p.slowDuration);
            }
          } else {
            callbacks.onHitNpcArea(p.pos, p.explodeRadius, p.damage * 1.6, 10);
          }
        } else {
          this.spawnBurst(p.pos, p.color, 10, 6, 0.35, 0.35);
          this.arena.spawnLightFlash(p.pos.x, Math.max(0.8, p.pos.y), p.pos.z, p.color, 3, 12, 0.25);
        }
        this.removeProjectile(i);
      }
    }

    // 2. Update Ground Hazards & Landmines
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.age += dt;
      const dx = playerPos.x - h.pos.x;
      const dz = playerPos.z - h.pos.z;
      const distSq = dx * dx + dz * dz;

      if (h.isMine && !h.detonated) {
        // Proximity landmine triggers when player gets close or fuse expires
        (h.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(h.age * 12) * 0.35;
        if (distSq < (h.radius * 0.72) ** 2 || h.age >= h.delay) {
          h.detonated = true;
          this.spawnBurst(h.pos, h.color, 26, 12, 0.65, 0.6);
          this.spawnShockwaveRing(h.pos, h.color, 0.8, h.radius * 5, 0.42);
          this.arena.spawnGroundCrack(h.pos.x, h.pos.z, h.radius * 1.1);
          this.arena.spawnLightFlash(h.pos.x, 1.4, h.pos.z, h.color, 7, 20, 0.5);
          this.arena.applyImpulseToDebris(h.pos, h.radius * 2.2, 14, 7);
          if (distSq < (h.radius + 0.8) ** 2) {
            _tmpDir.set(dx, 0, dz);
            if (_tmpDir.lengthSq() < 0.01) _tmpDir.set(0, 0, 1);
            else _tmpDir.normalize();
            callbacks.onHitPlayer(h.damage, h.contributions, h.pattern, _tmpDir, h.knockback, h.slowDuration, h.liftForce);
          }
          this.removeHazard(i);
        }
        continue;
      }

      if (!h.detonated) {
        // Telegraphing phase
        const mat = h.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.22 + (h.age / Math.max(0.01, h.delay)) * 0.45;
        if (h.age >= h.delay) {
          h.detonated = true;
          h.age = 0;
          if (h.duration <= 0.1) {
            // Instant burst hazard (ground fire eruption / gravity crush / blast trap)
            this.spawnBurst(h.pos, h.color, 24, 11, 0.6, 0.55);
            this.spawnShockwaveRing(h.pos, h.color, 0.8, h.radius * 4.5, 0.4);
            this.arena.spawnGroundCrack(h.pos.x, h.pos.z, h.radius * 0.9);
            this.arena.spawnLightFlash(h.pos.x, 1.5, h.pos.z, h.color, 6.5, 18, 0.45);
            this.arena.applyImpulseToDebris(h.pos, h.radius * 2, 12, 6);
            if (distSq < (h.radius + 0.8) ** 2) {
              _tmpDir.set(dx, 0, dz);
              if (_tmpDir.lengthSq() < 0.01) _tmpDir.set(0, 0, 1);
              else _tmpDir.normalize();
              callbacks.onHitPlayer(
                h.damage,
                h.contributions,
                h.pattern,
                _tmpDir,
                h.knockback,
                h.slowDuration,
                h.liftForce
              );
            }
            this.removeHazard(i);
            continue;
          }
        }
      } else {
        // Persistent active zone (frost ground / toxic cloud / gravity field)
        h.tickTimer -= dt;
        if (h.pullForce !== 0 && distSq < (h.radius * 1.4) ** 2) {
          // Pull or push player toward center
          _tmpDir.set(h.pos.x - playerPos.x, 0, h.pos.z - playerPos.z).normalize();
          playerPos.addScaledVector(_tmpDir, h.pullForce * dt);
        }
        if (h.tickTimer <= 0 && distSq < (h.radius + 0.7) ** 2) {
          h.tickTimer = 0.48;
          _tmpDir.set(dx, 0, dz);
          if (_tmpDir.lengthSq() < 0.01) _tmpDir.set(0, 0, 1);
          else _tmpDir.normalize();
          callbacks.onHitPlayer(h.damage, h.contributions, h.pattern, _tmpDir, h.knockback * 0.3, h.slowDuration, h.liftForce);
        }
        if (h.age >= h.duration) {
          this.removeHazard(i);
        }
      }
    }

    // 3. Update Ice Walls
    for (let i = this.iceWalls.length - 1; i >= 0; i--) {
      const w = this.iceWalls[i];
      w.age += dt;
      if (w.age >= w.maxAge) {
        this.spawnBurst(w.mesh.position, 0x67e8f9, 14, 5, 0.4, 0.4);
        this.scene.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        this.iceWalls.splice(i, 1);
      }
    }

    // 4. Update Energy Beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.age += dt;
      b.tickTimer -= dt;
      const mat = b.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.75 * (1 - b.age / b.maxAge);

      if (b.tickTimer <= 0) {
        b.tickTimer = 0.24;
        // Distance from player to beam line segment
        _tmpV.set(playerPos.x, playerPos.y + 1.4, playerPos.z).sub(b.origin);
        const proj = THREE.MathUtils.clamp(_tmpV.dot(b.dir), 0, b.length);
        _tmpDir.copy(b.origin).addScaledVector(b.dir, proj);
        const dist = _tmpDir.distanceTo(_tmpV.set(playerPos.x, playerPos.y + 1.4, playerPos.z));
        if (dist < b.width + 1.0) {
          callbacks.onHitPlayer(
            b.damagePerTick,
            b.contributions,
            b.pattern,
            b.dir,
            4.5,
            0
          );
        }
      }
      if (b.age >= b.maxAge) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        mat.dispose();
        this.beams.splice(i, 1);
      }
    }

    // 5. Update Slash Ribbons & Shockwaves
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;
      const progress = s.age / s.maxAge;
      s.mesh.scale.setScalar(s.startScale + s.expandRate * s.age);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - progress));
      if (s.age >= s.maxAge) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        if (s.mesh.geometry !== this.ringGeo) {
          s.mesh.geometry.dispose();
        }
        this.slashes.splice(i, 1);
      }
    }

    // 6. Update Particle Bursts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      const posAttr = p.points.geometry.attributes.position as THREE.BufferAttribute;
      const count = posAttr.count;
      for (let j = 0; j < count; j++) {
        p.velocities[j * 3 + 1] -= 12 * dt;
        posAttr.setXYZ(
          j,
          posAttr.getX(j) + p.velocities[j * 3] * dt,
          Math.max(0.05, posAttr.getY(j) + p.velocities[j * 3 + 1] * dt),
          posAttr.getZ(j) + p.velocities[j * 3 + 2] * dt
        );
      }
      posAttr.needsUpdate = true;
      (p.points.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - p.age / p.maxAge);
      if (p.age >= p.maxAge) {
        this.scene.remove(p.points);
        p.points.geometry.dispose();
        (p.points.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  private removeProjectile(idx: number) {
    const p = this.projectiles[idx];
    this.scene.remove(p.mesh);
    (p.mesh.material as THREE.Material).dispose();
    this.projectiles.splice(idx, 1);
  }

  private removeHazard(idx: number) {
    const h = this.hazards[idx];
    this.scene.remove(h.mesh);
    (h.mesh.material as THREE.Material).dispose();
    this.hazards.splice(idx, 1);
  }
}
