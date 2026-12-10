import { describe, expect, it } from 'vitest';
import { ApiError, buildQuery, errorMessage, errorMessages } from '@/lib/api';
import { formatMoney, formatPercent, fromDateInput, fromDateTimeInput, humanize, initials, nullable, splitList, toDateTimeInput } from '@/lib/format';
import { previewBalance } from '@/lib/inventory';
import { describeDiscount, describePromotion } from '@/lib/marketing';
import { ADMIN_PASSWORD_RULE, passwordProblem } from '@/lib/passwords';
import { SpreadsheetError, normalizeRows, safeCell, toCsv } from '@/lib/spreadsheet';

describe('normalizeRows', () => {
  it('trims headers and cells and drops fully empty rows', () => {
    const rows = normalizeRows([' name ', 'slug'], [[' Pulsar ', 'pulsar'], ['', '  '], [null, undefined], ['FZ', '']]);
    expect(rows).toEqual([
      { name: 'Pulsar', slug: 'pulsar' },
      { name: 'FZ', slug: '' },
    ]);
  });

  it('keeps rows that only have some cells filled so the server can report them', () => {
    expect(normalizeRows(['a', 'b'], [['', 'x']])).toEqual([{ a: '', b: 'x' }]);
  });

  it('ignores columns with a blank header', () => {
    expect(normalizeRows(['a', '', 'c'], [['1', 'junk', '3']])).toEqual([{ a: '1', c: '3' }]);
  });

  it('formats Excel dates as YYYY-MM-DD', () => {
    expect(normalizeRows(['d'], [[new Date('2026-03-04T00:00:00Z')]])).toEqual([{ d: '2026-03-04' }]);
  });

  it('rejects duplicate headers regardless of case', () => {
    expect(() => normalizeRows(['SKU', 'sku'], [])).toThrow(SpreadsheetError);
  });

  it('rejects a sheet without a header row', () => {
    expect(() => normalizeRows(['', ' '], [['x']])).toThrow(/headers/);
  });
});

describe('safeCell / toCsv', () => {
  it('neutralises formula injection but keeps plain negative numbers', () => {
    expect(safeCell('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(safeCell('+1+2')).toBe(`'+1+2`);
    expect(safeCell('@SUM(A1)')).toBe(`'@SUM(A1)`);
    expect(safeCell('-5')).toBe('-5');
    expect(safeCell('-2.50')).toBe('-2.50');
    expect(safeCell('-x')).toBe(`'-x`);
    expect(safeCell(null)).toBe('');
    expect(safeCell(42)).toBe('42');
  });

  it('builds CSV with the union of columns, quoting where needed', () => {
    const csv = toCsv([{ a: 1, b: 'x,y' }, { a: 2, c: '=1' }]);
    expect(csv.split('\r\n')).toEqual(['a,b,c', '1,"x,y",', `2,,'=1`]);
  });

  it('honours an explicit column order', () => {
    expect(toCsv([{ a: 1, b: 2 }], ['b', 'a'])).toBe('b,a\r\n2,1');
  });
});

describe('format helpers', () => {
  it('formats rupees and placeholders', () => {
    expect(formatMoney(1234.5)).toBe('₹1,234.50');
    expect(formatMoney(null)).toBe('—');
    expect(formatPercent(12.345)).toBe('12.3%');
    expect(formatPercent(undefined)).toBe('—');
  });

  it('humanises enum values', () => {
    expect(humanize('OUT_FOR_DELIVERY')).toBe('Out for delivery');
    expect(humanize('pricing.bulk_update')).toBe('Pricing bulk update');
  });

  it('converts date inputs to the start and end of the local day', () => {
    // TZ is Asia/Kolkata (UTC+5:30) in vitest.config.mts.
    expect(fromDateInput('2026-12-01')).toBe('2026-11-30T18:30:00.000Z');
    expect(fromDateInput('2026-12-01', true)).toBe('2026-12-01T18:29:59.999Z');
    expect(fromDateInput('')).toBeUndefined();
    expect(fromDateInput('not-a-date')).toBeUndefined();
  });

  it('round-trips datetime-local values', () => {
    const iso = '2026-12-10T04:30:00.000Z';
    expect(toDateTimeInput(iso)).toBe('2026-12-10T10:00');
    expect(fromDateTimeInput(toDateTimeInput(iso))).toBe(iso);
    expect(fromDateTimeInput('')).toBeNull();
    expect(toDateTimeInput(null)).toBe('');
  });

  it('handles small string helpers', () => {
    expect(initials('kbs moto parts')).toBe('KM');
    expect(nullable('  ')).toBeNull();
    expect(nullable(' x ')).toBe('x');
    expect(splitList('a, b , ,c|a\nd')).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('buildQuery', () => {
  it('skips empty values and repeats array params', () => {
    expect(buildQuery({ page: 1, search: '', status: undefined, x: null, ids: ['a', 'b'], flag: false })).toBe('?page=1&ids=a&ids=b&flag=false');
  });

  it('returns an empty string when nothing is set', () => {
    expect(buildQuery()).toBe('');
    expect(buildQuery({ search: '' })).toBe('');
  });

  it('encodes values', () => {
    expect(buildQuery({ search: 'a&b c' })).toBe('?search=a%26b+c');
  });
});

describe('errorMessages', () => {
  it('reads API validation lists and plain errors', () => {
    expect(errorMessages(new ApiError(400, ['a', 'b']))).toEqual(['a', 'b']);
    expect(errorMessage(new ApiError(400, ['a', 'b']))).toBe('a b');
    expect(errorMessages(new Error('boom'))).toEqual(['boom']);
    expect(errorMessages('weird')).toEqual(['Something went wrong.']);
  });
});

describe('previewBalance (mirrors the API movementDelta)', () => {
  it('applies each manual movement type', () => {
    expect(previewBalance('STOCK_IN', 5, 10)).toBe(15);
    expect(previewBalance('RETURN', 2, 10)).toBe(12);
    expect(previewBalance('STOCK_OUT', 4, 10)).toBe(6);
    expect(previewBalance('ADJUSTMENT', 7, 10)).toBe(7);
  });

  it('shows a negative balance so the UI can block it', () => {
    expect(previewBalance('STOCK_OUT', 11, 10)).toBe(-1);
  });
});

describe('marketing descriptions', () => {
  it('describes coupons', () => {
    expect(describeDiscount({ discountType: 'PERCENTAGE', discountValue: 10, maxDiscount: 200, minOrderValue: 999 })).toBe('10% off (max ₹200.00) · min ₹999.00');
    expect(describeDiscount({ discountType: 'FIXED_AMOUNT', discountValue: 50, maxDiscount: null, minOrderValue: 0 })).toBe('₹50.00 off');
    expect(describeDiscount({ discountType: 'FREE_SHIPPING', discountValue: 0, maxDiscount: null, minOrderValue: 0 })).toBe('Free shipping');
  });

  it('describes promotions', () => {
    expect(describePromotion({ type: 'BUY_X_GET_Y', value: null, buyQuantity: 2, getQuantity: 1 })).toBe('Buy 2 get 1');
    expect(describePromotion({ type: 'FEATURED', value: null, buyQuantity: null, getQuantity: null })).toBe('Featured (no discount)');
  });
});

describe('admin password rule (same as the API)', () => {
  it('accepts strong passwords', () => {
    expect(passwordProblem('CorrectHorse42')).toBeNull();
    expect(ADMIN_PASSWORD_RULE.test('CorrectHorse42')).toBe(true);
  });

  it('explains what is missing', () => {
    expect(passwordProblem('Short1A')).toMatch(/12 characters/);
    expect(passwordProblem('alllowercase123')).toMatch(/upper-case/);
    expect(passwordProblem('NoDigitsHereAtAll')).toMatch(/digit/);
    expect(passwordProblem(`Aa1${'x'.repeat(70)}`)).toMatch(/72/);
  });
});
