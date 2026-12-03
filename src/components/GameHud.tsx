import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Coins,
  Flame,
  Gauge,
  Play,
  RotateCcw,
  Snowflake,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getUpgradeCost, TOWN_BLOCKS, UPGRADE_CATALOG } from '../game/levels';
import { TouchControlsState } from '../game/SnowPlowEngine';
import { HudSnapshot, PlowUpgrades, UpgradeKey } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  upgrades: PlowUpgrades;
  muted: boolean;
  highestUnlockedRound: number;
  onStartRound: (roundIndex: number) => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onToggleMute: () => void;
  onZoom: (delta: number) => void;
  onFinishEarly: () => void;
  onTouchInput: (state: TouchControlsState) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  upgrades,
  muted,
  highestUnlockedRound,
  onStartRound,
  onBuyUpgrade,
  onToggleMute,
  onZoom,
  onFinishEarly,
  onTouchInput,
}) => {
  const [selectedStartRound, setSelectedStartRound] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showTouchPad, setShowTouchPad] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [touchState, setTouchState] = useState<TouchControlsState>({
    throttle: 0,
    steer: 0,
    drift: false,
  });

  const updateTouch = (patch: Partial<TouchControlsState>) => {
    const next = { ...touchState, ...patch };
    setTouchState(next);
    onTouchInput(next);
  };

  const targetMet = hud.clearedPct >= hud.targetPct;
  const isUrgent = hud.timeRemaining <= 10 && hud.phase === 'playing';
  const isWarning = hud.timeRemaining <= 20 && hud.timeRemaining > 10 && hud.phase === 'playing';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4">
      {/* TOP BAR HUD (Active during gameplay, compact and unobstructed) */}
      {hud.phase === 'playing' ? (
        <header className="pointer-events-auto mx-auto flex w-full max-w-[960px] flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-700/80 bg-[#101927]/92 px-4 py-2.5 shadow-xl">
          {/* Left: Block name & Progress */}
          <div className="flex min-w-[230px] flex-1 flex-col gap-1">
            <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
              <span className="font-display font-bold text-slate-100 whitespace-nowrap">
                Round {hud.roundIndex + 1} · {hud.blockName}
              </span>
              <span className="font-mono-tabular text-slate-300 whitespace-nowrap">
                {hud.clearedPct.toFixed(1)}% / {hud.targetPct}% goal
              </span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-150 ${
                  targetMet ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
                style={{ width: `${Math.min(100, hud.clearedPct)}%` }}
              />
              {/* Target marker tick */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-amber-300"
                style={{ left: `${hud.targetPct}%` }}
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Center: Countdown Clock & Combo */}
          <div className="flex items-center gap-5">
            <div className="flex items-center gap-2">
              <Timer
                className={`h-4 w-4 ${
                  isUrgent
                    ? 'text-rose-400'
                    : isWarning
                      ? 'text-amber-300'
                      : 'text-sky-300'
                }`}
              />
              <span
                className={`font-mono-tabular text-xl font-bold tracking-tight ${
                  isUrgent
                    ? 'text-rose-400'
                    : isWarning
                      ? 'text-amber-300'
                      : 'text-white'
                }`}
              >
                {formatClock(hud.timeRemaining)}
              </span>
            </div>

            <div className="h-6 w-px bg-slate-700/80" aria-hidden="true" />

            <div className="flex flex-col">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-slate-400">Combo</span>
                <span
                  className={`font-mono-tabular text-base font-bold ${
                    hud.comboMultiplier >= 3
                      ? 'text-amber-300'
                      : hud.comboMultiplier > 1
                        ? 'text-sky-300'
                        : 'text-slate-200'
                  }`}
                >
                  {hud.comboMultiplier.toFixed(1)}x
                </span>
              </div>
              <div className="h-1 w-16 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all duration-75"
                  style={{ width: `${hud.comboTimerNorm * 100}%` }}
                />
              </div>
            </div>

            <div className="h-6 w-px bg-slate-700/80" aria-hidden="true" />

            <div className="flex flex-col text-right">
              <span className="text-[11px] text-slate-400">Score</span>
              <span className="font-mono-tabular text-sm font-bold text-slate-100">
                {hud.roundScore.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Right: Actions (Bank early once goal reached, Zoom, Mute) */}
          <div className="flex items-center gap-1.5">
            {targetMet && (
              <button
                type="button"
                onClick={onFinishEarly}
                className="mr-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Bank Shift
              </button>
            )}
            <button
              type="button"
              onClick={() => onZoom(0.14)}
              aria-label="Zoom in"
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onZoom(-0.14)}
              aria-label="Zoom out"
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute synth audio' : 'Mute synth audio'}
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
            </button>
          </div>
        </header>
      ) : (
        /* Minimal Top Strip on non-playing overlays */
        <header className="pointer-events-auto mx-auto flex w-full max-w-[960px] items-center justify-between rounded-xl border border-slate-700/70 bg-[#101927]/90 px-5 py-2.5 shadow-lg">
          <div className="flex items-center gap-2.5">
            <Snowflake className="h-5 w-5 text-sky-300" />
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              Frostborough Plow
            </span>
          </div>
          <div className="flex items-center gap-5 text-sm">
            <div className="flex items-center gap-1.5 text-amber-300 font-mono-tabular font-semibold">
              <Coins className="h-4 w-4" />
              <span>{hud.coins.toLocaleString()}</span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 text-slate-300 font-mono-tabular">
              <Trophy className="h-4 w-4 text-sky-300" />
              <span>{hud.score.toLocaleString()} pts</span>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute synth audio' : 'Mute synth audio'}
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
            </button>
          </div>
        </header>
      )}

      {/* CENTER TRANSIENT STREAK BANNER (Non-blocking) */}
      {hud.phase === 'playing' && (hud.cleanStreakAlert || hud.isDrifting) && (
        <div className="pointer-events-none mx-auto mt-2 flex flex-col items-center gap-1">
          {hud.cleanStreakAlert && (
            <div className="rounded-lg border border-amber-400/50 bg-[#101927]/92 px-3.5 py-1 font-display text-sm font-bold text-amber-300 shadow-lg">
              {hud.cleanStreakAlert}
            </div>
          )}
          {hud.isDrifting && !hud.cleanStreakAlert && (
            <div className="rounded-lg border border-sky-400/40 bg-[#101927]/85 px-3 py-0.5 text-xs font-semibold text-sky-200">
              Drifting · Charging Combo
            </div>
          )}
        </div>
      )}

      {/* CENTER OVERLAYS: TITLE, ROUND CLEAR GARAGE, ROUND FAIL */}
      <main className="my-auto flex items-center justify-center">
        {hud.phase === 'title' && (
          <section className="pointer-events-auto w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#0f1726]/94 p-7 shadow-2xl">
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium text-sky-300">
                Cozy 3D Isometric Snow-Plowing · Synth Audio
              </p>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white [text-wrap:balance] sm:text-4xl">
                Clear the Winter Blocks Before Dusk
              </h1>
              <p className="text-sm leading-relaxed text-slate-300">
                Carve deep snow lanes across Frostborough, chain clean-drift corner combos, bust bonus drift mounds for extra seconds, and upgrade your plow rig between shifts.
              </p>
            </div>

            {/* District Selector */}
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                <span>Select Starting Block</span>
                <span>{TOWN_BLOCKS[selectedStartRound].durationSec}s shift · {TOWN_BLOCKS[selectedStartRound].targetClearPct}% goal</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TOWN_BLOCKS.map((blk, idx) => {
                  const locked = idx > highestUnlockedRound;
                  const active = selectedStartRound === idx;
                  return (
                    <button
                      key={blk.id}
                      type="button"
                      disabled={locked}
                      onClick={() => setSelectedStartRound(idx)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        locked
                          ? 'border-slate-800 bg-slate-900/50 text-slate-600 cursor-not-allowed'
                          : active
                            ? 'border-amber-400/80 bg-amber-400/15 text-white cursor-pointer'
                            : 'border-slate-700/80 bg-slate-800/60 text-slate-300 hover:bg-slate-800 cursor-pointer'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{blk.name}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                        {locked ? 'Locked' : `Block ${idx + 1}`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Controls strip */}
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-800 pt-4 text-xs text-slate-300">
              <span>WASD / Arrows — Steer &amp; Drive</span>
              <span aria-hidden="true">·</span>
              <span>Space — Clean Drift</span>
              <span aria-hidden="true">·</span>
              <span>M — Mute Synth</span>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => onStartRound(selectedStartRound)}
                className="flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Shift</span>
              </button>
            </div>
          </section>
        )}

        {hud.phase === 'round_clear' && (
          <section className="pointer-events-auto w-full max-w-3xl rounded-2xl border border-slate-700/80 bg-[#0f1726]/95 p-6 shadow-2xl max-h-[82vh] overflow-y-auto">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <p className="text-xs font-medium text-emerald-300">
                  Shift Complete · {hud.blockName}
                </p>
                <h2 className="font-display text-2xl font-extrabold text-white">
                  Block Cleared &amp; Plow Garage
                </h2>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-4 py-2">
                <Coins className="h-5 w-5 text-amber-300" />
                <div className="flex flex-col">
                  <span className="text-[11px] text-amber-200/80">Town Budget</span>
                  <span className="font-mono-tabular text-lg font-bold text-amber-300">
                    {hud.coins.toLocaleString()} coins
                  </span>
                </div>
              </div>
            </div>

            {/* Round Telemetry Summary (unboxed clean grid) */}
            <div className="mt-4 grid grid-cols-2 gap-4 border-b border-slate-800 pb-4 sm:grid-cols-4">
              <div>
                <div className="text-xs text-slate-400">Snow Cleared</div>
                <div className="font-mono-tabular text-lg font-bold text-white">
                  {hud.clearedPct.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Max Drift Combo</div>
                <div className="font-mono-tabular text-lg font-bold text-sky-300">
                  {hud.maxComboReached.toFixed(1)}x
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Time &amp; Clear Bonus</div>
                <div className="font-mono-tabular text-lg font-bold text-emerald-300">
                  +{(hud.lastTimeBonus + hud.lastPerfectBonus).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Coins Earned</div>
                <div className="font-mono-tabular text-lg font-bold text-amber-300">
                  +{hud.lastRoundCoinsEarned}
                </div>
              </div>
            </div>

            {/* Plow Upgrades Shop */}
            <div className="mt-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <Wrench className="h-4 w-4 text-amber-300" />
                  <span>Outfit Your Plow Rig</span>
                </div>
                <span className="text-xs text-slate-400">
                  Upgrades apply visually &amp; physically to your truck
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {UPGRADE_CATALOG.map((def) => {
                  const lvl = upgrades[def.key];
                  const isMax = lvl >= def.maxLevel;
                  const cost = getUpgradeCost(def, lvl);
                  const canAfford = !isMax && hud.coins >= cost;

                  return (
                    <div
                      key={def.key}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/75 p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-sm font-bold text-white">
                            {def.name}
                          </h3>
                          <span className="font-mono-tabular text-xs text-sky-300 whitespace-nowrap">
                            Lv {lvl}/{def.maxLevel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {def.description}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                        <span className="font-mono-tabular text-xs text-slate-200">
                          {def.effectLabel(lvl)}
                        </span>
                        <button
                          type="button"
                          disabled={!canAfford || isMax}
                          onClick={() => onBuyUpgrade(def.key)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            isMax
                              ? 'bg-slate-800 text-slate-500 cursor-default'
                              : canAfford
                                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {isMax ? 'Maxed Out' : `Upgrade · ${cost}`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onStartRound(hud.roundIndex)}
                className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Replay Block</span>
              </button>

              <button
                type="button"
                onClick={() => onStartRound(hud.roundIndex + 1)}
                className="flex items-center gap-2 rounded-xl bg-emerald-400 px-6 py-2.5 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" />
                <span>Next Shift · Round {hud.roundIndex + 2}</span>
              </button>
            </div>
          </section>
        )}

        {hud.phase === 'round_fail' && (
          <section className="pointer-events-auto w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0f1726]/95 p-6 shadow-2xl">
            <p className="text-xs font-medium text-rose-300">
              Clock Expired · {hud.blockName}
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
              Snowfall Beat the Clock
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              You cleared <span className="font-mono-tabular font-bold text-white">{hud.clearedPct.toFixed(1)}%</span> of the {hud.targetPct}% goal and salvaged <span className="font-mono-tabular font-bold text-amber-300">+{hud.lastRoundCoinsEarned} coins</span>.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => onStartRound(hud.roundIndex)}
                className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 font-display text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Retry Block</span>
              </button>
            </div>
          </section>
        )}
      </main>

      {/* BOTTOM COLLAPSIBLE CONTROL DOCK */}
      {hud.phase === 'playing' && (
        <footer className="pointer-events-none flex flex-col items-center gap-2">
          {/* Optional On-Screen Touch Pad */}
          {showTouchPad && !dockCollapsed && (
            <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-4 rounded-xl border border-slate-700/80 bg-[#101927]/90 px-4 py-3 shadow-xl">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={() => updateTouch({ steer: 1 })}
                  onPointerUp={() => updateTouch({ steer: 0 })}
                  onPointerLeave={() => updateTouch({ steer: 0 })}
                  aria-label="Steer Left"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-white active:bg-amber-400 active:text-slate-950"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => updateTouch({ steer: -1 })}
                  onPointerUp={() => updateTouch({ steer: 0 })}
                  onPointerLeave={() => updateTouch({ steer: 0 })}
                  aria-label="Steer Right"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-white active:bg-amber-400 active:text-slate-950"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
              </div>

              <button
                type="button"
                onPointerDown={() => updateTouch({ drift: true })}
                onPointerUp={() => updateTouch({ drift: false })}
                onPointerLeave={() => updateTouch({ drift: false })}
                className="h-11 rounded-lg border border-sky-400/50 bg-sky-500/20 px-4 text-xs font-bold text-sky-200 active:bg-sky-400 active:text-slate-950"
              >
                DRIFT
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={() => updateTouch({ throttle: -1 })}
                  onPointerUp={() => updateTouch({ throttle: 0 })}
                  onPointerLeave={() => updateTouch({ throttle: 0 })}
                  aria-label="Reverse"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-white active:bg-amber-400 active:text-slate-950"
                >
                  <ArrowDown className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => updateTouch({ throttle: 1 })}
                  onPointerUp={() => updateTouch({ throttle: 0 })}
                  onPointerLeave={() => updateTouch({ throttle: 0 })}
                  aria-label="Accelerate"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-white active:bg-emerald-400 active:text-slate-950"
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
              </div>
            </div>
          )}

          {/* Collapse Toggle + Compact Dock */}
          <div className="pointer-events-auto flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="flex items-center gap-1 rounded-t-lg border border-b-0 border-slate-700/80 bg-[#101927]/92 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Show Controls</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Hide Controls</span>
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div className="flex flex-wrap items-center justify-center gap-4 rounded-xl border border-slate-700/80 bg-[#101927]/92 px-4 py-2 text-xs text-slate-300 shadow-xl">
                <div className="flex items-center gap-1.5 font-mono-tabular">
                  <Gauge className="h-3.5 w-3.5 text-sky-300" />
                  <span>{hud.speedKmh} km/h</span>
                </div>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <div className="flex items-center gap-1.5 font-mono-tabular">
                  <Flame className="h-3.5 w-3.5 text-amber-300" />
                  <span>
                    Mounds {hud.moundsCleared}/{hud.totalMounds}
                  </span>
                </div>
                <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
                <span className="hidden sm:inline text-slate-400">
                  WASD / Arrows Drive · Space Drift · Avoid Curbs
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <button
                  type="button"
                  onClick={() => setShowTouchPad((v) => !v)}
                  className="text-sky-300 hover:text-sky-200 font-medium cursor-pointer whitespace-nowrap"
                >
                  {showTouchPad ? 'Hide Touch Pad' : 'Touch Pad'}
                </button>
              </div>
            )}
          </div>
        </footer>
      )}
    </div>
  );
};
