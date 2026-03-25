/* ── STATE ── */
let tree = [];
let nextId = 1;
let selectedId = null;
let autoSelect = true;
let lang = 'uk';

/* ── UNDO / REDO ── */
const undoStack = [];
const redoStack = [];
const MAX_HISTORY = 50;

function snapshot() {
  return JSON.parse(JSON.stringify({ tree, nextId, selectedId }));
}

function pushHistory() {
  undoStack.push(snapshot());
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
  updateUndoRedoBtns();
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  const prev = undoStack.pop();
  tree = prev.tree;
  nextId = prev.nextId;
  selectedId = prev.selectedId;
  render();
  updateInfo();
  updateBottomBar();
  updateUndoRedoBtns();
  updateDeleteBtn();
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  const next = redoStack.pop();
  tree = next.tree;
  nextId = next.nextId;
  selectedId = next.selectedId;
  render();
  updateInfo();
  updateBottomBar();
  updateUndoRedoBtns();
  updateDeleteBtn();
}

function updateUndoRedoBtns() {
  document.getElementById('undoBtn').disabled = undoStack.length === 0;
  document.getElementById('redoBtn').disabled = redoStack.length === 0;
}

function updateDeleteBtn() {
  document.getElementById('deleteBtn').disabled = !selectedId;
}

/* ── KEYBOARD SHORTCUTS ── */
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  }
  if (e.key === 'Delete' && selectedId) { e.preventDefault(); deleteSelected(); }
});

/* ── I18N ── */
const i18n = {
  uk: {
    createFolder:  'Створити папку',
    autoSelect:    'Авто-виділення',
    emptyHint:     'Натисніть «Створити папку» щоб почати',
    selectHint:    'Виберіть папку щоб побачити інформацію',
    newFolderName: 'Назва нової папки',
    cancel:        'Скасувати',
    create:        'Створити',
    path:          'Шлях',
    contains:      'Містить',
    rename:        'Перейменувати',
    delete:        'Видалити',
    downloadZip:   'Завантажити .zip',
    defaultName:   'Нова папка',
    subfolders:    (n) => n === 0 ? 'порожня' : `${n} підпапок`,
    renamePrompt:  'Нова назва',
    wrapInBase:    'Обгорнути в базову папку',
  },
  en: {
    createFolder:  'Create folder',
    autoSelect:    'Auto-select',
    emptyHint:     'Click "Create folder" to get started',
    selectHint:    'Select a folder to see details',
    newFolderName: 'New folder name',
    cancel:        'Cancel',
    create:        'Create',
    path:          'Path',
    contains:      'Contains',
    rename:        'Rename',
    delete:        'Delete',
    downloadZip:   'Download .zip',
    defaultName:   'New Folder',
    subfolders:    (n) => n === 0 ? 'empty' : `${n} subfolders`,
    renamePrompt:  'New name',
    wrapInBase:    'Wrap in base folder',
  }
};
function t(key) { return i18n[lang][key]; }

/* ── NODE HELPERS ── */
function makeNode(name) {
  return { id: nextId++, name, children: [] };
}

function findNode(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    const f = findNode(n.children, id);
    if (f) return f;
  }
  return null;
}

function findParentArr(nodes, id, parentArr = null) {
  for (const n of nodes) {
    if (n.id === id) return parentArr || nodes;
    const f = findParentArr(n.children, id, n.children);
    if (f) return f;
  }
  return null;
}

function removeNode(nodes, id) {
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].id === id) { nodes.splice(i, 1); return true; }
    if (removeNode(nodes[i].children, id)) return true;
  }
  return false;
}

function getPath(nodes, id, prefix = '') {
  for (const n of nodes) {
    const p = prefix ? prefix + '/' + n.name : n.name;
    if (n.id === id) return p;
    const f = getPath(n.children, id, p);
    if (f) return f;
  }
  return null;
}

function countDescendants(node) {
  let count = node.children.length;
  for (const c of node.children) count += countDescendants(c);
  return count;
}

/* ── SELECTION ── */
function selectNode(id) {
  selectedId = selectedId === id ? null : id;
  render();
  updateInfo();
  updateDeleteBtn();
}

function clearSelection() {
  selectedId = null;
  render();
  updateInfo();
  updateDeleteBtn();
}

/* ── CREATE ── */
let popupCallback = null;
let folderCounter = {};

function handleCreate() {
  showPopup();
}

function showPopup() {
  const overlay = document.getElementById('popupOverlay');
  const input = document.getElementById('popupInput');
  overlay.classList.add('visible');
  input.value = '';
  input.focus();
}

function handleOverlayClick(e) {
  if (e.target === document.getElementById('popupOverlay')) {
    closePopup(false);
  }
}

function handlePopupKey(e) {
  if (e.key === 'Enter') closePopup(true);
  if (e.key === 'Escape') closePopup(false);
}

function closePopup(confirm) {
  const overlay = document.getElementById('popupOverlay');
  const input = document.getElementById('popupInput');
  overlay.classList.remove('visible');

  let name = input.value.trim();
  if (!confirm || !name) {
    // generate default name
    const base = t('defaultName');
    let num = 1;
    // find max number used
    const allNames = getAllNames(tree);
    while (allNames.includes(`${base} ${num}`)) num++;
    name = confirm ? `${base} ${num}` : null;
    if (!confirm) return; // cancelled by overlay click without confirm
    if (!input.value.trim()) name = `${base} ${num}`;
  }

  createFolder(name);
}

function getAllNames(nodes) {
  let names = [];
  for (const n of nodes) {
    names.push(n.name);
    names = names.concat(getAllNames(n.children));
  }
  return names;
}

function createFolder(name) {
  pushHistory();
  const node = makeNode(name);
  if (selectedId) {
    const sel = findNode(tree, selectedId);
    if (sel) sel.children.push(node);
  } else {
    tree.push(node);
  }
  if (autoSelect) {
    selectedId = node.id;
  }
  render();
  updateInfo();
  updateBottomBar();
  updateDeleteBtn();
}

/* ── RENAME ── */
function startRenameSelected() {
  if (!selectedId) return;
  startInlineRename(selectedId);
}

function startInlineRename(id) {
  render(id); // pass editingId to render
  setTimeout(() => {
    const inp = document.getElementById('rename-' + id);
    if (inp) { inp.focus(); inp.select(); }
  }, 30);
}

function finishRename(id, val) {
  const n = findNode(tree, id);
  if (n && val.trim() && val.trim() !== n.name) {
    pushHistory();
    n.name = val.trim();
  }
  render();
  updateInfo();
}

/* ── DELETE ── */
function deleteSelected() {
  if (!selectedId) return;
  pushHistory();
  removeNode(tree, selectedId);
  selectedId = null;
  render();
  updateInfo();
  updateBottomBar();
  updateDeleteBtn();
}

/* ── AUTO SELECT TOGGLE ── */
function toggleAuto() {
  autoSelect = !autoSelect;
  const btn = document.getElementById('autoToggle');
  btn.setAttribute('aria-pressed', autoSelect ? 'true' : 'false');
}

/* ── AREA CLICK (deselect) ── */
function handleAreaClick(e) {
  if (e.target === document.getElementById('treeArea') ||
      e.target === document.getElementById('treeRoot')) {
    clearSelection();
  }
}

/* ── RENDER ── */
function render(editingId = null) {
  const root = document.getElementById('treeRoot');
  const empty = document.getElementById('emptyState');

  if (tree.length === 0) {
    empty.classList.remove('hidden');
    root.innerHTML = '';
    return;
  }
  empty.classList.add('hidden');
  root.innerHTML = renderNodes(tree, editingId);

  // attach events
  root.querySelectorAll('.folder-row').forEach(row => {
    const id = parseInt(row.dataset.id);
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      selectNode(id);
    });
    row.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startInlineRename(id);
    });
  });

  root.querySelectorAll('.folder-name-input').forEach(inp => {
    const id = parseInt(inp.dataset.id);
    inp.addEventListener('blur', () => finishRename(id, inp.value));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') inp.blur();
      if (e.key === 'Escape') { render(); }
    });
    inp.addEventListener('click', e => e.stopPropagation());
    inp.addEventListener('dblclick', e => e.stopPropagation());
  });
}

function renderNodes(nodes, editingId) {
  return nodes.map(node => renderNode(node, editingId)).join('');
}

function renderNode(node, editingId) {
  const isSelected = node.id === selectedId;
  const isEditing  = node.id === editingId;
  const hasChildren = node.children.length > 0;

  const nameEl = isEditing
    ? `<input class="folder-name-input" id="rename-${node.id}" data-id="${node.id}" value="${escHtml(node.name)}" />`
    : `<span class="folder-name">${escHtml(node.name)}</span>`;

  const chevron = hasChildren
    ? `<svg class="folder-chevron open" width="12" height="12" viewBox="0 0 12 12" fill="none">
        <path d="M4 2l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
       </svg>`
    : '';

  const children = hasChildren
    ? `<ul class="tree-children">${renderNodes(node.children, editingId)}</ul>`
    : '';

  return `
    <li class="tree-item">
      <div class="tree-item-inner">
        <div class="folder-row${isSelected ? ' selected' : ''}" data-id="${node.id}">
          <svg class="folder-icon" width="16" height="16" viewBox="0 0 16 16" fill="none">
            <rect x="1" y="5" width="14" height="9" rx="2" stroke="currentColor" stroke-width="1.3"/>
            <path d="M1 7h14M1 6.5c0-1 .8-1.8 1.8-1.8H6l2 1.8H1z" stroke="currentColor" stroke-width="1.3"/>
          </svg>
          ${nameEl}
          ${chevron}
        </div>
      </div>
      ${children}
    </li>`;
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ── INFO PANEL ── */
function updateInfo() {
  const empty   = document.getElementById('infoEmpty');
  const content = document.getElementById('infoContent');

  if (!selectedId) {
    empty.style.display   = '';
    content.style.display = 'none';
    return;
  }

  const node = findNode(tree, selectedId);
  if (!node) { clearSelection(); return; }

  empty.style.display   = 'none';
  content.style.display = 'flex';

  document.getElementById('infoName').textContent     = node.name;
  document.getElementById('infoPath').textContent     = getPath(tree, selectedId) || node.name;
  document.getElementById('infoChildren').textContent = t('subfolders')(countDescendants(node));
}

/* ── BOTTOM BAR ── */
function updateBottomBar() {
  const bar = document.getElementById('bottomBar');
  bar.style.display = tree.length > 0 ? '' : 'none';
}

/* ── ZIP DOWNLOAD ── */
function buildZip(zip, nodes, prefix) {
  for (const node of nodes) {
    const path = prefix ? prefix + '/' + node.name : node.name;
    zip.folder(path);
    if (node.children.length > 0) buildZip(zip, node.children, path);
  }
}

async function downloadZip() {
  const zip = new JSZip();
  const wrapEl = document.getElementById('wrapInBase');
  const baseEl = document.getElementById('baseNameInput');
  const wrap = wrapEl.checked;
  const baseName = (baseEl.value.trim() || 'base');

  if (wrap) {
    buildZip(zip, tree, baseName);
  } else {
    buildZip(zip, tree, '');
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (wrap ? baseName : 'folders') + '.zip';
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ── WRAP TOGGLE: enable/disable base name input ── */
document.addEventListener('DOMContentLoaded', () => {
  const wrapEl = document.getElementById('wrapInBase');
  const baseEl = document.getElementById('baseNameInput');
  wrapEl.addEventListener('change', () => {
    baseEl.disabled = !wrapEl.checked;
  });
});

/* ── THEME ── */
function toggleTheme() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? '' : 'dark');
}

/* ── LANGUAGE ── */
function toggleLang() {
  lang = lang === 'uk' ? 'en' : 'uk';
  document.getElementById('langLabel').textContent = lang === 'uk' ? 'EN' : 'UK';
  applyI18n();
  updateInfo();
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (i18n[lang][key] && typeof i18n[lang][key] === 'string') {
      el.textContent = i18n[lang][key];
    }
  });
}

/* ── INIT ── */
applyI18n();
render();
updateBottomBar();
updateUndoRedoBtns();
updateDeleteBtn();
