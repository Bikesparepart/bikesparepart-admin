'use client';

import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Field } from '@/components/common/filters';
import { Section } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney, fromDateTimeInput, toDateTimeInput } from '@/lib/format';
import type { CouponDetail, CouponDiscountType } from '@/types/api';
import { ScopeEditor, scopeBody, scopeFromDetail, scopeProblem, type ScopeValue } from './scope-editor';

export const COUPON_CODE_RULE = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;

interface Draft {
  code: string;
  campaignName: string;
  description: string;
  discountType: CouponDiscountType;
  discountValue: string;
  minOrderValue: string;
  maxDiscount: string;
  startsAt: string;
  endsAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  firstOrderOnly: boolean;
  isActive: boolean;
  scope: ScopeValue;
}

function draftFrom(c?: CouponDetail): Draft {
  return {
    code: c?.code ?? '',
    campaignName: c?.campaignName ?? '',
    description: c?.description ?? '',
    discountType: c?.discountType ?? 'PERCENTAGE',
    discountValue: c ? String(c.discountValue) : '',
    minOrderValue: c ? String(c.minOrderValue) : '0',
    maxDiscount: c?.maxDiscount ? String(c.maxDiscount) : '',
    startsAt: toDateTimeInput(c?.startsAt),
    endsAt: toDateTimeInput(c?.endsAt),
    usageLimit: c?.usageLimit ? String(c.usageLimit) : '',
    perCustomerLimit: c?.perCustomerLimit ? String(c.perCustomerLimit) : '1',
    firstOrderOnly: c?.firstOrderOnly ?? false,
    isActive: c?.isActive ?? true,
    scope: c ? scopeFromDetail(c.scope, c, c.targets) : { scope: 'ALL', products: [], categoryIds: [], brandIds: [], modelIds: [] },
  };
}

const num = (v: string) => (v.trim() === '' ? null : Number(v));

/** Client-side checks mirroring couponRuleErrors(); the API re-validates everything. */
export function couponDraftErrors(d: Pick<Draft, 'code' | 'campaignName' | 'discountType' | 'discountValue' | 'minOrderValue' | 'maxDiscount' | 'startsAt' | 'endsAt' | 'usageLimit' | 'perCustomerLimit'>): Record<string, string> {
  const e: Record<string, string> = {};
  if (!COUPON_CODE_RULE.test(d.code)) e.code = '3–30 characters: A–Z, 0–9, "-" or "_"';
  if (d.campaignName.trim().length < 2) e.campaignName = 'At least 2 characters';
  const value = Number(d.discountValue);
  if (d.discountType === 'PERCENTAGE' && !(value > 0 && value <= 100)) e.discountValue = 'Between 0 and 100';
  if (d.discountType === 'FIXED_AMOUNT' && !(value > 0)) e.discountValue = 'Must be above zero';
  if (d.discountType !== 'FREE_SHIPPING' && !/^\d+(\.\d{1,2})?$/.test(d.discountValue)) e.discountValue = 'Enter a number (max 2 decimals)';
  if (!/^\d+(\.\d{1,2})?$/.test(d.minOrderValue || '0')) e.minOrderValue = 'Enter an amount';
  if (d.maxDiscount && (d.discountType !== 'PERCENTAGE' || !(Number(d.maxDiscount) >= 1))) e.maxDiscount = d.discountType !== 'PERCENTAGE' ? 'Only for percentage coupons' : 'At least ₹1';
  if (d.usageLimit && !/^[1-9]\d*$/.test(d.usageLimit)) e.usageLimit = 'A whole number ≥ 1';
  if (d.perCustomerLimit && !(/^[1-9]\d*$/.test(d.perCustomerLimit) && Number(d.perCustomerLimit) <= 1000)) e.perCustomerLimit = '1 to 1000';
  const start = fromDateTimeInput(d.startsAt);
  const end = fromDateTimeInput(d.endsAt);
  if (start && end && new Date(end) <= new Date(start)) e.endsAt = 'Must be after the start';
  return e;
}

export function couponBody(d: Draft) {
  return {
    code: d.code,
    campaignName: d.campaignName.trim(),
    description: d.description.trim() || null,
    discountType: d.discountType,
    discountValue: d.discountType === 'FREE_SHIPPING' ? 0 : Number(d.discountValue),
    minOrderValue: Number(d.minOrderValue || 0),
    maxDiscount: d.discountType === 'PERCENTAGE' ? num(d.maxDiscount) : null,
    startsAt: fromDateTimeInput(d.startsAt),
    endsAt: fromDateTimeInput(d.endsAt),
    usageLimit: num(d.usageLimit),
    perCustomerLimit: num(d.perCustomerLimit),
    firstOrderOnly: d.firstOrderOnly,
    isActive: d.isActive,
    ...scopeBody(d.scope),
  };
}

function example(d: Draft): string {
  const v = Number(d.discountValue);
  const min = Number(d.minOrderValue || 0);
  if (d.discountType === 'FREE_SHIPPING') return `Waives standard shipping on orders from ${formatMoney(min)}. Express delivery is still charged.`;
  if (d.discountType === 'FIXED_AMOUNT') return Number.isFinite(v) && v > 0 ? `${formatMoney(v)} off eligible items on orders from ${formatMoney(min)}.` : '';
  if (!(v > 0)) return '';
  const cap = d.maxDiscount ? `, capped at ${formatMoney(Number(d.maxDiscount))}` : '';
  return `${v}% off eligible items on orders from ${formatMoney(min)}${cap}. On a ₹2,000 cart: ${formatMoney(Math.min((2000 * v) / 100, d.maxDiscount ? Number(d.maxDiscount) : Infinity))} off.`;
}

export function CouponForm({ coupon, submitting, readOnly, onSubmit }: { coupon?: CouponDetail; submitting: boolean; readOnly?: boolean; onSubmit: (body: ReturnType<typeof couponBody>) => void }) {
  const [d, setD] = useState<Draft>(() => draftFrom(coupon));
  const [touched, setTouched] = useState(false);
  const errors = couponDraftErrors(d);
  const scopeError = scopeProblem(d.scope);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const show = (k: string) => (touched ? errors[k] : undefined);
  // Past orders refer to a redeemed coupon by its code, so the API refuses to rename it.
  const codeLocked = (coupon?.redemptionCount ?? 0) > 0;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (Object.keys(errors).length === 0 && !scopeError) onSubmit(couponBody(d));
      }}
    >
      <fieldset disabled={readOnly} className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Section title="Coupon">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Code"
                htmlFor="c-code"
                required
                error={show('code')}
                hint={
                  codeLocked
                    ? `Locked: used in ${coupon!.redemptionCount} order${coupon!.redemptionCount === 1 ? '' : 's'}. To use a new code, Duplicate this coupon and deactivate this one.`
                    : 'Customers type this at checkout. Upper-case.'
                }
              >
                <Input
                  id="c-code"
                  className={codeLocked ? 'cursor-not-allowed bg-muted font-mono uppercase text-muted-foreground' : 'font-mono uppercase'}
                  value={d.code}
                  readOnly={codeLocked}
                  aria-readonly={codeLocked || undefined}
                  onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s/g, '') })}
                  maxLength={30}
                />
              </Field>
              <Field label="Campaign name" htmlFor="c-name" required error={show('campaignName')}>
                <Input id="c-name" value={d.campaignName} onChange={(e) => set({ campaignName: e.target.value })} maxLength={120} />
              </Field>
              <Field label="Description" htmlFor="c-desc" className="sm:col-span-2" hint="Internal note or customer-facing terms (max 300 characters).">
                <Textarea id="c-desc" rows={2} maxLength={300} value={d.description} onChange={(e) => set({ description: e.target.value })} />
              </Field>
            </div>
          </Section>
          <Section title="Discount">
            <RadioGroup value={d.discountType} onValueChange={(t) => set({ discountType: t as CouponDiscountType })} className="mb-4 flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="PERCENTAGE" /> Percentage
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="FIXED_AMOUNT" /> Fixed amount
              </label>
              <label className="flex items-center gap-2 text-sm">
                <RadioGroupItem value="FREE_SHIPPING" /> Free shipping
              </label>
            </RadioGroup>
            <div className="grid gap-4 sm:grid-cols-3">
              {d.discountType !== 'FREE_SHIPPING' ? (
                <Field label={d.discountType === 'PERCENTAGE' ? 'Percent off' : 'Amount off (₹)'} htmlFor="c-value" required error={show('discountValue')}>
                  <Input id="c-value" inputMode="decimal" value={d.discountValue} onChange={(e) => set({ discountValue: e.target.value.trim() })} />
                </Field>
              ) : null}
              <Field label="Minimum order (₹)" htmlFor="c-min" error={show('minOrderValue')} hint="Subtotal of the cart">
                <Input id="c-min" inputMode="decimal" value={d.minOrderValue} onChange={(e) => set({ minOrderValue: e.target.value.trim() })} />
              </Field>
              {d.discountType === 'PERCENTAGE' ? (
                <Field label="Maximum discount (₹)" htmlFor="c-max" error={show('maxDiscount')} hint="Empty = no cap">
                  <Input id="c-max" inputMode="decimal" value={d.maxDiscount} onChange={(e) => set({ maxDiscount: e.target.value.trim() })} />
                </Field>
              ) : null}
            </div>
            {example(d) ? <p className="mt-3 rounded-md bg-muted/60 p-3 text-sm">{example(d)}</p> : null}
          </Section>
          <Section title="Eligible products">
            <ScopeEditor value={d.scope} onChange={(scope) => set({ scope })} />
            {touched && scopeError ? <p className="mt-2 text-xs text-destructive">{scopeError}</p> : null}
          </Section>
        </div>
        <div className="grid content-start gap-6">
          <Section title="Validity">
            <div className="grid gap-4">
              <Field label="Starts" htmlFor="c-start" hint="Empty = immediately">
                <Input id="c-start" type="datetime-local" value={d.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
              </Field>
              <Field label="Ends" htmlFor="c-end" error={show('endsAt')} hint="Empty = no end date">
                <Input id="c-end" type="datetime-local" value={d.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
              </Field>
            </div>
          </Section>
          <Section title="Limits">
            <div className="grid gap-4">
              <Field label="Total redemptions" htmlFor="c-usage" error={show('usageLimit')} hint="Empty = unlimited">
                <Input id="c-usage" inputMode="numeric" value={d.usageLimit} onChange={(e) => set({ usageLimit: e.target.value.trim() })} />
              </Field>
              <Field label="Per customer" htmlFor="c-per" error={show('perCustomerLimit')} hint="Empty = unlimited">
                <Input id="c-per" inputMode="numeric" value={d.perCustomerLimit} onChange={(e) => set({ perCustomerLimit: e.target.value.trim() })} />
              </Field>
              <label className="flex items-center justify-between gap-3 rounded-md border p-3">
                <span className="text-sm">First order only</span>
                <Switch checked={d.firstOrderOnly} onCheckedChange={(v) => set({ firstOrderOnly: v })} />
              </label>
              <label className="flex items-center justify-between gap-3 rounded-md border p-3">
                <span className="text-sm">Enabled</span>
                <Switch checked={d.isActive} onCheckedChange={(v) => set({ isActive: v })} />
              </label>
            </div>
          </Section>
          <p className="text-xs text-muted-foreground">Coupons are validated and redeemed on the server at checkout, inside the order transaction. One coupon per order.</p>
        </div>
      </fieldset>
      {!readOnly ? (
        <div className="sticky bottom-0 z-10 mt-6 flex justify-end border-t bg-background/95 py-3 backdrop-blur">
          <Button type="submit" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : null}
            {coupon ? 'Save changes' : 'Create coupon'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
