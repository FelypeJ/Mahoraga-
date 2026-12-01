import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ControlsModalProps {
  open: boolean;
  onClose: () => void;
}

const KEYBINDS = [
  { key: 'WASD', action: 'Move (Walk / Run)' },
  { key: 'Shift', action: 'Sprint' },
  { key: 'Space', action: 'Jump' },
  { key: 'Mouse / Drag', action: 'Rotate Third-Person Camera' },
  { key: 'Scroll Wheel', action: 'Adjust Camera Distance' },
  { key: 'Tab', action: 'Toggle Target Lock-On' },
  { key: 'Left Click', action: '3-Hit Sword Combo' },
  { key: 'Right Click', action: 'Heavy Overhead Cleave' },
  { key: 'Q', action: 'Ability 1: Divine Cleave (Wide Energy Arc)' },
  { key: 'E', action: 'Ability 2: Adaptive Strike (Dash + 4-Arm Slam)' },
  { key: 'R', action: 'Ability 3: Positive Energy Sword Buff' },
  { key: 'F', action: 'Ability 4: Wheel of Adaptation Analysis Surge' },
  { key: 'G', action: 'Ultimate: Complete Adaptation (at 100%)' },
];

export const ControlsModal: React.FC<ControlsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#0d1017] border border-white/15 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-sm font-bold text-amber-400">Combat Controls & Abilities</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close Controls"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[75vh] overflow-y-auto custom-scroll space-y-2">
          {KEYBINDS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 py-1.5 border-b border-white/5 last:border-0 text-xs"
            >
              <span className="font-mono-num px-2 py-0.5 rounded bg-white/8 border border-white/12 text-amber-300 font-semibold whitespace-nowrap">
                {item.key}
              </span>
              <span className="text-slate-200 text-right">{item.action}</span>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-white/10 bg-black/30 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
          >
            Resume Combat
          </button>
        </div>
      </div>
    </div>
  );
};
