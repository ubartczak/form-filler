// Listens for fill commands from the popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'fillForm') {
    const result = fillForm(message.fields);
    sendResponse(result);
  }
  if (message.action === 'ping') {
    sendResponse({ ok: true });
  }
  return true;
});

function fillForm(fields) {
  let filled = 0;
  const failed = [];
  const highlighted = [];

  for (const field of fields) {
    const element = findElement(field);
    if (element) {
      highlight(element, true);
      highlighted.push(element);
      setFieldValue(element, field.fillValue);
      filled++;
    } else {
      failed.push(field.label || field.matchValue);
    }
  }

  // Remove highlights after 2s
  setTimeout(() => {
    highlighted.forEach(el => el.style.removeProperty('outline'));
  }, 2000);

  return { filled, failed };
}

function findElement(field) {
  switch (field.matchType) {
    case 'css':
      return document.querySelector(field.matchValue) || null;
    case 'id':
      return document.getElementById(field.matchValue);
    case 'name':
      return document.querySelector(`[name="${CSS.escape(field.matchValue)}"]`) || null;
    case 'placeholder':
      return (
        document.querySelector(`[placeholder="${CSS.escape(field.matchValue)}"]`) ||
        findByAttribute('placeholder', field.matchValue)
      );
    case 'label':
      return findByLabel(field.matchValue);
    case 'type':
      return document.querySelector(`input[type="${CSS.escape(field.matchValue)}"]`) || null;
    default:
      return null;
  }
}

// Normalize label text: strip asterisks, extra spaces, newlines
function normalizeLabel(text) {
  return text.replace(/\*/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function findByLabel(labelText) {
  const needle = normalizeLabel(labelText);

  // Strategy 1: <label> elements
  const labels = Array.from(document.querySelectorAll('label'));
  let bestLabel = null;

  for (const label of labels) {
    const text = normalizeLabel(label.textContent);
    if (text === needle) { bestLabel = label; break; }
    if (!bestLabel && text.startsWith(needle)) bestLabel = label;
    if (!bestLabel && text.includes(needle)) bestLabel = label;
  }

  if (bestLabel) {
    if (bestLabel.htmlFor) {
      const el = document.getElementById(bestLabel.htmlFor);
      if (el) return el;
    }
    const nested = bestLabel.querySelector('input:not([type="hidden"]), textarea, select');
    if (nested) return nested;

    // Sibling or parent-sibling
    const parent = bestLabel.parentElement;
    if (parent) {
      const sibling = parent.querySelector('input:not([type="hidden"]), textarea, select');
      if (sibling) return sibling;
    }
    const next = bestLabel.nextElementSibling;
    if (next) {
      const el = next.matches('input, textarea, select')
        ? next
        : next.querySelector('input:not([type="hidden"]), textarea, select');
      if (el) return el;
    }
  }

  // Strategy 2: aria-label
  const byAria = findByAttribute('aria-label', labelText);
  if (byAria) return byAria;

  // Strategy 3: any element whose text content matches, look for nearby input
  // Useful for div/span-based labels (React forms like Traffit)
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const text = normalizeLabel(node.textContent);
    if (text === needle || text.startsWith(needle)) {
      const container = node.parentElement;
      // Walk up to find a form group container, then find an input inside
      let el = container;
      for (let i = 0; i < 5; i++) {
        if (!el) break;
        const input = el.querySelector('input:not([type="hidden"]), textarea, select');
        // Make sure input is NOT inside another label's domain already used
        if (input && input !== container) return input;
        el = el.parentElement;
      }
    }
  }

  return null;
}

function findByAttribute(attr, value) {
  const needle = value.toLowerCase();
  const els = document.querySelectorAll(`[${attr}]`);
  let partial = null;
  for (const el of els) {
    const v = (el.getAttribute(attr) || '').toLowerCase();
    if (v === needle) return el;
    if (!partial && v.includes(needle)) partial = el;
  }
  return partial || null;
}

function setFieldValue(element, value) {
  const tag = element.tagName.toLowerCase();

  if (tag === 'select') {
    setSelectValue(element, value);
    return;
  }

  if (element.type === 'checkbox') {
    const checked = value === true || value === 'true' || value === '1' || value === 'yes';
    if (element.checked !== checked) {
      element.click();
    }
    return;
  }

  if (element.type === 'radio') {
    element.checked = true;
    element.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  // For React / framework-controlled inputs we need the native setter
  const proto = Object.getPrototypeOf(element);
  const descriptor =
    Object.getOwnPropertyDescriptor(proto, 'value') ||
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') ||
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');

  if (descriptor && descriptor.set) {
    descriptor.set.call(element, value);
  } else {
    element.value = value;
  }

  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.dispatchEvent(new Event('blur', { bubbles: true }));
}

function setSelectValue(select, value) {
  const needle = value.toLowerCase();
  for (const option of select.options) {
    if (
      option.value.toLowerCase() === needle ||
      option.text.toLowerCase().includes(needle)
    ) {
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
  }
}

function highlight(el, success) {
  el.style.outline = success
    ? '2px solid #22c55e'
    : '2px solid #ef4444';
}
