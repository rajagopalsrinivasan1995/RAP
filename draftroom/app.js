import { hydrateIcons, icon } from './icons.js';
import { distance, hitMarkup, measure, paintMarkup, paperUnits, statuses, tools, unitMeters } from './markup.js';
import { exportDocument, loadDocument, renderPage } from './pdf-workspace.js';
import { makeSample, sampleMarkups, sampleName, sampleSheets } from './sample.js';
import { readValue, saveValues } from './storage.js';

const $ = id => document.getElementById(id);
const editor = document.querySelector('.editor');
const stage = $('stage');
const paper = $('paper');
const overlay = $('markup-canvas');
const dialog = $('markup-dialog');
const scaleDialog = $('scale-dialog');
const mobileLayout = matchMedia('(max-width: 720px)');
const historyLimit = 60;
const maximumZoom = 30;
const minimumZoomFactor = .25;
const canvasEdgeLimit = 4400;
let active;
let data = { markups: [], scales: {} };
let undoStack = [];
let redoStack = [];
let pageNumber = 1;
let page;
let viewport;
let paintTask;
let detailTask;
let detailTimer;
let sheetObserver;
let pageRequest = 0;
let zoomFactor = 1;
let paperScale = 1;
let selected;
let tool = 'select';
let gesture;
let lengthDraft;
let areaPoints = [];
let areaPreview;
let calibration;
let scope = 'current';
let filter = 'all';
let draftNote;
let switchingDocument = false;
let exporting = false;
let saving = 0;
let toastTimer;
let renderTimer;

hydrateIcons();

function showToast(message, symbol = 'info') {
  $('toast-icon').innerHTML = icon(symbol);
  $('toast-text').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4200);
}

function saveState(message, state = 'ok') {
  $('save-label').textContent = message;
  $('save-state').dataset.state = state;
}

async function persist(includeDocument = false) {
  if (!active) return;
  const revision = ++saving;
  const document = active;
  const values = { [`review:${document.id}`]: { ...data, pageNumber } };
  if (includeDocument) {
    values.active = document.sample ? { sample: true } : { bytes: document.bytes, name: document.name };
  }
  saveState('Saving locally…', 'busy');
  try {
    await saveValues(values);
    if (active === document && revision === saving) saveState('Saved locally');
  } catch {
    if (active === document && revision === saving) saveState('Local save unavailable', 'error');
  }
}

function commit(next) {
  undoStack = [...undoStack.slice(1 - historyLimit), data];
  redoStack = [];
  data = next;
  refreshMarkups();
  updatePageInfo();
  void persist();
}

function stepHistory(from, to) {
  if (!from.length) return;
  to.push(data);
  data = from.pop();
  if (!data.markups.some(markup => markup.id === selected)) selected = undefined;
  refreshMarkups();
  updatePageInfo();
  void persist();
}

function initialData(sample) {
  return {
    markups: sample ? sampleMarkups : [],
    scales: sample ? Object.fromEntries(sampleSheets.map((_, index) => [index + 1, { perPoint: paperUnits / 10, unit: 'm', ratio: 100 }])) : {},
  };
}

function passwordPrompt(updatePassword, reason, loadingTask) {
  const form = $('password-dialog');
  $('password-hint').textContent = reason === 2 ? 'That password did not unlock the PDF. Try again.' : 'Enter the password for this PDF.';
  $('pdf-password').value = '';
  form.returnValue = '';
  form.showModal();
  form.addEventListener('close', () => {
    if (form.returnValue === 'unlock') updatePassword($('pdf-password').value);
    else void loadingTask.destroy().catch(() => {});
    $('pdf-password').value = '';
  }, { once: true });
}

async function openDocument(bytes, name, sample = false, interactive = true) {
  if (switchingDocument || exporting) return false;
  switchingDocument = true;
  updateDocumentControls();
  saveState('Opening PDF…', 'busy');
  let loadingTask;
  const previous = active;
  try {
    const id = sample ? 'riverside-sample-v1' : Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
    let encrypted = false;
    loadingTask = loadDocument(bytes);
    loadingTask.onPassword = (updatePassword, reason) => {
      encrypted = true;
      if (interactive) passwordPrompt(updatePassword, reason, loadingTask);
      else void loadingTask.destroy().catch(() => {});
    };
    const pdf = await loadingTask.promise;
    const [saved, pageLabels] = await Promise.all([readValue(`review:${id}`).catch(() => undefined), pdf.getPageLabels().catch(() => null)]);
    active = { id, name, sample, bytes, pdf, encrypted, pageLabels, viewports: new Map() };
    data = saved ? { markups: saved.markups, scales: saved.scales } : initialData(sample);
    undoStack = [];
    redoStack = [];
    selected = undefined;
    zoomFactor = 1;
    pageNumber = Math.max(1, Math.min(saved?.pageNumber || 1, pdf.numPages));
    $('document-name').textContent = name;
    $('project-name').textContent = sample ? 'Riverside Studio' : name.replace(/\.pdf$/i, '');
    $('sheet-count').textContent = pdf.numPages;
    $('sheet-summary').textContent = `${pdf.numPages} ${pdf.numPages === 1 ? 'sheet' : 'sheets'} in this set`;
    updateDocumentControls();
    $('markup-search').value = '';
    setFilter('all');
    setScope('current');
    setTool('select');
    buildSheets();
    await showPage(pageNumber, false);
    await persist(true);
    if (previous) void previous.pdf.destroy().catch(() => {});
    return true;
  } catch (error) {
    if (loadingTask && active === previous) void loadingTask.destroy().catch(() => {});
    if (interactive) showToast(error.name === 'InvalidPDFException' ? 'This file could not be read as a PDF.' : 'The PDF could not be opened.');
    saveState(active ? 'Workspace ready' : 'Open a PDF to begin', active ? 'ok' : 'error');
    return false;
  } finally {
    switchingDocument = false;
    updateDocumentControls();
  }
}

async function closeDocument() {
  if (!active || switchingDocument || exporting) return;
  const current = active;
  switchingDocument = true;
  editor.inert = true;
  updateDocumentControls();
  ++saving;
  saveState('Closing drawing…', 'busy');

  try {
    await saveValues({ active: null, [`review:${current.id}`]: { ...data, pageNumber } });
  } catch {
    switchingDocument = false;
    editor.inert = false;
    updateDocumentControls();
    saveState('Local save unavailable', 'error');
    showToast('The drawing is still open because its review could not be saved.');
    $('close-document').focus();
    return;
  }

  ++pageRequest;
  clearTimeout(renderTimer);
  paintTask?.cancel();
  clearPageDetail();
  sheetObserver?.disconnect();
  active = undefined;
  page = viewport = undefined;
  paintTask = undefined;
  sheetObserver = undefined;
  selected = undefined;
  data = initialData(false);
  undoStack = [];
  redoStack = [];
  cancelGesture();
  setTool('select');
  paper.hidden = true;
  $('pdf-canvas').width = 0;
  overlay.width = 0;
  $('sheet-list').replaceChildren();
  $('markup-list').replaceChildren();
  void current.pdf.destroy().catch(() => {});

  switchingDocument = false;
  editor.inert = false;
  updateDocumentControls();
  $('open-file').focus();
}

async function openSample() {
  try {
    return await openDocument(await makeSample(globalThis.PDFLib), sampleName, true);
  } catch (error) {
    console.error(error);
    saveState('Open a PDF to begin', 'error');
    showToast('The sample plan set could not be loaded.');
    return false;
  }
}

function updateDocumentControls() {
  const busy = switchingDocument || exporting;
  $('open-file').disabled = busy;
  $('open-sample').disabled = busy;
  $('export-file').disabled = !active || busy;
  $('close-document').disabled = !active || busy;
  $('document-tab').hidden = !active;
  $('empty-drawing').hidden = Boolean(active) || busy;
  $('save-state').hidden = !active && !busy;
  const projectName = $('project-name');
  projectName.hidden = !active;
  projectName.previousElementSibling.hidden = !active;
  editor.classList.toggle('no-document', !active);
  $('export-file').lastElementChild.textContent = exporting ? 'Exporting…' : 'Export PDF';
}

function sheetInfo(number) {
  if (active?.sample) return sampleSheets[number - 1];
  return { code: String(number).padStart(2, '0'), name: active?.pageLabels?.[number - 1] || `Page ${number}` };
}

function buildSheets() {
  const document = active;
  const list = $('sheet-list');
  list.replaceChildren();
  sheetObserver?.disconnect();
  sheetObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const number = Number(entry.target.dataset.page);
      void drawThumbnail(document, number, entry.target.querySelector('.thumb'));
    }
  }, { root: list, rootMargin: '120px' });

  for (let number = 1; number <= document.pdf.numPages; number++) {
    const info = sheetInfo(number);
    const card = window.document.createElement('button');
    card.type = 'button';
    card.className = 'sheet-card';
    card.dataset.page = number;
    card.innerHTML = '<span class="thumb"></span><span class="sheet-meta"><span class="sheet-code"></span><span class="sheet-name"></span></span>';
    card.querySelector('.sheet-code').textContent = info.code;
    card.querySelector('.sheet-name').textContent = info.name;
    card.title = `${info.code} · ${info.name}`;
    card.addEventListener('click', () => {
      if (mobileLayout.matches) setPanel('sheets', false);
      void showPage(number);
    });
    list.append(card);
    sheetObserver.observe(card);
  }
}

async function drawThumbnail(document, number, target) {
  try {
    const sheetPage = await document.pdf.getPage(number);
    if (active !== document) return;
    const size = sheetPage.getViewport({ scale: 1 });
    document.viewports.set(number, size);
    const { canvas, task } = renderPage(sheetPage, Math.min(320 / size.width, 185 / size.height));
    await task.promise;
    if (active === document) target.replaceChildren(canvas);
  } catch (error) {
    if (active === document) console.warn('Sheet preview unavailable', error);
  }
}

async function showPage(number, save = true, keepSelection = false) {
  if (!active || number < 1 || number > active.pdf.numPages) return;
  const token = ++pageRequest;
  paintTask?.cancel();
  clearPageDetail();
  cancelGesture();
  if (tool === 'calibrate') setTool('select');
  if (!keepSelection) selected = undefined;
  pageNumber = number;
  page = viewport = undefined;
  paper.hidden = true;
  updatePageInfo();
  refreshMarkups();
  try {
    const nextPage = await active.pdf.getPage(number);
    if (token !== pageRequest) return;
    page = nextPage;
    viewport = page.getViewport({ scale: 1 });
    active.viewports.set(number, viewport);
    paper.hidden = false;
    fitDrawing();
    stage.scrollTo(0, 0);
    updatePageInfo();
    refreshMarkups();
    await drawPage(token);
    if (save && token === pageRequest) void persist();
  } catch (error) {
    if (token === pageRequest) showToast('This page could not be rendered.');
    console.warn(error);
  }
}

function updatePageInfo() {
  const total = active?.pdf.numPages ?? 0;
  const info = sheetInfo(pageNumber);
  const title = $('viewer-sheet-title');
  title.replaceChildren(info?.code ?? '', document.createElement('span'), info?.name ?? '');
  $('page-position').textContent = total ? `${pageNumber} / ${total}` : '—';
  $('previous-page').disabled = pageNumber <= 1;
  $('next-page').disabled = pageNumber >= total;
  $('scale-button').disabled = !viewport;
  $('page-dimensions').textContent = viewport ? `${Math.round(viewport.width * paperUnits)} × ${Math.round(viewport.height * paperUnits)} mm` : '';
  const scale = data.scales[pageNumber];
  $('scale-label').textContent = scale?.ratio ? `Scale 1:${scale.ratio}` : scale ? 'Scale calibrated' : 'Set scale';
  document.querySelectorAll('.sheet-card').forEach(card => {
    const current = Number(card.dataset.page) === pageNumber;
    card.classList.toggle('selected', current);
    if (current) card.setAttribute('aria-current', 'page');
    else card.removeAttribute('aria-current');
  });
}

function fitDrawing(keepCenter = false) {
  if (!viewport) return;
  const outer = $('sheet-mount');
  const style = getComputedStyle(outer);
  const horizontal = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
  const vertical = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
  const priorWidth = paper.offsetWidth;
  const priorHeight = paper.offsetHeight;
  const positionX = (stage.scrollLeft + stage.clientWidth / 2 - paper.offsetLeft) / priorWidth;
  const positionY = (stage.scrollTop + stage.clientHeight / 2 - paper.offsetTop) / priorHeight;
  const fit = Math.min(maximumZoom, Math.max(40, stage.clientWidth - horizontal - 13) / viewport.width, Math.max(40, stage.clientHeight - vertical - 13) / viewport.height);
  const maximumFactor = maximumZoom / fit;
  zoomFactor = Math.min(maximumFactor, Math.max(minimumZoomFactor, zoomFactor));
  const scale = zoomFactor === maximumFactor ? maximumZoom : fit * zoomFactor;
  if (scale !== paperScale) clearPageDetail();
  paperScale = scale;
  paper.style.width = `${viewport.width * paperScale}px`;
  paper.style.height = `${viewport.height * paperScale}px`;
  $('zoom-value').textContent = `${Math.round(paperScale * 100)}%`;
  $('zoom-in').disabled = zoomFactor === maximumFactor;
  $('zoom-out').disabled = zoomFactor === minimumZoomFactor;
  if (keepCenter && priorWidth && priorHeight) {
    stage.scrollLeft = paper.offsetLeft + paper.offsetWidth * positionX - stage.clientWidth / 2;
    stage.scrollTop = paper.offsetTop + paper.offsetHeight * positionY - stage.clientHeight / 2;
  }
  drawOverlay();
  schedulePageDetail();
}

async function drawPage(token = pageRequest) {
  if (!page || !viewport) return;
  const scale = Math.min(Math.max(paperScale * devicePixelRatio, 1.35), fullPageScaleLimit());
  const shown = $('pdf-canvas');
  if (Number(shown.dataset.request) === token && Number(shown.dataset.scale) === scale) return;
  paintTask?.cancel();
  const { canvas, task } = renderPage(page, scale);
  paintTask = task;
  try {
    await task.promise;
    if (token !== pageRequest || paintTask !== task) return;
    canvas.id = 'pdf-canvas';
    canvas.dataset.request = token;
    canvas.dataset.scale = scale;
    shown.replaceWith(canvas);
  } catch (error) {
    if (error.name !== 'RenderingCancelledException') console.warn('Page render failed', error);
  }
}

function fullPageScaleLimit() {
  return canvasEdgeLimit / Math.max(viewport.width, viewport.height);
}

function clearPageDetail() {
  clearTimeout(detailTimer);
  detailTask?.cancel();
  detailTask = undefined;
  const detail = $('pdf-detail');
  detail.hidden = true;
  detail.width = 0;
}

function schedulePageDetail() {
  if (!viewport || paperScale * devicePixelRatio <= fullPageScaleLimit()) return;
  clearTimeout(detailTimer);
  detailTimer = setTimeout(() => void drawPageDetail(), 65);
}

async function drawPageDetail() {
  if (!page || !viewport || paperScale * devicePixelRatio <= fullPageScaleLimit()) return;
  const bounds = paper.getBoundingClientRect();
  const view = stage.getBoundingClientRect();
  const padding = 160;
  const left = Math.max(0, view.left - bounds.left - padding);
  const top = Math.max(0, view.top - bounds.top - padding);
  const right = Math.min(bounds.width, view.left + stage.clientWidth - bounds.left + padding);
  const bottom = Math.min(bounds.height, view.top + stage.clientHeight - bounds.top + padding);
  if (right <= left || bottom <= top) return;

  // Rasterize just the visible part of the page at display resolution.
  const ratio = Math.min(devicePixelRatio, canvasEdgeLimit / Math.max(right - left, bottom - top));
  const x = Math.floor(left * ratio);
  const y = Math.floor(top * ratio);
  const region = { x, y, width: Math.ceil(right * ratio) - x, height: Math.ceil(bottom * ratio) - y };
  detailTask?.cancel();
  const { canvas, task } = renderPage(page, paperScale * ratio, region);
  detailTask = task;
  try {
    await task.promise;
    if (detailTask !== task) return;
    canvas.id = 'pdf-detail';
    canvas.style.left = `${x / ratio}px`;
    canvas.style.top = `${y / ratio}px`;
    canvas.style.width = `${region.width / ratio}px`;
    canvas.style.height = `${region.height / ratio}px`;
    $('pdf-detail').replaceWith(canvas);
  } catch (error) {
    if (error.name !== 'RenderingCancelledException') console.warn('Page detail render failed', error);
  }
}

function scheduleDraw() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => void drawPage(), 110);
}

function setZoom(factor) {
  if (!viewport) return;
  zoomFactor = factor;
  fitDrawing(true);
  scheduleDraw();
}

function drawOverlay() {
  if (!viewport) return;
  const resolution = Math.min(Math.max(paperScale * devicePixelRatio, 1.5), fullPageScaleLimit());
  const width = Math.max(1, Math.ceil(viewport.width * resolution));
  const height = Math.max(1, Math.ceil(viewport.height * resolution));
  if (overlay.width !== width || overlay.height !== height) {
    overlay.width = width;
    overlay.height = height;
  }
  const ctx = overlay.getContext('2d');
  ctx.setTransform(width / viewport.width, 0, 0, height / viewport.height, 0, 0);
  ctx.clearRect(0, 0, viewport.width, viewport.height);
  const scale = data.scales[pageNumber];
  for (const markup of data.markups) {
    if (markup.page !== pageNumber) continue;
    const moved = gesture?.moving?.id === markup.id ? gesture.moving : markup;
    paintMarkup(ctx, moved, viewport, scale, { selected: markup.id === selected });
  }
  if (gesture?.draft) paintMarkup(ctx, gesture.draft, viewport, scale, { draft: true });
  if (lengthDraft) {
    const points = lengthPoints(lengthDraft.pointer, lengthDraft.orthogonal);
    paintMarkup(ctx, { type: tool, color: tools[tool].color, points }, viewport, scale, { draft: true });
  }
  if (draftNote) paintMarkup(ctx, draftNote, viewport, scale, { draft: true });
  if (areaPoints.length) {
    const points = areaPreview ? [...areaPoints, areaPreview] : areaPoints;
    paintMarkup(ctx, { points, type: 'area', color: tools.area.color }, viewport, undefined, { draft: true });
  }
}

function setPanel(panel, visible) {
  editor.classList.toggle(`hide-${panel}`, !visible);
}

function setPanelDefaults() {
  setPanel('sheets', !mobileLayout.matches);
  setPanel('markups', !mobileLayout.matches);
}

function setScope(next) {
  scope = next;
  for (const [id, mode] of [['current-scope', 'current'], ['all-scope', 'all']]) {
    $(id).classList.toggle('active', next === mode);
    $(id).setAttribute('aria-pressed', next === mode);
  }
  refreshMarkups();
}

function setFilter(next) {
  filter = next;
  $('filter-toggle').classList.toggle('active', filter !== 'all');
  for (const button of $('filter-options').querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.filter === filter);
    button.setAttribute('aria-pressed', button.dataset.filter === filter);
  }
  refreshMarkups();
}

function refreshMarkups() {
  const visible = data.markups.filter(markup => scope === 'all' || markup.page === pageNumber);
  const search = $('markup-search').value.trim().toLowerCase();
  const results = visible.filter(markup => (filter === 'all' || markup.status === filter) &&
    [markup.title, markup.detail, markup.author, statuses[markup.status]].some(value => value?.toLowerCase().includes(search)));
  $('markup-count').textContent = visible.length;
  $('undo').disabled = !undoStack.length;
  $('redo').disabled = !redoStack.length;
  const list = $('markup-list');
  list.replaceChildren();
  if (!results.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = icon(visible.length ? 'search' : 'note');
    empty.append(visible.length ? 'No markups match your filters.' : 'No markups yet. Select a tool or add a note.');
    list.append(empty);
  }
  for (const markup of results) list.append(markupCard(markup));
  drawOverlay();
}

function markupCard(markup) {
  const card = document.createElement('article');
  card.className = `markup-card${markup.id === selected ? ' selected' : ''}`;
  card.dataset.id = markup.id;
  card.tabIndex = 0;
  card.setAttribute('aria-label', `${markup.title}, ${statuses[markup.status]}`);
  card.style.setProperty('--markup-color', markup.color);
  card.innerHTML = `<div class="markup-card-top"><span class="markup-icon">${icon(tools[markup.type].icon || markup.type)}</span><div><h3></h3><p></p></div><button type="button" class="icon-button" title="Edit markup" aria-label="Edit markup">${icon('edit')}</button></div><div class="markup-card-bottom"><span class="status ${markup.status}">${statuses[markup.status]}</span><span class="markup-attribution"></span></div>`;
  card.querySelector('h3').textContent = markup.title;
  const result = measure(markup, active?.viewports.get(markup.page), data.scales[markup.page]);
  const detail = [result, markup.detail].filter(Boolean).join(' · ');
  card.querySelector('p').textContent = detail;
  card.querySelector('p').hidden = !detail;
  card.querySelector('.markup-attribution').textContent = scope === 'all' ? `${sheetInfo(markup.page).code} · ${markup.author}` : markup.author;
  card.querySelector('button').addEventListener('click', event => {
    event.stopPropagation();
    openMarkupEditor(markup);
  });
  card.addEventListener('click', () => void selectMarkup(markup));
  card.addEventListener('keydown', event => {
    if (event.target === card && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      void selectMarkup(markup, true);
    }
  });
  return card;
}

async function selectMarkup(markup, focus = false) {
  selected = markup.id;
  setTool('select');
  if (markup.page !== pageNumber) await showPage(markup.page, true, true);
  else refreshMarkups();
  if (focus) $('markup-list').querySelector(`[data-id="${markup.id}"]`)?.focus();
}

function openMarkupEditor(markup, isNew = false) {
  if (!isNew) void selectMarkup(markup);
  dialog.dataset.id = markup.id;
  $('markup-dialog-title').textContent = isNew ? 'Add note' : 'Edit markup';
  $('edit-title').value = markup.title;
  $('edit-detail').value = markup.detail;
  $('edit-status').value = markup.status;
  $('edit-color').value = markup.color;
  $('delete-markup').hidden = isNew;
  dialog.showModal();
  $('edit-title').focus();
}

function newMarkup(type, points) {
  return { id: crypto.randomUUID(), page: pageNumber, type, title: type === 'note' ? '' : tools[type].title, detail: '', status: 'open', color: tools[type].color, author: 'You', points };
}

function addMarkup(markup) {
  selected = markup.id;
  commit({ ...data, markups: [...data.markups, markup] });
}

function removeMarkup(id) {
  if (!data.markups.some(markup => markup.id === id)) return;
  if (selected === id) selected = undefined;
  commit({ ...data, markups: data.markups.filter(markup => markup.id !== id) });
  showToast('Markup deleted. Undo is available.', 'checkCircle');
}

function buildMarkupToolbar() {
  for (const name of ['select', 'hand', 'separator', 'note', 'rect', 'arrow', 'highlight', 'separator', 'distance', 'poly-length', 'area']) {
    if (name === 'separator') {
      const divider = document.createElement('span');
      divider.className = 'separator';
      $('markup-tools').append(divider);
      continue;
    }
    const definition = tools[name];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon-button';
    button.dataset.tool = name;
    button.title = `${definition.title} (${definition.key})`;
    button.setAttribute('aria-label', definition.title);
    button.innerHTML = icon(definition.icon || name);
    button.addEventListener('click', () => setTool(name));
    $('markup-tools').append(button);
  }
}

function setTool(name) {
  if (name !== tool) cancelGesture();
  tool = name;
  paper.dataset.tool = stage.dataset.tool = name;
  $('markup-tools').querySelectorAll('button').forEach(button => {
    const pressed = button.dataset.tool === name;
    button.classList.toggle('active', pressed);
    button.setAttribute('aria-pressed', pressed);
  });
  updateToolHint();
}

function updateToolHint() {
  const hint = lengthDraft ? tools[tool].continueHint : tools[tool].hint;
  $('tool-hint').textContent = hint || '';
  $('tool-hint').hidden = !hint;
}

function pointFromEvent(event) {
  const bounds = paper.getBoundingClientRect();
  const clamp = value => Math.min(1, Math.max(0, value));
  return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
}

function cancelGesture() {
  if (gesture && stage.hasPointerCapture(gesture.pointerId)) stage.releasePointerCapture(gesture.pointerId);
  gesture = areaPreview = undefined;
  areaPoints = [];
  if (lengthDraft) {
    lengthDraft = undefined;
    updateToolHint();
  }
  stage.classList.remove('panning');
  drawOverlay();
}

function lengthPoints(pointer, orthogonal) {
  const { points } = lengthDraft;
  const start = points.at(-1);
  let end = pointer;
  if (orthogonal) {
    const across = Math.abs(pointer.x - start.x) * viewport.width;
    const down = Math.abs(pointer.y - start.y) * viewport.height;
    end = across >= down ? { x: pointer.x, y: start.y } : { x: start.x, y: pointer.y };
  }
  return distance(start, end, viewport) === 0 ? points : [...points, end];
}

function placeLengthPoint(point, orthogonal) {
  if (!lengthDraft) {
    lengthDraft = { points: [point], pointer: point, orthogonal };
    stage.focus({ preventScroll: true });
  } else {
    const points = lengthPoints(point, orthogonal);
    if (points === lengthDraft.points) return;
    lengthDraft.points = points;
    lengthDraft.pointer = points.at(-1);
    if (tool === 'distance') {
      finishLength();
      return;
    }
  }
  updateToolHint();
  drawOverlay();
}

function finishLength() {
  if (!lengthDraft || lengthDraft.points.length < 2) {
    showToast('Click at least two points to measure a path.');
    return;
  }
  const markup = newMarkup(tool, lengthDraft.points);
  lengthDraft = undefined;
  updateToolHint();
  addMarkup(markup);
}

function startGesture(event) {
  if (!viewport || gesture || (event.button !== 0 && event.button !== 1)) return;
  if (tool === 'hand' || event.button === 1) {
    gesture = { kind: 'pan', pointerId: event.pointerId, clientX: event.clientX, clientY: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    stage.classList.add('panning');
  } else {
    if (!paper.contains(event.target) || tool === 'poly-length') return;
    if (['distance', 'area'].includes(tool) && !data.scales[pageNumber]) {
      openScaleDialog();
      return;
    }
    const point = pointFromEvent(event);
    if (tool === 'note') {
      draftNote = newMarkup('note', [point]);
      drawOverlay();
      openMarkupEditor(draftNote, true);
      return;
    }
    if (tool === 'distance') {
      placeLengthPoint(point, event.shiftKey);
      return;
    }
    if (tool === 'area') {
      stage.focus({ preventScroll: true });
      if (!areaPoints.length || distance(areaPoints.at(-1), point, viewport) * paperScale > 4) areaPoints.push(point);
      areaPreview = undefined;
      drawOverlay();
      return;
    }
    if (tool === 'select') {
      const match = data.markups.findLast(markup => markup.page === pageNumber && hitMarkup(markup, point, viewport, 5 / paperScale));
      selected = match?.id;
      refreshMarkups();
      if (!match) return;
      gesture = { kind: 'move', pointerId: event.pointerId, start: point, original: match };
    } else {
      gesture = { kind: 'draw', pointerId: event.pointerId, start: point, draft: newMarkup(tool, [point, point]) };
    }
  }
  event.preventDefault();
  stage.setPointerCapture(event.pointerId);
}

function moveGesture(event) {
  if (!viewport) return;
  if (lengthDraft && !gesture && paper.contains(event.target)) {
    lengthDraft.pointer = pointFromEvent(event);
    lengthDraft.orthogonal = event.shiftKey;
    drawOverlay();
    return;
  }
  if (tool === 'area' && areaPoints.length && paper.contains(event.target)) {
    areaPreview = pointFromEvent(event);
    drawOverlay();
    return;
  }
  if (gesture?.pointerId !== event.pointerId) return;
  if (gesture.kind === 'pan') {
    stage.scrollLeft = gesture.left + gesture.clientX - event.clientX;
    stage.scrollTop = gesture.top + gesture.clientY - event.clientY;
    return;
  }
  const point = pointFromEvent(event);
  if (gesture.kind === 'draw') gesture.draft.points[1] = point;
  if (gesture.kind === 'move' && distance(gesture.start, point, viewport) * paperScale > 2) {
    const { original, start } = gesture;
    const x = original.points.map(position => position.x);
    const y = original.points.map(position => position.y);
    const dx = Math.max(-Math.min(...x), Math.min(1 - Math.max(...x), point.x - start.x));
    const dy = Math.max(-Math.min(...y), Math.min(1 - Math.max(...y), point.y - start.y));
    gesture.moving = { ...original, points: original.points.map(position => ({ x: position.x + dx, y: position.y + dy })) };
  }
  drawOverlay();
}

function finishGesture(event) {
  if (gesture?.pointerId !== event.pointerId) return;
  moveGesture(event);
  const { draft, moving } = gesture;
  cancelGesture();
  if (moving) commit({ ...data, markups: data.markups.map(markup => markup.id === moving.id ? moving : markup) });
  if (!draft || distance(...draft.points, viewport) * paperScale < 4) return;
  if (draft.type === 'calibrate') openScaleDialog(draft.points);
  else addMarkup(draft);
}

function finishArea() {
  if (areaPoints.length < 3) {
    showToast('Place at least three corners to measure an area.');
    return;
  }
  const markup = newMarkup('area', areaPoints);
  cancelGesture();
  addMarkup(markup);
}

function openScaleDialog(points) {
  if (!viewport) return;
  calibration = points;
  $('scale-fields').hidden = !points;
  $('scale-length').required = Boolean(points);
  $('scale-length').value = '';
  $('scale-unit').value = data.scales[pageNumber]?.unit ?? 'm';
  $('scale-submit').textContent = points ? 'Save scale' : 'Draw reference line';
  scaleDialog.showModal();
  if (points) $('scale-length').focus();
}

async function openFile(file) {
  if (!file || switchingDocument || exporting) return;
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    showToast('Choose a PDF file.');
    return;
  }
  try {
    await openDocument(new Uint8Array(await file.arrayBuffer()), file.name);
  } catch {
    showToast('The file could not be read.');
  }
}

async function downloadPDF() {
  if (!active || switchingDocument || exporting) return;
  if (active.encrypted && data.markups.length) {
    showToast('Open an unlocked copy to export markups from this PDF.');
    return;
  }
  exporting = true;
  updateDocumentControls();
  try {
    const bytes = await exportDocument(active, data);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const filename = `${active.name.replace(/\.pdf$/i, '')} - reviewed.pdf`;
    const mobile = window.parent.BuildwiseMobile;
    if (mobile) {
      await mobile.shareFile(blob, filename);
    } else {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      showToast('PDF exported', 'checkCircle');
    }
  } catch (error) {
    console.error(error);
    showToast('The PDF could not be exported.');
  } finally {
    exporting = false;
    updateDocumentControls();
  }
}

buildMarkupToolbar();
setTool('select');
setPanelDefaults();
mobileLayout.addEventListener('change', setPanelDefaults);
new ResizeObserver(() => { fitDrawing(true); scheduleDraw(); }).observe(stage);

$('open-file').addEventListener('click', () => $('file-input').click());
$('close-document').addEventListener('click', () => void closeDocument());
$('file-input').addEventListener('change', event => {
  void openFile(event.target.files[0]);
  event.target.value = '';
});
$('open-sample').addEventListener('click', () => {
  $('document-options').hidePopover();
  void openSample();
});
$('export-file').addEventListener('click', () => void downloadPDF());
$('previous-page').addEventListener('click', () => void showPage(pageNumber - 1));
$('next-page').addEventListener('click', () => void showPage(pageNumber + 1));
$('zoom-in').addEventListener('click', () => setZoom(zoomFactor * 1.2));
$('zoom-out').addEventListener('click', () => setZoom(zoomFactor / 1.2));
$('zoom-value').addEventListener('click', () => setZoom(1));
$('fit-page').addEventListener('click', () => setZoom(1));
$('undo').addEventListener('click', () => stepHistory(undoStack, redoStack));
$('redo').addEventListener('click', () => stepHistory(redoStack, undoStack));
$('scale-button').addEventListener('click', () => openScaleDialog());
$('current-scope').addEventListener('click', () => setScope('current'));
$('all-scope').addEventListener('click', () => setScope('all'));
$('markup-search').addEventListener('input', refreshMarkups);
$('add-note').addEventListener('click', () => {
  if (!viewport) return;
  if (mobileLayout.matches) setPanel('markups', false);
  setTool('note');
  stage.focus();
});

for (const panel of ['sheets', 'markups']) {
  $(`collapse-${panel}`).addEventListener('click', () => {
    setPanel(panel, false);
    $(`show-${panel}`).focus();
  });
  $(`show-${panel}`).addEventListener('click', () => {
    setPanel(panel, true);
    if (mobileLayout.matches) setPanel(panel === 'sheets' ? 'markups' : 'sheets', false);
    $(`collapse-${panel}`).focus();
  });
}

for (const [value, label] of Object.entries({ all: 'All statuses', ...statuses })) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.filter = value;
  button.textContent = label;
  button.addEventListener('click', () => { setFilter(value); $('filter-options').hidePopover(); });
  $('filter-options').append(button);
}

for (const [menu, trigger] of [['document-options', 'document-menu'], ['filter-options', 'filter-toggle']]) {
  $(menu).addEventListener('beforetoggle', event => {
    if (event.newState !== 'open') return;
    const bounds = $(trigger).getBoundingClientRect();
    $(menu).style.setProperty('--menu-top', `${bounds.bottom + 4}px`);
    $(menu).style.setProperty('--menu-right', `${innerWidth - bounds.right}px`);
  });
}

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => $(button.dataset.close).close('cancel'));
}

$('markup-form').addEventListener('submit', event => {
  event.preventDefault();
  const title = $('edit-title').value.trim();
  if (!title) { $('edit-title').focus(); return; }
  const before = draftNote || data.markups.find(markup => markup.id === dialog.dataset.id);
  if (!before) return;
  const markup = { ...before, title, detail: $('edit-detail').value.trim(), status: $('edit-status').value, color: $('edit-color').value };
  if (draftNote) {
    draftNote = undefined;
    setTool('select');
    addMarkup(markup);
  } else {
    commit({ ...data, markups: data.markups.map(entry => entry.id === markup.id ? markup : entry) });
  }
  dialog.close();
});

dialog.addEventListener('close', () => { draftNote = undefined; drawOverlay(); });
$('delete-markup').addEventListener('click', () => { removeMarkup(dialog.dataset.id); dialog.close(); });

$('scale-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!calibration) {
    scaleDialog.close('draw');
    setTool('calibrate');
    return;
  }
  const length = $('scale-length').valueAsNumber;
  const unit = $('scale-unit').value;
  const reference = distance(...calibration, viewport);
  const perPoint = length / reference;
  if (!(perPoint > 0 && Number.isFinite(perPoint))) return;
  const ratio = Math.round(perPoint * unitMeters[unit] * 1000 / paperUnits);
  commit({ ...data, scales: { ...data.scales, [pageNumber]: { perPoint, unit, ratio: ratio >= 1 ? ratio : undefined } } });
  scaleDialog.close('saved');
  setTool('select');
  showToast('Scale saved for this sheet', 'checkCircle');
});

scaleDialog.addEventListener('close', () => {
  if (calibration && tool === 'calibrate') setTool('select');
  calibration = undefined;
});

$('password-form').addEventListener('submit', event => { event.preventDefault(); $('password-dialog').close('unlock'); });

stage.addEventListener('pointerdown', startGesture);
stage.addEventListener('pointermove', moveGesture);
stage.addEventListener('pointerup', finishGesture);
stage.addEventListener('pointercancel', cancelGesture);
stage.addEventListener('scroll', schedulePageDetail, { passive: true });
stage.addEventListener('click', event => {
  if (!viewport || tool !== 'poly-length' || event.detail !== 1 || !paper.contains(event.target)) return;
  if (!data.scales[pageNumber]) {
    openScaleDialog();
    return;
  }
  placeLengthPoint(pointFromEvent(event), event.shiftKey);
});
stage.addEventListener('dblclick', event => {
  if (tool === 'area') finishArea();
  else if (tool === 'poly-length' && paper.contains(event.target)) finishLength();
  else if (tool === 'select' && paper.contains(event.target)) {
    const markup = data.markups.find(entry => entry.id === selected);
    if (markup) openMarkupEditor(markup);
  }
});
stage.addEventListener('wheel', event => {
  if (!event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  setZoom(zoomFactor * (event.deltaY < 0 ? 1.12 : 1 / 1.12));
}, { passive: false });

let dragDepth = 0;
window.addEventListener('dragenter', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  dragDepth++;
  $('drop-message').hidden = false;
});
window.addEventListener('dragover', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
});
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) $('drop-message').hidden = true;
});
window.addEventListener('drop', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  dragDepth = 0;
  $('drop-message').hidden = true;
  void openFile(event.dataTransfer.files[0]);
});

window.addEventListener('keydown', event => {
  if (!active || switchingDocument || event.target.matches('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
  if (event.key === 'Shift' && lengthDraft) {
    if (!lengthDraft.orthogonal) {
      lengthDraft.orthogonal = true;
      drawOverlay();
    }
    return;
  }
  if (event.key === 'Escape') { cancelGesture(); setTool('select'); selected = undefined; refreshMarkups(); return; }
  if (event.key === 'Delete' && selected) { removeMarkup(selected); return; }
  if (event.key === 'Enter' && !event.target.closest('button, article')) {
    if (tool === 'poly-length' && lengthDraft) { finishLength(); return; }
    if (tool === 'area' && areaPoints.length) { finishArea(); return; }
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) stepHistory(redoStack, undoStack);
    else stepHistory(undoStack, redoStack);
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const name = Object.keys(tools).find(key => tools[key].key === event.key.toUpperCase());
  if (name) setTool(name);
});

window.addEventListener('keyup', event => {
  if (event.key === 'Shift' && lengthDraft?.orthogonal) {
    lengthDraft.orthogonal = false;
    drawOverlay();
  }
});

// Preserve an explicitly closed workspace across reloads.
const restored = await readValue('active').catch(() => undefined);
if (restored === null) updateDocumentControls();
else if (!restored?.bytes || !await openDocument(restored.bytes, restored.name, false, false)) await openSample();
