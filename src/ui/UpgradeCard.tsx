import { BRANDING } from '../config/branding';
import {
  calculateAcceleration,
  calculateIncomeMultiplier,
  calculateInitialSpeed,
  calculateMaximumSpeed,
  calculateUpgradeCost,
  getRocketLevelFromCar,
  UPGRADE_CONFIGS,
  type UpgradeId,
} from '../config/economy';
import { CarEngineIcon, IncomeIcon, SlingshotIcon } from './Icons';

interface UpgradeCardProps {
  id: UpgradeId;
  level: number;
  cash: number;
  focused: boolean;
  onSelect: (id: UpgradeId) => void;
  onPurchase: (id: UpgradeId) => void;
}

export function UpgradeCard({
  id,
  level,
  cash,
  focused,
  onSelect,
  onPurchase,
}: UpgradeCardProps) {
  const cfg = UPGRADE_CONFIGS[id];
  const isMax = level >= cfg.maxLevel;
  const price = calculateUpgradeCost(id, level);
  const canAfford = !isMax && cash >= price;
  const progressPct = Math.min(100, Math.round((level / cfg.maxLevel) * 100));

  let currentEffect = '';
  let nextEffect = '';

  if (id === 'slingshot') {
    const currKmh = Math.round(calculateInitialSpeed(level) * 3.6);
    const nextKmh = Math.round(calculateInitialSpeed(level + 1) * 3.6);
    currentEffect = `${currKmh} km/h`;
    nextEffect = isMax ? 'MAX' : `→ ${nextKmh} km/h`;
  } else if (id === 'car') {
    const currMax = Math.round(calculateMaximumSpeed(level) * 3.6);
    const nextMax = Math.round(calculateMaximumSpeed(level + 1) * 3.6);
    const currAcc = calculateAcceleration(level).toFixed(1);
    const rocketMk = getRocketLevelFromCar(level);
    currentEffect = `${currMax} km/h · Mk.${rocketMk}`;
    nextEffect = isMax ? 'MAX' : `→ ${nextMax} · ${currAcc}m/s²`;
  } else {
    const currMult = calculateIncomeMultiplier(level).toFixed(2);
    const nextMult = calculateIncomeMultiplier(level + 1).toFixed(2);
    currentEffect = `${currMult}× Cash`;
    nextEffect = isMax ? 'MAX' : `→ ${nextMult}×`;
  }

  return (
    <div
      className={`upgrade-card ${focused ? 'upgrade-card--focused' : ''}`}
      onClick={() => onSelect(id)}
    >
      <div className="upgrade-card-top">
        <span className={`upgrade-icon-wrap upgrade-icon-wrap--${id}`}>
          {id === 'slingshot' && <SlingshotIcon />}
          {id === 'car' && <CarEngineIcon />}
          {id === 'income' && <IncomeIcon />}
        </span>
        <span className="upgrade-lvl">LV {level}</span>
      </div>

      <div className="upgrade-name">{cfg.name}</div>

      <div className="upgrade-stat-box">
        <div className="upgrade-stat-line">{currentEffect}</div>
        <div className="upgrade-stat-line upgrade-stat-next">{nextEffect}</div>
      </div>

      <div className="upgrade-bar" aria-hidden="true">
        <div
          className={`upgrade-bar-fill upgrade-bar-fill--${id}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <button
        id={`upgrade-btn-${id}`}
        type="button"
        className="upgrade-buy-btn"
        disabled={!canAfford}
        onClick={(e) => {
          e.stopPropagation();
          onPurchase(id);
        }}
        title={
          isMax
            ? `${cfg.name} maxed out`
            : canAfford
              ? `Upgrade ${cfg.name} for ${BRANDING.currencySymbol}${price}`
              : `Need ${BRANDING.currencySymbol}${price} (${BRANDING.currencySymbol}${price - cash} more)`
        }
      >
        {isMax ? 'MAXED' : `${BRANDING.currencySymbol}${price.toLocaleString()}`}
      </button>
    </div>
  );
}
