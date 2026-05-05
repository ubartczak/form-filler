// ── State ──────────────────────────────────────────────────────
let profiles = [];
let activeProfileId = null;
let editingFieldId = null; // null = new field

// ── DOM refs ───────────────────────────────────────────────────
const profilesList   = document.getElementById('profiles-list');
const profileEditor  = document.getElementById('profile-editor');
const emptyState     = document.getElementById('empty-state');
const profileNameInput = document.getElementById('profile-name-input');
const addProfileBtn  = document.getElementById('add-profile-btn');
const deleteProfileBtn = document.getElementById('delete-profile-btn');
const addFieldBtn    = document.getElementById('add-field-btn');
const fieldsTbody    = document.getElementById('fields-tbody');
const noFields       = document.getElementById('no-fields');
const fieldsTable    = document.getElementById('fields-table');

// Modal
const fieldModal     = document.getElementById('field-modal');
const modalTitle     = document.getElementById('modal-title');
const modalClose     = document.getElementById('modal-close');
const modalCancel    = document.getElementById('modal-cancel');
const modalSave      = document.getElementById('modal-save');
const fLabel         = document.getElementById('f-label');
const fMatchType     = document.getElementById('f-match-type');
const fMatchValue    = document.getElementById('f-match-value');
const fFillValue     = document.getElementById('f-fill-value');
const matchValueLabel = document.getElementById('match-value-label');

// Import/Export
const importBtn  = document.getElementById('import-btn');
const exportBtn  = document.getElementById('export-btn');
const importFile = document.getElementById('import-file');

// ── Load ───────────────────────────────────────────────────────
async function load() {
  const data = await chrome.storage.local.get(['profiles', 'activeProfileId']);
  profiles = data.profiles || getDefaultProfiles();
  activeProfileId = data.activeProfileId || (profiles[0]?.id ?? null);
  await save();
  render();
}

// ── Save ───────────────────────────────────────────────────────
async function save() {
  await chrome.storage.local.set({ profiles, activeProfileId });
}

// ── Render ─────────────────────────────────────────────────────
function render() {
  renderSidebar();
  renderEditor();
}

function renderSidebar() {
  profilesList.innerHTML = '';
  profiles.forEach(p => {
    const li = document.createElement('li');
    li.textContent = p.name;
    li.dataset.id = p.id;
    if (p.id === activeProfileId) li.classList.add('active');
    li.addEventListener('click', () => selectProfile(p.id));
    profilesList.appendChild(li);
  });
}

function renderEditor() {
  const profile = profiles.find(p => p.id === activeProfileId);

  if (!profile) {
    emptyState.classList.remove('hidden');
    profileEditor.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  profileEditor.classList.remove('hidden');

  profileNameInput.value = profile.name;

  const fields = profile.fields || [];
  fieldsTbody.innerHTML = '';

  if (fields.length === 0) {
    noFields.style.display = 'block';
    fieldsTable.style.display = 'none';
  } else {
    noFields.style.display = 'none';
    fieldsTable.style.display = 'table';
    fields.forEach(f => fieldsTbody.appendChild(buildFieldRow(f)));
  }
}

function buildFieldRow(field) {
  const tr = document.createElement('tr');

  const matchTypeLabels = {
    label: 'etykieta',
    placeholder: 'placeholder',
    name: 'name',
    id: 'id',
    css: 'CSS',
    type: 'type'
  };

  tr.innerHTML = `
    <td class="td-label">${esc(field.label || '—')}</td>
    <td class="td-type"><span class="badge">${esc(matchTypeLabels[field.matchType] || field.matchType)}</span></td>
    <td class="td-value">${esc(field.matchValue)}</td>
    <td class="td-fill">${esc(field.fillValue)}</td>
    <td class="td-actions">
      <button class="edit-btn" title="Edytuj">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
        </svg>
      </button>
      <button class="del del-btn" title="Usuń">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
          <path d="M10 11v6"/><path d="M14 11v6"/>
        </svg>
      </button>
    </td>`;

  tr.querySelector('.edit-btn').addEventListener('click', () => openFieldModal(field.id));
  tr.querySelector('.del-btn').addEventListener('click', () => deleteField(field.id));

  return tr;
}

// ── Profile actions ────────────────────────────────────────────
function selectProfile(id) {
  activeProfileId = id;
  save();
  render();
}

addProfileBtn.addEventListener('click', async () => {
  const name = prompt('Nazwa nowego profilu:');
  if (!name) return;
  const profile = { id: uid(), name: name.trim(), fields: [] };
  profiles.push(profile);
  activeProfileId = profile.id;
  await save();
  render();
  toast('Profil utworzony');
});

deleteProfileBtn.addEventListener('click', async () => {
  const profile = profiles.find(p => p.id === activeProfileId);
  if (!profile) return;
  if (!confirm(`Usunąć profil "${profile.name}"? Tej operacji nie można cofnąć.`)) return;
  profiles = profiles.filter(p => p.id !== activeProfileId);
  activeProfileId = profiles[0]?.id ?? null;
  await save();
  render();
  toast('Profil usunięty');
});

profileNameInput.addEventListener('input', () => {
  const profile = profiles.find(p => p.id === activeProfileId);
  if (!profile) return;
  profile.name = profileNameInput.value;
  save();
  // Update sidebar text without full re-render
  const li = profilesList.querySelector(`[data-id="${activeProfileId}"]`);
  if (li) li.textContent = profile.name;
});

// ── Field actions ──────────────────────────────────────────────
addFieldBtn.addEventListener('click', () => openFieldModal(null));

function openFieldModal(fieldId) {
  editingFieldId = fieldId;
  modalTitle.textContent = fieldId ? 'Edytuj pole' : 'Dodaj pole';

  if (fieldId) {
    const profile = profiles.find(p => p.id === activeProfileId);
    const field = profile?.fields.find(f => f.id === fieldId);
    if (field) {
      fLabel.value = field.label || '';
      fMatchType.value = field.matchType;
      fMatchValue.value = field.matchValue;
      fFillValue.value = field.fillValue;
      updateMatchValueLabel();
    }
  } else {
    fLabel.value = '';
    fMatchType.value = 'label';
    fMatchValue.value = '';
    fFillValue.value = '';
    updateMatchValueLabel();
  }

  fieldModal.classList.remove('hidden');
  fLabel.focus();
}

function closeModal() {
  fieldModal.classList.add('hidden');
}

modalClose.addEventListener('click', closeModal);
modalCancel.addEventListener('click', closeModal);
fieldModal.addEventListener('click', e => { if (e.target === fieldModal) closeModal(); });

fMatchType.addEventListener('change', updateMatchValueLabel);

function updateMatchValueLabel() {
  const hints = {
    label: 'Tekst etykiety (np. "Imię")',
    placeholder: 'Tekst placeholdera',
    name: 'Wartość atrybutu name',
    id: 'ID elementu (bez #)',
    css: 'Selektor CSS (np. #field-name, .form input)',
    type: 'Typ inputa (text, email, tel…)'
  };
  matchValueLabel.textContent = hints[fMatchType.value] || 'Wartość';
}

modalSave.addEventListener('click', async () => {
  const label = fLabel.value.trim();
  const matchType = fMatchType.value;
  const matchValue = fMatchValue.value.trim();
  const fillValue = fFillValue.value;

  if (!matchValue) {
    fMatchValue.focus();
    fMatchValue.style.borderColor = '#ef4444';
    setTimeout(() => fMatchValue.style.borderColor = '', 1500);
    return;
  }

  const profile = profiles.find(p => p.id === activeProfileId);
  if (!profile) return;

  if (editingFieldId) {
    const field = profile.fields.find(f => f.id === editingFieldId);
    if (field) Object.assign(field, { label, matchType, matchValue, fillValue });
  } else {
    profile.fields.push({ id: uid(), label, matchType, matchValue, fillValue });
  }

  await save();
  closeModal();
  renderEditor();
  toast(editingFieldId ? 'Pole zaktualizowane' : 'Pole dodane');
});

async function deleteField(fieldId) {
  const profile = profiles.find(p => p.id === activeProfileId);
  if (!profile) return;
  profile.fields = profile.fields.filter(f => f.id !== fieldId);
  await save();
  renderEditor();
  toast('Pole usunięte');
}

// ── Import / Export ────────────────────────────────────────────
exportBtn.addEventListener('click', () => {
  const json = JSON.stringify({ profiles, activeProfileId }, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'form-filler-config.json';
  a.click();
  URL.revokeObjectURL(url);
  toast('Eksport gotowy');
});

importBtn.addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!Array.isArray(data.profiles)) throw new Error('Nieprawidłowy format pliku');
    if (!confirm(`Importować ${data.profiles.length} profil(i)?\nIstniejące dane zostaną nadpisane.`)) return;
    profiles = data.profiles;
    activeProfileId = data.activeProfileId || profiles[0]?.id || null;
    await save();
    render();
    toast('Import zakończony');
  } catch (e) {
    alert('Błąd importu: ' + e.message);
  }
  importFile.value = '';
});

// ── Helpers ────────────────────────────────────────────────────
function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

// ── Default data ───────────────────────────────────────────────
function getDefaultProfiles() {
  return [
    {
      id: uid(),
      name: 'Moje dane — rekrutacja',
      fields: [
        { id: uid(), label: 'Imię',                matchType: 'label', matchValue: 'Imię',                      fillValue: 'Jan' },
        { id: uid(), label: 'Nazwisko',             matchType: 'label', matchValue: 'Nazwisko',                   fillValue: 'Kowalski' },
        { id: uid(), label: 'E-mail',               matchType: 'label', matchValue: 'E-mail',                     fillValue: 'jan.kowalski@example.com' },
        { id: uid(), label: 'Telefon',              matchType: 'label', matchValue: 'Telefon',                    fillValue: '+48 123 456 789' },
        { id: uid(), label: 'LinkedIn',             matchType: 'label', matchValue: 'LinkedIn',                   fillValue: 'https://linkedin.com/in/jankowalski' },
        { id: uid(), label: 'Wymagania finansowe',  matchType: 'label', matchValue: 'Wymagania finansowe',        fillValue: '15 000 zł brutto' },
        { id: uid(), label: 'Okres wypowiedzenia',  matchType: 'label', matchValue: 'Okres wypowiedzenia',        fillValue: '1 miesiąc' },
        { id: uid(), label: 'Skąd dowiedziałeś się',matchType: 'label', matchValue: 'Skąd dowiedziałeś',          fillValue: 'LinkedIn' }
      ]
    }
  ];
}

// ── Init ───────────────────────────────────────────────────────
load();
