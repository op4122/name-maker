import { PRINT } from '../../config/print.ts';
import type { DesignErrorCode, LayoutId } from '../../core/design.ts';
import type { Fix } from '../../core/fixes.ts';
import { fontById, FONTS, type FontStyle } from '../../core/fonts/catalog.ts';
import { MAX_FONT_BYTES } from '../../core/fonts/own.ts';
import type { UploadErrorCode } from '../../core/fonts/upload.ts';
import type { StartId } from '../../core/products/start.ts';
import type { Preview } from '../../worker/protocol.ts';

/** A warning, with the names of the font and the text it is about. */
export interface About {
  warning: Preview['warnings'][number];
  font: string | null;
  text: string;
}

const { bed, bothNozzles, name: printer, amsSlots } = PRINT.printer;
const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Every word on screen. Arabic has the same shape, so nothing can be left untranslated. */
export const en = {
  app: 'Name Maker',
  mm: 'mm',
  dismiss: 'Dismiss',
  close: 'Close',
  toHome: 'Name Maker, home page',

  home: {
    title: 'Name Maker: names to print in 3D',
    headline: 'From a name to something you can hold',
    intro: 'Type a name in Arabic or English, choose what it becomes, and download a file for your 3D printer.',
    sample: 'Layla',
    tryIt: 'Try a name',
    start: 'Design it',
    goOn: 'Continue with',
    products: 'One name, many products',
    productsHint: 'Pick one to start with it. You can change it at any time.',
    how: 'How it works',
    steps: [
      { title: 'Type the name', text: 'One name or several, in Arabic, English or both.' },
      { title: 'Make it yours', text: `Choose the product, colours, size and one of ${FONTS.length} fonts. Every change shows in 3D.` },
      { title: 'Download and print', text: 'The 3MF opens in Bambu Studio with its colours in place. Other programs can use the STL.' },
    ],
    private: 'There is no account, and nothing you type or make leaves this browser unless you send it.',
  },

  header: {
    designName: 'Design name',
    nameIt: 'Name this design',
    save: 'Save',
    saved: 'Saved',
    designs: 'My designs',
    more: 'More',
    fresh: 'New design',
    openFile: 'Open a design file',
    copyLink: 'Copy link',
    undo: 'Undo',
    redo: 'Redo',
  },

  steps: 'Steps',
  tabs: { name: 'Name', product: 'Product', font: 'Font', color: 'Colour', backing: 'Backing', download: 'Download' },

  stage: {
    title: '3D preview',
    loading: 'Loading fonts and the 3D engine',
    empty: 'Type a name to begin',
    unsupported: 'This browser cannot show 3D. You can still design and download files.',
    views: { standing: 'Standing', angle: 'Angle', top: 'Top' },
    problems: (n: number): string => count(n, 'problem', 'problems'),
  },

  name: {
    one: 'Name',
    numbered: (n: number): string => `Name ${n}`,
    initial: 'Big letter',
    add: 'Add a name',
    remove: (name: string): string => `Remove ${name}`,
    empty: 'Empty',
    editing: 'Editing',
    order: 'Word order',
    layout: 'Layout',
    layoutHint: 'Pick one, then drag, turn or resize a name on the model.',
    position: 'Exact position',
    across: 'Across',
    up: 'Up',
    turn: 'Turn',
  },
  layouts: {
    across: 'Across the letter',
    overlap: 'Overlapping',
    cross: 'Crossed',
    stack: 'One above the other',
    row: 'Side by side',
  } satisfies Record<LayoutId, string> as Record<LayoutId, string>,

  products: {
    stand: 'Name stand',
    'two-names': 'Two languages',
    initial: 'Big initial',
    keychain: 'Keychain',
    plain: 'Plain name',
  } satisfies Record<StartId, string> as Record<StartId, string>,
  ring: {
    title: 'Ring',
    from: 'Hangs from',
    left: 'Left',
    top: 'Top',
    right: 'Right',
    hole: 'Hole',
    wall: 'Wall',
    hint: 'Placed so that it hangs level.',
  },
  stand: {
    title: 'Stand',
    on: 'Stands on',
    plate: 'One wide foot',
    feet: 'Small feet',
    flat: 'Its own edge',
    under: 'Feet under',
    underHint: 'Tap a letter to add or remove its foot. A letter with something else below it cannot have one.',
    auto: 'Choose for me',
    flatHint: 'Cuts the lowest letters flat and adds nothing. Names with only one low letter need feet.',
    depth: 'Foot depth',
    height: 'Foot height',
    feetDepth: 'Feet depth',
    feetHeight: 'Feet height',
    hint: 'Prints lying on its back, then you stand it up.',
  },

  font: {
    title: 'Font',
    size: 'Font size',
    height: 'Letter height',
    begins: 'Starts at',
    beginsHint: '0 is the back. Slide it forward and the name starts in front of the back, up to resting on the other name.',
    inAir: 'Part of it starts in the air, so it prints on supports. The 3MF turns them on.',
    spacing: 'Spacing and direction',
    letterSpacing: 'Letter spacing',
    joined: 'Arabic letters that join stay joined.',
    lineSpacing: 'Line spacing',
    thicken: 'Extra thickness',
    align: 'Line up',
    start: 'Start',
    center: 'Centre',
    end: 'End',
    direction: 'Direction',
    auto: 'Automatic',
    rtl: 'Right to left',
    ltr: 'Left to right',
    style: 'Font style',
    all: 'All',
    uploaded: 'Uploaded',
    missing: 'some letters missing',
    upload: 'Upload a font',
    uploadFile: 'Upload a font file',
    licence: "TTF or OTF. Check that the font's licence allows what you sell.",
    styles: { naskh: 'Naskh', ruqaa: 'Ruqaa', kufi: 'Kufi', sans: 'Sans', serif: 'Serif', script: 'Script', display: 'Display' } satisfies Record<FontStyle, string> as Record<FontStyle, string>,
  },

  color: {
    filaments: (n: number): string => count(n, 'filament colour', 'filament colours'),
    tooMany: `More than the ${amsSlots} that fit in one AMS.`,
    rim: 'Rim',
    backing: 'Backing',
    other: (part: string): string => `Another colour for ${part}`,
    otherTitle: 'Another colour',
    names: ['White', 'Ivory', 'Gold', 'Orange', 'Red', 'Pink', 'Purple', 'Petrol', 'Blue', 'Green', 'Grey', 'Black'],
  },

  backing: {
    title: 'Hold letters together',
    backing: 'Backing',
    bridges: 'Bridges',
    none: 'Nothing',
    behind: 'Backing behind',
    behindHint: 'Tap a name to take its backing away or put it back. Loose letters without one are joined with small bridges.',
    margin: 'Edge',
    thickness: 'Thickness',
    bridgeWidth: 'Bridge width',
    bridgeHeight: 'Bridge height',
    rim: 'Rim around the letters',
    on: 'On',
    off: 'Off',
    rimWidth: 'Rim width',
    rimHeight: 'Rim height',
  },

  download: {
    checks: 'Checks',
    nothingYet: 'Problems will show here.',
    allGood: 'No problems found. Not yet proven on a real print.',
    blocked: 'Fix what is marked in red, then you can download.',
    threeMf: 'Download 3MF',
    threeMfHint: 'Opens in Bambu Studio with every colour loaded.',
    others: 'Other files',
    stl: 'STL',
    stlHint: 'One shape, without colours',
    picture: 'Picture',
    pictureHint: 'PNG on white',
    design: 'Design file',
    designHint: 'Opens here again, on any device',
    summary: 'Print summary',
    size: 'Size',
    volume: 'Volume',
    cm3: (n: string): string => `${n} cm³`,
    colors: 'Colours',
    layers: 'Layers',
    layersValue: (layer: number, nozzle: number): string => `${layer} mm with a ${nozzle} mm nozzle`,
    walls: 'Walls and fill',
    wallsValue: (walls: number, infill: number): string => `${walls} walls, ${infill}% fill`,
    supports: 'Supports',
    noSupports: 'None needed',
    needsSupports: 'Needed. The 3MF turns them on.',
    nozzles: `Too wide for both nozzles: the second one cannot reach the left ${bothNozzles.fromX} mm of the bed. Check which nozzle prints each colour in Bambu Studio.`,
    noTower: 'No room beside it for the tower that cleans the nozzle between colours. In Bambu Studio, move the tower or turn the prime tower off.',
    changeAt: (height: number): string => `One filament change at ${height} mm gives both colours.`,
    starting: `Suggested starting points for the ${printer}. Test them on your printer.`,
  },

  warning: ({ warning: w, font, text }: About): { title: string; detail: string } => {
    const { minStroke, minGap } = PRINT.limits;
    switch (w.kind) {
      case 'loose':
        return {
          title: count(w.count, 'separate piece', 'separate pieces'),
          detail: w.itemId ? `${text ? `"${text}"` : 'One name'} touches nothing where it starts. Start it further back.` : 'Join them before downloading, or they print as loose bits.',
        };
      case 'missing':
        return { title: `${font ?? 'This font'} cannot draw ${w.chars.join(' ')}`, detail: 'Left out of the model.' };
      case 'thin':
        return { title: count(w.count, 'thin stroke', 'thin strokes'), detail: `Under ${minStroke} mm, so it may not print cleanly.` };
      case 'gap':
        return { title: count(w.count, 'narrow gap', 'narrow gaps'), detail: `Under ${minGap} mm, so it may close up.` };
      case 'same-height':
        return { title: 'Crossing names are the same height', detail: 'They blend together where they cross.' };
      case 'covered':
        return { title: 'Hard to read', detail: `Taller names hide ${w.count}% of ${text ? `"${text}"` : 'this one'}, or one of its dots.` };
      case 'tips':
        return { title: 'May fall over', detail: `By calculation it tips over when it leans ${w.count}°. This is a guide, not a tested result.` };
      case 'too-big':
        return { title: 'Larger than the print bed', detail: `The bed is ${bed.x} × ${bed.y} mm.` };
    }
  },
  fix: (fix: Fix): string => {
    switch (fix.type) {
      case 'hold':
        return fix.hold === 'backing' ? 'Add a backing' : 'Add bridges';
      case 'fallback':
        return `Use ${fontById(fix.fontId)?.name ?? fix.fontId} for those words`;
      case 'remove-chars':
        return `Remove ${fix.chars.join(' ')}`;
      case 'thicken':
        return `Thicken by ${fix.by} mm`;
      case 'fill-gaps':
        return 'Fill the gaps';
      case 'raise':
        return `Raise one to ${fix.height} mm`;
      case 'place':
        return 'Move them apart';
      case 'start':
        return fix.start === 0 ? 'Start it at the back' : `Start it at ${fix.start} mm`;
      case 'foot':
        if (fix.choose) return 'Choose the letters for me';
        return fix.style === 'feet' ? `Use small feet, ${fix.depth} mm deep` : `Use one wide foot, ${fix.depth} mm deep`;
      case 'scale':
        return 'Shrink to fit';
    }
  },

  designs: {
    empty: 'Nothing saved yet. Press Save to keep the design on screen.',
    open: (name: string): string => `Open ${name}`,
    remove: (name: string): string => `Delete ${name}`,
    delete: 'Delete',
    deleted: 'Deleted',
    bringBack: 'Bring back',
    where: 'Saved in this browser only. Clearing its data deletes them, so download the design file of anything you want to keep for sure.',
    unsaved: (name: string): string => `${name} (unsaved changes)`,
  },

  notice: {
    notKeeping: 'This browser is not keeping your work. Download the design file to keep it.',
    notSaved: 'This browser could not save the design. Download the design file instead.',
    notDeleted: 'The design could not be deleted.',
    opened: 'Design opened.',
    goBack: 'Go back to my last design',
    kept: 'Your last design is kept in My designs.',
    noPicture: 'The picture could not be made in this browser.',
    linkFont: 'A link cannot carry your uploaded font. Send the design as a file instead.',
    downloadIt: 'Download it',
    linkCopied: 'Link copied. Anyone who opens it sees this design.',
    linkInBar: 'The link is in the address bar, ready to copy.',
    offline: 'Part of Name Maker could not be loaded. Check your connection, or reload the page.',
    crashed: 'Something went wrong here. Loading the page again usually helps, and saved designs are kept.',
    notBuilt: 'This design could not be built. Change the text or font, or try again.',
    tryAgain: 'Try again',
    noFile: 'The file could not be made.',
    noFileOffline: 'The file could not be made. Check your connection.',
  },
  /** Null when the file could not even be read. */
  uploadError: (code: UploadErrorCode | 'network' | null): string => {
    switch (code) {
      case 'network':
        return 'The font could not be checked. Check your connection.';
      case 'web-font':
        return 'This font file is made for web pages. Choose the TTF or OTF file of the font.';
      case 'collection':
        return 'This file holds several fonts. Choose a TTF or OTF file with one font.';
      case 'too-big':
        return `This font is larger than ${MAX_FONT_BYTES / 1024 / 1024} MB, which makes designs too heavy to save.`;
      case 'not-a-font':
        return 'This is not a working TTF or OTF font file.';
      case null:
        return 'The font file could not be read. Try choosing it again.';
    }
  },
  openError: {
    damaged: {
      file: 'This file is damaged and cannot be opened. Your current design is unchanged.',
      link: 'This link is incomplete. Copy the whole link, or ask for it to be sent again. Your current design is unchanged.',
    },
    'not-a-design': {
      file: 'This is not a Name Maker design file. Your current design is unchanged.',
      link: 'This link does not hold a design. Your current design is unchanged.',
    },
    'newer-version': {
      file: 'This design was made with a newer version. Reload the page to update, then open it again.',
      link: 'This design was made with a newer version. Reload the page to update, then open the link again.',
    },
  } satisfies Record<DesignErrorCode, { file: string; link: string }> as Record<DesignErrorCode, { file: string; link: string }>,
};

export type Words = typeof en;
