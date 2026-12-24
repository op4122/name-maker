import { Component, type ReactNode } from 'react';
import type { Order } from './order.ts';
import { SiteName } from './SiteName.tsx';
import { useWords } from './words/language.tsx';

/** In place of the maker screen while it is on its way, or when it cannot be shown. */
export function Instead({ text, retry }: { text: string; retry: boolean }) {
  const w = useWords();
  return (
    <div className="maker">
      <header className="bar"><SiteName /></header>
      <div className="stage opening">
        <p className="stage-note" role="status">{text}</p>
        {retry && <button type="button" className="primary" onClick={() => location.reload()}>{w.notice.tryAgain}</button>}
      </div>
    </div>
  );
}

function Crashed() {
  return <Instead text={useWords().notice.crashed} retry />;
}

/**
 * Without this, one mistake while drawing would leave an empty page. The way home stays open, and
 * whatever is started there gets a new maker screen, so one bad design never locks anyone out.
 */
export class Crash extends Component<{ order: Order | null; children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };
  static getDerivedStateFromError(): { crashed: boolean } {
    return { crashed: true };
  }
  override componentDidUpdate(before: { order: Order | null }): void {
    if (this.state.crashed && this.props.order && before.order !== this.props.order) this.setState({ crashed: false });
  }
  override render(): ReactNode {
    return this.state.crashed ? <Crashed /> : this.props.children;
  }
}
