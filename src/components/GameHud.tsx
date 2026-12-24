import { Heart, Pause, Shield, Volume2, VolumeX, Zap } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { HudSnapshot, VirtualInputState } from '../game/types';
import { RARITY_COLOR } from '../game/weapons';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  isTouchMode: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onSelectSlot: (slot: number) => void;
  onQuickHeal: () => void;
  onReload: () => void;
  onDash: () => void;
  onPickup: () => void;
  onVirtualInput: (input: Partial<VirtualInputState>) => void;
}

export function GameHud({
  hud,
  muted,
  isTouchMode,
  onPause,
  onToggleMute,
  onCycleCamera,
  onSelectSlot,
  onQuickHeal,
  onReload,
  onDash,
  onPickup,
  onVirtualInput,
}: GameHudProps) {
  const activeWeapon = hud.slots[hud.activeSlot];

  // Touch stick state
  const moveOriginRef = useRef<{ x: number; y: number } | null>(null);
  const aimOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [moveKnob, setMoveKnob] = useState({ x: 0, y: 0 });
  const [aimKnob, setAimKnob] = useState({ x: 0, y: 0 });

  const handleMoveStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    moveOriginRef.current = { x: t.clientX, y: t.clientY };
  };
  const handleMoveDrag = (e: React.TouchEvent) => {
    if (!moveOriginRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - moveOriginRef.current.x;
    const dy = t.clientY - moveOriginRef.current.y;
    const maxR = 40;
    const d = Math.hypot(dx, dy);
    const nx = d > maxR ? (dx / d) * maxR : dx;
    const ny = d > maxR ? (dy / d) * maxR : dy;
    setMoveKnob({ x: nx, y: ny });
    onVirtualInput({ moveX: nx / maxR, moveY: ny / maxR });
  };
  const handleMoveEnd = () => {
    moveOriginRef.current = null;
    setMoveKnob({ x: 0, y: 0 });
    onVirtualInput({ moveX: 0, moveY: 0 });
  };

  const handleAimStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0];
    aimOriginRef.current = { x: t.clientX, y: t.clientY };
    onVirtualInput({ firing: true });
  };
  const handleAimDrag = (e: React.TouchEvent) => {
    if (!aimOriginRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - aimOriginRef.current.x;
    const dy = t.clientY - aimOriginRef.current.y;
    const maxR = 40;
    const d = Math.hypot(dx, dy);
    const nx = d > maxR ? (dx / d) * maxR : dx;
    const ny = d > maxR ? (dy / d) * maxR : dy;
    setAimKnob({ x: nx, y: ny });
    onVirtualInput({ aimX: nx / maxR, aimY: ny / maxR, firing: true });
  };
  const handleAimEnd = () => {
    aimOriginRef.current = null;
    setAimKnob({ x: 0, y: 0 });
    onVirtualInput({ aimX: 0, aimY: 0, firing: false });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Top-Left: Vitals & Consumables */}
      <div className="absolute left-4 top-4 w-56 sm:left-5 sm:top-5 sm:w-64">
        <div className="border border-white/15 bg-[#12161B]/88 p-3">
          {/* Shield */}
          <div className="flex items-center justify-between text-[11px] font-medium text-[#BAE6FD] tabular-nums">
            <span className="flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-[#38BDF8]" />
              Shield
            </span>
            <span>
              {hud.shield}/{hud.maxShield}
            </span>
          </div>
          <div className="mt-1 h-2 w-full bg-white/10">
            <div
              className="h-full bg-[#38BDF8] transition-[width] duration-75"
              style={{ width: `${Math.max(0, (hud.shield / hud.maxShield) * 100)}%` }}
            />
          </div>

          {/* Health */}
          <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-[#F1EFEA] tabular-nums">
            <span className="flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 text-[#10B981]" />
              Health
            </span>
            <span>
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
          <div className="mt-1 h-2.5 w-full bg-white/10">
            <div
              className={`h-full transition-[width] duration-75 ${
                hud.hp < 35 ? 'bg-[#EF4444]' : 'bg-[#10B981]'
              }`}
              style={{ width: `${Math.max(0, (hud.hp / hud.maxHp) * 100)}%` }}
            />
          </div>

          {/* Consumables & sector */}
          <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-[#C8C2B6] tabular-nums">
            <button
              type="button"
              onClick={onQuickHeal}
              className="pointer-events-auto flex items-center gap-2 transition-colors hover:text-white"
            >
              <span>Med {hud.medkits}</span>
              <span aria-hidden="true">·</span>
              <span>Plate {hud.shieldPlates}</span>
              <span className="font-mono text-[#F97316]">[Q]</span>
            </button>
            <span className="truncate pl-2 text-[#A8A297]">{hud.zoneLabel}</span>
          </div>
        </div>
      </div>

      {/* Top-Right: Match Status & Controls */}
      <div className="absolute right-4 top-4 flex flex-col items-end gap-2 sm:right-5 sm:top-5">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-4 border border-white/15 bg-[#12161B]/88 px-3.5 py-2 text-xs tabular-nums">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[#A8A297]">Alive</span>
              <span className="font-display text-xl font-bold leading-none text-[#F8F6F2]">
                {hud.aliveCount}
              </span>
            </div>
            <div className="h-4 w-px bg-white/15" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[#A8A297]">Kills</span>
              <span className="font-display text-xl font-bold leading-none text-[#F97316]">
                {hud.kills}
              </span>
            </div>
            <div className="hidden h-4 w-px bg-white/15 sm:block" />
            <div className="hidden items-baseline gap-1.5 sm:flex">
              <span className={hud.stormShrinking ? 'text-[#F97316]' : 'text-[#A8A297]'}>
                {hud.stormShrinking ? 'Closing' : `Ring ${hud.stormPhase}`}
              </span>
              <span className="font-mono text-xs font-semibold text-[#F8F6F2]">
                {hud.stormTimer}s
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto flex h-10 w-10 items-center justify-center border border-white/15 bg-[#12161B]/88 text-[#F1EFEA] transition-colors hover:border-white/40 hover:bg-[#1E242C]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="pointer-events-auto flex h-10 w-10 items-center justify-center border border-white/15 bg-[#12161B]/88 text-[#F1EFEA] transition-colors hover:border-white/40 hover:bg-[#1E242C]"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>

        {/* Kill Feed */}
        {hud.killFeed.length > 0 && (
          <div className="flex flex-col items-end gap-1 pt-1">
            {hud.killFeed.map((entry) => (
              <div
                key={entry.id}
                className={`px-2.5 py-1 text-[11px] font-medium ${
                  entry.involvesPlayer
                    ? 'border border-[#F97316]/50 bg-[#12161B]/88 text-[#F8F6F2]'
                    : 'bg-[#12161B]/68 text-[#C8C2B6]'
                }`}
              >
                <span className="font-semibold text-[#F8F6F2]">{entry.killer}</span>
                <span className="mx-1.5 text-[#A8A297]">[{entry.weapon}]</span>
                <span>{entry.victim}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Storm warning banner (only when player is outside safe circle) */}
      {hud.inStorm && (
        <div className="absolute left-1/2 top-5 -translate-x-1/2 border border-[#F97316]/70 bg-[#12161B]/88 px-4 py-1.5 text-xs font-semibold text-[#FDBA74]">
          Outside Safe Zone — Move toward white ring
        </div>
      )}

      {/* Streak callout */}
      {hud.hitStreakText && !hud.inStorm && (
        <div className="absolute left-1/2 top-16 -translate-x-1/2 font-display text-2xl font-bold tracking-wide text-[#F97316] drop-shadow">
          {hud.hitStreakText}
        </div>
      )}

      {/* Raptor DMR Scope Overlay when ADSing */}
      {hud.scopedDmr && (
        <div className="pointer-events-none fixed inset-0">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 30%, rgba(16,18,32,0.92) 48%, rgba(10,12,22,0.98) 100%)',
            }}
          />
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[#2DD4BF]/55" />
          <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-[#2DD4BF]/55" />
          <div className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 bg-[#FF3B53]" />
        </div>
      )}

      {/* Unobtrusive aim-lock hint when pointer is unlocked on desktop */}
      {!isTouchMode && !hud.pointerLocked && !hud.scopedDmr && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 border border-white/20 bg-[#141726]/82 px-3.5 py-1 text-[11px] font-medium text-[#E0DBD0]">
          Click screen to lock aim (or drag to look)
        </div>
      )}

      {/* Nearby loot pickup prompt */}
      {hud.nearbyLootLabel && !isTouchMode && (
        <div className="absolute bottom-32 left-1/2 -translate-x-1/2 border border-white/20 bg-[#12161B]/85 px-3.5 py-1.5 text-xs font-medium text-[#F1EFEA]">
          Press <span className="font-mono font-bold text-[#F97316]">E</span> to equip {hud.nearbyLootLabel}
        </div>
      )}

      {/* Bottom-Center: Weapon Slots, Ammo & Dash */}
      {!isTouchMode && (
        <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-end gap-2.5">
          {/* Dash indicator */}
          <button
            type="button"
            onClick={onDash}
            className="pointer-events-auto flex h-[58px] w-14 flex-col items-center justify-center border border-white/15 bg-[#12161B]/82 text-[10px] font-medium text-[#C8C2B6]"
          >
            <Zap
              className={`h-4 w-4 ${hud.dashReady ? 'text-[#F97316]' : 'text-white/30'}`}
            />
            <span className="mt-0.5 font-mono">{hud.dashReady ? 'SPC' : '...'}</span>
            <div className="mt-1 h-1 w-9 bg-white/10">
              <div
                className="h-full bg-[#F97316]"
                style={{ width: `${hud.dashCooldownRatio * 100}%` }}
              />
            </div>
          </button>

          {/* 3 Weapon Slots */}
          <div className="flex items-stretch gap-1.5">
            {hud.slots.map((slot, i) => {
              const isActive = hud.activeSlot === i;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => onSelectSlot(i)}
                  className={`pointer-events-auto relative flex h-[58px] min-w-[92px] flex-col justify-between border px-2.5 py-1.5 text-left transition-colors ${
                    isActive
                      ? 'border-[#F97316] bg-[#181D24]/92'
                      : 'border-white/15 bg-[#12161B]/72 hover:border-white/30'
                  }`}
                >
                  <div className="flex w-full items-center justify-between text-[10px] text-[#A8A297]">
                    <span className="font-mono">{i + 1}</span>
                    {slot && (
                      <span
                        className="h-1.5 w-3"
                        style={{ backgroundColor: RARITY_COLOR[slot.rarity] }}
                      />
                    )}
                  </div>
                  <div className="truncate font-display text-sm font-bold leading-none tracking-wide text-[#F1EFEA]">
                    {slot ? slot.shortName : 'Empty'}
                  </div>
                  <div className="font-mono text-[10px] text-[#C8C2B6] tabular-nums">
                    {slot ? `${slot.ammoInMag}/${slot.magSize}` : '—'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Ammo Counter */}
          <div className="flex h-[58px] min-w-[104px] flex-col justify-center border border-white/15 bg-[#12161B]/82 px-3.5 text-right tabular-nums">
            <div className="font-mono text-2xl font-bold leading-none text-[#F8F6F2]">
              {activeWeapon ? activeWeapon.ammoInMag : 0}
              <span className="ml-1 text-xs font-medium text-[#A8A297]">
                /{hud.reserveAmmo}
              </span>
            </div>
            <div className="mt-1 text-[10px] font-medium text-[#A8A297]">
              {hud.reloading ? 'Reloading...' : activeWeapon ? activeWeapon.name : 'No weapon'}
            </div>
          </div>
        </div>
      )}

      {/* Touch Dual-Stick Controls for Mobile/Tablet */}
      {isTouchMode && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
          {/* Move stick */}
          <div
            onTouchStart={handleMoveStart}
            onTouchMove={handleMoveDrag}
            onTouchEnd={handleMoveEnd}
            onTouchCancel={handleMoveEnd}
            className="pointer-events-auto relative flex h-28 w-28 items-center justify-center border border-white/25 bg-[#12161B]/45"
          >
            <div
              className="h-12 w-12 bg-[#F1EFEA]/75"
              style={{ transform: `translate(${moveKnob.x}px, ${moveKnob.y}px)` }}
            />
          </div>

          {/* Center quick actions */}
          <div className="pointer-events-auto mb-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onReload}
              className="border border-white/20 bg-[#12161B]/80 px-3 py-2 text-xs font-semibold text-[#F1EFEA]"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={onDash}
              className="border border-[#F97316]/60 bg-[#12161B]/80 px-3 py-2 text-xs font-semibold text-[#F97316]"
            >
              Dash
            </button>
            <button
              type="button"
              onClick={onQuickHeal}
              className="border border-[#10B981]/60 bg-[#12161B]/80 px-3 py-2 text-xs font-semibold text-[#10B981]"
            >
              Heal
            </button>
            {hud.nearbyLootLabel && (
              <button
                type="button"
                onClick={onPickup}
                className="border border-[#38BDF8]/60 bg-[#12161B]/80 px-3 py-2 text-xs font-semibold text-[#38BDF8]"
              >
                Equip
              </button>
            )}
          </div>

          {/* Aim + Fire stick */}
          <div
            onTouchStart={handleAimStart}
            onTouchMove={handleAimDrag}
            onTouchEnd={handleAimEnd}
            onTouchCancel={handleAimEnd}
            className="pointer-events-auto relative flex h-28 w-28 items-center justify-center border border-[#F97316]/45 bg-[#12161B]/45"
          >
            <div
              className="h-12 w-12 bg-[#F97316]/85"
              style={{ transform: `translate(${aimKnob.x}px, ${aimKnob.y}px)` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
