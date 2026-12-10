import type { ManualMovementType } from '@/types/api';

/** Available stock after a manual movement, mirroring the API's movementDelta(). */
export function previewBalance(type: ManualMovementType, quantity: number, current: number): number {
  if (type === 'ADJUSTMENT') return quantity;
  return type === 'STOCK_OUT' ? current - quantity : current + quantity;
}
