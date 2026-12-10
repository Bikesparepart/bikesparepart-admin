import { formatMoney } from '@/lib/format';
import type { Coupon, Promotion } from '@/types/api';

export function describeDiscount(c: Pick<Coupon, 'discountType' | 'discountValue' | 'maxDiscount' | 'minOrderValue'>): string {
  const base = c.discountType === 'PERCENTAGE' ? `${c.discountValue}% off` : c.discountType === 'FIXED_AMOUNT' ? `${formatMoney(c.discountValue)} off` : 'Free shipping';
  const cap = c.discountType === 'PERCENTAGE' && c.maxDiscount ? ` (max ${formatMoney(c.maxDiscount)})` : '';
  const min = c.minOrderValue > 0 ? ` · min ${formatMoney(c.minOrderValue)}` : '';
  return base + cap + min;
}

export function describePromotion(p: Pick<Promotion, 'type' | 'value' | 'buyQuantity' | 'getQuantity'>): string {
  switch (p.type) {
    case 'PERCENTAGE_OFF':
      return `${p.value ?? 0}% off`;
    case 'FIXED_OFF':
      return `${formatMoney(p.value ?? 0)} off`;
    case 'BUY_X_GET_Y':
      return `Buy ${p.buyQuantity ?? '?'} get ${p.getQuantity ?? '?'}`;
    case 'FREE_SHIPPING':
      return 'Free shipping';
    case 'FEATURED':
      return 'Featured (no discount)';
  }
}
