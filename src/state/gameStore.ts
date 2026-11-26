import { computeVehicleStats, type UpgradeId } from '../config/economy';
import { TRACK_CONFIG } from '../config/gameplay';
import type {
  GameState,
  HudSnapshot,
  RunSummary,
  SaveDataV1,
  UIStoreSnapshot,
} from '../game/types';
import { createDefaultSaveData } from './saveSystem';

type Listener = () => void;

export function createInitialHudSnapshot(): HudSnapshot {
  return {
    distance: 0,
    totalLength: TRACK_CONFIG.totalLength,
    speedMps: 0,
    speedKmh: 0,
    maxSpeedMps: 32,
    boostCharge: 1,
    boostActive: false,
    boostTimeRemaining: 0,
    fluxRatio: 1,
    hullIntegrity: 100,
    coinsCollected: 0,
    orbsCollected: 0,
    gatesPassed: 0,
    airborne: false,
    offTrackRatio: 0,
    sectionIndex: 0,
    sectionName: 'MEADOW LAUNCH DECK',
    preRunCountdown: 0,
    launchProgress: 0,
    runTime: 0,
  };
}

/**
 * Lightweight external store decoupling the 60fps Three.js/physics simulation loop from React.
 * React subscribes via useSyncExternalStore and only re-renders when UI snapshots are published.
 */
export class GameUIStore {
  private snapshot: UIStoreSnapshot;
  private listeners = new Set<Listener>();
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(initialSave?: SaveDataV1) {
    const save = initialSave ?? createDefaultSaveData();
    this.snapshot = {
      state: 'BOOT',
      save,
      stats: computeVehicleStats(save.slingshotLevel, save.carLevel, save.incomeLevel),
      hud: createInitialHudSnapshot(),
      lastRunSummary: null,
      focusedUpgrade: null,
      bootProgress: 0,
      bootMessage: 'Initializing AstraFlux Core...',
      errorMessage: null,
      toastMessage: null,
    };
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): UIStoreSnapshot => {
    return this.snapshot;
  };

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  setState(state: GameState): void {
    if (this.snapshot.state === state) return;
    this.snapshot = {
      ...this.snapshot,
      state,
      focusedUpgrade: state === 'UPGRADING' ? this.snapshot.focusedUpgrade : null,
    };
    this.emit();
  }

  setBootProgress(bootProgress: number, bootMessage: string): void {
    this.snapshot = {
      ...this.snapshot,
      bootProgress: Math.min(1, Math.max(0, bootProgress)),
      bootMessage,
    };
    this.emit();
  }

  setSave(save: SaveDataV1): void {
    this.snapshot = {
      ...this.snapshot,
      save,
      stats: computeVehicleStats(save.slingshotLevel, save.carLevel, save.incomeLevel),
    };
    this.emit();
  }

  setHud(hud: HudSnapshot): void {
    this.snapshot = {
      ...this.snapshot,
      hud,
    };
    this.emit();
  }

  setLastRunSummary(lastRunSummary: RunSummary | null): void {
    this.snapshot = {
      ...this.snapshot,
      lastRunSummary,
    };
    this.emit();
  }

  setFocusedUpgrade(focusedUpgrade: UpgradeId | null): void {
    if (this.snapshot.focusedUpgrade === focusedUpgrade) return;
    this.snapshot = {
      ...this.snapshot,
      focusedUpgrade,
    };
    this.emit();
  }

  setError(errorMessage: string | null): void {
    this.snapshot = {
      ...this.snapshot,
      errorMessage,
    };
    this.emit();
  }

  showToast(message: string, durationMs = 2200): void {
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.snapshot = {
      ...this.snapshot,
      toastMessage: message,
    };
    this.emit();
    this.toastTimer = setTimeout(() => {
      this.snapshot = {
        ...this.snapshot,
        toastMessage: null,
      };
      this.emit();
      this.toastTimer = null;
    }, durationMs);
  }
}
