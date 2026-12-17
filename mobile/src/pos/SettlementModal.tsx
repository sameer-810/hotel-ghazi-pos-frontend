import { View, Text, TouchableOpacity } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { create } from 'zustand';
import { Fonts } from '../theme';
import { usePos } from './store';
import { usePosTheme } from './theme';
import { Sheet, PrimaryButton, SecondaryButton } from './ui';
import { clearPayFlags, findOrderByNo, money, orderNoOf, orderStatusOf, orderSubtotal, orderTypeKey, type Order } from './helpers';
import { useShallow } from 'zustand/react/shallow';

export type BillDiscountType = 'amount' | 'percent' | 'complimentary';

// The discount typed on the bill screen (website: ui.billDiscount*). Applied when payment is confirmed.
export const useBillDiscount = create<{
  orderNo: number | null;
  value: number;
  type: BillDiscountType;
  ensure: (no: number) => void;
  setType: (t: BillDiscountType) => void;
  setValue: (v: number) => void;
  clear: () => void;
}>()((set, get) => ({
  orderNo: null,
  value: 0,
  type: 'amount',
  ensure: (no) => {
    if (get().orderNo !== no) set({ orderNo: no, value: 0, type: 'amount' });
  },
  setType: (type) => set({ type, value: 0 }),
  setValue: (value) => set({ value }),
  clear: () => set({ orderNo: null, value: 0, type: 'amount' }),
}));

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function billTotals(o: Order, value: number, type: BillDiscountType) {
  const subtotal = orderSubtotal(o.items);
  const extras: { amount: number }[] = Array.isArray(o.extraCharges) ? o.extraCharges : [];
  const extrasTotal = extras.reduce((s, c) => s + Number(c.amount || 0), 0);
  const base = subtotal + extrasTotal;
  const discRupees = type === 'complimentary' ? base : type === 'percent' ? round2((base * Math.min(value, 100)) / 100) : Math.min(value, base);
  const total = Math.max(0, round2(base - discRupees));
  return { subtotal, extrasTotal, base, discRupees, total, hasDiscount: discRupees > 0 };
}

const METHODS = [
  { key: 'Cash', label: '💵 Cash' },
  { key: 'UPI', label: '📱 UPI' },
  { key: 'Card', label: '💳 Card' },
];

export default function SettlementModal() {
  const C = usePosTheme();
  const router = useRouter();
  const pathname = usePathname();
  const { data, settlementOrderNo, settlementMethod, setSettlement, openSettlement, commit } = usePos(useShallow((st) => ({ data: st.data, settlementOrderNo: st.settlementOrderNo, settlementMethod: st.settlementMethod, setSettlement: st.setSettlement, openSettlement: st.openSettlement, commit: st.commit })));
  const disc = useBillDiscount();

  const o = settlementOrderNo ? findOrderByNo(data, settlementOrderNo) : null;
  const visible = Boolean(o);
  const close = () => openSettlement(null);
  const { total } = o ? billTotals(o, disc.orderNo === orderNoOf(o) ? disc.value : 0, disc.orderNo === orderNoOf(o) ? disc.type : 'amount') : { total: 0 };

  const confirm = async () => {
    if (!o) return;
    const no = orderNoOf(o);
    const active = disc.orderNo === no;
    const value = active ? disc.value : 0;
    const type: BillDiscountType = active ? disc.type : 'amount';
    const t0 = billTotals(o, value, type).total;
    const method = settlementMethod;
    const fromNotPaid = Boolean(o.unpaidClosed || o.payLater); // collected later from the Not paid list
    // a takeaway / delivery still waiting to be handed over stays in the active orders, now paid (P)
    const keepOpen = Boolean(o.payLater) && orderStatusOf(o) === 'active' && orderTypeKey(o) !== 'dinein';
    close();
    disc.clear();
    await commit((d) => {
      const order = findOrderByNo(d, no);
      if (!order) return;
      const t = billTotals(order, value, type);
      order.subtotal = t.subtotal;
      order.discount = type === 'percent' ? value : round2(t.discRupees);
      order.discountType = type;
      order.taxAmount = 0;
      order.total = t.total;
      order.paid = true;
      order.payment = 'Paid';
      order.paymentMethod = type === 'complimentary' ? 'Cash' : method;
      order.amountPaid = type === 'complimentary' ? 0 : t.total;
      clearPayFlags(order);
      if (keepOpen) {
        order.paidOpen = true;
        return;
      }
      order.posStatus = 'closed';
      order.status = orderTypeKey(order) === 'delivery' ? 'Delivered' : 'Served';
      order.closedAt = new Date().toISOString();
    });
    if (fromNotPaid) usePos.getState().showToast(`Order #${no} paid · ${money(t0)}`);
    else if (pathname !== `/bill/${no}`) router.push(`/bill/${no}`);
  };

  // "Not paid": dine-in closes the bill and frees the table (it goes to Not paid on Home);
  // takeaway / delivery stay in the active orders, unpaid, until they are handed over.
  const notPaid = async () => {
    if (!o) return;
    const no = orderNoOf(o);
    const tk = orderTypeKey(o);
    close();
    disc.clear();
    if (tk === 'dinein') {
      await commit((d) => {
        const order = findOrderByNo(d, no);
        if (!order) return;
        order.paid = false;
        order.payment = 'Pending';
        order.amountPaid = 0;
        clearPayFlags(order);
        order.unpaidClosed = true;
        order.posStatus = 'closed';
        order.status = 'Served';
        order.closedAt = new Date().toISOString();
      });
      usePos.getState().showToast(`Order #${no} moved to Not paid`);
      router.dismissTo({ pathname: '/orders', params: { tab: 'dinein' } });
    } else {
      // stays in the active orders until handed over, and shows in the Not paid list meanwhile
      await commit((d) => {
        const order = findOrderByNo(d, no);
        if (!order) return;
        order.paid = false;
        order.payment = 'Pending';
        order.amountPaid = 0;
        clearPayFlags(order);
        order.payLater = true;
      });
      usePos.getState().showToast(`Order #${no} added to Not paid`);
      router.dismissTo('/');
    }
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <View style={{ alignItems: 'center', marginBottom: 16 }}>
        <Text style={{ fontFamily: Fonts.bold, fontSize: 18, color: C.ink }}>Checkout</Text>
        <Text style={{ fontFamily: Fonts.regular, fontSize: 13, color: C.muted, marginTop: 2 }}>Order #{o ? orderNoOf(o) : ''}</Text>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, backgroundColor: C.bg, borderRadius: 10, marginBottom: 14 }}>
        <Text style={{ fontFamily: Fonts.bold, fontSize: 14, color: C.muted }}>Total to collect</Text>
        <Text style={{ fontFamily: Fonts.bold, fontSize: 22, color: C.ink }}>{money(total)}</Text>
      </View>

      <Text style={{ fontFamily: Fonts.bold, fontSize: 12, color: C.muted, letterSpacing: 0.8, marginBottom: 8 }}>PAYMENT METHOD</Text>
      <View style={{ gap: 8, marginBottom: 14 }}>
        {METHODS.map((m) => {
          const active = settlementMethod === m.key;
          return (
            <TouchableOpacity
              key={m.key}
              activeOpacity={0.9}
              onPress={() => setSettlement({ method: m.key })}
              accessibilityState={{ selected: active }}
              style={{ borderWidth: 2, borderColor: active ? C.red : C.border, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center', backgroundColor: active ? C.red : 'transparent' }}
            >
              <Text style={{ fontFamily: Fonts.bold, fontSize: 15, color: active ? '#fff' : C.ink }}>
                {m.label}
                {m.key === 'Card' && active ? '  ✓ Swiped' : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <PrimaryButton label={`Confirm · ${money(total)}`} onPress={confirm} style={{ marginBottom: 8 }} />
      {o && !o.unpaidClosed && !o.payLater ? (
        <SecondaryButton danger label="Not paid · collect later" onPress={notPaid} style={{ marginBottom: 8 }} />
      ) : null}
      <SecondaryButton label="Cancel" onPress={close} />
    </Sheet>
  );
}
