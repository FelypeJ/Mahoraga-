import * as THREE from 'three';
import { AdaptationSystem } from './adaptation';
import { ArenaContext, createShibuyaArena } from './arena';
import { soundEngine } from './audio';
import { createMahoragaRig, MahoragaRig } from './mahoragaRig';
import { createProceduralTextures, ProceduralTextureSet } from './materials';
import { NpcDirector, NpcEntity } from './npcSystem';
import {
  AttackPattern,
  DamageContribution,
  Difficulty,
  HudSnapshot,
  MahoragaAnimState,
  NPC_ARCHETYPES,
  NpcArchetype,
} from './types';
import { CombatVfxManager } from './vfxSystem';

export type CombatActionKey =
  | 'light_attack'
  | 'heavy_attack'
  | 'cleave'
  | 'strike'
  | 'positive'
  | 'adapt'
  | 'ultimate'
  | 'jump'
  | 'lock_on';

const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredLookAt = new THREE.Vector3();
const _hitDir = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();

export class MahoragaCombatEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private arena: ArenaContext;
  private vfx: CombatVfxManager;
  private adaptation: AdaptationSystem;
  private mahoraga: MahoragaRig;
  private npcDirector: NpcDirector;

  private isSoftwareGl: boolean;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;

  // Player Physics & Combat State
  private playerPos = new THREE.Vector3(0, 0, 10);
  private playerVel = new THREE.Vector3();
  private playerYaw = Math.PI; // Facing -Z toward opponent
  private grounded = true;
  private wasGrounded = true;
  private hp = 1200;
  private maxHp = 1200;
  private ultimateCharge = 35;
  private ultimateActive = false;
  private ultimateRemaining = 0;
  private readonly ultimateDuration = 16;
  private ultimateIntroTimer = 0;
  private ultimatePulseFired = false;
  private positiveRemaining = 0;
  private slowTimer = 0;
  private activeAnalysisBraceTimer = 0;

  private animState: MahoragaAnimState = 'idle';
  private animTimer = 0;
  private actionLockTimer = 0;
  private hitTriggeredForAction = false;
  private comboStep = 0;
  private comboResetTimer = 0;
  private attackMoveImpulse = new THREE.Vector3();

  // Cooldowns (total & remaining)
  private cd = {
    cleave: { rem: 0, total: 5.5 },
    strike: { rem: 0, total: 7.0 },
    positive: { rem: 0, total: 14.0 },
    adapt: { rem: 0, total: 9.0 },
    ultimate: { rem: 0, total: 22.0 },
  };

  // Camera State
  private camYaw = Math.PI;
  private camPitch = 0.28;
  private camDist = 9.5;
  private camPosCurrent = new THREE.Vector3(0, 5, 19);
  private camLookCurrent = new THREE.Vector3(0, 2, 10);
  private camShake = 0;
  private pointerLocked = false;
  private draggingMouse = false;
  private lockedNpcId: string | null = null;

  // Input State
  private keys = new Set<string>();
  private mobileMove = { x: 0, y: 0 };
  private mobileSprint = false;

  // Encounter Tracking
  private battleStatus: 'active' | 'victory' | 'defeat' = 'active';
  private hasSpawnedInWave = true;
  private totalDefeated = 0;
  private hudThrottle = 0;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Detect Software WebGL
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 320);

    this.textures = createProceduralTextures(this.renderer);
    this.arena = createShibuyaArena(this.scene, this.renderer, this.textures, this.isSoftwareGl);
    this.vfx = new CombatVfxManager(this.scene, this.arena, this.textures);
    this.adaptation = new AdaptationSystem();

    this.mahoraga = createMahoragaRig(this.textures);
    this.mahoraga.root.position.copy(this.playerPos);
    this.mahoraga.root.rotation.y = this.playerYaw;
    this.scene.add(this.mahoraga.root);

    this.npcDirector = new NpcDirector(this.scene, this.arena, this.textures, this.vfx);

    // Immediate 1v1 Duel Opening Encounter (Pyrokinetic Fighter)
    const first = this.npcDirector.spawnNpc('pyro');
    first.pos.set(0, 0, -10);
    first.rig.root.position.copy(first.pos);
    this.lockedNpcId = first.id;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud(true);
    this.startLoop();
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud(true);
  };

  private onMouseDown = (e: MouseEvent) => {
    soundEngine.unlock();
    if (this.battleStatus === 'defeat') return;

    // Right click = Heavy Attack
    if (e.button === 2) {
      this.triggerAction('heavy_attack');
      return;
    }

    if (e.button === 0) {
      this.draggingMouse = true;
      // Attempt pointer lock cleanly on first canvas click (safe fallback to drag/orbit if blocked by iframe)
      if (!this.pointerLocked && this.renderer.domElement.requestPointerLock) {
        try {
          const maybePromise = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Ignore pointer lock rejection in restricted iframes
        }
      }
      this.triggerAction('light_attack');
    }
  };

  private onMouseUp = () => {
    this.draggingMouse = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.pointerLocked && !this.draggingMouse) return;
    if (this.ultimateIntroTimer > 0) return;
    const sens = 0.0032;
    this.camYaw -= e.movementX * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * sens, -0.15, 1.05);
  };

  private onWheel = (e: WheelEvent) => {
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.006, 5.5, 16);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    soundEngine.unlock();
    if (e.repeat) return;
    const code = e.code;
    this.keys.add(code);

    if (code === 'Space') {
      e.preventDefault();
      this.triggerAction('jump');
    } else if (code === 'KeyQ') {
      this.triggerAction('cleave');
    } else if (code === 'KeyE') {
      this.triggerAction('strike');
    } else if (code === 'KeyR') {
      this.triggerAction('positive');
    } else if (code === 'KeyF') {
      this.triggerAction('adapt');
    } else if (code === 'KeyG') {
      this.triggerAction('ultimate');
    } else if (code === 'Tab') {
      e.preventDefault();
      this.triggerAction('lock_on');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // --- Public API for React UI ---
  public setMobileMove(x: number, y: number, sprint: boolean) {
    this.mobileMove.x = x;
    this.mobileMove.y = y;
    this.mobileSprint = sprint;
  }

  public rotateCameraBy(dx: number, dy: number) {
    this.camYaw -= dx * 0.005;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, -0.15, 1.05);
  }

  public spawnNpc(archetype: NpcArchetype, count = 1) {
    soundEngine.unlock();
    for (let i = 0; i < count; i++) {
      const npc = this.npcDirector.spawnNpc(archetype, this.playerPos);
      if (!this.lockedNpcId) this.lockedNpcId = npc.id;
    }
    this.hasSpawnedInWave = true;
    if (this.battleStatus === 'victory') {
      this.battleStatus = 'active';
    }
    this.emitHud(true);
  }

  public spawnSquad(preset: 'elemental' | 'synergy' | 'random4' | 'all8') {
    soundEngine.unlock();
    let list: NpcArchetype[] = [];
    if (preset === 'elemental') {
      list = ['pyro', 'electro', 'ice'];
    } else if (preset === 'synergy') {
      list = ['gravity', 'bruiser', 'demolitionist'];
    } else if (preset === 'random4') {
      const pool = NPC_ARCHETYPES.map((a) => a.id);
      for (let i = 0; i < 4; i++) {
        list.push(pool[Math.floor(Math.random() * pool.length)]);
      }
    } else {
      list = NPC_ARCHETYPES.map((a) => a.id);
    }
    list.forEach((arch) => this.npcDirector.spawnNpc(arch, this.playerPos));
    this.hasSpawnedInWave = true;
    if (this.battleStatus === 'victory') this.battleStatus = 'active';
    this.emitHud(true);
  }

  public clearNpcs() {
    this.npcDirector.clearAll();
    this.vfx.clearAll();
    this.lockedNpcId = null;
    this.hasSpawnedInWave = false;
    if (this.battleStatus === 'victory') this.battleStatus = 'active';
    this.emitHud(true);
  }

  public restartEncounter(resetAdaptations = false) {
    this.npcDirector.clearAll();
    this.vfx.clearAll();
    this.hp = this.maxHp;
    this.playerPos.set(0, 0, 10);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = Math.PI;
    this.camYaw = Math.PI;
    this.ultimateActive = false;
    this.ultimateRemaining = 0;
    this.ultimateIntroTimer = 0;
    this.positiveRemaining = 0;
    this.slowTimer = 0;
    this.activeAnalysisBraceTimer = 0;
    this.animState = 'idle';
    this.actionLockTimer = 0;
    this.battleStatus = 'active';
    this.arena.setUltimateAtmosphere(0);

    Object.values(this.cd).forEach((c) => (c.rem = 0));

    if (resetAdaptations) {
      this.adaptation.reset();
      this.totalDefeated = 0;
      this.ultimateCharge = 35;
    }

    const first = this.npcDirector.spawnNpc('pyro');
    first.pos.set(0, 0, -10);
    first.rig.root.position.copy(first.pos);
    this.lockedNpcId = first.id;
    this.hasSpawnedInWave = true;
    this.emitHud(true);
  }

  public resetAdaptationsOnly() {
    this.adaptation.reset();
    this.emitHud(true);
  }

  public setDifficulty(diff: Difficulty) {
    this.npcDirector.setDifficulty(diff);
    this.emitHud(true);
  }

  public setAdaptationMultiplier(mult: number) {
    this.adaptation.setSpeedMultiplier(mult);
    this.emitHud(true);
  }

  public selectTarget(npcId: string | null) {
    this.lockedNpcId = npcId;
    this.emitHud(true);
  }

  public triggerAction(action: CombatActionKey) {
    soundEngine.unlock();
    if (this.battleStatus === 'defeat' || this.ultimateIntroTimer > 0) return;

    if (action === 'lock_on') {
      if (this.lockedNpcId) {
        this.lockedNpcId = null;
      } else {
        const nearest = this.findNearestNpc();
        this.lockedNpcId = nearest ? nearest.id : null;
      }
      this.emitHud(true);
      return;
    }

    if (action === 'jump') {
      if (this.grounded && this.actionLockTimer <= 0.05) {
        this.playerVel.y = 11.8;
        this.grounded = false;
        this.animState = 'jump';
        this.animTimer = 0;
      }
      return;
    }

    // Combat abilities require not being locked inside another attack
    if (this.actionLockTimer > 0) return;

    const locked = this.getLockedOrNearestNpc(14);
    if (locked) {
      const dx = locked.pos.x - this.playerPos.x;
      const dz = locked.pos.z - this.playerPos.z;
      if (dx * dx + dz * dz > 0.1) {
        this.playerYaw = Math.atan2(dx, dz);
      }
    }

    const spdMult = this.ultimateActive ? 1.32 : 1.0;

    if (action === 'light_attack') {
      this.comboStep = (this.comboStep % 3) + 1;
      this.comboResetTimer = 1.05;
      this.animState =
        this.comboStep === 1 ? 'attack_light_1' : this.comboStep === 2 ? 'attack_light_2' : 'attack_light_3';
      this.animTimer = 0;
      this.actionLockTimer = (this.comboStep === 3 ? 0.42 : 0.3) / spdMult;
      this.hitTriggeredForAction = false;
      this.attackMoveImpulse.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw)).multiplyScalar(6.5);
      soundEngine.playSwordSlash(this.comboStep === 3, this.positiveRemaining > 0 || this.ultimateActive);
    } else if (action === 'heavy_attack') {
      this.animState = 'attack_heavy';
      this.animTimer = 0;
      this.actionLockTimer = 0.62 / spdMult;
      this.hitTriggeredForAction = false;
      this.attackMoveImpulse.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw)).multiplyScalar(8.5);
      soundEngine.playSwordSlash(true, this.positiveRemaining > 0 || this.ultimateActive);
    } else if (action === 'cleave' && this.cd.cleave.rem <= 0) {
      this.cd.cleave.rem = this.cd.cleave.total;
      this.animState = 'ability_cleave';
      this.animTimer = 0;
      this.actionLockTimer = 0.56 / spdMult;
      this.hitTriggeredForAction = false;
      this.attackMoveImpulse.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw)).multiplyScalar(9.0);
      soundEngine.playDivineCleave();
    } else if (action === 'strike' && this.cd.strike.rem <= 0) {
      this.cd.strike.rem = this.cd.strike.total;
      this.animState = 'ability_strike';
      this.animTimer = 0;
      this.actionLockTimer = 0.78 / spdMult;
      this.hitTriggeredForAction = false;
      // Short-distance dash toward enemy
      const dashDist = locked ? Math.min(10.5, Math.max(2, locked.pos.distanceTo(this.playerPos) - 1.5)) : 7.5;
      this.attackMoveImpulse
        .set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw))
        .multiplyScalar(dashDist * 2.5);
      soundEngine.playSwordSlash(true, false);
    } else if (action === 'positive' && this.cd.positive.rem <= 0) {
      this.cd.positive.rem = this.cd.positive.total;
      this.positiveRemaining = 10.0;
      this.animState = 'ability_positive';
      this.animTimer = 0;
      this.actionLockTimer = 0.45;
      this.vfx.spawnShockwaveRing(this.playerPos, 0xfef08a, 0.8, 16, 0.42);
      this.vfx.spawnBurst(this.playerPos.clone().setY(1.8), 0xfef08a, 24, 9, 0.5, 0.5);
      this.arena.spawnLightFlash(this.playerPos.x, 2.2, this.playerPos.z, 0xfef08a, 6, 18, 0.5);
      soundEngine.playPositiveEnergy();
    } else if (action === 'adapt' && this.cd.adapt.rem <= 0) {
      this.cd.adapt.rem = this.cd.adapt.total;
      this.activeAnalysisBraceTimer = 2.4;
      this.animState = 'ability_adapt';
      this.animTimer = 0;
      this.actionLockTimer = 0.48;
      this.mahoraga.triggerWheelTurn(2);
      const res = this.adaptation.triggerActiveWheelAnalysis();
      soundEngine.playWheelTurn(res.completedAny);
      this.vfx.spawnShockwaveRing(this.playerPos.clone().setY(2.2), 0xeab308, 0.6, 18, 0.45);
      this.arena.spawnLightFlash(this.playerPos.x, 3.4, this.playerPos.z, 0xfacc15, 5.5, 16, 0.45);
    } else if (action === 'ultimate' && this.ultimateCharge >= 100 && this.cd.ultimate.rem <= 0 && !this.ultimateActive) {
      // Trigger 7-step Cinematic Ultimate: Complete Adaptation!
      this.ultimateCharge = 0;
      this.cd.ultimate.rem = this.cd.ultimate.total;
      this.ultimateIntroTimer = 1.65;
      this.ultimatePulseFired = false;
      this.animState = 'ultimate_intro';
      this.animTimer = 0;
      this.actionLockTimer = 1.65;
      this.mahoraga.triggerWheelTurn(8);
      soundEngine.playUltimateActivation();
    }
    this.emitHud(true);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsed += dt;
      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number) {
    // 1. Update timers & cooldowns
    Object.values(this.cd).forEach((c) => {
      if (c.rem > 0) c.rem = Math.max(0, c.rem - dt);
    });
    if (this.positiveRemaining > 0) this.positiveRemaining = Math.max(0, this.positiveRemaining - dt);
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    if (this.activeAnalysisBraceTimer > 0) this.activeAnalysisBraceTimer = Math.max(0, this.activeAnalysisBraceTimer - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    // Passive slight Ultimate trickle & active Ultimate timer
    if (this.ultimateActive) {
      this.ultimateRemaining -= dt;
      // Subtle passive regeneration in Ultimate state
      this.hp = Math.min(this.maxHp, this.hp + dt * 14);
      if (this.ultimateRemaining <= 0) {
        this.ultimateActive = false;
        this.ultimateRemaining = 0;
      }
    } else if (this.battleStatus === 'active') {
      this.ultimateCharge = Math.min(100, this.ultimateCharge + dt * 1.4);
    }

    // 2. Cinematic Ultimate Sequence
    if (this.ultimateIntroTimer > 0) {
      this.ultimateIntroTimer -= dt;
      const prog = 1 - Math.max(0, this.ultimateIntroTimer / 1.65);
      this.arena.setUltimateAtmosphere(Math.sin(Math.min(1, prog * 1.4) * Math.PI * 0.5));

      if (prog >= 0.58 && !this.ultimatePulseFired) {
        this.ultimatePulseFired = true;
        // Step 6: Massive Golden Energy Pulse across the arena!
        this.camShake = 0.9;
        this.vfx.spawnShockwaveRing(this.playerPos, 0xfacc15, 1.2, 42, 0.72);
        this.vfx.spawnBurst(this.playerPos.clone().setY(1.8), 0xfef08a, 42, 16, 0.65, 0.7);
        this.arena.spawnGroundCrack(this.playerPos.x, this.playerPos.z, 8.5);
        this.arena.spawnLightFlash(this.playerPos.x, 3.0, this.playerPos.z, 0xfacc15, 11, 35, 0.7);
        this.arena.applyImpulseToDebris(this.playerPos, 24, 18, 9);
        this.damageNpcsInRadius(this.playerPos, 22, 110, 18, true);
      }

      if (this.ultimateIntroTimer <= 0) {
        this.ultimateActive = true;
        this.ultimateRemaining = this.ultimateDuration;
        this.arena.setUltimateAtmosphere(0.28);
      }
    } else if (!this.ultimateActive) {
      this.arena.setUltimateAtmosphere(0);
    } else {
      this.arena.setUltimateAtmosphere(0.28);
    }

    // 3. Player Movement & Action Execution
    this.animTimer += dt;
    if (this.actionLockTimer > 0) {
      this.actionLockTimer = Math.max(0, this.actionLockTimer - dt);
      this.executeActiveAttackHits();
    }

    let horizontalSpeed = 0;
    if (this.battleStatus !== 'defeat' && this.ultimateIntroTimer <= 0) {
      const forwardInput =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
        this.mobileMove.y;
      const rightInput =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
        this.mobileMove.x;

      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileSprint;

      _camForward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
      _camRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).normalize();
      _moveDir.set(0, 0, 0).addScaledVector(_camForward, forwardInput).addScaledVector(_camRight, rightInput);

      const moveLen = _moveDir.length();
      if (moveLen > 0.05 && this.actionLockTimer <= 0) {
        _moveDir.divideScalar(Math.max(1, moveLen));
        const iceSlow = this.slowTimer > 0 ? 0.6 : 1.0;
        const ultSpeed = this.ultimateActive ? 1.28 : 1.0;
        const baseMax = sprinting ? 14.5 : 9.4;
        const targetSpeed = baseMax * Math.min(1, moveLen) * iceSlow * ultSpeed;

        this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _moveDir.x * targetSpeed, 14, dt);
        this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _moveDir.z * targetSpeed, 14, dt);

        const targetYaw = Math.atan2(_moveDir.x, _moveDir.z);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * Math.min(1, dt * 13);

        if (this.grounded) {
          soundEngine.playFootstep(sprinting);
        }
      } else {
        this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, 0, 12, dt);
        this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, 0, 12, dt);
      }

      // Apply attack lunge impulse
      this.playerPos.addScaledVector(this.attackMoveImpulse, dt);
      this.attackMoveImpulse.multiplyScalar(Math.exp(-10 * dt));

      // Gravity & Vertical motion
      this.playerVel.y -= 28 * dt;
      this.playerPos.addScaledVector(this.playerVel, dt);
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        if (!this.wasGrounded && this.playerVel.y < -6 && this.actionLockTimer <= 0) {
          this.animState = 'land';
          this.animTimer = 0;
          this.actionLockTimer = 0.14;
          soundEngine.playFootstep(true);
        }
        this.playerVel.y = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
      this.wasGrounded = this.grounded;

      this.resolvePlayerCollisions();
      horizontalSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);

      // Locomotion anim selection when not locked in attack/ability
      if (this.actionLockTimer <= 0) {
        if (!this.grounded) {
          this.animState = 'jump';
        } else if (horizontalSpeed > 11.2) {
          this.animState = 'sprint';
        } else if (horizontalSpeed > 4.2) {
          this.animState = 'run';
        } else if (horizontalSpeed > 0.6) {
          this.animState = 'walk';
        } else {
          this.animState = this.battleStatus === 'victory' ? 'victory' : 'idle';
        }
      }
    }

    this.mahoraga.root.position.copy(this.playerPos);
    this.mahoraga.root.rotation.y = this.playerYaw;
    this.mahoraga.updateVisualAdaptations(
      this.adaptation,
      this.elapsed,
      this.ultimateActive,
      this.positiveRemaining > 0
    );
    this.mahoraga.updateAnimation(
      this.animState,
      this.animTimer,
      this.elapsed,
      horizontalSpeed,
      dt,
      this.ultimateActive
    );

    // 4. Update NPCs & VFX
    const hitCallbacks = {
      onHitPlayer: (
        rawDamage: number,
        contributions: DamageContribution[],
        pattern: AttackPattern,
        knockbackDir: THREE.Vector3,
        knockbackForce: number,
        slowDuration: number,
        liftForce = 0
      ) => this.handleIncomingPlayerHit(rawDamage, contributions, pattern, knockbackDir, knockbackForce, slowDuration, liftForce),
      onHitNpcArea: (center: THREE.Vector3, radius: number, damage: number, knockback: number) => {
        this.damageNpcsInRadius(center, radius, damage, knockback, this.positiveRemaining > 0);
      },
    };

    this.npcDirector.update(dt, this.elapsed, this.playerPos, this.playerYaw, hitCallbacks);
    this.vfx.update(dt, this.playerPos, hitCallbacks);
    this.arena.update(dt, this.elapsed);

    // Check victory condition (all NPCs cleared after wave spawned)
    const aliveCount = this.npcDirector.npcs.filter((n) => n.aiState !== 'dead').length;
    if (this.hasSpawnedInWave && aliveCount === 0 && this.battleStatus === 'active') {
      this.battleStatus = 'victory';
      this.emitHud(true);
    }

    // 5. Update Third-Person Camera
    this.updateCamera(dt);

    // 6. Throttled HUD updates (~15Hz)
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.065) {
      this.hudThrottle = 0;
      this.emitHud(false);
    }
  }

  private executeActiveAttackHits() {
    if (this.hitTriggeredForAction) return;

    const dmgMult = (this.ultimateActive ? 1.45 : 1.0) * (this.positiveRemaining > 0 ? 1.45 : 1.0);
    const positive = this.positiveRemaining > 0 || this.ultimateActive;
    const slashColor = positive ? 0xfef08a : 0xe2e8f0;

    if (
      (this.animState === 'attack_light_1' ||
        this.animState === 'attack_light_2' ||
        this.animState === 'attack_light_3') &&
      this.animTimer >= 0.11
    ) {
      this.hitTriggeredForAction = true;
      const forward = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
      const hitCenter = this.playerPos.clone().addScaledVector(forward, 2.4).setY(1.55);
      const roll = this.animState === 'attack_light_1' ? 0.35 : this.animState === 'attack_light_2' ? -0.35 : 0;
      this.vfx.spawnSwordArc(hitCenter, this.playerYaw, roll, slashColor, 3.2, 0.22);

      const baseDmg = this.animState === 'attack_light_3' ? 52 : 34;
      const hits = this.damageNpcsInRadius(hitCenter, 3.8, baseDmg * dmgMult, this.animState === 'attack_light_3' ? 11 : 6, positive);
      if (hits > 0 && positive) {
        this.vfx.spawnShockwaveRing(hitCenter, 0xfef08a, 0.5, 14, 0.3);
        this.arena.spawnLightFlash(hitCenter.x, 1.5, hitCenter.z, 0xfef08a, 5, 15, 0.3);
      }
    } else if (this.animState === 'attack_heavy' && this.animTimer >= 0.25) {
      this.hitTriggeredForAction = true;
      const forward = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
      const hitCenter = this.playerPos.clone().addScaledVector(forward, 2.9).setY(1.2);
      this.vfx.spawnSwordArc(hitCenter.clone().setY(1.6), this.playerYaw, 0, slashColor, 4.0, 0.28);
      this.vfx.spawnShockwaveRing(hitCenter, slashColor, 0.7, 16, 0.36);
      this.arena.spawnGroundCrack(hitCenter.x, hitCenter.z, 3.8);
      this.camShake = Math.max(this.camShake, 0.35);
      soundEngine.playHitImpact(true);
      this.damageNpcsInRadius(hitCenter, 4.6, 82 * dmgMult, 14, positive);
    } else if (this.animState === 'ability_cleave' && this.animTimer >= 0.22) {
      // ABILITY 1: DIVINE CLEAVE
      this.hitTriggeredForAction = true;
      const forward = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
      const hitCenter = this.playerPos.clone().addScaledVector(forward, 4.8).setY(1.4);
      this.vfx.spawnSwordArc(hitCenter.clone().setY(1.7), this.playerYaw, 0.08, 0xfacc15, 7.6, 0.35);
      this.vfx.spawnShockwaveRing(hitCenter, 0xf59e0b, 1.2, 26, 0.45);
      this.vfx.spawnBurst(hitCenter, 0xfef08a, 28, 12, 0.55, 0.5);
      this.arena.spawnGroundCrack(hitCenter.x, hitCenter.z, 6.2);
      this.arena.spawnLightFlash(hitCenter.x, 2.0, hitCenter.z, 0xfacc15, 7, 22, 0.45);
      this.arena.applyImpulseToDebris(hitCenter, 12, 12, 6);
      this.camShake = Math.max(this.camShake, 0.55);
      this.damageNpcsInRadius(hitCenter, 8.2, 128 * dmgMult, 17, true);
    } else if (this.animState === 'ability_strike' && this.animTimer >= 0.48) {
      // ABILITY 2: ADAPTIVE STRIKE (4-arm flurry + ground deformation slam)
      this.hitTriggeredForAction = true;
      const forward = new THREE.Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
      const hitCenter = this.playerPos.clone().addScaledVector(forward, 2.4).setY(0.8);
      this.vfx.spawnShockwaveRing(hitCenter, 0xe2e8f0, 0.9, 24, 0.42);
      this.vfx.spawnBurst(hitCenter.clone().setY(1.2), 0xfacc15, 26, 13, 0.5, 0.45);
      this.arena.spawnGroundCrack(hitCenter.x, hitCenter.z, 5.8);
      this.arena.applyImpulseToDebris(hitCenter, 11, 14, 7.5);
      this.camShake = Math.max(this.camShake, 0.65);
      soundEngine.playHitImpact(true);
      this.damageNpcsInRadius(hitCenter, 5.6, 118 * dmgMult, 19, positive);
    }
  }

  private damageNpcsInRadius(
    center: THREE.Vector3,
    radius: number,
    damage: number,
    knockback: number,
    positiveHit: boolean
  ): number {
    let hitCount = 0;
    for (const npc of this.npcDirector.npcs) {
      if (npc.aiState === 'dead') continue;
      const dx = npc.pos.x - center.x;
      const dz = npc.pos.z - center.z;
      if (dx * dx + dz * dz <= radius * radius) {
        _hitDir.set(dx, 0, dz);
        if (_hitDir.lengthSq() < 0.01) _hitDir.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
        else _hitDir.normalize();

        const killed = this.npcDirector.damageNpc(npc, damage, _hitDir, knockback, positiveHit);
        hitCount++;
        this.ultimateCharge = Math.min(100, this.ultimateCharge + 6.5);
        if (killed) {
          this.totalDefeated += 1;
          this.ultimateCharge = Math.min(100, this.ultimateCharge + 14);
          if (this.lockedNpcId === npc.id) {
            const next = this.findNearestNpc();
            this.lockedNpcId = next ? next.id : null;
          }
        }
      }
    }
    if (hitCount > 0) {
      soundEngine.playHitImpact(knockback >= 12);
    }
    return hitCount;
  }

  private handleIncomingPlayerHit(
    rawDamage: number,
    contributions: DamageContribution[],
    pattern: AttackPattern,
    knockbackDir: THREE.Vector3,
    knockbackForce: number,
    slowDuration: number,
    liftForce = 0
  ): boolean {
    if (this.battleStatus === 'defeat' || this.ultimateIntroTimer > 0) return false;

    const result = this.adaptation.ingestAttack(
      rawDamage,
      contributions,
      pattern,
      this.elapsed,
      this.ultimateActive,
      this.activeAnalysisBraceTimer > 0
    );

    if (result.deflectedProjectile) {
      soundEngine.playSwordSlash(false, true);
      this.mahoraga.triggerWheelTurn(1);
      return true;
    }

    // Apply mitigated damage & knockback
    this.hp = Math.max(0, this.hp - result.mitigatedDamage);
    this.ultimateCharge = Math.min(100, this.ultimateCharge + 4.5 + result.ultimateGainFromSiphon);

    const effKb = knockbackForce * result.knockbackMultiplier;
    this.playerVel.addScaledVector(knockbackDir, effKb);
    if (liftForce > 0) {
      this.playerVel.y = Math.max(this.playerVel.y, liftForce * result.knockbackMultiplier);
      this.grounded = false;
    }

    if (slowDuration > 0) {
      this.slowTimer = Math.max(this.slowTimer, slowDuration * result.slowMultiplier);
    }

    // Trigger Explosion adaptation protective barrier flash
    if (contributions.some((c) => c.category === 'explosions') && this.adaptation.getCategoryState('explosions').stage >= 2) {
      this.mahoraga.flashBlastBarrier();
    }

    // Close-range rush intelligent counter-shockwave
    if (result.counterShockwaveTriggered) {
      this.vfx.spawnShockwaveRing(this.playerPos, 0xfacc15, 0.7, 16, 0.3);
      this.damageNpcsInRadius(this.playerPos, 4.8, 32, 12, false);
    }

    if (result.wheelTurned) {
      this.mahoraga.triggerWheelTurn(result.newComplete ? 2 : 1);
      soundEngine.playWheelTurn(result.newComplete);
      this.emitHud(true);
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.battleStatus = 'defeat';
      this.animState = 'defeat';
      this.actionLockTimer = 999;
      this.emitHud(true);
      return false;
    }

    // Only stagger if knockback wasn't heavily resisted
    if (effKb > 9.5 && this.actionLockTimer <= 0 && !this.ultimateActive) {
      this.animState = 'hit_stagger';
      this.animTimer = 0;
      this.actionLockTimer = 0.22;
    }
    this.camShake = Math.max(this.camShake, Math.min(0.45, effKb * 0.025));
    return false;
  }

  private resolvePlayerCollisions() {
    const maxR = this.arena.playableRadius - 1.5;
    const rSq = this.playerPos.x * this.playerPos.x + this.playerPos.z * this.playerPos.z;
    if (rSq > maxR * maxR) {
      const r = Math.sqrt(rSq);
      this.playerPos.x = (this.playerPos.x / r) * maxR;
      this.playerPos.z = (this.playerPos.z / r) * maxR;
    }

    const radius = 0.9;
    for (const obs of this.arena.obstacles) {
      const dx = this.playerPos.x - obs.x;
      const dz = this.playerPos.z - obs.z;
      const ex = obs.halfW + radius;
      const ez = obs.halfD + radius;
      if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
        const ox = ex - Math.abs(dx);
        const oz = ez - Math.abs(dz);
        if (ox < oz) this.playerPos.x += dx >= 0 ? ox : -ox;
        else this.playerPos.z += dz >= 0 ? oz : -oz;
      }
    }

    for (const w of this.vfx.iceWalls) {
      const dx = this.playerPos.x - w.x;
      const dz = this.playerPos.z - w.z;
      const ex = w.halfW + radius;
      const ez = w.halfD + radius;
      if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
        const ox = ex - Math.abs(dx);
        const oz = ez - Math.abs(dz);
        if (ox < oz) this.playerPos.x += dx >= 0 ? ox : -ox;
        else this.playerPos.z += dz >= 0 ? oz : -oz;
      }
    }
  }

  private findNearestNpc(): NpcEntity | null {
    let best: NpcEntity | null = null;
    let bestDist = Infinity;
    for (const n of this.npcDirector.npcs) {
      if (n.aiState === 'dead') continue;
      const d = n.pos.distanceToSquared(this.playerPos);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  private getLockedOrNearestNpc(maxRange = 999): NpcEntity | null {
    if (this.lockedNpcId) {
      const found = this.npcDirector.npcs.find((n) => n.id === this.lockedNpcId && n.aiState !== 'dead');
      if (found) return found;
      this.lockedNpcId = null;
    }
    const near = this.findNearestNpc();
    if (near && near.pos.distanceTo(this.playerPos) <= maxRange) return near;
    return null;
  }

  private updateCamera(dt: number) {
    if (this.ultimateIntroTimer > 0) {
      // Step 1 of Ultimate: Dramatic zoom-in & slow orbit around Mahoraga
      const prog = 1 - Math.max(0, this.ultimateIntroTimer / 1.65);
      const orbitYaw = this.playerYaw + 0.5 + prog * 1.4;
      const dist = THREE.MathUtils.lerp(7.5, 4.6, Math.min(1, prog * 1.3));
      _desiredCamPos.set(
        this.playerPos.x + Math.sin(orbitYaw) * dist,
        this.playerPos.y + 2.4,
        this.playerPos.z + Math.cos(orbitYaw) * dist
      );
      _desiredLookAt.set(this.playerPos.x, this.playerPos.y + 2.35, this.playerPos.z);
    } else {
      // Optional Target Lock-On gently guides yaw toward locked NPC
      if (this.lockedNpcId && !this.draggingMouse) {
        const target = this.npcDirector.npcs.find((n) => n.id === this.lockedNpcId && n.aiState !== 'dead');
        if (target) {
          _tmpVec.subVectors(target.pos, this.playerPos);
          const desiredYaw = Math.atan2(-_tmpVec.x, -_tmpVec.z);
          let diff = desiredYaw - this.camYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.camYaw += diff * Math.min(1, dt * 4.5);
        }
      }

      const horiz = Math.cos(this.camPitch) * this.camDist;
      const vert = Math.sin(this.camPitch) * this.camDist + 2.3;
      _desiredCamPos.set(
        this.playerPos.x + Math.sin(this.camYaw) * horiz,
        Math.max(1.1, this.playerPos.y + vert),
        this.playerPos.z + Math.cos(this.camYaw) * horiz
      );
      _desiredLookAt.set(this.playerPos.x, this.playerPos.y + 2.05, this.playerPos.z);
    }

    this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, _desiredCamPos.x, 12, dt);
    this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, _desiredCamPos.y, 12, dt);
    this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, _desiredCamPos.z, 12, dt);

    this.camLookCurrent.x = THREE.MathUtils.damp(this.camLookCurrent.x, _desiredLookAt.x, 14, dt);
    this.camLookCurrent.y = THREE.MathUtils.damp(this.camLookCurrent.y, _desiredLookAt.y, 14, dt);
    this.camLookCurrent.z = THREE.MathUtils.damp(this.camLookCurrent.z, _desiredLookAt.z, 14, dt);

    this.camera.position.copy(this.camPosCurrent);
    if (this.camShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake;
      this.camera.position.y += (Math.random() - 0.5) * this.camShake;
      this.camShake = Math.max(0, this.camShake - dt * 2.5);
    }
    this.camera.lookAt(this.camLookCurrent);
  }

  private emitHud(force: boolean) {
    if (!force && this.disposed) return;
    const summaries = this.npcDirector.getSummaries(this.playerPos);
    const lockedTarget =
      (this.lockedNpcId ? summaries.find((s) => s.id === this.lockedNpcId) : null) ||
      summaries.slice().sort((a, b) => a.distance - b.distance)[0] ||
      null;

    this.onHudUpdate({
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      ultimateCharge: Math.round(this.ultimateCharge),
      ultimateActive: this.ultimateActive,
      ultimateRemaining: this.ultimateRemaining,
      ultimateDuration: this.ultimateDuration,
      positiveEnergyActive: this.positiveRemaining > 0,
      positiveEnergyRemaining: this.positiveRemaining,
      animState: this.animState,
      comboStep: this.comboStep,
      cooldowns: {
        cleave: { remaining: this.cd.cleave.rem, total: this.cd.cleave.total, ready: this.cd.cleave.rem <= 0 },
        strike: { remaining: this.cd.strike.rem, total: this.cd.strike.total, ready: this.cd.strike.rem <= 0 },
        positive: { remaining: this.cd.positive.rem, total: this.cd.positive.total, ready: this.cd.positive.rem <= 0 },
        adapt: { remaining: this.cd.adapt.rem, total: this.cd.adapt.total, ready: this.cd.adapt.rem <= 0 },
        ultimate: {
          remaining: this.cd.ultimate.rem,
          total: this.cd.ultimate.total,
          ready: this.ultimateCharge >= 100 && this.cd.ultimate.rem <= 0 && !this.ultimateActive,
        },
      },
      categories: this.adaptation.getAllCategories(),
      patterns: this.adaptation.getAllPatterns(),
      completedCount: this.adaptation.getCompletedCount(),
      recentWheelEvent: this.adaptation.getRecentReaction(),
      activeNpcs: summaries,
      lockedTarget,
      difficulty: this.npcDirector.getDifficulty(),
      adaptationMultiplier: this.adaptation.getSpeedMultiplier(),
      battleStatus: this.battleStatus,
      totalDefeated: this.totalDefeated,
      totalDamageMitigated: Math.round(this.adaptation.totalDamageMitigated),
      pointerLocked: this.pointerLocked,
      isUltimateIntro: this.ultimateIntroTimer > 0,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);

    const dom = this.renderer.domElement;
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.vfx.clearAll();
    this.npcDirector.clearAll();
    this.arena.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
