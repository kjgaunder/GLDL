// Catches a crash on one page so the rest of the site keeps working, and shows what went wrong instead of a blank screen.
import { Component, type ReactNode } from 'react';

export class PageErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  componentDidCatch(error: Error) { console.error('Page crashed:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    const e = this.state.error;
    return (
      <div className="card pad" style={{ marginTop: 16 }}>
        <h2 style={{ marginTop: 0 }}>This page hit a problem</h2>
        <p>The rest of the site still works. Try reloading; if it keeps happening, send a screenshot of this box so it can be fixed.</p>
        <pre className="small" style={{ whiteSpace: 'pre-wrap', background: 'var(--tint)', padding: 10, borderRadius: 8, maxHeight: 200, overflow: 'auto' }}>{`${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(1, 6).join('\n')}`}</pre>
        <button className="chip on" onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}
