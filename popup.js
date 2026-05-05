const profileSelect = document.getElementById('profile-select');
const fillBtn = document.getElementById('fill-btn');
const result = document.getElementById('result');
const openOptions = document.getElementById('open-options');

async function loadProfiles() {
  const data = await chrome.storage.local.get(['profiles', 'activeProfileId']);
  const profiles = data.profiles || [];
  const activeId = data.activeProfileId;

  profileSelect.innerHTML = '';

  if (profiles.length === 0) {
    const opt = document.createElement('option');
    opt.textContent = 'Brak profili — przejdź do ustawień';
    opt.disabled = true;
    profileSelect.appendChild(opt);
    fillBtn.disabled = true;
    return;
  }

  profiles.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name;
    if (p.id === activeId) opt.selected = true;
    profileSelect.appendChild(opt);
  });

  fillBtn.disabled = false;
}

profileSelect.addEventListener('change', () => {
  chrome.storage.local.set({ activeProfileId: profileSelect.value });
});

fillBtn.addEventListener('click', async () => {
  const data = await chrome.storage.local.get('profiles');
  const profiles = data.profiles || [];
  const profileId = profileSelect.value;
  const profile = profiles.find(p => p.id === profileId);

  if (!profile || !profile.fields || profile.fields.length === 0) {
    showResult('error', 'Wybrany profil nie ma żadnych pól. Dodaj pola w ustawieniach.');
    return;
  }

  fillBtn.disabled = true;
  fillBtn.textContent = 'Wypełniam…';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Inject content script if not loaded yet (e.g. on extension update)
    try {
      await chrome.tabs.sendMessage(tab.id, { action: 'ping' });
    } catch {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
    }

    const response = await chrome.tabs.sendMessage(tab.id, {
      action: 'fillForm',
      fields: profile.fields
    });

    if (response.filled === 0) {
      showResult('error', `Nie znaleziono żadnych pól.\n\nSprawdź selektory w ustawieniach.`);
    } else if (response.failed.length > 0) {
      showResult(
        'success',
        `Wypełniono ${response.filled} z ${profile.fields.length} pól.\n\n` +
        `Nie znaleziono:\n• ${response.failed.join('\n• ')}`
      );
    } else {
      showResult('success', `Wypełniono wszystkie ${response.filled} pola!`);
    }
  } catch (e) {
    showResult('error', 'Błąd: ' + e.message);
  }

  fillBtn.disabled = false;
  fillBtn.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
    Wypełnij formularz`;
});

openOptions.addEventListener('click', e => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

function showResult(type, message) {
  result.className = 'result ' + type;
  result.style.whiteSpace = 'pre-line';
  result.textContent = message;
}

loadProfiles();
