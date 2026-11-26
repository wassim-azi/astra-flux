import { BRANDING } from '../config/branding';
import type { UpgradeId, VehicleStats } from '../config/economy';
import { TRACK_CONFIG } from '../config/gameplay';
import type { GameState, SaveDataV1 } from '../game/types';
import { PlayTriangleIcon, SoundIcon, SparkleIcon, TrophyIcon } from './Icons';
import { UpgradeCard } from './UpgradeCard';

interface MainMenuOverlayProps {
  state: GameState;
  save: SaveDataV1;
  stats: VehicleStats;
  focusedUpgrade: UpgradeId | null;
  onPlay: () => void;
  onPurchaseUpgrade: (id: UpgradeId) => void;
  onToggleGarage: () => void;
  onFocusUpgrade: (id: UpgradeId) => void;
  onToggleMute: () => void;
  onToggleQuality: () => void;
}

export function MainMenuOverlay({
  state,
  save,
  stats,
  focusedUpgrade,
  onPlay,
  onPurchaseUpgrade,
  onToggleGarage,
  onFocusUpgrade,
  onToggleMute,
  onToggleQuality,
}: MainMenuOverlayProps) {
  const bestPct = Math.min(100, Math.round((save.bestDistance / TRACK_CONFIG.totalLength) * 100));
  const isGarage = state === 'UPGRADING';

  return (
    <div className="ui-layer">
      <div>
        <header className="top-bar">
          <div className="brand-block">
            <h1 className="brand-title">{BRANDING.productName}</h1>
            <span className="brand-subtitle">{BRANDING.subtitle}</span>
          </div>

          <div className="top-right-cluster">
            <div className="cash-pill" aria-label="Player cash balance">
              <span className="cash-symbol">{BRANDING.currencySymbol}</span>
              <span id="cash-display" className="cash-value">
                {save.cash.toLocaleString()}
              </span>
            </div>

            <button
              id="btn-quality-toggle"
              type="button"
              className={`icon-btn ${save.settings.graphicsQuality === 'high' ? 'icon-btn--active' : ''}`}
              onClick={onToggleQuality}
              title={`Graphics: ${save.settings.graphicsQuality.toUpperCase()}`}
              aria-label="Toggle graphics quality"
            >
              <SparkleIcon />
            </button>

            <button
              id="btn-mute-toggle"
              type="button"
              className="icon-btn"
              onClick={onToggleMute}
              title={save.settings.muted ? 'Unmute audio' : 'Mute audio'}
              aria-label="Toggle audio"
            >
              <SoundIcon muted={save.settings.muted} />
            </button>
          </div>
        </header>

        <div className="level-banner">
          <div className="level-banner-row">
            <span className="level-banner-name">{BRANDING.levelName}</span>
            <span className="level-banner-best">
              <TrophyIcon />
              <span>
                BEST {save.bestDistance.toLocaleString()} / {TRACK_CONFIG.totalLength.toLocaleString()} m
              </span>
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${bestPct}%` }} />
          </div>
        </div>
      </div>

      <section className="menu-bottom-dock" aria-label="Vehicle upgrades and launch controls">
        <div className="dock-header-row">
          <span className="dock-kicker">
            {isGarage
              ? `GARAGE INSPECT · ROCKET MK.${stats.rocketLevel} (${stats.boostDuration.toFixed(1)}s)`
              : `INCOME ${stats.incomeMultiplier.toFixed(2)}× · ROCKET MK.${stats.rocketLevel}`}
          </span>
          <button
            id="btn-garage-mode"
            type="button"
            className="garage-toggle-btn"
            onClick={onToggleGarage}
          >
            {isGarage ? 'EXIT INSPECT' : 'INSPECT RIG'}
          </button>
        </div>

        <div className="upgrade-grid">
          <UpgradeCard
            id="slingshot"
            level={save.slingshotLevel}
            cash={save.cash}
            focused={isGarage && focusedUpgrade === 'slingshot'}
            onSelect={onFocusUpgrade}
            onPurchase={onPurchaseUpgrade}
          />
          <UpgradeCard
            id="car"
            level={save.carLevel}
            cash={save.cash}
            focused={isGarage && focusedUpgrade === 'car'}
            onSelect={onFocusUpgrade}
            onPurchase={onPurchaseUpgrade}
          />
          <UpgradeCard
            id="income"
            level={save.incomeLevel}
            cash={save.cash}
            focused={isGarage && focusedUpgrade === 'income'}
            onSelect={onFocusUpgrade}
            onPurchase={onPurchaseUpgrade}
          />
        </div>

        <button id="btn-launch-run" type="button" className="launch-cta-btn" onClick={onPlay}>
          <PlayTriangleIcon />
          <span>LAUNCH RUN</span>
        </button>
      </section>
    </div>
  );
}
