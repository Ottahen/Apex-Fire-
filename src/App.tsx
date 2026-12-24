import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MatchSummaryModal, PauseModal } from './components/Overlays';
import { TitleScreen } from './components/TitleScreen';
import { ApexFire3DEngine } from './game/engine3d';
import { loadCareerStats, recordMatchStats, saveCareerStats } from './game/storage';
import {
  CareerStats,
  Difficulty,
  GameMode,
  HudSnapshot,
  VirtualInputState,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ApexFire3DEngine | null>(null);

  const [stats, setStats] = useState<CareerStats>(() => loadCareerStats());
  const [mode, setMode] = useState<GameMode>('battle_royale');
  const [difficulty, setDifficulty] = useState<Difficulty>('veteran');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [isTouchMode, setIsTouchMode] = useState(false);
  const [webglLost, setWebglLost] = useState(false);

  const gameState = hud?.gameState ?? 'TITLE_MENU';

  useEffect(() => {
    const coarse = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    setIsTouchMode(coarse);
  }, []);

  useEffect(() => {
    const mountEl = mountRef.current;
    const overlayEl = overlayRef.current;
    if (!mountEl || !overlayEl) return;

    const engine = new ApexFire3DEngine(
      mountEl,
      overlayEl,
      (snapshot) => setHud(snapshot),
      (endSnapshot) => {
        setStats((prev) =>
          recordMatchStats(prev, {
            placement: endSnapshot.placement,
            kills: endSnapshot.kills,
            damageDealt: endSnapshot.damageDealt,
            victory: endSnapshot.victory,
          })
        );
      },
      stats.muted,
      () => setWebglLost(true)
    );
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // Mount 3D engine once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setTouchMode(isTouchMode);
  }, [isTouchMode]);

  const handleToggleMute = useCallback(() => {
    setStats((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveCareerStats(next);
      engineRef.current?.setMuted(next.muted);
      return next;
    });
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startMatch(mode, difficulty);
  }, [mode, difficulty]);

  const handleVirtualInput = useCallback((input: Partial<VirtualInputState>) => {
    engineRef.current?.setVirtualInput(input);
  }, []);

  return (
    <main
      onContextMenu={(e) => e.preventDefault()}
      className="relative h-screen w-screen overflow-hidden bg-[#12161B]"
    >
      {/* Dedicated WebGL Mount Container (never unmounted on HUD updates) */}
      <div
        ref={mountRef}
        className={`h-full w-full ${
          gameState === 'PLAYING' && !isTouchMode
            ? hud?.pointerLocked
              ? 'cursor-none'
              : 'cursor-crosshair'
            : 'cursor-default'
        }`}
      />

      {/* Lightweight 2D Overlay Canvas for Minimap, Reticle & 3D-Projected Floating Numbers */}
      <canvas
        ref={overlayRef}
        className="pointer-events-none fixed inset-0 z-[5] h-full w-full"
      />

      {/* WebGL Context Lost graceful fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#12161B] p-8 text-center">
          <div className="max-w-sm border border-white/15 bg-[#181D24] p-7">
            <h2 className="font-display text-3xl font-bold text-[#F8F6F2]">
              Display Interrupted
            </h2>
            <p className="mt-2 text-sm text-[#C8C2B6]">
              The 3D graphics context was reset. Reload to continue playing Apex Fire.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 bg-[#F97316] px-6 py-2.5 text-sm font-semibold text-[#12161B]"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Title Screen */}
      {gameState === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-20">
          <TitleScreen
            mode={mode}
            difficulty={difficulty}
            stats={stats}
            onModeChange={setMode}
            onDifficultyChange={setDifficulty}
            onStart={handleStart}
            onToggleMute={handleToggleMute}
          />
        </div>
      )}

      {/* Active Gameplay HUD */}
      {gameState === 'PLAYING' && hud && (
        <GameHud
          hud={hud}
          muted={stats.muted}
          isTouchMode={isTouchMode}
          onPause={() => engineRef.current?.setPaused(true)}
          onToggleMute={handleToggleMute}
          onCycleCamera={() => engineRef.current?.cycleCameraMode()}
          onSelectSlot={(slot) => engineRef.current?.selectWeaponSlot(slot)}
          onQuickHeal={() => engineRef.current?.triggerQuickHeal()}
          onReload={() => engineRef.current?.triggerReload()}
          onDash={() => engineRef.current?.triggerDash()}
          onPickup={() => engineRef.current?.triggerPickup()}
          onVirtualInput={handleVirtualInput}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'PAUSED' && (
        <PauseModal
          onResume={() => engineRef.current?.setPaused(false)}
          onRestart={handleStart}
          onMainMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Match End Summary */}
      {gameState === 'GAME_OVER' && hud && (
        <MatchSummaryModal
          hud={hud}
          onPlayAgain={handleStart}
          onMainMenu={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
