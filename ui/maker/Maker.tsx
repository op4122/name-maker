import { useRef, useState } from 'react';
import { serializeDesign } from '../../core/design.ts';
import { fileName } from '../../core/export/names.ts';
import { encodeLink } from '../../core/share.ts';
import type { FileKind } from '../../worker/protocol.ts';
import { PreviewPane, type PreviewHandle } from '../preview/PreviewPane.tsx';
import { Section } from './fields.tsx';
import { ChecksPanel, HoldPanel, SummaryPanel, TextPanel } from './panels.tsx';
import { useMaker } from './useMaker.ts';

function save(data: Blob, name: string): void {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Some browsers start reading the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Maker() {
  const maker = useMaker();
  const { design, item, preview, state, notice, setNotice } = maker;
  const [pointed, setPointed] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const pane = useRef<PreviewHandle>(null);
  const picker = useRef<HTMLInputElement>(null);

  const title = design.name.trim() || design.items.map((i) => i.text.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' + ');
  const canExport = state === 'ready' && preview?.exportable === true && !saving;

  const download = async (kind: FileKind): Promise<void> => {
    setSaving(true);
    const bytes = await maker.makeFile(kind, title);
    if (bytes) save(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: kind === '3mf' ? 'model/3mf' : 'model/stl' }), fileName(title, kind));
    setSaving(false);
  };
  const picture = async (): Promise<void> => {
    try {
      save(await pane.current!.picture(), fileName(title, 'png'));
    } catch {
      setNotice({ kind: 'error', text: 'The picture could not be made in this browser.' });
    }
  };
  const copyLink = async (): Promise<void> => {
    const link = `${location.origin}${location.pathname}#${encodeLink(design)}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice({ kind: 'info', text: 'Link copied. Anyone who opens it sees this design.' });
    } catch {
      // Without clipboard access, put the link in the address bar so it can be copied by hand.
      history.replaceState(null, '', link);
      setNotice({ kind: 'info', text: 'The link is in the address bar, ready to copy.' });
    }
  };

  return (
    <div className="maker">
      <header>
        <h1>Name Maker</h1>
        <input className="name" aria-label="Design name" dir="auto" placeholder={title || 'Name this design'} value={design.name} maxLength={120} onChange={(e) => maker.editDesign((d) => ({ ...d, name: e.target.value }))} />
        <button type="button" onClick={() => picker.current?.click()}>Open</button>
        <button type="button" onClick={() => void copyLink()}>Copy link</button>
        <input
          ref={picker}
          type="file"
          hidden
          aria-label="Open a design file"
          accept=".json,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void maker.openFile(file);
          }}
        />
      </header>

      {notice && (
        <div className={`notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          {notice.action && <button type="button" onClick={notice.action.run}>{notice.action.label}</button>}
          <button type="button" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}

      <PreviewPane ref={pane} preview={preview} state={state} highlighted={pointed} />

      <div className="panel text-panel">
        <TextPanel item={item} items={design.items} onSelect={maker.setSelectedId} onChange={maker.editItem} />
      </div>

      <div className="panel print-panel">
        <ChecksPanel design={design} preview={preview} state={state} onFix={maker.editDesign} onPoint={setPointed} />
        <HoldPanel design={design} onChange={maker.editDesign} />
        <SummaryPanel preview={preview} />
        <Section title="Download" className="download">
          <div className="downloads">
            <button type="button" className="primary" disabled={!canExport} onClick={() => void download('3mf')}>Download 3MF</button>
            <button type="button" disabled={!canExport} onClick={() => void download('stl')}>STL</button>
            <button type="button" disabled={state !== 'ready' || !preview?.parts.length} onClick={() => void picture()}>Picture</button>
            <button type="button" onClick={() => save(new Blob([serializeDesign(design)], { type: 'application/json' }), fileName(title, 'json'))}>Design file</button>
          </div>
          <p className="hint">3MF keeps each colour separate for Bambu Studio. STL is one shape without colour.</p>
        </Section>
      </div>
    </div>
  );
}
