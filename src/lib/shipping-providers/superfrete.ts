import {
  DEFAULT_PACKAGE_CM,
  packageWeightKg,
} from "./package-defaults";
import { shippingUserAgent, superfreteConfig } from "./config";
import type {
  PacSedexQuoteInput,
  PacSedexQuoteResult,
  PacSedexServiceQuote,
  ShippingCarrier,
} from "./types";

/** PAC, SEDEX, Jadlog e Loggi. Mini Envios e J&T não cotam este pacote. */
const SUPERFRETE_SERVICE_IDS = "1,2,3,31";

function emptySuperfreteQuote(): PacSedexQuoteResult {
  return { pac: null, sedex: null, services: [], provider: "superfrete" };
}

function isNoFreightResult(data: unknown): boolean {
  return JSON.stringify(data ?? "").includes("freight.calculator.no_result");
}
const FETCH_TIMEOUT_MS = 40_000;

type SuperfreteQuoteRow = {
  id?: number;
  service_id?: number;
  name?: string;
  price?: number | string;
  discount?: number | string;
  delivery_time?: number;
  delivery?: number;
  delivery_min?: number;
  delivery_max?: number;
  delivery_range?: { min?: number; max?: number };
  error?: string;
  has_error?: boolean;
  message?: string;
  company?: { id?: number; name?: string };
};

function parseMoney(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return 0;
    // Formato BR: 1.234,56
    if (s.includes(",")) {
      const n = Number(s.replace(/\./g, "").replace(",", "."));
      return Number.isFinite(n) ? n : 0;
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function serviceId(row: SuperfreteQuoteRow): number | null {
  const id = row.id ?? row.service_id;
  return typeof id === "number" && Number.isFinite(id) ? id : null;
}

function carrierOf(row: SuperfreteQuoteRow): ShippingCarrier {
  const id = serviceId(row);
  const companyId = row.company?.id;
  const blob = `${row.company?.name ?? ""} ${row.name ?? ""}`.toLowerCase();
  if (
    companyId === 1 ||
    id === 1 ||
    id === 2 ||
    id === 17 ||
    blob.includes("correio")
  ) {
    return "correios";
  }
  if (companyId === 2 || id === 3 || blob.includes("jadlog")) return "jadlog";
  if (companyId === 14 || id === 31 || blob.includes("loggi")) return "loggi";
  if (id === 33 || blob.includes("j&t") || blob.includes("j&amp;t")) return "jt";
  return "other";
}

function labelOf(row: SuperfreteQuoteRow): string {
  const id = serviceId(row);
  if (id === 1) return "PAC";
  if (id === 2) return "SEDEX";
  if (id === 17) return "Mini Envios";
  if (id === 3) return "Jadlog";
  if (id === 33) return "J&T";
  const raw = (row.name ?? "").trim();
  if (!raw) return id === 31 ? "Loggi" : "Frete";
  if (id === 31) {
    const rest = raw.replace(/^loggi\s*/i, "").trim();
    return rest ? `Loggi ${rest}` : "Loggi";
  }
  return raw;
}

function rowToQuote(row: SuperfreteQuoteRow): PacSedexServiceQuote | null {
  const id = serviceId(row);
  const code = id != null ? String(id) : (row.name ?? "frete");
  const label = labelOf(row);
  const carrier = carrierOf(row);
  if (row.has_error || row.error) return null;
  const price = parseMoney(row.price);
  const discount = parseMoney(row.discount);
  const maxDays =
    row.delivery_range?.max ??
    row.delivery_time ??
    row.delivery_max ??
    row.delivery ??
    row.delivery_min ??
    0;
  const minDays = row.delivery_range?.min ?? row.delivery_min;
  if (!Number.isFinite(price) || price <= 0) return null;
  return {
    code,
    label,
    carrier,
    price,
    originalPrice:
      discount > 0 ? Math.round((price + discount) * 100) / 100 : undefined,
    deliveryDays: Math.max(1, Math.round(maxDays || minDays || 1)),
    deliveryMinDays:
      minDays != null && Number.isFinite(minDays)
        ? Math.max(1, Math.round(minDays))
        : undefined,
  };
}

function parseSuperfreteBody(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("<")) {
    throw new Error("SuperFrete indisponível no momento. Tente novamente.");
  }
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    throw new Error("SuperFrete indisponível no momento. Tente novamente.");
  }
}

function normalizeRows(data: unknown): SuperfreteQuoteRow[] {
  if (Array.isArray(data)) return data as SuperfreteQuoteRow[];
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    if (Array.isArray(o.results)) return o.results as SuperfreteQuoteRow[];
    if (Array.isArray(o.services)) return o.services as SuperfreteQuoteRow[];
    return [data as SuperfreteQuoteRow];
  }
  return [];
}

export async function fetchSuperfretePacSedexQuote(
  opts: PacSedexQuoteInput
): Promise<PacSedexQuoteResult> {
  const { token, baseUrl } = superfreteConfig();
  const origin = opts.originCep.replace(/\D/g, "");
  const dest = opts.destinationCep.replace(/\D/g, "");
  if (origin.length !== 8 || dest.length !== 8) {
    throw new Error("CEP de origem ou destino inválido.");
  }

  const weight = packageWeightKg(opts.weightKg);
  const body = {
    from: { postal_code: origin },
    to: { postal_code: dest },
    services: opts.serviceIds?.trim() || SUPERFRETE_SERVICE_IDS,
    options: {
      own_hand: false,
      receipt: false,
      insurance_value: 0,
      use_insurance_value: false,
    },
    package: {
      height: DEFAULT_PACKAGE_CM.height,
      width: DEFAULT_PACKAGE_CM.width,
      length: DEFAULT_PACKAGE_CM.length,
      weight,
    },
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(`${baseUrl}/api/v0/calculator`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": shippingUserAgent(),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal,
    });

    const raw = await res.text();
    const data = parseSuperfreteBody(raw);
    if (!res.ok) {
      if (opts.allowEmpty && (res.status === 400 || isNoFreightResult(data))) {
        return emptySuperfreteQuote();
      }
      const msg =
        typeof data === "object" &&
        data &&
        "message" in data &&
        typeof (data as { message: unknown }).message === "string"
          ? (data as { message: string }).message
          : `SuperFrete indisponível (${res.status}).`;
      throw new Error(msg);
    }

    const services = normalizeRows(data)
      .map(rowToQuote)
      .filter((q): q is PacSedexServiceQuote => Boolean(q && q.price > 0))
      .sort(
        (a, b) => a.price - b.price || a.label.localeCompare(b.label, "pt-BR")
      );

    if (services.length === 0) {
      if (opts.allowEmpty) return emptySuperfreteQuote();
      throw new Error("SuperFrete não retornou frete para este CEP.");
    }

    const pac = services.find((s) => s.code === "1") ?? null;
    const sedex = services.find((s) => s.code === "2") ?? null;

    return { pac, sedex, services, provider: "superfrete" };
  } catch (e) {
    if (controller.signal.aborted) {
      throw new Error("SuperFrete demorou para responder. Tente novamente.");
    }
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}
