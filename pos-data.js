(() => {
  'use strict';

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

  function foodMarkSvg(diet) {
    if (diet === 'Veg') {
      return '<span class="pos-food-mark veg" title="Veg"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2.5" fill="#fff" stroke="#1e8e3e" stroke-width="1.6"/><circle cx="8" cy="8" r="3.4" fill="#1e8e3e"/></svg></span>';
    }
    if (diet === 'Egg') {
      return '<span class="pos-food-mark egg" title="Egg"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2.5" fill="#fff" stroke="#d97706" stroke-width="1.6"/><circle cx="8" cy="8" r="3.4" fill="#eab308"/></svg></span>';
    }
    return '<span class="pos-food-mark nonveg" title="Non-Veg"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2.5" fill="#fff" stroke="#d92e2e" stroke-width="1.6"/><polygon points="8,4 12,11.5 4,11.5" fill="#d92e2e"/></svg></span>';
  }

  function categoryIconSvg(cat) {
    const key = String(cat || '').toLowerCase();
    if (key.includes('rice')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16a8 8 0 0 1-16 0Z"/><path d="M7 12a5 5 0 0 1 10 0"/><path d="M9 19h6"/></svg>';
    }
    if (key.includes('noodle')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h16a7 7 0 0 1-14 0Z"/><path d="M7 4l10 9"/><path d="M11 4l6 9"/><path d="M8 9c1.5-1 3 1 4.5 0s3 1 4.5 0"/></svg>';
    }
    if (key.includes('soup')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h16a7 7 0 0 1-14 0Z"/><path d="M8 5v3"/><path d="M12 4v4"/><path d="M16 5v3"/></svg>';
    }
    if (key.includes('gravy') || key.includes('dishes') || key.includes('dish')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13h14a6 6 0 0 1-12 0Z"/><path d="M8 10c1-1.5 2-1.5 3 0s2 1.5 3 0 2-1.5 3 0"/><path d="M9 19h6"/></svg>';
    }
    if (key.includes('chopsuey')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h16a7 7 0 0 1-14 0Z"/><path d="M8 7c1-2 3-2 4 0s3 2 4 0"/><path d="M6 10c1.5-1 3 1 4.5 0s3 1 4.5 0"/></svg>';
    }
    if (key.includes('spring') || key.includes('roll')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="8" rx="4"/><path d="M8 8v8"/><path d="M12 8v8"/><path d="M16 8v8"/></svg>';
    }
    if (key.includes('kepsa')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="14" rx="8" ry="4"/><path d="M7 13c1-4 9-4 10 0"/><circle cx="12" cy="8" r="1.5"/></svg>';
    }
    if (key.includes('drink')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10l-1.2 13H8.2L7 7Z"/><path d="M12 7l2-4h3"/></svg>';
    }
    if (key.includes('water')) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3h4v3l2 2v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V8l2-2V3Z"/><path d="M8 13h8"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 14h14a5 5 0 0 1-10 0Z"/><circle cx="12" cy="9" r="3"/></svg>';
  }

  function plateArtSvg(category, size = 'thumb') {
    const key = String(category || '').toLowerCase();
    const cls = size === 'hero' ? 'pos-plate-svg hero' : 'pos-plate-svg';
    if (key.includes('noodle')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="54" rx="38" ry="9" fill="#e5e7eb"/>
        <ellipse cx="48" cy="52" rx="35" ry="7.5" fill="#ffffff" stroke="#d1d5db" stroke-width="1.2"/>
        <path d="M22 49c4-18 48-18 52 0z" fill="#f7d070"/>
        <path d="M27 44c8-6 18 4 27-4s13 2 16 4" fill="none" stroke="#d97706" stroke-width="2" stroke-linecap="round"/>
        <path d="M31 39c6-5 15 3 22-3s11 2 13 4" fill="none" stroke="#b45309" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="38" cy="40" r="2" fill="#16a34a"/><circle cx="52" cy="38" r="2" fill="#dc2626"/><circle cx="60" cy="43" r="1.8" fill="#16a34a"/>
      </svg>`;
    }
    if (key.includes('soup')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="54" rx="36" ry="8" fill="#e5e7eb"/>
        <path d="M20 34h56c-2 16-14 22-28 22s-26-6-28-22Z" fill="#ffffff" stroke="#d1d5db" stroke-width="1.3"/>
        <ellipse cx="48" cy="34" rx="28" ry="7" fill="#b91c1c"/>
        <ellipse cx="48" cy="34" rx="24" ry="5" fill="#dc2626"/>
        <circle cx="40" cy="33" r="2" fill="#fde047"/><circle cx="54" cy="35" r="2" fill="#16a34a"/><circle cx="48" cy="32" r="1.6" fill="#fef08a"/>
        <path d="M37 22c-2-3 2-5 0-8M48 20c-2-3 2-5 0-8M59 22c-2-3 2-5 0-8" fill="none" stroke="#9ca3af" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;
    }
    if (key.includes('gravy') || key.includes('dishes') || key.includes('dish')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="54" rx="36" ry="8" fill="#e5e7eb"/>
        <path d="M22 35h52c-2 15-13 20-26 20s-24-5-26-20Z" fill="#f9fafb" stroke="#d1d5db" stroke-width="1.3"/>
        <ellipse cx="48" cy="35" rx="26" ry="6.5" fill="#991b1b"/>
        <circle cx="39" cy="34" r="4" fill="#b45309"/><circle cx="51" cy="36" r="4.5" fill="#c2410c"/><circle cx="58" cy="33" r="3" fill="#b45309"/>
        <circle cx="46" cy="32" r="1.8" fill="#22c55e"/><circle cx="53" cy="33" r="1.6" fill="#22c55e"/>
      </svg>`;
    }
    if (key.includes('chopsuey')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="54" rx="38" ry="9" fill="#e5e7eb"/>
        <ellipse cx="48" cy="52" rx="35" ry="7.5" fill="#ffffff" stroke="#d1d5db" stroke-width="1.2"/>
        <path d="M22 49c4-18 48-18 52 0z" fill="#f7d070"/>
        <path d="M27 44c8-6 18 4 27-4s13 2 16 4" fill="none" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
        <circle cx="40" cy="42" r="2.5" fill="#dc2626"/><circle cx="55" cy="40" r="2.5" fill="#16a34a"/><circle cx="62" cy="45" r="2" fill="#dc2626"/>
        <path d="M34 38c2-4 6 0 8-4s6 0 8-4" fill="none" stroke="#d97706" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;
    }
    if (key.includes('spring') || key.includes('roll')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="58" rx="22" ry="5" fill="#e5e7eb"/>
        <rect x="20" y="28" width="56" height="24" rx="12" fill="#f9fafb" stroke="#d1d5db" stroke-width="1.3"/>
        <rect x="23" y="31" width="50" height="18" rx="9" fill="#f59e0b"/>
        <line x1="36" y1="31" x2="36" y2="49" stroke="#d97706" stroke-width="1.4"/>
        <line x1="48" y1="31" x2="48" y2="49" stroke="#d97706" stroke-width="1.4"/>
        <line x1="60" y1="31" x2="60" y2="49" stroke="#d97706" stroke-width="1.4"/>
        <circle cx="30" cy="40" r="2" fill="#16a34a"/><circle cx="66" cy="40" r="2" fill="#16a34a"/>
      </svg>`;
    }
    if (key.includes('kepsa')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="54" rx="40" ry="9.5" fill="#e5e7eb"/>
        <ellipse cx="48" cy="51.5" rx="37" ry="8" fill="#ffffff" stroke="#d1d5db" stroke-width="1.2"/>
        <path d="M19 50c6-22 52-22 58 0z" fill="#f59e0b"/>
        <path d="M25 48c5-15 41-15 46 0z" fill="#fbbf24"/>
        <ellipse cx="42" cy="40" rx="7" ry="4" fill="#b91c1c"/><ellipse cx="55" cy="42" rx="6.5" ry="3.8" fill="#991b1b"/>
        <circle cx="34" cy="44" r="1.8" fill="#16a34a"/><circle cx="49" cy="36" r="1.8" fill="#fef3c7"/><circle cx="62" cy="46" r="1.8" fill="#16a34a"/>
      </svg>`;
    }
    if (key.includes('drink')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="58" rx="18" ry="4.5" fill="#e5e7eb"/>
        <path d="M35 20h26l-3.5 36h-19L35 20Z" fill="#fee2e2" stroke="#fca5a5" stroke-width="1.2"/>
        <path d="M36.5 26h23l-2.8 29h-17.4L36.5 26Z" fill="#dc2626"/>
        <rect x="42" y="29" width="5" height="5" rx="1" fill="#fecaca" opacity=".75"/>
        <rect x="50" y="34" width="5" height="5" rx="1" fill="#fecaca" opacity=".65"/>
        <path d="M51 26l6-14h4" fill="none" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    }
    if (key.includes('water')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="59" rx="16" ry="4" fill="#e5e7eb"/>
        <rect x="43" y="10" width="10" height="5" rx="1.5" fill="#2563eb"/>
        <path d="M44 15h8l4 8v32a3 3 0 0 1-3 3H43a3 3 0 0 1-3-3V23l4-8Z" fill="#dbeafe" stroke="#60a5fa" stroke-width="1.4"/>
        <rect x="40" y="32" width="16" height="12" fill="#3b82f6" opacity=".85"/>
        <path d="M40 48h16" stroke="#93c5fd" stroke-width="1.5"/>
      </svg>`;
    }
    if (key.includes('extra')) {
      return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
        <ellipse cx="48" cy="54" rx="30" ry="7.5" fill="#e5e7eb"/>
        <ellipse cx="48" cy="51.5" rx="27" ry="6" fill="#ffffff" stroke="#d1d5db" stroke-width="1.2"/>
        <circle cx="48" cy="43" r="9" fill="#fde68a" stroke="#f59e0b" stroke-width="1.4"/>
        <circle cx="48" cy="43" r="4" fill="#f97316"/>
      </svg>`;
    }
    // Default: Rice
    return `<svg class="${cls}" viewBox="0 0 96 68" aria-hidden="true">
      <ellipse cx="48" cy="54" rx="38" ry="9" fill="#e5e7eb"/>
      <ellipse cx="48" cy="51.5" rx="35" ry="7.5" fill="#ffffff" stroke="#d1d5db" stroke-width="1.2"/>
      <path d="M22 50c5-22 47-22 52 0z" fill="#f5e6c4"/>
      <path d="M27 50c4-16 38-16 42 0z" fill="#fbf3dc"/>
      <circle cx="38" cy="41" r="2" fill="#22c55e"/><circle cx="48" cy="36" r="2" fill="#ef4444"/><circle cx="57" cy="42" r="2" fill="#22c55e"/>
      <circle cx="44" cy="45" r="1.8" fill="#f97316"/><circle cx="52" cy="46" r="1.6" fill="#ef4444"/><circle cx="34" cy="47" r="1.6" fill="#f59e0b"/>
    </svg>`;
  }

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

  window.ALGAZI_POS_DATA = {
    RESTAURANT: {
      name: 'AL-GAZI',
      sub: 'CHINESE RESTAURANT',
      brandName: 'Al-Gazi',
      tagline: 'Chinese Restaurant',
      footer: 'Thank you, visit again!',
      billTitle: 'TAX INVOICE',
      billSubtitle: 'GST Invoice',
    },
    CATEGORY_ORDER,
    TABLES,
    MAX_ORDERS_PER_TABLE,
    DEFAULT_MENU,
    ensurePosMenu,
    foodMarkSvg,
    categoryIconSvg,
    plateArtSvg,
    phoneKey,
    formatPhone,
  };
})();

// Customer phone boxes take only a 10-digit mobile number: digits only, no more than 10.
// A pasted "+91 98765 43210" keeps its last 10 digits.
(function limitCustomerPhones() {
  if (typeof document === 'undefined') return;
  const SEL = '#pos-cust-phone, #customer-phone, #reservation-form input[name="phone"]';
  document.addEventListener(
    'input',
    (e) => {
      const el = e.target;
      if (!el || !el.matches || !el.matches(SEL)) return;
      const digits = String(el.value || '').replace(/\D/g, '');
      const pasted = e.inputType === 'insertFromPaste' || e.inputType === 'insertReplacementText';
      const next = digits.length > 10 ? (pasted ? digits.slice(-10) : digits.slice(0, 10)) : digits;
      if (next !== el.value) el.value = next;
    },
    true
  );
  document.addEventListener(
    'focusin',
    (e) => {
      const el = e.target;
      if (el && el.matches && el.matches(SEL)) el.setAttribute('inputmode', 'numeric');
    },
    true
  );
})();
