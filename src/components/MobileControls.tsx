import React, { useRef, useState } from 'react';
import { CombatActionKey } from '../game/combatEngine';
import { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, y: number, sprint: boolean) => void;
  onAction: (action: CombatActionKey) => void;
  onRotateCamera: (dx: number, dy: number) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMove,
  onAction,
  onRotateCamera,
}) => {
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const [sprint, setSprint] = useState(false);
  const stickRef = useRef<HTMLDivElement | null>(null);
  const camTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const handleStickTouch = (e: React.TouchEvent) => {
    const el = stickRef.current;
    if (!el || e.touches.length === 0) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const touch = e.touches[0];
    const maxR = 42;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobPos({ x: dx, y: dy });
    onMove(dx / maxR, -dy / maxR, sprint || dist > maxR * 0.85);
  };

  const resetStick = () => {
    setKnobPos({ x: 0, y: 0 });
    onMove(0, 0, false);
  };

  const handleCamStart = (e: React.TouchEvent) => {
    if (e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    camTouchRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
  };

  const handleCamMove = (e: React.TouchEvent) => {
    if (!camTouchRef.current) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === camTouchRef.current.id) {
        const dx = t.clientX - camTouchRef.current.x;
        const dy = t.clientY - camTouchRef.current.y;
        camTouchRef.current.x = t.clientX;
        camTouchRef.current.y = t.clientY;
        onRotateCamera(dx * 1.4, dy * 1.4);
      }
    }
  };

  return (
    <>
      {/* Right-half touch camera drag surface */}
      <div
        className="fixed top-16 right-0 bottom-48 left-1/2 z-10 pointer-events-auto"
        onTouchStart={handleCamStart}
        onTouchMove={handleCamMove}
        onTouchEnd={() => (camTouchRef.current = null)}
      />

      {/* Left Virtual Analog Joystick */}
      <div className="fixed bottom-6 left-5 z-20 flex items-end gap-3 pointer-events-auto">
        <div
          ref={stickRef}
          onTouchStart={handleStickTouch}
          onTouchMove={handleStickTouch}
          onTouchEnd={resetStick}
          onTouchCancel={resetStick}
          className="w-28 h-28 rounded-full bg-[#0d1017]/80 border border-white/20 flex items-center justify-center relative touch-none"
        >
          <div
            className="w-11 h-11 rounded-full bg-amber-400/90 border-2 border-white/70 shadow-lg"
            style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
          />
        </div>
        <button
          onClick={() => {
            const next = !sprint;
            setSprint(next);
            onMove(knobPos.x / 42, -knobPos.y / 42, next);
          }}
          className={`min-w-[52px] min-h-[44px] px-3 rounded-lg text-xs font-bold border ${
            sprint ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-[#0d1017]/85 text-slate-200 border-white/15'
          }`}
        >
          Sprint
        </button>
      </div>

      {/* Right Ability & Combat Touch Cluster */}
      <div className="fixed bottom-5 right-5 z-20 flex flex-col items-end gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            onClick={() => onAction('lock_on')}
            className={`min-w-[54px] min-h-[44px] px-2.5 rounded-lg text-xs font-semibold border ${
              hud.lockedTarget ? 'bg-amber-500/25 border-amber-400 text-amber-200' : 'bg-[#0d1017]/85 border-white/15 text-slate-200'
            }`}
          >
            Lock
          </button>
          <button
            onClick={() => onAction('jump')}
            className="min-w-[54px] min-h-[44px] px-2.5 rounded-lg bg-[#0d1017]/85 border border-white/15 text-xs font-semibold text-slate-200"
          >
            Jump
          </button>
          <button
            onClick={() => onAction('ultimate')}
            disabled={!hud.cooldowns.ultimate.ready}
            className={`min-w-[64px] min-h-[44px] px-3 rounded-lg text-xs font-bold border ${
              hud.cooldowns.ultimate.ready
                ? 'bg-amber-500 text-slate-950 border-amber-300'
                : 'bg-[#0d1017]/75 text-slate-500 border-white/10'
            }`}
          >
            ULT
          </button>
        </div>

        <div className="flex items-center gap-2">
          {(
            [
              { key: 'cleave', label: 'Cleave', cd: hud.cooldowns.cleave },
              { key: 'strike', label: 'Strike', cd: hud.cooldowns.strike },
              { key: 'positive', label: 'Sword', cd: hud.cooldowns.positive },
              { key: 'adapt', label: 'Adapt', cd: hud.cooldowns.adapt },
            ] as const
          ).map((btn) => (
            <button
              key={btn.key}
              onClick={() => onAction(btn.key)}
              disabled={!btn.cd.ready}
              className={`min-w-[56px] min-h-[46px] px-2 rounded-lg text-[11px] font-semibold border flex flex-col items-center justify-center ${
                btn.cd.ready
                  ? 'bg-[#0d1017]/90 border-amber-400/40 text-amber-200'
                  : 'bg-[#0d1017]/70 border-white/10 text-slate-500'
              }`}
            >
              <span>{btn.label}</span>
              {!btn.cd.ready && <span className="font-mono-num text-[10px]">{btn.cd.remaining.toFixed(0)}s</span>}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onAction('heavy_attack')}
            className="min-w-[74px] min-h-[52px] px-3 rounded-xl bg-[#151923]/90 border border-white/25 text-xs font-bold text-slate-100"
          >
            Heavy
          </button>
          <button
            onClick={() => onAction('light_attack')}
            className="min-w-[86px] min-h-[56px] px-4 rounded-xl bg-amber-500 border border-amber-300 text-sm font-bold text-slate-950 shadow-lg"
          >
            Attack
          </button>
        </div>
      </div>
    </>
  );
};
