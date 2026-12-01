import * as THREE from 'three';
import { ArenaContext } from './arena';
import { soundEngine } from './audio';
import { ProceduralTextureSet } from './materials';
import { createNpcRig, NpcRig } from './npcRigs';
import {
  AttackPattern,
  DIFFICULTY_CONFIGS,
  DamageContribution,
  Difficulty,
  NPC_ARCHETYPES,
  NpcArchetype,
  NpcSummary,
} from './types';
import { CombatVfxManager, PlayerHitCallbacks } from './vfxSystem';

export interface NpcEntity {
  id: string;
  archetype: NpcArchetype;
  name: string;
  role: string;
  color: string;
  hp: number;
  maxHp: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  facingYaw: number;
  baseSpeed: number;
  aiState: 'pursue' | 'strafe' | 'retreat' | 'windup' | 'attack' | 'hit' | 'dead';
  stateTimer: number;
  attackCooldown: number;
  secondaryCooldown: number;
  queuedSkill: number;
  windupDuration: number;
  hitFlash: number;
  frozenTimer: number;
  deathProgress: number;
  strafeSign: number;
  rig: NpcRig;
}

const _toPlayer = new THREE.Vector3();
const _strafeDir = new THREE.Vector3();
const _sep = new THREE.Vector3();
const _spawnPos = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();

export class NpcDirector {
  private scene: THREE.Scene;
  private arena: ArenaContext;
  private textures: ProceduralTextureSet;
  private vfx: CombatVfxManager;
  public npcs: NpcEntity[] = [];
  private difficulty: Difficulty = 'normal';
  private nextId = 1;
  private squadSynergyTimer = 0;

  constructor(scene: THREE.Scene, arena: ArenaContext, textures: ProceduralTextureSet, vfx: CombatVfxManager) {
    this.scene = scene;
    this.arena = arena;
    this.textures = textures;
    this.vfx = vfx;
  }

  public setDifficulty(diff: Difficulty) {
    this.difficulty = diff;
  }

  public getDifficulty(): Difficulty {
    return this.difficulty;
  }

  public spawnNpc(archetype: NpcArchetype, aroundPos?: THREE.Vector3): NpcEntity {
    const meta = NPC_ARCHETYPES.find((a) => a.id === archetype)!;
    const diff = DIFFICULTY_CONFIGS[this.difficulty];
    const rig = createNpcRig(archetype, this.textures);

    // Pick clean perimeter spawn angle away from immediate center overlap
    const angle = Math.random() * Math.PI * 2;
    const dist = 16 + Math.random() * 14;
    const cx = aroundPos ? aroundPos.x : 0;
    const cz = aroundPos ? aroundPos.z : 0;
    const sx = THREE.MathUtils.clamp(cx + Math.cos(angle) * dist, -44, 44);
    const sz = THREE.MathUtils.clamp(cz + Math.sin(angle) * dist, -44, 44);

    const pos = new THREE.Vector3(sx, 0, sz);
    rig.root.position.copy(pos);
    this.scene.add(rig.root);

    const maxHp = Math.round(meta.baseHp * diff.hpMult);
    const entity: NpcEntity = {
      id: `npc-${this.nextId++}`,
      archetype,
      name: meta.name,
      role: meta.role,
      color: meta.color,
      hp: maxHp,
      maxHp,
      pos,
      vel: new THREE.Vector3(),
      facingYaw: Math.atan2(-sx, -sz),
      baseSpeed: meta.moveSpeed * diff.speedMult,
      aiState: 'pursue',
      stateTimer: 0.4,
      attackCooldown: 0.8 + Math.random() * 1.1,
      secondaryCooldown: 2.2 + Math.random() * 1.5,
      queuedSkill: 0,
      windupDuration: 0.55,
      hitFlash: 0,
      frozenTimer: 0,
      deathProgress: 0,
      strafeSign: Math.random() < 0.5 ? 1 : -1,
      rig,
    };

    this.vfx.spawnShockwaveRing(pos, parseInt(meta.color.replace('#', ''), 16), 0.5, 9, 0.35);
    this.npcs.push(entity);
    return entity;
  }

  public clearAll() {
    for (const n of this.npcs) {
      this.scene.remove(n.rig.root);
    }
    this.npcs = [];
  }

  public damageNpc(
    npc: NpcEntity,
    amount: number,
    knockbackDir: THREE.Vector3,
    knockbackForce: number,
    positiveEnergyHit: boolean
  ): boolean {
    if (npc.aiState === 'dead') return false;
    npc.hp = Math.max(0, npc.hp - amount);
    npc.hitFlash = 1.0;
    npc.vel.addScaledVector(knockbackDir, knockbackForce);
    this.vfx.spawnBurst(
      npc.pos.clone().setY(1.35),
      positiveEnergyHit ? 0xfef08a : 0xffffff,
      positiveEnergyHit ? 16 : 9,
      7,
      0.42,
      0.38
    );

    if (npc.hp <= 0) {
      npc.aiState = 'dead';
      npc.deathProgress = 0.001;
      this.vfx.spawnShockwaveRing(npc.pos, parseInt(npc.color.replace('#', ''), 16), 0.4, 8, 0.4);
      return true;
    }

    if (knockbackForce >= 7 && npc.aiState !== 'windup') {
      npc.aiState = 'hit';
      npc.stateTimer = 0.24;
    }
    return false;
  }

  public getSummaries(playerPos: THREE.Vector3): NpcSummary[] {
    return this.npcs
      .filter((n) => n.aiState !== 'dead')
      .map((n) => ({
        id: n.id,
        archetype: n.archetype,
        name: n.name,
        role: n.role,
        hp: Math.ceil(n.hp),
        maxHp: n.maxHp,
        aiState: n.aiState,
        color: n.color,
        distance: n.pos.distanceTo(playerPos),
      }));
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    callbacks: PlayerHitCallbacks
  ) {
    const diff = DIFFICULTY_CONFIGS[this.difficulty];
    this.squadSynergyTimer += dt;

    // Squad synergy: if a Gravity Controller and Bruiser/Demolitionist are active together, synchronize setup
    const hasGravity = this.npcs.some((n) => n.aiState !== 'dead' && n.archetype === 'gravity');

    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const npc = this.npcs[i];
      npc.hitFlash = Math.max(0, npc.hitFlash - dt * 4.5);
      npc.frozenTimer = Math.max(0, npc.frozenTimer - dt);

      if (npc.aiState === 'dead') {
        npc.deathProgress += dt * 1.1;
        npc.rig.animate('dead', elapsed, 0, 0, 0, 0, Math.min(1, npc.deathProgress), dt);
        if (npc.deathProgress >= 1.15) {
          this.scene.remove(npc.rig.root);
          this.npcs.splice(i, 1);
        }
        continue;
      }

      npc.attackCooldown = Math.max(0, npc.attackCooldown - dt);
      npc.secondaryCooldown = Math.max(0, npc.secondaryCooldown - dt);

      _toPlayer.subVectors(playerPos, npc.pos);
      _toPlayer.y = 0;
      const dist = Math.max(0.01, _toPlayer.length());
      _toPlayer.divideScalar(dist);

      const targetYaw = Math.atan2(_toPlayer.x, _toPlayer.z);
      let yawDiff = targetYaw - npc.facingYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      npc.facingYaw += yawDiff * Math.min(1, dt * 8);
      npc.rig.root.rotation.y = npc.facingYaw;

      const preferredRange = this.getPreferredRange(npc.archetype);

      if (npc.aiState === 'hit') {
        npc.stateTimer -= dt;
        if (npc.stateTimer <= 0) npc.aiState = 'pursue';
      } else if (npc.aiState === 'windup') {
        npc.stateTimer -= dt;
        const phase = 1 - Math.max(0, npc.stateTimer / npc.windupDuration);
        if (npc.stateTimer <= 0) {
          npc.aiState = 'attack';
          npc.stateTimer = 0.28;
          this.executeArchetypeSkill(npc, playerPos, playerYaw, diff.damageMult, callbacks);
          npc.attackCooldown = (1.45 + Math.random() * 0.9) * diff.cooldownMult;
        }
        npc.rig.animate('windup', elapsed, 0, phase, npc.hitFlash, npc.frozenTimer > 0 ? 1 : 0, 0, dt);
      } else if (npc.aiState === 'attack') {
        npc.stateTimer -= dt;
        if (npc.stateTimer <= 0) {
          npc.aiState = dist < preferredRange.min ? 'retreat' : 'strafe';
          npc.stateTimer = 0.65 + Math.random() * 0.5;
        }
        npc.rig.animate('attack', elapsed, 0, 1 - npc.stateTimer / 0.28, npc.hitFlash, 0, 0, dt);
      } else {
        // Movement & Tactical Decision Making
        const moveVec = new THREE.Vector3();
        if (dist > preferredRange.max) {
          npc.aiState = 'pursue';
          moveVec.copy(_toPlayer);
        } else if (dist < preferredRange.min && preferredRange.min > 2.5) {
          npc.aiState = 'retreat';
          moveVec.copy(_toPlayer).negate();
        } else {
          npc.aiState = 'strafe';
          _strafeDir.set(-_toPlayer.z * npc.strafeSign, 0, _toPlayer.x * npc.strafeSign);
          moveVec.copy(_strafeDir);
          if (npc.archetype === 'assassin') {
            // Assassin weaves aggressively inward while flanking
            moveVec.addScaledVector(_toPlayer, 0.55).normalize();
          }
        }

        // Separation from other NPCs so squads fan out tactically
        for (const other of this.npcs) {
          if (other === npc || other.aiState === 'dead') continue;
          _sep.subVectors(npc.pos, other.pos).setY(0);
          const dSq = _sep.lengthSq();
          if (dSq < 9.0 && dSq > 0.001) {
            moveVec.addScaledVector(_sep.normalize(), 0.9);
          }
        }
        if (moveVec.lengthSq() > 0.01) moveVec.normalize();

        const effSpeed = npc.baseSpeed * (npc.aiState === 'retreat' ? 0.85 : 1.0);
        npc.pos.addScaledVector(moveVec, effSpeed * dt);

        // Initiate attack if in range and ready
        const canAttack = npc.attackCooldown <= 0 && dist <= preferredRange.attackMax;
        if (canAttack && Math.random() < diff.aggression) {
          npc.aiState = 'windup';
          npc.queuedSkill = this.chooseSkill(npc, dist, hasGravity);
          npc.windupDuration = npc.archetype === 'assassin' || npc.archetype === 'electro' ? 0.34 : 0.54;
          npc.stateTimer = npc.windupDuration;
          // Brief telegraph flash
          this.vfx.spawnBurst(npc.pos.clone().setY(1.6), parseInt(npc.color.replace('#', ''), 16), 5, 3, 0.35, 0.25);
        }

        npc.rig.animate(npc.aiState, elapsed, effSpeed, 0, npc.hitFlash, npc.frozenTimer > 0 ? 1 : 0, 0, dt);
      }

      // Apply knockback velocity & damping
      npc.pos.addScaledVector(npc.vel, dt);
      npc.vel.multiplyScalar(Math.exp(-8 * dt));

      // Resolve arena boundary & obstacle collisions
      this.resolveCollisions(npc.pos, 0.8);
      npc.rig.root.position.copy(npc.pos);
    }
  }

  private getPreferredRange(archetype: NpcArchetype): { min: number; max: number; attackMax: number } {
    switch (archetype) {
      case 'bruiser':
        return { min: 1.8, max: 3.4, attackMax: 9.5 };
      case 'assassin':
        return { min: 1.6, max: 4.5, attackMax: 11.5 };
      case 'electro':
        return { min: 4.0, max: 11.0, attackMax: 17.0 };
      case 'pyro':
        return { min: 7.5, max: 14.5, attackMax: 22.0 };
      case 'ice':
        return { min: 8.0, max: 15.0, attackMax: 22.0 };
      case 'gravity':
        return { min: 9.0, max: 16.5, attackMax: 24.0 };
      case 'energy':
        return { min: 11.5, max: 21.0, attackMax: 29.0 };
      case 'demolitionist':
        return { min: 10.5, max: 19.5, attackMax: 27.0 };
    }
  }

  private chooseSkill(npc: NpcEntity, dist: number, _hasGravity: boolean): number {
    if (npc.secondaryCooldown <= 0) {
      npc.secondaryCooldown = 3.8 + Math.random() * 2.0;
      return Math.random() < 0.5 ? 2 : 3;
    }
    return dist < 6.5 ? 1 : 0;
  }

  private executeArchetypeSkill(
    npc: NpcEntity,
    playerPos: THREE.Vector3,
    playerYaw: number,
    dmgMult: number,
    callbacks: PlayerHitCallbacks
  ) {
    const origin = npc.pos.clone().setY(1.55);
    const toTarget = _tmpDir.set(playerPos.x - npc.pos.x, 0, playerPos.z - npc.pos.z);
    const dist = Math.max(0.1, toTarget.length());
    toTarget.divideScalar(dist);

    const skill = npc.queuedSkill;

    // 1. PYROKINETIC FIGHTER
    if (npc.archetype === 'pyro') {
      soundEngine.playElementalAttack('fire');
      if (skill === 0 || skill === 1) {
        // Fireball / Triple fire projectiles
        const count = skill === 1 ? 3 : 1;
        for (let c = 0; c < count; c++) {
          const spread = count === 1 ? 0 : (c - 1) * 0.22;
          const dir = toTarget.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
          this.vfx.spawnProjectile({
            origin: origin.clone().addScaledVector(dir, 0.8),
            velocity: dir.multiplyScalar(21),
            radius: count === 1 ? 0.55 : 0.36,
            damage: (count === 1 ? 24 : 15) * dmgMult,
            contributions: [
              { category: 'fire', weight: 1.0 },
              { category: 'projectiles', weight: 0.65 },
            ],
            pattern: 'projectile_barrage',
            color: 0xf97316,
            explodeRadius: count === 1 ? 2.6 : 1.2,
          });
        }
      } else if (skill === 2) {
        // Ground Fire Eruption under player
        this.vfx.spawnGroundHazard({
          pos: playerPos.clone(),
          radius: 4.2,
          delay: 0.72,
          duration: 0,
          damage: 30 * dmgMult,
          knockback: 9,
          contributions: [
            { category: 'fire', weight: 1.0 },
            { category: 'explosions', weight: 0.7 },
          ],
          pattern: 'area_blast_spam',
          color: 0xf97316,
        });
      } else {
        // Flame Wave cone burst
        this.vfx.spawnShockwaveRing(npc.pos, 0xf97316, 1.0, 22, 0.45);
        if (dist < 10.5) {
          callbacks.onHitPlayer(
            26 * dmgMult,
            [
              { category: 'fire', weight: 1.0 },
              { category: 'energy', weight: 0.4 },
            ],
            'area_blast_spam',
            toTarget,
            10,
            0
          );
        }
      }
      return;
    }

    // 2. ELECTRICITY USER
    if (npc.archetype === 'electro') {
      soundEngine.playElementalAttack('electric');
      if (skill === 2) {
        // Short-distance Electric Blink Dash + Shock Strike
        npc.pos.addScaledVector(toTarget, Math.min(dist - 2.0, 8.5));
        this.vfx.spawnBurst(npc.pos.clone().setY(1.2), 0x38bdf8, 16, 10, 0.45, 0.4);
        if (npc.pos.distanceTo(playerPos) < 4.5) {
          callbacks.onHitPlayer(
            24 * dmgMult,
            [
              { category: 'electricity', weight: 1.0 },
              { category: 'physical', weight: 0.6 },
            ],
            'close_range_rush',
            toTarget,
            9,
            0
          );
        }
      } else if (skill === 3) {
        // Electrical Area Shock Nova
        this.vfx.spawnShockwaveRing(npc.pos, 0x38bdf8, 0.8, 24, 0.38);
        this.arena.spawnLightFlash(npc.pos.x, 1.6, npc.pos.z, 0x38bdf8, 6, 18, 0.35);
        if (dist < 8.5) {
          callbacks.onHitPlayer(
            25 * dmgMult,
            [
              { category: 'electricity', weight: 1.0 },
              { category: 'explosions', weight: 0.5 },
            ],
            'area_blast_spam',
            toTarget,
            11,
            0
          );
        }
      } else {
        // Rapid Lightning Bolts / Electric Projectiles
        for (let b = 0; b < 2; b++) {
          const dir = toTarget.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (b - 0.5) * 0.18);
          this.vfx.spawnProjectile({
            origin: origin.clone(),
            velocity: dir.multiplyScalar(28),
            radius: 0.34,
            damage: 16 * dmgMult,
            contributions: [
              { category: 'electricity', weight: 1.0 },
              { category: 'projectiles', weight: 0.6 },
            ],
            pattern: 'projectile_barrage',
            color: 0x38bdf8,
            homingStrength: 1.4,
          });
        }
      }
      return;
    }

    // 3. ICE WARRIOR
    if (npc.archetype === 'ice') {
      soundEngine.playElementalAttack('ice');
      if (skill === 2) {
        // Spawn tactical Ice Wall between warrior and Mahoraga
        _spawnPos.copy(npc.pos).addScaledVector(toTarget, Math.min(4.2, dist * 0.5));
        this.vfx.spawnIceWall(_spawnPos, npc.facingYaw);
      } else if (skill === 3) {
        // Ground Freezing Zone (slows Mahoraga until Ice adapted!)
        this.vfx.spawnGroundHazard({
          pos: playerPos.clone(),
          radius: 5.5,
          delay: 0.55,
          duration: 4.5,
          damage: 10 * dmgMult,
          knockback: 2,
          slowDuration: 2.2,
          contributions: [{ category: 'ice', weight: 1.0 }],
          pattern: 'area_blast_spam',
          color: 0x67e8f9,
        });
      } else {
        // Ice Spikes & Freezing Projectiles
        for (let s = -1; s <= 1; s++) {
          const dir = toTarget.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), s * 0.2);
          this.vfx.spawnProjectile({
            origin: origin.clone(),
            velocity: dir.multiplyScalar(22),
            radius: 0.36,
            damage: 14 * dmgMult,
            slowDuration: 1.5,
            contributions: [
              { category: 'ice', weight: 1.0 },
              { category: 'cutting', weight: 0.45 },
              { category: 'projectiles', weight: 0.6 },
            ],
            pattern: 'projectile_barrage',
            color: 0xa5f3fc,
            shape: 'shard',
          });
        }
      }
      return;
    }

    // 4. PHYSICAL BRUISER
    if (npc.archetype === 'bruiser') {
      soundEngine.playHitImpact(skill >= 2);
      if (skill === 2) {
        // Bull-Charge lunge
        npc.vel.addScaledVector(toTarget, 24);
        this.vfx.spawnBurst(npc.pos.clone().setY(0.8), 0xf59e0b, 12, 8, 0.45, 0.35);
        if (dist < 6.8) {
          callbacks.onHitPlayer(
            28 * dmgMult,
            [{ category: 'physical', weight: 1.0 }],
            'close_range_rush',
            toTarget,
            15,
            0
          );
        }
      } else if (skill === 3) {
        // Heavy Ground Slam
        this.vfx.spawnShockwaveRing(npc.pos, 0xf59e0b, 0.9, 20, 0.45);
        this.arena.spawnGroundCrack(npc.pos.x, npc.pos.z, 5.2);
        this.arena.applyImpulseToDebris(npc.pos, 10, 11, 5.5);
        if (dist < 6.5) {
          callbacks.onHitPlayer(
            32 * dmgMult,
            [
              { category: 'physical', weight: 1.0 },
              { category: 'explosions', weight: 0.5 },
            ],
            'area_blast_spam',
            toTarget,
            14,
            0
          );
        }
      } else {
        // Heavy Punch / Sweeping Kick
        if (dist < 4.5) {
          callbacks.onHitPlayer(
            22 * dmgMult,
            [{ category: 'physical', weight: 1.0 }],
            'close_range_rush',
            toTarget,
            11,
            0
          );
          this.vfx.spawnBurst(playerPos.clone().setY(1.4), 0xfbbf24, 10, 7, 0.4, 0.3);
        }
      }
      return;
    }

    // 5. ENERGY MAGE
    if (npc.archetype === 'energy') {
      soundEngine.playElementalAttack('energy');
      if (skill === 2) {
        // Continuous Energy Beam
        this.vfx.spawnEnergyBeam(
          origin.clone(),
          toTarget.clone(),
          26,
          0.65,
          0xc084fc,
          12 * dmgMult,
          [{ category: 'energy', weight: 1.0 }],
          'sustained_energy',
          1.25
        );
      } else if (skill === 3) {
        // Delayed Energy Explosion under player
        this.vfx.spawnGroundHazard({
          pos: playerPos.clone(),
          radius: 4.6,
          delay: 0.78,
          duration: 0,
          damage: 28 * dmgMult,
          knockback: 10,
          contributions: [
            { category: 'energy', weight: 1.0 },
            { category: 'explosions', weight: 0.75 },
          ],
          pattern: 'sustained_energy',
          color: 0xa855f7,
        });
      } else {
        // Charged Energy Sphere + Multi-Orb Volley
        this.vfx.spawnProjectile({
          origin: origin.clone(),
          velocity: toTarget.clone().multiplyScalar(17),
          radius: 0.68,
          damage: 24 * dmgMult,
          contributions: [
            { category: 'energy', weight: 1.0 },
            { category: 'projectiles', weight: 0.7 },
          ],
          pattern: 'sustained_energy',
          color: 0xc084fc,
          explodeRadius: 2.8,
          homingStrength: 2.2,
        });
      }
      return;
    }

    // 6. GRAVITY CONTROLLER
    if (npc.archetype === 'gravity') {
      soundEngine.playElementalAttack('gravity');
      if (skill === 0 || skill === 2) {
        // Gravity Pull (drags Mahoraga inward & sets up allies!)
        this.vfx.spawnShockwaveRing(playerPos, 0x818cf8, 4.5, -9, 0.4);
        this.arena.applyImpulseToDebris(playerPos, 12, -8, 6.5);
        const pullDir = toTarget.clone().negate(); // Toward Gravity Controller
        callbacks.onHitPlayer(
          16 * dmgMult,
          [{ category: 'gravity', weight: 1.0 }],
          'sustained_energy',
          pullDir,
          16,
          0,
          skill === 2 ? 9.5 : 2.5
        );
      } else if (skill === 1) {
        // Gravity Repulsion Push
        this.vfx.spawnShockwaveRing(npc.pos, 0x818cf8, 0.8, 22, 0.4);
        if (dist < 13) {
          callbacks.onHitPlayer(
            18 * dmgMult,
            [
              { category: 'gravity', weight: 1.0 },
              { category: 'physical', weight: 0.4 },
            ],
            'sustained_energy',
            toTarget,
            19,
            0,
            4.5
          );
        }
      } else {
        // Gravitational Crush Hazard
        this.vfx.spawnGroundHazard({
          pos: playerPos.clone(),
          radius: 4.8,
          delay: 0.7,
          duration: 0,
          damage: 30 * dmgMult,
          knockback: 4,
          slowDuration: 1.4,
          contributions: [
            { category: 'gravity', weight: 1.0 },
            { category: 'explosions', weight: 0.5 },
          ],
          pattern: 'sustained_energy',
          color: 0x6366f1,
        });
      }
      return;
    }

    // 7. SHADOW ASSASSIN
    if (npc.archetype === 'assassin') {
      if (skill === 2) {
        // Backstab Flank Blink behind Mahoraga + Rapid Multi-Slash
        soundEngine.playSwordSlash(false, false);
        const backX = playerPos.x - Math.sin(playerYaw) * 2.8;
        const backZ = playerPos.z - Math.cos(playerYaw) * 2.8;
        npc.pos.set(
          THREE.MathUtils.clamp(backX, -48, 48),
          0,
          THREE.MathUtils.clamp(backZ, -48, 48)
        );
        this.vfx.spawnSwordArc(playerPos.clone().setY(1.5), npc.facingYaw, 0.4, 0xfb7185, 2.4, 0.25);
        callbacks.onHitPlayer(
          22 * dmgMult,
          [
            { category: 'cutting', weight: 1.0 },
            { category: 'physical', weight: 0.5 },
          ],
          'close_range_rush',
          toTarget,
          6,
          0
        );
      } else if (skill === 3) {
        // Venom-Tipped Kunai Volley (Tests Poison + Cutting + Projectiles!)
        soundEngine.playElementalAttack('poison');
        for (let k = -1; k <= 1; k++) {
          const dir = toTarget.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), k * 0.16);
          this.vfx.spawnProjectile({
            origin: origin.clone(),
            velocity: dir.multiplyScalar(27),
            radius: 0.28,
            damage: 13 * dmgMult,
            contributions: [
              { category: 'poison', weight: 1.0 },
              { category: 'cutting', weight: 0.75 },
              { category: 'projectiles', weight: 0.7 },
            ],
            pattern: 'projectile_barrage',
            color: 0x4ade80,
            shape: 'shard',
          });
        }
      } else {
        // High-Speed Dash Slash
        soundEngine.playSwordSlash(false, false);
        npc.vel.addScaledVector(toTarget, 22);
        if (dist < 5.5) {
          this.vfx.spawnSwordArc(playerPos.clone().setY(1.4), npc.facingYaw, -0.35, 0xfb7185, 2.2, 0.22);
          callbacks.onHitPlayer(
            18 * dmgMult,
            [
              { category: 'cutting', weight: 1.0 },
              { category: 'physical', weight: 0.5 },
            ],
            'close_range_rush',
            toTarget,
            6,
            0
          );
        }
      }
      return;
    }

    // 8. EXPLOSIVE DEMOLITIONIST
    if (npc.archetype === 'demolitionist') {
      if (skill === 2) {
        // Proximity Landmines
        soundEngine.playElementalAttack('explosion');
        for (let m = -1; m <= 1; m += 2) {
          const offset = new THREE.Vector3(playerPos.x + m * 2.6, 0, playerPos.z + (Math.random() - 0.5) * 3);
          this.vfx.spawnGroundHazard({
            pos: offset,
            radius: 3.4,
            delay: 5.5,
            duration: 0,
            damage: 28 * dmgMult,
            knockback: 14,
            contributions: [
              { category: 'explosions', weight: 1.0 },
              { category: 'fire', weight: 0.5 },
            ],
            pattern: 'area_blast_spam',
            color: 0xef4444,
            isMine: true,
          });
        }
      } else if (skill === 3) {
        // Delayed Toxic Blast Cluster Trap (Tests Explosions + Poison!)
        soundEngine.playElementalAttack('poison');
        this.vfx.spawnGroundHazard({
          pos: playerPos.clone(),
          radius: 4.8,
          delay: 0.75,
          duration: 4.0,
          damage: 14 * dmgMult,
          knockback: 9,
          contributions: [
            { category: 'explosions', weight: 0.85 },
            { category: 'poison', weight: 1.0 },
          ],
          pattern: 'area_blast_spam',
          color: 0x4ade80,
        });
      } else {
        // Arcing Mortar Explosive Shell
        soundEngine.playElementalAttack('explosion');
        const flightTime = 0.78;
        const vx = (playerPos.x - origin.x) / flightTime;
        const vz = (playerPos.z - origin.z) / flightTime;
        const vy = 0.5 * 18 * flightTime - origin.y / flightTime;
        this.vfx.spawnProjectile({
          origin: origin.clone(),
          velocity: new THREE.Vector3(vx, vy, vz),
          gravity: 18,
          radius: 0.45,
          damage: 27 * dmgMult,
          knockback: 14,
          contributions: [
            { category: 'explosions', weight: 1.0 },
            { category: 'projectiles', weight: 0.6 },
          ],
          pattern: 'area_blast_spam',
          color: 0xef4444,
          explodeRadius: 3.8,
        });
      }
    }
  }

  private resolveCollisions(pos: THREE.Vector3, radius: number) {
    // Arena boundary
    const maxR = this.arena.playableRadius - 2;
    const rSq = pos.x * pos.x + pos.z * pos.z;
    if (rSq > maxR * maxR) {
      const r = Math.sqrt(rSq);
      pos.x = (pos.x / r) * maxR;
      pos.z = (pos.z / r) * maxR;
    }

    // Arena obstacles
    for (const obs of this.arena.obstacles) {
      const dx = pos.x - obs.x;
      const dz = pos.z - obs.z;
      const ex = obs.halfW + radius;
      const ez = obs.halfD + radius;
      if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
        const ox = ex - Math.abs(dx);
        const oz = ez - Math.abs(dz);
        if (ox < oz) {
          pos.x += dx >= 0 ? ox : -ox;
        } else {
          pos.z += dz >= 0 ? oz : -oz;
        }
      }
    }

    // Ice walls
    for (const w of this.vfx.iceWalls) {
      const dx = pos.x - w.x;
      const dz = pos.z - w.z;
      const ex = w.halfW + radius;
      const ez = w.halfD + radius;
      if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
        const ox = ex - Math.abs(dx);
        const oz = ez - Math.abs(dz);
        if (ox < oz) pos.x += dx >= 0 ? ox : -ox;
        else pos.z += dz >= 0 ? oz : -oz;
      }
    }
  }
}
