'use client';

import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Field } from '@/components/common/filters';
import { SingleImageUpload } from '@/components/common/image-upload';
import { Section } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { fromDateTimeInput, humanize, toDateTimeInput } from '@/lib/format';
import { PROMOTION_CHANNELS, PROMOTION_STATUSES, PROMOTION_TYPES, type PromotionChannel, type PromotionDetail, type PromotionStatus, type PromotionType } from '@/types/api';
import { ScopeEditor, scopeBody, scopeFromDetail, scopeProblem, type ScopeValue } from './scope-editor';

const TYPE_LABEL: Record<PromotionType, string> = {
  PERCENTAGE_OFF: 'Percentage off',
  FIXED_OFF: 'Fixed amount off',
  BUY_X_GET_Y: 'Buy X get Y',
  FREE_SHIPPING: 'Free shipping',
  FEATURED: 'Featured / banner only',
};
const CHANNEL_LABEL: Record<PromotionChannel, string> = { BOTH: 'Mobile app and website', MOBILE: 'Mobile app only', WEB: 'Website only' };

interface Draft {
  title: string;
  description: string;
  bannerUrl: string | null;
  type: PromotionType;
  value: string;
  buyQuantity: string;
  getQuantity: string;
  startsAt: string;
  endsAt: string;
  priority: string;
  displayOrder: string;
  channel: PromotionChannel;
  status: PromotionStatus;
  scope: ScopeValue;
}

export function promotionDraftErrors(d: Pick<Draft, 'title' | 'type' | 'value' | 'buyQuantity' | 'getQuantity' | 'startsAt' | 'endsAt' | 'priority' | 'displayOrder'>): Record<string, string> {
  const e: Record<string, string> = {};
  if (d.title.trim().length < 2) e.title = 'At least 2 characters';
  const v = Number(d.value);
  if (d.type === 'PERCENTAGE_OFF' && !(v > 0 && v < 100)) e.value = 'Between 0 and 100';
  if (d.type === 'FIXED_OFF' && !(v > 0)) e.value = 'Must be above zero';
  if (d.type === 'BUY_X_GET_Y') {
    if (!/^[1-9]\d?$|^100$/.test(d.buyQuantity)) e.buyQuantity = '1 to 100';
    if (!/^[1-9]\d?$|^100$/.test(d.getQuantity)) e.getQuantity = '1 to 100';
  }
  const start = fromDateTimeInput(d.startsAt);
  const end = fromDateTimeInput(d.endsAt);
  if (!start) e.startsAt = 'Required';
  if (!end) e.endsAt = 'Required';
  if (start && end && new Date(end) <= new Date(start)) e.endsAt = 'Must be after the start';
  if (!/^\d+$/.test(d.priority) || Number(d.priority) > 1000) e.priority = '0 to 1000';
  if (!/^\d+$/.test(d.displayOrder) || Number(d.displayOrder) > 1000) e.displayOrder = '0 to 1000';
  return e;
}

export function PromotionForm({ promotion, submitting, readOnly, onSubmit }: { promotion?: PromotionDetail; submitting: boolean; readOnly?: boolean; onSubmit: (body: object) => void }) {
  const [d, setD] = useState<Draft>(() => ({
    title: promotion?.title ?? '',
    description: promotion?.description ?? '',
    bannerUrl: promotion?.bannerUrl ?? null,
    type: promotion?.type ?? 'PERCENTAGE_OFF',
    value: promotion?.value !== null && promotion?.value !== undefined ? String(promotion.value) : '',
    buyQuantity: promotion?.buyQuantity ? String(promotion.buyQuantity) : '',
    getQuantity: promotion?.getQuantity ? String(promotion.getQuantity) : '',
    startsAt: toDateTimeInput(promotion?.startsAt),
    endsAt: toDateTimeInput(promotion?.endsAt),
    priority: String(promotion?.priority ?? 0),
    displayOrder: String(promotion?.displayOrder ?? 0),
    channel: promotion?.channel ?? 'BOTH',
    status: promotion?.status ?? 'DRAFT',
    scope: promotion ? scopeFromDetail(promotion.scope, promotion, promotion.targets) : { scope: 'ALL', products: [], categoryIds: [], brandIds: [], modelIds: [] },
  }));
  const [touched, setTouched] = useState(false);
  const errors = promotionDraftErrors(d);
  const scopeError = scopeProblem(d.scope);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const show = (k: string) => (touched ? errors[k] : undefined);
  const needsValue = d.type === 'PERCENTAGE_OFF' || d.type === 'FIXED_OFF';

  function submit() {
    setTouched(true);
    if (Object.keys(errors).length || scopeError) return;
    onSubmit({
      title: d.title.trim(),
      description: d.description.trim() || null,
      bannerUrl: d.bannerUrl,
      type: d.type,
      value: needsValue ? Number(d.value) : null,
      buyQuantity: d.type === 'BUY_X_GET_Y' ? Number(d.buyQuantity) : null,
      getQuantity: d.type === 'BUY_X_GET_Y' ? Number(d.getQuantity) : null,
      startsAt: fromDateTimeInput(d.startsAt),
      endsAt: fromDateTimeInput(d.endsAt),
      priority: Number(d.priority),
      displayOrder: Number(d.displayOrder),
      channel: d.channel,
      status: d.status,
      ...scopeBody(d.scope),
    });
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <fieldset disabled={readOnly} className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Section title="Campaign">
            <div className="grid gap-4">
              <Field label="Title" htmlFor="pr-title" required error={show('title')}>
                <Input id="pr-title" maxLength={120} value={d.title} onChange={(e) => set({ title: e.target.value })} />
              </Field>
              <Field label="Description" htmlFor="pr-desc">
                <Textarea id="pr-desc" rows={3} maxLength={500} value={d.description} onChange={(e) => set({ description: e.target.value })} />
              </Field>
              <Field label="Banner image" hint="Shown in the app and website promotion slots for this channel.">
                <SingleImageUpload folder="promotions" value={d.bannerUrl} onChange={(bannerUrl) => set({ bannerUrl })} label="Upload banner" disabled={readOnly} />
              </Field>
            </div>
          </Section>
          <Section title="Offer" description="Promotions are merchandising campaigns shown to customers. Checkout discounts are applied only through coupons.">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Type" className="sm:col-span-3">
                <Select value={d.type} onValueChange={(t) => set({ type: t as PromotionType })} disabled={readOnly}>
                  <SelectTrigger className="w-full sm:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROMOTION_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TYPE_LABEL[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {needsValue ? (
                <Field label={d.type === 'PERCENTAGE_OFF' ? 'Percent' : 'Amount (₹)'} htmlFor="pr-value" required error={show('value')}>
                  <Input id="pr-value" inputMode="decimal" value={d.value} onChange={(e) => set({ value: e.target.value.trim() })} />
                </Field>
              ) : null}
              {d.type === 'BUY_X_GET_Y' ? (
                <>
                  <Field label="Buy quantity" htmlFor="pr-buy" required error={show('buyQuantity')}>
                    <Input id="pr-buy" inputMode="numeric" value={d.buyQuantity} onChange={(e) => set({ buyQuantity: e.target.value.trim() })} />
                  </Field>
                  <Field label="Get quantity" htmlFor="pr-get" required error={show('getQuantity')}>
                    <Input id="pr-get" inputMode="numeric" value={d.getQuantity} onChange={(e) => set({ getQuantity: e.target.value.trim() })} />
                  </Field>
                </>
              ) : null}
            </div>
          </Section>
          <Section title="Products in the promotion">
            <ScopeEditor value={d.scope} onChange={(scope) => set({ scope })} />
            {touched && scopeError ? <p className="mt-2 text-xs text-destructive">{scopeError}</p> : null}
          </Section>
        </div>
        <div className="grid content-start gap-6">
          <Section title="Publishing">
            <div className="grid gap-4">
              <Field label="Status" hint="Only Active promotions within their dates are shown to customers.">
                <Select value={d.status} onValueChange={(s) => set({ status: s as PromotionStatus })} disabled={readOnly}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROMOTION_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {humanize(s)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Channel">
                <Select value={d.channel} onValueChange={(c) => set({ channel: c as PromotionChannel })} disabled={readOnly}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROMOTION_CHANNELS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {CHANNEL_LABEL[c]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Starts" htmlFor="pr-start" required error={show('startsAt')}>
                <Input id="pr-start" type="datetime-local" value={d.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
              </Field>
              <Field label="Ends" htmlFor="pr-end" required error={show('endsAt')}>
                <Input id="pr-end" type="datetime-local" value={d.endsAt} onChange={(e) => set({ endsAt: e.target.value })} />
              </Field>
            </div>
          </Section>
          <Section title="Ordering" description="When campaigns overlap, the feed is ordered by priority (highest first), then display order, then start date.">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Priority" htmlFor="pr-prio" error={show('priority')}>
                <Input id="pr-prio" inputMode="numeric" value={d.priority} onChange={(e) => set({ priority: e.target.value.trim() })} />
              </Field>
              <Field label="Display order" htmlFor="pr-order" error={show('displayOrder')}>
                <Input id="pr-order" inputMode="numeric" value={d.displayOrder} onChange={(e) => set({ displayOrder: e.target.value.trim() })} />
              </Field>
            </div>
          </Section>
        </div>
      </fieldset>
      {!readOnly ? (
        <div className="sticky bottom-0 z-10 mt-6 flex justify-end border-t bg-background/95 py-3 backdrop-blur">
          <Button type="submit" disabled={submitting}>
            {submitting ? <Loader2 className="animate-spin" /> : null}
            {promotion ? 'Save changes' : 'Create promotion'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

export { CHANNEL_LABEL, TYPE_LABEL };
