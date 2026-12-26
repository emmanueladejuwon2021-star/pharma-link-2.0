import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected display error occurred.'
    };
  }

  componentDidCatch(error, info) {
    console.error('[BD-Pharm ErrorBoundary]', error, info?.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndReload = () => {
    try {
      localStorage.removeItem('pharmalink_token');
      localStorage.removeItem('pharmalink_user');
    } catch (_) {
      // Ignore storage errors
    }
    window.location.hash = '';
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        role="alert"
        data-testid="app-error-boundary"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: 'var(--bg-main, #f8fafc)',
          color: 'var(--text-main, #0f172a)'
        }}
      >
        <div
          style={{
            maxWidth: '420px',
            width: '100%',
            background: 'var(--surface, #ffffff)',
            border: '1px solid var(--border, #e2e8f0)',
            borderRadius: '16px',
            padding: '28px 24px',
            textAlign: 'center',
            boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)'
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              margin: '0 auto 14px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(220, 38, 38, 0.1)',
              color: '#dc2626'
            }}
          >
            <AlertTriangle size={24} />
          </div>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.2rem', fontWeight: 700 }}>
            Something went wrong
          </h1>
          <p style={{ margin: '0 0 14px', fontSize: '0.9rem', color: 'var(--text-muted, #64748b)', lineHeight: 1.5 }}>
            BD-Pharm ran into an unexpected error on this screen. Reloading usually fixes it right away.
          </p>
          {this.state.errorMessage && (
            <p
              style={{
                margin: '0 0 16px',
                padding: '6px 10px',
                borderRadius: '8px',
                background: 'var(--surface-muted, #f1f5f9)',
                border: '1px solid var(--border, #e2e8f0)',
                fontSize: '0.75rem',
                color: 'var(--text-muted, #64748b)',
                wordBreak: 'break-word',
                fontFamily: 'monospace'
              }}
            >
              {this.state.errorMessage}
            </p>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={this.handleReload}
              style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <RotateCcw size={15} />
              <span>Reload BD-Pharm</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={this.handleResetAndReload}
              style={{ width: '100%' }}
            >
              Sign Out &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
