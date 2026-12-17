// @ts-nocheck
// Ported verbatim from frontend/pos-data.js so the app and website share the same menu, tables and migration rules.
export type Variant = { key: string; label: string; diet: string; half: number|null; full: number|null; price: number|null; acHalf: number|null; acFull: number|null; acPrice: number|null };
export type MenuItem = { id: string; name: string; category: string; diet: string; price: number; acPrice: number; prices: any; variants: Variant[]; available: boolean; styles?: boolean; hideVariantSelector?: boolean; priceTitle?: boolean; image?: string; variantImages?: Record<string,string>; favorite?: boolean; shortCode?: string; menuRev?: number; [k: string]: any };
export type Table = { no: number; label: string; area: "non-ac"|"ac"; areaLabel: string };

  const posDish = (id, name, category, variants, extra = {}) => {
    const list = variants.map((v) => ({
      key: v.key,
      label: v.label,
      diet: v.diet || 'Veg',
      half: v.half ?? null,
      full: v.full ?? null,
      price: v.price ?? null,
      acHalf: v.acHalf ?? null,
      acFull: v.acFull ?? null,
      acPrice: v.acPrice ?? null,
    }));
    const allPrices = list
      .flatMap((v) => [v.half, v.full, v.price])
      .filter((x) => x != null)
      .map(Number);
    const minPrice = allPrices.length ? Math.min(...allPrices) : 0;
    const allAcPrices = list
      .flatMap((v) => [v.acHalf ?? v.half, v.acFull ?? v.full, v.acPrice ?? v.price])
      .filter((x) => x != null)
      .map(Number);
    const minAcPrice = allAcPrices.length ? Math.min(...allAcPrices) : minPrice;
    const first = list[0] || {};
    const prices =
      list.length === 1 && (first.half != null || first.full != null)
        ? { half: first.half, full: first.full }
        : null;
    return {
      id,
      name,
      category,
      diet: list.every((v) => v.diet === 'Veg') ? 'Veg' : 'Non-Veg',
      price: minPrice,
      acPrice: minAcPrice,
      prices,
      variants: list,
      available: true,
      menuRev: MENU_REV,
      ...extra,
    };
  };

  const V = (half, full = half * 2, acHalf = half + 10, acFull = acHalf * 2) => ({ key: 'veg', label: 'Veg', diet: 'Veg', half, full, acHalf, acFull });
  const E = (half, full = half * 2, acHalf = half + 10, acFull = acHalf * 2) => ({ key: 'egg', label: 'Egg', diet: 'Egg', half, full, acHalf, acFull });
  const C = (half, full = half * 2, acHalf = half + 10, acFull = acHalf * 2) => ({ key: 'chicken', label: 'Chicken', diet: 'Non-Veg', half, full, acHalf, acFull });
  const P = (half, full = half * 2, acHalf = half + 10, acFull = acHalf * 2) => ({ key: 'veg', label: 'Paneer', diet: 'Veg', half, full, acHalf, acFull });
  const one = (variant, price, acPrice = price + 10) => ({ ...variant, half: null, full: null, price, acPrice });
  const DRY_GRAVY = { styles: true };
  const DRINK = { hideVariantSelector: true, priceTitle: true };
  // Bump when DEFAULT_MENU changes so saved menus pick up the new built-in dishes.
  const MENU_REV = 3;

  const DEFAULT_MENU = [
    posDish('AF001', 'Fried Rice', 'Rice', [V(100, 200, 120, 240), E(110, 220, 120, 240), C(110, 220, 120, 240)]),
    posDish('AF002', 'Schezwan Fried Rice', 'Rice', [V(120), C(140)]),
    posDish('AF005', 'Singapore Fried Rice', 'Rice', [V(120), C(140)]),
    posDish('AF004', 'Hong Kong Fried Rice', 'Rice', [V(120), C(140)]),
    posDish('AF057', 'White Fried Rice', 'Rice', [V(120), C(140)]),
    posDish('AF007', 'Combo Rice', 'Rice', [C(120, 240, 140, 280)]),
    posDish('AF008', 'Manchurian Rice', 'Rice', [V(130), C(160)]),
    posDish('AF003', 'Triple Schezwan Rice', 'Rice', [V(140), C(170)]),
    posDish('AF006', 'Burnt Garlic Fried Rice', 'Rice', [V(110), C(130)]),

    posDish('AF009', 'Hakka Noodles', 'Noodles', [V(100), E(110), C(110)]),
    posDish('AF010', 'Schezwan Noodles', 'Noodles', [V(120), C(140)]),
    posDish('AF013', 'Singapore Noodles', 'Noodles', [V(120), C(140)]),
    posDish('AF012', 'Hong Kong Noodles', 'Noodles', [V(130), C(150)]),
    posDish('AF058', 'White Noodles', 'Noodles', [V(120), C(140)]),
    posDish('AF014', 'Manchurian Noodles', 'Noodles', [V(160), C(180)]),
    posDish('AF011', 'Triple Schezwan Noodles', 'Noodles', [V(140), C(170)]),

    posDish('AF015', 'Manchow Soup', 'Soup', [V(80), C(90)]),
    posDish('AF016', 'Talumain Soup', 'Soup', [V(80), C(90)]),
    posDish('AF017', 'Noodle Soup', 'Soup', [V(80), C(90)]),
    posDish('AF018', 'Tomato Soup', 'Soup', [V(80), C(90)]),
    posDish('AF019', 'Clear Soup', 'Soup', [V(90), C(100)]),
    posDish('AF059', 'Royal Soup', 'Soup', [V(90), C(100)]),
    posDish('AF060', 'Ginger Soup', 'Soup', [C(90)]),
    posDish('AF061', 'Long Fong Soup', 'Soup', [C(90)]),

    posDish('AF045', 'Bhel', 'Dishes', [V(130), C(150)]),
    posDish('AF020', 'Manchurian', 'Dishes', [V(160), C(180)], DRY_GRAVY),
    posDish('AF021', 'Chilly', 'Dishes', [V(160), C(180)], DRY_GRAVY),
    posDish('AF022', 'Schezwan', 'Dishes', [V(160), C(180)], DRY_GRAVY),
    posDish('AF023', 'Garlic', 'Dishes', [V(160), C(180)], DRY_GRAVY),
    posDish('AF024', 'Ginger', 'Dishes', [V(160), C(180)], DRY_GRAVY),
    posDish('AF042', 'Hong Kong', 'Dishes', [V(170), C(190)], DRY_GRAVY),
    posDish('AF043', 'Sweet & Sour', 'Dishes', [V(170), C(190)], DRY_GRAVY),
    posDish('AF044', 'Crispy', 'Dishes', [V(180), C(190)], DRY_GRAVY),
    posDish('AF046', 'Paneer Chilly', 'Dishes', [P(180)], DRY_GRAVY),
    posDish('AF047', 'Paneer Crispy', 'Dishes', [P(200)]),
    posDish('AF048', 'Lollypop Fry (8 pcs)', 'Dishes', [C(170)]),
    posDish('AF049', 'Lollypop', 'Dishes', [C(200)], DRY_GRAVY),
    posDish('AF050', 'Lollypop Crispy', 'Dishes', [C(200)]),

    posDish('AF051', 'American Chopsuey', 'Chopsuey', [V(150), C(170)]),
    posDish('AF052', 'Chinese Chopsuey', 'Chopsuey', [V(150), C(170)]),
    posDish('AF053', 'Schezwan Chopsuey', 'Chopsuey', [V(170), C(190)]),

    posDish('AF054', 'Spring Roll', 'Spring Roll', [one(V(0), 200, 220), one(E(0), 240, 300), one(C(0), 240, 300)]),
    posDish('AF055', 'Schezwan Roll', 'Spring Roll', [one(V(0), 200, 220), one(C(0), 240, 260)]),

    posDish('AF025', 'Tandoori Kepsa', 'Kepsa', [C(800)]),
    posDish('AF026', 'Lollypop Kepsa', 'Kepsa', [C(800)]),
    posDish('AF027', 'Chilly Kepsa', 'Kepsa', [C(800)]),
    posDish('AF028', 'Singapore Special Kepsa', 'Kepsa', [C(900)]),
    posDish('AF056', 'Schezwan Special Kepsa', 'Kepsa', [C(900)]),

    posDish('AF029', 'Cold Drink (₹10)', 'Cold Drinks', [{ key: 'regular', label: '', diet: 'Veg', price: 10, acPrice: 10 }], DRINK),
    posDish('AF030', 'Cold Drink (₹20)', 'Cold Drinks', [{ key: 'regular', label: '', diet: 'Veg', price: 20, acPrice: 20 }], DRINK),
    posDish('AF031', 'Cold Drink (₹30)', 'Cold Drinks', [{ key: 'regular', label: '', diet: 'Veg', price: 30, acPrice: 30 }], DRINK),
    posDish('AF032', 'Cold Drink (₹40)', 'Cold Drinks', [{ key: 'regular', label: '', diet: 'Veg', price: 40, acPrice: 40 }], DRINK),
    posDish('AF034', 'Fried Noodles', 'Extras', [{ key: 'veg', label: 'Veg', diet: 'Veg', price: 20, acPrice: 20 }], { hideVariantSelector: true }),
    posDish('AF035', 'Schezwan Chutney', 'Extras', [{ key: 'veg', label: 'Veg', diet: 'Veg', price: 20, acPrice: 20 }], { hideVariantSelector: true }),
    posDish('AF036', 'Boiled Egg', 'Extras', [{ key: 'egg', label: 'Egg', diet: 'Egg', price: 20, acPrice: 20 }], { hideVariantSelector: true }),
    posDish('AF037', 'Single Omelette', 'Extras', [{ key: 'egg', label: 'Egg', diet: 'Egg', price: 30, acPrice: 30 }], { hideVariantSelector: true }),
    posDish('AF038', 'Double Omelette', 'Extras', [{ key: 'egg', label: 'Egg', diet: 'Egg', price: 50, acPrice: 50 }], { hideVariantSelector: true }),
    posDish('AF039', 'Extra Gravy', 'Extras', [{ key: 'veg', label: 'Veg', diet: 'Veg', price: 40, acPrice: 40 }], { hideVariantSelector: true }),
    posDish('AF041', 'Water (₹10)', 'Water', [{ key: 'regular', label: '', diet: 'Veg', price: 10, acPrice: 10 }], DRINK),
    posDish('AF040', 'Water (₹20)', 'Water', [{ key: 'regular', label: '', diet: 'Veg', price: 20, acPrice: 20 }], DRINK),
  ];

  const CATEGORY_ORDER = [
    'Rice',
    'Noodles',
    'Soup',
    'Dishes',
    'Chopsuey',
    'Spring Roll',
    'Kepsa',
    'Cold Drinks',
    'Extras',
    'Water',
  ];

  const TABLES = [
    { no: 1, label: 'Table 1', area: 'non-ac', areaLabel: 'Non-AC' },
    { no: 2, label: 'Table 2', area: 'non-ac', areaLabel: 'Non-AC' },
    { no: 3, label: 'Table 3', area: 'non-ac', areaLabel: 'Non-AC' },
    { no: 4, label: 'Table 4', area: 'non-ac', areaLabel: 'Non-AC' },
    { no: 5, label: 'Table 5', area: 'ac', areaLabel: 'AC' },
    { no: 6, label: 'Table 6', area: 'ac', areaLabel: 'AC' },
    { no: 7, label: 'Table 7', area: 'ac', areaLabel: 'AC' },
    { no: 8, label: 'Table 8', area: 'ac', areaLabel: 'AC' },
    { no: 9, label: 'Table 9', area: 'ac', areaLabel: 'AC' },
    { no: 10, label: 'Table 10', area: 'ac', areaLabel: 'AC' },
  ];

  const MAX_ORDERS_PER_TABLE = 4;

  function phoneKey(value) {
    const digits = String(value || '').replace(/\D/g, '');
    return digits.length > 10 ? digits.slice(-10) : digits;
  }

  function formatPhone(value) {
    const key = phoneKey(value);
    if (key.length === 10) return key.slice(0, 5) + ' ' + key.slice(5);
    return String(value || '').trim();
  }

  function ensurePosMenu(menu) {
    const list = Array.isArray(menu) ? menu : [];
    const onlyLegacy = list.length > 0 && list.every((m) => /^HG\d+$/.test(String(m.id || '')));
    if (!list.length || onlyLegacy) {
      return { menu: DEFAULT_MENU.map((m) => JSON.parse(JSON.stringify(m))), migrated: true };
    }
    const isBuiltIn = (m) => /^AF\d+$/.test(String(m.id || ''));
    if (list.some((m) => isBuiltIn(m) && m.menuRev !== MENU_REV)) {
      const saved = new Map(list.filter(isBuiltIn).map((m) => [m.id, m]));
      const fresh = DEFAULT_MENU.map((d) => {
        const old = saved.get(d.id);
        const m = JSON.parse(JSON.stringify(d));
        if (old) {
          if (old.available === false) m.available = false;
          if (old.favorite) m.favorite = true;
          if (old.shortCode) m.shortCode = old.shortCode;
          if (old.image && old.name === d.name) m.image = old.image;
        }
        return m;
      });
      return { menu: [...fresh, ...list.filter((m) => !isBuiltIn(m))], migrated: true };
    }
    return {
      menu: list.map((m) => {
        if (Array.isArray(m.variants) && m.variants.length) return m;
        const diet = m.diet === 'Veg' ? 'Veg' : m.diet === 'Egg' ? 'Egg' : 'Non-Veg';
        const variant = {
          key: diet === 'Veg' ? 'veg' : diet === 'Egg' ? 'egg' : 'chicken',
          label: diet === 'Veg' ? 'Veg' : diet === 'Egg' ? 'Egg' : 'Chicken',
          diet,
          half: m.prices?.half != null ? Number(m.prices.half) : null,
          full: m.prices?.full != null ? Number(m.prices.full) : null,
          price: !m.prices ? Number(m.price || 0) : null,
        };
        return { ...m, variants: [variant], hideVariantSelector: true };
      }),
      migrated: false,
    };
  }

export const RESTAURANT = {
  name: "AL-GAZI",
  sub: "CHINESE RESTAURANT",
  brandName: "Al-Gazi",
  tagline: "Chinese Restaurant",
  footer: "Thank you, visit again!",
  billTitle: "TAX INVOICE",
  billSubtitle: "GST Invoice",
};

export { DEFAULT_MENU, CATEGORY_ORDER, TABLES, MAX_ORDERS_PER_TABLE, ensurePosMenu, phoneKey, formatPhone };
