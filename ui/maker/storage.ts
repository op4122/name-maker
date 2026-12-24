import { parseDesign, serializeDesign, type Design } from '../../core/design.ts';

// Other sites on the same github.io address share this storage, so every key has a prefix.
const DRAFT = 'name-maker:draft';
const PREVIOUS = 'name-maker:previous';

function read(key: string): Design | null {
  try {
    const text = localStorage.getItem(key);
    return text ? parseDesign(text) : null;
  } catch {
    return null;
  }
}
function write(key: string, design: Design): void {
  try {
    localStorage.setItem(key, serializeDesign(design));
  } catch {
    // Storage can be full or switched off. The design is still on screen and can be downloaded.
  }
}

export const loadDraft = (): Design | null => read(DRAFT);
export const saveDraft = (d: Design): void => write(DRAFT, d);
export const loadPrevious = (): Design | null => read(PREVIOUS);
export const savePrevious = (d: Design): void => write(PREVIOUS, d);
