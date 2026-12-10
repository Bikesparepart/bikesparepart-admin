import { describe, expect, it } from 'vitest';
import { targetBody, targetProblems, type FitmentTarget } from '@/components/fitment/fitment-targets';
import { couponDraftErrors } from '@/components/marketing/coupon-form';
import { promotionDraftErrors } from '@/components/marketing/promotion-form';
import { scopeBody, scopeProblem, type ScopeValue } from '@/components/marketing/scope-editor';
import { categoryOptions } from '@/hooks/use-lookups';
import type { Category } from '@/types/api';

const coupon = {
  code: 'DIWALI10',
  campaignName: 'Diwali',
  discountType: 'PERCENTAGE' as const,
  discountValue: '10',
  minOrderValue: '0',
  maxDiscount: '',
  startsAt: '',
  endsAt: '',
  usageLimit: '',
  perCustomerLimit: '1',
};

describe('couponDraftErrors', () => {
  it('accepts a valid percentage coupon', () => {
    expect(couponDraftErrors(coupon)).toEqual({});
  });

  it('validates the code format', () => {
    expect(couponDraftErrors({ ...coupon, code: 'ab' })).toHaveProperty('code');
    expect(couponDraftErrors({ ...coupon, code: 'lower' })).toHaveProperty('code');
    expect(couponDraftErrors({ ...coupon, code: '-BAD' })).toHaveProperty('code');
    expect(couponDraftErrors({ ...coupon, code: 'OK_CODE-1' })).not.toHaveProperty('code');
  });

  it('bounds percentage and fixed values', () => {
    expect(couponDraftErrors({ ...coupon, discountValue: '0' })).toHaveProperty('discountValue');
    expect(couponDraftErrors({ ...coupon, discountValue: '101' })).toHaveProperty('discountValue');
    expect(couponDraftErrors({ ...coupon, discountValue: '100' })).not.toHaveProperty('discountValue');
    expect(couponDraftErrors({ ...coupon, discountValue: '10.555' })).toHaveProperty('discountValue');
    expect(couponDraftErrors({ ...coupon, discountType: 'FIXED_AMOUNT', discountValue: '0' })).toHaveProperty('discountValue');
    expect(couponDraftErrors({ ...coupon, discountType: 'FREE_SHIPPING', discountValue: '' })).toEqual({});
  });

  it('only allows a cap on percentage coupons', () => {
    expect(couponDraftErrors({ ...coupon, maxDiscount: '250' })).toEqual({});
    expect(couponDraftErrors({ ...coupon, maxDiscount: '0.5' }).maxDiscount).toBe('At least ₹1');
    expect(couponDraftErrors({ ...coupon, discountType: 'FIXED_AMOUNT', discountValue: '50', maxDiscount: '20' }).maxDiscount).toBe('Only for percentage coupons');
  });

  it('checks limits and the date window', () => {
    expect(couponDraftErrors({ ...coupon, usageLimit: '0' })).toHaveProperty('usageLimit');
    expect(couponDraftErrors({ ...coupon, perCustomerLimit: '1001' })).toHaveProperty('perCustomerLimit');
    expect(couponDraftErrors({ ...coupon, startsAt: '2026-12-10T10:00', endsAt: '2026-12-10T10:00' })).toHaveProperty('endsAt');
    expect(couponDraftErrors({ ...coupon, startsAt: '2026-12-10T10:00', endsAt: '2026-12-11T10:00' })).toEqual({});
  });
});

const promotion = {
  title: 'Winter sale',
  type: 'PERCENTAGE_OFF' as const,
  value: '15',
  buyQuantity: '',
  getQuantity: '',
  startsAt: '2026-12-10T00:00',
  endsAt: '2026-12-31T23:59',
  priority: '0',
  displayOrder: '0',
};

describe('promotionDraftErrors (mirrors promotionRuleErrors)', () => {
  it('accepts a valid promotion', () => {
    expect(promotionDraftErrors(promotion)).toEqual({});
  });

  it('requires 0 < percentage < 100 like the API', () => {
    expect(promotionDraftErrors({ ...promotion, value: '100' })).toHaveProperty('value');
    expect(promotionDraftErrors({ ...promotion, value: '0' })).toHaveProperty('value');
  });

  it('validates buy-x-get-y quantities', () => {
    const bxgy = { ...promotion, type: 'BUY_X_GET_Y' as const, value: '' };
    expect(promotionDraftErrors({ ...bxgy, buyQuantity: '2', getQuantity: '1' })).toEqual({});
    expect(promotionDraftErrors({ ...bxgy, buyQuantity: '0', getQuantity: '101' })).toEqual(expect.objectContaining({ buyQuantity: '1 to 100', getQuantity: '1 to 100' }));
  });

  it('requires a valid date window and bounded ordering', () => {
    expect(promotionDraftErrors({ ...promotion, startsAt: '', endsAt: '' })).toEqual(expect.objectContaining({ startsAt: 'Required', endsAt: 'Required' }));
    expect(promotionDraftErrors({ ...promotion, endsAt: '2026-12-01T00:00' }).endsAt).toBe('Must be after the start');
    expect(promotionDraftErrors({ ...promotion, priority: '1001', displayOrder: '-1' })).toEqual(expect.objectContaining({ priority: '0 to 1000', displayOrder: '0 to 1000' }));
  });
});

describe('scope helpers', () => {
  const base: ScopeValue = { scope: 'ALL', products: [], categoryIds: ['c1'], brandIds: ['b1'], modelIds: ['m1'] };

  it('sends only the list for the chosen scope', () => {
    expect(scopeBody({ ...base, scope: 'BRANDS' })).toEqual({ scope: 'BRANDS', productIds: [], categoryIds: [], brandIds: ['b1'], modelIds: [] });
    expect(scopeBody(base)).toEqual({ scope: 'ALL', productIds: [], categoryIds: [], brandIds: [], modelIds: [] });
  });

  it('requires at least one target for a narrowed scope', () => {
    expect(scopeProblem(base)).toBeNull();
    expect(scopeProblem({ ...base, scope: 'VEHICLES' })).toBeNull();
    expect(scopeProblem({ ...base, scope: 'PRODUCTS' })).toMatch(/Specific products/);
    expect(scopeProblem({ ...base, scope: 'CATEGORIES', categoryIds: [] })).toMatch(/Categories/);
  });
});

function target(overrides: Partial<FitmentTarget> = {}): FitmentTarget {
  return {
    model: { id: 'm1', name: 'Pulsar 150', brandName: 'Bajaj', variants: ['DTSi'], generations: ['BS6'], yearFrom: 2010, yearTo: 2020, years: '2010-2020' },
    variantTags: [],
    generations: [],
    yearFrom: '',
    yearTo: '',
    notes: '',
    ...overrides,
  };
}

describe('fitment targets', () => {
  it('accepts an open or overlapping year range', () => {
    expect(targetProblems(target())).toEqual([]);
    expect(targetProblems(target({ yearFrom: '2005', yearTo: '2012' }))).toEqual([]);
    expect(targetProblems(target({ yearFrom: '2020' }))).toEqual([]);
  });

  it('rejects ranges outside the model production years (same overlap rule as the API)', () => {
    expect(targetProblems(target({ yearFrom: '2021' }))).toEqual(['Pulsar 150 was produced until 2020']);
    expect(targetProblems(target({ yearTo: '2009' }))).toEqual(['Pulsar 150 was produced from 2010']);
  });

  it('rejects malformed or reversed years', () => {
    expect(targetProblems(target({ yearFrom: '15' }))).toContain('From year must be a 4-digit year');
    expect(targetProblems(target({ yearFrom: '2015', yearTo: '2012' }))).toContain('To year is before from year');
  });

  it('builds the API body with nulls for open years and empty notes', () => {
    expect(targetBody(target({ variantTags: ['DTSi'], yearFrom: '2012', notes: '  ' }))).toEqual({
      modelId: 'm1',
      variantTags: ['DTSi'],
      generations: [],
      yearFrom: 2012,
      yearTo: null,
      notes: null,
    });
  });
});

function category(id: string, name: string, parentId: string | null, sortOrder = 0, level: Category['level'] = 'ASSEMBLY'): Category {
  return { id, slug: id, name, parentId, level, description: null, imageUrl: null, plateRange: '', sortOrder, isActive: true, archivedAt: null, productCount: 0, childCount: 0 };
}

describe('categoryOptions', () => {
  const cats = [category('b', 'Brakes', null, 2, 'CATEGORY'), category('e', 'Engine', null, 1, 'CATEGORY'), category('p', 'Piston', 'e'), category('d', 'Disc', 'b'), category('o', 'Orphan', 'missing')];

  it('orders as a tree with indented labels and keeps orphans', () => {
    expect(categoryOptions(cats).map((o) => o.label)).toEqual(['Engine', '— Piston', 'Brakes', '— Disc', 'Orphan']);
  });

  it('filters while still walking into children of excluded parents', () => {
    expect(categoryOptions(cats, (c) => c.level === 'ASSEMBLY').map((o) => o.value)).toEqual(['p', 'd', 'o']);
  });

  it('returns nothing while categories are loading', () => {
    expect(categoryOptions(undefined)).toEqual([]);
  });
});
