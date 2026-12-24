import { Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { CareerStats, Difficulty, GameMode } from '../game/types';

const EMBLEM_IMG = '/src/assets/images/x_bay_emblem_1798119298684.jpg';

interface TitleScreenProps {
  mode: GameMode;
  difficulty: Difficulty;
  stats: CareerStats;
  onModeChange: (mode: GameMode) => void;
  onDifficultyChange: (diff: Difficulty) => void;
  onStart: () => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  mode,
  difficulty,
  stats,
  onModeChange,
  onDifficultyChange,
  onStart,
  onToggleMute,
}: TitleScreenProps) {
  const [emblemLoaded, setEmblemLoaded] = useState(true);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Measured left contrast scrim letting the live 3D X Bay world shine on the right */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(96deg, rgba(14,18,22,0.88) 0%, rgba(14,18,22,0.68) 38%, rgba(14,18,22,0.16) 72%, rgba(14,18,22,0.28) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
        style={{
          background: 'linear-gradient(to top, rgba(14,18,22,0.82), transparent)',
        }}
      />

      {/* Top utility bar */}
      <div className="relative z-10 flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-3">
          {emblemLoaded ? (
            <img
              src={EMBLEM_IMG}
              alt="X Bay emblem"
              referrerPolicy="no-referrer"
              onError={() => setEmblemLoaded(false)}
              className="h-9 w-9 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center bg-[#F97316] font-display text-lg font-bold text-[#12161B]">
              X
            </div>
          )}
          <span className="font-display text-xl font-semibold tracking-wide text-[#F1EFEA] whitespace-nowrap">
            X Bay
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={stats.muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-10 w-10 items-center justify-center border border-white/20 bg-[#12161B]/80 text-[#F1EFEA] transition-colors hover:border-white/40 hover:bg-[#1D232A]"
        >
          {stats.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Main asymmetric hero content */}
      <div className="relative z-10 flex h-[calc(100%-156px)] flex-col justify-center px-6 sm:px-10 lg:px-16">
        <div className="max-w-lg">
          <h1
            className="font-display font-bold leading-[0.88] tracking-tight text-[#F8F6F2]"
            style={{ fontSize: 'clamp(4rem, 9.5vw, 7.2rem)' }}
          >
            Apex Fire
          </h1>

          <p className="mt-3 text-base font-medium text-[#E0DBD0] sm:text-lg">
            By X Bay · Anime-style first-person 3D battle royale across the coastal compound.
          </p>

          <div className="mt-8 space-y-5">
            <div>
              <div className="mb-2 text-xs font-medium text-[#BDB7AB]">Mode</div>
              <div className="inline-flex border border-white/15 bg-[#12161B]/82 p-1">
                <button
                  type="button"
                  onClick={() => onModeChange('battle_royale')}
                  className={`px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    mode === 'battle_royale'
                      ? 'bg-[#F1EFEA] text-[#12161B]'
                      : 'text-[#C9C4B8] hover:text-white'
                  }`}
                >
                  Battle Royale (16)
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange('blitz_arena')}
                  className={`px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                    mode === 'blitz_arena'
                      ? 'bg-[#F1EFEA] text-[#12161B]'
                      : 'text-[#C9C4B8] hover:text-white'
                  }`}
                >
                  Blitz Arena (10)
                </button>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-medium text-[#BDB7AB]">Bot Difficulty</div>
              <div className="inline-flex border border-white/15 bg-[#12161B]/82 p-1">
                {(['recruit', 'veteran', 'apex'] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDifficultyChange(d)}
                    className={`px-4 py-2 text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                      difficulty === d
                        ? 'bg-[#F1EFEA] text-[#12161B]'
                        : 'text-[#C9C4B8] hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onStart}
                className="min-w-[220px] bg-[#F97316] px-8 py-4 font-display text-2xl font-bold tracking-wide text-[#12161B] transition-colors hover:bg-[#FB923C] active:bg-[#EA580C] whitespace-nowrap"
              >
                Play Match
              </button>
            </div>
          </div>

          {stats.matchesPlayed > 0 && (
            <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#D6D1C6] tabular-nums">
              <span>Wins: <strong className="text-[#F8F6F2]">{stats.wins}</strong></span>
              <span aria-hidden="true">·</span>
              <span>Eliminations: <strong className="text-[#F8F6F2]">{stats.totalKills}</strong></span>
              <span aria-hidden="true">·</span>
              <span>
                Best:{' '}
                <strong className="text-[#F8F6F2]">
                  {stats.bestPlacement ? `#${stats.bestPlacement}` : '—'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Peak Damage: <strong className="text-[#F8F6F2]">{stats.highestDamage}</strong></span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom concise controls guide */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 px-6 py-4 text-xs text-[#D0CAC0] sm:px-10">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>WASD Move</span>
          <span aria-hidden="true">·</span>
          <span>Mouse Look &amp; Shoot</span>
          <span aria-hidden="true">·</span>
          <span>Right-Click Aim</span>
          <span aria-hidden="true">·</span>
          <span>Space Dash</span>
          <span aria-hidden="true">·</span>
          <span>R Reload</span>
          <span aria-hidden="true">·</span>
          <span>Q Heal / Shield</span>
          <span aria-hidden="true">·</span>
          <span>E Swap Loot</span>
          <span aria-hidden="true">·</span>
          <span>1–3 Weapons</span>
          <span aria-hidden="true">·</span>
          <span>P Pause</span>
        </div>
        <div className="text-[#BDB7AB] whitespace-nowrap">© X Bay</div>
      </div>
    </div>
  );
}
