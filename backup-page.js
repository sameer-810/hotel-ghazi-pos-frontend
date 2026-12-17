// Backup page for the website (Menu → Backup). Same backup file format as the mobile app, so a backup made
// here can be restored on a phone and a phone backup can be restored here.
// Browsers cannot attach a file to an email by themselves, so "Back up to Gmail" downloads the backup file
// and opens a Gmail message with the address and subject filled in; the user attaches the file and sends.
(function () {
  'use strict';

  const APP_ID = 'al-gazi-pos';
  const pad = (n) => String(n).padStart(2, '0');
  const dateStamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fileSafe = (s) => String(s || '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'Restaurant';
  const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());
  const when = (d) =>
    d
      ? d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
        ', ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
      : 'Never';

  // Restaurant id from the login token (the same id the mobile app writes into its backups).
  function tokenRestaurantId(token) {
    try {
      const part = String(token || '').split('.')[1];
      if (!part) return null;
      const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(
        Array.from(atob(b64 + '==='.slice((b64.length + 3) % 4)))
          .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
          .join('')
      );
      const p = JSON.parse(json);
      return p.restaurantId != null ? String(p.restaurantId) : null;
    } catch {
      return null;
    }
  }

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ctx: { esc, pageHead, met, toast, getState, replaceState, persist, profile, token, role, rerender }
  window.renderBackupPage = function (c, ctx) {
    const { esc, pageHead, met, toast } = ctx;
    if (ctx.role === 'restaurant_staff') {
      c.innerHTML = pageHead('Backup', 'Only the restaurant owner can back up or restore data.');
      return;
    }
    const rid = tokenRestaurantId(ctx.token) || 'default';
    const emailKey = `al-gazi-backup-email:${rid}`;
    const lastKey = `al-gazi-web-last-backup:${rid}`;
    const email = store.get(emailKey) || '';
    const lastRaw = store.get(lastKey);
    const last = lastRaw ? new Date(lastRaw) : null;
    const due = !last || dateStamp(last) !== dateStamp();
    const state = ctx.getState();
    const orders = Array.isArray(state.orders) ? state.orders : [];
    const restaurant = ctx.profile?.name || 'Restaurant';

    c.innerHTML =
      pageHead('Backup', 'Save all restaurant data to your Gmail every day, and restore it on any device.') +
      `<div class="metrics">${met('Last backup', esc(when(last)))}${met('Orders', orders.length)}${met('Menu items', (state.menu || []).length)}${met('Today', due ? 'Backup due' : 'Backed up')}</div>
      <article class="panel" id="auto-backup-panel" style="margin-bottom:14px">
        <div class="panel-head"><div><h2>Automatic daily backup</h2><p>Every night the server emails the full backup to your Gmail. Nothing to press.</p></div></div>
        <div id="auto-backup-body" class="sub">Checking…</div>
      </article>
      <div class="grid backup-grid">
        <article class="panel">
          <div class="panel-head"><div><h2>Backup Gmail</h2><p>Backups are sent to this address.</p></div></div>
          <form id="backup-email-form" class="form-grid">
            <label class="field full">Gmail address<input id="backup-email" type="email" autocomplete="email" placeholder="yourname@gmail.com" value="${esc(email)}"></label>
            <div class="field full" style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn primary" type="submit">Save Gmail</button>
              ${email ? '<button class="btn soft" type="button" id="backup-email-remove">Remove</button>' : ''}
            </div>
          </form>
        </article>
        <article class="panel">
          <div class="panel-head"><div><h2>Back up now</h2><p>Orders, menu, cash flow and settings in one file.</p></div></div>
          <p class="sub">${
            email
              ? `Downloads today's backup file and opens Gmail to <b>${esc(email)}</b>. In Gmail, attach the downloaded file (📎, from your Downloads folder) and press Send.`
              : 'Save your Gmail address first, or just download the backup file and keep it safe.'
          }</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
            <button class="btn primary" type="button" id="backup-gmail" ${email ? '' : 'disabled'}>Back up to Gmail</button>
            <button class="btn soft" type="button" id="backup-download">Download backup file</button>
          </div>
        </article>
        <article class="panel">
          <div class="panel-head"><div><h2>Restore from Gmail</h2><p>Replaces all data with a backup.</p></div></div>
          <p class="sub">Open the backup email in Gmail and download the attached file. Then choose it here. Backups made in the mobile app work too.</p>
          <p class="sub"><b>Always pick the newest backup.</b> Each backup already has all earlier days, and restoring replaces everything (it does not add to it). Before restoring, a copy of your current data is downloaded so you can undo it.</p>
          <div style="margin-top:12px"><label class="btn soft" style="cursor:pointer">Choose backup file<input id="backup-file" type="file" accept=".json,application/json" hidden></label></div>
        </article>
      </div>`;

    const rerender = () => window.renderBackupPage(c, ctx);

    // ---- automatic daily backup (sent by the server to the same Gmail address) ----
    const autoBody = c.querySelector('#auto-backup-body');
    const showAuto = (s) => {
      if (!autoBody || !c.contains(autoBody)) return;
      if (!s) { autoBody.textContent = 'Could not check the automatic backup. Try again later.'; return; }
      // a Gmail address saved before automatic backups existed: hand it to the server once
      if (!s.email && email && !showAuto.synced) { showAuto.synced = true; saveAutoEmail(email).then(loadAuto); return; }
      // a new device or browser: take the Gmail address saved on the server
      if (s.email && !email) {
        store.set(emailKey, s.email);
        const field = c.querySelector('#backup-email');
        if (field && !field.value) field.value = s.email;
        const gmailBtn = c.querySelector('#backup-gmail');
        if (gmailBtn) gmailBtn.disabled = false;
      }
      // the nightly email counts as a backup too
      if (s.lastSentAt && (!last || new Date(s.lastSentAt) > last) && !showAuto.lastSynced) {
        showAuto.lastSynced = true;
        store.set(lastKey, new Date(s.lastSentAt).toISOString());
        return rerender();
      }
      const lastSent = s.lastSentAt ? when(new Date(s.lastSentAt)) : 'Not sent yet';
      const size = s.lastBytes ? ` · ${(s.lastBytes / 1048576).toFixed(2)} MB` : '';
      autoBody.innerHTML = !s.email
        ? 'Off. Save your Gmail address below and it turns on.'
        : `<div><b style="color:#16803d">On</b> · every night to <b>${esc(s.email)}</b></div>
           <div style="margin-top:4px">Last sent: <b>${esc(lastSent)}</b>${esc(size)}</div>
           ${s.lastError ? `<div style="margin-top:4px;color:#d92e2e">Last try failed: ${esc(s.lastError)}</div>` : ''}
           ${s.serverReady ? '' : '<div style="margin-top:4px;color:#b45309">The server is not set up to send email yet, so nothing is sent. Ask your software provider to finish the setup.</div>'}
           <div style="margin-top:10px"><button class="btn soft" type="button" id="auto-send-now" ${s.serverReady ? '' : 'disabled style="opacity:.5;cursor:not-allowed"'}>Send a backup now</button></div>`;
      const sendNow = autoBody.querySelector('#auto-send-now');
      if (sendNow) sendNow.onclick = async () => {
        sendNow.disabled = true;
        sendNow.textContent = 'Sending…';
        try {
          const d = await ctx.req('/backup/send-now', { method: 'POST' });
          toast(`Backup emailed to ${d.to}`);
        } catch (x) { toast(x.message); }
        loadAuto();
      };
    };
    const loadAuto = () => (ctx.req ? ctx.req('/backup-settings', { quiet: true }).then(showAuto, () => showAuto(null)) : showAuto(null));
    loadAuto();
    const saveAutoEmail = (v) =>
      ctx.req ? ctx.req('/backup-settings', { method: 'PUT', body: JSON.stringify({ email: v }), quiet: true }).catch((x) => toast(x.message)) : Promise.resolve();

    c.querySelector('#backup-email-form').onsubmit = async (e) => {
      e.preventDefault();
      const v = c.querySelector('#backup-email').value.trim().toLowerCase();
      if (!v) { store.del(emailKey); await saveAutoEmail(''); toast('Gmail address removed'); return rerender(); }
      if (!isEmail(v)) { toast('Enter a valid email address, like name@gmail.com'); return; }
      store.set(emailKey, v);
      await saveAutoEmail(v);
      toast('Gmail address saved · automatic daily backup on');
      rerender();
    };
    const removeBtn = c.querySelector('#backup-email-remove');
    if (removeBtn) removeBtn.onclick = async () => { store.del(emailKey); await saveAutoEmail(''); toast('Gmail address removed'); rerender(); };

    const makeBackup = () => {
      const data = { ...ctx.getState() };
      delete data.staff; // staff accounts are kept on the server, not in backups
      const now = new Date();
      const name = `AlGazi-Backup-${fileSafe(restaurant)}-${dateStamp(now)}.json`;
      const json = JSON.stringify({
        app: APP_ID, kind: 'backup', version: 1, restaurant,
        owner: tokenRestaurantId(ctx.token), exportedAt: now.toISOString(),
        orderCount: Array.isArray(data.orders) ? data.orders.length : 0, data,
      });
      download(name, json, 'application/json');
      store.set(lastKey, now.toISOString());
      return { name, now, count: Array.isArray(data.orders) ? data.orders.length : 0 };
    };

    c.querySelector('#backup-download').onclick = () => { makeBackup(); toast('Backup file downloaded'); rerender(); };
    c.querySelector('#backup-gmail').onclick = () => {
      if (!email) return;
      const { name, now, count } = makeBackup();
      const subject = `Al-Gazi POS backup – ${restaurant} – ${dateStamp(now)}`;
      const body =
        `Backup of ${restaurant} saved on ${now.toLocaleString('en-IN')} (${count} orders).\n\n` +
        `Attached file: ${name}\n\n` +
        `To restore: open this email on the device, download the attachment, then open Backup → Restore from Gmail ` +
        `on the website, or tap the attachment and open it with Al-Gazi POS on a phone.\nKeep this email; do not delete it.`;
      const url = 'https://mail.google.com/mail/?view=cm&fs=1' +
        `&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.open(url, '_blank', 'noopener');
      toast('Backup downloaded. In Gmail, attach it and press Send.');
      rerender();
    };

    c.querySelector('#backup-file').onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        let b;
        try { b = JSON.parse(String(reader.result || '')); } catch { b = null; }
        if (!b || b.app !== APP_ID || b.kind !== 'backup' || !b.data || !Array.isArray(b.data.orders)) {
          toast('That file is not an Al-Gazi backup.');
          return;
        }
        const me = tokenRestaurantId(ctx.token);
        const other = b.owner && me && b.owner !== me ? `\n\nThis backup is from a different restaurant (${b.restaurant || 'unknown'}).` : '';
        const date = b.exportedAt ? when(new Date(b.exportedAt)) : 'unknown date';
        const cur = ctx.getState();
        // Restore replaces everything: say what would be lost, and save the current data first so it can be undone.
        const key = (o) => (o && o.uid ? `u:${o.uid}` : `n:${o && (o.id ?? o.no)}|${(o && (o.createdAt || o.time)) || ''}`);
        const curOrders = Array.isArray(cur.orders) ? cur.orders : [];
        const inBackup = new Set(b.data.orders.map(key));
        const lostCount = curOrders.filter((o) => !inBackup.has(key(o))).length;
        const newest = curOrders.reduce((m, o) => Math.max(m, new Date(o.createdAt || o.time || 0).getTime() || 0), 0);
        const older = b.exportedAt && newest > new Date(b.exportedAt).getTime();
        const lostMsg = lostCount
          ? `\n\n⚠ ${lostCount} order${lostCount === 1 ? '' : 's'} saved now ${lostCount === 1 ? 'is' : 'are'} not in this backup and will be lost.${older ? ' This backup is older than your data: use your newest backup instead.' : ''}`
          : '';
        const safetyMsg = curOrders.length ? '\n\nA copy of your current data will be downloaded first (AlGazi-BeforeRestore-…json), so you can undo this by restoring that file.' : '';
        if (!confirm(`${lostCount ? 'OLDER BACKUP. ' : ''}Restore the backup of ${date} with ${b.data.orders.length} orders?\n\nEverything now saved (${curOrders.length} orders, menu, cash flow) will be replaced by the backup.${lostMsg}${other}${safetyMsg}`)) return;
        if (curOrders.length) {
          const now = new Date();
          const snap = { ...cur };
          delete snap.staff;
          const stamp = `${dateStamp(now)}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
          download(`AlGazi-BeforeRestore-${fileSafe(restaurant)}-${stamp}.json`, JSON.stringify({
            app: APP_ID, kind: 'backup', version: 1, restaurant,
            owner: tokenRestaurantId(ctx.token), exportedAt: now.toISOString(),
            orderCount: curOrders.length, data: snap,
          }), 'application/json');
        }
        const d = b.data;
        ctx.replaceState({
          ...d,
          staff: cur.staff,
          menu: Array.isArray(d.menu) ? d.menu : [],
          inventory: Array.isArray(d.inventory) ? d.inventory : [],
          orders: d.orders,
          reservations: Array.isArray(d.reservations) ? d.reservations : [],
          suppliers: d.suppliers || [],
          purchases: d.purchases || [],
          expenses: d.expenses || [],
          tableCount: Number(d.tableCount) || 10,
          tableAreas: Array.isArray(d.tableAreas) && d.tableAreas.length ? d.tableAreas : cur.tableAreas,
          stockBatches: Array.isArray(d.stockBatches) ? d.stockBatches : [],
        });
        if (await ctx.persist()) toast('Backup restored');
        ctx.rerender();
      };
      reader.onerror = () => toast('Could not read that file.');
      reader.readAsText(file);
    };
  };
})();
