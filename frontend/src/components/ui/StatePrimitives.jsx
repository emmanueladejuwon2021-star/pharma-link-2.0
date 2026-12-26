import React from 'react';

export function SkeletonCard({ lines = 3, withAvatar = false }) {
  return (
    <div className="skeleton-card" aria-hidden="true">
      {withAvatar ? (
        <div className="skeleton-row">
          <div className="skeleton-avatar" />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div className="skeleton-line short" />
            <div className="skeleton-line medium" style={{ height: '10px' }} />
          </div>
        </div>
      ) : (
        <div className="skeleton-line title" />
      )}
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`skeleton-line ${idx === lines - 1 ? 'short' : idx % 2 === 0 ? '' : 'medium'}`}
        />
      ))}
    </div>
  );
}

export function SkeletonList({ count = 3, lines = 2, withAvatar = false, testId }) {
  return (
    <div className="skeleton-stack" role="status" aria-live="polite" aria-label="Loading content" data-testid={testId}>
      {Array.from({ length: count }).map((_, idx) => (
        <SkeletonCard key={idx} lines={lines} withAvatar={withAvatar} />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, description, action = null, testId }) {
  return (
    <div className="ui-empty-state" data-testid={testId}>
      {icon && <div className="ui-empty-icon">{icon}</div>}
      {title && <h3 className="ui-empty-title">{title}</h3>}
      {description && <p className="ui-empty-desc">{description}</p>}
      {action}
    </div>
  );
}
