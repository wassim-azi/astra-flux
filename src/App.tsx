import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GameEngine } from './game/GameEngine';
import { GameUIStore } from './state/gameStore';
import { BootOverlay } from './ui/BootOverlay';
import { MainMenuOverlay } from './ui/MainMenuOverlay';
import { PauseModal } from './ui/PauseModal';
import { RunHudOverlay } from './ui/RunHudOverlay';
import { RunSummaryModal } from './ui/RunSummaryModal';

export function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [gameStore] = useState(() => new GameUIStore());
  const [engine, setEngine] = useState<GameEngine | null>(null);

  const ui = useSyncExternalStore(gameStore.subscribe, gameStore.getSnapshot);

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    gameStore.setState('BOOT');
    const instance = new GameEngine(container, gameStore);
    setEngine(instance);
    instance.boot();

    return () => {
      instance.dispose();
      setEngine(null);
    };
  }, [gameStore]);

  return (
    <main className="app-shell">
      <div ref={viewportRef} className="viewport-canvas" aria-label="ASTRAFLUX 3D viewport" />

      {ui.state === 'BOOT' || ui.errorMessage ? (
        <BootOverlay
          progress={ui.bootProgress}
          message={ui.bootMessage}
          errorMessage={ui.errorMessage}
        />
      ) : null}

      {(ui.state === 'MAIN_MENU' || ui.state === 'UPGRADING') && engine && (
        <MainMenuOverlay
          state={ui.state}
          save={ui.save}
          stats={ui.stats}
          focusedUpgrade={ui.focusedUpgrade}
          onPlay={() => engine.startRun()}
          onPurchaseUpgrade={(id) => engine.purchaseUpgrade(id)}
          onToggleGarage={() => {
            if (ui.state === 'UPGRADING') {
              engine.returnToMainMenu();
            } else {
              engine.openUpgradeGarage('car');
            }
          }}
          onFocusUpgrade={(id) => {
            if (ui.state === 'UPGRADING') {
              engine.openUpgradeGarage(id);
            }
          }}
          onToggleMute={() => engine.toggleMute()}
          onToggleQuality={() => engine.toggleGraphicsQuality()}
        />
      )}

      {(ui.state === 'PRE_RUN' ||
        ui.state === 'LAUNCHING' ||
        ui.state === 'RUNNING' ||
        ui.state === 'PAUSED') &&
        engine && (
          <RunHudOverlay
            state={ui.state}
            hud={ui.hud}
            bestDistance={ui.save.bestDistance}
            totalRuns={ui.save.totalRuns}
            onPause={() => engine.pauseRun()}
            onLeftChange={(p) => engine.setLeftButton(p)}
            onRightChange={(p) => engine.setRightButton(p)}
            onDragSteer={(v) => engine.setDragSteer(v)}
            onBoostChange={(p) => engine.setBoostButton(p)}
          />
        )}

      {ui.state === 'PAUSED' && engine && (
        <PauseModal
          save={ui.save}
          onResume={() => engine.resumeRun()}
          onRestart={() => engine.startRun()}
          onExitToMenu={() => engine.returnToMainMenu()}
          onToggleMute={() => engine.toggleMute()}
          onToggleQuality={() => engine.toggleGraphicsQuality()}
        />
      )}

      {ui.state === 'FINISHED' && ui.lastRunSummary && engine && (
        <RunSummaryModal
          summary={ui.lastRunSummary}
          totalCashBalance={ui.save.cash}
          onRaceAgain={() => engine.startRun()}
          onGoToUpgrades={() => engine.openUpgradeGarage('car')}
        />
      )}

      {ui.toastMessage && ui.state !== 'BOOT' && (
        <div className="toast-banner" role="status">
          {ui.toastMessage}
        </div>
      )}
    </main>
  );
}
export default App;
