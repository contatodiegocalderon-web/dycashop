export type ShippingCarrierId =
  | "correios"
  | "jadlog"
  | "loggi"
  | "jt"
  | "truck"
  | "other";

export type ShippingQuoteOption = {
  label: string;
  code: string;
  carrier?: ShippingCarrierId;
  price: number;
  priceFormatted: string;
  /** Sem valor fechado (transportadora/excursão). */
  priceOnRequest?: boolean;
  originalPrice?: number;
  originalPriceFormatted?: string;
  deliveryDays: number;
  deliveryLabel: string;
};

export type ShippingQuotePayload = {
  destinationCep: string;
  destinationCity?: string | null;
  destinationState?: string | null;
  totalPieces: number;
  totalWeightGrams: number;
  totalWeightKg: number;
  provider?: "superfrete" | "melhorenvio";
  options?: ShippingQuoteOption[];
  pac: ShippingQuoteOption | { error: string } | null;
  sedex: ShippingQuoteOption | { error: string } | null;
};

export function isShippingOption(
  v: ShippingQuoteOption | { error: string } | null | undefined
): v is ShippingQuoteOption {
  return Boolean(v && "price" in v && typeof v.price === "number");
}
