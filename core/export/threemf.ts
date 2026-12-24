import { strToU8, zipSync, type Zippable } from 'fflate';
import { PRINT } from '../../config/print.ts';
import type { MeshData, Part } from '../build.ts';
import { placeOnBed, type Box } from './bed.ts';
import { projectSettings } from './studio.ts';

export interface ExportObject {
  name: string;
  /** Aligned parts, one per colour. */
  parts: Part[];
  /** Offset from the other objects. The whole layout is then placed on the bed. */
  x?: number;
  y?: number;
}

/** Text that is safe inside an XML attribute. Control characters are not allowed in XML at all. */
function xml(text: string): string {
  return text
    .replace(/[\u0000-\u001F\u007F\uFFFE\uFFFF]/g, '')
    .replace(/\p{Cs}/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** The space the whole layout takes up, before it is placed on the bed. */
function boundsOf(objects: ExportObject[]): Box {
  const box: Box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const { parts, x = 0, y = 0 } of objects) {
    for (const { mesh } of parts) {
      for (let i = 0; i < mesh.positions.length; i += 3) {
        box.minX = Math.min(box.minX, mesh.positions[i]! + x);
        box.maxX = Math.max(box.maxX, mesh.positions[i]! + x);
        box.minY = Math.min(box.minY, mesh.positions[i + 1]! + y);
        box.maxY = Math.max(box.maxY, mesh.positions[i + 1]! + y);
      }
    }
  }
  return box;
}

const n = (value: number): string => String(+value.toFixed(5));

function meshXml({ positions, indices }: MeshData): string {
  const out: string[] = ['<mesh><vertices>'];
  for (let i = 0; i < positions.length; i += 3) {
    out.push(`<vertex x="${n(positions[i]!)}" y="${n(positions[i + 1]!)}" z="${n(positions[i + 2]!)}"/>`);
  }
  out.push('</vertices><triangles>');
  for (let i = 0; i < indices.length; i += 3) {
    out.push(`<triangle v1="${indices[i]}" v2="${indices[i + 1]}" v3="${indices[i + 2]}"/>`);
  }
  out.push('</triangles></mesh>');
  return out.join('');
}

/**
 * Writes a 3MF that Bambu Studio opens as one of its own projects: the X2D selected, one filament
 * loaded per colour, and each part set to its filament. A plain 3MF is not enough. Bambu Studio
 * calls it "not from Bambu Lab" and asks the user to match the colours, and one wrong click there
 * leaves a single colour. The Application line is that compatibility mark, so the Description
 * says what really made the file. `supports` turns them on for parts that begin in the air. The colours are also stored the standard way, for other programs.
 */
export function to3mf(objects: ExportObject[], title: string, { supports = false } = {}): Uint8Array {
  const colors = [...new Set(objects.flatMap((o) => o.parts.map((p) => p.color)))];
  const COLORS_ID = 1;
  let nextId = 2;
  const resources: string[] = [];
  const items: string[] = [];
  const settings: string[] = [];
  const start = placeOnBed(boundsOf(objects), colors.length);

  for (const object of objects) {
    const ids = object.parts.map((part) => {
      const id = nextId++;
      const color = colors.indexOf(part.color);
      resources.push(`<object id="${id}" type="model" name="${xml(part.name)}" pid="${COLORS_ID}" pindex="${color}">${meshXml(part.mesh)}</object>`);
      return id;
    });
    const objectId = nextId++;
    resources.push(
      `<object id="${objectId}" type="model" name="${xml(object.name)}"><components>` +
        ids.map((id) => `<component objectid="${id}"/>`).join('') +
        '</components></object>',
    );
    items.push(`<item objectid="${objectId}" transform="1 0 0 0 1 0 0 0 1 ${n(start.x + (object.x ?? 0))} ${n(start.y + (object.y ?? 0))} 0"/>`);
    const filament = (part: Part): number => colors.indexOf(part.color) + 1;
    settings.push(
      `<object id="${objectId}"><metadata key="name" value="${xml(object.name)}"/>` +
        `<metadata key="extruder" value="${object.parts[0] ? filament(object.parts[0]) : 1}"/>` +
        object.parts
          .map(
            (part, i) =>
              `<part id="${ids[i]}" subtype="normal_part"><metadata key="name" value="${xml(part.name)}"/>` +
              `<metadata key="extruder" value="${filament(part)}"/></part>`,
          )
          .join('') +
        '</object>',
    );
  }

  const head = '<?xml version="1.0" encoding="UTF-8"?>\n';
  const model =
    head +
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"' +
    ' xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">' +
    `<metadata name="Title">${xml(title)}</metadata><metadata name="Description">Made with Name Maker</metadata><metadata name="Application">BambuStudio-${PRINT.printer.studio.version}</metadata>` +
    `<resources><m:colorgroup id="${COLORS_ID}">${colors.map((c) => `<m:color color="${c}FF"/>`).join('')}</m:colorgroup>` +
    `${resources.join('')}</resources><build>${items.join('')}</build></model>`;

  const files: Zippable = {
    '[Content_Types].xml': strToU8(
      head +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' +
        '<Default Extension="config" ContentType="application/xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      head +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    ),
    '3D/3dmodel.model': strToU8(model),
    'Metadata/project_settings.config': strToU8(projectSettings(colors, start.tower, supports)),
    'Metadata/model_settings.config': strToU8(`${head}<config>${settings.join('')}</config>`),
  };
  return zipSync(files, { level: 6 });
}
