import React, { useState } from 'react';
import { RefreshCw, Swords, Trash2, Users, X } from 'lucide-react';
import { DIFFICULTY_CONFIGS, Difficulty, NPC_ARCHETYPES, NpcArchetype } from '../game/types';

interface SpawnerDrawerProps {
  open: boolean;
  onClose: () => void;
  difficulty: Difficulty;
  activeCount: number;
  onDifficultyChange: (d: Difficulty) => void;
  onSpawnNpc: (arch: NpcArchetype, count: number) => void;
  onSpawnSquad: (preset: 'elemental' | 'synergy' | 'random4' | 'all8') => void;
  onClearAll: () => void;
  onRestartEncounter: () => void;
}

export const SpawnerDrawer: React.FC<SpawnerDrawerProps> = ({
  open,
  onClose,
  difficulty,
  activeCount,
  onDifficultyChange,
  onSpawnNpc,
  onSpawnSquad,
  onClearAll,
  onRestartEncounter,
}) => {
  const [batchCount, setBatchCount] = useState<number>(1);

  if (!open) return null;

  return (
    <aside className="fixed top-16 right-4 bottom-24 w-[380px] max-w-[92vw] z-30 bg-[#0d1017]/95 border border-white/12 rounded-xl shadow-2xl flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div>
          <h2 className="font-display text-sm font-bold tracking-wide text-amber-400">
            Combat Spawner & Difficulty
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
            {activeCount} Active Opponents · 8 Archetypes Ready
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close Spawner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Difficulty Selector */}
      <div className="px-4 py-3 border-b border-white/10 bg-black/25">
        <div className="text-xs font-medium text-slate-300 mb-2">Combat Difficulty</div>
        <div className="grid grid-cols-4 gap-1.5">
          {(['easy', 'normal', 'hard', 'extreme'] as Difficulty[]).map((d) => (
            <button
              key={d}
              onClick={() => onDifficultyChange(d)}
              className={`py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                difficulty === d
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {DIFFICULTY_CONFIGS[d].label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-5">
        {/* Squad Presets */}
        <section>
          <h3 className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            Multi-Enemy Squad Presets
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onSpawnSquad('elemental')}
              className="py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-slate-100">Elemental Trio</div>
              <div className="text-[11px] text-slate-400">Pyro · Electro · Ice</div>
            </button>
            <button
              onClick={() => onSpawnSquad('synergy')}
              className="py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-slate-100">Synergy Trio</div>
              <div className="text-[11px] text-slate-400">Gravity · Bruiser · Demo</div>
            </button>
            <button
              onClick={() => onSpawnSquad('random4')}
              className="py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-left transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-slate-100">Random 4-Squad</div>
              <div className="text-[11px] text-slate-400">Mixed ambush team</div>
            </button>
            <button
              onClick={() => onSpawnSquad('all8')}
              className="py-2 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-left transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-amber-300">All 8 Gauntlet</div>
              <div className="text-[11px] text-amber-200/70">Full adaptation test</div>
            </button>
          </div>
        </section>

        {/* Individual NPC Spawning */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5 text-amber-400" />
              Spawn Specific Archetypes
            </h3>
            <div className="flex items-center gap-1 bg-white/5 rounded-md p-0.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  onClick={() => setBatchCount(n)}
                  className={`px-2 py-0.5 text-[11px] font-mono-num rounded transition-colors cursor-pointer ${
                    batchCount === n ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {n}x
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {NPC_ARCHETYPES.map((arch) => (
              <div
                key={arch.id}
                className="p-2.5 rounded-lg bg-white/[0.03] border border-white/8 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: arch.color }} />
                    <span className="text-xs font-semibold text-slate-100 truncate">{arch.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{arch.role}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Tests: {arch.primaryCategories.join(' · ')}
                  </div>
                </div>
                <button
                  onClick={() => onSpawnNpc(arch.id, batchCount)}
                  className="px-3 py-1.5 rounded-md bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-slate-100 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                >
                  Spawn {batchCount > 1 ? `(${batchCount})` : ''}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Clear & Restart Actions */}
      <div className="p-3 border-t border-white/10 bg-black/30 grid grid-cols-2 gap-2">
        <button
          onClick={onClearAll}
          className="py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear All NPCs
        </button>
        <button
          onClick={onRestartEncounter}
          className="py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Restart Duel
        </button>
      </div>
    </aside>
  );
};
