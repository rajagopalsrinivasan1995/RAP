export const tools = {
  select: { title: 'Select', key: 'V' },
  hand: { title: 'Pan', key: 'H' },
  note: { title: 'Note', key: 'N', color: '#d75c32', hint: 'Click the sheet to place a note' },
  rect: { title: 'Rectangle', key: 'R', color: '#5374b7', hint: 'Drag to draw a rectangle' },
  arrow: { title: 'Arrow', key: 'A', color: '#d75c32', hint: 'Drag from the tail to the tip of the arrow' },
  highlight: { title: 'Highlight', key: 'M', color: '#c79328', hint: 'Drag over the area to highlight' },
  distance: { title: 'Length', key: 'L', color: '#367c68', icon: 'ruler', hint: 'Click the start point to measure length', continueHint: 'Click the end point. Hold Shift to snap horizontally or vertically.' },
  'poly-length': { title: 'Poly Length', key: 'Y', color: '#327681', icon: 'polyLength', hint: 'Click the first point to measure a path', continueHint: 'Click to add a point. Hold Shift to snap. Press Enter or double-click to finish.' },
  area: { title: 'Area', key: 'P', color: '#8561ad', hint: 'Click each corner, then press Enter or double-click to finish' },
  calibrate: { title: 'Reference line', color: '#d75c32', hint: 'Drag between two points at a known distance' },
};

export const statuses = { open: 'Open', 'in-review': 'In review', resolved: 'Resolved' };
export const unitMeters = { m: 1, mm: .001, ft: .3048, in: .0254 };
export const paperUnits = 25.4 / 72;

const formatNumber = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function distance(a, b, viewport) {
  return Math.hypot((a.x - b.x) * viewport.width, (a.y - b.y) * viewport.height);
}

export function measure(markup, viewport, scale) {
  const { type, points } = markup;
  if (!viewport || !scale || points.length < 2) return '';
  if (type === 'distance' || type === 'poly-length') {
    const length = points.slice(1).reduce((total, point, index) => total + distance(points[index], point, viewport), 0);
    return `${formatNumber.format(length * scale.perPoint)} ${scale.unit}`;
  }
  if (type === 'area' && points.length > 2) {
    const crossSum = points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0);
    const area = Math.abs(crossSum) * viewport.width * viewport.height * scale.perPoint ** 2 / 2;
    return `${formatNumber.format(area)} ${scale.unit}²`;
  }
  return '';
}

function bounds(points) {
  return points.reduce((box, [x, y]) => ({
    left: Math.min(box.left, x), right: Math.max(box.right, x),
    top: Math.min(box.top, y), bottom: Math.max(box.bottom, y),
  }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
}

function segmentDistance(x, y, [x1, y1], [x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = dx || dy ? Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

export function hitMarkup(markup, point, viewport, tolerance) {
  const points = markup.points.map(({ x, y }) => [x * viewport.width, y * viewport.height]);
  const x = point.x * viewport.width;
  const y = point.y * viewport.height;
  if (markup.type === 'note') return Math.hypot(x - points[0][0], y - points[0][1]) <= tolerance + 7;
  if (['distance', 'arrow', 'poly-length'].includes(markup.type)) {
    return points.slice(1).some((point, index) => segmentDistance(x, y, points[index], point) <= tolerance);
  }
  if (markup.type === 'area') {
    let inside = false;
    for (let index = 0; index < points.length; index++) {
      const current = points[index];
      const next = points[(index + 1) % points.length];
      if (segmentDistance(x, y, current, next) < tolerance) return true;
      if ((current[1] > y) !== (next[1] > y) && x < (next[0] - current[0]) * (y - current[1]) / (next[1] - current[1]) + current[0]) inside = !inside;
    }
    return inside;
  }
  const box = bounds(points);
  return x >= box.left - tolerance && x <= box.right + tolerance && y >= box.top - tolerance && y <= box.bottom + tolerance;
}

function caption(ctx, text, x, y, color, size, viewport) {
  ctx.font = `600 ${size}px Segoe UI, sans-serif`;
  ctx.textBaseline = 'middle';
  const maxWidth = Math.min(31 * size, viewport.width - 4);
  const padding = size * .5;
  const width = Math.min(ctx.measureText(text).width + padding * 2, maxWidth);
  const height = size * 1.65;
  x = Math.max(2, Math.min(x, viewport.width - width - 2));
  y = Math.max(2, Math.min(y, viewport.height - height - 2));
  ctx.fillStyle = '#fffdfa';
  ctx.strokeStyle = color;
  ctx.lineWidth = size * .075;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, size * .24);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, x + padding, y + height / 2, width - 2 * padding);
}

export function paintMarkup(ctx, markup, viewport, scale, options = {}) {
  const { type, color } = markup;
  const points = markup.points.map(({ x, y }) => [x * viewport.width, y * viewport.height]);
  if (!points.length) return;
  const [[x, y], [endX, endY] = points[0]] = points;
  const size = Math.max(4, Math.min(viewport.width, viewport.height) / 61);
  const box = bounds(points);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size * .18;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (options.draft) ctx.setLineDash([size * .44, size * .28]);

  if (type === 'note') {
    const radius = size * .94;
    ctx.beginPath();
    ctx.roundRect(x - radius, y - radius, radius * 2, radius * 2, radius * .35);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = size * .125;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - radius * .47, y - radius * .24);
    ctx.lineTo(x + radius * .47, y - radius * .24);
    ctx.moveTo(x - radius * .47, y + radius * .2);
    ctx.lineTo(x + radius * .16, y + radius * .2);
    ctx.stroke();
    if (options.exported) {
      caption(ctx, markup.title, x + radius * 1.25, y - radius, color, size, viewport);
    }
  } else if (type === 'rect' || type === 'highlight') {
    ctx.globalAlpha = type === 'highlight' ? .28 : .10;
    ctx.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    ctx.globalAlpha = 1;
    if (type === 'rect' || options.draft) ctx.strokeRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
  } else if (type === 'area' || type === 'poly-length') {
    ctx.beginPath();
    ctx.moveTo(x, y);
    points.slice(1).forEach(point => ctx.lineTo(...point));
    if (type === 'area' && !options.draft) {
      ctx.closePath();
      ctx.globalAlpha = .17;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.stroke();
    points.forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, size * .26, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (type === 'distance' && points.length === 1) {
    ctx.beginPath();
    ctx.arc(x, y, size * .31, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    const angle = Math.atan2(endY - y, endX - x);
    ctx.setLineDash([]);
    ctx.beginPath();
    if (type === 'arrow') {
      const length = size * 1.05;
      ctx.moveTo(endX - length * Math.cos(angle - .5), endY - length * Math.sin(angle - .5));
      ctx.lineTo(endX, endY);
      ctx.lineTo(endX - length * Math.cos(angle + .5), endY - length * Math.sin(angle + .5));
    } else {
      const dx = Math.sin(angle) * size * .49;
      const dy = Math.cos(angle) * size * .49;
      [[x, y], [endX, endY]].forEach(([px, py]) => {
        ctx.moveTo(px - dx, py + dy);
        ctx.lineTo(px + dx, py - dy);
      });
    }
    ctx.stroke();
  }

  const measurement = measure(markup, viewport, scale);
  if (measurement) {
    ctx.setLineDash([]);
    caption(ctx, measurement, (box.left + box.right) / 2 + size * .6, (box.top + box.bottom) / 2 - size * 1.9, color, size, viewport);
  }
  if (options.selected) {
    const pad = size * (type === 'note' ? 1.35 : .7);
    ctx.strokeStyle = color;
    ctx.lineWidth = size * .12;
    ctx.setLineDash([size * .35, size * .3]);
    ctx.strokeRect(box.left - pad, box.top - pad, box.right - box.left + 2 * pad, box.bottom - box.top + 2 * pad);
  }
  ctx.restore();
}
