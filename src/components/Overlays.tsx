import { HudSnapshot } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export function PauseModal({ onResume, onRestart, onMainMenu }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0D1014]/78 p-6">
      <div className="w-full max-w-sm border border-white/15 bg-[#161B21] p-7">
        <h2 className="font-display text-4xl font-bold tracking-tight text-[#F8F6F2]">
          Paused
        </h2>
        <p className="mt-1 text-sm text-[#A8A297]">Apex Fire · X Bay</p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full bg-[#F97316] px-5 py-3 font-display text-xl font-bold tracking-wide text-[#12161B] transition-colors hover:bg-[#FB923C]"
          >
            Resume Match
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full border border-white/20 bg-[#1F252E] px-5 py-3 text-sm font-semibold text-[#F1EFEA] transition-colors hover:border-white/40 hover:bg-[#272E38]"
          >
            Restart
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full border border-white/10 px-5 py-3 text-sm font-medium text-[#C8C2B6] transition-colors hover:bg-white/5 hover:text-white"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface MatchSummaryModalProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function MatchSummaryModal({ hud, onPlayAgain, onMainMenu }: MatchSummaryModalProps) {
  const accuracy =
    hud.shotsFired > 0 ? Math.min(100, Math.round((hud.shotsHit / hud.shotsFired) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0D1014]/82 p-6">
      <div className="w-full max-w-md border border-white/15 bg-[#161B21] p-8">
        <div className="text-xs font-medium text-[#A8A297]">
          {hud.mode === 'battle_royale' ? 'Battle Royale' : 'Blitz Arena'} ·{' '}
          <span className="capitalize">{hud.difficulty}</span>
        </div>

        <h2
          className={`mt-1 font-display text-5xl font-bold leading-none tracking-tight ${
            hud.victory ? 'text-[#F97316]' : 'text-[#F8F6F2]'
          }`}
        >
          {hud.victory ? 'Victory' : 'Eliminated'}
        </h2>

        <p className="mt-2 text-sm text-[#C8C2B6]">
          {hud.victory
            ? 'Last combatant standing at X Bay.'
            : `Defeated by ${hud.eliminatedBy || 'Thermal Zone'}.`}
        </p>

        {/* Clean tabular stat grid */}
        <div className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-white/10 py-5 tabular-nums">
          <div>
            <div className="text-xs text-[#A8A297]">Placement</div>
            <div className="font-display text-3xl font-bold text-[#F8F6F2]">
              #{hud.placement}
              <span className="ml-1 text-base font-medium text-[#A8A297]">/{hud.totalCount}</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#A8A297]">Eliminations</div>
            <div className="font-display text-3xl font-bold text-[#F97316]">{hud.kills}</div>
          </div>
          <div>
            <div className="text-xs text-[#A8A297]">Damage Dealt</div>
            <div className="font-mono text-lg font-semibold text-[#F1EFEA]">{hud.damageDealt}</div>
          </div>
          <div>
            <div className="text-xs text-[#A8A297]">Accuracy</div>
            <div className="font-mono text-lg font-semibold text-[#F1EFEA]">{accuracy}%</div>
          </div>
          <div>
            <div className="text-xs text-[#A8A297]">Time Survived</div>
            <div className="font-mono text-lg font-semibold text-[#F1EFEA]">
              {formatDuration(hud.survivalTime)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#A8A297]">Crates Opened</div>
            <div className="font-mono text-lg font-semibold text-[#F1EFEA]">{hud.lootOpened}</div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 bg-[#F97316] px-6 py-3.5 font-display text-xl font-bold tracking-wide text-[#12161B] transition-colors hover:bg-[#FB923C]"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="border border-white/15 px-5 py-3.5 text-sm font-medium text-[#C8C2B6] transition-colors hover:border-white/35 hover:text-white"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
