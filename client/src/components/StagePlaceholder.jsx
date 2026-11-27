/**
 * Lightweight placeholder inside a 3D stage (no three.js): shown until a viewer runs,
 * with a start button on mobile/touch (or when the viewer was paused), or if WebGL fails.
 */
export default function StagePlaceholder({ status, label = '3D view', onStart, desktop }) {
  if (status === 'fail') {
    return (
      <div className="stage-placeholder is-fail" role="status">
        <p>
          <strong>3D view is not available on this device.</strong>
          <br />
          Your browser could not start WebGL. You can still see everything we build below and send us an enquiry.
        </p>
      </div>
    );
  }
  return (
    <div className="stage-placeholder" aria-hidden={status === 'loading' || undefined}>
      <svg className="ph-rack" viewBox="0 0 200 160" focusable="false" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="30" y="14" width="140" height="132" rx="4" />
          <line x1="30" y1="47" x2="170" y2="47" />
          <line x1="30" y1="80" x2="170" y2="80" />
          <line x1="30" y1="113" x2="170" y2="113" />
          <line x1="100" y1="14" x2="100" y2="146" strokeDasharray="4 5" />
        </g>
      </svg>
      {status === 'loading' || !onStart ? (
        <span className="label-mono">{status === 'loading' ? `Loading ${label}...` : label}</span>
      ) : (
        <button type="button" className="btn btn-primary btn-sm ph-start" onClick={onStart}>
          {desktop ? 'View in 3D' : 'Tap to view in 3D'}
        </button>
      )}
    </div>
  );
}
