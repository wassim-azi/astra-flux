import { BRANDING } from '../config/branding';
import type { RunSummary } from '../game/types';
import { TrophyIcon } from './Icons';

interface RunSummaryModalProps {
  summary: RunSummary;
  totalCashBalance: number;
  onRaceAgain: () => void;
  onGoToUpgrades: () => void;
}

export function RunSummaryModal({
  summary,
  totalCashBalance,
  onRaceAgain,
  onGoToUpgrades,
}: RunSummaryModalProps) {
  const { rewards, endReason, isNewBest } = summary;

  let title = 'RUN COMPLETE';
  let subtitle = 'Upgrade your rig to launch even farther!';
  if (endReason === 'FINISH_PORTAL') {
    title = 'LEVEL CLEARED!';
    subtitle = `You conquered all 1,200m of ${BRANDING.levelName}!`;
  } else if (endReason === 'HULL_DESTROYED') {
    title = 'HULL DAMAGED';
    subtitle = 'Dodge barriers or upgrade speed to soar past hazards.';
  } else if (endReason === 'OFF_TRACK') {
    title = 'OFF TRACK';
    subtitle = 'Hold center line across the Mega Ramp launch chasm.';
  } else if (endReason === 'FLUX_DEPLETED') {
    title = 'FLUX DEPLETED';
    subtitle = 'Upgrade Slingshot & Car to push deeper into the corridor.';
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="summary-title">
      <div className="modal-card">
        <div className="modal-header">
          {isNewBest && (
            <span className="modal-badge">
              <TrophyIcon />
              NEW BEST DISTANCE
            </span>
          )}
          <h2 id="summary-title" className="modal-title">
            {title}
          </h2>
          <p className="modal-subtitle">{subtitle}</p>
        </div>

        <div className="summary-grid">
          <div className="summary-metric">
            <span className="summary-metric-val">{rewards.distanceMeters.toLocaleString()}m</span>
            <span className="summary-metric-lbl">Distance</span>
          </div>
          <div className="summary-metric">
            <span className="summary-metric-val">{summary.maxSpeedKmh}</span>
            <span className="summary-metric-lbl">Peak KM/H</span>
          </div>
          <div className="summary-metric">
            <span className="summary-metric-val">{rewards.coinsCollected}</span>
            <span className="summary-metric-lbl">Coins</span>
          </div>
        </div>

        <div className="reward-breakdown">
          <div className="reward-row">
            <span>Distance Payout</span>
            <strong>
              +{BRANDING.currencySymbol}
              {rewards.distanceCash.toLocaleString()}
            </strong>
          </div>
          <div className="reward-row">
            <span>Coin Collectibles</span>
            <strong>
              +{BRANDING.currencySymbol}
              {rewards.coinCash.toLocaleString()}
            </strong>
          </div>
          {rewards.finishBonus > 0 && (
            <div className="reward-row">
              <span>Finish Portal Bonus</span>
              <strong>
                +{BRANDING.currencySymbol}
                {rewards.finishBonus.toLocaleString()}
              </strong>
            </div>
          )}
          <div className="reward-row">
            <span>Income Multiplier</span>
            <strong>×{rewards.incomeMultiplier.toFixed(2)}</strong>
          </div>
          <div className="reward-row reward-row--total">
            <span>TOTAL EARNED</span>
            <strong id="summary-total-earned">
              +{BRANDING.currencySymbol}
              {rewards.totalCash.toLocaleString()}
            </strong>
          </div>
        </div>

        <div className="modal-actions">
          <button
            id="btn-summary-upgrade"
            type="button"
            className="btn-primary"
            onClick={onGoToUpgrades}
          >
            UPGRADE RIG ({BRANDING.currencySymbol}
            {totalCashBalance.toLocaleString()})
          </button>
          <button
            id="btn-summary-retry"
            type="button"
            className="btn-secondary"
            onClick={onRaceAgain}
          >
            LAUNCH AGAIN
          </button>
        </div>
      </div>
    </div>
  );
}
