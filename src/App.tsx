import { useCallback, useEffect, useRef, useState } from 'react';
import { synthAudio } from './audio/synthAudio';
import { GameHud } from './components/GameHud';
import { getUpgradeCost, UPGRADE_CATALOG } from './game/levels';
import { SnowPlowEngine, TouchControlsState } from './game/SnowPlowEngine';
import { HudSnapshot, PlowUpgrades, UpgradeKey } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  roundIndex: 0,
  blockName: 'Maple Lane',
  blockSubtitle: '2x2 cottage blocks · light morning powder',
  clearedPct: 0,
  targetPct: 82,
  timeRemaining: 65,
  totalDuration: 65,
  score: 0,
  roundScore: 0,
  coins: 0,
  comboMultiplier: 1.0,
  comboTimerNorm: 0,
  isDrifting: false,
  speedKmh: 0,
  maxComboReached: 1.0,
  moundsCleared: 0,
  totalMounds: 4,
  lastRoundCoinsEarned: 0,
  lastTimeBonus: 0,
  lastPerfectBonus: 0,
  cleanStreakAlert: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [upgrades, setUpgrades] = useState<PlowUpgrades>({
    bladeWidth: 1,
    enginePower: 1,
    saltSpreader: 0,
    driftGrip: 1,
  });
  const [muted, setMuted] = useState(false);
  const [highestUnlockedRound, setHighestUnlockedRound] = useState(0);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new SnowPlowEngine(mount, (snapshot) => {
      setHud(snapshot);
      if (snapshot.phase === 'round_clear') {
        setHighestUnlockedRound((prev) => Math.max(prev, snapshot.roundIndex + 1));
      }
    });
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          synthAudio.setMuted(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartRound = useCallback((roundIndex: number) => {
    engineRef.current?.startRound(roundIndex);
  }, []);

  const handleBuyUpgrade = useCallback(
    (key: UpgradeKey) => {
      const def = UPGRADE_CATALOG.find((u) => u.key === key);
      if (!def) return;
      const currentLvl = upgrades[key];
      if (currentLvl >= def.maxLevel) return;
      const cost = getUpgradeCost(def, currentLvl);
      if (hud.coins < cost) return;

      const nextUpgrades: PlowUpgrades = {
        ...upgrades,
        [key]: currentLvl + 1,
      };
      const nextCoins = hud.coins - cost;
      setUpgrades(nextUpgrades);
      engineRef.current?.applyUpgrades(nextUpgrades, nextCoins);
    },
    [hud.coins, upgrades]
  );

  const handleToggleMute = useCallback(() => {
    synthAudio.init();
    setMuted((prev) => {
      const next = !prev;
      synthAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleZoom = useCallback((delta: number) => {
    engineRef.current?.setZoom(delta);
  }, []);

  const handleFinishEarly = useCallback(() => {
    engineRef.current?.finishEarlyIfTargetMet();
  }, []);

  const handleTouchInput = useCallback((state: TouchControlsState) => {
    engineRef.current?.setTouchControls(state);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#121c2b]">
      {/* Dedicated isolated WebGL mount container */}
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {/* Semantic HUD & Game Overlays */}
      <GameHud
        hud={hud}
        upgrades={upgrades}
        muted={muted}
        highestUnlockedRound={highestUnlockedRound}
        onStartRound={handleStartRound}
        onBuyUpgrade={handleBuyUpgrade}
        onToggleMute={handleToggleMute}
        onZoom={handleZoom}
        onFinishEarly={handleFinishEarly}
        onTouchInput={handleTouchInput}
      />
    </div>
  );
}
