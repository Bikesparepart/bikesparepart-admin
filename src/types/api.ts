/**
 * Response shapes of the NestJS admin API (/api/v1/admin/*). Kept in step
 * with backend/src/modules/admin by hand; dates arrive as ISO strings.
 */

export type ISODate = string;

export const PERMISSIONS = [
  'dashboard.read',
  'catalog.read',
  'catalog.write',
  'pricing.read',
  'pricing.write',
  'pricing.cost',
  'inventory.read',
  'inventory.write',
  'marketing.read',
  'marketing.write',
  'orders.read',
  'orders.write',
  'customers.read',
  'customers.write',
  'reports.read',
  'admins.manage',
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ADMIN_ROLES = [
  'SUPER_ADMIN',
  'CATALOG_MANAGER',
  'PRICING_MANAGER',
  'INVENTORY_MANAGER',
  'MARKETING_MANAGER',
  'ORDER_MANAGER',
  'SUPPORT_STAFF',
] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  roleLabel: string;
  permissions: Permission[];
  lastLoginAt: ISODate | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

export type RecordStatusFilter = 'active' | 'inactive' | 'archived' | 'all';

// ---------- Catalogue ----------

export interface Brand {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  archivedAt: ISODate | null;
  modelCount: number;
  productCount: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface BikeModel {
  id: string;
  brand: { id: string; name: string; slug: string };
  name: string;
  cc: number;
  years: string;
  yearFrom: number | null;
  yearTo: number | null;
  docRef: string | null;
  variants: string[];
  generations: string[];
  isActive: boolean;
  archivedAt: ISODate | null;
  fitmentCount: number;
  garageCount: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export const CATEGORY_LEVELS = ['CATEGORY', 'SUBCATEGORY', 'ASSEMBLY'] as const;
export type CategoryLevel = (typeof CATEGORY_LEVELS)[number];

export interface Category {
  id: string;
  slug: string;
  name: string;
  parentId: string | null;
  level: CategoryLevel;
  description: string | null;
  imageUrl: string | null;
  plateRange: string;
  sortOrder: number;
  isActive: boolean;
  archivedAt: ISODate | null;
  productCount: number;
  childCount: number;
}

export const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED'] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export const QUALITY_GRADES = ['OEM', 'AFTERMARKET'] as const;
export type QualityGrade = (typeof QUALITY_GRADES)[number];
export type StockState = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface ProductListItem {
  id: string;
  sku: string | null;
  partNumber: string;
  name: string;
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string; level: string };
  status: ProductStatus;
  qualityGrade: QualityGrade;
  mrp: number;
  price: number;
  discountPercent: number;
  /** Present only with the pricing.cost permission. */
  costPrice?: number | null;
  stock: number;
  lowStockThreshold: number;
  stockState: StockState;
  primaryImageUrl: string | null;
  imageCount: number;
  fitmentCount: number;
  isSample: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface ProductImage {
  id: string;
  url: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface FitmentModelRef {
  id: string;
  name: string;
  years: string;
  variants: string[];
  generations: string[];
  brand: { id: string; name: string };
}

export interface ProductFitment {
  id: string;
  model: FitmentModelRef;
  variantTags: string[];
  generations: string[];
  yearFrom: number | null;
  yearTo: number | null;
  notes: string | null;
}

export interface ProductDetail extends ProductListItem {
  shortDescription: string | null;
  description: string | null;
  manufacturer: string | null;
  productBrand: string | null;
  specifications: Record<string, string>;
  weightGrams: number | null;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  hsnCode: string | null;
  gstRate: number;
  tax: { taxableValue: number; gstAmount: number };
  searchKeywords: string[];
  warranty: string | null;
  kitContents: string[];
  plateNo: string;
  plateTitle: string;
  figNo: number;
  archivedAt: ISODate | null;
  marginAmount?: number | null;
  marginPercent?: number | null;
  images: ProductImage[];
  fitments: ProductFitment[];
  priceCheck: { mrp: number; price: number; sellingAboveMrp: boolean };
}

export interface FitmentRecord {
  id: string;
  part: { id: string; partNumber: string; sku: string | null; name: string; status: ProductStatus; isSample: boolean };
  model: FitmentModelRef;
  variantTags: string[];
  generations: string[];
  yearFrom: number | null;
  yearTo: number | null;
  notes: string | null;
  createdAt: ISODate;
}

export interface BulkFitmentResult {
  created: number;
  skipped: { partNumber: string; model: string; reason: string }[];
}

// ---------- Imports ----------

export interface ImportRowResult<T = Record<string, unknown>> {
  row: number;
  valid: boolean;
  errors: string[];
  data?: T;
}

export interface ImportValidation<T = Record<string, unknown>> {
  total: number;
  valid: number;
  invalid: number;
  rows: ImportRowResult<T>[];
}

export interface ImportCommitResult {
  total: number;
  imported: number;
  failed: number;
  errors: { row: number; errors: string[] }[];
}

export interface ImportTemplate {
  columns: string[];
  required: string[];
  example: Record<string, string>;
}

// ---------- Pricing ----------

export interface PriceRow {
  id: string;
  partNumber: string;
  sku: string | null;
  name: string;
  status: ProductStatus;
  brand: { id: string; name: string; slug: string };
  category: { id: string; name: string; slug: string; level: string };
  mrp: number;
  price: number;
  discountPercent: number;
  gstRate: number;
  taxableValue: number;
  gstAmount: number;
  costPrice?: number | null;
  marginAmount?: number | null;
  marginPercent?: number | null;
  nextScheduled: { id: string; effectiveAt: ISODate; newPrice: number; newMrp: number | null } | null;
  updatedAt: ISODate;
}

export type PriceChangeSource = 'MANUAL' | 'BULK' | 'SCHEDULED' | 'IMPORT';

export interface PriceHistoryRow {
  id: string;
  part: { id: string; partNumber: string; name: string };
  oldMrp: number;
  newMrp: number;
  oldPrice: number;
  newPrice: number;
  oldCostPrice?: number | null;
  newCostPrice?: number | null;
  source: PriceChangeSource;
  reason: string | null;
  changedBy: string;
  createdAt: ISODate;
}

export type ScheduledPriceStatus = 'PENDING' | 'APPLIED' | 'CANCELLED' | 'FAILED';

export interface ScheduledPriceRow {
  id: string;
  part: { id: string; partNumber: string; name: string; currentMrp: number; currentPrice: number };
  newMrp: number | null;
  newPrice: number;
  effectiveAt: ISODate;
  status: ScheduledPriceStatus;
  reason: string | null;
  failureReason: string | null;
  appliedAt: ISODate | null;
  createdAt: ISODate;
}

export type AdjustmentTarget = 'price' | 'mrp' | 'both';
export type AdjustmentMethod = 'percent' | 'fixed' | 'discount_from_mrp';
export type RoundingMode = 'paise' | 'rupee';

export interface BulkPriceRequest {
  selection: { partIds?: string[]; brandId?: string; categoryId?: string; status?: ProductStatus };
  target: AdjustmentTarget;
  method: AdjustmentMethod;
  value: number;
  rounding: RoundingMode;
  allowAboveMrp?: boolean;
  effectiveAt?: string;
  reason?: string;
}

export interface BulkPricePreview {
  summary: { count: number; changed: number; withProblems: number };
  rows: {
    id: string;
    partNumber: string;
    name: string;
    oldMrp: number;
    newMrp: number;
    oldPrice: number;
    newPrice: number;
    changePercent: number | null;
    changed: boolean;
    problems: string[];
  }[];
}

// ---------- Inventory ----------

export const STOCK_MOVEMENT_TYPES = ['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'ORDER_PLACED', 'ORDER_CANCELLED', 'RETURN'] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];
export const MANUAL_MOVEMENT_TYPES = ['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'RETURN'] as const;
export type ManualMovementType = (typeof MANUAL_MOVEMENT_TYPES)[number];

export interface InventoryRow {
  id: string;
  partNumber: string;
  sku: string | null;
  name: string;
  status: ProductStatus;
  brand: { id: string; name: string };
  category: { id: string; name: string };
  available: number;
  reserved: number;
  onHand: number;
  lowStockThreshold: number;
  stockState: StockState;
  lastMovementAt: ISODate | null;
}

export interface StockMovement {
  id: string;
  part: { id: string; partNumber: string; name: string };
  type: StockMovementType;
  quantity: number;
  balanceAfter: number;
  reason: string | null;
  order: { id: string; orderCode: string | null } | null;
  by: string;
  createdAt: ISODate;
}

// ---------- Marketing ----------

export const DISCOUNT_SCOPES = ['ALL', 'PRODUCTS', 'CATEGORIES', 'BRANDS', 'VEHICLES'] as const;
export type DiscountScope = (typeof DISCOUNT_SCOPES)[number];
export const COUPON_TYPES = ['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SHIPPING'] as const;
export type CouponDiscountType = (typeof COUPON_TYPES)[number];
export const COUPON_STATES = ['active', 'scheduled', 'expired', 'exhausted', 'inactive', 'archived'] as const;
export type CouponState = (typeof COUPON_STATES)[number];

export interface ScopeTargets {
  productIds: string[];
  categoryIds: string[];
  brandIds: string[];
  modelIds: string[];
}

export interface ScopeTargetNames {
  products: { id: string; name: string; partNumber: string }[];
  categories: { id: string; name: string }[];
  brands: { id: string; name: string }[];
  models: { id: string; name: string }[];
}

export interface Coupon {
  id: string;
  code: string;
  campaignName: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number | null;
  startsAt: ISODate | null;
  endsAt: ISODate | null;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  firstOrderOnly: boolean;
  scope: DiscountScope;
  isActive: boolean;
  archivedAt: ISODate | null;
  redemptionCount: number;
  remaining: number | null;
  state: CouponState;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface CouponDetail extends Coupon, ScopeTargets {
  targets: ScopeTargetNames;
  stats: { redemptions: number; uniqueCustomers: number; totalDiscount: number };
  warnings?: string[];
}

export interface CouponRedemption {
  id: string;
  order: { id: string; orderCode: string; total: number; status: OrderStatus };
  customer: { id: string; fullName: string };
  discount: number;
  released: boolean;
  createdAt: ISODate;
}

export const PROMOTION_TYPES = ['PERCENTAGE_OFF', 'FIXED_OFF', 'BUY_X_GET_Y', 'FREE_SHIPPING', 'FEATURED'] as const;
export type PromotionType = (typeof PROMOTION_TYPES)[number];
export const PROMOTION_CHANNELS = ['BOTH', 'MOBILE', 'WEB'] as const;
export type PromotionChannel = (typeof PROMOTION_CHANNELS)[number];
export const PROMOTION_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;
export type PromotionStatus = (typeof PROMOTION_STATUSES)[number];
export const PROMOTION_STATES = ['draft', 'scheduled', 'active', 'expired', 'archived'] as const;
export type PromotionState = (typeof PROMOTION_STATES)[number];

export interface Promotion extends ScopeTargets {
  id: string;
  title: string;
  description: string | null;
  bannerUrl: string | null;
  type: PromotionType;
  value: number | null;
  buyQuantity: number | null;
  getQuantity: number | null;
  scope: DiscountScope;
  startsAt: ISODate;
  endsAt: ISODate;
  priority: number;
  displayOrder: number;
  channel: PromotionChannel;
  status: PromotionStatus;
  state: PromotionState;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface PromotionDetail extends Promotion {
  targets: ScopeTargetNames;
  performance: { orders: number; units: number; revenue: number } | null;
}

// ---------- Orders & customers ----------

export const ORDER_STATUSES = ['PLACED', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PAYMENT_METHODS = ['UPI', 'CARD', 'COD', 'GARAGE_CREDIT'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface OrderListItem {
  id: string;
  orderCode: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliverySpeed: 'STANDARD' | 'EXPRESS';
  promoCode: string | null;
  total: number;
  discount: number;
  itemCount: number;
  customer: { id: string; fullName: string; mobileNumber: string };
  createdAt: ISODate;
}

export interface OrderDetail {
  id: string;
  orderCode: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  total: number;
  itemCount: number;
  createdAt: ISODate;
  updatedAt: ISODate;
  deliverySpeed: 'STANDARD' | 'EXPRESS';
  deliveryEstimate: { minDays: number; maxDays: number; note: string };
  address: { fullName: string; mobileNumber: string; line1: string; line2?: string; city: string; state: string; pincode: string };
  promoCode: string | null;
  subtotal: number;
  discount: number;
  shipping: number;
  paymentNote: string;
  items: {
    id: string;
    partId: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    part: { partNumber: string; name: string; brandName: string; categoryName: string; qualityGrade: QualityGrade; mrp: number; warranty: string | null };
  }[];
  customer: { id: string; fullName: string; mobileNumber: string; workshopName: string | null };
  coupon: { id: string; code: string; campaignName: string } | null;
  cancelledAt: ISODate | null;
  cancellationReason: string | null;
  timeline: { id: string; fromStatus: OrderStatus | null; toStatus: OrderStatus; note: string | null; by: string; createdAt: ISODate }[];
  allowedTransitions: OrderStatus[];
}

export interface CustomerListItem {
  id: string;
  fullName: string;
  mobileNumber: string;
  workshopName: string | null;
  isActive: boolean;
  createdAt: ISODate;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: ISODate | null;
}

export interface CustomerDetail extends CustomerListItem {
  orders: { id: string; orderCode: string; status: OrderStatus; paymentStatus: PaymentStatus; total: number; createdAt: ISODate }[];
  garage: { id: string; bike: string; variant: string | null; nickname: string | null; isPrimary: boolean }[];
}

// ---------- Dashboard & reports ----------

export interface DashboardSummary {
  generatedAt: ISODate;
  catalog: {
    totalProducts: number;
    activeProducts: number;
    draftProducts: number;
    inactiveProducts: number;
    outOfStock: number;
    lowStock: number;
    recentProducts: { id: string; name: string; partNumber: string; status: ProductStatus; createdAt: ISODate; brand: { name: string } }[];
  } | null;
  lowStockAlerts: { id: string; name: string; partNumber: string; sku: string | null; stock: number; lowStockThreshold: number }[] | null;
  orders: {
    totalOrders: number;
    todayOrders: number;
    orderValue: number;
    todayOrderValue: number;
    byStatus: Partial<Record<OrderStatus, number>>;
    recentOrders: { id: string; orderCode: string; status: OrderStatus; paymentStatus: PaymentStatus; total: number; createdAt: ISODate; customer: string }[];
  } | null;
  marketing: {
    activeCoupons: number;
    activeCampaigns: number;
    expiringPromotions: { id: string; title: string; endsAt: ISODate; channel: PromotionChannel }[];
    expiringCoupons: { id: string; code: string; endsAt: ISODate }[];
  } | null;
}

export interface SalesSeries {
  from: ISODate;
  to: ISODate;
  interval: 'day' | 'month';
  timezone: string;
  totals: { orders: number; orderValue: number; discount: number };
  series: { period: string; orders: number; orderValue: number; discount: number }[];
}

export interface ProductReport {
  from: ISODate;
  to: ISODate;
  rows: { partId: string; partNumber: string; sku: string | null; name: string; brand: string; category: string; orders: number; units: number; orderValue: number; currentStock: number }[];
}

export interface CouponReport {
  from: ISODate;
  to: ISODate;
  rows: { couponId: string; code: string; campaignName: string; redemptions: number; totalDiscount: number; orderValue: number; usageLimit: number | null; lifetimeRedemptions: number }[];
}

// ---------- Administration ----------

export interface AdminUser extends AdminProfile {
  isActive: boolean;
  lockedUntil: ISODate | null;
  createdAt: ISODate;
}

export interface RolesResponse {
  roles: { role: AdminRole; label: string; permissions: Permission[] }[];
  permissions: Permission[];
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  changes: unknown;
  ipAddress: string | null;
  createdAt: ISODate;
  admin: { id: string; fullName: string; email: string } | null;
}

export interface UploadedImage {
  url: string;
  path: string;
  contentType: string;
  size: number;
}

// ---------- Parts catalogues ----------

export const CATALOGUE_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type CatalogueStatus = (typeof CATALOGUE_STATUSES)[number];

export interface Hotspot {
  figNo: string;
  /** Fraction 0..1 of the diagram width. */
  x: number;
  /** Fraction 0..1 of the diagram height. */
  y: number;
}

export interface CatalogueSummary {
  id: string;
  title: string;
  docNo: string | null;
  revision: string | null;
  fileName: string;
  pageCount: number;
  status: CatalogueStatus;
  plateCount: number;
  itemCount: number;
  publishedAt: ISODate | null;
  model: { id: string; name: string; brand: { id: string; name: string; slug: string } };
  brand: { id: string; name: string; slug: string };
  createdBy: { id: string; fullName: string } | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface CataloguePlate {
  id: string;
  plateNo: string;
  title: string;
  sortOrder: number;
  category: { id: string; name: string } | null;
  diagramUrl: string | null;
  thumbUrl: string | null;
  diagramWidth: number | null;
  diagramHeight: number | null;
  hotspots: Hotspot[];
  itemCount: number;
  activeCount: number;
}

export interface CatalogueDetail extends CatalogueSummary {
  plates: CataloguePlate[];
}

export interface CataloguePlateItem {
  id: string;
  figNo: string;
  description: string;
  quantity: string;
  remarks: string | null;
  part: { id: string; partNumber: string; name: string; status: ProductStatus; price: number; stock: number };
}

export interface PlateUpsertResult {
  plate: CataloguePlate;
  createdParts: number;
  linkedParts: number;
  skippedRows: string[];
}
