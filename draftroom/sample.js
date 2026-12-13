export const sampleName = 'Riverside Studio - Plan Set.pdf';
export const sampleSheets = [
  { code: 'A-101', name: 'Ground Floor Plan' },
  { code: 'A-102', name: 'Level 02 Floor Plan' },
  { code: 'A-201', name: 'Building Elevations' },
];

const width = 842;
const height = 595;
const point = (x, y) => ({ x: x / width, y: 1 - y / height });

export const sampleMarkups = [
  { id: 'sample-entry', page: 1, type: 'note', title: 'Confirm entry clearance', detail: 'Verify clear opening at the main entry.', status: 'open', color: '#d75c32', author: 'Maya Chen', points: [point(221, 165)] },
  { id: 'sample-kitchen', page: 1, type: 'rect', title: 'Millwork revision', detail: 'Coordinate the counter depth with interiors.', status: 'in-review', color: '#5374b7', author: 'Leo Martin', points: [point(371, 474), point(496, 441)] },
  { id: 'sample-length', page: 1, type: 'distance', title: 'Corridor width', detail: 'Clear width measured between wall faces.', status: 'resolved', color: '#367c68', author: 'Maya Chen', points: [point(541, 286), point(541, 329)] },
  { id: 'sample-storage', page: 1, type: 'highlight', title: 'Storage layout', detail: 'Check shelving against the equipment list.', status: 'open', color: '#c79328', author: 'Noah Park', points: [point(444, 224), point(516, 211)] },
  { id: 'sample-level', page: 2, type: 'note', title: 'Check guardrail return', detail: 'Coordinate the guardrail at the landing.', status: 'open', color: '#d75c32', author: 'Maya Chen', points: [point(589, 279)] },
];

const wall = '#303834';
const fine = '#79837c';
const faint = '#c3cbc3';

function drawing(page, regular, bold, rgb) {
  function color(hex) {
    return rgb(...[1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255));
  }

  function line(x1, y1, x2, y2, stroke = fine, weight = .55, dashArray) {
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color: color(stroke), thickness: weight, dashArray });
  }

  function box(x, y, w, h, stroke = fine, fill, weight = .55) {
    page.drawRectangle({ x, y, width: w, height: h, borderColor: stroke ? color(stroke) : undefined, borderWidth: stroke ? weight : 0, color: fill ? color(fill) : undefined });
  }

  function circle(x, y, size, stroke = fine, fill) {
    page.drawCircle({ x, y, size, borderColor: color(stroke), borderWidth: .55, color: fill ? color(fill) : undefined });
  }

  function label(text, x, y, size = 7, options = {}) {
    const font = options.bold ? bold : regular;
    const offset = options.center ? font.widthOfTextAtSize(text, size) / 2 : 0;
    page.drawText(text, { x: x - offset, y, size, font, color: color(options.color ?? wall) });
  }

  return { line, box, circle, label };
}

function frame(d, sheet, pageNumber) {
  d.box(24, 24, 794, 547, '#a4aba1', undefined, .65);
  d.line(24, 530, 818, 530, '#a4aba1');
  d.label('RIVERSIDE STUDIO', 41, 548, 12, { bold: true });
  d.label('ARCHITECTURAL DRAWINGS', 744, 550, 6.4, { center: true, color: fine });
  d.label('ISSUED FOR REVIEW', 744, 539, 6, { center: true, color: fine });
  d.line(24, 76, 818, 76, '#a4aba1');
  d.label('RIVERSIDE STUDIO  /  DESIGN DEVELOPMENT', 41, 56, 7, { bold: true });
  d.label('01  /  ARCHITECTURE', 41, 41, 6.5, { color: fine });
  d.line(349, 24, 349, 76, '#a4aba1');
  d.line(649, 24, 649, 76, '#a4aba1');
  d.line(742, 24, 742, 76, '#a4aba1');
  d.label('DRAWING TITLE', 362, 61, 6, { color: fine });
  d.label(sheet.name.toUpperCase(), 362, 43, 12, { bold: true });
  d.label('SCALE', 662, 61, 6, { color: fine });
  d.label('1:100', 662, 44, 10, { bold: true });
  d.label(`SHEET 0${pageNumber}`, 753, 61, 6, { color: fine });
  d.label(sheet.code, 753, 42, 13, { bold: true });
}

function horizontalDimension(d, x1, x2, y, wallY, value) {
  d.line(x1, wallY + 3, x1, y + 5, faint, .4);
  d.line(x2, wallY + 3, x2, y + 5, faint, .4);
  d.line(x1, y, x2, y, fine, .4);
  for (const x of [x1, x2]) d.line(x - 2, y - 2, x + 2, y + 2, fine, .55);
  d.label(value, (x1 + x2) / 2, y + 3, 6, { center: true, color: fine });
}

function plan(d, upper) {
  const left = 135;
  const right = 711;
  const top = 476;
  const bottom = 146;
  const lowSpine = 286;
  const highSpine = 329;
  const columns = [left, 305, 507, right];
  const rows = [top, highSpine, lowSpine, bottom];

  d.box(left, bottom, right - left, top - bottom, undefined, '#f8f9f5');
  d.box(left, lowSpine, right - left, highSpine - lowSpine, undefined, '#edf0e8');
  d.box(595, bottom, right - 595, lowSpine - bottom, undefined, '#f1f3ee');
  d.box(left, bottom, 169, lowSpine - bottom, undefined, '#f1f3ee');

  columns.forEach((x, index) => {
    d.line(x, 119, x, 506, '#b7c0b6', .45, [3, 3]);
    d.circle(x, 511, 8, '#a0aa9f', '#ffffff');
    d.label('ABCD'[index], x, 508.6, 6.5, { center: true, bold: true });
  });
  rows.forEach((y, index) => {
    d.line(108, y, 732, y, '#b7c0b6', .45, [3, 3]);
    d.circle(98, y, 8, '#a0aa9f', '#ffffff');
    d.label(String(index + 1), 98, y - 2.3, 6.5, { center: true, bold: true });
  });
  columns.slice(1).forEach((x, index) => horizontalDimension(d, columns[index], x, 490, top, ['6,000', '7,100', '7,200'][index]));
  d.line(748, bottom, 748, top, fine, .45);
  for (const y of rows) {
    d.line(right + 3, y, 752, y, faint, .45);
    d.line(746, y - 2, 750, y + 2, fine, .65);
  }
  d.label('11,640', 754, 305, 6.5, { color: fine });

  function walls(segments, y, vertical = false) {
    segments.forEach(([start, end]) => {
      if (vertical) d.line(y, start, y, end, wall, 4.4);
      else d.line(start, y, end, y, wall, 4.4);
    });
  }

  function glazing(x1, x2, y) {
    d.line(x1, y - 2, x2, y - 2, '#638477', .7);
    d.line(x1, y + 2, x2, y + 2, '#638477', .7);
    for (let x = x1 + 20; x < x2; x += 20) d.line(x, y - 2, x, y + 2, '#638477', .55);
  }

  function door(x, y, direction = 1) {
    const span = 24;
    d.line(x, y, x, y + direction * span, fine, .68);
    let previous = [x + span, y];
    for (let index = 1; index <= 12; index++) {
      const angle = index * Math.PI / 24;
      const next = [x + Math.cos(angle) * span, y + direction * Math.sin(angle) * span];
      d.line(...previous, ...next, fine, .48);
      previous = next;
    }
  }

  function room(name, code, x, y) {
    d.label(name, x, y, 8, { bold: true, center: true });
    d.label(code, x, y - 11, 6.4, { color: fine, center: true });
  }

  function table(x, y, w, h) {
    d.box(x, y, w, h, fine, '#edece4');
    for (let offset = 10; offset < w - 4; offset += 19) {
      d.box(x + offset - 4, y - 7, 8, 5, fine, '#fafaf6');
      d.box(x + offset - 4, y + h + 2, 8, 5, fine, '#fafaf6');
    }
  }

  walls([[left, 153], [277, 322], [490, 525], [691, right]], top);
  [[153, 277], [322, 490], [525, 691]].forEach(([a, b]) => glazing(a, b, top));
  walls([[left, 160], [201, 204], [244, 318], [386, 449], [501, 539], [580, 616], [673, right]], bottom);
  [[160, 201], [318, 386], [449, 501], [539, 580], [616, 673]].forEach(([a, b]) => glazing(a, b, bottom));
  walls([[bottom, top]], left, true);
  walls([[bottom, top]], right, true);
  walls([[highSpine, top]], 305, true);
  walls([[highSpine, top]], 507, true);
  walls([[bottom, lowSpine]], 305, true);
  walls([[bottom, lowSpine]], 423, true);
  walls([[bottom, lowSpine]], 527, true);
  walls([[bottom, lowSpine]], 595, true);
  walls([[left, 257], [281, 339], [363, 463], [487, 520], [544, 663], [687, right]], lowSpine);
  walls([[left, 250], [274, 352], [376, 559], [583, right]], highSpine);
  [257, 339, 463, 520, 663].forEach(x => door(x, lowSpine, -1));
  [250, 352, 559].forEach(x => door(x, highSpine));
  door(204, bottom);
  door(220, bottom);

  table(178, 395, 80, 27);
  table(334, 389, 62, 22);
  table(413, 389, 62, 22);
  table(556, 398, 53, 25);
  table(627, 398, 52, 25);
  d.box(319, 445, 174, 20, fine, '#ebece5');
  for (let x = 343; x < 489; x += 23) d.line(x, 445, x, 465, fine, .42);
  d.box(433, 157, 82, 19, fine, '#eaede6');
  for (let x = 448; x < 515; x += 14) d.line(x, 157, x, 176, fine, .42);
  d.box(609, 167, 70, 39, fine, '#e7ebe4');
  for (let y = 170; y < 206; y += 4) d.line(609, y, 679, y, fine, .42);
  d.line(616, 186, 669, 186, fine, .52);
  d.line(665, 189, 669, 186, fine, .52);
  d.line(665, 183, 669, 186, fine, .52);
  d.box(152, 166, 41, 18, fine, '#e7eae2');
  d.box(146, 190, 18, 40, fine, '#e7eae2');
  d.circle(178, 208, 10, fine, '#fafbf7');
  table(329, 170, 72, 22);
  for (const x of [545, 570]) {
    d.box(x - 6, 161, 12, 15, fine, '#f7f9f3');
    d.circle(x, 171, 4.5);
  }

  room(upper ? 'MEETING ROOM' : 'CONFERENCE', upper ? '201' : '101', 220, 364);
  room(upper ? 'LIBRARY' : 'DESIGN STUDIO', upper ? '202' : '102', 405, 357);
  room(upper ? 'PROJECT STUDIO' : 'WORKROOM', upper ? '203' : '103', 611, 362);
  room(upper ? 'LOUNGE' : 'RECEPTION', upper ? '204' : '104', 224, 234);
  room('BREAKOUT', upper ? '205' : '105', 365, 224);
  room('STORAGE', upper ? '206' : '106', 476, 239);
  room('WC', upper ? '207' : '107', 560, 219);
  room('STAIR', upper ? '208' : '108', 650, 239);
  d.label('CIRCULATION', 411, 304, 6.5, { center: true, color: fine });
  d.line(224, bottom - 5, 224, 123, fine, .65);
  d.label(upper ? 'FROM LEVEL 01' : 'MAIN ENTRY', 224, 114, 6.5, { center: true, bold: true });

  d.circle(756, 119, 12, '#8b978b', '#ffffff');
  d.line(756, 110, 756, 127, wall, .8);
  d.line(756, 127, 752, 120, wall, .8);
  d.line(756, 127, 760, 120, wall, .8);
  d.label('N', 756, 135, 7, { center: true, bold: true });
  d.label('0', 602, 101, 6, { color: fine });
  d.label('5 m', 674, 101, 6, { color: fine });
  for (let index = 0; index < 5; index++) d.box(604 + index * 14.17, 110, 14.17, 3, fine, index % 2 ? '#ffffff' : '#58665a', .4);
}

function elevations(d) {
  function facade(y, title, reverse) {
    d.line(117, y, 745, y, wall, 1.1);
    d.box(156, y, 532, 104, wall, '#f1f2eb', 1.15);
    d.box(reverse ? 184 : 527, y, 125, 115, wall, '#e5e9e0', .95);
    for (let x = 166; x < 685; x += 10) d.line(x, y + 5, x, y + 101, '#c6cfc3', .4);
    d.line(151, y + 105, 693, y + 105, wall, 1.1);
    d.line(156, y + 55, 688, y + 55, wall, .7);
    for (let x = 181; x <= 627; x += 75) {
      d.box(x, y + 64, 42, 27, wall, '#d5e2df', .6);
      d.line(x + 21, y + 64, x + 21, y + 91, fine, .5);
      d.box(x, y + 15, 42, 25, wall, '#d5e2df', .6);
      d.line(x + 21, y + 15, x + 21, y + 40, fine, .5);
    }
    const doorX = reverse ? 332 : 406;
    d.box(doorX, y, 33, 43, wall, '#d4e0dc', .8);
    d.line(doorX + 16.5, y, doorX + 16.5, y + 43, fine, .65);
    d.label(title, 156, y - 20, 8, { bold: true });
  }
  facade(330, '01  /  NORTH ELEVATION', false);
  facade(146, '02  /  SOUTH ELEVATION', true);
}

export async function makeSample({ PDFDocument, StandardFonts, rgb }) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle('Riverside Studio - Plan Set');
  for (const [index, sheet] of sampleSheets.entries()) {
    const page = pdf.addPage([width, height]);
    const draft = drawing(page, regular, bold, rgb);
    frame(draft, sheet, index + 1);
    if (index < 2) plan(draft, index === 1);
    else elevations(draft);
  }
  return pdf.save();
}
