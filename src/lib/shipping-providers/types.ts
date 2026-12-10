export type ShippingProviderId = "superfrete" | "melhorenvio";

export type ShippingCarrier = "correios" | "jadlog" | "loggi" | "jt" | "other";

export type PacSedexServiceQuote = {
  code: string;
  label: string;
  carrier?: ShippingCarrier;
  price: number;
  /** Preço antes de desconto da plataforma (quando disponível). */
  originalPrice?: number;
  deliveryDays: number;
  deliveryMinDays?: number;
  error?: string;
};

export type PacSedexQuoteResult = {
  pac: PacSedexServiceQuote | null;
  sedex: PacSedexServiceQuote | null;
  services: PacSedexServiceQuote[];
  provider: ShippingProviderId;
};

export type PacSedexQuoteInput = {
  originCep: string;
  destinationCep: string;
  weightKg: number;
  totalPieces: number;
  /** IDs SuperFrete separados por vírgula. Vazio pede o conjunto padrão. */
  serviceIds?: string;
  /** Grupo sem cotação vira lista vazia em vez de erro. */
  allowEmpty?: boolean;
};
