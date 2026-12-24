import { PRINT } from '../../config/print.ts';

/** Red, green and blue from 0 to 1. */
const channels = (hex: string): number[] => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
const brightness = ([r, g, b]: number[]): number => 0.3 * r! + 0.59 * g! + 0.11 * b!;

/**
 * Cubic millimetres to push through the nozzle when one colour follows another. Traces of a dark
 * colour show up in a light one, so that direction needs the most. These are starting values, not
 * tested on a print: "Re-calculate" in Bambu Studio replaces them with its own.
 */
export function purgeVolume(from: string, to: string): number {
  if (from === to) return 0;
  const [a, b] = [channels(from), channels(to)];
  const lighter = Math.max(0, brightness(b) - brightness(a));
  const apart = Math.hypot(...a.map((v, i) => v - b[i]!)) / Math.sqrt(3);
  return Math.min(900, Math.round(120 + 600 * lighter ** 0.7 + 100 * apart));
}

/**
 * The settings that make Bambu Studio open the file as a project of its own, with one filament
 * loaded per colour. It deliberately has no temperatures, speeds or printer commands: Bambu Studio
 * takes those from the presets named here, as they are installed on the user's computer.
 */
export function projectSettings(colors: string[], tower: { x: number; y: number }, supports = false): string {
  const { studio, nozzles } = PRINT.printer;
  const each = (value: string): string[] => colors.map(() => value);
  const purge = colors.flatMap((from) => colors.map((to) => String(purgeVolume(from, to))));
  // One entry for the process, one per filament and one for the printer. Empty means "nothing changed".
  const unchanged = Array<string>(colors.length + 2).fill('');
  const changed = supports ? ['enable_support', ...unchanged.slice(1)] : unchanged;
  return JSON.stringify(
    {
      from: 'project',
      name: 'project_settings',
      version: studio.version,
      printer_model: studio.model,
      printer_settings_id: studio.printer,
      print_settings_id: studio.process,
      filament_settings_id: each(studio.filament),
      filament_colour: colors,
      filament_type: each(studio.material),
      filament_diameter: each('1.75'),
      filament_extruder_variant: each('Direct Drive Standard'),
      filament_self_index: colors.map((_, i) => String(i + 1)),
      flush_volumes_matrix: Array.from({ length: nozzles }, () => purge).flat(),
      flush_multiplier: Array<string>(nozzles).fill('1'),
      wipe_tower_x: [tower.x.toFixed(3)],
      wipe_tower_y: [tower.y.toFixed(3)],
      curr_bed_type: studio.plate,
      ...(supports && { enable_support: '1' }),
      different_settings_to_system: changed,
      inherits_group: unchanged,
    },
    null,
    4,
  );
}
