/**
 * Agrega vendas confirmadas (pedidos PAGO com sale_amount) para métricas e lucro por custo de categoria.
 * KITs PRONTOS usam o custo das peças da composição (ex.: 5 bermudas + 5 camisetas), não 1× a categoria do kit.
 */
import { readyKitLineCost } from "@/lib/kit-piece-cost";
import {
  plainShirtLineForProduct,
  pricingGroupLabel,
} from "@/lib/plain-shirt-lines";

export type CategoryCostMap = Record<string, number>;

export interface OrderSaleRow {
  id: string;
  sale_amount: number | null;
  shipping_cost?: number | null;
  sales_channel?: string | null;
  checkout_channel?: string | null;
  sale_amount_by_category?:
    | Record<
        string,
        | number
        | {
            unit_price?: number;
            total?: number;
            qty?: number;
          }
      >
    | null;
  customer_segment: string | null;
}

/** Metadados internos (sync Drive, lock) gravados no mesmo JSON do mapa de venda. */
export function isInternalSaleMapKey(key: string): boolean {
  return key.startsWith("_");
}

/** Pedido do checkout Mercado Pago / canal varejo. */
export function isVarejoSiteOrder(order: {
  sales_channel?: string | null;
  checkout_channel?: string | null;
}): boolean {
  return (
    order.checkout_channel === "VAREJO_MP" || order.sales_channel === "VAREJO"
  );
}

/**
 * Valor das peças, sem o frete cobrado no checkout.
 * No varejo `sale_amount` grava subtotal + shipping_cost.
 */
export function merchandiseSaleAmount(order: {
  sale_amount?: number | null;
  shipping_cost?: number | null;
}): number {
  const sale = Number(order.sale_amount ?? 0);
  if (!Number.isFinite(sale) || sale <= 0) return 0;
  const ship = Number(order.shipping_cost ?? 0);
  const deduct = Number.isFinite(ship) && ship > 0 ? ship : 0;
  return Number(Math.max(0, sale - deduct).toFixed(2));
}

export interface OrderItemSaleRow {
  order_id: string;
  quantity: number;
  snapshot_category: string | null;
  snapshot_brand?: string | null;
  snapshot_color?: string | null;
  snapshot_drive_file_id?: string | null;
  products?:
    | { category: string | null }
    | { category: string | null }[]
    | null;
}

function normalizeKey(raw: string | null | undefined): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function productCategoryFromEmbed(
  products: OrderItemSaleRow["products"]
): string | null {
  if (products == null) return null;
  const row = Array.isArray(products) ? products[0] : products;
  return row?.category ?? null;
}

function resolveCategory(it: OrderItemSaleRow): string {
  const snap = it.snapshot_category?.trim();
  if (snap) return snap;
  const p = productCategoryFromEmbed(it.products)?.trim();
  if (p) return p;
  return "Sem categoria";
}

function lineCost(it: OrderItemSaleRow, costs: CategoryCostMap): number {
  const kit = readyKitLineCost(it, costs);
  if (kit != null) return kit;
  const cat = resolveCategory(it);
  const shirt = plainShirtLineForProduct(cat, it.snapshot_brand);
  const unit =
    shirt?.costPerPiece ?? costs[cat] ?? costs["Sem categoria"] ?? 0;
  return it.quantity * unit;
}

/** Lucro do pedido = valor das peças − Σ (qtd × custo da categoria). */
export function profitForOrder(
  saleAmount: number,
  items: OrderItemSaleRow[],
  costs: CategoryCostMap
): number {
  let totalCost = 0;
  for (const it of items) {
    totalCost += lineCost(it, costs);
  }
  return saleAmount - totalCost;
}

export interface SalesMetricsResult {
  orderCount: number;
  totalRevenue: number;
  totalProfit: number;
  averageTicket: number;
  /** Categoria com maior número de peças vendidas */
  topCategoryByPieces: string | null;
  piecesByCategory: Record<string, number>;
  revenueByCategory: Record<string, number>;
  profitByCategory: Record<string, number>;
  novoCount: number;
  antigoCount: number;
  novoRevenue: number;
  novoProfit: number;
  antigoRevenue: number;
  antigoProfit: number;
}

export function aggregateSalesMetrics(
  orders: OrderSaleRow[],
  itemsByOrderId: Map<string, OrderItemSaleRow[]>,
  costs: CategoryCostMap
): SalesMetricsResult {
  const paidWithSale = orders.filter(
    (o) => o.sale_amount != null && Number(o.sale_amount) > 0
  );

  let totalRevenue = 0;
  let totalProfit = 0;
  type CategoryBucket = {
    label: string;
    pieces: number;
    revenue: number;
    profit: number;
  };
  const categoryBuckets = new Map<string, CategoryBucket>();
  let novoCount = 0;
  let antigoCount = 0;
  let novoRevenue = 0;
  let novoProfit = 0;
  let antigoRevenue = 0;
  let antigoProfit = 0;

  const normalizedCosts: Record<string, number> = {};
  for (const [label, c] of Object.entries(costs)) {
    normalizedCosts[normalizeKey(label)] = Number(c || 0);
  }

  function addCategoryMetric(
    cat: string,
    piecesDelta: number,
    revenueDelta: number,
    profitDelta: number
  ) {
    const key = normalizeKey(cat);
    const cur = categoryBuckets.get(key);
    if (!cur) {
      categoryBuckets.set(key, {
        label: cat,
        pieces: piecesDelta,
        revenue: revenueDelta,
        profit: profitDelta,
      });
      return;
    }
    if (cat.length > cur.label.length) cur.label = cat;
    cur.pieces += piecesDelta;
    cur.revenue += revenueDelta;
    cur.profit += profitDelta;
  }

  for (const o of paidWithSale) {
    const sale = Number(o.sale_amount);
    const items = itemsByOrderId.get(o.id) ?? [];

    const orderPieces = items.reduce((s, it) => s + it.quantity, 0) || 1;
    const qtyByCategory: Record<string, number> = {};
    for (const it of items) {
      const cat = pricingGroupLabel(resolveCategory(it), it.snapshot_brand);
      const catKey = normalizeKey(cat);
      qtyByCategory[catKey] = (qtyByCategory[catKey] ?? 0) + it.quantity;
    }
    const saleByCategory =
      o.sale_amount_by_category && typeof o.sale_amount_by_category === "object"
        ? o.sale_amount_by_category
        : null;
    const categorySaleEntries = saleByCategory
      ? Object.entries(saleByCategory).filter(
          ([catLabel]) => !isInternalSaleMapKey(catLabel)
        )
      : [];
    const hasExplicitCategorySale = categorySaleEntries.length > 0;
    const explicitRevenueByCategory: Record<string, number> = {};
    if (hasExplicitCategorySale) {
      for (const [catLabel, raw] of categorySaleEntries) {
        const key = normalizeKey(catLabel);
        const qty = qtyByCategory[key] ?? 0;
        if (typeof raw === "number") {
          // Legado: número é preço por peça.
          explicitRevenueByCategory[key] = Number((raw * qty).toFixed(2));
          continue;
        }
        if (raw && typeof raw === "object") {
          const r = raw as { total?: unknown; unit_price?: unknown };
          if (typeof r.total === "number") {
            explicitRevenueByCategory[key] = Number(r.total.toFixed(2));
          } else if (typeof r.unit_price === "number") {
            explicitRevenueByCategory[key] = Number((r.unit_price * qty).toFixed(2));
          }
        }
      }
    }
    const explicitOrderRevenue = Object.values(explicitRevenueByCategory).reduce(
      (acc, n) => acc + Number(n || 0),
      0
    );
    const orderRevenue =
      explicitOrderRevenue > 0
        ? explicitOrderRevenue
        : merchandiseSaleAmount({
            sale_amount: sale,
            shipping_cost: o.shipping_cost,
          });
    let orderProfit = 0;

    for (const it of items) {
      const folder = resolveCategory(it);
      const cat = pricingGroupLabel(folder, it.snapshot_brand);
      const catKey = normalizeKey(cat);
      const qty = it.quantity;

      const categoryRevenue = explicitRevenueByCategory[catKey] ?? 0;
      const allocatedRev =
        categoryRevenue > 0
          ? categoryRevenue * (qtyByCategory[catKey] > 0 ? qty / qtyByCategory[catKey]! : 0)
          : orderRevenue * (qty / orderPieces);
      const shirt = plainShirtLineForProduct(folder, it.snapshot_brand);
      const unitCost =
        shirt?.costPerPiece ??
        normalizedCosts[normalizeKey(folder)] ??
        normalizedCosts[normalizeKey("Sem categoria")] ??
        0;
      const kitCost = readyKitLineCost(it, normalizedCosts);
      const lineCost = kitCost != null ? kitCost : qty * unitCost;
      const allocatedProfit = allocatedRev - lineCost;
      orderProfit += allocatedProfit;

      addCategoryMetric(cat, qty, allocatedRev, allocatedProfit);
    }

    totalRevenue += orderRevenue;
    totalProfit += orderProfit;

    if (o.customer_segment === "NOVO") {
      novoCount += 1;
      novoRevenue += orderRevenue;
      novoProfit += orderProfit;
    } else if (o.customer_segment === "ANTIGO") {
      antigoCount += 1;
      antigoRevenue += orderRevenue;
      antigoProfit += orderProfit;
    }
  }

  const piecesByCategory: Record<string, number> = {};
  const revenueByCategory: Record<string, number> = {};
  const profitByCategory: Record<string, number> = {};
  let topCategoryByPieces: string | null = null;
  let maxPieces = 0;
  for (const bucket of Array.from(categoryBuckets.values())) {
    piecesByCategory[bucket.label] = bucket.pieces;
    revenueByCategory[bucket.label] = bucket.revenue;
    profitByCategory[bucket.label] = bucket.profit;
    if (bucket.pieces > maxPieces) {
      maxPieces = bucket.pieces;
      topCategoryByPieces = bucket.label;
    }
  }

  const orderCount = paidWithSale.length;

  return {
    orderCount,
    totalRevenue,
    totalProfit,
    averageTicket: orderCount > 0 ? totalRevenue / orderCount : 0,
    topCategoryByPieces,
    piecesByCategory,
    revenueByCategory,
    profitByCategory,
    novoCount,
    antigoCount,
    novoRevenue,
    novoProfit,
    antigoRevenue,
    antigoProfit,
  };
}
