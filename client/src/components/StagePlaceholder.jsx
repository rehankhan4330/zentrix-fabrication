/**
 * Lightweight placeholder inside a 3D stage (no three.js): shown only while the viewer is not yet
 * running (loading, or waiting for its turn as the one active 3D view), or if WebGL fails.
 * There is no start button: the viewer starts on its own when it comes near the viewport.
 */
export default function StagePlaceholder({ status, label = '3D view' }) {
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
    <div className="stage-placeholder" aria-hidden="true">
      <svg className="ph-rack" viewBox="0 0 200 160" focusable="false" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="30" y="14" width="140" height="132" rx="4" />
          <line x1="30" y1="47" x2="170" y2="47" />
          <line x1="30" y1="80" x2="170" y2="80" />
          <line x1="30" y1="113" x2="170" y2="113" />
          <line x1="100" y1="14" x2="100" y2="146" strokeDasharray="4 5" />
        </g>
      </svg>
      <span className="label-mono">{`Loading ${label}...`}</span>
    </div>
  );
}
