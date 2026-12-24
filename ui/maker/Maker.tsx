import { useCallback, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { serializeDesign } from '../../core/design.ts';
import { fileName } from '../../core/export/names.ts';
import { applyFix } from '../../core/fixes.ts';
import { encodeLink, linkProblem } from '../../core/share.ts';
import type { FileKind } from '../../worker/protocol.ts';
import { PreviewPane, type PreviewHandle } from '../preview/PreviewPane.tsx';
import { DesignsDialog } from './DesignsDialog.tsx';
import { Section } from './fields.tsx';
import type { Stored } from './library.ts';
import { ChecksPanel, HoldPanel, OutlinePanel, SummaryPanel, TextPanel } from './panels.tsx';
import { ProductPanel, ProductPicker } from './ProductPanel.tsx';
import { titleOf, useMaker } from './useMaker.ts';

function save(data: Blob, name: string): void {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // Some browsers start reading the file a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const Arrow = ({ flipped = false }: { flipped?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={flipped ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M9 5 4 10l5 5M4 10h10a5.5 5.5 0 0 1 0 11h-3" />
  </svg>
);

export function Maker({ stored }: { stored: Stored | null }) {
  const pane = useRef<PreviewHandle>(null);
  const snapshot = useCallback(async () => (pane.current ? pane.current.picture(480, 300) : null), []);
  const maker = useMaker(stored, snapshot);
  const { design, item, preview, state, notice, setNotice } = maker;
  const [pointed, setPointed] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const textBox = useRef<{ focus: () => void }>(null);

  const title = titleOf(design);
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
  const saveFile = (): void => save(new Blob([serializeDesign(design)], { type: 'application/json' }), fileName(title, 'json'));
  const copyLink = async (): Promise<void> => {
    if (linkProblem(design)) {
      setNotice({ kind: 'error', text: 'A link cannot carry your uploaded font. Send the design as a file instead.', action: { label: 'Download it', run: saveFile } });
      return;
    }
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
        <input className="name" aria-label="Design name" dir="auto" placeholder={title || 'Name this design'} value={design.name} maxLength={120} onChange={(e) => maker.edit((d) => ({ ...d, name: e.target.value }), 'name')} />
        <div className="tools">
          <button type="button" className="icon" aria-label="Undo" title="Undo" disabled={!maker.undo} onClick={() => maker.undo?.()}><Arrow /></button>
          <button type="button" className="icon" aria-label="Redo" title="Redo" disabled={!maker.redo} onClick={() => maker.redo?.()}><Arrow flipped /></button>
          <button type="button" disabled={!maker.canSave} onClick={() => void maker.save()}>{maker.isSaved ? 'Saved' : 'Save'}</button>
          <button type="button" onClick={() => { setListOpen(true); void maker.refresh(); }}>My designs</button>
          <button type="button" onClick={() => { maker.startNew(); pane.current?.follow(); }}>New</button>
          <button type="button" onClick={() => picker.current?.click()}>Open file</button>
          <button type="button" onClick={() => void copyLink()}>Copy link</button>
        </div>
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

      <PreviewPane
        ref={pane}
        preview={preview}
        state={state}
        highlighted={pointed}
        items={design.items}
        selectedId={item.id}
        onSelect={maker.select}
        onEdit={maker.editItem}
      />

      <div className="panel text-panel">
        <ProductPicker
          design={design}
          built={preview?.items ?? []}
          onStart={(id) => {
            pane.current?.follow();
            let typeInto: string | null = null;
            // Shown before the focus moves, so phones open the keyboard for the new text.
            flushSync(() => (typeInto = maker.startAs(id)));
            if (typeInto) textBox.current?.focus();
          }}
        />
        <TextPanel
          ref={textBox}
          follows={design.arrange}
          onText={maker.editText}
          item={item}
          items={design.items}
          fonts={maker.fonts}
          preview={preview}
          onSelect={maker.select}
          onAdd={maker.add}
          onRemove={maker.removeSelected}
          onChange={(change) => maker.editItem(change)}
          onFont={maker.pickFont}
          onUpload={(file) => void maker.uploadFont(file)}
          onPlace={({ id, placements }) => {
            pane.current?.follow();
            maker.edit((d) => applyFix(d, { type: 'place', layout: id, placements }));
          }}
        />
      </div>

      <div className="panel print-panel">
        <ChecksPanel design={design} preview={preview} state={state} onFix={maker.edit} onPoint={setPointed} />
        <ProductPanel design={design} onChange={maker.edit} />
        <HoldPanel design={design} onChange={maker.edit} />
        <OutlinePanel design={design} onChange={maker.edit} />
        <SummaryPanel preview={preview} />
        <Section title="Download" className="download">
          <div className="downloads">
            <button type="button" className="primary" disabled={!canExport} onClick={() => void download('3mf')}>Download 3MF</button>
            <button type="button" disabled={!canExport} onClick={() => void download('stl')}>STL</button>
            <button type="button" disabled={state !== 'ready' || !preview?.parts.length} onClick={() => void picture()}>Picture</button>
            <button type="button" onClick={saveFile}>Design file</button>
          </div>
          <p className="hint">3MF keeps each colour separate for Bambu Studio. STL is one shape without colour.</p>
        </Section>
      </div>

      {listOpen && (
        <DesignsDialog
          designs={maker.saved}
          onOpen={(d) => {
            setListOpen(false);
            pane.current?.follow();
            maker.openSaved(d);
          }}
          onDelete={maker.remove}
          onBringBack={maker.bringBack}
          onClose={() => setListOpen(false)}
        />
      )}
    </div>
  );
}
