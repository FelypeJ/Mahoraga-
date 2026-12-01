import React from 'react';
import { RotateCcw, Shield, Sliders, X } from 'lucide-react';
import { CategoryAdaptationState, DAMAGE_CATEGORIES, PatternAdaptationState } from '../game/types';

interface AdaptationDrawerProps {
  open: boolean;
  onClose: () => void;
  categories: CategoryAdaptationState[];
  patterns: PatternAdaptationState[];
  multiplier: number;
  onMultiplierChange: (val: number) => void;
  onResetAdaptations: () => void;
  totalMitigated: number;
}

const STAGE_LABELS = ['Locked', 'Exposed', 'Reacting', 'Partial Res', 'Major Res', 'Complete'];
const PATTERN_LABELS = ['Unlearned', 'Tracking', 'Counter Active', 'Mastered'];

export const AdaptationDrawer: React.FC<AdaptationDrawerProps> = ({
  open,
  onClose,
  categories,
  patterns,
  multiplier,
  onMultiplierChange,
  onResetAdaptations,
  totalMitigated,
}) => {
  if (!open) return null;

  const completedCount = categories.filter((c) => c.stage >= 5).length;

  return (
    <aside className="fixed top-16 right-4 bottom-24 w-[370px] max-w-[92vw] z-30 bg-[#0d1017]/95 border border-white/12 rounded-xl shadow-2xl flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div>
          <h2 className="font-display text-sm font-bold tracking-wide text-amber-400">
            Wheel of Adaptation Matrix
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 font-mono-num">
            {completedCount}/10 Complete · {totalMitigated} DMG Mitigated
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Close Adaptation Matrix"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Configurable Adaptation Speed */}
      <div className="px-4 py-3 border-b border-white/10 bg-black/25">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-slate-300 flex items-center gap-1.5 font-medium">
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            Adaptation Speed Multiplier
          </span>
          <span className="font-mono-num text-amber-300 font-semibold">{multiplier.toFixed(1)}x</span>
        </div>
        <input
          type="range"
          min={0.5}
          max={3.0}
          step={0.25}
          value={multiplier}
          onChange={(e) => onMultiplierChange(parseFloat(e.target.value))}
          className="w-full accent-amber-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
        />
        <div className="flex justify-between text-[11px] text-slate-500 mt-1">
          <span>Endurance (0.5x)</span>
          <span>Balanced (1.0x)</span>
          <span>Rapid (3.0x)</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-5">
        {/* 10 Damage Categories */}
        <section>
          <h3 className="text-xs font-semibold text-slate-300 tracking-wide mb-2.5">
            Damage Categories (Battle-Persistent)
          </h3>
          <div className="space-y-2.5">
            {categories.map((cat) => {
              const meta = DAMAGE_CATEGORIES.find((m) => m.id === cat.category)!;
              const isLocked = cat.stage === 0;
              const isComplete = cat.stage >= 5;

              return (
                <div
                  key={cat.category}
                  className="p-2.5 rounded-lg bg-white/[0.03] border border-white/8"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: isLocked ? '#475569' : cat.color }}
                      />
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {cat.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono-num shrink-0">
                      <span
                        className={
                          isComplete
                            ? 'text-amber-300 font-semibold'
                            : isLocked
                            ? 'text-slate-500'
                            : 'text-slate-200'
                        }
                      >
                        {STAGE_LABELS[cat.stage]}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-300">{Math.round(cat.resistance * 100)}% RES</span>
                    </div>
                  </div>

                  <div className="w-full h-1.5 bg-slate-800/90 rounded-full overflow-hidden">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${Math.min(100, Math.round(cat.progress))}%`,
                        backgroundColor: isComplete ? '#facc15' : cat.color,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
                    <span className="truncate">{isComplete ? meta.visualNote : `Stage ${cat.stage}/5`}</span>
                    <span className="font-mono-num shrink-0">{cat.exposures} hits</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4 Attack Pattern Recognitions */}
        <section>
          <h3 className="text-xs font-semibold text-slate-300 tracking-wide mb-2.5 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            Intelligent Pattern Recognition
          </h3>
          <div className="space-y-2">
            {patterns.map((pat) => (
              <div key={pat.pattern} className="p-2.5 rounded-lg bg-white/[0.03] border border-white/8">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-100">{pat.label}</span>
                  <span
                    className={`font-mono-num text-[11px] ${
                      pat.level >= 2 ? 'text-amber-300 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {PATTERN_LABELS[pat.level]}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mb-1.5">
                  <div
                    className="h-full bg-amber-400 transition-all duration-200"
                    style={{ width: `${Math.round(pat.progress)}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  {pat.level >= 2 ? pat.counterEffect : pat.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="p-3 border-t border-white/10 bg-black/30">
        <button
          onClick={onResetAdaptations}
          className="w-full py-2 px-3 rounded-lg bg-red-950/70 hover:bg-red-900/80 border border-red-500/30 text-red-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Adaptation Memory
        </button>
      </div>
    </aside>
  );
};
