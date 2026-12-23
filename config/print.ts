/**
 * Every print setting in one place. All lengths are in millimetres.
 * These are starting points: nothing here has been proven on a real print yet.
 */
export const PRINT = {
  printer: {
    /** Usable bed. An A1 mini is 180 x 180 x 180. */
    bed: { x: 256, y: 256, z: 256 },
    nozzle: 0.4,
    layerHeight: 0.2,
  },
  limits: {
    /** Strokes thinner than this are flagged. Two nozzle widths. */
    minStroke: 0.8,
    /** Gaps narrower than this tend to close up. One nozzle width. */
    minGap: 0.4,
    /** Overlapping items need at least this height difference to read apart. */
    minStep: 0.6,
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
