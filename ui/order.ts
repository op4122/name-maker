import type { Design } from '../core/design.ts';

/** A design that the home page asks the maker screen to open. */
export interface Order {
  design: Design;
  /** Set for a saved design, so that saving it again updates it. */
  id?: string;
  /** The name that still has to be typed. */
  typeInto?: string | null;
  /** True if it was only just begun, so its names may still be arranged. */
  fresh: boolean;
}
