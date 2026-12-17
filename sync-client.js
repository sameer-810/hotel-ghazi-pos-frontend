// Multi-device sync helpers for the website (the mobile app has the same logic in src/pos/syncCore.ts).
// The server merges a save with changes other devices made since this device last loaded (see
// backend/lib/stateSync.js). For that the client sends:
//   _rev            the revision it last saw,
//   _mt on items    when this device last changed that item (newer change wins on the server),
//   uid on orders   a random id, so two devices that create the same order number keep both orders,
//   _sync.deleted   items removed on this device since the last save, so a merge cannot bring them back.
(function () {
  'use strict';

  const SKIP = new Set(['staff']); // kept on the server separately, never part of the saved state
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const isIdArray = (a) => Array.isArray(a) && a.length > 0 && a.every((x) => isObj(x) && x.id != null);
  const newUid = () =>
    (window.crypto && typeof window.crypto.randomUUID === 'function')
      ? window.crypto.randomUUID()
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  const hashOf = (o) => {
    const { _mt, ...rest } = o;
    return JSON.stringify(rest);
  };

  function collectionKeys(state, base) {
    const keys = new Set(Object.keys((base && base.items) || {}));
    for (const k of Object.keys(state || {})) if (!SKIP.has(k) && isIdArray(state[k])) keys.add(k);
    return [...keys];
  }

  /** What the device has right after a load or a save: revision + a fingerprint of every item. */
  function snapshot(state, rev) {
    const items = {};
    for (const k of collectionKeys(state, null)) {
      const m = {};
      for (const o of state[k]) m[String(o.id)] = hashOf(o);
      items[k] = m;
    }
    return { rev: rev !== undefined ? rev : Number(state && state._rev) || 0, items };
  }

  /** Builds the PUT /api/state body. Stamps changed items, so call snapshot() right after it. */
  function prepare(state, base) {
    const now = Date.now();
    for (const o of Array.isArray(state.orders) ? state.orders : []) if (isObj(o) && !o.uid) o.uid = newUid();
    const deleted = {};
    const prevAll = (base && base.items) || {};
    for (const k of collectionKeys(state, base)) {
      const prev = prevAll[k] || {};
      const seen = new Set();
      for (const o of Array.isArray(state[k]) ? state[k] : []) {
        if (!isObj(o) || o.id == null) continue;
        const id = String(o.id);
        seen.add(id);
        if (prev[id] !== hashOf(o)) o._mt = now;
      }
      const gone = Object.keys(prev).filter((id) => !seen.has(id));
      if (gone.length) deleted[k] = gone;
    }
    const payload = { ...state, _rev: base ? base.rev : undefined, _sync: { deleted } };
    delete payload.staff;
    return payload;
  }

  /** Uploads photos still embedded in the menu and replaces them with links. upload(dataUrl) → url */
  async function uploadImages(state, upload) {
    for (const item of Array.isArray(state.menu) ? state.menu : []) {
      if (!isObj(item)) continue;
      if (typeof item.image === 'string' && item.image.startsWith('data:')) item.image = await upload(item.image);
      if (isObj(item.variantImages)) {
        for (const k of Object.keys(item.variantImages)) {
          const v = item.variantImages[k];
          if (typeof v === 'string' && v.startsWith('data:')) item.variantImages[k] = await upload(v);
        }
      }
    }
  }

  window.AlGaziSync = { snapshot, prepare, uploadImages };
})();
