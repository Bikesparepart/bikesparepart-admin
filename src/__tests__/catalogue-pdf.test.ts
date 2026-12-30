import { describe, expect, it } from 'vitest';
import { figLabels, looksLikePartNumber, parseLayout, tidyTitle, type PageText } from '@/lib/catalogue-pdf/layout';
import { drawingBox } from '@/lib/catalogue-pdf/raster';
import type { TextRun } from '@/lib/catalogue-pdf/types';

/** Text run helper: x, baseline y, text height, approximate width. */
const run = (str: string, x: number, y: number, h = 8): TextRun => ({ str, x, y, h, w: str.length * h * 0.5 });

/** One landscape spread in the "diagram above the table" style, both halves a plate. */
function spreadAboveTable(): PageText {
  const half = (x0: number, plateNo: string, title: string, rows: [string, string, string, string, string?][], callouts: [string, number, number][]) => [
    run(`Plate No. ${plateNo}`, x0 + 20, 40, 9),
    run(`: ${title}`, x0 + 78, 40, 9),
    ...callouts.map(([fig, x, y]) => run(fig, x0 + x, y, 5.8)),
    run('No.', x0 + 34, 326),
    run('Part No.', x0 + 64, 326),
    run('Description', x0 + 114, 326),
    run('Qty/', x0 + 252, 322, 6),
    run('Veh.', x0 + 252, 329, 6),
    run('Remarks', x0 + 296, 326),
    ...rows.flatMap(([fig, part, desc, qty, remarks], i) => [
      ...(fig ? [run(fig, x0 + 38, 348 + i * 10.2)] : []),
      run(part, x0 + 58, 348 + i * 10.2),
      run(desc, x0 + 114, 348 + i * 10.2),
      run(qty, x0 + 257, 348 + i * 10.2),
      ...(remarks ? [run(remarks, x0 + 277, 348 + i * 10.2)] : []),
    ]),
    run('3', x0 + 380, 549, 9),
  ];
  return {
    page: 8,
    width: 825,
    height: 567,
    runs: [
      ...half(0, '2', 'VALVE', [
        ['1', 'DU 1011 91', 'Shaft Rocker', '2'],
        ['2', 'DF 1010 55', 'Screw', '2'],
        ['', 'DF 1010 56', 'Screw', '2', 'Alt.'],
      ], [['1', 120, 150], ['2', 200, 90]]),
      ...half(412, '3', 'CAMSHAFT / TENSIONER', [
        ['1', '36 3110 06', 'Chain Guide Kit', '1', 'Ref. Page No. 58'],
        ['10', '39 0748 01', 'Screw Pan Cross', '2'],
        ['14A', 'DD 7002 3N', 'Tensioner Assly./O ring', '1'],
      ], [['1', 290, 140], ['10', 165, 120], ['10', 190, 205], ['14A', 260, 280], ['99', 100, 100]]),
    ],
  };
}

describe('catalogue PDF layout', () => {
  it('recognises part numbers and figure labels', () => {
    expect(looksLikePartNumber('36 DZ00 24')).toBe(true);
    expect(looksLikePartNumber('DD 7002 3N')).toBe(true);
    expect(looksLikePartNumber('36DU1001')).toBe(true);
    expect(looksLikePartNumber('39102021 O Ring')).toBe(false);
    expect(looksLikePartNumber('Ref. Page')).toBe(false);
    expect(looksLikePartNumber('12')).toBe(false);
    expect(figLabels('14A/14B')).toEqual(['14A', '14B']);
    expect(figLabels('Bolt')).toEqual([]);
    expect(tidyTitle(': CAMSHAFT / TENSIONER')).toBe('Camshaft / Tensioner');
    expect(tidyTitle('STAND ,STEP AND STAY LH/RH')).toBe('Stand ,Step and Stay LH/RH');
    expect(tidyTitle('Cover Cylinder Head')).toBe('Cover Cylinder Head');
  });

  it('reads plates, rows, variants and call-outs from a two-plate spread', () => {
    const { plates, warnings } = parseLayout([spreadAboveTable()]);
    expect(warnings).toEqual([]);
    expect(plates.map((p) => [p.plateNo, p.title])).toEqual([
      ['2', 'Valve'],
      ['3', 'Camshaft / Tensioner'],
    ]);
    const valve = plates[0]!;
    expect(valve.rows).toEqual([
      { figNo: '1', partNumber: 'DU 1011 91', description: 'Shaft Rocker', quantity: '2', remarks: '' },
      { figNo: '2', partNumber: 'DF 1010 55', description: 'Screw', quantity: '2', remarks: '' },
      // No figure printed: a variant of the figure above.
      { figNo: '2', partNumber: 'DF 1010 56', description: 'Screw', quantity: '2', remarks: 'Alt.' },
    ]);
    const cam = plates[1]!;
    expect(cam.rows.map((r) => r.figNo)).toEqual(['1', '10', '14A']);
    expect(cam.rows[0]!.remarks).toBe('Ref. Page No. 58');
    // Diagram above the table, call-outs matched to the table (99 is not a figure).
    expect(cam.diagram?.page).toBe(8);
    expect(cam.diagram?.callouts.map((c) => c.figNo).sort()).toEqual(['1', '10', '10', '14A']);
    expect(cam.diagram!.region.x0).toBeGreaterThanOrEqual(412);
  });

  it('uses the facing page as the diagram when the table fills its sheet', () => {
    const page: PageText = {
      page: 14,
      width: 842,
      height: 595,
      runs: [
        run('1', 60, 160, 9),
        run('2', 300, 200, 9),
        run('Front Wheel Direction', 290, 559, 10),
        run('Plate No.: 2', 449, 39, 15),
        run('Cylinder Head', 449, 65, 15),
        run('No.', 453, 94, 10),
        run('Part No.', 480, 94, 10),
        run('Description', 527, 94, 10),
        run('Qty.', 699, 94, 10),
        run('Remarks', 752, 94, 10),
        run('1', 457, 117, 10),
        run('JE 5110 47', 474, 117, 10),
        run('Bolt Cylinder Head K11', 529, 117, 10),
        run('4', 702, 117, 10),
        run('2', 457, 133, 10),
        run('59 0400 50', 474, 133, 10),
        run('Flanged Bolt M8 x 1 x 148L', 529, 133, 10),
        run('1', 702, 133, 10),
      ],
    };
    const { plates } = parseLayout([page]);
    expect(plates).toHaveLength(1);
    expect(plates[0]!.title).toBe('Cylinder Head');
    expect(plates[0]!.rows.map((r) => `${r.figNo}|${r.partNumber}|${r.quantity}`)).toEqual(['1|JE 5110 47|4', '2|59 0400 50|1']);
    expect(plates[0]!.diagram?.region.x1).toBeLessThanOrEqual(421);
    expect(plates[0]!.diagram?.callouts.map((c) => c.figNo)).toEqual(['1', '2']);
  });

  it('reads kit lists and skips the pictorial index', () => {
    const kitPage: PageText = {
      page: 37,
      width: 825,
      height: 567,
      runs: [
        run('KIT LIST FOR PLATINA', 23, 40, 9),
        run('Kit Part No.', 36, 64, 5.8),
        run('Kit Description', 73, 63.5, 5.8),
        run('Part No.', 200, 68, 5.8),
        run('Description', 278, 68.6, 5.8),
        run('Qty./Kit', 360, 68, 5.8),
        run('1', 25, 80.5, 7),
        run('36DU1001', 36, 80.5, 7),
        run('O Ring Kit', 74, 80.5, 7),
        run('39102021', 195.5, 80.5, 7),
        run('O Ring', 232, 80.5, 7),
        run('2', 371, 80.5, 7),
        run('39256921', 195.5, 90.7, 7),
        run('O Ring', 232, 90.7, 7),
        run('1', 371, 90.7, 7),
      ],
    };
    const indexPage: PageText = {
      page: 5,
      width: 825,
      height: 567,
      runs: [run('Pictorial Index', 23, 41, 12), run('PLATE NO. : 19', 24, 60, 6), run('PLATE NO. : 20', 216, 60, 6), run('PAGE NO.:', 170, 60, 6)],
    };
    const { kits, plates } = parseLayout([indexPage, kitPage]);
    expect(plates).toEqual([]);
    expect(kits).toEqual([
      {
        partNumber: '36DU1001',
        description: 'O Ring Kit',
        components: [
          { partNumber: '39102021', description: 'O Ring', quantity: '2' },
          { partNumber: '39256921', description: 'O Ring', quantity: '1' },
        ],
      },
    ]);
  });
});

describe('diagram cropping', () => {
  it('drops the frame and trims to the drawing', () => {
    const width = 200;
    const height = 150;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    const ink = (x: number, y: number) => data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
    // Frame two pixels in from the edge.
    for (let x = 2; x < 198; x++) {
      ink(x, 2);
      ink(x, 147);
    }
    for (let y = 2; y < 148; y++) {
      ink(2, y);
      ink(197, y);
    }
    // The drawing: a filled block.
    for (let y = 50; y < 90; y++) for (let x = 60; x < 140; x++) ink(x, y);
    const box = drawingBox({ data, width, height })!;
    expect(box.x0).toBeGreaterThan(50);
    expect(box.x0).toBeLessThanOrEqual(60);
    expect(box.x1).toBeGreaterThanOrEqual(139);
    expect(box.x1).toBeLessThan(150);
    expect(box.y0).toBeGreaterThan(40);
    expect(box.y1).toBeLessThan(100);
  });

  it('returns null for an empty area', () => {
    const data = new Uint8ClampedArray(100 * 100 * 4).fill(255);
    expect(drawingBox({ data, width: 100, height: 100 })).toBeNull();
  });
});
