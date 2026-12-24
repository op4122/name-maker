import type { Design } from '../../core/design.ts';
import { applyFix } from '../../core/fixes.ts';
import { FONTS } from '../../core/fonts/catalog.ts';
import type { FileKind, Preview } from '../../worker/protocol.ts';
import { useWords } from '../words/language.tsx';
import { Section } from './fields.tsx';
import type { State } from './useMaker.ts';

function Checks({ design, preview, state, onFix, onPoint }: {
  design: Design;
  preview: Preview | null;
  state: State;
  onFix: (change: (d: Design) => Design) => void;
  onPoint: (index: number | null) => void;
}) {
  const w = useWords();
  const warnings = preview?.warnings ?? [];
  const empty = !preview || preview.parts.length === 0;
  return (
    <Section title={w.download.checks}>
      <div aria-live="polite">
        {warnings.length === 0 && <p className="hint">{empty ? w.download.nothingYet : w.download.allGood}</p>}
        <ul className="warnings">
          {warnings.map((warning, i) => {
            const item = design.items.find((x) => x.id === warning.itemId);
            const font = [...FONTS, ...design.fonts].find((f) => f.id === item?.fontId)?.name ?? null;
            const { title, detail } = w.warning({ warning, font, text: item?.text.trim().split('\n')[0]!.slice(0, 20) ?? '' });
            return (
              <li key={`${warning.kind}-${warning.itemId}-${i}`} className={warning.level} onPointerEnter={() => onPoint(i)} onPointerLeave={() => onPoint(null)}>
                <strong>{title}</strong>
                <p>{detail}</p>
                {warning.fixes.map((fix) => (
                  <button key={w.fix(fix)} type="button" disabled={state === 'working'} onClick={() => { onPoint(null); onFix((d) => applyFix(d, fix)); }}>
                    {w.fix(fix)}
                  </button>
                ))}
              </li>
            );
          })}
        </ul>
      </div>
    </Section>
  );
}

function Summary({ preview }: { preview: Preview | null }) {
  const w = useWords();
  const d = w.download;
  if (!preview || preview.parts.length === 0) return null;
  const { size, volumeCm3, colors, changeAt, checkNozzles, noTower, settings } = preview.summary;
  return (
    <Section title={d.summary}>
      <dl className="summary">
        <dt>{d.size}</dt>
        <dd>{[size.x, size.y, size.z].map((v) => v.toFixed(1)).join(' × ')} {w.mm}</dd>
        <dt>{d.volume}</dt>
        <dd>{d.cm3(volumeCm3.toFixed(1))}</dd>
        <dt>{d.colors}</dt>
        <dd>{colors.map((c) => <span key={c.color} className="dot" style={{ background: c.color }} />)} {colors.length}</dd>
        <dt>{d.layers}</dt>
        <dd>{d.layersValue(settings.layerHeight, settings.nozzle)}</dd>
        <dt>{d.walls}</dt>
        <dd>{d.wallsValue(settings.walls, settings.infill)}</dd>
        <dt>{d.supports}</dt>
        <dd>{settings.supports ? d.needsSupports : d.noSupports}</dd>
      </dl>
      {checkNozzles && <p className="hint">{d.nozzles}</p>}
      {noTower && <p className="hint">{d.noTower}</p>}
      {changeAt !== null && <p className="hint">{d.changeAt(changeAt)}</p>}
      <p className="hint">{d.starting}</p>
    </Section>
  );
}

export function DownloadPanel({ design, preview, state, busy, onFix, onPoint, onFile, onPicture, onDesign }: {
  design: Design;
  preview: Preview | null;
  state: State;
  /** While a file is being made. */
  busy: boolean;
  onFix: (change: (d: Design) => Design) => void;
  onPoint: (index: number | null) => void;
  onFile: (kind: FileKind) => void;
  onPicture: () => void;
  onDesign: () => void;
}) {
  const w = useWords().download;
  const ready = state === 'ready' && preview?.exportable === true && !busy;
  const blocked = state === 'ready' && preview !== null && preview.parts.length > 0 && !preview.exportable;
  return (
    <>
      <Checks design={design} preview={preview} state={state} onFix={onFix} onPoint={onPoint} />
      <div className="section">
        <button type="button" className="primary" disabled={!ready} onClick={() => onFile('3mf')}>{w.threeMf}</button>
        <p className="hint">{blocked ? w.blocked : w.threeMfHint}</p>
      </div>
      <Section title={w.others}>
        <div className="files">
          <button type="button" aria-label={w.stl} disabled={!ready} onClick={() => onFile('stl')}>{w.stl}<small>{w.stlHint}</small></button>
          <button type="button" aria-label={w.picture} disabled={state !== 'ready' || !preview?.parts.length} onClick={onPicture}>{w.picture}<small>{w.pictureHint}</small></button>
          <button type="button" aria-label={w.design} onClick={onDesign}>{w.design}<small>{w.designHint}</small></button>
        </div>
      </Section>
      <Summary preview={preview} />
    </>
  );
}
