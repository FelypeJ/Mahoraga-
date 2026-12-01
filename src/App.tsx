import { useEffect, useRef, useState } from 'react';
import { AdaptationDrawer } from './components/AdaptationDrawer';
import { CombatHud } from './components/CombatHud';
import { ControlsModal } from './components/ControlsModal';
import { MobileControls } from './components/MobileControls';
import { SpawnerDrawer } from './components/SpawnerDrawer';
import { soundEngine } from './game/audio';
import { MahoragaCombatEngine } from './game/combatEngine';
import { HudSnapshot } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MahoragaCombatEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [showAdaptation, setShowAdaptation] = useState(false);
  const [showSpawner, setShowSpawner] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [muted, setMuted] = useState(false);
  const [touchMode, setTouchMode] = useState(() =>
    typeof window !== 'undefined' ? 'ontouchstart' in window && window.innerWidth < 900 : false
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new MahoragaCombatEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleCycleTarget = () => {
    if (!hud || hud.activeNpcs.length === 0) return;
    const idx = hud.lockedTarget
      ? hud.activeNpcs.findIndex((n) => n.id === hud.lockedTarget?.id)
      : -1;
    const next = hud.activeNpcs[(idx + 1) % hud.activeNpcs.length];
    engineRef.current?.selectTarget(next.id);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0d12]">
      {/* Isolated Three.js WebGL Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Combat HUD & Interactive Drawers */}
      {hud && (
        <>
          <CombatHud
            hud={hud}
            showAdaptation={showAdaptation}
            showSpawner={showSpawner}
            touchMode={touchMode}
            muted={muted}
            onToggleAdaptation={() => {
              setShowAdaptation((v) => !v);
              setShowSpawner(false);
            }}
            onToggleSpawner={() => {
              setShowSpawner((v) => !v);
              setShowAdaptation(false);
            }}
            onToggleTouch={() => setTouchMode((v) => !v)}
            onToggleMute={handleToggleMute}
            onOpenControls={() => setShowControls(true)}
            onTriggerAction={(act) => engineRef.current?.triggerAction(act)}
            onCycleTarget={handleCycleTarget}
            onRestartKeep={() => engineRef.current?.restartEncounter(false)}
            onRestartFull={() => engineRef.current?.restartEncounter(true)}
            onSpawnRandomWave={() => engineRef.current?.spawnSquad('random4')}
          />

          <AdaptationDrawer
            open={showAdaptation}
            onClose={() => setShowAdaptation(false)}
            categories={hud.categories}
            patterns={hud.patterns}
            multiplier={hud.adaptationMultiplier}
            onMultiplierChange={(val) => engineRef.current?.setAdaptationMultiplier(val)}
            onResetAdaptations={() => engineRef.current?.resetAdaptationsOnly()}
            totalMitigated={hud.totalDamageMitigated}
          />

          <SpawnerDrawer
            open={showSpawner}
            onClose={() => setShowSpawner(false)}
            difficulty={hud.difficulty}
            activeCount={hud.activeNpcs.length}
            onDifficultyChange={(d) => engineRef.current?.setDifficulty(d)}
            onSpawnNpc={(arch, count) => engineRef.current?.spawnNpc(arch, count)}
            onSpawnSquad={(preset) => engineRef.current?.spawnSquad(preset)}
            onClearAll={() => engineRef.current?.clearNpcs()}
            onRestartEncounter={() => engineRef.current?.restartEncounter(false)}
          />

          {touchMode && (
            <MobileControls
              hud={hud}
              onMove={(x, y, sprint) => engineRef.current?.setMobileMove(x, y, sprint)}
              onAction={(act) => engineRef.current?.triggerAction(act)}
              onRotateCamera={(dx, dy) => engineRef.current?.rotateCameraBy(dx, dy)}
            />
          )}

          <ControlsModal open={showControls} onClose={() => setShowControls(false)} />
        </>
      )}
    </main>
  );
}
