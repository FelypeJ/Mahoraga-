import React, { useEffect, useState } from 'react';
import {
  Crosshair,
  HelpCircle,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CombatActionKey } from '../game/combatEngine';
import { HudSnapshot } from '../game/types';

interface CombatHudProps {
  hud: HudSnapshot;
  showAdaptation: boolean;
  showSpawner: boolean;
  touchMode: boolean;
  muted: boolean;
  onToggleAdaptation: () => void;
  onToggleSpawner: () => void;
  onToggleTouch: () => void;
  onToggleMute: () => void;
  onOpenControls: () => void;
  onTriggerAction: (action: CombatActionKey) => void;
  onCycleTarget: () => void;
  onRestartKeep: () => void;
  onRestartFull: () => void;
  onSpawnRandomWave: () => void;
}

export const CombatHud: React.FC<CombatHudProps> = ({
  hud,
  showAdaptation,
  showSpawner,
  touchMode,
  muted,
  onToggleAdaptation,
  onToggleSpawner,
  onToggleTouch,
  onToggleMute,
  onOpenControls,
  onTriggerAction,
  onCycleTarget,
  onRestartKeep,
  onRestartFull,
  onSpawnRandomWave,
}) => {
  const [visibleToastId, setVisibleToastId] = useState<number | null>(null);

  useEffect(() => {
    if (!hud.recentWheelEvent) return;
    setVisibleToastId(hud.recentWheelEvent.id);
    const t = window.setTimeout(() => {
      setVisibleToastId((prev) => (prev === hud.recentWheelEvent?.id ? null : prev));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [hud.recentWheelEvent?.id]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ultPct = hud.ultimateActive
    ? (hud.ultimateRemaining / hud.ultimateDuration) * 100
    : hud.ultimateCharge;

  const activeAdapts = hud.categories.filter((c) => c.stage > 0);
  const showToast = hud.recentWheelEvent && visibleToastId === hud.recentWheelEvent.id;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP BAR ROW */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Mahoraga Health, Ultimate & Active Adaptation Indicators */}
        <div className="w-[290px] max-w-[42vw] bg-[#0b0d12]/88 border border-white/12 rounded-xl p-3 pointer-events-auto">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="font-display text-xs sm:text-sm font-bold tracking-wide text-slate-100 whitespace-nowrap truncate">
              Mahoraga
            </span>
            <span className="font-mono-num text-xs text-slate-300 shrink-0">
              {hud.hp} / {hud.maxHp}
            </span>
          </div>

          <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-white/10 mb-2">
            <div
              className="h-full transition-all duration-150 bg-gradient-to-r from-red-700 to-rose-500"
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {/* Ultimate Meter */}
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className={hud.ultimateActive ? 'text-amber-300 font-semibold' : 'text-slate-400'}>
              {hud.ultimateActive
                ? `Complete Adaptation (${hud.ultimateRemaining.toFixed(1)}s)`
                : 'Ultimate Gauge'}
            </span>
            <span className="font-mono-num text-amber-300 font-semibold">
              {hud.ultimateActive ? 'ACTIVE' : `${hud.ultimateCharge}%`}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden border border-white/10">
            <div
              className={`h-full transition-all duration-150 ${
                hud.ultimateActive || hud.ultimateCharge >= 100 ? 'bg-amber-400' : 'bg-amber-600'
              }`}
              style={{ width: `${Math.min(100, ultPct)}%` }}
            />
          </div>

          {/* Active Buffs & Adaptation Summary */}
          <div className="mt-2 pt-2 border-t border-white/8 flex items-center justify-between gap-2 text-[11px]">
            <button
              onClick={onToggleAdaptation}
              className="text-left text-slate-300 hover:text-amber-300 transition-colors cursor-pointer truncate"
            >
              Adapted: <span className="font-mono-num text-amber-300 font-semibold">{hud.completedCount}/10</span>
              {activeAdapts.length > 0 && ` · ${activeAdapts.length} Tracked`}
            </button>
            {hud.positiveEnergyActive && (
              <span className="font-mono-num text-amber-200 font-semibold shrink-0">
                Positive {hud.positiveEnergyRemaining.toFixed(1)}s
              </span>
            )}
          </div>

          {activeAdapts.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {activeAdapts.slice(0, 6).map((cat) => (
                <span
                  key={cat.category}
                  className="text-[10px] font-mono-num text-slate-200 flex items-center gap-1"
                  title={`${cat.label}: Stage ${cat.stage}/5 (${Math.round(cat.resistance * 100)}% RES)`}
                >
                  <span
                    className="w-2 h-2 rounded-xs inline-block"
                    style={{ backgroundColor: cat.stage >= 5 ? '#facc15' : cat.color }}
                  />
                  {cat.label.slice(0, 4)} {cat.stage >= 5 ? 'MAX' : `S${cat.stage}`}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Top-Center: Locked / Selected Enemy Bar */}
        <div className="hidden md:flex flex-col items-center gap-2 max-w-[340px] w-full">
          {hud.lockedTarget ? (
            <div className="w-full bg-[#0b0d12]/88 border border-white/12 rounded-xl px-3.5 py-2.5 pointer-events-auto">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: hud.lockedTarget.color }}
                  />
                  <span className="font-display text-xs font-bold text-slate-100 truncate">
                    {hud.lockedTarget.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num text-[11px] text-slate-300">
                    {hud.lockedTarget.hp}/{hud.lockedTarget.maxHp}
                  </span>
                  {hud.activeNpcs.length > 1 && (
                    <button
                      onClick={onCycleTarget}
                      className="p-1 rounded bg-white/8 hover:bg-white/15 text-slate-300 hover:text-amber-300 cursor-pointer"
                      title="Switch Locked Target"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-white/10">
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.max(0, (hud.lockedTarget.hp / hud.lockedTarget.maxHp) * 100)}%`,
                    backgroundColor: hud.lockedTarget.color,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1">
                <span className="truncate">{hud.lockedTarget.role}</span>
                <span className="font-mono-num shrink-0 ml-2">{hud.lockedTarget.distance.toFixed(1)}m</span>
              </div>
            </div>
          ) : (
            <div className="bg-[#0b0d12]/85 border border-white/10 rounded-lg px-3.5 py-1.5 text-xs text-slate-400">
              No Active Opponents · Open Spawner to Summon Enemies
            </div>
          )}

          {/* Wheel Reaction Banner */}
          {showToast && hud.recentWheelEvent && (
            <div className="bg-[#0d1017]/95 border border-amber-400/50 rounded-lg px-4 py-2 text-center shadow-lg">
              <div className="font-display text-xs font-bold" style={{ color: hud.recentWheelEvent.color }}>
                {hud.recentWheelEvent.title}
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5">{hud.recentWheelEvent.subtitle}</div>
            </div>
          )}
        </div>

        {/* Top-Right: Tactical Controls & Active NPC Count */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 pointer-events-auto">
          <div className="bg-[#0b0d12]/88 border border-white/12 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 font-mono-num hidden sm:flex items-center gap-2">
            <span>{hud.activeNpcs.length} Active</span>
            <span className="text-slate-600">·</span>
            <span className="capitalize text-amber-300">{hud.difficulty}</span>
          </div>

          <button
            onClick={onToggleAdaptation}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showAdaptation
                ? 'bg-amber-500 text-slate-950 border-amber-300'
                : 'bg-[#0b0d12]/88 text-slate-100 border-white/15 hover:border-amber-400/50'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Adaptation</span>
          </button>

          <button
            onClick={onToggleSpawner}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              showSpawner
                ? 'bg-amber-500 text-slate-950 border-amber-300'
                : 'bg-[#0b0d12]/88 text-slate-100 border-white/15 hover:border-amber-400/50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Spawner</span>
          </button>

          <button
            onClick={onToggleTouch}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              touchMode
                ? 'bg-amber-500 text-slate-950 border-amber-300'
                : 'bg-[#0b0d12]/88 text-slate-300 border-white/15 hover:text-white'
            }`}
            title="Toggle Mobile Touch Controls"
            aria-label="Toggle Mobile Touch Controls"
          >
            <Smartphone className="w-4 h-4" />
          </button>

          <button
            onClick={onOpenControls}
            className="p-2 rounded-lg bg-[#0b0d12]/88 border border-white/15 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Controls & Abilities"
            aria-label="Controls Help"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            onClick={onToggleMute}
            className="p-2 rounded-lg bg-[#0b0d12]/88 border border-white/15 text-slate-300 hover:text-white transition-colors cursor-pointer"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label="Toggle Audio"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* ULTIMATE CINEMATIC BANNER */}
      {hud.isUltimateIntro && (
        <div className="self-center bg-[#090b10]/90 border border-amber-400/60 px-6 py-3 rounded-xl text-center">
          <div className="font-display text-lg sm:text-2xl font-extrabold tracking-widest text-amber-400">
            COMPLETE ADAPTATION
          </div>
          <div className="text-xs text-slate-300 mt-0.5">
            Eight-Handled Sword Divergent Sila Divine General Mahoraga
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT OVERLAY */}
      {(hud.battleStatus === 'victory' || hud.battleStatus === 'defeat') && (
        <div className="fixed inset-0 z-30 bg-black/65 flex items-center justify-center p-4 pointer-events-auto">
          <div className="w-full max-w-md bg-[#0d1017] border border-white/15 rounded-2xl p-6 text-center shadow-2xl">
            <h2
              className={`font-display text-2xl font-extrabold tracking-wide ${
                hud.battleStatus === 'victory' ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {hud.battleStatus === 'victory' ? 'Opponents Vanquished' : 'Mahoraga Defeated'}
            </h2>
            <p className="text-xs text-slate-400 mt-1.5">
              {hud.battleStatus === 'victory'
                ? 'All active threats in the Shibuya plaza have been eliminated. Completed adaptations remain active for this battle.'
                : 'The Wheel ceased turning. You may restart the encounter or reset all adaptation data.'}
            </p>

            <div className="grid grid-cols-3 gap-2 my-5 p-3 rounded-xl bg-white/[0.03] border border-white/10 text-center">
              <div>
                <div className="font-mono-num text-lg font-bold text-slate-100">{hud.totalDefeated}</div>
                <div className="text-[11px] text-slate-400">Defeated</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-amber-300">{hud.completedCount}/10</div>
                <div className="text-[11px] text-slate-400">Adapted</div>
              </div>
              <div>
                <div className="font-mono-num text-lg font-bold text-slate-100">{hud.totalDamageMitigated}</div>
                <div className="text-[11px] text-slate-400">Blocked DMG</div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {hud.battleStatus === 'victory' && (
                <button
                  onClick={onSpawnRandomWave}
                  className="w-full py-2.5 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Swords className="w-4 h-4" />
                  Summon Next Random 3-Enemy Wave
                </button>
              )}
              <button
                onClick={onRestartKeep}
                className="w-full py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <SlidersHorizontal className="w-4 h-4" />
                Restart Duel (Keep Adaptations)
              </button>
              <button
                onClick={onRestartFull}
                className="w-full py-2.5 px-4 rounded-lg bg-red-950/70 hover:bg-red-900/80 border border-red-500/30 text-red-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                Reset Adaptations & New Battle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM DESKTOP COMBAT ABILITY DOCK */}
      {!touchMode && (
        <div className="flex flex-col items-center gap-1.5">
          <div className="text-[11px] text-slate-400 hidden sm:block">
            Click arena to engage mouse look · WASD Move · Shift Sprint · Space Jump · Tab Target Lock
          </div>

          <div className="bg-[#0b0d12]/90 border border-white/12 rounded-xl px-2.5 py-2 flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <AbilityButton
              keycap="LMB"
              label="Slash"
              ready={true}
              remaining={0}
              onClick={() => onTriggerAction('light_attack')}
            />
            <AbilityButton
              keycap="RMB"
              label="Heavy"
              ready={true}
              remaining={0}
              onClick={() => onTriggerAction('heavy_attack')}
            />
            <div className="w-px h-9 bg-white/10 mx-0.5" />
            <AbilityButton
              keycap="Q"
              label="Divine Cleave"
              ready={hud.cooldowns.cleave.ready}
              remaining={hud.cooldowns.cleave.remaining}
              onClick={() => onTriggerAction('cleave')}
            />
            <AbilityButton
              keycap="E"
              label="Adaptive Strike"
              ready={hud.cooldowns.strike.ready}
              remaining={hud.cooldowns.strike.remaining}
              onClick={() => onTriggerAction('strike')}
            />
            <AbilityButton
              keycap="R"
              label="Positive Sword"
              ready={hud.cooldowns.positive.ready}
              remaining={hud.cooldowns.positive.remaining}
              active={hud.positiveEnergyActive}
              onClick={() => onTriggerAction('positive')}
            />
            <AbilityButton
              keycap="F"
              label="Wheel Analysis"
              ready={hud.cooldowns.adapt.ready}
              remaining={hud.cooldowns.adapt.remaining}
              onClick={() => onTriggerAction('adapt')}
            />
            <div className="w-px h-9 bg-white/10 mx-0.5" />
            <button
              onClick={() => onTriggerAction('ultimate')}
              disabled={!hud.cooldowns.ultimate.ready}
              className={`min-w-[94px] px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                hud.ultimateActive
                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                  : hud.cooldowns.ultimate.ready
                  ? 'bg-amber-500/20 hover:bg-amber-500/35 text-amber-300 border-amber-400/60'
                  : 'bg-white/[0.03] text-slate-500 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-num font-bold">
                <span>G</span>
                <Sparkles className="w-3 h-3" />
              </div>
              <div className="text-[11px] font-semibold whitespace-nowrap mt-0.5">
                {hud.ultimateActive
                  ? `${hud.ultimateRemaining.toFixed(0)}s ULT`
                  : hud.cooldowns.ultimate.ready
                  ? 'Ultimate'
                  : `${hud.ultimateCharge}%`}
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface AbilityButtonProps {
  keycap: string;
  label: string;
  ready: boolean;
  remaining: number;
  active?: boolean;
  onClick: () => void;
}

const AbilityButton: React.FC<AbilityButtonProps> = ({
  keycap,
  label,
  ready,
  remaining,
  active,
  onClick,
}) => (
  <button
    onClick={onClick}
    className={`min-w-[74px] sm:min-w-[84px] px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
      active
        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
        : ready
        ? 'bg-white/[0.04] hover:bg-white/[0.1] border-white/12 text-slate-100'
        : 'bg-black/40 border-white/8 text-slate-500'
    }`}
  >
    <div className="flex items-center justify-between text-[10px] font-mono-num">
      <span className="text-amber-400 font-bold">{keycap}</span>
      {!ready && <span className="text-slate-300">{remaining.toFixed(1)}s</span>}
    </div>
    <div className="text-[11px] font-medium whitespace-nowrap truncate mt-0.5">{label}</div>
  </button>
);
