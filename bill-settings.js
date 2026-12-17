/**
 * Bill settings: what prints at the top and bottom of every bill (restaurant name, line under it,
 * GST number, bill title, last line). Saved in the shared restaurant state (state.billSettings), so the
 * website and the phone app print the same bill. localStorage keeps a copy for before the state loads.
 * Open it from the POS ☰ menu → Bill settings, or with Ctrl+Shift+S.
 */
window.BillSettings = (() => {
  const STORAGE_KEY = 'al-gazi-bill-settings';
  const R = (window.ALGAZI_POS_DATA && window.ALGAZI_POS_DATA.RESTAURANT) || {};

  // billSubtitle holds the GST number (the name is kept so older saved settings still load).
  const alGaziDefaults = {
    shopName: R.name || 'AL-GAZI',
    shopSub: R.sub || 'CHINESE RESTAURANT',
    billTitle: 'TAX INVOICE',
    billSubtitle: '',
    footer: R.footer || 'Thank you, visit again!',
  };
  // Another restaurant starts with its own account name on the bill, not Al-Gazi's.
  function currentDefaults() {
    const name = String(window.AlGaziShared?.getProfile?.()?.name || '').trim();
    if (!name || /gazi/i.test(name)) return alGaziDefaults;
    return { ...alGaziDefaults, shopName: name.toUpperCase(), shopSub: '' };
  }

  const FIELDS = [
    ['shopName', 'Restaurant name', 'e.g., AL-GAZI', ''],
    ['shopSub', 'Line under the name (optional)', 'e.g., CHINESE RESTAURANT · Ph 98765 43210', 'Type of restaurant, address or phone number'],
    ['billSubtitle', 'GST number (optional)', 'e.g., 27AAAAA0000A1Z5', 'Prints as "GST No: …". Leave empty to hide the line.'],
    ['billTitle', 'Bill title (optional)', 'e.g., TAX INVOICE', 'Examples: TAX INVOICE, RECEIPT, BILL. Leave empty to hide it.'],
    ['footer', 'Last line (optional)', 'e.g., Thank you, visit again!', ''],
  ];

  const str = (v, fallback) => (v == null ? fallback : String(v).trim());

  function clean(s) {
    s = s || {};
    // 'GST Invoice' was a placeholder default, not a GST number; "GST No:" is printed by the bill itself
    let gst = str(s.billSubtitle, '').replace(/^gst\s*(no|number|in)?\s*[:.-]?\s*/i, '');
    if (/^gst invoice$/i.test(str(s.billSubtitle, ''))) gst = '';
    return {
      shopName: str(s.shopName, currentDefaults().shopName) || currentDefaults().shopName,
      shopSub: str(s.shopSub, currentDefaults().shopSub),
      billTitle: str(s.billTitle, currentDefaults().billTitle),
      billSubtitle: gst,
      footer: str(s.footer, currentDefaults().footer),
    };
  }

  function sharedState() {
    try {
      return window.AlGaziShared?.getState?.() || null;
    } catch {
      return null;
    }
  }

  function getSettings() {
    const st = sharedState();
    if (st && st.billSettings && typeof st.billSettings === 'object') return clean({ ...currentDefaults(), ...st.billSettings });
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return clean(saved ? { ...currentDefaults(), ...JSON.parse(saved) } : currentDefaults());
    } catch {
      return clean(currentDefaults());
    }
  }

  function saveSettings(settings) {
    const next = clean(settings);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      console.error('Failed to save bill settings');
    }
    const st = sharedState();
    if (st && window.AlGaziShared?.canEditSettings?.()) {
      st.billSettings = next;
      Promise.resolve(window.AlGaziShared.persist()).catch(() => {});
    }
    return true;
  }

  function getSetting(key) {
    return getSettings()[key];
  }

  function setSetting(key, value) {
    return saveSettings({ ...getSettings(), [key]: value });
  }

  function resetToDefaults() {
    return saveSettings(currentDefaults());
  }

  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  function theme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    return {
      panelBg: dark ? '#1a1a1a' : '#fff',
      border: dark ? '#333' : '#ddd',
      text: dark ? '#f5f5f5' : '#222',
      label: dark ? '#ccc' : '#444',
      inputBg: dark ? '#2d2d2d' : '#fff',
      inputBorder: dark ? '#444' : '#ccc',
      hint: dark ? '#888' : '#888',
      red: '#d92e2e',
      softBg: dark ? '#3d3d3d' : '#f5f5f5',
      softText: dark ? '#ccc' : '#333',
    };
  }

  function previewHtml(s) {
    return `
      <div style="font-size:17px;font-weight:800;letter-spacing:.05em">${esc(s.shopName || currentDefaults().shopName)}</div>
      ${s.shopSub ? `<div style="font-size:10px;color:#555;letter-spacing:.08em">${esc(s.shopSub)}</div>` : ''}
      ${s.billTitle ? `<div style="font-size:10.5px;font-weight:700;color:#d92e2e;letter-spacing:.08em;margin-top:6px">${esc(s.billTitle)}</div>` : ''}
      ${s.billSubtitle ? `<div style="font-size:10px;color:#666;margin-top:2px">GST No: ${esc(s.billSubtitle)}</div>` : ''}
      <div style="border-top:1px dashed #aaa;margin:8px 0"></div>
      <div style="font-family:monospace;font-size:11px;color:#333">Order #1 · 2 items · ₹240</div>
      ${s.footer ? `<div style="font-size:10.5px;color:#555;margin-top:8px">${esc(s.footer)}</div>` : ''}`;
  }

  function closePanel() {
    document.getElementById('bill-settings-root')?.remove();
  }

  function showPanel() {
    closePanel();
    const s = getSettings();
    const t = theme();
    const root = document.createElement('div');
    root.id = 'bill-settings-root';
    root.innerHTML = `
      <div id="bill-settings-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999"></div>
      <div class="bill-settings-panel" role="dialog" aria-modal="true" aria-label="Bill settings" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(420px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:${t.panelBg};color:${t.text};border:1px solid ${t.border};border-radius:14px;padding:18px;box-shadow:0 10px 30px rgba(0,0,0,.3);z-index:10000;font-family:Poppins,sans-serif">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <h3 style="margin:0;font-size:17px">Bill settings</h3>
          <button type="button" id="close-bill-settings" aria-label="Close" style="background:${t.softBg};color:${t.softText};border:1px solid ${t.border};border-radius:8px;width:32px;height:32px;font-size:18px;cursor:pointer">✕</button>
        </div>
        <p style="margin:0 0 14px;font-size:12px;color:${t.hint}">What prints at the top and bottom of every bill. Saved for the phone app too.</p>
        ${FIELDS.map(
          ([key, label, ph, hint]) => `
          <label style="display:block;margin-bottom:12px">
            <span style="display:block;font-weight:600;font-size:13px;color:${t.label};margin-bottom:5px">${label}</span>
            <input data-bill-field="${key}" type="text" value="${esc(s[key])}" placeholder="${esc(ph)}" maxlength="60"
              style="width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid ${t.inputBorder};border-radius:8px;font-size:14px;background:${t.inputBg};color:${t.text}">
            ${hint ? `<small style="display:block;margin-top:4px;color:${t.hint};font-size:11.5px">${esc(hint)}</small>` : ''}
          </label>`
        ).join('')}
        <div style="font-weight:600;font-size:13px;color:${t.label};margin:4px 0 6px">Preview</div>
        <div id="bill-settings-preview" style="background:#fff;color:#111;border:1px solid #ddd;border-radius:10px;padding:14px;text-align:center;margin-bottom:14px">${previewHtml(s)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <button type="button" id="reset-bill-settings" style="padding:10px;background:${t.softBg};color:${t.softText};border:1px solid ${t.border};border-radius:8px;font-weight:600;cursor:pointer">Reset to defaults</button>
          <button type="button" id="save-bill-settings" style="padding:10px;background:${t.red};color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer">Save settings</button>
        </div>
      </div>`;
    document.body.appendChild(root);

    const inputs = [...root.querySelectorAll('[data-bill-field]')];
    const read = () => Object.fromEntries(inputs.map((i) => [i.dataset.billField, i.value]));
    const preview = root.querySelector('#bill-settings-preview');
    const refresh = () => (preview.innerHTML = previewHtml(clean(read())));
    inputs.forEach((i) => i.addEventListener('input', refresh));

    const saveBtn = root.querySelector('#save-bill-settings');
    saveBtn.addEventListener('click', () => {
      saveSettings(read());
      saveBtn.textContent = '✓ Saved';
      saveBtn.style.background = '#16803d';
      setTimeout(closePanel, 700);
    });
    root.querySelector('#reset-bill-settings').addEventListener('click', () => {
      if (!confirm('Reset bill settings to defaults?')) return;
      const d = clean(currentDefaults());
      inputs.forEach((i) => (i.value = d[i.dataset.billField] ?? ''));
      refresh();
    });
    root.querySelector('#close-bill-settings').addEventListener('click', closePanel);
    root.querySelector('#bill-settings-backdrop').addEventListener('click', closePanel);
    inputs[0]?.focus();
  }

  return { getSettings, getSetting, setSetting, saveSettings, resetToDefaults, showPanel, closePanel };
})();

// Keyboard shortcut: Ctrl+Shift+S opens the settings; Escape closes them
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyS') {
    e.preventDefault();
    window.BillSettings.showPanel();
  } else if (e.key === 'Escape' && document.getElementById('bill-settings-root')) {
    window.BillSettings.closePanel();
  }
});
