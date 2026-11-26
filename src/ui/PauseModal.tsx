import type { SaveDataV1 } from '../game/types';

interface PauseModalProps {
  save: SaveDataV1;
  onResume: () => void;
  onRestart: () => void;
  onExitToMenu: () => void;
  onToggleMute: () => void;
  onToggleQuality: () => void;
}

export function PauseModal({
  save,
  onResume,
  onRestart,
  onExitToMenu,
  onToggleMute,
  onToggleQuality,
}: PauseModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pause-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="pause-title" className="modal-title">
            PAUSED
          </h2>
          <p className="modal-subtitle">Take a breather in the Sunlit Highlands</p>
        </div>

        <div className="setting-row">
          <span>Audio Effects</span>
          <button type="button" className="setting-pill" onClick={onToggleMute}>
            {save.settings.muted ? 'MUTED' : 'ON'}
          </button>
        </div>

        <div className="setting-row">
          <span>Visual Quality</span>
          <button type="button" className="setting-pill" onClick={onToggleQuality}>
            {save.settings.graphicsQuality === 'high' ? 'HIGH + BLOOM' : 'PERFORMANCE'}
          </button>
        </div>

        <div className="modal-actions">
          <button id="btn-resume-run" type="button" className="btn-primary" onClick={onResume}>
            RESUME RUN
          </button>
          <button id="btn-restart-run" type="button" className="btn-secondary" onClick={onRestart}>
            RESTART LAUNCH
          </button>
          <button id="btn-exit-menu" type="button" className="btn-secondary" onClick={onExitToMenu}>
            RETURN TO GARAGE
          </button>
        </div>
      </div>
    </div>
  );
}
