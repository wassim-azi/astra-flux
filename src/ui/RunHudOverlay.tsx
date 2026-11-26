import { useRef, useState } from 'react';
import { BRANDING } from '../config/branding';
import type { GameState, HudSnapshot } from '../game/types';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseBarsIcon,
  RocketFlameIcon,
} from './Icons';

interface RunHudOverlayProps {
  state: GameState;
  hud: HudSnapshot;
  bestDistance: number;
  totalRuns: number;
  onPause: () => void;
  onLeftChange: (pressed: boolean) => void;
  onRightChange: (pressed: boolean) => void;
  onDragSteer: (normalized: number) => void;
  onBoostChange: (pressed: boolean) => void;
}

export function RunHudOverlay({
  state,
  hud,
  bestDistance,
  totalRuns,
  onPause,
  onLeftChange,
  onRightChange,
  onDragSteer,
  onBoostChange,
}: RunHudOverlayProps) {
  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const dragPointerId = useRef<number | null>(null);
  const dragOriginX = useRef(0);

  const distPct = Math.min(100, Math.max(0, (hud.distance / hud.totalLength) * 100));
  const bestPct = Math.min(100, Math.max(0, (bestDistance / hud.totalLength) * 100));
  const boostPct = Math.round(hud.boostCharge * 100);
  const boostReady = hud.boostCharge > 0.04;

  const countdownLabel =
    state === 'LAUNCHING'
      ? 'LAUNCH!'
      : hud.preRunCountdown < 0.33
        ? '3'
        : hud.preRunCountdown < 0.66
          ? '2'
          : '1';

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only initiate swipe steering when touching empty background of lower deck
    if ((e.target as HTMLElement).closest('button')) return;
    dragPointerId.current = e.pointerId;
    dragOriginX.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerId.current !== e.pointerId) return;
    const dx = e.clientX - dragOriginX.current;
    const normalized = Math.max(-1, Math.min(1, dx / 72));
    onDragSteer(normalized);
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerId.current !== e.pointerId) return;
    dragPointerId.current = null;
    onDragSteer(0);
  };

  return (
    <div className="ui-layer">
      {/* TOP TELEMETRY HUD */}
      <div className="hud-top-panel">
        <div className="hud-row">
          <div className="speed-cluster" aria-label="Current speed">
            <span className={`speed-num ${hud.boostActive ? 'speed-num--boost' : ''}`}>
              {hud.speedKmh}
            </span>
            <span className="speed-unit">KM/H</span>
          </div>

          <div className="hud-stats-pills">
            <div className="mini-pill" aria-label="Coins collected">
              <span>{BRANDING.currencySymbol}</span>
              <span>{hud.coinsCollected}</span>
            </div>

            {state === 'RUNNING' && (
              <button
                id="btn-pause-run"
                type="button"
                className="icon-btn"
                onClick={onPause}
                aria-label="Pause run"
              >
                <PauseBarsIcon />
              </button>
            )}
          </div>
        </div>

        <div className="hud-distance-card">
          <div className="hud-distance-meta">
            <span className="hud-section-label">{hud.sectionName}</span>
            <span className="hud-meters-label">
              {Math.floor(hud.distance).toLocaleString()} / {hud.totalLength.toLocaleString()} m
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${distPct}%` }} />
            {bestDistance > 20 && (
              <div
                className="best-marker"
                style={{ left: `${bestPct}%` }}
                title={`Best: ${bestDistance}m`}
              />
            )}
          </div>

          <div className="hud-gauges-row">
            <div className="gauge-box">
              <span className="gauge-label">FLUX</span>
              <div className="gauge-bar">
                <div
                  className="gauge-fill-flux"
                  style={{ width: `${Math.round(hud.fluxRatio * 100)}%` }}
                />
              </div>
            </div>
            <div className="gauge-box">
              <span className="gauge-label">HULL</span>
              <div className="gauge-bar">
                <div
                  className="gauge-fill-hull"
                  style={{ width: `${Math.round(hud.hullIntegrity)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PRE-RUN / LAUNCHING COUNTDOWN */}
      {(state === 'PRE_RUN' || state === 'LAUNCHING') && (
        <div className="center-callout">
          <div key={countdownLabel} className="countdown-num">
            {countdownLabel}
          </div>
          <div className="countdown-sub">
            {state === 'LAUNCHING' ? 'SLINGSHOT ENGAGED' : 'CHARGING CATAPULT'}
          </div>
          {totalRuns < 2 && (
            <div className="control-hint-pill">
              Steer with ◀ ▶ or drag · Tap BOOST for Rocket Thrusters
            </div>
          )}
        </div>
      )}

      {/* OFF-TRACK WARNING */}
      {state === 'RUNNING' && hud.offTrackRatio > 0.08 && (
        <div className="warning-banner">RETURN TO TRACK!</div>
      )}

      {/* BOTTOM ERGONOMIC MOBILE CONTROLS (BUTTONS + HORIZONTAL SWIPE STEERING) */}
      <div
        className="controls-deck"
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
      >
        <div className="steer-group">
          <button
            id="btn-steer-left"
            type="button"
            className={`steer-btn ${leftPressed ? 'steer-btn--pressed' : ''}`}
            aria-label="Steer left"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setLeftPressed(true);
              onLeftChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setLeftPressed(false);
              onLeftChange(false);
            }}
            onPointerCancel={() => {
              setLeftPressed(false);
              onLeftChange(false);
            }}
          >
            <ChevronLeftIcon />
          </button>

          <button
            id="btn-steer-right"
            type="button"
            className={`steer-btn ${rightPressed ? 'steer-btn--pressed' : ''}`}
            aria-label="Steer right"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setRightPressed(true);
              onRightChange(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setRightPressed(false);
              onRightChange(false);
            }}
            onPointerCancel={() => {
              setRightPressed(false);
              onRightChange(false);
            }}
          >
            <ChevronRightIcon />
          </button>
        </div>

        <button
          id="btn-rocket-boost"
          type="button"
          className={`boost-btn ${hud.boostActive ? 'boost-btn--active' : boostReady ? 'boost-btn--ready' : ''}`}
          disabled={!boostReady && !hud.boostActive}
          aria-label="Activate rocket boost"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            onBoostChange(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onBoostChange(false);
          }}
          onPointerCancel={() => {
            onBoostChange(false);
          }}
        >
          <div className="boost-fill-bg" style={{ height: `${boostPct}%` }} />
          <div className="boost-btn-content">
            <RocketFlameIcon />
            <span className="boost-label">{hud.boostActive ? 'FIRING' : 'BOOST'}</span>
            <span className="boost-sub">
              {hud.boostActive
                ? `${hud.boostTimeRemaining.toFixed(1)}s`
                : `${boostPct}%`}
            </span>
          </div>
        </button>
      </div>
    </div>
  );
}
