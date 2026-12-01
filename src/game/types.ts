export type DamageCategory =
  | 'fire'
  | 'electricity'
  | 'ice'
  | 'physical'
  | 'energy'
  | 'projectiles'
  | 'explosions'
  | 'gravity'
  | 'poison'
  | 'cutting';

export type AttackPattern =
  | 'projectile_barrage'
  | 'close_range_rush'
  | 'area_blast_spam'
  | 'sustained_energy';

export type NpcArchetype =
  | 'pyro'
  | 'electro'
  | 'ice'
  | 'bruiser'
  | 'energy'
  | 'gravity'
  | 'assassin'
  | 'demolitionist';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'extreme';

export type MahoragaAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'land'
  | 'attack_light_1'
  | 'attack_light_2'
  | 'attack_light_3'
  | 'attack_heavy'
  | 'ability_cleave'
  | 'ability_strike'
  | 'ability_positive'
  | 'ability_adapt'
  | 'ultimate_intro'
  | 'hit_stagger'
  | 'knockback'
  | 'victory'
  | 'defeat';

export interface DamageContribution {
  category: DamageCategory;
  weight: number;
}

export interface CategoryAdaptationState {
  category: DamageCategory;
  label: string;
  exposures: number;
  progress: number; // 0 to 100 within current or overall progression
  stage: number; // 0 = Locked, 1 = Exposed, 2 = Reacting, 3 = Partial Res, 4 = Major Res, 5 = Complete
  resistance: number; // 0 to 0.80 (boosted up to 0.92 in Ultimate)
  color: string;
}

export interface PatternAdaptationState {
  pattern: AttackPattern;
  label: string;
  description: string;
  exposures: number;
  level: number; // 0 = Unlearned, 1 = Recognizing, 2 = Counter Active, 3 = Mastered
  progress: number; // 0 to 100
  counterEffect: string;
}

export interface WheelReactionEvent {
  id: number;
  title: string;
  subtitle: string;
  color: string;
  isComplete: boolean;
  timestamp: number;
}

export interface NpcSummary {
  id: string;
  archetype: NpcArchetype;
  name: string;
  role: string;
  hp: number;
  maxHp: number;
  aiState: string;
  color: string;
  distance: number;
}

export interface AbilityCooldownInfo {
  remaining: number;
  total: number;
  ready: boolean;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  ultimateCharge: number;
  ultimateActive: boolean;
  ultimateRemaining: number;
  ultimateDuration: number;
  positiveEnergyActive: boolean;
  positiveEnergyRemaining: number;
  animState: MahoragaAnimState;
  comboStep: number;
  cooldowns: {
    cleave: AbilityCooldownInfo;
    strike: AbilityCooldownInfo;
    positive: AbilityCooldownInfo;
    adapt: AbilityCooldownInfo;
    ultimate: AbilityCooldownInfo;
  };
  categories: CategoryAdaptationState[];
  patterns: PatternAdaptationState[];
  completedCount: number;
  recentWheelEvent: WheelReactionEvent | null;
  activeNpcs: NpcSummary[];
  lockedTarget: NpcSummary | null;
  difficulty: Difficulty;
  adaptationMultiplier: number;
  battleStatus: 'active' | 'victory' | 'defeat';
  totalDefeated: number;
  totalDamageMitigated: number;
  pointerLocked: boolean;
  isUltimateIntro: boolean;
}

export interface CategoryMeta {
  id: DamageCategory;
  label: string;
  color: string;
  visualNote: string;
}

export const DAMAGE_CATEGORIES: CategoryMeta[] = [
  { id: 'fire', label: 'Fire', color: '#f97316', visualNote: 'Ember body markings & heat shimmer' },
  { id: 'electricity', label: 'Electricity', color: '#38bdf8', visualNote: 'Orbiting arc sparks & wheel charge' },
  { id: 'ice', label: 'Ice', color: '#67e8f9', visualNote: 'Rapid frost sublimation & slow resist' },
  { id: 'physical', label: 'Physical', color: '#e2e8f0', visualNote: 'Hardened posture & impact poise' },
  { id: 'energy', label: 'Energy', color: '#a855f7', visualNote: 'Refractive cursed energy sheen' },
  { id: 'projectiles', label: 'Projectiles', color: '#facc15', visualNote: 'Auto-deflection arc flashes' },
  { id: 'explosions', label: 'Explosions', color: '#ef4444', visualNote: 'Protective blast barrier shell' },
  { id: 'gravity', label: 'Gravity', color: '#818cf8', visualNote: 'Golden grounding tether aura' },
  { id: 'poison', label: 'Poison', color: '#4ade80', visualNote: 'Purifying vapor dispersal' },
  { id: 'cutting', label: 'Cutting', color: '#fb7185', visualNote: 'Blade parry spark aura' },
];

export interface PatternMeta {
  id: AttackPattern;
  label: string;
  description: string;
  counterEffect: string;
}

export const ATTACK_PATTERNS: PatternMeta[] = [
  {
    id: 'projectile_barrage',
    label: 'Projectile Barrage',
    description: 'Repeated ranged shots & volleys',
    counterEffect: 'Auto-deflects incoming projectiles with sword arcs',
  },
  {
    id: 'close_range_rush',
    label: 'Close-Range Rush',
    description: 'Continuous melee dashes & strikes',
    counterEffect: 'Triggers defensive counter-shockwave & poise',
  },
  {
    id: 'area_blast_spam',
    label: 'Area Blast Spam',
    description: 'Repeated explosions & ground hazards',
    counterEffect: 'Deploys blast barrier & eliminates knockback',
  },
  {
    id: 'sustained_energy',
    label: 'Energy Saturation',
    description: 'Beams, spheres & gravity fields',
    counterEffect: 'Siphons incoming energy into Ultimate charge',
  },
];

export interface ArchetypeMeta {
  id: NpcArchetype;
  name: string;
  specialty: string;
  role: string;
  color: string;
  primaryCategories: DamageCategory[];
  baseHp: number;
  moveSpeed: number;
}

export const NPC_ARCHETYPES: ArchetypeMeta[] = [
  {
    id: 'pyro',
    name: 'Pyrokinetic Fighter',
    specialty: 'Fire Manipulation',
    role: 'Mid-range fireballs, flame waves & ground eruptions',
    color: '#f97316',
    primaryCategories: ['fire', 'projectiles', 'explosions'],
    baseHp: 460,
    moveSpeed: 7.2,
  },
  {
    id: 'electro',
    name: 'Electricity User',
    specialty: 'Electrical Assault',
    role: 'High-speed electric dashes, bolts & shock novas',
    color: '#38bdf8',
    primaryCategories: ['electricity', 'projectiles', 'physical'],
    baseHp: 420,
    moveSpeed: 9.6,
  },
  {
    id: 'ice',
    name: 'Ice Warrior',
    specialty: 'Cryo Control',
    role: 'Ice spikes, freezing bolts, ice walls & frost zones',
    color: '#67e8f9',
    primaryCategories: ['ice', 'projectiles', 'cutting'],
    baseHp: 520,
    moveSpeed: 6.4,
  },
  {
    id: 'bruiser',
    name: 'Physical Bruiser',
    specialty: 'Heavy Melee',
    role: 'Bull-charge, heavy punches, kicks & ground slams',
    color: '#f59e0b',
    primaryCategories: ['physical', 'explosions'],
    baseHp: 680,
    moveSpeed: 8.1,
  },
  {
    id: 'energy',
    name: 'Energy Mage',
    specialty: 'Arcane Artillery',
    role: 'Continuous beams, charged spheres & energy bursts',
    color: '#a855f7',
    primaryCategories: ['energy', 'projectiles', 'explosions'],
    baseHp: 440,
    moveSpeed: 6.2,
  },
  {
    id: 'gravity',
    name: 'Gravity Controller',
    specialty: 'Gravitational Field',
    role: 'Gravity pull, repulsion push, lift & crush',
    color: '#818cf8',
    primaryCategories: ['gravity', 'energy'],
    baseHp: 500,
    moveSpeed: 6.8,
  },
  {
    id: 'assassin',
    name: 'Shadow Assassin',
    specialty: 'Speed & Cutting',
    role: 'Flank blinks, multi-slashes & venom-tipped kunai',
    color: '#fb7185',
    primaryCategories: ['cutting', 'poison', 'projectiles'],
    baseHp: 390,
    moveSpeed: 10.8,
  },
  {
    id: 'demolitionist',
    name: 'Explosive Demolitionist',
    specialty: 'Demolitions & Traps',
    role: 'Arcing bombs, proximity mines & toxic cluster traps',
    color: '#ef4444',
    primaryCategories: ['explosions', 'fire', 'poison'],
    baseHp: 540,
    moveSpeed: 6.0,
  },
];

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  hpMult: number;
  damageMult: number;
  cooldownMult: number; // < 1 = faster attacks
  speedMult: number;
  aggression: number; // 0..1
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    hpMult: 0.78,
    damageMult: 0.65,
    cooldownMult: 1.35,
    speedMult: 0.88,
    aggression: 0.6,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    hpMult: 1.0,
    damageMult: 1.0,
    cooldownMult: 1.0,
    speedMult: 1.0,
    aggression: 0.82,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    hpMult: 1.35,
    damageMult: 1.32,
    cooldownMult: 0.78,
    speedMult: 1.12,
    aggression: 0.94,
  },
  extreme: {
    id: 'extreme',
    label: 'Extreme',
    hpMult: 1.75,
    damageMult: 1.65,
    cooldownMult: 0.62,
    speedMult: 1.24,
    aggression: 1.0,
  },
};
