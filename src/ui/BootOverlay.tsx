import { BRANDING } from '../config/branding';

interface BootOverlayProps {
  progress: number;
  message: string;
  errorMessage: string | null;
}

export function BootOverlay({ progress, message, errorMessage }: BootOverlayProps) {
  return (
    <div className="boot-screen" role="status" aria-live="polite">
      <div style={{ textAlign: 'center' }}>
        <h1 className="brand-title" style={{ fontSize: '2.1rem' }}>
          {BRANDING.productName}
        </h1>
        <div className="brand-subtitle" style={{ marginTop: 4 }}>
          {BRANDING.subtitle}
        </div>
      </div>

      {errorMessage ? (
        <div className="modal-card" style={{ maxWidth: 360 }}>
          <div className="modal-header">
            <h2 className="modal-title" style={{ fontSize: '1.05rem', color: '#ff2a85' }}>
              GRAPHICS INITIALIZATION ERROR
            </h2>
            <p className="modal-subtitle">{errorMessage}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="boot-bar-wrap">
            <div className="boot-bar-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="boot-msg">{message}</div>
        </>
      )}
    </div>
  );
}
