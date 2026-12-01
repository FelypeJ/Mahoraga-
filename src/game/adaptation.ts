import {
  ATTACK_PATTERNS,
  AttackPattern,
  CategoryAdaptationState,
  DAMAGE_CATEGORIES,
  DamageCategory,
  DamageContribution,
  PatternAdaptationState,
  WheelReactionEvent,
} from './types';

const STAGE_RESISTANCES = [0, 0.1, 0.25, 0.45, 0.65, 0.8];
const STAGE_NAMES = [
  'Unadapted',
  'First Exposure',
  'Wheel Reacts',
  'Partial Resistance',
  'Major Resistance',
  'Complete Adaptation',
];

export interface AdaptationResult {
  mitigatedDamage: number;
  damageBlocked: number;
  knockbackMultiplier: number;
  slowMultiplier: number;
  deflectedProjectile: boolean;
  counterShockwaveTriggered: boolean;
  ultimateGainFromSiphon: number;
  wheelTurned: boolean;
  newComplete: boolean;
  reactionEvent: WheelReactionEvent | null;
}

export class AdaptationSystem {
  private categories: Map<DamageCategory, CategoryAdaptationState> = new Map();
  private patterns: Map<AttackPattern, PatternAdaptationState> = new Map();
  private speedMultiplier = 1.0;
  private eventCounter = 0;
  private recentReaction: WheelReactionEvent | null = null;
  private patternTimestamps: Record<AttackPattern, number[]> = {
    projectile_barrage: [],
    close_range_rush: [],
    area_blast_spam: [],
    sustained_energy: [],
  };
  public totalDamageMitigated = 0;

  constructor() {
    this.reset();
  }

  public reset() {
    this.categories.clear();
    for (const meta of DAMAGE_CATEGORIES) {
      this.categories.set(meta.id, {
        category: meta.id,
        label: meta.label,
        exposures: 0,
        progress: 0,
        stage: 0,
        resistance: 0,
        color: meta.color,
      });
    }

    this.patterns.clear();
    for (const p of ATTACK_PATTERNS) {
      this.patterns.set(p.id, {
        pattern: p.id,
        label: p.label,
        description: p.description,
        exposures: 0,
        level: 0,
        progress: 0,
        counterEffect: p.counterEffect,
      });
    }

    this.patternTimestamps = {
      projectile_barrage: [],
      close_range_rush: [],
      area_blast_spam: [],
      sustained_energy: [],
    };
    this.recentReaction = null;
    this.totalDamageMitigated = 0;
  }

  public setSpeedMultiplier(mult: number) {
    this.speedMultiplier = Math.max(0.4, Math.min(3.5, mult));
  }

  public getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  public getCategoryState(cat: DamageCategory): CategoryAdaptationState {
    return this.categories.get(cat)!;
  }

  public getAllCategories(): CategoryAdaptationState[] {
    return DAMAGE_CATEGORIES.map((m) => ({ ...this.categories.get(m.id)! }));
  }

  public getAllPatterns(): PatternAdaptationState[] {
    return ATTACK_PATTERNS.map((p) => ({ ...this.patterns.get(p.id)! }));
  }

  public getCompletedCount(): number {
    let count = 0;
    this.categories.forEach((c) => {
      if (c.stage >= 5) count++;
    });
    return count;
  }

  public getRecentReaction(): WheelReactionEvent | null {
    return this.recentReaction;
  }

  public getPatternState(pattern: AttackPattern): PatternAdaptationState {
    return this.patterns.get(pattern)!;
  }

  /**
   * Process incoming attack against Mahoraga's 10-category + pattern-recognition adaptation engine.
   */
  public ingestAttack(
    rawDamage: number,
    contributions: DamageContribution[],
    pattern: AttackPattern | undefined,
    nowSec: number,
    ultimateActive: boolean,
    activeAnalysisBrace: boolean
  ): AdaptationResult {
    // 1. Check pattern deflection / mitigation first
    let deflectedProjectile = false;
    let counterShockwaveTriggered = false;
    let ultimateGainFromSiphon = 0;

    if (pattern) {
      const pState = this.patterns.get(pattern)!;
      const list = this.patternTimestamps[pattern];
      list.push(nowSec);
      while (list.length > 0 && nowSec - list[0] > 10) {
        list.shift();
      }
      pState.exposures += 1;
      // Cadence bonus when hit repeatedly within 10s
      const cadenceBonus = list.length >= 3 ? 16 : 10;
      pState.progress = Math.min(100, pState.progress + cadenceBonus * this.speedMultiplier);
      pState.level =
        pState.progress >= 100 ? 3 : pState.progress >= 60 ? 2 : pState.progress >= 25 ? 1 : 0;

      if (pattern === 'projectile_barrage' && pState.level >= 2) {
        const deflectChance = pState.level === 3 ? 0.55 : 0.3;
        if (Math.random() < deflectChance) {
          deflectedProjectile = true;
        }
      }
      if (pattern === 'close_range_rush' && pState.level >= 2 && Math.random() < (pState.level === 3 ? 0.45 : 0.25)) {
        counterShockwaveTriggered = true;
      }
    }

    // 2. Calculate weighted resistance across all damage categories in this attack
    let totalWeight = 0;
    let weightedResistance = 0;
    for (const c of contributions) {
      const st = this.categories.get(c.category)!;
      totalWeight += c.weight;
      let effRes = st.resistance;
      if (ultimateActive && st.stage >= 3) {
        effRes = Math.min(0.92, effRes + 0.14);
      }
      weightedResistance += effRes * c.weight;
    }

    let combinedResistance = totalWeight > 0 ? weightedResistance / totalWeight : 0;
    if (pattern === 'area_blast_spam') {
      const blastLevel = this.patterns.get('area_blast_spam')!.level;
      combinedResistance = Math.min(0.92, combinedResistance + blastLevel * 0.06);
    }
    if (pattern === 'sustained_energy') {
      const energyLevel = this.patterns.get('sustained_energy')!.level;
      if (energyLevel >= 2) {
        combinedResistance = Math.min(0.92, combinedResistance + 0.1);
        ultimateGainFromSiphon = rawDamage * (energyLevel === 3 ? 0.22 : 0.12);
      }
    }
    if (activeAnalysisBrace) {
      combinedResistance = Math.min(0.92, combinedResistance + 0.35);
    }

    if (deflectedProjectile) {
      combinedResistance = Math.max(combinedResistance, 0.85);
    }

    const mitigatedDamage = Math.max(1, rawDamage * (1 - combinedResistance));
    const damageBlocked = Math.max(0, rawDamage - mitigatedDamage);
    this.totalDamageMitigated += damageBlocked;

    // 3. Advance adaptation progression (each category takes ~5 solid exposures at 1.0x speed)
    let wheelTurned = false;
    let newComplete = false;
    let reactionEvent: WheelReactionEvent | null = null;

    const baseStepPerExposure = 20 * this.speedMultiplier * (activeAnalysisBrace ? 1.55 : 1.0);

    for (const c of contributions) {
      const st = this.categories.get(c.category)!;
      st.exposures += 1;
      const prevStage = st.stage;

      if (st.stage < 5) {
        // First exposure deals full damage and initiates tracking; subsequent exposures accelerate smoothly
        const gain = baseStepPerExposure * Math.max(0.55, c.weight);
        st.progress = Math.min(100, st.progress + gain);
        const computedStage = Math.min(5, Math.max(1, Math.floor(st.progress / 20)));
        st.stage = computedStage;
        st.resistance = STAGE_RESISTANCES[st.stage];

        if (st.stage > prevStage) {
          wheelTurned = true;
          const isComp = st.stage === 5;
          if (isComp) newComplete = true;
          const meta = DAMAGE_CATEGORIES.find((m) => m.id === c.category)!;
          reactionEvent = {
            id: ++this.eventCounter,
            title: isComp ? `${meta.label} Adaptation Complete` : `${meta.label}: ${STAGE_NAMES[st.stage]}`,
            subtitle: isComp
              ? `${Math.round(st.resistance * 100)}% Resistance · ${meta.visualNote}`
              : `Resistance increased to ${Math.round(st.resistance * 100)}%`,
            color: meta.color,
            isComplete: isComp,
            timestamp: performance.now(),
          };
          this.recentReaction = reactionEvent;
        }
      }
    }

    // 4. Knockback & Slow multipliers based on adapted categories
    const expRes = this.categories.get('explosions')!.resistance;
    const physRes = this.categories.get('physical')!.resistance;
    const gravRes = this.categories.get('gravity')!.resistance;
    const iceRes = this.categories.get('ice')!.resistance;
    const blastPatternLv = this.patterns.get('area_blast_spam')!.level;

    const kbResist = Math.max(expRes, physRes * 0.7, gravRes * 0.85, blastPatternLv * 0.25);
    const knockbackMultiplier = Math.max(0.12, 1 - kbResist);
    const slowMultiplier = Math.max(0.15, 1 - iceRes * 1.05);

    return {
      mitigatedDamage,
      damageBlocked,
      knockbackMultiplier,
      slowMultiplier,
      deflectedProjectile,
      counterShockwaveTriggered,
      ultimateGainFromSiphon,
      wheelTurned,
      newComplete,
      reactionEvent,
    };
  }

  /**
   * Ability 4 (F): Active Wheel of Adaptation analysis surge.
   * Accelerates all active/exposed adaptation categories and returns how many advanced.
   */
  public triggerActiveWheelAnalysis(): { advancedCount: number; completedAny: boolean; reaction: WheelReactionEvent | null } {
    let advancedCount = 0;
    let completedAny = false;
    let reaction: WheelReactionEvent | null = null;

    this.categories.forEach((st) => {
      if (st.stage >= 1 && st.stage < 5) {
        const prev = st.stage;
        st.progress = Math.min(100, st.progress + 26 * this.speedMultiplier);
        st.stage = Math.min(5, Math.floor(st.progress / 20));
        st.resistance = STAGE_RESISTANCES[st.stage];
        if (st.stage > prev) {
          advancedCount++;
          if (st.stage === 5) completedAny = true;
          const meta = DAMAGE_CATEGORIES.find((m) => m.id === st.category)!;
          reaction = {
            id: ++this.eventCounter,
            title:
              st.stage === 5
                ? `${meta.label} Adaptation Complete`
                : `Wheel Analyzed ${meta.label} (${STAGE_NAMES[st.stage]})`,
            subtitle: `Resistance now ${Math.round(st.resistance * 100)}%`,
            color: meta.color,
            isComplete: st.stage === 5,
            timestamp: performance.now(),
          };
          this.recentReaction = reaction;
        }
      }
    });

    if (!reaction) {
      reaction = {
        id: ++this.eventCounter,
        title: 'Wheel of Adaptation: Analyzing',
        subtitle: 'Defensive brace active — incoming damage builds 55% faster adaptation',
        color: '#eab308',
        isComplete: false,
        timestamp: performance.now(),
      };
      this.recentReaction = reaction;
    }

    return { advancedCount, completedAny, reaction };
  }
}
