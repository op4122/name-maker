/**
 * Every print setting in one place. All lengths are in millimetres.
 * These are starting points: nothing here has been proven on a real print yet.
 */
export const PRINT = {
  printer: {
    name: 'Bambu Lab X2D',
    /** Usable bed, from the X2D profile in Bambu Studio. The main nozzle alone reaches 261 high. */
    bed: { x: 256, y: 256, z: 256 },
    /** The part of the width that both nozzles reach. The second one stops short of the left edge. */
    bothNozzles: { fromX: 20.5, toX: 256 },
    nozzles: 2,
    nozzle: 0.4,
    layerHeight: 0.2,
    /** Colours that one AMS holds. */
    amsSlots: 4,
    /** Bambu Studio's tower for cleaning the nozzle between colours: its width, and the space to keep around it. */
    purgeTower: { size: 35, margin: 5 },
    /**
     * Names of presets that come with Bambu Studio, spelled exactly as it spells them. The 3MF
     * names them, and Bambu Studio then fills in its own values for temperatures, speeds and
     * printer commands. A different printer needs other names here.
     */
    studio: {
      /** The version the file claims. A newer one than the user has installed would bring up a notice. */
      version: '02.05.00.66',
      model: 'Bambu Lab X2D',
      printer: 'Bambu Lab X2D 0.4 nozzle',
      process: '0.20mm Standard @BBL X2D',
      filament: 'Bambu PLA Basic @BBL X2D 0.4 nozzle',
      material: 'PLA',
      plate: 'Textured PEI Plate',
    },
  },
  limits: {
    /** Strokes thinner than this are flagged. Two nozzle widths. */
    minStroke: 0.8,
    /** Gaps narrower than this tend to close up. One nozzle width. */
    minGap: 0.4,
    /** Overlapping items need at least this height difference to read apart. */
    minStep: 0.6,
    /** A name of several letters warns when taller ones hide more than this part of it, */
    maxCovered: 0.3,
    /** and any text when they hide more than this part of a separate piece, such as a dot. */
    maxPieceCovered: 0.5,
    /** Degrees a stand can lean, by calculation, before it warns that it may fall over. */
    minTipAngle: 8,
  },
  clearance: {
    /** Gap on EACH side of a joint. */
    slot: 0.2,
    peg: 0.2,
    /** Set to true only after measuring a real calibration print. */
    tested: false,
  },
  whatsappNumber: '',
  customerScreen: {
    enabled: false,
  },
} as const;
