import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { serializeDesign, titleOf, type Design } from '../../core/design.ts';
import { fileName } from '../../core/export/names.ts';
import { applyFix } from '../../core/fixes.ts';
import { encodeLink, linkProblem } from '../../core/share.ts';
import type { FileKind } from '../../worker/protocol.ts';
import type { Order } from '../order.ts';
import { PreviewPane, type PreviewHandle } from '../preview/PreviewPane.tsx';
import { SiteName } from '../SiteName.tsx';
import { LANGUAGE_NAME, useLanguage } from '../words/language.tsx';
import { BackingPanel } from './BackingPanel.tsx';
import { ColorPanel } from './ColorPanel.tsx';
import { DesignsDialog } from './DesignsDialog.tsx';
import { DownloadPanel } from './DownloadPanel.tsx';
import { FontPanel } from './FontPanel.tsx';
import type { Stored } from './library.ts';
import { Menu } from './Menu.tsx';
import { NamePanel } from './NamePanel.tsx';
import { ProductPanel, ProductPicker } from './ProductPanel.tsx';
import { TabPanel, Tabs, type Tab } from './Tabs.tsx';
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

/** Points back the way the language is read. */
const Arrow = ({ forward = false }: { forward?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className={forward ? 'arrow forward' : 'arrow'}>
    <path d="M9 5 4 10l5 5M4 10h10a5.5 5.5 0 0 1 0 11h-3" />
  </svg>
);

export function Maker({ stored, order, shown, onLeave }: {
  stored: Stored | null;
  /** What the home page asked for last. */
  order: Order | null;
  /** False while the home page is in front of it. */
  shown: boolean;
  /** Tells the home page what is open here. */
  onLeave: (design: Design) => void;
}) {
  const { language, words: w, speak } = useLanguage();
  const other = language === 'en' ? 'ar' : 'en';
  const pane = useRef<PreviewHandle>(null);
  const snapshot = useCallback(async () => (pane.current ? pane.current.picture(480, 300) : null), []);
  const maker = useMaker(stored, order, snapshot, w);
  const { design, item, preview, state, notice, setNotice } = maker;
  const [tab, setTab] = useState<Tab>('name');
  const [pointed, setPointed] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const names = useRef<{ focus: () => void }>(null);
  const title = titleOf(design);

  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (shown) return;
    onLeave(design);
    // An open list would keep everything else on the page out of reach.
    setListOpen(false);
  }, [shown, design, onLeave]);
  useEffect(() => {
    if (!order) return;
    pane.current?.follow();
    setTab('name');
    setAsking(!!order.typeInto);
  }, [order]);
  useEffect(() => {
    if (!asking) return;
    // The name to type is chosen by now.
    names.current?.focus();
    setAsking(false);
  }, [asking]);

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
      setNotice({ kind: 'error', text: (w) => w.notice.noPicture });
    }
  };
  const saveFile = (): void => save(new Blob([serializeDesign(design)], { type: 'application/json' }), fileName(title, 'json'));
  const copyLink = async (): Promise<void> => {
    if (linkProblem(design)) {
      setNotice({ kind: 'error', text: (w) => w.notice.linkFont, action: { label: (w) => w.notice.downloadIt, run: saveFile } });
      return;
    }
    const link = `${location.origin}${location.pathname}#${encodeLink(design)}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice({ kind: 'info', text: (w) => w.notice.linkCopied });
    } catch {
      // Without clipboard access, put the link in the address bar so it can be copied by hand.
      history.replaceState(null, '', link);
      setNotice({ kind: 'info', text: (w) => w.notice.linkInBar });
    }
  };
  const openList = (): void => {
    setListOpen(true);
    void maker.refresh();
  };
  const startNew = (): void => {
    maker.startNew();
    pane.current?.follow();
    setTab('name');
  };

  return (
    <div className="maker">
      <header className="bar">
        <h1><SiteName /></h1>
        <input className="design-name" aria-label={w.header.designName} dir="auto" placeholder={title || w.header.nameIt} value={design.name} maxLength={120} onChange={(e) => maker.edit((d) => ({ ...d, name: e.target.value }), 'name')} />
        <button type="button" disabled={!maker.canSave} onClick={() => void maker.save()}>{maker.isSaved ? w.header.saved : w.header.save}</button>
        <button type="button" className="wide-only" onClick={openList}>{w.header.designs}</button>
        <button type="button" lang={other} onClick={() => speak(other)}>{LANGUAGE_NAME[other]}</button>
        <Menu label={w.header.more}>
          <button type="button" className="narrow-only" onClick={openList}>{w.header.designs}</button>
          <button type="button" onClick={startNew}>{w.header.fresh}</button>
          <button type="button" onClick={() => picker.current?.click()}>{w.header.openFile}</button>
          <button type="button" onClick={() => void copyLink()}>{w.header.copyLink}</button>
        </Menu>
        <input
          ref={picker}
          type="file"
          hidden
          aria-label={w.header.openFile}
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
          <span>{notice.text(w)}</span>
          {notice.action && <button type="button" onClick={notice.action.run}>{notice.action.label(w)}</button>}
          <button type="button" onClick={() => setNotice(null)}>{w.dismiss}</button>
        </div>
      )}

      <main>
        <PreviewPane
          ref={pane}
          preview={preview}
          state={state}
          highlighted={pointed}
          items={design.items}
          selectedId={item.id}
          onSelect={maker.select}
          onEdit={maker.editItem}
          onProblems={() => setTab('download')}
        >
          <button type="button" className="icon" aria-label={w.header.undo} title={w.header.undo} disabled={!maker.undo} onClick={() => maker.undo?.()}><Arrow /></button>
          <button type="button" className="icon" aria-label={w.header.redo} title={w.header.redo} disabled={!maker.redo} onClick={() => maker.redo?.()}><Arrow forward /></button>
        </PreviewPane>

        <Tabs chosen={tab} design={design} item={item} preview={preview} onChoose={setTab} />

        <div className="panels">
          <TabPanel tab="name" chosen={tab}>
            <NamePanel
              ref={names}
              follows={design.arrange}
              item={item}
              items={design.items}
              preview={preview}
              onSelect={maker.select}
              onAdd={maker.add}
              onRemove={maker.removeName}
              onText={maker.editText}
              onChange={(change) => maker.editItem(change)}
              onPlace={({ id, placements }) => {
                pane.current?.follow();
                maker.edit((d) => applyFix(d, { type: 'place', layout: id, placements }));
              }}
            />
          </TabPanel>
          <TabPanel tab="product" chosen={tab}>
            <ProductPicker
              design={design}
              built={preview?.items ?? []}
              onStart={(id) => {
                pane.current?.follow();
                let typeInto: string | null = null;
                // Shown before the focus moves, so phones open the keyboard for the new text.
                flushSync(() => {
                  typeInto = maker.startAs(id);
                  if (typeInto) setTab('name');
                });
                if (typeInto) names.current?.focus();
              }}
            />
            <ProductPanel design={design} feet={preview?.feet ?? null} feetDepth={preview?.feetDepth ?? null} onChange={maker.edit} />
          </TabPanel>
          <TabPanel tab="font" chosen={tab}>
            <FontPanel item={item} design={design} supports={preview?.summary.settings.supports ?? false} own={maker.fonts} onSelect={maker.select} onChange={(change) => maker.editItem(change)} onFont={maker.pickFont} onUpload={(file) => void maker.uploadFont(file)} />
          </TabPanel>
          <TabPanel tab="color" chosen={tab}>
            <ColorPanel design={design} preview={preview} onChange={maker.edit} onItem={maker.editItem} />
          </TabPanel>
          <TabPanel tab="backing" chosen={tab}>
            <BackingPanel design={design} onChange={maker.edit} />
          </TabPanel>
          <TabPanel tab="download" chosen={tab}>
            <DownloadPanel
              design={design}
              preview={preview}
              state={state}
              busy={saving}
              onFix={maker.edit}
              onPoint={setPointed}
              onFile={(kind) => void download(kind)}
              onPicture={() => void picture()}
              onDesign={saveFile}
            />
          </TabPanel>
        </div>
      </main>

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
