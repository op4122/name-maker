import { PRINT } from '../../config/print.ts';
import type { BuildResult } from '../build.ts';
import { backedBy, type Design } from '../design.ts';
import { placeOnBed } from './bed.ts';

export interface Summary {
  size: { x: number; y: number; z: number };
  volumeCm3: number;
  colors: { color: string; name: string }[];
  /** Height in mm for one filament change that gives every colour. Null if one is not enough. */
  changeAt: number | null;
  /** True if several colours are wider than the area that both nozzles reach. */
  checkNozzles: boolean;
  /** True if several colours leave no room on the bed for the purge tower. */
  noTower: boolean;
  /** Starting points from the config, not proven on a real print. */
  settings: { layerHeight: number; nozzle: number; walls: number; infill: number; supports: boolean };
}

export function printSummary(design: Design, result: BuildResult): Summary {
  const { bothNozzles } = PRINT.printer;
  const colors = result.parts.map(({ color, name }) => ({ color, name }));
  // With a backing, everything above it is lettering. If that is one colour, two filaments
  // can be swapped by hand at the top of the backing.
  const { product, outline } = design;
  const tallFoot = product.kind === 'stand' && product.foot.style !== 'flat';
  const written = design.items.filter((i) => i.text.trim() !== '');
  const backed = backedBy(design);
  const oneSwap = written.every((i) => backed.has(i.id)) && colors.length === 2 && !outline.show && !tallFoot && Object.values(result.levels).every((l) => l.bottom === 0);
  const lettering = new Set(written.map((i) => i.color));
  return {
    size: result.size,
    volumeCm3: result.volume / 1000,
    colors,
    changeAt: oneSwap && lettering.size === 1 ? design.backing.thickness : null,
    checkNozzles: colors.length > 1 && result.size.x > bothNozzles.toX - bothNozzles.fromX,
    noTower: !placeOnBed({ minX: 0, maxX: result.size.x, minY: 0, maxY: result.size.y }, colors.length).towerFits,
    settings: {
      layerHeight: PRINT.printer.layerHeight,
      nozzle: PRINT.printer.nozzle,
      walls: 3,
      infill: 15,
      supports: result.overhang,
    },
  };
}
