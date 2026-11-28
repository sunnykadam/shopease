import { Component } from 'react';

// Shows a friendly message instead of a blank page if rendering crashes.
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('App crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="empty">
        <div className="empty__emoji" aria-hidden="true">
          😵
        </div>
        <h2>Something went wrong</h2>
        <p className="muted">{String(this.state.error.message || this.state.error)}</p>
        <button type="button" className="btn btn--primary" onClick={() => window.location.assign('/')}>
          Reload the shop
        </button>
      </div>
    );
  }
}
