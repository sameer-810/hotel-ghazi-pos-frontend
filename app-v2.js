(() => {
  'use strict';

  const API = (window.API_URL || '').replace(/\/$/, ''),
    app = document.getElementById('app'),
    KEY = 'al-gazi-token-v2',
    THEME_KEY = 'al-gazi-theme';
  let token = sessionStorage.getItem(KEY) || localStorage.getItem(KEY),
    role = sessionStorage.getItem('al-gazi-role') || localStorage.getItem('al-gazi-role'),
    state = {
      menu: [],
      inventory: [],
      orders: [],
      suppliers: [],
      purchases: [],
      expenses: [],
      staff: []
    },
    profile = {},
    platformProfile = {},
    platformAppearance = {
      name: 'FiveM Infotech Billing Software',
      logoMode: 'text',
      logoText: 'FI',
      logoImage: '',
      primary: '#9f1d2d',
      accent: '#b42332',
      sidebar: '#761827',
      button: '#b42332'
    },
    restaurants = [],
    page = 'dashboard',
    posMode = true,
    filter = 'All',
    search = '',
    menuDietFilters = new Set(['Veg', 'Egg', 'Non-Veg']),
    menuDiet = 'All',
    menuCategory = 'All',
    menuAvailability = 'All',
    tableContext = '',
    inventoryCategory = 'All',
    inventoryAlert = 'All',
    channelFilter = 'All',
    orderView = 'current',
    purchaseFrom = '',
    purchaseTo = '',
    expenseFrom = '',
    expenseTo = '',
    reportFrom = '',
    reportTo = '',
    reportSections = new Set(); // Top selling / Payments / Expenses / Bill history, opened on demand
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]),
    money = n => '₹' + Number(n || 0).toLocaleString('en-IN'),
    time = x => new Date(x).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  function localDateInput(value) {
    const d = value instanceof Date ? value : new Date(value);
    if (!Number.isFinite(d.getTime())) return '';
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }
  function inDateRange(value, from, to) {
    const d = localDateInput(value);
    return Boolean(d && d >= from && d <= to);
  }
  function themeLabel() {
    return document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
  }
  function themeAriaLabel() {
    return document.documentElement.dataset.theme === 'dark' ? 'Dark theme active. Switch to light theme' : 'Light theme active. Switch to dark theme';
  }
  function setTheme(mode) {
    document.documentElement.dataset.theme = mode;
    localStorage.setItem(THEME_KEY, mode);
    document.querySelectorAll('[data-theme-toggle]').forEach(b => {
      b.textContent = themeLabel();
      b.setAttribute('aria-label', themeAriaLabel());
      b.title = themeAriaLabel();
    });
  }
  document.documentElement.dataset.theme = localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  app.addEventListener('click', e => {
    const b = e.target.closest('[data-theme-toggle]');
    if (b) setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  let reqInFlight = 0,
    reqIndicatorTimer = null;
  function showConnecting() {
    reqInFlight++;
    if (reqIndicatorTimer) return;
    reqIndicatorTimer = setTimeout(() => {
      if (reqInFlight > 0) {
        let el = document.getElementById('af-connecting');
        if (!el) {
          el = document.createElement('div');
          el.id = 'af-connecting';
          el.className = 'af-connecting';
          el.innerHTML = '<span class="af-connecting-spinner"></span>Connecting…';
          document.body.append(el);
        }
        el.classList.add('show');
      }
    }, 350);
  }
  function hideConnecting() {
    reqInFlight = Math.max(0, reqInFlight - 1);
    if (reqInFlight === 0) {
      clearTimeout(reqIndicatorTimer);
      reqIndicatorTimer = null;
      document.getElementById('af-connecting')?.classList.remove('show');
    }
  }
  async function req(path, opts = {}) {
    const quiet = !!opts.quiet;
    if (!quiet) showConnecting();
    // never leave the screen waiting forever: give up after a time limit (a sleeping server needs up to ~60s)
    const ctl = new AbortController(),
      limit = setTimeout(() => ctl.abort(), opts.timeout || 75000);
    try {
      const h = {
        ...(opts.headers || {})
      };
      if (token) h.Authorization = 'Bearer ' + token;
      if (opts.body) h['Content-Type'] = 'application/json';
      const {
        quiet: _q,
        timeout: _t,
        ...fetchOpts
      } = opts;
      let r;
      try {
        r = await fetch(API + '/api' + path, {
          ...fetchOpts,
          headers: h,
          signal: ctl.signal
        });
      } catch (x) {
        if (x && x.name === 'AbortError') throw Error('The server is taking too long to answer. Please check your internet and try again.');
        throw Error('Could not reach the server. Please check your internet and try again.');
      }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        const fail = Error(d.error || `Request failed (${r.status})`);
        fail.status = r.status;
        if (r.status === 402 && d.code === 'TRIAL_ENDED') {
          fail.locked = true;
          showTrialLock(d);
        }
        throw fail;
      }
      return d;
    } finally {
      clearTimeout(limit);
      if (!quiet) hideConnecting();
    }
  }
  // Last days of a trial or paid plan: a reminder once a day, so the lock never comes as a surprise.
  function planReminder(sub) {
    if (!sub || sub.locked || !['trial', 'paid'].includes(sub.plan) || !(sub.daysLeft <= (sub.plan === 'trial' ? 2 : 5))) return;
    const key = 'al-gazi-plan-reminder', today = new Date().toDateString();
    try {
      if (localStorage.getItem(key) === today) return;
      localStorage.setItem(key, today);
    } catch {}
    const contact = String(sub.contact || '').trim();
    const when = sub.daysLeft <= 1 ? 'today' : `in ${sub.daysLeft} days`;
    const end = sub.endsAt || sub.trialEndsAt ? new Date(sub.endsAt || sub.trialEndsAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-label="Plan reminder" style="max-width:420px;text-align:center">
      <div style="font-size:40px;line-height:1;margin:6px 0">⏰</div>
      <h2>${sub.plan === 'trial' ? `Your free trial ends ${when}` : `Your subscription ends ${when}`}</h2>
      <p class="sub">${end ? `Ends on ${esc(end)}. ` : ''}After that the app and website stop working until ${sub.plan === 'trial' ? 'you buy a subscription' : 'it is renewed'}. Your data stays safe.</p>
      ${contact ? `<div class="panel" style="margin:12px 0;padding:10px 12px"><b>Contact</b><div>${esc(contact)}</div></div>` : ''}
      <div class="modal-actions" style="justify-content:center"><button type="button" class="btn primary close">OK</button></div></section>`;
    document.body.append(bg);
    bg.querySelector('.close').onclick = () => bg.remove();
  }
  // Trial over: the whole app is replaced by this screen until the plan is activated.
  function showTrialLock(info) {
    if (document.getElementById('trial-lock')) return; // already showing (keeps a half-typed code)
    window.AlGaziPOS?.unmount();
    document.body.classList.remove('pos-active');
    const contact = String(info?.contact || '').trim();
    app.innerHTML = `<div class="login" id="trial-lock"><form class="login-card" id="trial-lock-form">
      <div class="brand"><span class="af-badge">AG</span><span>Al-Gazi POS</span></div>
      <div style="font-size:40px;line-height:1;margin:6px 0 4px">🔒</div>
      <h1>${info?.plan === 'paid' ? 'Your subscription has ended' : info?.plan === 'blocked' ? 'Account paused' : 'Your free trial has ended'}</h1>
      <div class="sub">${esc(String(info?.error || 'Your free trial has ended. Contact us to buy a subscription and continue using the app.').replace(/^(Your free trial has ended|Your subscription has ended|This account has been paused)\.\s*/, ''))}</div>
      <div class="sub" style="margin-top:6px">Your data is safe. Everything comes back as soon as your plan is active.</div>
      ${contact ? `<div class="panel" style="margin:14px 0;padding:12px 14px"><b>${info?.plan === 'paid' ? 'To renew, contact' : 'To buy a subscription, contact'}</b><div style="margin-top:4px">${esc(contact)}</div></div>` : ''}
      ${info?.canActivate ? `<label class="field">Activation code<input id="trial-code" autocomplete="off" autocapitalize="characters" placeholder="XXXXX-XXXXX" maxlength="20" required></label>
      <div class="error" id="trial-error" role="alert" aria-live="polite"></div>
      <button type="submit" class="btn primary wide">Activate</button>` : `<div class="sub" style="margin:12px 0">Ask the restaurant owner to activate the plan.</div>`}
      <button type="button" class="btn soft wide" id="trial-signout" style="margin-top:10px">Sign out</button>
    </form></div>`;
    document.getElementById('trial-signout').onclick = () => {
      clearSession();
      login();
    };
    const form = document.getElementById('trial-lock-form');
    form.onsubmit = async e => {
      e.preventDefault();
      const input = document.getElementById('trial-code'),
        err = document.getElementById('trial-error'),
        btn = form.querySelector('button[type=submit]');
      if (!input) return;
      err.textContent = '';
      btn.disabled = true;
      btn.textContent = 'Activating…';
      try {
        await req('/subscription/activate', {
          method: 'POST',
          body: JSON.stringify({
            code: input.value
          })
        });
        toast('Subscription activated. Welcome back!');
        await loadRestaurant();
      } catch (x) {
        err.textContent = x.message;
        btn.disabled = false;
        btn.textContent = 'Activate';
      }
    };
  }
  function toast(s) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = s;
    document.body.append(d);
    requestAnimationFrame(() => d.classList.add('show'));
    setTimeout(() => d.remove(), 2600);
  }
  function clearSession() {
    token = null;
    role = null;
    profile = {};
    syncBase = null;
    for (const st of [sessionStorage, localStorage]) {
      st.removeItem(KEY);
      st.removeItem('al-gazi-role');
    }
  }
  function login(error = '') {
    window.AlGaziPOS?.unmount();
    app.innerHTML = `<div class="login"><button class="theme-toggle" type="button" data-theme-toggle aria-label="${themeAriaLabel()}" title="${themeAriaLabel()}">${themeLabel()}</button><form class="login-card" id="login"><div class="brand"><span class="af-badge">AG</span><span>Al-Gazi POS</span></div><h1>Welcome</h1><div class="sub">Sign in to your account.</div><label class="field">Email, username, or Restaurant ID<input id="email" type="text" required autocomplete="username"></label><label class="field">Password<input id="password" type="password" required autocomplete="current-password"></label><label class="remember-me"><input type="checkbox" id="remember" checked> Keep me signed in on this device</label><div class="error" id="error" role="alert" aria-live="polite">${esc(error)}</div><button type="submit" class="btn primary wide">Sign in →</button></form></div>`;
    try {
      fetch((window.API_URL || '') + '/health').catch(() => {});
    } catch (_) {}
    document.getElementById('login').onsubmit = async e => {
      e.preventDefault();
      const err = document.getElementById('error'),
        submit = e.currentTarget.querySelector('button[type=submit]');
      err.textContent = 'Signing in…';
      e.currentTarget.setAttribute('aria-busy', 'true');
      if (submit) {
        submit.disabled = true;
        submit.textContent = 'Checking account…';
      }
      const slowT = setTimeout(() => {
        err.textContent = 'Waking up the server… the first sign-in after a quiet period can take up to a minute.';
      }, 5000);
      try {
        const d = await req('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: document.getElementById('email').value,
            password: document.getElementById('password').value
          })
        });
        clearTimeout(slowT);
        token = d.token;
        role = d.role;
        {
          const keep = document.getElementById('remember')?.checked !== false,
            store = keep ? localStorage : sessionStorage,
            other = keep ? sessionStorage : localStorage;
          other.removeItem(KEY);
          other.removeItem('al-gazi-role');
          store.setItem(KEY, token);
          store.setItem('al-gazi-role', role);
        }
        if (role === 'platform_admin') {
          await loadPlatform();
        } else if (d.mustChangePassword) {
          changePassword();
        } else await loadRestaurant();
      } catch (x) {
        clearTimeout(slowT);
        err.textContent = x.message;
        if (e.currentTarget) {
          e.currentTarget.removeAttribute('aria-busy');
        }
        if (submit) {
          submit.disabled = false;
          submit.textContent = 'Sign in →';
        }
      }
    };
  }
  function changePassword() {
    window.AlGaziPOS?.unmount();
    app.innerHTML = `<div class="login"><button class="theme-toggle" type="button" data-theme-toggle aria-label="Toggle color theme">${themeLabel()}</button><form class="login-card" id="change"><div class="brand"><span class="af-badge">AG</span><span>Al-Gazi POS</span></div><h1>Create your password</h1><div class="sub">Your platform admin gave you a temporary password. Choose a new password before opening the restaurant dashboard.</div><label class="field">New password<input id="new-password" type="password" minlength="12" required autocomplete="new-password"></label><label class="field">Confirm new password<input id="confirm-password" type="password" minlength="12" required autocomplete="new-password"></label><div class="error" id="error"></div><button class="btn primary wide">Save password and continue →</button></form></div>`;
    document.getElementById('change').onsubmit = async e => {
      e.preventDefault();
      const p = document.getElementById('new-password').value;
      if (p !== document.getElementById('confirm-password').value) {
        document.getElementById('error').textContent = 'The passwords do not match.';
        return;
      }
      try {
        await req('/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({
            password: p
          })
        });
        clearSession();
        login('Password updated. Please sign in with your new password.');
      } catch (x) {
        document.getElementById('error').textContent = x.message;
      }
    };
  }
  function normalizeState(raw) {
    const s = raw || {};
    return {
      ...s,
      menu: Array.isArray(s.menu) ? s.menu : [],
      inventory: Array.isArray(s.inventory) ? s.inventory : [],
      orders: Array.isArray(s.orders) ? s.orders : [],
      reservations: Array.isArray(s.reservations) ? s.reservations : [],
      suppliers: s.suppliers || [],
      purchases: s.purchases || [],
      expenses: s.expenses || [],
      tableCount: Number(s.tableCount) || 10,
      tableAreas: Array.isArray(s.tableAreas) && s.tableAreas.length ? s.tableAreas : [{
        id: 'main-floor',
        name: 'Main floor',
        count: Number(s.tableCount) || 10
      }],
      stockBatches: Array.isArray(s.stockBatches) ? s.stockBatches : []
    };
  }
  /* Multi-device sync: see sync-client.js and backend/lib/stateSync.js */
  let syncBase = null,
    saveChain = Promise.resolve(),
    pendingSaves = 0;
  function canRefreshView() {
    if (document.querySelector('.modal-bg')) return false;
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return false;
    return !(posMode && window.AlGaziPOS?.isBusy?.());
  }
  function refreshView() {
    if (!token || role === 'platform_admin' || !canRefreshView()) return;
    if (posMode && window.AlGaziPOS) window.AlGaziPOS.render();else if (document.getElementById('content')) renderRestaurant();
  }
  function adoptServerState(raw) {
    const staff = state.staff;
    state = normalizeState(raw);
    if (staff) state.staff = staff;
    if (window.ALGAZI_POS_DATA?.ensurePosMenu) state.menu = window.ALGAZI_POS_DATA.ensurePosMenu(state.menu).menu;
    syncBase = window.AlGaziSync.snapshot(state);
    refreshView();
  }
  setInterval(async () => {
    if (!token || role === 'platform_admin' || !syncBase || document.hidden || pendingSaves || !canRefreshView()) return;
    try {
      const r = await req('/state/rev', {
        quiet: true
      });
      if (r && Number(r.rev) !== Number(syncBase.rev) && !pendingSaves) {
        const raw = await req('/state', {
          quiet: true
        });
        if (!pendingSaves && canRefreshView()) adoptServerState(raw);
      }
    } catch {}
  }, 15000);
  async function loadRestaurant() {
    try {
      const results = await Promise.all([req('/state'), req('/profile')]);
      state = normalizeState(results[0]);
      syncBase = window.AlGaziSync.snapshot(state);
      profile = results[1] || {};
      role = profile.role || role;
      if (window.ALGAZI_POS_DATA?.ensurePosMenu) {
        const ensured = window.ALGAZI_POS_DATA.ensurePosMenu(state.menu);
        state.menu = ensured.menu;
        if (ensured.migrated && role === 'restaurant_admin') {
          persist();
        }
      }
      if (role === 'restaurant_admin') {
        try {
          state.staff = await req('/staff');
        } catch {
          state.staff = [];
        }
      }
      posMode = Boolean(window.AlGaziPOS);
      shell();
      planReminder(profile.subscription);
    } catch (e) {
      if (e.locked) return; // the trial lock screen is showing
      if (e.message.includes('password')) changePassword();else {
        // only a rejected sign-in ends the session; a slow or missing connection keeps it for the next try
        if (e.status === 401 || e.status === 403) clearSession();
        login(e.message);
      }
    }
  }
  async function loadPlatform() {
    try {
      window.AlGaziPOS?.unmount();
      const data = await Promise.all([req('/platform/restaurants'), req('/platform/profile'), req('/platform/settings')]);
      restaurants = data[0];
      platformProfile = data[1] || {};
      platformAppearance = {
        ...platformAppearance,
        ...(data[2] || {})
      };
      platformAppearance.logoMode = platformAppearance.logoMode || 'text';
      platformAppearance.logoText = platformAppearance.logoText || 'AG';
      profile = {};
      role = 'platform_admin';
      applyPlatformAppearance();
      platformPage();
    } catch (e) {
      clearSession();
      login(e.message);
    }
  }
  function getAdminNavList() {
    return role === 'platform_admin' ? [['dashboard', '▦', 'Dashboard', 'Main'], ['organizations', '▣', 'Organizations', 'Platform'], ['assistant', '✧', 'AI Assistant', 'Administration'], ['settings', '⚙', 'Settings', 'Administration']] : [['dashboard', '▦', 'Dashboard', 'Manage'], ['reports', '▥', 'Reports', 'Manage', 'reports'], ['customers', '♙', 'Customers', 'Manage', 'customerDetails'], ['cashflow', '↔', 'Cash flow', 'Manage', null, 'cashflow'], ['menu', '◈', 'Menu', 'Manage', 'menu'], ['staff', '♙', 'Staff', 'Manage', null, 'staff'], ['payments', '₹', 'Payments', 'Manage', 'payments'], ['backup', '⤓', 'Backup', 'Manage']].filter(x => (!x[4] || featureEnabled(x[4])) && (!x[5] || role !== 'restaurant_staff' && profile.features?.staff !== false) && (!x[4] || role !== 'restaurant_staff' || profile.permissions?.includes(x[4])) && (!x[6] || role !== 'restaurant_staff' || profile.permissions?.includes(x[6])) && (x[0] !== 'customers' || role !== 'restaurant_staff' || profile.permissions?.includes('orders') || profile.permissions?.includes('billing')) && (x[0] !== 'backup' || role !== 'restaurant_staff'));
  }
  function navShell() {
    const tenantName = role === 'platform_admin' ? platformAppearance.name || 'FiveM Infotech Billing Software' : profile.name || 'Restaurant',
      logoMark = role === 'platform_admin' && platformAppearance.logoMode !== 'none' ? `<span class="platform-logo-mark">${platformAppearance.logoMode === 'image' && platformAppearance.logoImage ? `<img src="${esc(platformAppearance.logoImage)}" alt="">` : esc(platformAppearance.logoMode === 'text' ? platformAppearance.logoText || 'AG' : tenantName.slice(0, 2).toUpperCase())}</span>` : '',
      nav = getAdminNavList();
    app.innerHTML = `<div class="layout ${role === 'platform_admin' ? 'platform-layout' : ''}"><aside class="side"><div class="brand"><span class="brand-lockup">${logoMark}<span>${esc(tenantName)}<small>${role === 'platform_admin' ? 'SUPER ADMIN PLATFORM' : 'RESTAURANT ADMIN'}</small></span></span></div><div class="branch"><small>${role === 'platform_admin' ? 'PLATFORM' : 'ACTIVE RESTAURANT'}</small>${role === 'platform_admin' ? 'Restaurant network' : esc(profile.name || 'Restaurant')}</div>${role === 'platform_admin' ? '<div class="nav-title">MAIN</div>' : ''}<nav>${role !== 'platform_admin' && window.AlGaziPOS ? '<button type="button" id="back-to-pos-side"><span class="nav-icon">←</span>POS Counter</button>' : ''}${nav.map(([id, icon, label, group], i) => `${role === 'platform_admin' && i > 0 && nav[i - 1][3] !== group ? `<div class="nav-title">${group.toUpperCase()}</div>` : ''}<button data-page="${id}" class="${page === id ? 'active' : ''}"><span class="nav-icon">${icon}</span>${label}</button>`).join('')}</nav><div class="profile"><div class="avatar">${role === 'platform_admin' ? 'SA' : (profile.username || profile.name || 'R').slice(0, 2).toUpperCase()}</div><div><b>${role === 'platform_admin' ? 'Super Admin' : esc(profile.username || 'Restaurant Admin')}</b><small>${role === 'platform_admin' ? 'Platform access' : esc(profile.ownerName || profile.name || 'Restaurant owner')}</small></div><button id="logout" class="signout-button" aria-label="Sign out" title="Sign out"><span aria-hidden="true">↪</span><span>Sign out</span></button></div></aside><main class="main">${role !== 'platform_admin' && window.AlGaziPOS ? '<div class="pos-admin-backbar"><span>Al-Gazi Management</span><button type="button" id="back-to-pos-top">← Back to POS</button></div>' : ''}<header class="top"><span>${esc(tenantName)}　/　<b>${role === 'platform_admin' ? {
      dashboard: 'Dashboard',
      organizations: 'Restaurants',
      assistant: 'AI Assistant',
      settings: 'Settings'
    }[page] || 'Platform' : page[0].toUpperCase() + page.slice(1)}</b></span><div class="top-actions">${role === 'restaurant_admin' ? `<b class="account-username">${esc(profile.username || 'Restaurant Admin')}</b>` : ''}<span>${new Date().toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short'
    })}</span><button class="theme-toggle" type="button" data-theme-toggle aria-label="Toggle color theme">${themeLabel()}</button></div></header><section id="content" class="content"></section></main></div>`;
    app.querySelectorAll('[data-page]').forEach(b => b.onclick = () => {
      page = b.dataset.page;
      draw();
      // Super admin: fetch the restaurants again, so plan changes made by owners (codes) show without a reload
      if (role === 'platform_admin' && ['dashboard', 'organizations'].includes(page)) loadPlatformData().then(() => {
        if (['dashboard', 'organizations'].includes(page)) platformPage();
      }).catch(() => {});
    });
    const backTop = document.getElementById('back-to-pos-top'),
      backSide = document.getElementById('back-to-pos-side');
    if (backTop) backTop.onclick = () => {
      posMode = true;
      shell();
    };
    if (backSide) backSide.onclick = () => {
      posMode = true;
      shell();
    };
    document.getElementById('logout').onclick = async () => {
      try {
        await req('/auth/logout', {
          method: 'POST'
        });
      } catch {}
      clearSession();
      login();
    };
  }
  // Lets bill-settings.js keep the bill title / GST line in the shared state, so the phone app gets the same settings.
  window.AlGaziShared = {
    getState: () => state,
    getProfile: () => profile,
    persist: () => persist(),
    canEditSettings: () => role === 'restaurant_admin'
  };
  const posAdapter = {
    app,
    getState: () => state,
    getProfile: () => profile,
    getRestaurantName: () => profile.name || 'Al-Gazi',
    persist,
    toast,
    isPosActive: () => posMode && role !== 'platform_admin',
    getAdminMenuItems: () => getAdminNavList().filter(([id]) => !['dashboard', 'orders', 'tables'].includes(id)).map(([id, icon, label]) => [id, icon, label]),
    openAdminPage: id => {
      posMode = false;
      page = id;
      shell();
    },
    logout: async () => {
      try {
        await req('/auth/logout', {
          method: 'POST'
        });
      } catch {}
      clearSession();
      login();
    }
  };
  async function shell() {
    if (posMode && window.AlGaziPOS) {
      window.AlGaziPOS.mount(posAdapter);
      return;
    }
    window.AlGaziPOS?.unmount();
    navShell();
    renderRestaurant();
  }
  const RESTAURANT_FEATURES = [['billing', 'Billing & POS', true], ['orders', 'Order management', true], ['reports', 'Sales dashboard & reports', true], ['gst', 'GST invoicing', true], ['menu', 'Menu management', false], ['payments', 'Payment tracking', false], ['inventory', 'Inventory & stock', false], ['delivery', 'Delivery & takeaway', false], ['tableService', 'Dine-in & table service', false], ['customerDetails', 'Customer details', false], ['purchases', 'Suppliers & purchases', false], ['expenses', 'Expense tracking', false], ['staff', 'Staff roles & permissions', false]];
  function featureEnabled(k) {
    return !profile.features || profile.features[k] !== false;
  }
  function canManage(k) {
    return role !== 'restaurant_staff' || profile.permissions?.includes(k);
  }
  function featurePickerMarkup(selected = {}) {
    return `<div class="feature-picker"><div class="feature-picker-head"><b>Features</b><span><button type="button" class="link-button" data-feature-set="all">All</button><button type="button" class="link-button" data-feature-set="none">None</button></span></div><div class="feature-grid">${RESTAURANT_FEATURES.map(([key, label, locked]) => `<label class="feature-toggle ${locked ? 'locked' : ''}"><span>${label}${locked ? '<small>Required</small>' : ''}</span><input type="checkbox" data-feature="${key}" ${locked || selected[key] !== false ? 'checked' : ''} ${locked ? 'disabled' : ''}><i></i></label>`).join('')}</div><p class="sub">Features switched off here are locked for the restaurant owner. Billing, orders, and reports are required.</p></div>`;
  }
  function bindFeaturePicker(root) {
    root.querySelectorAll('[data-feature-set]').forEach(b => b.onclick = () => root.querySelectorAll('[data-feature]').forEach(x => {
      if (!x.disabled) x.checked = b.dataset.featureSet === 'all';
    }));
  }
  function featureSummary(features) {
    return RESTAURANT_FEATURES.filter(([key]) => features?.[key] !== false).map(([, label]) => label).join(' · ');
  }
  function businessTypeLabel(type) {
    return {
      restaurant: 'Restaurant',
      cafe: 'Cafe',
      bakery: 'Bakery',
      cloud_kitchen: 'Cloud kitchen',
      food_truck: 'Food truck',
      catering: 'Catering'
    }[type] || 'Restaurant';
  }
  function pageHead(t, s, b = '') {
    return `<div class="page-head"><div><h1>${t}</h1><p>${s}</p></div>${b}</div>`;
  }
  function met(n, v) {
    return `<div class="metric"><span>${n}</span><strong>${v}</strong></div>`;
  }
  function calcOrderDiscount(cart, subtotal, type, value) {
    if (type === 'bogo') return Math.min(subtotal, cart.reduce((n, x) => n + Math.floor(Number(x.quantity || 1) / 2) * Number(x.price || 0), 0));
    if (type === 'complimentary') return subtotal;
    return Math.min(subtotal, type === 'percent' ? subtotal * Math.min(Math.max(0, Number(value) || 0), 100) / 100 : Math.max(0, Number(value) || 0));
  }
  function consumeStockBatches(inventoryId, quantity) {
    let left = Number(quantity) || 0;
    const allocations = [];
    const batches = (state.stockBatches || []).filter(x => x.inventoryId === inventoryId).sort((a, b) => String(a.receivedDate || a.createdAt || '').localeCompare(String(b.receivedDate || b.createdAt || '')));
    for (const batch of batches) {
      const available = Math.max(0, Number(batch.remainingQuantity ?? batch.quantity) || 0),
        take = Math.min(available, left);
      if (take > 0) {
        batch.remainingQuantity = available - take;
        allocations.push({
          batchId: batch.id,
          quantity: take
        });
        left -= take;
      }
      if (left <= 0.000001) break;
    }
    return allocations;
  }
  function adjustStockBatches(allocations, direction) {
    for (const allocation of allocations || []) {
      const batch = (state.stockBatches || []).find(x => x.id === allocation.batchId);
      if (!batch) continue;
      const current = Number(batch.remainingQuantity ?? batch.quantity) || 0,
        received = Number(batch.quantity) || 0;
      batch.remainingQuantity = Math.max(0, Math.min(received, current + Number(allocation.quantity || 0) * direction));
    }
  }
  function tableChoices() {
    const areas = Array.isArray(state.tableAreas) && state.tableAreas.length ? state.tableAreas : [{
      id: 'main-floor',
      name: 'Main floor',
      count: Number(state.tableCount) || 10
    }];
    return areas.flatMap(a => {
      const fallback = Array.from({
          length: Math.max(0, Math.min(100, Number(a.count) || 0))
        }, (_, i) => ({
          id: String(a.id) + '-table-' + (i + 1),
          name: 'Table ' + (i + 1),
          seats: 4,
          shape: 'square'
        })),
        tables = Array.isArray(a.tables) && a.tables.length ? a.tables : fallback;
      return tables.map((raw, i) => {
        const table = typeof raw === 'string' ? {
            name: raw
          } : raw,
          name = String(table.name || 'Table ' + (i + 1)),
          label = String(a.name || 'Main floor') + ' · ' + name;
        return {
          areaId: a.id,
          tableId: table.id || String(a.id) + '-table-' + (i + 1),
          name,
          seats: Number(table.seats) || 4,
          shape: ['square', 'round', 'rectangle'].includes(table.shape) ? table.shape : 'square',
          label,
          legacyLabel: String(a.name || 'Main floor') === 'Main floor' && /^Table \d+$/.test(name) ? name : '',
          tableData: {
            id: table.id || String(a.id) + '-table-' + (i + 1),
            name,
            seats: Number(table.seats) || 4,
            shape: ['square', 'round', 'rectangle'].includes(table.shape) ? table.shape : 'square'
          }
        };
      });
    });
  }
  function orderItemSummary(o) {
    const grouped = new Map();
    for (const x of o.items || []) {
      const name = String(x.name || 'Item'),
        size = x.size && x.size !== 'regular' ? String(x.size) : '',
        cheese = x.cheese ? ' + cheese' : '',
        key = [name, size, cheese].join('|'),
        entry = grouped.get(key) || {
          name,
          size,
          cheese,
          quantity: 0
        };
      entry.quantity += Number(x.quantity || x.qty || 1);
      grouped.set(key, entry);
    }
    const all = [...grouped.values()],
      label = x => [x.name, x.size, '×' + x.quantity, x.cheese].filter(Boolean).join(' '),
      full = all.map(label).join(', '),
      visible = all.slice(0, 3).map(label).join(' · '),
      extra = all.length > 3 ? ' · +' + (all.length - 3) + ' more' : '';
    return '<span class="order-items-summary" title="' + esc(full) + '">' + esc(visible) + esc(extra) + '</span>';
  }
  function orderRows(list) {
    return list.length ? `<div class="scroll orders-table-scroll"><table><thead><tr><th>ORDER</th><th>TYPE / TABLE</th><th>ITEMS</th><th>TIME</th><th>TOTAL</th><th>PAYMENT</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>${list.map(o => `<tr><td><b>${esc(o.id)}</b>${o.source && o.source !== 'POS' ? '<br><span class="badge online-channel-badge">' + esc(o.source) + '</span>' : ''}${o.externalOrderId ? '<small class="order-external-id">Channel ID: ' + esc(o.externalOrderId) + '</small>' : ''}${o.orderKind === 'advance' ? '<small class="order-external-id">Scheduled: ' + esc(new Date(o.scheduledFor).toLocaleString('en-IN')) + '</small>' : ''}</td><td>${esc(o.type)} ${o.table ? '/ ' + esc(o.table) : ''}</td><td>${orderItemSummary(o)}</td><td>${time(o.createdAt || o.time)}</td><td><b>${money(o.total)}</b></td><td><span class="badge ${o.payment === 'Paid' ? '' : 'pending'}">${esc(o.payment)}</span></td><td><span class="badge ${o.status === 'Ready' ? 'ready' : 'pending'}">${esc(o.status)}</span>${o.source && o.source !== 'POS' ? '<small class="order-external-id">Delivery: ' + esc(o.deliveryStatus || 'Pending') + '</small>' : ''}</td><td><div class="actions">${o.source && o.source !== 'POS' && o.deliveryStatus !== 'Food ready' ? `<button data-online-ready="${o.id}">Food ready</button>` : ''}${o.source && o.source !== 'POS' ? `<button data-delivery-status="${o.id}">Delivery status</button>` : ''}${o.payment !== 'Paid' && featureEnabled('payments') && canManage('payments') ? `<button data-pay="${o.id}">Settle</button>` : ''}${Number(o.amountPaid || (o.payment === 'Paid' ? o.total : 0)) > 0 && featureEnabled('payments') && canManage('payments') ? `<button data-change-payment="${o.id}">Change method</button>` : ''}<button data-print="${o.id}">Bill</button><button data-kot="${o.id}">KOT</button>${canManage('orders') ? `<button data-status="${o.id}">Status</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No orders yet.</div>';
  }
  function isBillSettled(order) {
    return order?.payment === 'Paid' || Number(order?.total || 0) > 0 && Number(order?.amountPaid || 0) >= Number(order.total) - 0.009;
  }
  function paidBillsHistory(list) {
    const sorted = list.slice().sort((a, b) => new Date(b.createdAt || b.time) - new Date(a.createdAt || a.time)),
      desktopRows = sorted.map(o => `<tr><td><b>${esc(o.id)}</b></td><td>${esc(new Date(o.createdAt || o.time).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }))}</td><td>${esc(o.type)}${o.table ? ' / ' + esc(o.table) : ''}</td><td>${esc(o.customer || 'Walk-in')}${o.customerPhone ? '<br>' + esc(o.customerPhone) : ''}</td><td>${orderItemSummary(o)}</td><td><b>${money(o.total)}</b></td><td>${esc(o.paymentMethod || 'Cash')}</td><td><button class="btn soft" data-print="${esc(o.id)}">Print bill</button></td></tr>`).join(''),
      mobileRows = sorted.map(o => {
        const date = esc(new Date(o.createdAt || o.time).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short'
          })),
          type = esc(o.type) + (o.table ? ' / ' + esc(o.table) : '');
        return `<details class="paid-bill-accordion"><summary><span class="paid-bill-summary-main"><b>${esc(o.id)}</b><small>${date} · ${type}</small></span><span class="paid-bill-summary-total"><b>${money(o.total)}</b><small>${esc(o.paymentMethod || 'Cash')}</small></span><span class="paid-bill-chevron" aria-hidden="true">⌄</span></summary><div class="paid-bill-details"><div><small>Customer</small><b>${esc(o.customer || 'Walk-in')}${o.customerPhone ? ' · ' + esc(o.customerPhone) : ''}</b></div><div><small>Items</small>${orderItemSummary(o)}</div><button class="btn soft" data-print="${esc(o.id)}">Print bill</button></div></details>`;
      }).join('');
    return `<article class="panel paid-bill-history"><div class="panel-head"><div><h2>Paid bill history</h2><p>Settled bills stay here for reporting and reprints. Paid orders are cleared from active queues.</p></div><span class="badge ready">${list.length} paid</span></div>${list.length ? `<div class="paid-bills-desktop"><div class="scroll orders-table-scroll"><table><thead><tr><th>BILL</th><th>DATE / TIME</th><th>TYPE / TABLE</th><th>CUSTOMER</th><th>ITEMS</th><th>PAID</th><th>METHOD</th><th>RECEIPT</th></tr></thead><tbody>${desktopRows}</tbody></table></div></div><div class="paid-bills-mobile">${mobileRows}</div>` : '<div class="empty">No paid bills yet.</div>'}</article>`;
  }
  function printBill(id, target) {
    const o = state.orders.find(x => x.id === id);
    if (!o) return;
    const w = target || window.open('', '_blank', 'width=480,height=720');
    if (!w) {
      toast('Allow pop-ups to print this bill.');
      return;
    }
    const paid = Number(o.amountPaid ?? (o.payment === 'Paid' ? o.total : 0)),
      qty = (o.items || []).reduce((n, x) => n + Number(x.quantity || x.qty || 1), 0),
      lines = (o.items || []).map(x => '<tr><td>' + esc(x.name) + (x.size && x.size !== 'regular' ? ' · ' + esc(x.size) : '') + (x.cheese ? ' + cheese' : '') + '</td><td>' + Number(x.quantity || x.qty || 1) + '</td><td>' + money(x.price) + '</td><td>' + money((Number(x.price) || 0) * Number(x.quantity || x.qty || 1)) + '</td></tr>').join(''),
      restaurant = esc(profile.name || 'Restaurant'),
      address = profile.address ? '<div>' + esc(profile.address) + '</div>' : '',
      phone = profile.phone ? '<div>Phone: ' + esc(profile.phone) + '</div>' : '',
      cashier = esc(profile.username || profile.ownerName || 'Restaurant staff'),
      gstin = profile.gstin ? '<div>GSTIN: ' + esc(profile.gstin) + '</div>' : '',
      date = new Date(o.createdAt || o.time).toLocaleString('en-IN'),
      customer = esc(o.customer || 'Walk-in'),
      table = esc(o.type) + (o.table ? ' · ' + esc(o.table) : ''),
      remaining = Math.max(0, Number(o.total || 0) - paid);
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bill ' + esc(o.id) + '</title><style>*{box-sizing:border-box}body{font:12px/1.45 Arial,sans-serif;color:#111;background:#fff;width:80mm;max-width:100%;margin:12px auto;padding:0 3mm}.receipt{text-align:center}.receipt h1{font-size:20px;line-height:1.15;margin:0 0 4px;text-transform:uppercase;overflow-wrap:anywhere}.receipt p{margin:2px 0}.muted{color:#444;font-size:10px}.rule{border:0;border-top:1px dashed #555;margin:10px 0}.meta{display:grid;grid-template-columns:1fr 1fr;gap:3px 8px;text-align:left;font-size:11px}.meta .wide{grid-column:1/-1}table{width:100%;border-collapse:collapse;margin:8px 0}th,td{text-align:left;padding:5px 2px;border-bottom:1px solid #ddd;font-size:10px;vertical-align:top}th{font-size:9px;text-transform:uppercase}th:nth-child(2),td:nth-child(2){text-align:center;width:10%}th:nth-child(3),td:nth-child(3),th:nth-child(4),td:nth-child(4){text-align:right;white-space:nowrap}.totals{display:grid;grid-template-columns:1fr auto;gap:4px 8px}.totals span:nth-child(even){text-align:right}.grand{margin-top:7px;padding-top:7px;border-top:1px solid #222;font-size:16px;font-weight:bold}.payment{margin-top:8px;padding:7px;border:1px solid #aaa;text-align:center;font-weight:bold}.thanks{text-align:center;margin:12px 0 5px}.no-print{text-align:center;margin-top:10px}@media print{body{width:80mm;margin:0 auto;padding:2mm}.no-print{display:none}@page{size:80mm auto;margin:2mm}}</style></head><body><header class="receipt"><h1>' + restaurant + '</h1>' + address + phone + gstin + '<p class="muted">' + (profile.gstin ? 'TAX INVOICE' : 'RESTAURANT BILL') + '</p></header><hr class="rule"><section class="meta"><div>Bill: <b>' + esc(o.id) + '</b></div><div>Date: ' + esc(date) + '</div><div>Cashier: ' + cashier + '</div><div class="wide">Service: ' + table + '</div><div>Customer: ' + customer + '</div><div>Guests: ' + (Number(o.guestCount) || 1) + '</div>' + (o.customerPhone ? '<div class="wide">Phone: ' + esc(o.customerPhone) + '</div>' : '') + (o.notes ? '<div class="wide">Note: ' + esc(o.notes) + '</div>' : '') + '</section><hr class="rule"><table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>' + lines + '</tbody></table><hr class="rule"><div class="totals"><span>Total quantity</span><span>' + qty + '</span>' + (o.subtotal != null ? '<span>Subtotal</span><span>' + money(o.subtotal) + '</span>' : '') + (o.discount ? '<span>Discount</span><span>−' + money(o.discount) + '</span>' : '') + (o.taxAmount ? '<span>' + esc(profile.taxLabel || 'GST') + ' (' + (Number(o.taxRate) || 0) + '%)</span><span>' + money(o.taxAmount) + '</span>' : '') + '<span class="grand">Grand total</span><span class="grand">' + money(o.total) + '</span></div><div class="payment">' + (o.payment === 'Paid' ? 'PAID' : 'PAYMENT: ' + esc(o.payment || 'Pending')) + ' · ' + esc(o.paymentMethod || 'Cash') + '<br>Received ' + money(paid) + ' · Balance ' + money(remaining) + '</div><p class="thanks">Thank you for dining with us!</p><p class="muted" style="text-align:center">Please visit again</p><div class="no-print"><button onclick="window.print()">Print bill</button></div></body></html>');
    w.document.close();
  }
  function printKOT(id, target) {
    const o = state.orders.find(x => x.id === id);
    if (!o) return;
    const w = target || window.open('', '_blank', 'width=420,height=640');
    if (!w) {
      toast('Allow pop-ups to print the kitchen ticket.');
      return;
    }
    const lines = (o.items || []).map(x => `<tr><td><b>${x.quantity || x.qty || 1} ×</b> ${esc(x.name)}${x.size && x.size !== 'regular' ? ' · ' + esc(x.size) : ''}${x.cheese ? ' + cheese' : ''}</td></tr>`).join('');
    w.document.write(`<!doctype html><html><head><title>KOT ${esc(o.id)}</title><style>body{font:16px Arial,sans-serif;color:#111;max-width:340px;margin:20px auto}h1,p{text-align:center;margin:6px}h1{font-size:20px}hr{border:0;border-top:1px dashed #555;margin:14px 0}table{width:100%;border-collapse:collapse}td{padding:10px 4px;border-bottom:1px dashed #aaa;font-size:18px}.meta{font-size:13px;text-align:left}</style></head><body><h1>${esc(profile.name || 'Restaurant')}</h1><p><b>KITCHEN ORDER TICKET</b></p><hr><p class="meta">Order: ${esc(o.id)}<br>${o.source && o.source !== 'POS' ? 'Channel: ' + esc(o.source) + '<br>' : ''}${o.externalOrderId ? 'Channel ID: ' + esc(o.externalOrderId) + '<br>' : ''}Service: ${esc(o.type)} ${o.table ? '· ' + esc(o.table) : ''}<br>Time: ${esc(new Date(o.createdAt || o.time).toLocaleString('en-IN'))}<br>Customer: ${esc(o.customer || 'Walk-in')}<br>Guests: ${Number(o.guestCount) || 1}${o.notes ? '<br>Note: ' + esc(o.notes) : ''}</p><hr><table>${lines}</table><hr><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }
  function loyaltyPhoneKey(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  }
  function findLoyaltyCustomer(phone) {
    const key = loyaltyPhoneKey(phone);
    return key.length >= 10 ? (state.customerLoyalty || []).find(x => loyaltyPhoneKey(x.phone) === key) : null;
  }
  function ensureLoyaltyCustomer(order) {
    const key = loyaltyPhoneKey(order.customerPhone);
    if (key.length < 10) return null;
    state.customerLoyalty = state.customerLoyalty || [];
    let record = findLoyaltyCustomer(order.customerPhone);
    if (!record) {
      record = {
        name: order.customer || 'Customer',
        phone: order.customerPhone,
        points: 0,
        pointsEarned: 0,
        pointsRedeemed: 0
      };
      state.customerLoyalty.push(record);
    } else {
      record.name = order.customer && order.customer !== 'Walk-in' ? order.customer : record.name;
      record.phone = order.customerPhone;
      record.points = Number(record.points) || 0;
    }
    return record;
  }
  function awardPaidLoyalty(order) {
    if (!order?.loyaltyRequested) return 0;
    const record = ensureLoyaltyCustomer(order);
    if (!record) return 0;
    const paid = Math.max(0, Number(order.amountPaid) || 0),
      credited = Math.max(0, Number(order.loyaltyCreditedAmount) || 0),
      points = Math.max(0, Math.floor(paid / 100) - Math.floor(credited / 100));
    order.loyaltyCreditedAmount = Math.max(credited, paid);
    if (points) {
      record.points = Number(record.points || 0) + points;
      record.pointsEarned = Number(record.pointsEarned || 0) + points;
      record.lastUpdatedAt = new Date().toISOString();
    }
    return points;
  }
  function normalizeTableLabel(value) {
    return String(value || '').normalize('NFKC').toLowerCase().replace(/[·•]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function sameTableLabel(a, b) {
    const x = normalizeTableLabel(a),
      y = normalizeTableLabel(b);
    if (!x || !y) return false;
    if (x === y) return true;
    const legacy = /^table (.+)$/.exec(x),
      main = /^main floor table (.+)$/.exec(y);
    if (legacy && main && legacy[1] === main[1]) return true;
    const legacyReverse = /^table (.+)$/.exec(y),
      mainReverse = /^main floor table (.+)$/.exec(x);
    return Boolean(legacyReverse && mainReverse && legacyReverse[1] === mainReverse[1]);
  }
  function findOpenTableOrder(table, orders = state.orders || []) {
    return orders.find(o => o.type === 'Dine-in' && o.payment !== 'Paid' && o.status !== 'Cancelled' && o.orderKind !== 'advance' && sameTableLabel(o.table, table)) || null;
  }
  function settleOrder(order) {
    const due = Math.max(0, Number(order.total || 0) - Number(order.amountPaid || 0));
    if (due <= 0) {
      order.payment = 'Paid';
      return;
    }
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal settlement-modal" id="settle-form"><div class="modal-head"><div><h2>Settle bill</h2><p class="sub">Record a full or partial payment.</p></div><button type="button" class="close">×</button></div><div class="metric"><span>Balance due</span><strong>${money(due)}</strong></div><div class="form-grid"><label class="field" id="single-amount-field">Amount received (₹)<input id="settle-amount" type="number" min="0.01" step="0.01" value="${due}" required></label><label class="field">Payment method<select id="settle-method"><option>Cash</option><option>UPI</option></select></label></div><div class="form-grid split-payment-fields" hidden><label class="field">Cash (₹)<input data-settle-split="Cash" type="number" min="0" step="0.01" value="0"></label><label class="field">UPI / online (₹)<input data-settle-split="UPI" type="number" min="0" step="0.01" value="0"></label></div><p class="sub" id="settle-summary"></p><div class="error" id="settle-error" role="alert"></div><div class="modal-actions"><button type="button" class="btn soft close">Close</button><button class="btn primary">Record payment</button></div></form>`;
    document.body.append(bg);
    const amount = bg.querySelector('#settle-amount'),
      methodSelect = bg.querySelector('#settle-method'),
      summary = bg.querySelector('#settle-summary'),
      update = () => {
        const split = methodSelect.value === 'Split (Cash + UPI)';
        bg.querySelector('#single-amount-field').hidden = split;
        bg.querySelector('.split-payment-fields').hidden = !split;
        const received = split ? [...bg.querySelectorAll('[data-settle-split]')].reduce((n, x) => n + Math.max(0, Number(x.value) || 0), 0) : Math.max(0, Number(amount.value) || 0),
          balance = Math.max(0, due - received),
          change = Math.max(0, received - due);
        const tenderSummary = split ? [...bg.querySelectorAll('[data-settle-split]')].map(x => x.dataset.settleSplit + ' ' + money(Math.max(0, Number(x.value) || 0))).join(' + ') + ' · ' : '';
        summary.textContent = tenderSummary + (change ? 'Change to return: ' + money(change) : 'Remaining after payment: ' + money(balance));
      };
    amount.oninput = update;
    methodSelect.onchange = update;
    bg.querySelectorAll('[data-settle-split]').forEach(x => x.oninput = update);
    update();
    bg.querySelectorAll('.close').forEach(b => b.onclick = () => bg.remove());
    bg.onclick = e => {
      if (e.target === bg) bg.remove();
    };
    bg.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const method = methodSelect.value,
        error = bg.querySelector('#settle-error'),
        split = method === 'Split (Cash + UPI)',
        tenders = split ? [...bg.querySelectorAll('[data-settle-split]')].map(x => ({
          method: x.dataset.settleSplit,
          amount: Math.round((Number(x.value) || 0) * 100) / 100
        })).filter(x => x.amount > 0) : [{
          method,
          amount: Math.round((Number(amount.value) || 0) * 100) / 100
        }],
        received = tenders.reduce((n, x) => n + x.amount, 0);
      if (received <= 0) {
        error.textContent = 'Enter an amount greater than zero.';
        return;
      }
      const nonCashTotal = tenders.filter(x => x.method !== 'Cash').reduce((n, x) => n + x.amount, 0);
      if (nonCashTotal > due) {
        error.textContent = 'Non-cash payments cannot exceed the balance due.';
        return;
      }
      tenders.sort((a, b) => Number(a.method === 'Cash') - Number(b.method === 'Cash'));
      let remainingDue = due,
        totalChange = 0;
      order.paymentParts = order.paymentParts || [];
      for (const tender of tenders) {
        const applied = Math.min(tender.amount, remainingDue),
          change = tender.method === 'Cash' ? Math.max(0, tender.amount - applied) : 0;
        remainingDue -= applied;
        totalChange += change;
        order.paymentParts.push({
          amount: applied,
          method: tender.method,
          change,
          createdAt: new Date().toISOString()
        });
      }
      const applied = Math.min(received, due),
        change = totalChange;
      order.amountPaid = Math.min(Number(order.total || 0), Number(order.amountPaid || 0) + applied);
      const balance = Math.max(0, Number(order.total || 0) - order.amountPaid);
      order.payment = balance <= 0.01 ? 'Paid' : 'Partial';
      order.change = change;
      const methods = [...new Set(order.paymentParts.map(x => x.method))];
      order.paymentMethod = methods.length > 1 ? 'Split' : methods[0];
      const loyaltyBefore = JSON.stringify(state.customerLoyalty || []),
        creditedBefore = order.loyaltyCreditedAmount;
      awardPaidLoyalty(order);
      if (await persist()) {
        bg.remove();
        draw();
        toast(balance ? 'Partial payment recorded · ' + money(balance) + ' due' : change ? 'Paid · return ' + money(change) + ' · moved to Reports' : 'Bill settled · moved to Reports');
      } else {
        state.customerLoyalty = JSON.parse(loyaltyBefore);
        if (creditedBefore === undefined) delete order.loyaltyCreditedAmount;else order.loyaltyCreditedAmount = creditedBefore;
      }
    };
  }
  async function changeOrderPaymentMethod(order) {
    const savedParts = Array.isArray(order.paymentParts) ? order.paymentParts : [];
    if (order.paymentMethod === 'Split' && !savedParts.length) {
      toast('This older split bill has no tender details to edit.');
      return;
    }
    const parts = savedParts.length ? savedParts.map(x => ({
        ...x
      })) : [{
        amount: Number(order.amountPaid ?? order.total) || 0,
        method: order.paymentMethod || 'Cash',
        createdAt: order.createdAt
      }],
      methods = ['Cash', 'UPI'],
      bg = document.createElement('div');
    if (!parts.length || parts.some(x => !Number(x.amount))) {
      toast('This bill has no recorded payment amount to edit.');
      return;
    }
    bg.className = 'modal-bg';
    bg.innerHTML = '<form class="modal" id="payment-method-form"><div class="modal-head"><div><h2>Change payment method</h2><p class="sub">Bill ' + esc(order.id) + ' · amounts will stay the same.</p></div><button type="button" class="close" aria-label="Close">×</button></div><div class="form-grid">' + parts.map((part, i) => {
      const current = String(part.method || order.paymentMethod || 'Cash');
      return '<label class="field">Payment ' + (parts.length > 1 ? i + 1 : '') + ' · ' + money(part.amount) + '<select data-method-index="' + i + '">' + [...methods, ...(!methods.includes(current) ? [current] : [])].map(method => '<option value="' + esc(method) + '" ' + (method === current ? 'selected' : '') + '>' + esc(method) + (method === 'Card' ? ' (existing)' : '') + '</option>').join('') + '</select></label>';
    }).join('') + '</div><p class="sub">Use this when a customer’s recorded tender needs correcting. This changes the POS record only; it does not reverse or move money.</p><div class="error" id="payment-method-error" role="alert"></div><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Save method</button></div></form>';
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(x => x.onclick = () => bg.remove());
    bg.onclick = e => {
      if (e.target === bg) bg.remove();
    };
    bg.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const nextParts = [...bg.querySelectorAll('[data-method-index]')].map((field, i) => ({
          ...parts[i],
          method: field.value
        })),
        newMethods = [...new Set(nextParts.map(x => x.method))],
        nextMethod = newMethods.length > 1 ? 'Split' : newMethods[0],
        previous = order.paymentMethod || 'Unknown';
      if (previous === nextMethod && nextParts.every((x, i) => x.method === parts[i].method)) {
        bg.remove();
        return;
      }
      order.paymentMethodHistory = Array.isArray(order.paymentMethodHistory) ? order.paymentMethodHistory : [];
      const historyLength = order.paymentMethodHistory.length;
      order.paymentMethodHistory.push({
        from: previous,
        to: nextMethod,
        changedAt: new Date().toISOString(),
        changedBy: profile.username || 'Restaurant admin'
      });
      order.paymentParts = nextParts;
      order.paymentMethod = nextMethod;
      if (await persist()) {
        bg.remove();
        draw();
        toast('Payment method updated.');
      } else {
        order.paymentParts = parts;
        order.paymentMethod = previous;
        order.paymentMethodHistory.length = historyLength;
      }
    };
  }
  function editStaffAccess(staff) {
    const options = [['billing', 'Billing & POS'], ['orders', 'Order management'], ['payments', 'Payments'], ['menu', 'Menu management'], ['inventory', 'Inventory management'], ['purchases', 'Suppliers & purchases'], ['expenses', 'Expense tracking'], ['reports', 'Sales reports']].filter(([k]) => ['billing', 'orders', 'reports'].includes(k) || featureEnabled(k));
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal" id="staff-access-form"><div class="modal-head"><div><h2>Edit staff access</h2><p class="sub">${esc(staff.name)} · ${esc(staff.username)}</p></div><button type="button" class="close">×</button></div><fieldset class="permission-choices"><legend>Permissions</legend>${options.map(([key, label]) => `<label><input type="checkbox" value="${key}" ${staff.permissions?.includes(key) ? 'checked' : ''}> ${label}</label>`).join('')}</fieldset><div class="error" id="staff-error" role="alert"></div><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Save access</button></div></form>`;
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(b => b.onclick = () => bg.remove());
    bg.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const permissions = [...bg.querySelectorAll('input:checked')].map(x => x.value);
      if (!permissions.length) {
        bg.querySelector('#staff-error').textContent = 'Choose at least one permission.';
        return;
      }
      try {
        await req('/staff/' + encodeURIComponent(staff.id), {
          method: 'PATCH',
          body: JSON.stringify({
            permissions,
            active: staff.active !== false
          })
        });
        state.staff = await req('/staff');
        bg.remove();
        draw();
        toast('Staff access updated');
      } catch (x) {
        bg.querySelector('#staff-error').textContent = x.message;
      }
    };
  }
  /* Day totals (same rules as backend/lib/dailySummary.js and mobile/src/pos/daySummary.ts).
     Old finished orders leave the server each night after the backup email; only one total per day stays in
     state.dailySummaries. state.archivedBefore is the first day that still has full orders. */
  function summarizeDay(day, list) {
    const blank = () => ({ orders: 0, amount: 0 });
    const s = { date: day, dinein: blank(), takeaway: blank(), delivery: blank(), total: blank(), paid: blank(), notPaid: blank(), cancelled: blank(), payments: {}, items: {} };
    for (const o of list) {
      const amount = Number(o.total || 0) || 0;
      if (o.posStatus === 'cancelled' || o.status === 'Cancelled') {
        s.cancelled.orders++;
        s.cancelled.amount += amount;
        continue;
      }
      const t = String(o.type || '').toLowerCase();
      const k = t.includes('dine') ? 'dinein' : t.includes('deliv') ? 'delivery' : 'takeaway';
      s[k].orders++;
      s[k].amount += amount;
      s.total.orders++;
      s.total.amount += amount;
      if (o.paid || isBillSettled(o)) {
        s.paid.orders++;
        s.paid.amount += amount;
      } else {
        s.notPaid.orders++;
        s.notPaid.amount += Math.max(0, amount - Number(o.amountPaid || 0));
      }
    }
    return s;
  }
  function reportDayTotals(orders, from, to) {
    const cut = String(state.archivedBefore || '');
    const all = state.dailySummaries && typeof state.dailySummaries === 'object' ? state.dailySummaries : {};
    const isOld = o => {
      const d = localDateInput(o.createdAt || o.time);
      return Boolean(cut && d && d < cut);
    };
    // orders of a summarized day are already inside its total, so they are not counted again
    const recent = orders.filter(o => !isOld(o));
    const stored = Object.keys(all).filter(d => d >= from && d <= to && (!cut || d < cut)).sort().map(d => all[d]).filter(Boolean);
    const byDay = new Map();
    for (const o of recent) {
      const d = localDateInput(o.createdAt || o.time);
      if (!d || d < from || d > to) continue;
      if (!byDay.has(d)) byDay.set(d, []);
      byDay.get(d).push(o);
    }
    const days = [...stored, ...[...byDay.entries()].map(([d, list]) => summarizeDay(d, list))].sort((a, b) => a.date < b.date ? 1 : -1);
    const sum = f => stored.reduce((n, d) => n + (Number(f(d)) || 0), 0);
    return {
      recent,
      stored,
      days,
      extra: {
        orders: sum(d => d.total?.orders),
        paid: sum(d => d.paid?.orders),
        gross: sum(d => d.total?.amount),
        paidSales: sum(d => d.paid?.amount),
        received: sum(d => Object.values(d.payments || {}).reduce((n, v) => n + Number(v || 0), 0)),
        due: sum(d => d.notPaid?.amount)
      }
    };
  }
  function renderSalesReport(c, allOrders) {
    const now = new Date();
    // Opens on today's sale (same as the app); pick a preset or From–To for earlier days.
    reportFrom = reportFrom || localDateInput(now);
    reportTo = reportTo || localDateInput(now);
    const dayTotals = reportDayTotals(allOrders, reportFrom, reportTo);
    const orders = dayTotals.recent;
    const rangeOrders = orders.filter(o => inDateRange(o.createdAt || o.time, reportFrom, reportTo));
    const active = rangeOrders.filter(o => o.status !== 'Cancelled');
    const paid = active.filter(isBillSettled);
    const totalBills = active.reduce((n, o) => n + Number(o.total || 0), 0);
    const paidSales = paid.reduce((n, o) => n + Number(o.total || 0), 0);
    const received = active.reduce((n, o) => n + Math.max(0, Number(o.amountPaid ?? (isBillSettled(o) ? o.total : 0)) || 0), 0);
    const due = active.reduce((n, o) => n + Math.max(0, Number(o.total || 0) - Number(o.amountPaid ?? (isBillSettled(o) ? o.total : 0))), 0);
    const periodExpenses = (state.expenses || []).filter(x => {
      const date = String(x.date || '').slice(0, 10) || localDateInput(x.createdAt);
      return date && date >= reportFrom && date <= reportTo;
    });
    const expenseTotal = periodExpenses.reduce((n, x) => n + Number(x.amount || 0), 0);
    const costsComplete = paid.every(o => o.recipeCostComplete);
    const estimatedProfit = costsComplete ? paid.reduce((n, o) => n + Number(o.subtotal ?? o.total) - Number(o.discount || 0) - Number(o.costOfGoods || 0), 0) - expenseTotal : null;
    const items = new Map();
    const payments = new Map();
    for (const order of active) {
      for (const item of order.items || []) {
        const name = String(item.name || 'Item');
        const entry = items.get(name) || {
          quantity: 0
        };
        entry.quantity += Number(item.quantity || item.qty || 1);
        items.set(name, entry);
      }
      const parts = Array.isArray(order.paymentParts) && order.paymentParts.length ? order.paymentParts : Number(order.amountPaid || 0) > 0 || isBillSettled(order) ? [{
        amount: Number(order.amountPaid ?? order.total) || 0,
        method: order.paymentMethod || 'Cash'
      }] : [];
      for (const part of parts) {
        const method = part.method || order.paymentMethod || 'Cash';
        payments.set(method, (payments.get(method) || 0) + Number(part.amount || 0));
      }
    }
    for (const d of dayTotals.stored) {
      for (const [name, qty] of Object.entries(d.items || {})) {
        const entry = items.get(name) || { quantity: 0 };
        entry.quantity += Number(qty || 0);
        items.set(name, entry);
      }
      for (const [method, amount] of Object.entries(d.payments || {})) payments.set(method, (payments.get(method) || 0) + Number(amount || 0));
    }
    const ex = dayTotals.extra;
    const top = [...items.entries()].sort((a, b) => b[1].quantity - a[1].quantity).slice(0, 8);
    const expenseByCategory = new Map();
    for (const expense of periodExpenses) {
      const category = expense.category || 'Other';
      expenseByCategory.set(category, (expenseByCategory.get(category) || 0) + Number(expense.amount || 0));
    }
    const day = n => localDateInput(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
    const presets = [
      ['today', 'Today', day(0), day(0)],
      ['yesterday', 'Yesterday', day(1), day(1)],
      ['week', 'Last 7 days', day(6), day(0)],
      ['month', 'This month', localDateInput(new Date(now.getFullYear(), now.getMonth(), 1)), day(0)]
    ];
    const activePreset = (presets.find(p => p[2] === reportFrom && p[3] === reportTo) || [])[0] || 'custom';
    const isToday = activePreset === 'today';
    const rangeLabel = activePreset === 'custom' ? `${reportFrom} to ${reportTo}` : presets.find(p => p[0] === activePreset)[1];
    const unpaidCount = active.filter(o => !isBillSettled(o)).length + dayTotals.stored.reduce((n, d) => n + Number(d.notPaid?.orders || 0), 0);
    const orderCount = active.length + ex.orders,
      paidCount = paid.length + ex.paid,
      allPaidSales = paidSales + ex.paidSales,
      allReceived = received + ex.received,
      allDue = due + ex.due,
      allBills = totalBills + ex.gross;
    const chip = (on, attrs, label) => `<button type="button" class="btn ${on ? 'primary' : 'soft'}" ${attrs} style="padding:7px 14px">${label}</button>`;
    const sections = [
      ['days', 'Day by day'],
      ['top', 'Top selling'],
      ['payments', 'Payments'],
      ['expenses', 'Expenses'],
      ['bills', 'Bill history']
    ];
    c.innerHTML = pageHead('Sales reports', isToday ? "Today's sale. Pick another range to see earlier days." : `Showing ${rangeLabel}.`) + `<div class="panel" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
        ${presets.map(([key, label]) => chip(activePreset === key, `data-report-preset="${key}"`, label)).join('')}
        ${chip(activePreset === 'custom', 'data-report-preset="custom"', 'From – To')}
      </div>
      <form class="panel report-range-form" id="report-range-form">
      <div class="report-filter-row">
        <div class="report-filter-dates">
          <label class="field">From<input id="report-from" type="date" value="${reportFrom}" required></label>
          <label class="field">To<input id="report-to" type="date" value="${reportTo}" required></label>
        </div>
        <div class="report-filter-actions">
          <button class="btn soft" type="submit">Show</button>
          <button class="btn primary" type="button" id="export-report">Export to Excel</button>
        </div>
      </div>
      <div class="error report-range-error" id="report-range-error" role="alert"></div>
    </form>
    <article class="panel" style="background:var(--brand, #d92e2e);color:#fff;border:0">
      <div style="font-size:12px;font-weight:800;letter-spacing:.08em;opacity:.85">${isToday ? "TODAY'S SALE" : `SALE · ${esc(rangeLabel).toUpperCase()}`}</div>
      <div style="font-size:34px;font-weight:900;margin:4px 0">${money(allPaidSales)}</div>
      <div style="font-size:13px;opacity:.9">${paidCount} paid ${paidCount === 1 ? 'bill' : 'bills'}${unpaidCount ? ` · ${unpaidCount} not paid (${money(allDue)})` : ''}</div>
    </article>
    <div class="metrics">
      ${met('Orders', orderCount)}${met('Paid bills', paidCount)}${met('Received', money(allReceived))}${met('Not paid', money(allDue))}
    </div>
    <div class="panel" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
      <span style="font-weight:700;color:var(--muted);margin-right:4px">More:</span>
      ${sections.map(([key, label]) => chip(reportSections.has(key), `data-report-section="${key}"`, `${reportSections.has(key) ? '▾' : '▸'} ${label}`)).join('')}
    </div>
    ${reportSections.has('days') ? `<article class="panel"><div class="panel-head"><div><h2>Day by day</h2><p>Dine-in, takeaway and delivery totals for each day</p></div></div>
      ${dayTotals.days.length ? `<div style="overflow-x:auto"><table class="table"><thead><tr><th>Date</th><th>Dine-in</th><th>Takeaway</th><th>Delivery</th><th>Total</th><th>Not paid</th></tr></thead><tbody>${dayTotals.days.map(d => `<tr><td><b>${esc(d.date)}</b>${dayTotals.stored.includes(d) ? '<br><small style="color:var(--muted)">day total only</small>' : ''}</td><td>${money(d.dinein.amount)}<br><small style="color:var(--muted)">${d.dinein.orders} ${d.dinein.orders === 1 ? 'order' : 'orders'}</small></td><td>${money(d.takeaway.amount)}<br><small style="color:var(--muted)">${d.takeaway.orders} ${d.takeaway.orders === 1 ? 'order' : 'orders'}</small></td><td>${money(d.delivery.amount)}<br><small style="color:var(--muted)">${d.delivery.orders} ${d.delivery.orders === 1 ? 'order' : 'orders'}</small></td><td><b>${money(d.total.amount)}</b><br><small style="color:var(--muted)">${d.total.orders} ${d.total.orders === 1 ? 'order' : 'orders'}</small></td><td>${d.notPaid.amount > 0 ? money(d.notPaid.amount) : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No orders in this date range.</div>'}
      ${dayTotals.stored.length ? '<p class="sub">Days marked “day total only” are older than 30 days. Their full bills are in the daily backup emails.</p>' : ''}
    </article>` : ''}
    ${reportSections.has('top') ? `<article class="panel"><div class="panel-head"><div><h2>Top selling</h2><p>Quantities in the selected dates</p></div></div>
      ${top.length ? top.map(([name, entry]) => `<div class="bill-line"><span>${esc(name)}</span><b>${entry.quantity} sold</b></div>`).join('') : '<div class="empty">No orders in this date range.</div>'}
    </article>` : ''}
    ${reportSections.has('payments') ? `<article class="panel"><div class="panel-head"><div><h2>Payments</h2><p>Received by method · selected dates</p></div></div>
      ${[...payments.entries()].sort((a, b) => b[1] - a[1]).map(([method, total]) => `<div class="bill-line"><span>${esc(method)}</span><b>${money(total)}</b></div>`).join('') || '<div class="empty">No payments recorded in this date range.</div>'}
      <div class="bill-line"><span>Bill total</span><b>${money(allBills)}</b></div><div class="bill-line"><span>Recorded expenses</span><b>${money(expenseTotal)}</b></div>
      <div class="bill-line"><span>Estimated profit</span><b>${estimatedProfit === null ? `<small style="color: var(--muted); font-weight: normal">Add recipe costs in <a href="javascript:void(0)" class="link-button" onclick="ctx.navigate('menu')">Menu →</a></small>` : money(estimatedProfit)}</b></div>
      <p class="sub">Profit estimate = settled sales before GST − recipe costs − recorded expenses.</p>
    </article>` : ''}
    ${reportSections.has('expenses') ? `<article class="panel report-expense-breakdown"><div class="panel-head"><div><h2>Expenses by category</h2><p>${periodExpenses.length} expense records in the selected range</p></div></div>
      ${[...expenseByCategory.entries()].map(([category, total]) => `<div class="bill-line"><span>${esc(category)}</span><b>${money(total)}</b></div>`).join('') || '<div class="empty">No expenses recorded for these dates.</div>'}
    </article>` : ''}
    ${reportSections.has('bills') ? paidBillsHistory(paid) : ''}`;
  }
  function renderRestaurant() {
    const c = document.getElementById('content');
    if (!c) return;
    if (['orders', 'menu', 'inventory', 'payments', 'reports', 'suppliers', 'purchases', 'expenses', 'staff'].includes(page) && !featureEnabled(page) || page === 'tables' && (!featureEnabled('tableService') || role === 'restaurant_staff')) {
      page = 'dashboard';
      return renderRestaurant();
    }
    const orders = state.orders || [],
      menu = state.menu || [],
      stock = state.inventory || [],
      today = orders.filter(o => new Date(o.createdAt || o.time).toDateString() === new Date().toDateString()),
      sales = today.filter(o => o.payment === 'Paid').reduce((a, o) => a + o.total, 0),
      pending = orders.reduce((a, o) => a + (isBillSettled(o) ? 0 : Math.max(0, Number(o.total || 0) - Number(o.amountPaid || 0))), 0),
      metHtml = (a, b) => met(a, b);
    if (page === 'reports') {
      renderSalesReport(c, orders);
    } else if (page === 'dashboard') c.innerHTML = pageHead('Restaurant overview', 'Manage today’s service, orders, and bills.', featureEnabled('billing') && canManage('billing') ? `<button class="btn primary" data-modal="order">＋ New order</button>` : '') + `<div class="metrics">${metHtml("Today's paid sales", money(sales))}${metHtml('Orders today', today.length)}${metHtml('Unpaid bills', money(pending))}${metHtml('Low stock items', featureEnabled('inventory') ? stock.filter(x => x.quantity <= x.reorderLevel).length : 'Off')}</div><div class="grid"><article class="panel"><div class="panel-head"><div><h2>Recent orders</h2><p>Dine-in, takeaway, and delivery</p></div><button class="btn soft" data-page="orders">All orders</button></div>${orderRows(orders.filter(o => !isBillSettled(o) && o.status !== 'Cancelled').slice(0, 8))}</article>${featureEnabled('inventory') ? `<article class="panel"><div class="panel-head"><div><h2>Stock alerts</h2><p>At or below reorder point</p></div><button class="btn soft" data-modal="inventory">＋ Add stock</button></div>${stock.filter(x => x.quantity <= x.reorderLevel).map(x => `<p>${esc(x.name)}　<span class="badge low">${x.quantity} ${esc(x.unit)} left</span></p>`).join('') || '<div class="empty">All stock levels look good.</div>'}</article>` : ''}</div>`;else if (page === 'tables') {
      const areas = Array.isArray(state.tableAreas) && state.tableAreas.length ? state.tableAreas : [{
          id: 'main-floor',
          name: 'Main floor',
          count: Number(state.tableCount) || 10
        }],
        choices = tableChoices(),
        totalTables = choices.length,
        active = o => o.type === 'Dine-in' && o.payment !== 'Paid' && Number(o.amountPaid ?? 0) < Number(o.total || 0) - 0.009 && !['Cancelled', 'Delivered', 'Served'].includes(o.status),
        openOrder = choice => orders.find(o => active(o) && (o.table === choice.label || choice.legacyLabel && o.table === choice.legacyLabel)),
        runningTables = choices.filter(choice => openOrder(choice)).length,
        reservedTables = choices.filter(choice => !openOrder(choice) && (state.reservations || []).some(r => r.status !== 'Cancelled' && r.tableLabel === choice.label && r.date === new Date().toISOString().slice(0, 10) && r.time >= new Date().toTimeString().slice(0, 5))).length,
        upcomingReservations = (state.reservations || []).filter(r => r.status !== 'Cancelled' && new Date(String(r.date || '') + 'T' + String(r.time || '00:00')) >= new Date());
      c.innerHTML = pageHead('Table management', 'Set up your dining room, check which tables are running, and open their orders.', '<div class="page-actions"><button class="btn soft" data-modal="reservation">＋ Reservation</button><button class="btn primary" data-modal="order">＋ New order</button></div>') + '<article class="panel table-setup"><div class="panel-head"><div><h2>Dining room setup</h2><p>' + totalTables + ' tables · ' + (totalTables - runningTables - reservedTables) + ' available · ' + runningTables + ' running · ' + reservedTables + ' reserved. Add another section only for a patio or separate seating zone.</p></div></div><form id="area-create-form" class="area-create-form"><label class="field">Optional seating section<input id="new-area-name" placeholder="e.g. Patio or Family seating" required maxlength="40"></label><label class="field">Number of tables<input id="new-area-count" type="number" min="1" max="100" value="5" required></label><button class="btn primary">＋ Add seating section</button></form></article>' + '<div class="table-status-legend"><span><i class="status-dot available"></i>Available</span><span><i class="status-dot running"></i>Running</span><span><i class="status-dot reserved"></i>Reserved</span></div>' + areas.map(area => {
        const count = Math.max(1, Number(area.count) || 1),
          areaChoices = choices.filter(x => x.areaId === area.id);
        return '<section class="area-section"><article class="panel area-head"><div><h2>' + esc(area.name === 'Main floor' ? 'Dining area' : area.name) + '</h2><p>' + count + ' tables · ' + areaChoices.filter(x => openOrder(x)).length + ' running</p></div><div class="area-table-actions"><form class="area-count-form" data-area-form="' + esc(area.id) + '"><label class="field">Table count<input type="number" data-area-count min="1" max="100" value="' + count + '" required></label><button class="btn soft">Save</button></form></div></article><form class="area-add-table-form" data-area-add-form="' + esc(area.id) + '"><label class="field">Table name<input name="tableName" placeholder="e.g. Table 1 or Window seat" required maxlength="32"></label><label class="field">Seats<input name="seats" type="number" min="1" max="50" value="4" required></label><label class="field">Shape<select name="shape"><option value="square">Square</option><option value="round">Round</option><option value="rectangle">Rectangle</option></select></label><button class="btn primary">＋ Create table</button></form><div class="table-grid">' + areaChoices.map(choice => {
          const order = openOrder(choice),
            reservation = !order ? (state.reservations || []).find(r => r.status !== 'Cancelled' && r.tableLabel === choice.label && r.date === new Date().toISOString().slice(0, 10) && r.time >= new Date().toTimeString().slice(0, 5)) : null;
          return '<article class="panel table-card ' + (order ? 'table-occupied' : reservation ? 'table-reserved' : 'table-available') + '"><span class="table-icon table-shape-' + esc(choice.shape) + '">' + (choice.shape === 'round' ? '◉' : choice.shape === 'rectangle' ? '▭' : '▦') + '</span><div><h3>' + esc(choice.name) + '</h3><small class="table-area-label">' + esc(area.name === 'Main floor' ? 'Dining area' : area.name) + ' · ' + esc(String(choice.seats)) + ' seats</small><span class="badge ' + (order || reservation ? 'pending' : 'ready') + '">' + (order ? 'Running' : reservation ? 'Reserved' : 'Available') + '</span></div>' + (order ? '<p>Order ' + esc(order.id) + ' · ' + esc(order.status) + '</p><b>' + money(Math.max(0, Number(order.total || 0) - Number(order.amountPaid || 0))) + ' due</b>' : reservation ? '<p>' + esc(reservation.customer) + ' · ' + esc(reservation.time) + '</p>' : '<p>Ready for dine-in service</p>') + '<button class="btn soft table-action" data-table-start="' + esc(choice.label) + '">' + (order ? 'Add items' : 'Start order') + '</button>' + (order ? '<button class="btn primary table-action" data-pay="' + esc(order.id) + '">Settle bill</button>' : '') + '</article>';
        }).join('') + '</div></section>';
      }).join('') + (upcomingReservations.length ? '<article class="panel reservation-list"><div class="panel-head"><div><h2>Upcoming reservations</h2><p>Restaurant bookings by table and time</p></div></div><div class="reservation-grid">' + upcomingReservations.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(r => '<div class="reservation-row"><div><b>' + esc(r.customer) + '</b><small>' + esc(r.phone || 'No phone') + ' · ' + esc(r.tableLabel) + '</small></div><span>' + esc(new Date(r.date + 'T' + r.time).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      })) + ' · ' + esc(String(r.guests)) + ' guests</span><button class="btn soft" data-cancel-reservation="' + esc(r.id) + '">Cancel</button></div>').join('') + '</div></article>' : '');
    } else if (page === 'customers') {
      const customerMap = new Map();
      for (const o of orders) {
        const phone = String(o.customerPhone || '').replace(/\D/g, ''),
          name = String(o.customer || '').trim(),
          key = phone || name.toLowerCase();
        if (!key || name === 'Walk-in') continue;
        const x = customerMap.get(key) || {
          name,
          phone: o.customerPhone || '',
          orders: 0,
          spend: 0,
          due: 0,
          lastOrder: o.createdAt || o.time
        };
        x.orders++;
        x.spend += Number(o.total || 0);
        x.due += Math.max(0, Number(o.total || 0) - Number(o.amountPaid ?? (o.payment === 'Paid' ? o.total : 0)));
        if (new Date(o.createdAt || o.time) > new Date(x.lastOrder)) x.lastOrder = o.createdAt || o.time;
        customerMap.set(key, x);
      }
      const customers = [...customerMap.values()].filter(x => !search || `${x.name} ${x.phone}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => b.orders - a.orders);
      c.innerHTML = pageHead('Customers', 'Guest details, visit history, sales, and outstanding balances.') + `<article class="panel"><div class="toolbar"><input id="search" placeholder="Search name or phone…" value="${esc(search)}"></div><div class="scroll orders-table-scroll"><table><thead><tr><th>CUSTOMER</th><th>PHONE</th><th>ORDERS</th><th>SALES</th><th>OUTSTANDING</th><th>LOYALTY POINTS</th><th>LAST VISIT</th></tr></thead><tbody>${customers.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.phone || '—')}</td><td>${x.orders}</td><td>${money(x.spend)}</td><td>${money(x.due)}</td><td>${Number(findLoyaltyCustomer(x.phone)?.points || 0)} pts</td><td>${esc(new Date(x.lastOrder).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }))}</td></tr>`).join('') || '<tr><td colspan="7">No saved customer orders yet.</td></tr>'}</tbody></table></div></article>`;
    } else if (page === 'backup') {
      if (window.renderBackupPage) window.renderBackupPage(c, {
        esc,
        money,
        pageHead,
        met,
        toast,
        getState: () => state,
        replaceState: d => {
          state = d;
        },
        persist,
        profile,
        token,
        role,
        req,
        rerender: () => renderRestaurant()
      });else c.innerHTML = pageHead('Backup', 'Reload the page to open Backup.');
    } else if (page === 'cashflow') {
      window.renderCashFlow(c, orders, state, {
        esc,
        money,
        localDateInput,
        inDateRange,
        pageHead,
        met
      }, () => renderRestaurant());
    } else if (page === 'kots') {
      const kitchenOrders = orders.filter(o => !isBillSettled(o) && o.status !== 'Cancelled' && o.status !== 'Served' && o.status !== 'Delivered' && !(o.orderKind === 'advance' && o.scheduledFor && new Date(o.scheduledFor) > new Date())).sort((a, b) => new Date(a.createdAt || a.time) - new Date(b.createdAt || b.time));
      c.innerHTML = pageHead('Kitchen tickets', 'Prepare incoming orders and move each ticket through the kitchen queue.', '<button class="btn soft" data-page="orders">All orders</button>') + `<div class="metrics">${met('New', kitchenOrders.filter(o => ['Received', 'Preparing'].includes(o.status)).length)}${met('Ready', kitchenOrders.filter(o => o.status === 'Ready').length)}${met('Open tickets', kitchenOrders.length)}</div><div class="kitchen-ticket-grid">${kitchenOrders.map(o => `<article class="panel kitchen-ticket"><div class="panel-head"><div><h2>${esc(o.id)}</h2><p>${esc(o.type)}${o.table ? ' · ' + esc(o.table) : ''} · ${time(o.createdAt || o.time)}</p></div><span class="badge ${o.status === 'Ready' ? 'ready' : 'pending'}">${esc(o.status)}</span></div>${(o.items || []).map(i => `<div class="kitchen-item"><b>${Number(i.quantity || i.qty || 1)}×</b><span>${esc(i.name)}${i.size && i.size !== 'regular' ? ' · ' + esc(i.size) : ''}${i.cheese ? ' + cheese' : ''}</span></div>`).join('')}${o.notes ? `<p class="kitchen-note">Note: ${esc(o.notes)}</p>` : ''}<div class="actions"><button data-kot="${o.id}">Print KOT</button>${canManage('orders') ? `<button data-status="${o.id}">Update status</button>` : ''}</div></article>`).join('') || '<div class="empty">No open kitchen tickets.</div>'}</div>`;
    } else if (page === 'orders' || page === 'payments') {
      const list = orders.filter(o => (page !== 'orders' || !isBillSettled(o)) && (page === 'payments' || filter === 'All' || o.type === filter) && (page !== 'orders' || (orderView === 'online' ? (o.source || 'POS') !== 'POS' : orderView === 'advance' ? o.orderKind === 'advance' : (o.source || 'POS') === 'POS' && o.orderKind !== 'advance')) && (page !== 'orders' || orderView !== 'online' || channelFilter === 'All' || (o.source || 'POS') === channelFilter) && (!search || `${o.id} ${o.externalOrderId || ''} ${o.source || 'POS'} ${o.customer || ''} ${o.customerPhone || ''}`.toLowerCase().includes(search.toLowerCase())));
      const upiSettings = page === 'payments' && role === 'restaurant_admin' ? '<article class="panel upi-settings-panel"><h2>UPI payment requests</h2><p class="sub">Save this restaurant’s UPI details to generate a QR for the exact bill amount. Payment must be confirmed in your UPI app; no gateway is connected.</p><p class="sub" style="margin-top:-10px">Tip: press <kbd style="display:inline-block;padding:1px 6px;border:1px solid var(--line);border-radius:4px;background:var(--surface-soft);font-family:inherit;font-size:11px">Ctrl</kbd> + <kbd style="display:inline-block;padding:1px 6px;border:1px solid var(--line);border-radius:4px;background:var(--surface-soft);font-family:inherit;font-size:11px">Shift</kbd> + <kbd style="display:inline-block;padding:1px 6px;border:1px solid var(--line);border-radius:4px;background:var(--surface-soft);font-family:inherit;font-size:11px">S</kbd> anytime to open Bill Settings (receipt title, footer and print options).</p><form id="upi-settings-form" class="form-grid"><label class="field">Restaurant UPI ID<input name="upiId" value="' + esc(profile.upiId || '') + '" placeholder="restaurant@bank" autocomplete="off"></label><label class="field">Payee name shown to customer<input name="upiName" value="' + esc(profile.upiName || '') + '" placeholder="Restaurant name" maxlength="80"></label><div class="field upi-settings-submit"><button class="btn primary">Save UPI details</button></div></form></article>' : '';
      c.innerHTML = pageHead(page === 'orders' ? 'Orders' : 'Payments & bills', page === 'orders' ? 'Manage open tickets and unpaid bills. Settled bills are kept in Reports.' : 'Track paid and outstanding bills.', page === 'orders' && featureEnabled('billing') && canManage('billing') ? '<button class="btn primary" data-modal="order">＋ New order</button>' : '') + upiSettings + (page === 'orders' ? `<div class="order-view-tabs" role="tablist" aria-label="Order views">${[['current', 'Current orders'], ['online', 'Online orders'], ['advance', 'Advance orders']].map(([key, label]) => `<button class="btn ${orderView === key ? 'primary' : 'soft'}" data-order-view="${key}">${label}${key === 'online' ? ' (' + orders.filter(o => (o.source || 'POS') !== 'POS').length + ')' : ''}${key === 'advance' ? ' (' + orders.filter(o => o.orderKind === 'advance').length + ')' : ''}</button>`).join('')}</div>` : '') + `<article class="panel"><div class="toolbar"><input id="search" placeholder="Search bill, customer or channel ID…" value="${esc(search)}">${page === 'orders' ? ['All', 'Dine-in', 'Takeaway', ...(featureEnabled('delivery') ? ['Delivery'] : [])].map(x => `<button class="btn ${x === filter ? 'primary' : 'soft'}" data-filter="${x}">${x}</button>`).join('') + (orderView === 'online' ? ['All', 'Zomato', 'Swiggy'].map(x => `<button class="btn ${x === channelFilter ? 'primary' : 'soft'}" data-channel-filter="${x}">${x}</button>`).join('') : '') + (orderView === 'online' ? '<span class="sub channel-setup-note">Marketplace orders are entered manually until partner API access is connected.</span>' : '') : ''}</div>${orderRows(list)}</article>`;
    } else if (page === 'menu') {
      const categories = [...new Set(menu.map(m => m.category).filter(Boolean))].sort(),
        filteredMenu = menu.filter(m => (menuDiet === 'All' || menuDietFilters.has(m.diet) || (m.variants || []).some(v => menuDietFilters.has(v.diet))) && (menuCategory === 'All' || m.category === menuCategory) && (menuAvailability === 'All' || (menuAvailability === 'Available' ? m.available !== false : m.available === false)) && (!search || String(m.name || '').toLowerCase().includes(search.toLowerCase())));
      c.innerHTML = pageHead('Menu management', 'Search dishes, check prices, and edit any menu item.', '<button class="btn primary" data-modal="menu">＋ Add menu item</button>') + `<article class="panel menu-management-panel"><div class="toolbar menu-filter-toolbar"><input id="search" placeholder="Search dish name…" aria-label="Search menu items" value="${esc(search)}"><div class="diet-filter-group"><button type="button" data-diet-filter="all" class="filter-btn ${menuDiet === 'All' ? 'active' : ''}">All</button><button type="button" data-diet-filter="Veg" class="filter-btn ${menuDietFilters.has('Veg') ? 'active' : ''}">Veg</button><button type="button" data-diet-filter="Egg" class="filter-btn ${menuDietFilters.has('Egg') ? 'active' : ''}">Egg</button><button type="button" data-diet-filter="Non-Veg" class="filter-btn ${menuDietFilters.has('Non-Veg') ? 'active' : ''}">Non-Veg</button></div><select id="menu-category" aria-label="Filter by category"><option value="All" ${menuCategory === 'All' ? 'selected' : ''}>All categories</option>${categories.map(x => `<option value="${esc(x)}" ${menuCategory === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><select id="menu-availability-filter" aria-label="Filter by availability"><option value="All" ${menuAvailability === 'All' ? 'selected' : ''}>All availability</option><option value="Available" ${menuAvailability === 'Available' ? 'selected' : ''}>Available</option><option value="Unavailable" ${menuAvailability === 'Unavailable' ? 'selected' : ''}>Unavailable</option></select></div><div class="menu-list-count">${filteredMenu.length} ${filteredMenu.length === 1 ? 'dish' : 'dishes'}</div><div class="scroll menu-table-scroll"><table class="menu-admin-table"><thead><tr><th>MENU ITEM</th><th>CATEGORY</th><th>TYPE</th><th>PRICE / PORTION</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>${filteredMenu.map(m => `<tr><td data-label="Dish"><div class="menu-table-item">${m.image ? `<img class="menu-thumb" src="${esc(m.image)}" alt="" onerror="this.hidden=true">` : ''}<span><b>${esc(m.name)}</b><small>${m.shortCode ? 'Code ' + esc(m.shortCode) + ' · ' : ''}${esc(m.unit || 'portion')}${m.taxExempt ? ' · GST exempt' : ''} · ${esc((m.channels || ['Dine-in', 'Delivery', 'Takeaway']).join(', '))}</small></span></div></td><td data-label="Category">${esc(m.category || 'Uncategorized')}</td><td data-label="Type"><span class="menu-type-badges">${(m.variants || []).length ? (m.variants || []).map(v => '<span class="badge ' + (v.diet === 'Veg' ? '' : 'pending') + '">' + esc(v.label || v.key) + '</span>').join('') : '<span class="badge ' + (m.diet === 'Veg' ? '' : 'pending') + '">' + esc(m.diet || 'Veg') + '</span>'}</span></td><td data-label="Price">${m.prices ? `Half ${m.prices.half == null ? '—' : money(m.prices.half)} · Full ${m.prices.full == null ? '—' : money(m.prices.full)}` : money(m.price)}</td><td data-label="Status"><button class="badge" data-available="${m.id}">${m.available === false ? 'Unavailable' : 'Available'}</button></td><td data-label="Actions"><div class="actions menu-row-actions"><button data-favorite="${m.id}" aria-label="${m.favorite ? 'Remove from favorites' : 'Add to favorites'}" title="Toggle quick favorite">${m.favorite ? '★' : '☆'}</button><button data-edit="${m.id}">Edit details</button><button class="del" data-delete="${m.id}">Delete</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty">No dishes match these filters. Change a filter or search another name.</td></tr>'}</tbody></table></div></article>`;
    } else if (page === 'suppliers') c.innerHTML = pageHead('Supplier directory', 'Keep vendor contacts for stock purchases.', '<button class="btn primary" data-modal="supplier">＋ Add supplier</button>') + `<article class="panel"><div class="scroll"><table><thead><tr><th>SUPPLIER</th><th>CONTACT</th><th>EMAIL</th><th>PHONE</th><th>ACTION</th></tr></thead><tbody>${(state.suppliers || []).map(x => `<tr><td><b>${esc(x.name)}</b><small>${x.gstin ? 'GSTIN ' + esc(x.gstin) : 'GSTIN not recorded'}</small></td><td>${esc(x.contact || '—')}</td><td>${esc(x.email || '—')}</td><td>${esc(x.phone || '—')}</td><td><button class="del" data-delete-supplier="${x.id}">Delete</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">No suppliers yet. Add your first supplier.</td></tr>'}</tbody></table></div></article>`;else if (page === 'purchases') c.innerHTML = pageHead('Purchases & stock receiving', 'Record supplier invoices, GST, payment methods, and ingredient stock.', '<button class="btn primary" data-modal="purchase">＋ Record purchase</button>') + `<article class="panel"><div class="toolbar date-range-filter"><label class="field">From<input id="purchase-from" type="date" value="${purchaseFrom}"></label><label class="field">To<input id="purchase-to" type="date" value="${purchaseTo}"></label><button class="btn soft" id="clear-purchase-dates">Clear dates</button></div><div class="scroll"><table><thead><tr><th>DATE / INVOICE</th><th>SUPPLIER / GSTIN</th><th>ITEM</th><th>QUANTITY</th><th>UNIT COST</th><th>GST</th><th>TOTAL</th><th>PAYMENT</th></tr></thead><tbody>${(state.purchases || []).filter(x => (!purchaseFrom || x.date >= purchaseFrom) && (!purchaseTo || x.date <= purchaseTo)).slice().reverse().map(x => `<tr><td>${esc(x.date)}<small>${esc(x.invoiceNumber || x.reference || '—')}</small></td><td>${esc(x.supplierName)}<small>${esc(x.gstin || 'GSTIN not recorded')}</small></td><td>${esc(x.itemName)}</td><td>${x.quantity} ${esc(x.unit)}</td><td>${money(x.unitCost)}</td><td>${money(x.taxAmount || 0)}${x.gstRate ? ' · ' + Number(x.gstRate) + '%' : ''}</td><td>${money(x.totalAmount ?? x.quantity * x.unitCost)}</td><td>${esc(x.paymentMethod || '—')}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No purchases recorded for this date range.</td></tr>'}</tbody></table></div></article>`;else if (page === 'expenses') c.innerHTML = pageHead('Expenses', 'Record operating costs for business reporting.', '<button class="btn primary" data-modal="expense">＋ Add expense</button>') + `<div class="metrics">${met('This month', money((state.expenses || []).filter(x => String(x.date || '').slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((n, x) => n + Number(x.amount || 0), 0)))}${met('Expense entries', (state.expenses || []).length)}</div><article class="panel"><div class="toolbar date-range-filter"><label class="field">From<input id="expense-from" type="date" value="${expenseFrom}"></label><label class="field">To<input id="expense-to" type="date" value="${expenseTo}"></label><button class="btn soft" id="clear-expense-dates">Clear dates</button></div><div class="scroll"><table><thead><tr><th>DATE</th><th>CATEGORY</th><th>DESCRIPTION</th><th>PAYMENT</th><th>PAID TO</th><th>AMOUNT</th><th>ACTION</th></tr></thead><tbody>${(state.expenses || []).filter(x => (!expenseFrom || x.date >= expenseFrom) && (!expenseTo || x.date <= expenseTo)).slice().reverse().map(x => `<tr><td>${esc(x.date)}</td><td>${esc(x.category)}</td><td>${esc(x.description || '—')}</td><td>${esc(x.paymentMethod || 'Cash')}</td><td>${esc(x.person || '—')}</td><td>${money(x.amount)}</td><td><div class="actions"><button data-edit-expense="${x.id}">Edit</button><button class="del" data-delete-expense="${x.id}">Delete</button></div></td></tr>`).join('') || '<tr><td colspan="7" class="empty">No expenses recorded for this date range.</td></tr>'}</tbody></table></div></article>`;else if (page === 'staff') c.innerHTML = pageHead('Staff & permissions', 'Create separate staff logins and limit their access.', '<button class="btn primary" data-modal="staff">＋ Add staff</button>') + `<article class="panel"><div class="scroll"><table><thead><tr><th>STAFF MEMBER</th><th>USERNAME</th><th>ACCESS</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>${(state.staff || []).map(x => `<tr><td><b>${esc(x.name)}</b><small>${esc(x.email)}</small></td><td>${esc(x.username)}</td><td>${esc((x.permissions || []).join(', '))}</td><td>${x.active === false ? 'Inactive' : x.mustChangePassword ? 'Setup pending' : 'Active'}</td><td><div class="actions"><button data-staff-edit="${x.id}">Edit access</button><button data-staff-reset="${x.id}">Reset password</button><button data-staff-toggle="${x.id}" data-active="${x.active === false ? 'false' : 'true'}">${x.active === false ? 'Activate' : 'Deactivate'}</button><button class="del" data-staff-delete="${x.id}">Remove</button></div></td></tr>`).join('') || '<tr><td colspan="5" class="empty">No staff accounts yet.</td></tr>'}</tbody></table></div><p class="sub">New staff accounts receive a temporary password and must replace it on first login.</p></article>`;else if (page === 'inventory') {
      const batches = state.stockBatches || [],
        categories = [...new Set([...stock.map(x => x.category), ...batches.map(x => x.category)].filter(Boolean))].sort(),
        todayISO = new Date().toISOString().slice(0, 10),
        soonISO = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        batchStatus = x => Number(x.remainingQuantity ?? x.quantity) <= 0 ? 'Used up' : !x.expiryDate ? 'No expiry' : x.expiryDate < todayISO ? 'Expired' : x.expiryDate <= soonISO ? 'Expiring soon' : 'Fresh',
        lowItems = stock.filter(x => Number(x.quantity) <= Number(x.reorderLevel)),
        expiring = batches.filter(x => Number(x.remainingQuantity ?? x.quantity) > 0 && x.expiryDate && x.expiryDate >= todayISO && x.expiryDate <= soonISO),
        expired = batches.filter(x => Number(x.remainingQuantity ?? x.quantity) > 0 && x.expiryDate && x.expiryDate < todayISO),
        alertItemIds = new Set(batches.filter(x => Number(x.remainingQuantity ?? x.quantity) > 0 && (inventoryAlert === 'Expiring soon' ? batchStatus(x) === 'Expiring soon' : inventoryAlert === 'Expired' ? batchStatus(x) === 'Expired' : false)).map(x => x.inventoryId)),
        matches = x => (!search || (String(x.name || '') + ' ' + String(x.category || '')).toLowerCase().includes(search.toLowerCase())) && (inventoryCategory === 'All' || x.category === inventoryCategory),
        visibleStock = stock.filter(x => matches(x) && (inventoryAlert === 'All' || (inventoryAlert === 'Low stock' ? Number(x.quantity) <= Number(x.reorderLevel) : alertItemIds.has(x.id)))),
        visibleBatches = batches.filter(x => matches(x) && (inventoryAlert === 'All' || inventoryAlert === 'Low stock' ? inventoryAlert === 'All' || Number((stock.find(i => i.id === x.inventoryId) || {}).quantity) <= Number((stock.find(i => i.id === x.inventoryId) || {}).reorderLevel) : batchStatus(x) === inventoryAlert));
      c.innerHTML = pageHead('Grocery inventory', 'Track ingredients and supplies by stock batch, expiry date, supplier, purchase cost, and payment method.', '<button class="btn soft" id="refresh-inventory">↻ Refresh inventory</button><button class="btn primary" data-modal="inventory">＋ Add stock batch</button>') + '<div class="metrics">' + met('Stock batches', batches.length) + met('Low stock items', lowItems.length) + met('Expiring within 7 days', expiring.length) + met('Expired batches', expired.length) + '</div><article class="panel"><div class="toolbar"><input id="search" placeholder="Search groceries…" value="' + esc(search) + '"><select id="inventory-category"><option value="All">All categories</option>' + categories.map(x => '<option value="' + esc(x) + '" ' + (inventoryCategory === x ? 'selected' : '') + '>' + esc(x) + '</option>').join('') + '</select><select id="inventory-alert"><option value="All" ' + (inventoryAlert === 'All' ? 'selected' : '') + '>All stock</option><option value="Low stock" ' + (inventoryAlert === 'Low stock' ? 'selected' : '') + '>Low stock</option><option value="Expiring soon" ' + (inventoryAlert === 'Expiring soon' ? 'selected' : '') + '>Expiring soon</option><option value="Expired" ' + (inventoryAlert === 'Expired' ? 'selected' : '') + '>Expired</option></select></div><h2>Current ingredient stock</h2><div class="scroll"><table><thead><tr><th>GROCERY / INGREDIENT</th><th>CATEGORY</th><th>ON HAND</th><th>LOW-STOCK ALERT</th><th>AVG. UNIT COST</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>' + visibleStock.map(x => '<tr><td><b>' + esc(x.name) + '</b></td><td>' + esc(x.category || 'Other') + '</td><td>' + Number(x.quantity || 0) + ' ' + esc(x.unit) + '</td><td>' + Number(x.reorderLevel || 0) + ' ' + esc(x.unit) + '</td><td>' + money(x.cost) + '</td><td><span class="badge ' + (Number(x.quantity) <= Number(x.reorderLevel) ? 'low' : 'ready') + '">' + (Number(x.quantity) <= Number(x.reorderLevel) ? 'Low stock' : 'In stock') + '</span></td><td><button class="del" data-delete-stock="' + esc(x.id) + '">Delete</button></td></tr>').join('') || '<tr><td colspan="7" class="empty">No stock items match these filters.</td></tr>' + '</tbody></table></div></article><article class="panel"><div class="panel-head"><div><h2>Stock batches</h2><p>Separate deliveries keep older expiry dates and invoices visible.</p></div></div><div class="scroll"><table><thead><tr><th>RECEIVED</th><th>STOCK ITEM</th><th>CATEGORY</th><th>RECEIVED / REMAINING</th><th>EXPIRY</th><th>SUPPLIER</th><th>PURCHASE COST</th><th>PAYMENT</th><th>NOTES / INVOICE</th><th>STATUS</th></tr></thead><tbody>' + visibleBatches.slice().reverse().map(x => '<tr><td>' + esc(x.receivedDate || '—') + '</td><td><b>' + esc(x.name) + '</b></td><td>' + esc(x.category || 'Other') + '</td><td>' + Number(x.quantity || 0) + ' / ' + Number(x.remainingQuantity ?? x.quantity) + ' ' + esc(x.unit || '') + '</td><td>' + esc(x.expiryDate || '—') + '</td><td>' + esc(x.supplier || '—') + '</td><td>' + money(x.totalCost) + '</td><td>' + esc(x.paymentMethod || '—') + '</td><td>' + esc(x.notes || '—') + '</td><td><span class="badge ' + (batchStatus(x) === 'Expired' ? 'low' : batchStatus(x) === 'Expiring soon' ? 'pending' : 'ready') + '">' + batchStatus(x) + '</span></td></tr>').join('') || '<tr><td colspan="10" class="empty">No purchase batches recorded yet. Add each delivery as a separate batch.</td></tr>' + '</tbody></table></div></article>';
      const cat = document.getElementById('inventory-category'),
        alert = document.getElementById('inventory-alert'),
        refresh = document.getElementById('refresh-inventory');
      if (cat) cat.onchange = () => {
        inventoryCategory = cat.value;
        renderRestaurant();
      };
      if (alert) alert.onchange = () => {
        inventoryAlert = alert.value;
        renderRestaurant();
      };
      if (refresh) refresh.onclick = () => loadRestaurant();
    }
    ;
    bindRestaurant();
  }
  function platformPage() {
    navShell();
    const c = document.getElementById('content');
    if (page === 'dashboard') {
      const active = restaurants.filter(r => r.active !== false && !r.subscription?.locked).length,
        pending = restaurants.filter(r => r.mustChangePassword).length,
        total = restaurants.length,
        ratio = total ? Math.round(active / total * 100) : 0,
        recent = [...restaurants].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 5);
      c.innerHTML = pageHead('Platform overview', 'Manage restaurants and owner accounts across your billing platform.') + `<div class="metrics">${met('Total restaurants', total)}${met('Active restaurants', active)}${met('Restaurant admins', total)}${met('Owner setup pending', pending)}</div><div class="platform-grid"><article class="panel"><div class="panel-head"><div><h2>Restaurant account status</h2><p>Current access across the platform</p></div></div><div class="status-chart"><div class="donut" style="--active-share:${ratio}%"><span>${ratio}%<small>active</small></span></div><div class="chart-legend"><p><i class="dot active-dot"></i>Active accounts <b>${active}</b></p><p><i class="dot pending-dot"></i>Inactive accounts <b>${total - active}</b></p><p><i class="dot setup-dot"></i>Owner setup pending <b>${pending}</b></p></div></div></article><article class="panel"><div class="panel-head"><div><h2>Recent restaurants</h2><p>Latest accounts added to the platform</p></div><button class="btn soft" data-page="organizations">All restaurants</button></div>${recent.length ? `<div class="recent-list">${recent.map(r => `<div class="recent-row"><span class="org-avatar">${esc((r.name || 'R').slice(0, 2).toUpperCase())}</span><div><b>${esc(r.name)}</b><small>${esc(r.ownerName)} · Created ${r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN') : '—'}</small></div><span class="badge ${r.active === false ? 'pending' : ''}">${r.active === false ? 'Inactive' : 'Active'}</span></div>`).join('')}</div>` : '<div class="empty">Create the first restaurant account to get started.</div>'}</article></div>`;
    } else if (page === 'organizations') {
      c.innerHTML = pageHead('Organizations', 'Add and manage multiple restaurant accounts. Each restaurant gets its own login ID and password.', '<button class="btn primary" id="create-restaurant">＋ Add restaurant</button>') + `<div class="org-grid">${restaurants.map(r => `<article class="panel org-card"><div class="org-card-head"><span class="org-avatar">${esc((r.name || 'R').slice(0, 2).toUpperCase())}</span><div class="org-title"><b>${esc(r.name)}</b><span class="badge">${esc(businessTypeLabel(r.businessType))}</span></div><span class="badge ${r.active === false || r.subscription?.locked ? 'pending' : ''}">${r.active === false ? 'Inactive' : r.subscription?.locked ? 'Locked' : 'Active'}</span></div><div class="org-details"><p>▣　Restaurant ID: ${esc(r.id)}</p><p>♙　${esc(r.ownerName)}</p><p>✉　${esc(r.email)}</p><p>☎　${esc(r.phone)}</p><p>⌖　${esc(r.address)}</p><p>♙　${r.mustChangePassword ? 'Owner setup pending' : 'Owner account ready'}</p><p>⚙　${esc(featureSummary(r.features))}</p><p>⏳　${planLabel(r)}</p><p>🗄　${dataLabel(r)}</p><p>✉　${backupLabel(r)}</p></div><div class="org-actions"><button class="btn primary" data-plan-org="${r.id}">Plan / trial</button><button class="btn soft" data-view-org="${r.id}">View</button><button class="btn soft" data-edit-org="${r.id}">Edit</button><button class="btn soft" data-reset-owner="${r.id}">Reset password</button><button class="btn soft" data-toggle-org="${r.id}">${r.active === false ? 'Activate' : 'Deactivate'}</button><button class="btn danger" data-delete-org="${r.id}" aria-label="Delete ${esc(r.name)}">Delete</button></div></article>`).join('') || '<div class="panel empty">No restaurants yet. Create an account to onboard your first restaurant.</div>'}</div>`;
      const create = document.getElementById('create-restaurant');
      if (create) create.onclick = createRestaurant;
      c.querySelectorAll('[data-view-org]').forEach(b => b.onclick = () => viewOrganization(b.dataset.viewOrg));
      c.querySelectorAll('[data-edit-org]').forEach(b => b.onclick = () => editOrganization(b.dataset.editOrg));
      c.querySelectorAll('[data-toggle-org]').forEach(b => b.onclick = () => toggleOrganization(b.dataset.toggleOrg));
      c.querySelectorAll('[data-reset-owner]').forEach(b => b.onclick = () => resetOwnerPassword(b.dataset.resetOwner));
      c.querySelectorAll('[data-delete-org]').forEach(b => b.onclick = () => deleteOrganization(b.dataset.deleteOrg));
      c.querySelectorAll('[data-plan-org]').forEach(b => b.onclick = () => managePlan(b.dataset.planOrg));
    } else if (page === 'assistant') {
      const pending = restaurants.filter(r => r.mustChangePassword).length;
      c.innerHTML = pageHead('AI Assistant', 'Platform wide assistant monitoring and restaurant support.') + `<div class="metrics">${met('Assistant status', 'Not connected')}${met('Restaurants', restaurants.length)}${met('Owner setups pending', pending)}${met('Assistant answers', '—')}</div><article class="panel assistant-panel"><div class="assistant-mark">✧</div><div><h2>Connect an AI provider to enable assistant monitoring</h2><p>This software does not have an AI provider configured yet. Assistant usage, answers, failures, and token costs will appear here after an integration is set up.</p><button class="btn soft" data-page="settings">Open platform settings</button></div></article><article class="panel"><h2>Platform help</h2><div class="help-grid"><div><b>Onboard a restaurant</b><p>Open Restaurants → New restaurant. The owner receives a temporary password and chooses a new password at first sign-in.</p></div><div><b>Restore owner access</b><p>Open Settings → Admin accounts and generate a new temporary password for the restaurant owner.</p></div><div><b>Pause an account</b><p>Open Restaurants and choose Deactivate. The restaurant can no longer sign in until you activate it again.</p></div></div></article>`;
    } else platformSettingsPage(c);
  }
  function platformSettingsPage(c) {
    const a = platformAppearance;
    c.innerHTML = pageHead('Platform settings', 'Manage restaurant owner accounts, platform appearance, and security.') + `<article class="panel"><div class="panel-head"><div><h2>Admin accounts</h2><p>Restaurant owner login accounts and first sign-in status.</p></div><button class="btn primary" id="settings-create">＋ Add restaurant</button></div><div class="scroll"><table><thead><tr><th>RESTAURANT</th><th>RESTAURANT ID</th><th>OWNER ADMIN</th><th>LOGIN EMAIL</th><th>ACCESS</th><th>ACTION</th></tr></thead><tbody>${restaurants.map(r => `<tr><td><b>${esc(r.name)}</b></td><td><code>${esc(r.id)}</code></td><td>${esc(r.ownerName)}</td><td>${esc(r.email)}</td><td><span class="badge ${r.active === false || r.mustChangePassword ? 'pending' : ''}">${r.active === false ? 'Inactive' : r.mustChangePassword ? 'Setup pending' : 'Active'}</span></td><td><button class="btn soft" data-reset-owner="${r.id}">Reset password</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">No restaurant admin accounts yet.</td></tr>'}</tbody></table></div></article><article class="panel"><div class="panel-head"><div><h2>Platform customization</h2><p>Customize the application name, logo, and colors for platform administrators.</p></div></div><form id="appearance-form"><div class="form-grid"><label class="field full">Application name<input name="name" maxlength="60" required value="${esc(a.name)}"></label><label class="field full">Contact shown when a trial ends<input name="supportContact" maxlength="120" placeholder="e.g. Call / WhatsApp 98765 43210" value="${esc(a.supportContact || '')}"><small>Restaurants see this on the "trial ended" screen, to buy the full plan.</small></label><label class="field">Logo style<select name="logoMode" id="logo-mode"><option value="text" ${a.logoMode === 'text' ? 'selected' : ''}>Logo text</option><option value="initials" ${a.logoMode === 'initials' ? 'selected' : ''}>Application initials</option><option value="image" ${a.logoMode === 'image' ? 'selected' : ''}>Upload image</option><option value="none" ${a.logoMode === 'none' ? 'selected' : ''}>No logo mark</option></select></label><label class="field" id="logo-text-field" ${a.logoMode === 'text' ? '' : 'hidden'}>Logo text<input name="logoText" maxlength="8" value="${esc(a.logoText || '')}"></label><label class="field full" id="logo-image-field" ${a.logoMode === 'image' ? '' : 'hidden'}>Upload logo image<input id="logo-image-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif"><small>PNG, JPG, WebP, or GIF. Maximum 1 MB.</small></label><label class="field">Primary color<input name="primary" type="color" value="${esc(a.primary)}"></label><label class="field">Sidebar color<input name="sidebar" type="color" value="${esc(a.sidebar)}"></label><label class="field">Accent color<input name="accent" type="color" value="${esc(a.accent)}"></label><label class="field">Button color<input name="button" type="color" value="${esc(a.button)}"></label></div><div class="appearance-preview"><h3>Live color preview</h3><div class="appearance-preview-window"><aside class="appearance-preview-sidebar" id="preview-sidebar" style="background:${esc(a.sidebar)}"><span class="platform-logo-preview" id="preview-logo" style="background:${esc(a.primary)};${a.logoMode === 'none' ? 'display:none;' : ''}">${a.logoMode === 'image' && a.logoImage ? `<img src="${esc(a.logoImage)}" alt="">` : esc(a.logoMode === 'text' ? a.logoText || 'AG' : a.name.slice(0, 2).toUpperCase())}</span><span class="appearance-preview-active" id="preview-active" style="color:${esc(a.accent)};border-color:${esc(a.accent)}">Dashboard</span></aside><div class="appearance-preview-body" id="preview-body" style="border-color:${esc(a.accent)}"><b id="preview-name">${esc(a.name)}</b><span>Platform administrator screen</span><button type="button" class="btn primary" id="preview-button" style="background:${esc(a.button)}">Preview button</button></div></div></div><p class="sub">These settings are saved for the platform and apply to super admin screens.</p><div class="modal-actions"><button class="btn primary">Save appearance</button><button type="button" class="btn soft" id="reset-appearance">Reset defaults</button></div></form></article><article class="panel"><h2>Change super admin password</h2><p class="panel-description">Signed in as <b>${esc(platformProfile.email || 'Platform admin')}</b>. Choose a new password with at least 12 characters.</p><form id="platform-password-form" class="form-grid"><label class="field full">Current password<input name="currentPassword" type="password" required autocomplete="current-password"></label><label class="field full">New password<input name="newPassword" id="new-admin-password" type="password" minlength="12" required autocomplete="new-password"></label><label class="field full">Confirm new password<input name="confirmPassword" id="confirm-admin-password" type="password" minlength="12" required autocomplete="new-password"></label><div class="full"><button class="btn primary">Update super admin password</button><span id="password-feedback" class="form-feedback" role="status"></span></div></form></article>`;
    document.getElementById('settings-create').onclick = createRestaurant;
    c.querySelectorAll('[data-reset-owner]').forEach(b => b.onclick = () => resetOwnerPassword(b.dataset.resetOwner));
    let selectedLogoImage = a.logoImage || '';
    const appearanceForm = document.getElementById('appearance-form'),
      logoMode = document.getElementById('logo-mode'),
      logoTextField = document.getElementById('logo-text-field'),
      logoImageField = document.getElementById('logo-image-field'),
      previewLogo = document.getElementById('preview-logo'),
      previewName = document.getElementById('preview-name'),
      previewButton = document.getElementById('preview-button'),
      previewSidebar = document.getElementById('preview-sidebar'),
      previewBody = document.getElementById('preview-body'),
      previewActive = document.getElementById('preview-active');
    const updatePreview = () => {
      const d = Object.fromEntries(new FormData(appearanceForm));
      logoTextField.hidden = d.logoMode !== 'text';
      logoImageField.hidden = d.logoMode !== 'image';
      previewName.textContent = d.name || 'FiveM Infotech Billing Software';
      previewLogo.innerHTML = d.logoMode === 'image' && selectedLogoImage ? `<img src="${esc(selectedLogoImage)}" alt=">` : esc(d.logoMode === 'text' ? d.logoText || 'AG' : (d.name || 'AG').slice(0, 2).toUpperCase());
      previewLogo.hidden = d.logoMode === 'none';
      previewLogo.style.background = d.primary;
      previewSidebar.style.background = d.sidebar;
      previewButton.style.background = d.button;
      previewActive.style.color = d.accent;
      previewActive.style.borderColor = d.accent;
      previewBody.style.borderColor = d.accent;
    };
    appearanceForm.addEventListener('input', updatePreview);
    appearanceForm.addEventListener('change', updatePreview);
    document.getElementById('logo-image-input').onchange = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 1024 * 1024) {
        e.target.value = '';
        toast('Choose a PNG, JPG, WebP, or GIF image under 1 MB.');
        return;
      }
      selectedLogoImage = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      updatePreview();
    };
    document.getElementById('reset-appearance').onclick = () => {
      selectedLogoImage = '';
      saveAppearance({
        name: 'FiveM Infotech Billing Software',
        logoMode: 'text',
        logoText: 'FI',
        logoImage: '',
        primary: '#9f1d2d',
        accent: '#b42332',
        sidebar: '#761827',
        button: '#b42332',
        supportContact: platformAppearance.supportContact || ''
      });
    };
    appearanceForm.onsubmit = async e => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      body.logoImage = selectedLogoImage;
      if (body.logoMode !== 'text') body.logoText = '';
      await saveAppearance(body);
    };
    document.getElementById('platform-password-form').onsubmit = async e => {
      e.preventDefault();
      const form = e.target,
        feedback = document.getElementById('password-feedback'),
        data = Object.fromEntries(new FormData(form));
      if (data.newPassword !== data.confirmPassword) {
        feedback.textContent = 'New password and confirmation do not match.';
        return;
      }
      delete data.confirmPassword;
      try {
        await req('/platform/password', {
          method: 'POST',
          body: JSON.stringify(data)
        });
        clearSession();
        login('Password updated. Please sign in with your new password.');
      } catch (x) {
        feedback.textContent = x.message;
      }
    };
  }
  async function saveAppearance(body) {
    try {
      platformAppearance = await req('/platform/settings', {
        method: 'PUT',
        body: JSON.stringify(body)
      });
      applyPlatformAppearance();
      platformPage();
      toast('Platform appearance saved');
    } catch (e) {
      toast(e.message);
    }
  }
  function applyPlatformAppearance() {
    document.documentElement.style.setProperty('--pa-primary', platformAppearance.primary);
    document.documentElement.style.setProperty('--pa-accent', platformAppearance.accent);
    document.documentElement.style.setProperty('--pa-sidebar', platformAppearance.sidebar);
    document.documentElement.style.setProperty('--pa-button', platformAppearance.button);
    localStorage.setItem('al-gazi-platform-name', platformAppearance.name || 'FiveM Infotech Billing Software');
    document.title = (platformAppearance.name || 'FiveM Infotech Billing Software') + ' · Super Admin';
  }
  async function viewOrganization(id) {
    const r = restaurants.find(x => x.id === id);
    if (!r) return;
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<section class="modal"><div class="modal-head"><h2>${esc(r.name)}</h2><button class="close" type="button">×</button></div><p><b>Owner:</b> ${esc(r.ownerName)}</p><p><b>Login:</b> ${esc(r.email)}</p><p><b>Phone:</b> ${esc(r.phone)}</p><p><b>Address:</b> ${esc(r.address)}</p><p><b>Account:</b> ${r.active === false ? 'Inactive' : 'Active'} · ${r.mustChangePassword ? 'Password setup pending' : 'Owner password set'}</p><div class="modal-actions"><button class="btn soft close" type="button">Close</button></div></section>`;
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(b => b.onclick = () => bg.remove());
    bg.onclick = e => {
      if (e.target === bg) bg.remove();
    };
  }
  async function editOrganization(id) {
    const r = restaurants.find(x => x.id === id);
    if (!r) return;
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal restaurant-create-modal" id="edit-org"><div class="modal-head"><h2>Edit restaurant organization</h2><button class="close" type="button">×</button></div><section class="form-section"><h3>Organization details</h3><div class="form-grid"><label class="field full">Organization name<input name="name" required value="${esc(r.name)}"></label><label class="field full">Restaurant type<select name="businessType"><option value="restaurant" ${!r.businessType || r.businessType === 'restaurant' ? 'selected' : ''}>Restaurant</option><option value="cafe" ${r.businessType === 'cafe' ? 'selected' : ''}>Cafe</option><option value="bakery" ${r.businessType === 'bakery' ? 'selected' : ''}>Bakery</option><option value="cloud_kitchen" ${r.businessType === 'cloud_kitchen' ? 'selected' : ''}>Cloud kitchen</option><option value="food_truck" ${r.businessType === 'food_truck' ? 'selected' : ''}>Food truck</option><option value="catering" ${r.businessType === 'catering' ? 'selected' : ''}>Catering</option></select></label><label class="field">Website / domain<input name="website" value="${esc(r.website || '')}"></label><label class="field">Business phone<input name="phone" required value="${esc(r.phone)}"></label><label class="field full">Business address<input name="address" required value="${esc(r.address)}"></label><label class="field">GSTIN <small>Optional</small><input name="gstin" maxlength=15 value="${esc(r.gstin || '')}"></label><label class="field">Default GST (%)<input name="taxRate" type="number" min="0" max="100" step="0.01" value="${Number(r.taxRate) || 0}"></label></div></section><section class="form-section"><h3>Restaurant admin account</h3><div class="form-grid"><label class="field">Admin full name<input name="ownerName" required value="${esc(r.ownerName)}"></label><label class="field">Admin email<input name="email" type="email" required value="${esc(r.email)}"></label><label class="field">Username<input name="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9._\-]{3,32}" value="${esc(r.username || r.email.split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32) || 'restaurant')}"></label></div></section><section class="form-section">${featurePickerMarkup(r.features || {})}</section><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Save organization</button></div></form>`;
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(b => b.onclick = () => bg.remove());
    bindFeaturePicker(bg);
    bg.onclick = e => {
      if (e.target === bg) bg.remove();
    };
    bg.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      body.features = Object.fromEntries([...bg.querySelectorAll('[data-feature]')].map(x => [x.dataset.feature, x.checked]));
      try {
        await req('/platform/restaurants/' + encodeURIComponent(id), {
          method: 'PUT',
          body: JSON.stringify(body)
        });
        bg.remove();
        await loadPlatformData();
        platformPage();
        toast('Restaurant organization updated');
      } catch (x) {
        toast(x.message);
      }
    };
  }
  // Trial / subscription status for the platform admin.
  // Data size against the save limit; the server keeps it small by itself (fewer days of full bills when needed).
  function dataLabel(r) {
    const mb = n => (Number(n || 0) / 1048576).toFixed(n > 1048576 ? 1 : 2);
    const pct = r.dataLimit ? Math.round(r.dataBytes / r.dataLimit * 100) : 0;
    const color = pct >= 85 ? '#d92e2e' : pct >= 60 ? '#b45309' : '#16803d';
    return `Data: <b style="color:${color}">${mb(r.dataBytes)} MB</b> of ${mb(r.dataLimit)} MB (${pct}%)`;
  }
  function backupLabel(r) {
    const b = r.autoBackup;
    if (!b) return '<span style="color:#b45309">Backup email not set</span>';
    const last = b.lastSentAt ? new Date(b.lastSentAt) : null;
    const fresh = last && Date.now() - last.getTime() < 2 * 86400000;
    const when = last ? last.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'never';
    return fresh ? `Backup sent ${esc(when)} to ${esc(b.email)}` : `<span style="color:#d92e2e">Backup not sent since ${esc(when)}</span>${b.lastError ? ' <small>(' + esc(String(b.lastError).slice(0, 80)) + ')</small>' : ''}`;
  }
  function planLabel(r) {
    const s = r.subscription || {
      plan: 'full'
    };
    const code = r.activationCodePending ? ' · code given' : '';
    if (s.plan === 'full') return '<b style="color:#16803d">Lifetime · active</b>' + code;
    if (s.plan === 'blocked') return '<b style="color:#d92e2e">Blocked by you · locked</b>' + code;
    const name = s.plan === 'paid' ? 'Subscription' : 'Free trial';
    if (s.locked) return `<b style="color:#d92e2e">${name} ended · locked</b>` + code;
    const end = s.trialEndsAt ? ` <small>(ends ${esc(new Date(s.trialEndsAt).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    }))})</small>` : '';
    const color = s.plan === 'paid' && s.daysLeft > 5 ? '#16803d' : '#b45309';
    return `<b style="color:${color}">${name} · ${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'} left</b>` + end + code;
  }
  function managePlan(id) {
    const r = restaurants.find(x => x.id === id);
    if (!r) return;
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    const quick = (attr, list) => list.map(([d, l]) => `<button type="button" class="btn soft" ${attr}="${d}" style="padding:6px 12px">${l}</button>`).join('');
    bg.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-label="Subscription"><div class="modal-head"><div><h2>Subscription · ${esc(r.name)}</h2><p class="sub">Now: ${planLabel(r)}</p></div><button type="button" class="close" aria-label="Close">×</button></div>
      <div class="panel" style="margin-bottom:12px"><b>1. Give a subscription now</b><p class="sub">They paid: unlocks the app and website at once. Days are added after the current paid period ends.</p>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${quick('data-paid', [[30, '1 month'], [90, '3 months'], [180, '6 months'], [365, '1 year']])}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><input id="paid-days" type="number" min="1" max="3650" value="30" style="width:100px" aria-label="Days"> days <button type="button" class="btn primary" id="plan-paid">Give these days</button> <button type="button" class="btn soft" id="plan-full">Lifetime (never ends)</button></div></div>
      <div class="panel" style="margin-bottom:12px"><b>2. Activation code</b><p class="sub">A one-time code to send the owner (WhatsApp / call). They type it on the lock screen and the app goes live for the days you choose. A new code replaces the old one.</p>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${quick('data-code', [[30, '1 month'], [90, '3 months'], [365, '1 year'], [0, 'Lifetime']])}</div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><input id="code-days" type="number" min="0" max="3650" value="30" style="width:100px" aria-label="Days for the code"> days <small style="color:var(--muted)">(0 = lifetime)</small> <button type="button" class="btn primary" id="plan-code">Generate code</button></div>
        <div id="code-out" style="margin-top:10px"></div></div>
      <div class="panel" style="margin-bottom:12px"><b>3. Free trial</b><p class="sub">Give more free days (from today if the trial already ended).</p><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input id="plan-days" type="number" min="1" max="3650" value="2" style="width:100px" aria-label="Trial days"> days <button type="button" class="btn soft" id="plan-extend">Extend free trial</button></div></div>
      <div class="panel"><b>4. Block now</b><p class="sub">Locks the app and website at once (for example, payment not received). Their data is kept. Unlock any time with option 1 or 2.</p><button type="button" class="btn soft" id="plan-block" style="color:#d92e2e">Block this restaurant</button></div>
      <div class="modal-actions"><button type="button" class="btn soft close">Close</button></div></section>`;
    document.body.append(bg);
    const close = () => bg.remove();
    bg.querySelectorAll('.close').forEach(x => x.onclick = close);
    bg.onclick = e => {
      if (e.target === bg) close();
    };
    const refresh = async msg => {
      await loadPlatformData();
      platformPage();
      toast(msg);
    };
    const call = async (body, msg) => {
      try {
        await req('/platform/restaurants/' + encodeURIComponent(id) + '/subscription', {
          method: 'PATCH',
          body: JSON.stringify(body)
        });
        close();
        await refresh(msg);
      } catch (e) {
        toast(e.message);
      }
    };
    bg.querySelector('#plan-full').onclick = () => {
      if (confirm(`Give ${r.name} a lifetime plan? Their app unlocks straight away and never ends.`)) call({
        action: 'full'
      }, 'Lifetime plan activated');
    };
    bg.querySelectorAll('[data-paid]').forEach(b => b.onclick = () => {
      bg.querySelector('#paid-days').value = b.dataset.paid;
    });
    bg.querySelectorAll('[data-code]').forEach(b => b.onclick = () => {
      bg.querySelector('#code-days').value = b.dataset.code;
    });
    bg.querySelector('#plan-paid').onclick = () => {
      const days = Number(bg.querySelector('#paid-days').value);
      if (!Number.isInteger(days) || days < 1 || days > 3650) return toast('Enter the number of days (1 to 3650).');
      if (confirm(`Give ${r.name} a subscription for ${days} days? Their app unlocks straight away.`)) call({
        action: 'paid',
        days
      }, `Subscription given for ${days} days`);
    };
    bg.querySelector('#plan-block').onclick = () => {
      if (confirm(`Block ${r.name} now? Their app and website stop working until you unlock them. Their data is kept.`)) call({
        action: 'block'
      }, 'Restaurant blocked');
    };
    bg.querySelector('#plan-extend').onclick = () => {
      const days = Number(bg.querySelector('#plan-days').value);
      call({
        action: 'extend',
        days
      }, `Trial extended by ${days} days`);
    };
    bg.querySelector('#plan-code').onclick = async () => {
      const days = Number(bg.querySelector('#code-days').value);
      if (!Number.isInteger(days) || days < 0 || days > 3650) return toast('Enter the number of days (0 to 3650).');
      try {
        const d = await req('/platform/restaurants/' + encodeURIComponent(id) + '/activation-code', {
          method: 'POST',
          body: JSON.stringify({
            days
          })
        });
        const what = d.days ? `${d.days} days` : 'lifetime';
        const out = bg.querySelector('#code-out');
        out.innerHTML = `<label class="field">Code for ${what} (shown once)<input id="code-value" readonly value="${esc(d.code)}" style="font-size:20px;font-weight:800;letter-spacing:.12em"></label><button type="button" class="btn soft" id="code-copy">Copy code</button>`;
        out.querySelector('#code-copy').onclick = async () => {
          try {
            await navigator.clipboard.writeText(d.code);
            toast('Code copied');
          } catch {
            out.querySelector('#code-value').select();
          }
        };
        loadPlatformData().then(platformPage).catch(() => {});
      } catch (e) {
        toast(e.message);
      }
    };
  }
  async function toggleOrganization(id) {
    const r = restaurants.find(x => x.id === id);
    if (!r) return;
    try {
      await req('/platform/restaurants/' + encodeURIComponent(id) + '/status', {
        method: 'PATCH',
        body: JSON.stringify({
          active: r.active === false
        })
      });
      await loadPlatformData();
      platformPage();
      toast(r.active === false ? 'Restaurant activated' : 'Restaurant deactivated');
    } catch (e) {
      toast(e.message);
    }
  }
  async function deleteOrganization(id) {
    const r = restaurants.find(x => x.id === id);
    if (!r || !confirm(`Permanently delete ${r.name} and all its billing data? This cannot be undone.`)) return;
    try {
      await req('/platform/restaurants/' + encodeURIComponent(id), {
        method: 'DELETE'
      });
      await loadPlatformData();
      platformPage();
      toast('Restaurant deleted');
    } catch (e) {
      toast(e.message);
    }
  }
  async function resetOwnerPassword(id) {
    const r = restaurants.find(x => x.id === id);
    if (!r) return;
    if (!confirm(`Generate a new temporary password for ${r.ownerName} at ${r.name}?`)) return;
    try {
      const d = await req('/platform/restaurants/' + encodeURIComponent(id) + '/reset-password', {
        method: 'POST'
      });
      await loadPlatformData();
      showTemporaryPassword(r, d.temporaryPassword);
    } catch (e) {
      toast(e.message);
    }
  }
  function showTemporaryPassword(r, password) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<section class="modal"><div class="modal-head"><h2>Temporary password generated</h2><button type="button" class="close">×</button></div><p>${esc(r.name)} · ${esc(r.ownerName)}</p><p>Restaurant ID: <b>${esc(r.id)}</b><br>Username: <b>${esc(r.username || '—')}</b><br>Admin email: <b>${esc(r.email)}</b></p><label class="field">Share this one-time password<input id="temp-password" readonly value="${esc(password)}"></label><p class="sub">The owner must choose a new password at next sign-in.</p><div class="modal-actions"><button type="button" class="btn soft" id="copy-temp">Copy</button><button type="button" class="btn primary close">Done</button></div></section>`;
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(b => b.onclick = () => bg.remove());
    bg.querySelector('#copy-temp').onclick = async () => {
      try {
        await navigator.clipboard.writeText(`Restaurant: ${r.name}\nRestaurant ID: ${r.id}\nUsername: ${r.username || ''}\nEmail: ${r.email}\nTemporary password: ${password}`);
        toast('Login details copied');
      } catch {
        bg.querySelector('#temp-password').select();
        toast('Copy the selected password');
      }
    };
  }
  async function loadPlatformData() {
    restaurants = await req('/platform/restaurants');
  }
  async function persist() {
    pendingSaves++;
    const run = async () => {
      try {
        const S = window.AlGaziSync;
        await S.uploadImages(state, src => req('/images', {
          method: 'POST',
          body: JSON.stringify({
            dataUrl: src
          })
        }).then(x => x.url));
        const payload = S.prepare(state, syncBase),
          snap = S.snapshot(state, syncBase ? syncBase.rev : 0),
          res = await req('/state', {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
        if (res && res.state) {
          /* another device saved meanwhile: take the merged copy, unless more local changes are about to be saved (they merge on that save) */if (pendingSaves <= 1) adoptServerState(res.state);else syncBase = {
            ...snap,
            rev: syncBase ? syncBase.rev : 0
          };
        } else syncBase = {
          ...snap,
          rev: Number(res && res.rev) || 0
        };
        return true;
      } catch (e) {
        toast(e.message);
        return false;
      } finally {
        pendingSaves--;
      }
    };
    saveChain = saveChain.then(run, run);
    return saveChain;
  }
  function bindRestaurant() {
    const c = document.getElementById('content');
    const reportRangeForm = c.querySelector('#report-range-form'),
      reportError = c.querySelector('#report-range-error'),
      exportReportButton = c.querySelector('#export-report');
    const readReportDates = () => {
      const from = c.querySelector('#report-from')?.value || '',
        to = c.querySelector('#report-to')?.value || '';
      if (!from || !to) {
        if (reportError) reportError.textContent = 'Choose both start and end dates.';
        return null;
      }
      if (from > to) {
        if (reportError) reportError.textContent = 'The start date must be on or before the end date.';
        return null;
      }
      return {
        from,
        to
      };
    };
    c.querySelectorAll('[data-report-preset]').forEach(b => b.onclick = () => {
      const now = new Date();
      const day = n => localDateInput(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
      const key = b.dataset.reportPreset;
      if (key === 'custom') {
        c.querySelector('#report-from')?.focus();
        return;
      }
      reportFrom = key === 'yesterday' ? day(1) : key === 'week' ? day(6) : key === 'month' ? localDateInput(new Date(now.getFullYear(), now.getMonth(), 1)) : day(0);
      reportTo = key === 'yesterday' ? day(1) : day(0);
      renderRestaurant();
    });
    c.querySelectorAll('[data-report-section]').forEach(b => b.onclick = () => {
      const key = b.dataset.reportSection;
      if (reportSections.has(key)) reportSections.delete(key);
      else reportSections.add(key);
      renderRestaurant();
    });
    if (reportRangeForm) reportRangeForm.onsubmit = e => {
      e.preventDefault();
      const range = readReportDates();
      if (!range) return;
      reportFrom = range.from;
      reportTo = range.to;
      renderRestaurant();
    };
    if (exportReportButton) exportReportButton.onclick = () => {
      const range = readReportDates();
      if (!range) return;
      reportFrom = range.from;
      reportTo = range.to;
      if (typeof window.exportRestaurantReport !== 'function') {
        toast('Excel export is not available. Refresh the page and try again.');
        return;
      }
      const dayTotals = reportDayTotals(state.orders || [], range.from, range.to);
      window.exportRestaurantReport({
        orders: dayTotals.recent,
        days: dayTotals.days,
        storedDays: dayTotals.stored,
        extra: dayTotals.extra,
        expenses: state.expenses || [],
        restaurantName: profile.name || 'Restaurant',
        ...range
      });
      toast('Excel report downloaded.');
      renderRestaurant();
    };
    const cashMovementForm = c.querySelector('#cash-movement-form');
    if (cashMovementForm) cashMovementForm.onsubmit = async e => {
      e.preventDefault();
      const form = new FormData(cashMovementForm),
        amount = Number(form.get('amount')),
        kind = String(form.get('kind')),
        note = String(form.get('note') || '').trim();
      if (!(amount > 0) || !note) return;
      state.cashMovements = state.cashMovements || [];
      state.cashMovements.push({
        id: 'CASH' + Date.now(),
        kind,
        amount,
        note,
        date: localDateInput(new Date()),
        createdAt: new Date().toISOString()
      });
      if (await persist()) {
        draw();
        toast('Cash movement recorded.');
      }
    };
    const upiForm = c.querySelector('#upi-settings-form');
    if (upiForm) upiForm.onsubmit = async e => {
      e.preventDefault();
      const form = new FormData(upiForm),
        upiId = String(form.get('upiId') || '').trim(),
        upiName = String(form.get('upiName') || '').trim();
      try {
        const saved = await req('/payment-settings', {
          method: 'PUT',
          body: JSON.stringify({
            upiId,
            upiName
          })
        });
        profile.upiId = saved.upiId;
        profile.upiName = saved.upiName;
        draw();
        toast('UPI details saved.');
      } catch (error) {
        toast(error.message);
      }
    };
    const updateTableTotal = () => {
      state.tableCount = (state.tableAreas || []).reduce((n, a) => n + Math.max(0, Number(a.count) || 0), 0);
    };
    const areaCreate = c.querySelector('#area-create-form');
    if (areaCreate) areaCreate.onsubmit = async e => {
      e.preventDefault();
      const name = c.querySelector('#new-area-name').value.trim(),
        count = Number(c.querySelector('#new-area-count').value);
      if (!name || !Number.isInteger(count) || count < 1 || count > 100) {
        toast('Enter an area name and a table count from 1 to 100.');
        return;
      }
      if ((state.tableAreas || []).some(a => a.name.toLowerCase() === name.toLowerCase())) {
        toast('An area with that name already exists.');
        return;
      }
      state.tableAreas = state.tableAreas || [];
      if (state.tableAreas.length >= 20) {
        toast('A restaurant can have up to 20 dining areas.');
        return;
      }
      state.tableAreas.push({
        id: 'A' + Date.now(),
        name,
        count
      });
      updateTableTotal();
      if (await persist()) {
        draw();
        toast('Dining area added');
      }
    };
    c.querySelectorAll('[data-area-form]').forEach(form => form.onsubmit = async e => {
      e.preventDefault();
      const area = (state.tableAreas || []).find(a => String(a.id) === form.dataset.areaForm),
        count = Number(form.querySelector('[data-area-count]').value);
      if (!area || !Number.isInteger(count) || count < 1 || count > 100) {
        toast('Enter a table count from 1 to 100.');
        return;
      }
      const areaChoices = tableChoices().filter(x => x.areaId === area.id),
        activeOrders = (state.orders || []).filter(o => o.type === 'Dine-in' && !['Cancelled', 'Delivered'].includes(o.status) && !(o.status === 'Served' && o.payment === 'Paid'));
      for (const o of activeOrders) {
        const choice = areaChoices.find(x => o.table === x.label || o.table === x.legacyLabel);
        if (choice) {
          const used = Number((o.table.match(/Table ([0-9]+)$/) || [])[1] || 0);
          if (used > count) {
            toast('Finish the active order on ' + o.table + ' before reducing this area.');
            return;
          }
        }
      }
      if (Array.isArray(area.tables) && area.tables.length) {
        const current = tableChoices().filter(x => String(x.areaId) === String(area.id));
        if (count < current.length) {
          const removed = current.slice(count);
          if (activeOrders.some(o => removed.some(x => o.table === x.label || o.table === x.legacyLabel))) {
            toast('Finish active orders on the tables you want to remove.');
            return;
          }
        }
        area.tables = current.slice(0, count).map(x => ({
          ...x.tableData
        }));
        for (let i = area.tables.length; i < count; i++) area.tables.push({
          id: 'T' + Date.now() + '-' + i,
          name: 'Table ' + (i + 1),
          seats: 4,
          shape: 'square'
        });
      }
      area.count = count;
      updateTableTotal();
      if (await persist()) {
        draw();
        toast('Area table count saved');
      }
    });
    c.querySelectorAll('[data-area-add-form]').forEach(form => form.onsubmit = async e => {
      e.preventDefault();
      const area = (state.tableAreas || []).find(x => String(x.id) === form.dataset.areaAddForm),
        data = new FormData(form),
        name = String(data.get('tableName') || '').trim(),
        seats = Number(data.get('seats')),
        shape = String(data.get('shape') || 'square');
      if (!area || !name || !Number.isInteger(seats) || seats < 1 || seats > 50) {
        toast('Enter a table name and seating capacity from 1 to 50.');
        return;
      }
      const current = tableChoices().filter(x => String(x.areaId) === String(area.id));
      if (current.some(x => x.name.toLowerCase() === name.toLowerCase())) {
        toast('That table name is already used in this seating section.');
        return;
      }
      if (current.length >= 100) {
        toast('Each seating section can have up to 100 tables.');
        return;
      }
      area.tables = current.map(x => ({
        ...x.tableData
      }));
      area.tables.push({
        id: 'T' + Date.now(),
        name,
        seats,
        shape
      });
      area.count = area.tables.length;
      updateTableTotal();
      if (await persist()) {
        draw();
        toast(name + ' created');
      }
    });
    c.querySelectorAll('[data-table-start]').forEach(b => b.onclick = () => {
      tableContext = b.dataset.tableStart;
      modalForm('order');
    });
    c.querySelectorAll('[data-cancel-reservation]').forEach(b => b.onclick = async () => {
      const booking = (state.reservations || []).find(x => x.id === b.dataset.cancelReservation);
      if (!booking) return;
      booking.status = 'Cancelled';
      if (await persist()) {
        draw();
        toast('Reservation cancelled');
      }
    });
    c.querySelectorAll('[data-page]').forEach(b => b.onclick = () => {
      page = b.dataset.page;
      draw();
    });
    c.querySelectorAll('[data-modal]').forEach(b => b.onclick = () => modalForm(b.dataset.modal));
    c.querySelectorAll('[data-filter]').forEach(b => b.onclick = () => {
      filter = b.dataset.filter;
      renderRestaurant();
    });
    c.querySelectorAll('[data-channel-filter]').forEach(b => b.onclick = () => {
      channelFilter = b.dataset.channelFilter;
      renderRestaurant();
    });
    c.querySelectorAll('[data-order-view]').forEach(b => b.onclick = () => {
      orderView = b.dataset.orderView;
      channelFilter = 'All';
      filter = 'All';
      renderRestaurant();
    });
    c.querySelectorAll('[data-online-ready]').forEach(b => b.onclick = async () => {
      const o = state.orders.find(x => x.id === b.dataset.onlineReady);
      if (o) {
        o.deliveryStatus = 'Food ready';
        if (o.status === 'Received' || o.status === 'Preparing') o.status = 'Ready';
        if (await persist()) {
          draw();
          toast('Order marked food ready.');
        }
      }
    });
    c.querySelectorAll('[data-delivery-status]').forEach(b => b.onclick = async () => {
      const o = state.orders.find(x => x.id === b.dataset.deliveryStatus);
      if (!o) return;
      const next = prompt('Set delivery status: Pending, Food ready, Dispatched, Delivered, Cancelled', o.deliveryStatus || 'Pending');
      if (next && ['Pending', 'Food ready', 'Dispatched', 'Delivered', 'Cancelled'].includes(next)) {
        o.deliveryStatus = next;
        if (next === 'Delivered') o.status = 'Delivered';
        if (next === 'Cancelled') o.status = 'Cancelled';
        if (await persist()) draw();
      }
    });
    c.querySelectorAll('[data-diet-filter]').forEach(btn => {
      btn.onclick = () => {
        if (btn.dataset.dietFilter === 'all') {
          btn.classList.toggle('active');
          menuDiet = btn.classList.contains('active') ? 'All' : '';
          menuDietFilters = btn.classList.contains('active') ? new Set(['Veg', 'Egg', 'Non-Veg']) : new Set();
          c.querySelectorAll('[data-diet-filter]:not([data-diet-filter="all"])').forEach(b => b.classList.toggle('active', btn.classList.contains('active')));
        } else {
          btn.classList.toggle('active');
          menuDiet = '';
          menuDietFilters.has(btn.dataset.dietFilter) ? menuDietFilters.delete(btn.dataset.dietFilter) : menuDietFilters.add(btn.dataset.dietFilter);
          if (menuDietFilters.size === 3) {
            menuDiet = 'All';
            c.querySelector('[data-diet-filter="all"]').classList.add('active');
          } else {
            c.querySelector('[data-diet-filter="all"]').classList.remove('active');
          }
        }
        renderRestaurant();
      };
    });
    const categorySelect = document.getElementById('menu-category');
    if (categorySelect) categorySelect.onchange = () => {
      menuCategory = categorySelect.value;
      renderRestaurant();
    };
    const availabilitySelect = document.getElementById('menu-availability-filter');
    if (availabilitySelect) availabilitySelect.onchange = () => {
      menuAvailability = availabilitySelect.value;
      renderRestaurant();
    };
    c.querySelectorAll('[data-favorite]').forEach(b => b.onclick = async () => {
      const item = state.menu.find(x => String(x.id) === b.dataset.favorite);
      if (item) {
        item.favorite = !item.favorite;
        if (await persist()) draw();
      }
    });
    c.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => modalForm('menu', state.menu.find(x => String(x.id) === b.dataset.edit)));
    const si = document.getElementById('search');
    if (si) si.oninput = () => {
      search = si.value;
      const p = si.selectionStart;
      renderRestaurant();
      const n = document.getElementById('search');
      n.focus();
      n.setSelectionRange(p, p);
    };
    c.querySelectorAll('[data-available]').forEach(b => b.onclick = async () => {
      const m = state.menu.find(x => x.id === b.dataset.available);
      m.available = m.available === false;
      await persist();
      draw();
    });
    c.querySelectorAll('[data-delete]').forEach(b => b.onclick = async () => {
      if (confirm('Delete this menu item?')) {
        state.menu = state.menu.filter(x => x.id !== b.dataset.delete);
        await persist();
        draw();
      }
    });
    c.querySelectorAll('[data-delete-stock]').forEach(b => b.onclick = async () => {
      if (confirm('Delete inventory item?')) {
        state.inventory = state.inventory.filter(x => x.id !== b.dataset.deleteStock);
        state.stockBatches = (state.stockBatches || []).filter(x => x.inventoryId !== b.dataset.deleteStock);
        await persist();
        draw();
      }
    });
    c.querySelectorAll('[data-restock]').forEach(b => b.onclick = async () => {
      const x = state.inventory.find(y => y.id === b.dataset.restock),
        q = Number(prompt('Quantity received', 10));
      if (q > 0) {
        x.quantity += q;
        await persist();
        draw();
      }
    });
    c.querySelectorAll('[data-pay]').forEach(b => b.onclick = () => {
      const o = state.orders.find(x => x.id === b.dataset.pay);
      if (o) settleOrder(o);
    });
    c.querySelectorAll('[data-change-payment]').forEach(b => b.onclick = () => {
      const o = state.orders.find(x => x.id === b.dataset.changePayment);
      if (o) changeOrderPaymentMethod(o);
    });
    c.querySelectorAll('[data-status]').forEach(b => b.onclick = async () => {
      const o = state.orders.find(x => x.id === b.dataset.status),
        s = prompt('Set status: Held, Received, Preparing, Ready, Served, Delivered, Cancelled', o.status);
      if (s) {
        if (s === 'Cancelled' && o.status !== 'Cancelled' && !o.stockReturned) {
          for (const d of o.stockDeduction || []) {
            const ingredient = state.inventory.find(x => x.id === d.inventoryId);
            if (ingredient) ingredient.quantity = Number(ingredient.quantity || 0) + Number(d.quantity || 0);
            adjustStockBatches(d.batches, 1);
          }
          o.stockReturned = true;
        } else if (o.status === 'Cancelled' && s !== 'Cancelled' && o.stockReturned) {
          for (const d of o.stockDeduction || []) {
            const ingredient = state.inventory.find(x => x.id === d.inventoryId);
            if (ingredient) ingredient.quantity = Number(ingredient.quantity || 0) - Number(d.quantity || 0);
            adjustStockBatches(d.batches, -1);
          }
          o.stockReturned = false;
        }
        o.status = s;
        await persist();
        draw();
      }
    });
    c.querySelectorAll('[data-print]').forEach(b => b.onclick = () => printBill(b.dataset.print));
    c.querySelectorAll('[data-delete-supplier]').forEach(b => b.onclick = async () => {
      if (confirm('Delete this supplier? Purchase history will remain.')) {
        state.suppliers = state.suppliers.filter(x => x.id !== b.dataset.deleteSupplier);
        await persist();
        draw();
      }
    });
    c.querySelectorAll('[data-edit-expense]').forEach(b => b.onclick = () => modalForm('expense', state.expenses.find(x => x.id === b.dataset.editExpense)));
    c.querySelectorAll('[data-delete-expense]').forEach(b => b.onclick = async () => {
      if (confirm('Delete this expense record?')) {
        state.expenses = state.expenses.filter(x => x.id !== b.dataset.deleteExpense);
        await persist();
        draw();
      }
    });
    const expenseFromInput = c.querySelector('#expense-from'),
      expenseToInput = c.querySelector('#expense-to');
    if (expenseFromInput) expenseFromInput.onchange = () => {
      expenseFrom = expenseFromInput.value;
      renderRestaurant();
    };
    if (expenseToInput) expenseToInput.onchange = () => {
      expenseTo = expenseToInput.value;
      renderRestaurant();
    };
    const clearExpenseDates = c.querySelector('#clear-expense-dates');
    if (clearExpenseDates) clearExpenseDates.onclick = () => {
      expenseFrom = '';
      expenseTo = '';
      renderRestaurant();
    };
    const purchaseFromInput = c.querySelector('#purchase-from'),
      purchaseToInput = c.querySelector('#purchase-to');
    if (purchaseFromInput) purchaseFromInput.onchange = () => {
      purchaseFrom = purchaseFromInput.value;
      renderRestaurant();
    };
    if (purchaseToInput) purchaseToInput.onchange = () => {
      purchaseTo = purchaseToInput.value;
      renderRestaurant();
    };
    const clearPurchaseDates = c.querySelector('#clear-purchase-dates');
    if (clearPurchaseDates) clearPurchaseDates.onclick = () => {
      purchaseFrom = '';
      purchaseTo = '';
      renderRestaurant();
    };
    c.querySelectorAll('[data-staff-toggle]').forEach(b => b.onclick = async () => {
      const x = (state.staff || []).find(y => y.id === b.dataset.staffToggle);
      if (!x) return;
      try {
        await req('/staff/' + encodeURIComponent(x.id), {
          method: 'PATCH',
          body: JSON.stringify({
            permissions: x.permissions,
            active: b.dataset.active === 'false'
          })
        });
        state.staff = await req('/staff');
        draw();
      } catch (e) {
        toast(e.message);
      }
    });
    c.querySelectorAll('[data-staff-edit]').forEach(b => b.onclick = () => {
      const x = (state.staff || []).find(y => y.id === b.dataset.staffEdit);
      if (x) editStaffAccess(x);
    });
    c.querySelectorAll('[data-staff-reset]').forEach(b => b.onclick = async () => {
      const x = (state.staff || []).find(y => y.id === b.dataset.staffReset);
      if (!x || !confirm('Generate a new temporary password for ' + x.name + '?')) return;
      try {
        const d = await req('/staff/' + encodeURIComponent(x.id) + '/reset-password', {
          method: 'POST'
        });
        state.staff = await req('/staff');
        showStaffPassword(x, d.temporaryPassword);
      } catch (e) {
        toast(e.message);
      }
    });
    c.querySelectorAll('[data-staff-delete]').forEach(b => b.onclick = async () => {
      const x = (state.staff || []).find(y => y.id === b.dataset.staffDelete);
      if (!x || !confirm('Remove staff account ' + x.name + '?')) return;
      try {
        await req('/staff/' + encodeURIComponent(x.id), {
          method: 'DELETE'
        });
        state.staff = await req('/staff');
        draw();
      } catch (e) {
        toast(e.message);
      }
    });
    c.querySelectorAll('[data-kot]').forEach(b => b.onclick = () => printKOT(b.dataset.kot));
  }
  function showStaffPassword(x, password) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<section class="modal"><div class="modal-head"><h2>Temporary staff password</h2><button type="button" class="close">×</button></div><p>${esc(x.name)} · ${esc(x.username)}</p><label class="field">Temporary password<input id="staff-temp" readonly value="${esc(password)}"></label><p class="sub">This password is shown once. The staff member must choose a new one at sign-in.</p><div class="modal-actions"><button type="button" class="btn soft" id="copy-temp">Copy</button><button type="button" class="btn primary close">Done</button></div></section>`;
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(b => b.onclick = () => bg.remove());
    bg.querySelector('#copy-temp').onclick = async () => {
      try {
        await navigator.clipboard.writeText(password);
        toast('Temporary password copied');
      } catch {
        bg.querySelector('#staff-temp').select();
      }
    };
  }
  function modalForm(kind, item) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    const finish = async fn => {
      if (await fn()) {
        bg.remove();
        tableContext = '';
        draw();
      }
    };
    if (kind === 'reservation') {
      const options = tableChoices();
      bg.innerHTML = `<form class="modal" id="reservation-form"><div class="modal-head"><div><h2>Book a restaurant table</h2><p class="sub">Record an in-house reservation for a guest.</p></div><button type="button" class="close">×</button></div><div class="form-grid"><label class="field">Guest name<input name="customer" required maxlength="80"></label><label class="field">Phone<input name="phone" type="tel" inputmode="numeric" required placeholder="10-digit mobile number"></label><label class="field">Confirmation<select name="confirmationChannel"><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option><option value="none">No message</option></select></label><label class="field">Date<input name="date" type="date" min="${new Date().toISOString().slice(0, 10)}" value="${new Date().toISOString().slice(0, 10)}" required></label><label class="field">Time<input name="time" type="time" value="19:00" required></label><label class="field">Table<select name="tableLabel">${options.map(x => `<option value="${esc(x.label)}">${esc(x.label)} · ${x.seats} seats</option>`).join('')}</select></label><label class="field">Guests<input name="guests" type="number" min="1" max="50" value="2" required></label><label class="field full message-consent"><input name="messageConsent" type="checkbox"> Guest agreed to receive a reservation confirmation by the selected channel.</label><label class="field full">Notes<input name="notes" maxlength="240" placeholder="Occasion or seating request"></label></div><div class="error" id="reservation-error" role="alert"></div><div class="modal-actions"><button type="button" class="btn soft close">Close</button><button class="btn primary">Save reservation</button></div></form>`;
      document.body.append(bg);
      bg.querySelectorAll('.close').forEach(b => b.onclick = () => bg.remove());
      bg.onclick = e => {
        if (e.target === bg) bg.remove();
      };
      bg.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget)),
          error = bg.querySelector('#reservation-error'),
          conflict = (state.reservations || []).some(r => r.status !== 'Cancelled' && r.tableLabel === data.tableLabel && r.date === data.date && r.time === data.time);
        if (conflict) {
          error.textContent = 'That table is already reserved for this time.';
          return;
        }
        state.reservations = state.reservations || [];
        const messageConsent = Boolean(data.messageConsent);
        delete data.messageConsent;
        const reservation = {
          id: 'RES' + Date.now(),
          ...data,
          guests: Number(data.guests),
          status: 'Booked',
          confirmationConsent: messageConsent,
          createdAt: new Date().toISOString()
        };
        state.reservations.push(reservation);
        if (await persist()) {
          let notice = 'Reservation saved.';
          if (reservation.confirmationChannel !== 'none') {
            if (!reservation.confirmationConsent) notice += ' Confirmation not sent: record the guest’s consent first.';else {
              try {
                await req('/notifications/reservation', {
                  method: 'POST',
                  body: JSON.stringify({
                    id: reservation.id
                  })
                });
                notice += ' Confirmation queued.';
              } catch (error) {
                notice += ' Confirmation not sent: ' + error.message;
              }
            }
          }
          bg.remove();
          draw();
          toast(notice);
        }
      };
    } else if (kind === 'menu') {
      const m = item || {};
      let image = m.image || '',
        recipe = (m.recipe || []).map(x => ({
          ...x
        }));
      bg.innerHTML = `<form class="modal" id="form"><div class="modal-head"><h2>${item ? 'Edit' : 'Add'} menu item</h2><button type="button" class="close">×</button></div><div class="form-grid"><label class="field full">Dish name<input id="name" value="${esc(m.name)}" required></label><label class="field">Category<select id="category">${[...new Set([...['Rice', 'Noodles', 'Soup', 'Dishes', 'Chopsuey', 'Spring Roll', 'Kepsa', 'Cold Drinks', 'Extras', 'Water'], ...state.menu.map(x => x.category).filter(Boolean)])].map(x => `<option value="${esc(x)}" ${(m.category || 'Rice') === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label><label class="field">Billing shortcut<input id="short-code" value="${esc(m.shortCode || '')}" maxlength="12" placeholder="e.g. 72 or GS"></label><label class="field">Selling unit<select id="menu-unit">${['portion', 'plate', 'piece', 'kg', 'g', 'litre', 'ml', 'bottle', 'pack'].map(x => `<option value="${x}" ${(m.unit || 'portion') === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><fieldset class="field full menu-variants-choices"><legend>Available variants</legend><p class="sub">Select which types customers can choose. Set individual prices for each.</p><label><input type="checkbox" name="variant-veg" class="variant-toggle" data-variant="veg" ${m.variants?.some(v => v.key === 'veg') ? 'checked' : ''}> Veg</label><label><input type="checkbox" name="variant-egg" class="variant-toggle" data-variant="egg" ${m.variants?.some(v => v.key === 'egg') ? 'checked' : ''}> Egg</label><label><input type="checkbox" name="variant-chicken" class="variant-toggle" data-variant="chicken" ${m.variants?.some(v => v.key === 'chicken') ? 'checked' : ''}> Non-Veg</label></fieldset><div id="variant-prices"><div id="veg-prices" class="variant-price-section" ${!m.variants?.some(v => v.key === 'veg') ? 'hidden' : ''}><h4>Veg</h4><div class="form-grid"><label class="field">Half (₹)<input id="veg-half" type="number" min="1" value="${m.variants?.find(v => v.key === 'veg')?.half ?? ''}"></label><label class="field">Full (₹)<input id="veg-full" type="number" min="1" value="${m.variants?.find(v => v.key === 'veg')?.full ?? ''}"></label></div></div><div id="egg-prices" class="variant-price-section" ${!m.variants?.some(v => v.key === 'egg') ? 'hidden' : ''}><h4>Egg</h4><div class="form-grid"><label class="field">Half (₹)<input id="egg-half" type="number" min="1" value="${m.variants?.find(v => v.key === 'egg')?.half ?? ''}"></label><label class="field">Full (₹)<input id="egg-full" type="number" min="1" value="${m.variants?.find(v => v.key === 'egg')?.full ?? ''}"></label></div></div><div id="chicken-prices" class="variant-price-section" ${!m.variants?.some(v => v.key === 'chicken') ? 'hidden' : ''}><h4>Chicken</h4><div class="form-grid"><label class="field">Half (₹)<input id="chicken-half" type="number" min="1" value="${m.variants?.find(v => v.key === 'chicken')?.half ?? ''}"></label><label class="field">Full (₹)<input id="chicken-full" type="number" min="1" value="${m.variants?.find(v => v.key === 'chicken')?.full ?? ''}"></label></div></div></div><label class="field" id="single-price-field" ${m.variants && m.variants.length ? 'hidden' : ''}>Price (₹)<input id="price" type="number" min="1" value="${m.price || ''}"></label><div class="field full menu-channel-choices"><span class="menu-channel-label">Available for</span>${[['Dine-in', 'Dine-in'], ['Delivery', 'Delivery'], ['Takeaway', 'Pickup']].map(([value, label]) => `<label><input type="checkbox" name="menu-channel" value="${value}" ${!Array.isArray(m.channels) || m.channels.includes(value) ? 'checked' : ''}> ${label}</label>`).join('')}</div><label class="field full menu-tax-exempt"><input type="checkbox" id="tax-exempt" ${m.taxExempt ? 'checked' : ''}> Exempt this item from GST</label><label class="field menu-flag"><input type="checkbox" id="menu-favorite" ${m.favorite ? 'checked' : ''}> Show in favorites</label><label class="field full">Dish image<input id="image" type="file" accept="image/jpeg,image/png,image/webp"><small>Optional · JPG, PNG, or WebP · up to 1.5 MB</small></label><div class="image-preview full" id="image-preview">${image ? `<img src="${esc(image)}" alt="Menu item preview" id="image-preview-img" >` : ''}</div><button type="button" class="btn soft full" id="remove-image" ${image ? '' : 'hidden'}>Remove dish image</button></div><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Save menu item</button></div></form>`;
      const singlePriceField = bg.querySelector('#single-price-field');
      bg.querySelectorAll('.variant-toggle').forEach(checkbox => {
        const section = bg.querySelector(`#${checkbox.dataset.variant}-prices`),
          sync = () => {
            if (section) section.hidden = !checkbox.checked;
            const anyChecked = !!bg.querySelector('.variant-toggle:checked');
            if (singlePriceField) singlePriceField.hidden = anyChecked;
          };
        checkbox.onchange = sync;
        sync();
      });
      // if the existing photo link is dead, hide it and clear so saving auto-fixes it
      {
        const prevImg = bg.querySelector('#image-preview img');
        if (prevImg) prevImg.onerror = function () {
          this.hidden = true;
          bg.querySelector('#remove-image').hidden = true;
          image = '';
        };
      }
      bg.querySelector('#image').onchange = () => {
        const file = bg.querySelector('#image').files[0];
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          toast('Choose a JPG, PNG, or WebP image.');
          bg.querySelector('#image').value = '';
          return;
        }
        if (file.size > 1572864) {
          toast('Image must be 1.5 MB or smaller.');
          bg.querySelector('#image').value = '';
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          image = reader.result;
          bg.querySelector('#image-preview').innerHTML = `<img src="${image}" alt="Menu item preview">`;
          bg.querySelector('#remove-image').hidden = false;
        };
        reader.readAsDataURL(file);
      };
      bg.querySelector('#remove-image').onclick = () => {
        image = '';
        bg.querySelector('#image-preview').innerHTML = '';
        bg.querySelector('#remove-image').hidden = true;
        bg.querySelector('#image').value = '';
      };
      bg.querySelector('form').onsubmit = e => {
        e.preventDefault();
        finish(async () => {
          const shortCode = bg.querySelector('#short-code').value.trim().toUpperCase();
          if (shortCode && state.menu.some(y => y.id !== m.id && String(y.shortCode || '').toUpperCase() === shortCode)) {
            toast('That billing shortcut is already assigned to another item.');
            return false;
          }
          const variantCheckboxes = {
              veg: bg.querySelector('[name="variant-veg"]'),
              egg: bg.querySelector('[name="variant-egg"]'),
              chicken: bg.querySelector('[name="variant-chicken"]')
            },
            enabledVariants = [];
          if (variantCheckboxes.veg?.checked) {
            const vegHalf = Number(bg.querySelector('#veg-half').value),
              vegFull = Number(bg.querySelector('#veg-full').value);
            if (!vegHalf && !vegFull) {
              toast('Enter a price for Veg variant.');
              return false;
            }
            enabledVariants.push({
              key: 'veg',
              label: m.variants?.find(v => v.key === 'veg')?.label || 'Veg',
              diet: 'Veg',
              half: vegHalf || null,
              full: vegFull || null
            });
          }
          if (variantCheckboxes.egg?.checked) {
            const eggHalf = Number(bg.querySelector('#egg-half').value),
              eggFull = Number(bg.querySelector('#egg-full').value);
            if (!eggHalf && !eggFull) {
              toast('Enter a price for Egg variant.');
              return false;
            }
            enabledVariants.push({
              key: 'egg',
              label: 'Egg',
              diet: 'Egg',
              half: eggHalf || null,
              full: eggFull || null
            });
          }
          if (variantCheckboxes.chicken?.checked) {
            const chickenHalf = Number(bg.querySelector('#chicken-half').value),
              chickenFull = Number(bg.querySelector('#chicken-full').value);
            if (!chickenHalf && !chickenFull) {
              toast('Enter a price for Non-Veg variant.');
              return false;
            }
            enabledVariants.push({
              key: 'chicken',
              label: 'Chicken',
              diet: 'Non-Veg',
              half: chickenHalf || null,
              full: chickenFull || null
            });
          }
          const anyVariantChecked = variantCheckboxes.veg?.checked || variantCheckboxes.egg?.checked || variantCheckboxes.chicken?.checked;
          if (anyVariantChecked && enabledVariants.length === 0) {
            toast('Enter prices for all selected variants.');
            return false;
          }
          const regularPrice = Number(bg.querySelector('#price')?.value) || 0;
          if (!anyVariantChecked && !regularPrice) {
            toast('Enter a price for this item.');
            return false;
          }
          const variantDiet = enabledVariants.length > 0 ? enabledVariants.every(v => v.diet === 'Veg') ? 'Veg' : enabledVariants.some(v => v.diet === 'Non-Veg') ? 'Non-Veg' : 'Veg' : 'Veg',
            minPrice = enabledVariants.length > 0 ? Math.min(...enabledVariants.map(v => Number(v.full ?? v.half ?? 0)).filter(p => p > 0)) : regularPrice,
            x = {
              id: m.id || 'M' + Date.now(),
              name: bg.querySelector('#name').value.trim(),
              category: bg.querySelector('#category').value.trim(),
              shortCode,
              unit: bg.querySelector('#menu-unit').value,
              channels: [...bg.querySelectorAll('[name="menu-channel"]:checked')].map(y => y.value),
              taxExempt: bg.querySelector('#tax-exempt').checked,
              diet: variantDiet,
              variants: enabledVariants.length > 0 ? enabledVariants : undefined,
              price: minPrice,
              cheeseExtra: 0,
              image,
              recipe,
              available: true,
              favorite: bg.querySelector("#menu-favorite").checked,
              menuRev: m.menuRev,
              styles: m.styles,
              priceTitle: m.priceTitle
            };
          if (!x.channels.length) {
            toast('Select at least one order type for this dish.');
            return false;
          }
          if (m.id) state.menu = state.menu.map(y => y.id === m.id ? x : y);else state.menu.push(x);
          return persist();
        });
      };
    } else if (kind === 'supplier') {
      bg.innerHTML = `<form class="modal" id="form"><div class="modal-head"><h2>Add supplier</h2><button type="button" class="close">×</button></div><div class="form-grid"><label class="field full">Supplier name<input id="name" required></label><label class="field">Contact person<input id="contact"></label><label class="field">Phone<input id="phone" type="tel"></label><label class="field full">Email<input id="email" type="email"></label><label class="field">GSTIN<input id="gstin" maxlength="15" placeholder="Optional supplier GSTIN"></label><label class="field full">Address<input id="address"></label></div><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Save supplier</button></div></form>`;
      bg.querySelector('form').onsubmit = e => {
        e.preventDefault();
        finish(async () => {
          state.suppliers.push({
            id: 'SUP' + Date.now(),
            name: bg.querySelector('#name').value.trim(),
            contact: bg.querySelector('#contact').value.trim(),
            phone: bg.querySelector('#phone').value.trim(),
            email: bg.querySelector('#email').value.trim(),
            address: bg.querySelector('#address').value.trim(),
            gstin: bg.querySelector('#gstin').value.trim().toUpperCase()
          });
          return persist();
        });
      };
    } else if (kind === 'expense') {
      bg.innerHTML = `<form class="modal" id="form"><div class="modal-head"><h2>${item ? 'Edit' : 'Record'} expense</h2><button type="button" class="close">×</button></div><div class="form-grid"><label class="field">Date<input id="date" type="date" value="${item?.date || new Date().toISOString().slice(0, 10)}" required></label><label class="field">Category<select id="category">${['Rent', 'Utilities', 'Payroll', 'Transport', 'Maintenance', 'Packaging', 'Other'].map(x => `<option ${item?.category === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="field full">Description<input id="description" value="${esc(item?.description || '')}" required></label><label class="field">Amount (₹)<input id="amount" type="number" min="0.01" step="0.01" value="${item?.amount ?? ''}" required></label><label class="field">Paid by<select id="method">${['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'].map(x => `<option ${item?.paymentMethod === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="field full">Paid to / person<input id="person" value="${esc(item?.person || '')}" placeholder="Payee, employee, or vendor"></label></div><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Save expense</button></div></form>`;
      bg.querySelector('form').onsubmit = e => {
        e.preventDefault();
        finish(async () => {
          const amount = Number(bg.querySelector('#amount').value);
          if (amount <= 0) {
            toast('Enter an expense amount above zero.');
            return false;
          }
          const expense = {
            id: item?.id || 'EXP' + Date.now(),
            date: bg.querySelector('#date').value,
            category: bg.querySelector('#category').value,
            description: bg.querySelector('#description').value.trim(),
            amount,
            paymentMethod: bg.querySelector('#method').value,
            person: bg.querySelector('#person').value.trim()
          };
          if (item) state.expenses = state.expenses.map(x => x.id === item.id ? expense : x);else state.expenses.push(expense);
          return persist();
        });
      };
    } else if (kind === 'purchase') {
      if (!state.inventory.length || !state.suppliers.length) {
        toast('Add at least one supplier and one inventory item first.');
        bg.remove();
        return;
      }
      bg.innerHTML = `<form class="modal" id="form"><div class="modal-head"><h2>Receive a purchase</h2><button type="button" class="close">×</button></div><div class="form-grid"><label class="field">Date<input id="date" type="date" value="${new Date().toISOString().slice(0, 10)}" required></label><label class="field">Supplier<select id="supplier">${state.suppliers.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label><label class="field full">Inventory item<select id="item">${state.inventory.map(x => `<option value="${x.id}">${esc(x.name)} (${esc(x.unit)})</option>`).join('')}</select></label><label class="field">Quantity received<input id="qty" type="number" min="0.001" step="0.001" required></label><label class="field">Unit cost before GST (₹)<input id="cost" type="number" min="0" step="0.01" required></label><label class="field">Invoice number<input id="invoice-number" maxlength="60" placeholder="Supplier invoice"></label><label class="field">Supplier GSTIN<input id="gstin" maxlength="15" value="${esc(state.suppliers[0]?.gstin || '')}" placeholder="Optional"></label><label class="field">GST rate (%)<input id="gst-rate" type="number" min="0" max="100" step="0.01" value="0"></label><label class="field">Paid by<select id="payment-method"><option>Cash</option><option>UPI</option><option>Card</option><option>Bank transfer</option><option>Other</option></select></label><label class="field full">Notes / reference<input id="reference"></label></div><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Receive stock</button></div></form>`;
      const supplierSelect = bg.querySelector('#supplier'),
        purchaseGstin = bg.querySelector('#gstin');
      if (supplierSelect && purchaseGstin) supplierSelect.onchange = () => {
        const selected = state.suppliers.find(x => x.id === supplierSelect.value);
        purchaseGstin.value = selected?.gstin || '';
      };
      bg.querySelector('form').onsubmit = e => {
        e.preventDefault();
        finish(async () => {
          const item = state.inventory.find(x => x.id === bg.querySelector('#item').value),
            supplier = state.suppliers.find(x => x.id === bg.querySelector('#supplier').value),
            quantity = Number(bg.querySelector('#qty').value),
            unitCost = Number(bg.querySelector('#cost').value),
            gstRate = Math.min(100, Math.max(0, Number(bg.querySelector('#gst-rate').value) || 0));
          if (!item || !supplier || quantity <= 0 || unitCost < 0 || gstRate > 100) {
            toast('Check supplier, item, quantity, unit cost, and GST rate.');
            return false;
          }
          const baseAmount = quantity * unitCost,
            taxAmount = Math.round(baseAmount * gstRate) / 100,
            totalAmount = Math.round((baseAmount + taxAmount) * 100) / 100,
            oldQty = Number(item.quantity) || 0;
          item.cost = oldQty + quantity > 0 ? (oldQty * (Number(item.cost) || 0) + quantity * unitCost) / (oldQty + quantity) : unitCost;
          item.quantity = oldQty + quantity;
          state.purchases.push({
            id: 'PUR' + Date.now(),
            date: bg.querySelector('#date').value,
            supplierId: supplier.id,
            supplierName: supplier.name,
            itemId: item.id,
            itemName: item.name,
            unit: item.unit,
            quantity,
            unitCost,
            invoiceNumber: bg.querySelector('#invoice-number').value.trim(),
            gstin: purchaseGstin.value.trim().toUpperCase(),
            gstRate,
            taxAmount,
            totalAmount,
            paymentMethod: bg.querySelector('#payment-method').value,
            reference: bg.querySelector('#reference').value.trim()
          });
          return persist();
        });
      };
    } else if (kind === 'staff') {
      const choices = [['billing', 'Billing & POS'], ['orders', 'Order management'], ['payments', 'Payments'], ['menu', 'Menu management'], ['inventory', 'Inventory management'], ['purchases', 'Suppliers & purchases'], ['expenses', 'Expense tracking'], ['reports', 'Sales reports']].filter(([k]) => ['billing', 'orders', 'reports'].includes(k) || featureEnabled(k));
      bg.innerHTML = `<form class="modal" id="form"><div class="modal-head"><div><h2>Add staff account</h2><p class="sub">Staff get their own login and only the permissions selected below.</p></div><button type="button" class="close">×</button></div><div class="form-grid"><label class="field full">Full name<input id="name" required></label><label class="field">Email<input id="email" type="email" required></label><label class="field">Username<input id="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9._\-]{3,32}" required></label><fieldset class="field full permission-choices"><legend>Permissions</legend>${choices.map(([key, label]) => `<label><input type="checkbox" value="${key}" name="permission"> ${label}</label>`).join('')}</fieldset><div class="error full" id="staff-error" role="alert"></div></div><div class="modal-actions"><button type="button" class="btn soft close">Cancel</button><button class="btn primary">Create staff account</button></div></form>`;
      bg.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const permissions = [...bg.querySelectorAll('[name="permission"]:checked')].map(x => x.value),
          err = bg.querySelector('#staff-error');
        if (!permissions.length) {
          err.textContent = 'Choose at least one permission.';
          return;
        }
        try {
          const d = await req('/staff', {
            method: 'POST',
            body: JSON.stringify({
              name: bg.querySelector('#name').value.trim(),
              email: bg.querySelector('#email').value.trim(),
              username: bg.querySelector('#username').value.trim(),
              permissions
            })
          });
          state.staff = await req('/staff');
          bg.innerHTML = `<section class="modal"><div class="modal-head"><h2>Staff account created</h2><button type="button" class="close">×</button></div><p>${esc(d.staff.name)} · ${esc(d.staff.email)}</p><p>Username: <b>${esc(d.staff.username)}</b></p><label class="field">Temporary password<input id="staff-temp" readonly value="${esc(d.staff.temporaryPassword)}"></label><p class="sub">Share this once. The staff member must set a personal password on first login.</p><div class="modal-actions"><button type="button" class="btn soft" id="copy-staff">Copy credentials</button><button type="button" class="btn primary close">Done</button></div></section>`;
          bg.querySelectorAll('.close').forEach(x => x.onclick = () => {
            bg.remove();
            draw();
          });
          bg.querySelector('#copy-staff').onclick = async () => {
            try {
              await navigator.clipboard.writeText(`Username: ${d.staff.username}\nEmail: ${d.staff.email}\nTemporary password: ${d.staff.temporaryPassword}`);
              toast('Staff credentials copied');
            } catch {
              bg.querySelector('#staff-temp').select();
            }
          };
        } catch (x) {
          err.textContent = x.message;
        }
      };
    } else if (kind === 'inventory') {
      const categories = ['Grains & pulses', 'Dairy', 'Oils & condiments', 'Vegetables', 'Meat & poultry', 'Seafood', 'Beverages', 'Bakery', 'Frozen', 'Cleaning', 'Other'];
      bg.innerHTML = '<form class="modal inventory-batch-modal" id="form"><div class="modal-head"><div><h2>Add grocery stock batch</h2><p class="sub">Record each delivery separately for expiry and purchase tracking.</p></div><button type="button" class="close">×</button></div><div class="form-grid"><label class="field full">Grocery / stock name<input id="name" placeholder="Rice, milk, cooking oil..." required></label><label class="field">Category<select id="category">' + categories.map(x => '<option>' + x + '</option>').join('') + '</select></label><label class="field">Quantity<input id="qty" type="number" min="0.001" step="0.001" value="1" required></label><label class="field">Unit<select id="unit"><option>kg</option><option>g</option><option>l</option><option>ml</option><option>pcs</option><option>pack</option><option>box</option></select></label><label class="field">Low-stock alert at<input id="reorder" type="number" min="0" step="0.001" value="1"></label><label class="field">Received on<input id="received" type="date" value="' + new Date().toISOString().slice(0, 10) + '" required></label><label class="field">Expiry date <small>Optional</small><input id="expiry" type="date"></label><label class="field">Supplier / shop<input id="supplier" placeholder="Supplier name"></label><label class="field">Total purchase cost (₹)<input id="cost" type="number" min="0" step="0.01" value="0"></label><label class="field">Payment method<select id="payment-method"><option>Cash</option><option>UPI</option><option>Bank transfer</option><option>Credit</option><option>Other</option></select></label><label class="field full">Notes / invoice reference<input id="notes" maxlength="200" placeholder="Receipt number or optional notes"></label></div><div class="error" id="inventory-error" role="alert"></div><div class="modal-actions"><button type="button" class="btn soft close">Close</button><button class="btn primary">Add stock batch</button></div></form>';
      bg.querySelector('form').onsubmit = e => {
        e.preventDefault();
        finish(async () => {
          const name = bg.querySelector('#name').value.trim(),
            category = bg.querySelector('#category').value,
            quantity = Number(bg.querySelector('#qty').value),
            unit = bg.querySelector('#unit').value,
            reorderLevel = Math.max(0, Number(bg.querySelector('#reorder').value) || 0),
            totalCost = Math.max(0, Number(bg.querySelector('#cost').value) || 0),
            existing = state.inventory.find(x => x.name.toLowerCase() === name.toLowerCase());
          if (!name || !Number.isFinite(quantity) || quantity <= 0) {
            bg.querySelector('#inventory-error').textContent = 'Enter a stock name and a quantity greater than zero.';
            return false;
          }
          if (existing && existing.unit !== unit) {
            bg.querySelector('#inventory-error').textContent = 'This ingredient already uses ' + existing.unit + '. Choose the same unit to keep recipe quantities accurate.';
            return false;
          }
          let item = existing;
          if (item) {
            const previousQuantity = Number(item.quantity) || 0;
            item.cost = (previousQuantity * Number(item.cost || 0) + totalCost) / (previousQuantity + quantity);
            item.quantity = previousQuantity + quantity;
            item.category = category;
            item.reorderLevel = reorderLevel;
          } else {
            item = {
              id: 'I' + Date.now(),
              name,
              category,
              quantity,
              unit,
              reorderLevel,
              cost: totalCost / quantity
            };
            state.inventory.push(item);
          }
          state.stockBatches = state.stockBatches || [];
          state.stockBatches.push({
            id: 'B' + Date.now(),
            inventoryId: item.id,
            name,
            category,
            quantity,
            unit,
            reorderLevel,
            receivedDate: bg.querySelector('#received').value,
            expiryDate: bg.querySelector('#expiry').value || '',
            supplier: bg.querySelector('#supplier').value.trim(),
            totalCost,
            remainingQuantity: quantity,
            paymentMethod: bg.querySelector('#payment-method').value,
            notes: bg.querySelector('#notes').value.trim(),
            createdAt: new Date().toISOString()
          });
          return persist();
        });
      };
    } else {
      bg.className = 'modal-bg pos-modal-bg';
      const orderable = state.menu.filter(x => x.available !== false),
        portions = m => m?.prices ? Object.entries(m.prices).filter(([, v]) => v != null).map(([k, v]) => [k, Number(v)]) : m ? [['regular', Number(m.price)]] : [],
        cart = [];
      let replacingTableOrder = false,
        postSaveAction = 'save',
        currentBillTotal = 0;
      const orderReference = 'HG-' + Date.now().toString().slice(-6);
      const tableField = featureEnabled('tableService') ? '<label class="field" id="table-field">Table<select id="table">' + tableChoices().map(x => '<option value="' + esc(x.label) + '" ' + (x.label === tableContext ? 'selected' : '') + '>' + esc(x.label) + '</option>').join('') + '</select></label><label class="field">Guests<input id="guest-count" type="number" min="1" max="100" value="1"></label>' : '';
      let holdRequested = false,
        splitEnabled = false;
      bg.innerHTML = `<form class="modal pos-modal" id="form"><div class="modal-head"><h2>Create order & bill</h2><button type="button" class="close">×</button></div><div class="pos-step-banner"><span class="pos-step-pill" id="pos-step-number">STEP 1 OF 2</span><div><b id="pos-step-title">Choose dishes</b><span id="pos-step-hint">Search the menu and add dishes to the cart.</span></div></div><div class="pos-service-bar"><div class="pos-service-tabs" role="tablist" aria-label="Order type">${featureEnabled('tableService') ? '<button type="button" class="active" data-service-type="Dine-in">Dine In</button>' : ''}<button type="button" data-service-type="Takeaway">Take Away</button>${featureEnabled('delivery') ? '<button type="button" data-service-type="Delivery">Delivery</button>' : ''}<select id="type" class="pos-hidden-select">${featureEnabled('tableService') ? '<option>Dine-in</option>' : ''}<option>Takeaway</option>${featureEnabled('delivery') ? '<option>Delivery</option>' : ''}</select></div><div class="pos-service-fields">${tableField}${featureEnabled('customerDetails') ? '<label class="field">Customer<input id="customer" value="Walk-in" placeholder="Guest name"></label><label class="field">Phone<input id="customer-phone" type="tel" inputmode="numeric" placeholder="10-digit mobile number"></label><label class="field">Order note<input id="order-note" maxlength="200" placeholder="Kitchen note"></label>' : ''}${featureEnabled('delivery') ? '<label class="field" id="address-field">Delivery address<input id="address" placeholder="Delivery address"></label>' : ''}<details class="pos-extra-details"><summary>More order options</summary><div class="pos-extra-fields"><div class="pos-customer-fields">${featureEnabled('customerDetails') ? '<label class="field">Confirmation<select id="confirmation-channel"><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option><option value="none">No message</option></select></label><label class="pos-check"><input id="message-consent" type="checkbox"> Guest agreed to receive confirmation</label>' : ''}</div><div class="order-schedule-controls"><label class="field">Order timing<select id="order-kind"><option value="current">Current order</option><option value="advance">Advance order</option></select></label><label class="field" id="scheduled-for-field" hidden>Scheduled date and time<input id="scheduled-for" type="datetime-local"></label></div><div class="pos-channel-fields"><label class="field">Order source<select id="order-source"><option value="POS">Restaurant POS</option><option value="Zomato">Zomato</option><option value="Swiggy">Swiggy</option></select></label><label class="field" id="external-order-id-field" hidden>Marketplace order ID<input id="external-order-id" maxlength="80" placeholder="Enter the ID shown in the partner app"></label><p class="sub channel-manual-note" id="channel-manual-note" hidden>Enter this order from the partner app for now. Live syncing will be enabled after approved API access is configured.</p></div></div></details></div></div><div class="pos-table-order" id="open-table-order" hidden></div><div class="pos-order-layout"><section class="pos-menu-panel"><div class="pos-display-mode" role="group" aria-label="Billing screen layout"><span>Billing layout</span><button type="button" data-pos-layout="touch">Touchscreen</button><button type="button" data-pos-layout="keyboard">Keyboard</button></div><div class="pos-search-row"><label class="field">Search menu<input id="menu-search" placeholder="Search dishes..." autocomplete="off"></label><label class="field">Short code<input id="item-short-code" placeholder="Item code" autocomplete="off"></label></div><select id="order-category" class="pos-hidden-select"><option value="All">All categories</option>${[...new Set(orderable.map(x => x.category).filter(Boolean))].map(x => '<option value="' + esc(x) + '">' + esc(x) + '</option>').join('')}</select><label class="field pos-hidden-select"><span>Menu item</span><select id="item">${orderable.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + ' · ' + money(x.price) + '</option>').join('')}</select></label><div class="pos-catalog-layout"><nav class="pos-category-list"><button type="button" class="active" data-pos-category="All">All items</button>${[...new Set(orderable.map(x => x.category).filter(Boolean))].map(x => '<button type="button" data-pos-category="' + esc(x) + '">' + esc(x) + '</button>').join('')}</nav><div class="pos-catalog-content"><div class="pos-favorites"><b>Favorites</b><div class="quick-items">${orderable.filter(x => x.favorite).map(x => '<button type="button" class="btn soft" data-quick-item="' + esc(x.id) + '">' + esc(x.name) + '</button>').join('') || '<span class="sub">Mark popular dishes as favorites in Menu.</span>'}</div></div><div class="pos-menu-grid" id="menu-item-grid">${orderable.map(x => '<button type="button" class="pos-menu-tile" data-pos-item="' + esc(x.id) + '">' + (x.image ? '<img class="pos-menu-image" src="' + esc(x.image) + '" alt="" loading="lazy" onerror="this.hidden=true">' : '') + '<b>' + esc(x.name) + '</b><small><span class="pos-item-price">' + money(x.price) + '</span>' + (x.shortCode ? '<span class="pos-item-code">' + esc(x.shortCode) + '</span>' : '') + '</small></button>').join('') || '<div class="empty">Add menu items in Menu first.</div>'}</div></div></div><div class="pos-item-options"><label class="field">Size<select id="size"></select></label><label class="field" id="cheese-field" hidden>Cheese extra<input id="cheese" type="checkbox"></label><label class="field">Quantity<input id="qty" type="number" min="1" value="1"></label><button type="button" class="btn primary" id="add-line">Add to bill</button></div></section><section class="pos-cart-panel"><div class="pos-cart-heading"><div><h3 id="cart-heading-title">Current bill</h3><span id="cart-heading-subtitle">Items and quantities</span></div><span class="badge ready" id="cart-count">0 items</span></div><div id="bill-lines" class="bill-lines"><div class="empty">Tap a dish to add it to this bill.</div></div><div class="pos-discount-controls"><label class="field">Offer<select id="discount-type"><option value="amount">Discount amount (₹)</option><option value="percent">Discount percent (%)</option><option value="bogo">Buy 1 Get 1</option><option value="complimentary">Complimentary bill</option></select></label><button type="button" class="btn soft" id="bogo-offer" title="Buy one item and get a second of the same item free. The discount applies to each pair.">BOGO Offer</button><label class="pos-check"><input id="promo-complimentary" type="checkbox"> Complimentary</label><div class="field" id="discount-value-field"><label class="discount-value-label" for="discount-value">Discount amount (₹)</label><input id="discount-value" type="number" min="0" step="0.01" value="0"><div class="discount-presets" id="discount-presets" aria-label="Quick discount amounts"></div></div><label class="field">GST (%)<input id="tax-rate" type="number" min="0" max="100" step="0.01" value="${Number(profile.taxRate) || 0}"></label><button type="button" class="btn soft" id="split-bill" title="Divide the bill total into equal shares">Split bill</button><label class="field split-count-field" id="split-count-field" hidden>Equal shares<input id="split-count" type="number" min="2" max="20" value="2"></label></div><div class="bill-total" id="bill-total">Bill total <b>₹0</b></div><button type="button" class="btn primary pos-go-checkout" id="go-checkout" disabled><span>Go to Cart</span><b id="go-checkout-total">₹0</b><span aria-hidden="true">→</span></button><div class="pos-checkout-context" id="checkout-context" hidden></div><div class="pos-payments"><div class="pos-payment-methods"><span>Payment</span><button type="button" class="active" data-order-method="Cash">Cash</button><button type="button" data-order-method="UPI">UPI</button><button type="button" data-order-method="Due">Due</button><button type="button" data-order-method="Other">Other</button><button type="button" data-order-method="Part" title="Enter separate Cash and UPI amounts">Part payment</button></div><button type="button" class="btn soft pos-qr-button" id="generate-upi-qr">Generate UPI QR</button><label class="pos-check pos-paid-toggle"><input id="paid-toggle" type="checkbox"><span><b>Mark bill as paid</b><small>Customer has paid the full amount</small></span></label><label class="pos-check"><input id="loyalty-toggle" type="checkbox"> Join loyalty rewards</label><div class="pos-loyalty-redemption" id="loyalty-redemption-field" hidden><label class="field">Redeem points<input id="loyalty-redeem-points" type="number" min="0" step="1" value="0"></label><small id="loyalty-balance-note">Earn 1 point for every ₹100 paid. 1 point = ₹10 off a later bill.</small></div><label class="pos-check"><input id="feedback-toggle" type="checkbox"> Request feedback SMS</label><select id="payment" class="pos-hidden-select"><option>Pending</option><option>Partial</option><option>Paid</option></select><select id="payment-method" class="pos-hidden-select"><option>Cash</option><option>UPI</option><option>Due</option><option>Other</option><option>Part</option><option>Bank transfer</option></select><div class="field" id="part-payment-field" hidden><b>Split payment received</b><div class="part-payment-inputs"><label>Cash (₹)<input data-part-tender="Cash" type="number" min="0" step="0.01" value="0"></label><label>UPI / online (₹)<input data-part-tender="UPI" type="number" min="0" step="0.01" value="0"></label></div><small id="part-payment-summary">Enter the amount received by each method.</small></div><div class="pos-split-summary" id="pos-split-summary" hidden></div></div></section></div><div class="modal-actions order-actions"><button type="button" class="btn soft close">Close</button><button type="button" class="btn primary pos-footer-go" id="footer-go-checkout" disabled><span>Go to Cart</span><b id="footer-checkout-total">₹0</b></button><button type="button" class="btn soft" id="footer-back-to-menu" hidden>← Back to menu</button><button type="button" class="btn soft" data-checkout-action hidden id="save-print">Save & Print</button><button type="button" class="btn soft" data-checkout-action hidden id="save-ebill">Save & eBill</button><button type="button" class="btn soft" data-checkout-action hidden id="save-kot">KOT</button><button type="button" class="btn soft" data-checkout-action hidden id="save-kot-print">KOT & Print</button><button type="button" class="btn soft" data-checkout-action hidden id="hold-order">Hold</button><button class="btn primary" data-checkout-action hidden>Save bill</button></div></form>`;
      bg.classList.add('pos-modal-bg');
      bg.querySelector('.modal').classList.add('pos-modal');
      let checkoutStep = 'items';
      const refreshCheckoutStep = () => {
        const review = checkoutStep === 'checkout',
          modal = bg.querySelector('.pos-modal'),
          type = bg.querySelector('#type').value,
          table = bg.querySelector('#table')?.value,
          customer = bg.querySelector('#customer')?.value;
        modal.classList.toggle('checkout-mode', review);
        bg.querySelector('#pos-step-number').textContent = review ? 'STEP 2 OF 2' : 'STEP 1 OF 2';
        bg.querySelector('#pos-step-title').textContent = review ? 'Review order & payment' : 'Choose dishes';
        bg.querySelector('#pos-step-hint').textContent = review ? 'Confirm the bill and choose how the customer will pay.' : 'Search the menu and add dishes to the cart.';
        bg.querySelector('#cart-heading-title').textContent = review ? 'Review order & payment' : 'Current bill';
        bg.querySelector('#cart-heading-subtitle').textContent = review ? 'Check items, total, and payment' : 'Items and quantities';
        const context = [type, table, customer && customer !== 'Walk-in' ? customer : ''].filter(Boolean).join(' · ');
        bg.querySelector('#checkout-context').textContent = context;
        bg.querySelector('#checkout-context').hidden = !review;
        bg.querySelector('#go-checkout').hidden = review;
        bg.querySelector('#footer-go-checkout').hidden = review;
        bg.querySelector('#footer-back-to-menu').hidden = !review;
        bg.querySelectorAll('[data-checkout-action]').forEach(x => x.hidden = !review);
        if (review) bg.scrollTo({
          top: 0,
          behavior: 'smooth'
        });
      };
      const goToCheckout = () => {
        if (!cart.length) {
          toast('Add at least one dish before going to the cart.');
          return;
        }
        checkoutStep = 'checkout';
        refreshCheckoutStep();
      };
      bg.querySelector('#go-checkout').onclick = goToCheckout;
      bg.querySelector('#footer-go-checkout').onclick = goToCheckout;
      bg.querySelector('#footer-back-to-menu').onclick = () => {
        checkoutStep = 'items';
        refreshCheckoutStep();
      };
      refreshCheckoutStep();
      const savedLayout = localStorage.getItem('almadina-pos-layout') === 'keyboard' ? 'keyboard' : 'touch';
      bg.querySelector('.pos-modal').classList.toggle('keyboard-mode', savedLayout === 'keyboard');
      bg.querySelectorAll('[data-pos-layout]').forEach(b => {
        b.classList.toggle('active', b.dataset.posLayout === savedLayout);
        b.onclick = () => {
          const mode = b.dataset.posLayout;
          localStorage.setItem('almadina-pos-layout', mode);
          bg.querySelector('.pos-modal').classList.toggle('keyboard-mode', mode === 'keyboard');
          bg.querySelectorAll('[data-pos-layout]').forEach(x => x.classList.toggle('active', x === b));
          if (mode === 'keyboard') bg.querySelector('#item-short-code').focus();
        };
      });
      const orderKindSelect = bg.querySelector('#order-kind'),
        scheduledField = bg.querySelector('#scheduled-for-field');
      if (orderKindSelect) {
        const updateScheduled = () => {
          const advance = orderKindSelect.value === 'advance';
          scheduledField.hidden = !advance;
          bg.querySelector('#scheduled-for').required = advance;
        };
        orderKindSelect.onchange = updateScheduled;
        updateScheduled();
      }
      const sourceSelect = bg.querySelector('#order-source'),
        externalIdField = bg.querySelector('#external-order-id-field'),
        manualNote = bg.querySelector('#channel-manual-note');
      if (sourceSelect) {
        const updateSource = () => {
          const external = sourceSelect.value !== 'POS';
          externalIdField.hidden = !external;
          externalIdField.querySelector('input').required = external;
          manualNote.hidden = !external;
        };
        sourceSelect.onchange = updateSource;
        updateSource();
      }
      const priorTableOrder = tableContext ? findOpenTableOrder(tableContext, state.orders) : null;
      if (priorTableOrder) {
        const tableSelect = bg.querySelector('#table'),
          matchingOption = [...(tableSelect?.options || [])].find(option => sameTableLabel(option.value, priorTableOrder.table));
        if (matchingOption) tableSelect.value = matchingOption.value;
        if (tableSelect) tableSelect.disabled = true;
        bg.querySelectorAll('[data-service-type]').forEach(button => button.disabled = true);
        if (bg.querySelector('#guest-count')) bg.querySelector('#guest-count').value = Number(priorTableOrder.guestCount) || 1;
      }
      const updateOpenTableSummary = () => {
        const box = bg.querySelector('#open-table-order'),
          type = bg.querySelector('#type')?.value,
          table = bg.querySelector('#table')?.value,
          existing = type === 'Dine-in' && table ? findOpenTableOrder(table, state.orders) : null;
        if (!box) return;
        box.hidden = !existing;
        if (existing) {
          const items = (existing.items || []).map(x => `${Number(x.quantity || x.qty || 1)} × ${esc(x.name)}`).join(' · '),
            paid = Number(existing.amountPaid || 0),
            due = Math.max(0, Number(existing.total || 0) - paid);
          box.innerHTML = `<b>Continuing open table order · ${esc(existing.id)}</b><span>${items || 'No items yet'}</span><small>${esc(existing.status === 'Held' ? 'On hold' : 'In progress')} · Existing bill ${money(existing.total)} · Paid so far ${money(paid)} · Previous balance ${money(due)}. All existing dishes are shown in the cart below.</small>`;
        }
      };
      const updateOptions = () => {
        const m = orderable.find(x => x.id === bg.querySelector('#item').value),
          size = bg.querySelector('#size'),
          field = bg.querySelector('#cheese-field'),
          options = bg.querySelector('.pos-item-options');
        size.innerHTML = portions(m).map(([k, v]) => `<option value="${k}">${k === 'regular' ? 'Regular' : k[0].toUpperCase() + k.slice(1)} · ${money(v)}</option>`).join('');
        field.hidden = true;
        options.hidden = !m || !(portions(m).length > 1);
        const checkbox = field.querySelector('input');
        if (checkbox) checkbox.checked = false;
      };
      const refreshBill = () => {
        const subtotal = cart.reduce((sum, x) => sum + x.price * x.quantity, 0),
          discountValue = Math.max(0, Number(bg.querySelector('#discount-value').value) || 0),
          promoDiscount = calcOrderDiscount(cart, subtotal, bg.querySelector('#discount-type').value, discountValue),
          loyaltyEnabled = Boolean(bg.querySelector('#loyalty-toggle')?.checked),
          loyaltyPhone = bg.querySelector('#customer-phone')?.value || '',
          loyaltyRecord = findLoyaltyCustomer(loyaltyPhone),
          loyaltyBalance = Number(loyaltyRecord?.points || 0),
          requestedPoints = Math.max(0, Math.floor(Number(bg.querySelector('#loyalty-redeem-points')?.value) || 0)),
          loyaltyAllowed = loyaltyEnabled && loyaltyPhoneKey(loyaltyPhone).length >= 10 && promoDiscount <= 0,
          loyaltyPointsUsed = loyaltyAllowed ? Math.min(requestedPoints, loyaltyBalance, Math.floor(subtotal / 10)) : 0,
          loyaltyDiscount = loyaltyPointsUsed * 10,
          discount = loyaltyPointsUsed ? loyaltyDiscount : promoDiscount,
          loyaltyField = bg.querySelector('#loyalty-redemption-field'),
          loyaltyNote = bg.querySelector('#loyalty-balance-note');
        if (loyaltyField) loyaltyField.hidden = !loyaltyEnabled;
        if (loyaltyNote) {
          loyaltyNote.textContent = loyaltyEnabled ? loyaltyPhoneKey(loyaltyPhone).length < 10 ? 'Enter the customer phone number to see or earn points.' : promoDiscount > 0 ? `Clear the other discount to redeem points. ${loyaltyBalance} points available.` : requestedPoints > Math.min(loyaltyBalance, Math.floor(subtotal / 10)) ? `You can use up to ${Math.min(loyaltyBalance, Math.floor(subtotal / 10))} points on this bill.` : `${loyaltyBalance} points available · worth ${money(loyaltyBalance * 10)}. Earn 1 point per ₹100 paid.` : 'Earn 1 point for every ₹100 paid. 1 point = ₹10 off a later bill.';
        }
        const redeemInput = bg.querySelector('#loyalty-redeem-points');
        if (redeemInput) {
          redeemInput.max = Math.max(0, Math.min(loyaltyBalance, Math.floor(subtotal / 10)));
          if (!loyaltyEnabled) redeemInput.value = '0';
        }
        const taxRate = Math.min(100, Math.max(0, Number(bg.querySelector('#tax-rate').value) || 0)),
          taxable = cart.filter(x => !x.taxExempt).reduce((n, x) => n + x.price * x.quantity, 0),
          tax = Math.round(Math.max(0, taxable - (subtotal ? discount * taxable / subtotal : 0)) * taxRate) / 100,
          total = Math.round((subtotal - discount + tax) * 100) / 100;
        currentBillTotal = total;
        bg.querySelector('#bill-lines').innerHTML = cart.length ? cart.map((x, i) => `<div class="bill-line pos-bill-line"><div class="pos-bill-item"><b>${esc(x.name)}</b><small>${x._existingOrderLine ? 'Already on this table · ' : ''}${esc(x.size)}${x.cheese ? ' · cheese' : ''} · ${money(x.price)} each</small></div><div class="bill-quantity"><button type="button" data-qty-down="${i}" aria-label="Decrease quantity" ${x._existingOrderLine && x.quantity <= x._existingQuantity ? 'disabled' : ''}>−</button><b>${x.quantity}</b><button type="button" data-qty-up="${i}" aria-label="Increase quantity">+</button></div><b>${money(x.price * x.quantity)}</b>${x._existingOrderLine ? '' : `<button type="button" class="line-remove" data-remove-line="${i}" aria-label="Remove item">×</button>`}</div>`).join('') : '<div class="empty">Add menu items to this bill.</div>';
        bg.querySelector('#bill-total').innerHTML = `<div class="bill-breakdown"><span>Subtotal</span><b>${money(subtotal)}</b>${loyaltyPointsUsed ? `<span>Loyalty redeemed (${loyaltyPointsUsed} points)</span><b>−${money(loyaltyDiscount)}</b>` : ''}<span>Discount</span><b>−${money(discount)}</b><span>GST (${taxRate}%)</span><b>${money(tax)}</b><strong>Bill total</strong><strong>${money(total)}</strong></div>`;
        bg.querySelectorAll('[data-remove-line]').forEach(b => b.onclick = () => {
          cart.splice(Number(b.dataset.removeLine), 1);
          refreshBill();
        });
        bg.querySelectorAll('[data-qty-up]').forEach(b => b.onclick = () => {
          cart[Number(b.dataset.qtyUp)].quantity++;
          refreshBill();
        });
        bg.querySelectorAll('[data-qty-down]').forEach(b => b.onclick = () => {
          const i = Number(b.dataset.qtyDown);
          if (cart[i]._existingOrderLine && cart[i].quantity <= cart[i]._existingQuantity) return;
          if (cart[i].quantity <= 1) cart.splice(i, 1);else cart[i].quantity--;
          refreshBill();
        });
        const itemCount = cart.reduce((n, x) => n + x.quantity, 0);
        bg.querySelector('#cart-count').textContent = itemCount + ' items';
        bg.querySelector('#go-checkout-total').textContent = money(total);
        bg.querySelector('#footer-checkout-total').textContent = money(total);
        bg.querySelector('#go-checkout').disabled = !cart.length;
        bg.querySelector('#footer-go-checkout').disabled = !cart.length;
        const splitCount = splitEnabled ? Number(bg.querySelector('#split-count').value) || 0 : 0,
          splitSummary = bg.querySelector('#pos-split-summary');
        splitSummary.hidden = !splitCount;
        bg.querySelector('#split-count-field').hidden = !splitCount;
        splitSummary.textContent = splitCount ? 'Split into ' + splitCount + ' equal shares · ' + money(total / splitCount) + ' each' : '';
      };
      const filterItems = () => {
        const query = bg.querySelector('#menu-search').value.trim().toLowerCase(),
          category = bg.querySelector('#order-category').value,
          select = bg.querySelector('#item'),
          selected = select.value,
          items = orderable.filter(x => (!Array.isArray(x.channels) || x.channels.includes(bg.querySelector('#type').value === 'Dine-in' ? 'Dine-in' : bg.querySelector('#type').value)) && (!query || String(x.name).toLowerCase().includes(query) || String(x.shortCode || '').toLowerCase().includes(query)) && (category === 'All' || x.category === category));
        const quick = bg.querySelector('.quick-items'),
          favorites = orderable.filter(x => x.favorite && (!Array.isArray(x.channels) || x.channels.includes(bg.querySelector('#type').value === 'Dine-in' ? 'Dine-in' : bg.querySelector('#type').value)));
        if (quick) {
          quick.innerHTML = favorites.map(x => '<button type="button" class="btn soft" data-quick-item="' + esc(x.id) + '">' + esc(x.name) + '</button>').join('') || '<span class="sub">No favorites available for this order type.</span>';
          quick.querySelectorAll('[data-quick-item]').forEach(b => b.onclick = () => {
            bg.querySelector('#item').value = b.dataset.quickItem;
            updateOptions();
            if (bg.querySelector('.pos-item-options').hidden) addCurrentItem();
          });
        }
        select.innerHTML = items.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + ' · ' + money(x.price) + '</option>').join('') || '<option value="">No menu items found</option>';
        if (items.some(x => x.id === selected)) select.value = selected;
        const grid = bg.querySelector('#menu-item-grid');
        grid.innerHTML = items.map(x => '<button type="button" class="pos-menu-tile" data-pos-item="' + esc(x.id) + '" aria-label="' + esc(x.name) + ' · ' + money(x.price) + '"><b class="pos-item-name">' + esc(x.name) + '</b><small>' + (x.shortCode ? '<span class="pos-item-code">' + esc(x.shortCode) + '</span>' : '') + '<span>' + money(x.price) + ' · ' + (portions(x).length > 1 ? 'Choose options' : 'Tap to add') + '</span></small></button>').join('') || (orderable.length ? '<div class="empty pos-menu-empty">No dishes match this search or order type. Clear the search or choose another order type.</div>' : '<div class="empty pos-menu-empty">No available dishes. Add or enable menu items in Menu management.<br><button type="button" class="btn soft" id="pos-open-menu">Open Menu management</button></div>');
        const openMenuButton = grid.querySelector('#pos-open-menu');
        if (openMenuButton) openMenuButton.onclick = () => {
          bg.remove();
          page = 'menu';
          draw();
        };
        grid.querySelectorAll('[data-pos-item]').forEach(b => b.onclick = () => {
          select.value = b.dataset.posItem;
          updateOptions();
          if (bg.querySelector('.pos-item-options').hidden) addCurrentItem();
        });
        if (items.some(x => x.id === selected)) select.value = selected;
        updateOptions();
      };
      bg.querySelector('#type').addEventListener('change', filterItems);
      bg.querySelector('#menu-search').oninput = filterItems;
      bg.querySelector('#order-category').onchange = filterItems;
      bg.querySelector('#item').onchange = updateOptions;
      const discountInput = bg.querySelector('#discount-value'),
        discountTypeInput = bg.querySelector('#discount-type'),
        discountPresets = bg.querySelector('#discount-presets'),
        discountValueLabel = bg.querySelector('.discount-value-label');
      const renderDiscountPresets = () => {
        const isPercent = discountTypeInput.value === 'percent',
          values = isPercent ? [10, 15, 20] : [10, 20];
        discountValueLabel.textContent = isPercent ? 'Discount percent (%)' : 'Discount amount (₹)';
        discountInput.max = isPercent ? '100' : '';
        discountInput.step = isPercent ? '1' : '0.01';
        discountPresets.setAttribute('aria-label', isPercent ? 'Quick percentage discounts' : 'Quick discount amounts');
        discountPresets.innerHTML = values.map(value => `<button type="button" class="discount-preset ${Number(discountInput.value) === value ? 'active' : ''}" data-discount-preset="${value}" aria-pressed="${Number(discountInput.value) === value}">${isPercent ? value + '%' : '₹' + value}</button>`).join('');
      };
      discountPresets.onclick = e => {
        const preset = e.target.closest('[data-discount-preset]');
        if (!preset) return;
        discountInput.value = preset.dataset.discountPreset;
        renderDiscountPresets();
        refreshBill();
      };
      discountInput.oninput = () => {
        renderDiscountPresets();
        refreshBill();
      };
      discountTypeInput.onchange = () => {
        const promo = discountTypeInput.value;
        bg.querySelector('#discount-value-field').hidden = ['bogo', 'complimentary'].includes(promo);
        renderDiscountPresets();
        refreshBill();
      };
      renderDiscountPresets();
      bg.querySelector('#tax-rate').oninput = refreshBill;
      bg.querySelector('#loyalty-toggle').onchange = refreshBill;
      bg.querySelector('#loyalty-redeem-points').oninput = refreshBill;
      bg.querySelector('#customer-phone')?.addEventListener('input', refreshBill);
      bg.querySelector('#customer')?.addEventListener('input', refreshBill);
      bg.querySelector('#bogo-offer').onclick = () => {
        bg.querySelector('#discount-type').value = 'bogo';
        bg.querySelector('#promo-complimentary').checked = false;
        bg.querySelector('#discount-type').dispatchEvent(new Event('change'));
      };
      bg.querySelector('#promo-complimentary').onchange = e => {
        bg.querySelector('#discount-type').value = e.target.checked ? 'complimentary' : 'amount';
        bg.querySelector('#discount-type').dispatchEvent(new Event('change'));
      };
      bg.querySelector('#split-bill').onclick = () => {
        splitEnabled = !splitEnabled;
        const field = bg.querySelector('#split-count-field');
        field.hidden = !splitEnabled;
        if (splitEnabled && Number(bg.querySelector('#split-count').value) < 2) bg.querySelector('#split-count').value = 2;
        refreshBill();
      };
      bg.querySelector('#split-count').oninput = refreshBill;
      const qrButton = bg.querySelector('#generate-upi-qr');
      if (qrButton) qrButton.onclick = async () => {
        const qrAmount = Math.max(0, currentBillTotal - (replacingTableOrder ? Number(priorTableOrder?.amountPaid || 0) : 0));
        if (!qrAmount) {
          toast('There is no balance due for a payment request.');
          return;
        }
        bg.querySelector('#payment-method').value = 'UPI';
        bg.querySelectorAll('[data-order-method]').forEach(x => x.classList.toggle('active', x.dataset.orderMethod === 'UPI'));
        bg.querySelector('#paid-toggle').checked = false;
        bg.querySelector('#payment').value = 'Pending';
        qrButton.disabled = true;
        try {
          const result = await req('/upi/qr', {
              method: 'POST',
              body: JSON.stringify({
                amount: qrAmount,
                reference: orderReference
              })
            }),
            qrBg = document.createElement('div');
          qrBg.className = 'modal-bg upi-qr-bg';
          qrBg.innerHTML = '<section class="modal upi-qr-modal" role="dialog" aria-modal="true" aria-labelledby="upi-qr-title"><div class="modal-head"><div><h2 id="upi-qr-title">UPI payment request</h2><p class="sub">Bill ' + esc(result.reference) + '</p></div><button type="button" class="close" aria-label="Close">×</button></div><strong class="upi-qr-amount">' + money(result.amount) + '</strong><img class="upi-qr-image" src="' + result.qrDataUrl + '" alt="UPI payment QR for ' + money(result.amount) + '"><p><b>' + esc(result.upiName) + '</b><br><span class="sub">' + esc(result.upiId) + '</span></p><p class="upi-qr-notice">Ask the customer to scan and pay. Confirm the payment in your UPI app before marking this bill as paid. This QR does not verify payment.</p><div class="modal-actions"><button type="button" class="btn soft close">Close</button><a class="btn primary" href="' + esc(result.upiUri) + '">Open UPI app</a></div></section>';
          document.body.append(qrBg);
          qrBg.querySelectorAll('.close').forEach(x => x.onclick = () => qrBg.remove());
          qrBg.onclick = e => {
            if (e.target === qrBg) qrBg.remove();
          };
        } catch (error) {
          toast(error.message.includes('Configure your restaurant UPI ID') ? 'Set the restaurant UPI ID in Payments & bills first.' : error.message);
        } finally {
          qrButton.disabled = false;
        }
      };
      const refreshPartPayment = () => {
        const method = bg.querySelector('#payment-method').value;
        if (method !== 'Part') return;
        const total = cart.reduce((n, x) => n + x.price * x.quantity, 0),
          due = Math.max(0, total - (replacingTableOrder ? Number(priorTableOrder?.amountPaid || 0) : 0)),
          parts = [...bg.querySelectorAll('[data-part-tender]')].map(input => ({
            method: input.dataset.partTender,
            amount: Math.round((Number(input.value) || 0) * 100) / 100
          })).filter(x => x.amount > 0),
          received = parts.reduce((n, x) => n + x.amount, 0),
          summary = bg.querySelector('#part-payment-summary');
        summary.textContent = received > due ? 'Amounts exceed the remaining balance by ' + money(received - due) : 'Received ' + money(received) + ' · ' + (parts.map(x => x.method + ' ' + money(x.amount)).join(' + ') || 'enter Cash and/or UPI') + ' · ' + money(Math.max(0, due - received)) + ' due';
        bg.querySelector('#payment').value = total <= 0 || received >= total && received > 0 ? 'Paid' : received > 0 ? 'Partial' : 'Pending';
      };
      bg.querySelectorAll('[data-order-method]').forEach(b => b.onclick = () => {
        const method = b.dataset.orderMethod;
        bg.querySelector('#payment-method').value = method;
        bg.querySelectorAll('[data-order-method]').forEach(x => x.classList.toggle('active', x === b));
        bg.querySelector('#part-payment-field').hidden = method !== 'Part';
        if (method === 'Part') bg.querySelector('#paid-toggle').checked = false;
        if (method === 'Part') refreshPartPayment();else if (method === 'Due') bg.querySelector('#payment').value = 'Pending';else if (bg.querySelector('#paid-toggle').checked) bg.querySelector('#payment').value = 'Paid';else bg.querySelector('#payment').value = 'Pending';
      });
      bg.querySelector('#paid-toggle').onchange = e => {
        if (e.target.checked && bg.querySelector('#payment-method').value === 'Part') {
          e.target.checked = false;
          toast('Enter the Cash and UPI amounts to record a split payment.');
          refreshPartPayment();
          return;
        }
        bg.querySelector('#payment').value = e.target.checked ? 'Paid' : 'Pending';
      };
      bg.querySelectorAll('[data-part-tender]').forEach(input => input.oninput = refreshPartPayment);
      bg.querySelector('#type').onchange = () => {
        const selected = bg.querySelector('#type').value,
          table = bg.querySelector('#table-field');
        if (table) table.hidden = selected !== 'Dine-in';
        const address = bg.querySelector('#address-field');
        if (address) address.hidden = selected !== 'Delivery';
        bg.querySelectorAll('[data-service-type]').forEach(b => b.classList.toggle('active', b.dataset.serviceType === selected));
        updateOpenTableSummary();
      };
      bg.querySelector('#table')?.addEventListener('change', updateOpenTableSummary);
      bg.querySelectorAll('[data-service-type]').forEach(b => b.onclick = () => {
        bg.querySelector('#type').value = b.dataset.serviceType;
        bg.querySelector('#type').dispatchEvent(new Event('change'));
      });
      bg.querySelector('#type').onchange();
      if (priorTableOrder) {
        replacingTableOrder = true;
        cart.push(...(priorTableOrder.items || []).map(line => {
          const {
              qty,
              _existingOrderLine,
              _existingQuantity,
              ...savedLine
            } = line,
            quantity = Number(line.quantity || qty || 1);
          return {
            ...savedLine,
            quantity,
            _existingOrderLine: true,
            _existingQuantity: quantity
          };
        }));
        if (bg.querySelector('#customer')) bg.querySelector('#customer').value = priorTableOrder.customer || 'Walk-in';
        if (bg.querySelector('#customer-phone')) bg.querySelector('#customer-phone').value = priorTableOrder.customerPhone || '';
        if (bg.querySelector('#order-note')) bg.querySelector('#order-note').value = priorTableOrder.notes || '';
        if (bg.querySelector('#confirmation-channel')) bg.querySelector('#confirmation-channel').value = priorTableOrder.confirmationChannel || 'none';
        if (bg.querySelector('#message-consent')) bg.querySelector('#message-consent').checked = Boolean(priorTableOrder.confirmationConsent);
        discountTypeInput.value = priorTableOrder.discountType || 'amount';
        discountInput.value = Number(priorTableOrder.discount) || 0;
        bg.querySelector('#tax-rate').value = Number(priorTableOrder.taxRate) || 0;
        bg.querySelector('#promo-complimentary').checked = discountTypeInput.value === 'complimentary';
        bg.querySelector('#discount-value-field').hidden = ['bogo', 'complimentary'].includes(discountTypeInput.value);
        bg.querySelector('#loyalty-toggle').checked = Boolean(priorTableOrder.loyaltyRequested);
        renderDiscountPresets();
        refreshBill();
        refreshPartPayment();
        updateOpenTableSummary();
      }
      const addCurrentItem = () => {
        const m = orderable.find(x => x.id === bg.querySelector('#item').value),
          service = bg.querySelector('#type').value === 'Dine-in' ? 'Dine-in' : bg.querySelector('#type').value;
        if (!m) {
          toast('Add a menu item first.');
          return;
        }
        if (Array.isArray(m.channels) && !m.channels.includes(service)) {
          toast('This dish is not enabled for ' + service + '.');
          return;
        }
        const size = bg.querySelector('#size').value,
          portion = portions(m).find(([k]) => k === size),
          quantity = Number(bg.querySelector('#qty').value),
          cheese = 0;
        if (!Number.isInteger(quantity) || quantity < 1) {
          toast('Enter a quantity of at least 1.');
          return;
        }
        const price = Number(portion?.[1] || 0) + cheese,
          existingLine = cart.find(line => line.menuItemId === m.id && line.size === size && Boolean(line.cheese) === cheese > 0 && Number(line.price) === price);
        if (existingLine) existingLine.quantity += quantity;else cart.push({
          menuItemId: m.id,
          name: m.name,
          size,
          cheese: cheese > 0,
          quantity,
          taxExempt: Boolean(m.taxExempt),
          price
        });
        refreshBill();
      };
      filterItems();
      bg.querySelector('#add-line').onclick = addCurrentItem;
      bg.querySelectorAll('[data-quick-item]').forEach(b => b.onclick = () => {
        bg.querySelector('#item').value = b.dataset.quickItem;
        updateOptions();
        if (bg.querySelector('.pos-item-options').hidden) addCurrentItem();
      });
      bg.querySelectorAll('[data-pos-category]').forEach(b => b.onclick = () => {
        bg.querySelector('#order-category').value = b.dataset.posCategory;
        bg.querySelectorAll('[data-pos-category]').forEach(x => x.classList.toggle('active', x === b));
        filterItems();
      });
      const shortCodeInput = bg.querySelector('#item-short-code');
      shortCodeInput.onkeydown = e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const code = shortCodeInput.value.trim().toLowerCase(),
          m = orderable.find(x => String(x.shortCode || '').trim().toLowerCase() === code);
        if (!m) {
          toast('No menu item matches that shortcut.');
          return;
        }
        bg.querySelector('#menu-search').value = '';
        bg.querySelector('#order-category').value = 'All';
        filterItems();
        bg.querySelector('#item').value = m.id;
        updateOptions();
        if (bg.querySelector('.pos-item-options').hidden) addCurrentItem();
        shortCodeInput.value = '';
      };
      const postSaveWindows = {
        bill: null,
        kot: null
      };
      const requestSave = action => {
        postSaveAction = action;
        if (['bill', 'ebill', 'both'].includes(action)) postSaveWindows.bill = window.open('about:blank', '_blank', 'width=480,height=720');
        if (['kot', 'both'].includes(action)) postSaveWindows.kot = window.open('about:blank', '_blank', 'width=420,height=640');
        bg.querySelector('#form').requestSubmit();
      };
      bg.querySelector('#save-print').onclick = () => requestSave('bill');
      bg.querySelector('#save-ebill').onclick = () => requestSave('ebill');
      bg.querySelector('#save-kot').onclick = () => requestSave('kot');
      bg.querySelector('#save-kot-print').onclick = () => requestSave('both');
      bg.querySelector('#hold-order').onclick = () => {
        holdRequested = true;
        bg.querySelector('#form').requestSubmit();
      };
      bg.querySelector('form').onsubmit = e => {
        e.preventDefault();
        finish(async () => {
          if (!cart.length) {
            toast('Add at least one item to the bill.');
            return false;
          }
          if (bg.querySelector('#payment-method')?.value === 'Part' && !bg.querySelector('#paid-toggle')?.checked) {
            const splitReceived = [...bg.querySelectorAll('[data-part-tender]')].reduce((sum, input) => sum + Math.max(0, Math.round((Number(input.value) || 0) * 100) / 100), 0);
            if (splitReceived <= 0) {
              toast('Enter the Cash and/or UPI amount received.');
              return false;
            }
            const splitLimit = Math.max(0, currentBillTotal - (replacingTableOrder ? Number(priorTableOrder?.amountPaid || 0) : 0));
            if (splitReceived > splitLimit + 0.001) {
              toast('Split payment amounts cannot be more than the remaining balance.');
              return false;
            }
          }
          if (bg.querySelector('#order-source')?.value !== 'POS' && !bg.querySelector('#external-order-id')?.value.trim()) {
            toast('Enter the Zomato or Swiggy order ID.');
            return false;
          }
          const channelId = bg.querySelector('#external-order-id')?.value?.trim(),
            orderSource = bg.querySelector('#order-source')?.value || 'POS';
          if (orderSource !== 'POS' && state.orders.some(o => o.source === orderSource && o.externalOrderId === channelId)) {
            toast('This marketplace order ID is already in your orders.');
            return false;
          }
          const isAdvance = bg.querySelector('#order-kind')?.value === 'advance',
            scheduledInput = bg.querySelector('#scheduled-for')?.value,
            loyaltyRequested = Boolean(bg.querySelector('#loyalty-toggle')?.checked),
            loyaltyPhoneInput = bg.querySelector('#customer-phone')?.value?.trim() || '',
            requestedLoyaltyPoints = loyaltyRequested ? Math.max(0, Math.floor(Number(bg.querySelector('#loyalty-redeem-points')?.value) || 0)) : 0;
          if (isAdvance && (!scheduledInput || new Date(scheduledInput) <= new Date())) {
            toast('Choose a future date and time for this advance order.');
            return false;
          }
          if (holdRequested && requestedLoyaltyPoints) {
            toast('Redeem loyalty points when the customer is settling the bill, not while it is on hold.');
            return false;
          }
          if (loyaltyRequested && (String(bg.querySelector('#customer')?.value || 'Walk-in').trim() === 'Walk-in' || loyaltyPhoneKey(loyaltyPhoneInput).length < 10)) {
            toast('Enter the customer name and a valid phone number to use loyalty rewards.');
            return false;
          }
          if (requestedLoyaltyPoints) {
            const rewardSubtotal = cart.reduce((sum, x) => sum + x.price * x.quantity, 0),
              rewardPromo = calcOrderDiscount(cart, rewardSubtotal, bg.querySelector('#discount-type').value, Math.max(0, Number(bg.querySelector('#discount-value').value) || 0)),
              rewardRecord = findLoyaltyCustomer(loyaltyPhoneInput);
            if (rewardPromo > 0) {
              toast('Use either a menu discount or loyalty points on this bill, not both.');
              return false;
            }
            if (!rewardRecord || requestedLoyaltyPoints > Number(rewardRecord.points || 0) || requestedLoyaltyPoints > Math.floor(rewardSubtotal / 10)) {
              toast('The customer does not have enough points for that redemption.');
              return false;
            }
          }
          const type = bg.querySelector('#type').value,
            orderKind = bg.querySelector('#order-kind')?.value || 'current',
            scheduledFor = orderKind === 'advance' ? bg.querySelector('#scheduled-for')?.value : '',
            subtotal = cart.reduce((sum, x) => sum + x.price * x.quantity, 0),
            rawDiscount = Math.max(0, Number(bg.querySelector('#discount-value').value) || 0),
            requestedDiscountType = bg.querySelector('#discount-type').value,
            promoDiscount = calcOrderDiscount(cart, subtotal, requestedDiscountType, rawDiscount),
            loyaltyRedeemedPoints = requestedLoyaltyPoints,
            loyaltyDiscount = loyaltyRedeemedPoints * 10,
            discountType = loyaltyRedeemedPoints ? 'amount' : requestedDiscountType,
            discount = loyaltyRedeemedPoints ? loyaltyDiscount : promoDiscount,
            taxRate = Math.min(100, Math.max(0, Number(bg.querySelector('#tax-rate').value) || 0)),
            taxable = cart.filter(x => !x.taxExempt).reduce((n, x) => n + x.price * x.quantity, 0),
            taxAmount = Math.round(Math.max(0, taxable - (subtotal ? discount * taxable / subtotal : 0)) * taxRate) / 100,
            total = Math.round((subtotal - discount + taxAmount) * 100) / 100,
            stockDeduction = [],
            costOfGoods = 0,
            recipeCostComplete = cart.every(line => {
              const recipe = state.menu.find(x => x.id === line.menuItemId)?.recipe || [];
              return recipe.length > 0 && recipe.every(x => Number(state.inventory.find(i => i.id === x.inventoryId)?.cost || 0) > 0);
            });
          for (const line of cart) {
            const menuItem = state.menu.find(x => x.id === line.menuItemId),
              factor = line.size === 'half' ? 0.5 : 1,
              quantityToDeduct = Math.max(0, Number(line.quantity || 0) - (line._existingOrderLine ? Number(line._existingQuantity || 0) : 0));
            if (!quantityToDeduct) continue;
            for (const part of menuItem?.recipe || []) {
              const ingredient = state.inventory.find(x => x.id === part.inventoryId);
              if (!ingredient) continue;
              const qty = Number(part.quantity || 0) * quantityToDeduct * factor,
                cost = qty * Number(ingredient.cost || 0);
              ingredient.quantity = Number(ingredient.quantity || 0) - qty;
              costOfGoods += cost;
              const batchDeductions = consumeStockBatches(ingredient.id, qty);
              stockDeduction.push({
                inventoryId: ingredient.id,
                quantity: qty,
                cost,
                batches: batchDeductions
              });
            }
          }
          const selectedPaymentMethod = bg.querySelector('#payment-method')?.value || 'Cash',
            partTenders = selectedPaymentMethod === 'Part' && !bg.querySelector('#paid-toggle')?.checked ? [...bg.querySelectorAll('[data-part-tender]')].map(input => ({
              method: input.dataset.partTender,
              amount: Math.round((Number(input.value) || 0) * 100) / 100
            })).filter(x => x.amount > 0) : [],
            partAmount = partTenders.reduce((sum, x) => sum + x.amount, 0),
            initialPaid = total <= 0 || bg.querySelector('#paid-toggle')?.checked ? total : selectedPaymentMethod === 'Part' ? Math.min(total, partAmount) : 0,
            paymentMethodForOrder = selectedPaymentMethod === 'Part' ? partTenders.length > 1 ? 'Split' : partTenders[0]?.method || 'Cash' : selectedPaymentMethod,
            table = type === 'Dine-in' ? bg.querySelector('#table')?.value || '' : '',
            guestCount = Number(bg.querySelector('#guest-count')?.value) || 1,
            notes = bg.querySelector('#order-note')?.value?.trim() || '',
            newOrder = {
              id: orderReference,
              type,
              table,
              guestCount,
              notes,
              subtotal,
              discount,
              discountType,
              complimentary: discountType === 'complimentary',
              taxRate,
              taxAmount,
              costOfGoods,
              stockDeduction,
              recipeCostComplete,
              paymentMethod: paymentMethodForOrder,
              customer: bg.querySelector('#customer')?.value || 'Walk-in',
              customerPhone: bg.querySelector('#customer-phone')?.value?.trim() || '',
              confirmationChannel: bg.querySelector('#confirmation-channel')?.value || 'none',
              confirmationConsent: Boolean(bg.querySelector('#message-consent')?.checked),
              source: bg.querySelector('#order-source')?.value || 'POS',
              externalOrderId: bg.querySelector('#external-order-id')?.value?.trim() || '',
              loyaltyRequested,
              loyaltyRedeemedPoints,
              feedbackRequested: Boolean(bg.querySelector('#feedback-toggle')?.checked),
              splitCount: splitEnabled ? Number(bg.querySelector('#split-count')?.value) || 0 : 0,
              splitAmount: splitEnabled && Number(bg.querySelector('#split-count')?.value) > 1 ? Math.round(total / Number(bg.querySelector('#split-count').value) * 100) / 100 : 0,
              amountPaid: initialPaid,
              paymentParts: partTenders.length ? partTenders.map(x => ({
                ...x,
                createdAt: new Date().toISOString()
              })) : initialPaid > 0 && initialPaid < total ? [{
                amount: initialPaid,
                method: paymentMethodForOrder,
                createdAt: new Date().toISOString()
              }] : [],
              address: bg.querySelector('#address')?.value || '',
              items: cart.map(({
                _existingOrderLine,
                _existingQuantity,
                ...line
              }) => ({
                ...line
              })),
              total,
              status: holdRequested ? 'Held' : 'Received',
              payment: total <= 0 || initialPaid >= total ? 'Paid' : initialPaid > 0 ? 'Partial' : bg.querySelector('#payment')?.value || 'Pending',
              createdAt: new Date().toISOString()
            };
          newOrder.orderKind = orderKind === 'advance' ? 'advance' : 'current';
          if (orderKind === 'advance') newOrder.scheduledFor = new Date(scheduledFor).toISOString();
          const open = type === 'Dine-in' && table ? findOpenTableOrder(table, state.orders) : null,
            replacingOpen = Boolean(replacingTableOrder && priorTableOrder && open?.id === priorTableOrder.id);
          if (open && orderKind !== 'advance') {
            const previousSubtotal = Number(open.subtotal || 0),
              previousDiscount = calcOrderDiscount(open.items || [], previousSubtotal, open.discountType, Number(open.discount || 0));
            open.table = table;
            open.items = replacingOpen ? newOrder.items : [...(open.items || []), ...newOrder.items];
            open.subtotal = replacingOpen ? subtotal : previousSubtotal + subtotal;
            open.discount = Math.min(open.subtotal, replacingOpen ? discount : previousDiscount + discount);
            open.complimentary = replacingOpen ? newOrder.complimentary : Boolean(open.complimentary) || newOrder.complimentary;
            open.discountType = replacingOpen ? discountType : 'amount';
            open.taxRate = taxRate;
            const openTaxable = open.items.filter(x => !x.taxExempt).reduce((n, x) => n + Number(x.price || 0) * Number(x.quantity || x.qty || 1), 0);
            open.taxAmount = Math.round(Math.max(0, openTaxable - (open.subtotal ? open.discount * openTaxable / open.subtotal : 0)) * taxRate) / 100;
            open.total = Math.round((open.subtotal - open.discount + open.taxAmount) * 100) / 100;
            const previousPaid = Number(open.amountPaid || 0),
              previousParts = Array.isArray(open.paymentParts) ? open.paymentParts : [],
              priorParts = previousPaid > 0 && !previousParts.length ? [{
                amount: previousPaid,
                method: open.paymentMethod || 'Cash',
                createdAt: open.createdAt || new Date().toISOString()
              }] : previousParts,
              dueAfterMerge = Math.max(0, open.total - previousPaid),
              hasExplicitTenders = Array.isArray(newOrder.paymentParts) && newOrder.paymentParts.length > 0,
              requestedAdditional = hasExplicitTenders ? newOrder.paymentParts.reduce((sum, x) => sum + Number(x.amount || 0), 0) : Number(newOrder.amountPaid || 0) > 0 ? dueAfterMerge : 0,
              additionalPaid = Math.min(dueAfterMerge, requestedAdditional),
              incomingParts = hasExplicitTenders ? newOrder.paymentParts.map(x => ({
                ...x
              })) : additionalPaid > 0 ? [{
                amount: additionalPaid,
                method: newOrder.paymentMethod || 'Cash',
                createdAt: new Date().toISOString()
              }] : [];
            open.amountPaid = Math.min(open.total, previousPaid + additionalPaid);
            open.paymentParts = [...priorParts, ...incomingParts];
            const recordedMethods = [...new Set(open.paymentParts.map(x => x.method))];
            if (recordedMethods.length) open.paymentMethod = recordedMethods.length > 1 ? 'Split' : recordedMethods[0];
            open.payment = open.amountPaid >= open.total ? 'Paid' : open.amountPaid > 0 ? 'Partial' : 'Pending';
            open.status = holdRequested ? 'Held' : 'Received';
            open.guestCount = guestCount;
            open.customer = newOrder.customer && newOrder.customer !== 'Walk-in' ? newOrder.customer : open.customer || newOrder.customer;
            open.customerPhone = newOrder.customerPhone || open.customerPhone;
            open.loyaltyRequested = Boolean(open.loyaltyRequested || newOrder.loyaltyRequested);
            open.loyaltyRedeemedPoints = Number(open.loyaltyRedeemedPoints || 0) + Number(newOrder.loyaltyRedeemedPoints || 0);
            open.confirmationChannel = newOrder.confirmationChannel;
            open.confirmationConsent = newOrder.confirmationConsent;
            open.notes = replacingOpen ? notes : [open.notes, notes].filter(Boolean).join(' · ');
            open.costOfGoods = Number(open.costOfGoods || 0) + costOfGoods;
            open.recipeCostComplete = Boolean(open.recipeCostComplete) && recipeCostComplete;
            open.stockDeduction = [...(open.stockDeduction || []), ...stockDeduction];
          } else state.orders.unshift(newOrder);
          state.customerLoyalty = state.customerLoyalty || [];
          if (loyaltyRequested) {
            const loyaltyRecord = ensureLoyaltyCustomer(newOrder);
            if (loyaltyRecord && loyaltyRedeemedPoints) {
              loyaltyRecord.points = Math.max(0, Number(loyaltyRecord.points || 0) - loyaltyRedeemedPoints);
              loyaltyRecord.pointsRedeemed = Number(loyaltyRecord.pointsRedeemed || 0) + loyaltyRedeemedPoints;
              loyaltyRecord.lastUpdatedAt = new Date().toISOString();
            }
          }
          if (!holdRequested) awardPaidLoyalty(open || newOrder);
          const saved = await persist();
          if (saved) {
            const receiptId = open?.id || newOrder.id;
            if (!holdRequested && newOrder.confirmationChannel !== 'none') {
              if (!newOrder.confirmationConsent) toast('Order saved. Confirmation not sent: record the guest’s consent first.');else if (!newOrder.customerPhone) toast('Order saved. Confirmation not sent: add the customer’s phone number.');else {
                try {
                  await req('/notifications/order', {
                    method: 'POST',
                    body: JSON.stringify({
                      id: receiptId
                    })
                  });
                  toast('Order saved. Customer confirmation queued.');
                } catch (error) {
                  toast('Order saved. Confirmation not sent: ' + error.message);
                }
              }
            }
            if (postSaveWindows.bill) printBill(receiptId, postSaveWindows.bill);
            if (postSaveWindows.kot) printKOT(receiptId, postSaveWindows.kot);
          } else {
            postSaveWindows.bill?.close();
            postSaveWindows.kot?.close();
          }
          return saved;
        });
      };
    }
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(x => x.onclick = () => {
      bg.remove();
      tableContext = '';
    });
    bg.onclick = e => {
      if (e.target === bg) {
        bg.remove();
        tableContext = '';
      }
    };
  }
  async function createRestaurant() {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal restaurant-create-modal" id="create-form"><div class="modal-head"><div><h2>Create restaurant organization</h2><p class="sub">Configure the restaurant, enable its modules, and create its admin login.</p></div><button type="button" class="close" aria-label="Close">×</button></div><section class="form-section"><h3>Organization details</h3><div class="form-grid"><label class="field full">Organization name<input name="name" placeholder="e.g. Foodway" required></label><label class="field full">Restaurant type<select name="businessType"><option value="restaurant">Restaurant</option><option value="cafe">Cafe</option><option value="bakery">Bakery</option><option value="cloud_kitchen">Cloud kitchen</option><option value="food_truck">Food truck</option><option value="catering">Catering</option></select></label><label class="field">Website / domain<input name="website" placeholder="example.com"></label><label class="field">Business phone<input name="phone" type="tel" required></label><label class="field full">Business address<input name="address" required></label><label class="field">GSTIN <small>Optional</small><input name="gstin" maxlength=15 placeholder="GST registration number"></label><label class="field">Default GST (%)<input name="taxRate" type="number" min="0" max="100" step="0.01" value="0"></label><label class="field">Free trial (days)<input name="trialDays" type="number" min="0" max="3650" step="1" value="4"><small>0 = full plan, no trial. After the trial the app locks until you activate it.</small></label></div></section><section class="form-section">${featurePickerMarkup()}</section><section class="form-section"><h3>Restaurant admin account</h3><div class="form-grid"><label class="field">First name<input name="firstName" autocomplete="given-name" required></label><label class="field">Last name<input name="lastName" autocomplete="family-name" required></label><label class="field">Admin email<input name="email" type="email" autocomplete="email" required></label><label class="field">Username<input name="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9._\-]{3,32}" autocomplete="username" required></label><p class="sub field full">A secure temporary password will be generated after creation. The owner can sign in with the username, email, or Restaurant ID.</p></div><div class="error" id="create-error" role="alert"></div></section><div class="modal-actions"><button class="btn primary create-submit">Create organization</button></div></form>`;
    document.body.append(bg);
    bg.querySelectorAll('.close').forEach(x => x.onclick = () => bg.remove());
    bindFeaturePicker(bg);
    bg.onclick = e => {
      if (e.target === bg) bg.remove();
    };
    bg.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const form = Object.fromEntries(new FormData(e.target)),
        err = bg.querySelector('#create-error'),
        submit = bg.querySelector('.create-submit');
      submit.disabled = true;
      submit.textContent = 'Creating…';
      const features = Object.fromEntries([...bg.querySelectorAll('[data-feature]')].map(x => [x.dataset.feature, x.checked])),
        body = {
          ...form,
          ownerName: [form.firstName, form.lastName].filter(Boolean).join(' '),
          features
        };
      delete body.firstName;
      delete body.lastName;
      try {
        const d = await req('/platform/restaurants', {
          method: 'POST',
          body: JSON.stringify(body)
        });
        bg.innerHTML = `<section class="modal"><div class="modal-head"><div><h2>Restaurant organization created</h2><p class="sub">Share these login details with the restaurant admin.</p></div><button type="button" class="close" aria-label="Close">×</button></div><p><b>${esc(d.restaurant.name)}</b> · ${esc(businessTypeLabel(d.restaurant.businessType))}</p><p>Restaurant ID: <b>${esc(d.restaurant.id)}</b></p><p>Plan: <b>${d.restaurant.subscription && d.restaurant.subscription.plan === 'trial' ? `Free trial, ${d.restaurant.subscription.daysLeft} days` : 'Full plan'}</b></p><p>Username: <b>${esc(d.restaurant.username)}</b></p><p>Admin email: <b>${esc(d.restaurant.email)}</b></p><label class="field">Admin password<input id="created-password" readonly value="${esc(d.restaurant.temporaryPassword)}"></label><div class="sub">They can sign in with the Restaurant ID, username, or email and this temporary password. They will choose a permanent password after signing in.</div><div class="modal-actions"><button type="button" class="btn soft" id="copy">Copy login details</button><button type="button" class="btn soft" id="another">Add another restaurant</button><button type="button" class="btn primary" id="done">Done</button></div></section>`;
        bg.querySelectorAll('.close').forEach(x => x.onclick = () => bg.remove());
        bg.querySelector('#copy').onclick = async () => {
          const text = `Restaurant: ${d.restaurant.name}
Restaurant ID: ${d.restaurant.id}
Username: ${d.restaurant.username}
Email: ${d.restaurant.email}
Temporary password: ${d.restaurant.temporaryPassword}`;
          try {
            await navigator.clipboard.writeText(text);
            toast('Login details copied');
          } catch {
            bg.querySelector('#created-password').select();
            toast('Copy the selected password');
          }
        };
        bg.querySelector('#another').onclick = async () => {
          bg.remove();
          await loadPlatformData();
          page = 'organizations';
          platformPage();
          createRestaurant();
        };
        bg.querySelector('#done').onclick = async () => {
          bg.remove();
          await loadPlatformData();
          page = 'organizations';
          platformPage();
        };
      } catch (x) {
        submit.disabled = false;
        submit.textContent = 'Create organization';
        err.textContent = x.message;
      }
    };
  }
  function draw() {
    if (role === 'platform_admin') platformPage();else if (posMode && window.AlGaziPOS) window.AlGaziPOS.render();else shell();
  }
  async function start() {
    if (!API || API.includes('YOUR-RENDER')) return login('Set your Render API URL in config.js first.');
    if (!token) return login();
    try {
      if (role === 'platform_admin') await loadPlatform();else await loadRestaurant();
    } catch (e) {
      clearSession();
      login(e.message);
    }
  }
  start();
})();
