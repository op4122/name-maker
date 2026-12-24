import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { Preview } from '../../worker/protocol.ts';
import type { State } from '../maker/useMaker.ts';
import { Stage, type DimensionLabel } from './stage.ts';

export interface PreviewHandle {
  picture: () => Promise<Blob>;
}

interface Props {
  preview: Preview | null;
  state: State;
  highlighted: number | null;
  ref: Ref<PreviewHandle>;
}

export function PreviewPane({ preview, state, highlighted, ref }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [labels, setLabels] = useState<DimensionLabel[]>([]);
  const [unsupported, setUnsupported] = useState(false);

  useEffect(() => {
    try {
      stage.current = new Stage(host.current!);
      stage.current.onLabels = setLabels;
    } catch (e) {
      console.error(e);
      setUnsupported(true);
    }
    return () => {
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);
  useEffect(() => {
    if (preview) stage.current?.show(preview);
  }, [preview]);
  useEffect(() => stage.current?.highlight(highlighted), [highlighted, preview]);
  useImperativeHandle(ref, () => ({
    picture: () => (stage.current ? stage.current.picture() : Promise.reject(new Error('No 3D view'))),
  }));

  const size = preview?.summary.size;
  const problems = preview?.warnings.length ?? 0;
  const empty = preview !== null && preview.parts.length === 0;
  return (
    <section className="stage" aria-label="3D preview" data-state={state} aria-busy={state !== 'ready'}>
      <div className="canvas" ref={host} />
      <div className="dimensions" aria-hidden="true">
        {!empty && labels.map((l, i) => <span key={i} style={{ transform: `translate(${l.x}px, ${l.y}px) translate(-50%, ${l.side === 'above' ? '-110%' : '10%'})` }}>{l.text}</span>)}
      </div>
      {state === 'loading' && <p className="stage-note">Loading fonts and the 3D engine</p>}
      {empty && state !== 'loading' && <p className="stage-note">Type a name to begin</p>}
      {unsupported && <p className="stage-note">This browser cannot show 3D. You can still design and download files.</p>}
      {!empty && size && (
        <p className="size" data-testid="size">{`${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)} mm`}</p>
      )}
      {problems > 0 && (
        <button type="button" className="problems" onClick={() => document.getElementById('checks')?.scrollIntoView({ behavior: 'smooth' })}>
          {problems === 1 ? '1 problem' : `${problems} problems`}
        </button>
      )}
      <div className="views">
        <button type="button" onClick={() => stage.current?.fit('angle')}>Angle</button>
        <button type="button" onClick={() => stage.current?.fit('top')}>Top</button>
      </div>
    </section>
  );
}
