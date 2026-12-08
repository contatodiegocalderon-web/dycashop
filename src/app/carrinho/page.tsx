"use client";

import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getCatalogReturnUrl, markCatalogBrowseRestore } from "@/lib/catalog-return-url";
import { CART_STORAGE_KEY, useCart } from "@/providers/cart-provider";
import { orderedProductSizes } from "@/lib/product-sizes";
import type { CartLine } from "@/types";
import type { WhatsAppSeller } from "@/lib/sellers";
import { WHATSAPP_SELLERS } from "@/lib/sellers";
import { normalizeCheckoutWaDigits } from "@/lib/abandoned-checkout";
import { buildOrderWhatsAppText, waMeUrl } from "@/lib/whatsapp";
import { CartOrderSummary } from "@/components/cart-order-summary";
import { CartShippingQuote } from "@/components/cart-shipping-quote";
import { CartVarejoShippingAddress } from "@/components/cart-varejo-shipping-address";
import {
  FieldInvalidMark,
  FieldRequiredHint,
  requiredInputClass,
} from "@/components/checkout-field-error";
import { ClickableImageThumb } from "@/components/clickable-image-thumb";
import { computeCartPricing, formatMoneyBrl } from "@/lib/cart-pricing";
import { isKitProduct } from "@/lib/kits-category";
import { normalizeCepDigits } from "@/lib/cart-shipping-weight";
import type { ShippingAddress } from "@/lib/shipping-address";
import { totalsByCategoryFromCartLines } from "@/lib/order-category-totals";
import type { WholesaleTier } from "@/lib/category-showcase";
import type { ShippingQuotePayload, ShippingQuoteOption } from "@/lib/shipping-quote-types";

/** Membros da comunidade fecham o pedido direto com o Diego, sem Mercado Pago. */
const MEMBER_SELLER =
  WHATSAPP_SELLERS.find((s) => s.name === "Diego") ?? WHATSAPP_SELLERS[0] ?? null;

async function fetchIsMember(waDigits: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const r = await fetch(
      `/api/drop/member-check?whatsapp=${encodeURIComponent(waDigits)}`,
      { signal }
    );
    if (!r.ok) return false;
    const j = (await r.json()) as { member?: boolean };
    return j.member === true;
  } catch {
    return false;
  }
}

function splitCartGroups(lines: CartLine[]) {
  const kits: CartLine[] = [];
  const m = new Map<string, CartLine[]>();
  for (const line of lines) {
    if (isKitProduct(line.product)) {
      kits.push(line);
      continue;
    }
    const list = m.get(line.product.size) ?? [];
    list.push(line);
    m.set(line.product.size, list);
  }
  return { kits, bySize: m };
}

function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={40}
      height={40}
      className={className}
      aria-hidden
    >
      <path
        fill="#ffffff"
        d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.149-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.881 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
      />
    </svg>
  );
}

function WhatsAppBadgeTiny() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={14}
      height={14}
      className="block"
      aria-hidden
    >
      <path
        fill="#ffffff"
        d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.149-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.881 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
      />
    </svg>
  );
}

function SellerChoiceAvatar({ seller }: { seller: WhatsAppSeller }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src = seller.photoUrl?.trim();
  const showPhoto = Boolean(src) && !imgFailed;
  const initial = seller.name.trim().slice(0, 1).toUpperCase() || "?";

  return (
    <div className="relative h-14 w-14 shrink-0">
      {showPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL dinâmica em public/
        <img
          src={src}
          alt=""
          width={56}
          height={56}
          className="h-14 w-14 rounded-full object-cover ring-2 ring-white/25"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#25D366] to-[#075e54] text-xl font-bold text-white ring-2 ring-white/25"
          aria-hidden
        >
          {initial}
        </div>
      )}
      <div
        className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#25D366] shadow-md ring-2 ring-zinc-900"
        title="WhatsApp"
      >
        <WhatsAppBadgeTiny />
      </div>
    </div>
  );
}

export default function CarrinhoPage() {
  const router = useRouter();
  const { lines, hydrated, setLineQuantity, removeLine, clear, reconcileWithCatalog } =
    useCart();
  const [customerName, setCustomerName] = useState("");
  const [customerWhatsApp, setCustomerWhatsApp] = useState("+55 ");
  const [isMember, setIsMember] = useState(false);
  const [cep, setCep] = useState("");
  const [shippingQuote, setShippingQuote] = useState<ShippingQuotePayload | null>(
    null
  );
  const [selectedShipping, setSelectedShipping] =
    useState<ShippingQuoteOption | null>(null);
  const [shippingAddress, setShippingAddress] = useState<ShippingAddress | null>(
    null
  );
  const [showFieldErrors, setShowFieldErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cartNotice, setCartNotice] = useState<string | null>(null);
  const [sellerModalOpen, setSellerModalOpen] = useState(false);
  const [selectedSellerPhone, setSelectedSellerPhone] = useState<string | null>(
    WHATSAPP_SELLERS[0]?.phone ?? null
  );
  const [portalReady, setPortalReady] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<"review" | "checkout">(
    "review"
  );
  const lastTouchRef = useRef(0);
  const initialReconcileDoneRef = useRef(false);
  /** Evita sobrescrever o nome depois de o cliente editar manualmente (ref lida no fim do debounce). */
  const nameManuallyEditedRef = useRef(false);

  const cartGroups = useMemo(() => splitCartGroups(lines), [lines]);
  const cartLineSections = useMemo(
    () => [
      { key: "kits", title: "KITs PRONTOS", lines: cartGroups.kits },
      ...orderedProductSizes(Array.from(cartGroups.bySize.keys())).map((size) => ({
        key: size,
        title: `Tamanho ${size}`,
        lines: cartGroups.bySize.get(size) ?? [],
      })),
    ],
    [cartGroups]
  );
  const [tiersByCategory, setTiersByCategory] = useState<
    Record<string, WholesaleTier[]>
  >({});
  const [retailByCategory, setRetailByCategory] = useState<
    Record<string, number | null>
  >({});

  const cartCategoriesKey = useMemo(() => {
    const cats = new Set<string>();
    for (const line of lines) {
      const c = line.product.category?.trim();
      if (c) cats.add(c);
    }
    return Array.from(cats).sort().join("\0");
  }, [lines]);

  useEffect(() => {
    if (!cartCategoriesKey) {
      setTiersByCategory({});
      setRetailByCategory({});
      return;
    }
    const categories = cartCategoriesKey.split("\0");
    const ac = new AbortController();
    void (async () => {
      try {
        const r = await fetch(
          `/api/catalog/category-pricing?categories=${encodeURIComponent(categories.join(","))}`,
          { signal: ac.signal }
        );
        if (!r.ok) return;
        const j = (await r.json()) as {
          tiersByCategory?: Record<string, WholesaleTier[]>;
          retailByCategory?: Record<string, number | null>;
        };
        if (j.tiersByCategory) setTiersByCategory(j.tiersByCategory);
        if (j.retailByCategory) setRetailByCategory(j.retailByCategory);
      } catch {
        /* abort / rede */
      }
    })();
    return () => ac.abort();
  }, [cartCategoriesKey]);

  const cartPricing = useMemo(
    () => computeCartPricing(lines, tiersByCategory, retailByCategory),
    [lines, tiersByCategory, retailByCategory]
  );

  const categoryTotals = useMemo(
    () => totalsByCategoryFromCartLines(lines),
    [lines]
  );

  const linePricingByProductId = useMemo(() => {
    const map = new Map<string, (typeof cartPricing.lines)[number]>();
    for (const row of cartPricing.lines) {
      map.set(row.productId, row);
    }
    return map;
  }, [cartPricing]);

  const isVarejoReview =
    !cartPricing.isWholesaleCart && checkoutStep === "review";
  const isVarejoCheckout =
    !cartPricing.isWholesaleCart && checkoutStep === "checkout";

  const beginVarejoCheckout = useCallback(() => {
    setCheckoutStep("checkout");
    setSelectedShipping(null);
    setShippingAddress(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (cartPricing.isWholesaleCart) {
      setCheckoutStep("review");
    }
  }, [cartPricing.isWholesaleCart]);

  const goBackToCatalog = useCallback(() => {
    markCatalogBrowseRestore();
    router.push(getCatalogReturnUrl());
  }, [router]);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!hydrated || initialReconcileDoneRef.current) return;
    initialReconcileDoneRef.current = true;
    if (!lines.length) return;

    let cancelled = false;
    void reconcileWithCatalog().then((result) => {
      if (cancelled) return;
      setCartNotice(result.notice);
      if (result.tiersByCategory) setTiersByCategory(result.tiersByCategory);
      if (result.retailByCategory) setRetailByCategory(result.retailByCategory);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, lines.length, reconcileWithCatalog]);

  useEffect(() => {
    const digits = normalizeCheckoutWaDigits(customerWhatsApp);
    if (digits.length < 10) return;
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const r = await fetch(
            `/api/orders/lookup-customer-name?whatsapp=${encodeURIComponent(digits)}`,
            { signal: ac.signal }
          );
          if (!r.ok) return;
          const j = (await r.json()) as { customerName?: string | null };
          const n = j.customerName?.trim();
          if (n && !nameManuallyEditedRef.current) {
            setCustomerName(n);
          }
        } catch {
          /* abort / rede */
        }
      })();
    }, 450);
    return () => {
      ac.abort();
      window.clearTimeout(timer);
    };
  }, [customerWhatsApp]);

  useEffect(() => {
    setIsMember(false);
    const digits = normalizeCheckoutWaDigits(customerWhatsApp);
    if (digits.length < 12 || !MEMBER_SELLER) return;
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchIsMember(digits, ac.signal).then((member) => {
        if (!ac.signal.aborted) setIsMember(member);
      });
    }, 450);
    return () => {
      ac.abort();
      window.clearTimeout(timer);
    };
  }, [customerWhatsApp]);

  const memberCheckout = isMember && MEMBER_SELLER != null;
  const mpCheckout = isVarejoCheckout && !memberCheckout;

  function submitMemberOrder() {
    setErr(null);
    if (!lines.length || !MEMBER_SELLER) return;
    setShowFieldErrors(true);
    const waDigits = normalizeCheckoutWaDigits(customerWhatsApp);
    const cepOk = (normalizeCepDigits(cep) ?? "").length === 8;
    if (waDigits.length < 10 || !customerName.trim() || !cepOk || !selectedShipping) {
      return;
    }
    void submitOrderToSeller(MEMBER_SELLER.phone, true);
  }

  const openSellerModal = useCallback(() => {
    setErr(null);
    if (!lines.length) return;
    setShowFieldErrors(true);
    const waDigits = normalizeCheckoutWaDigits(customerWhatsApp);
    const cepOk = (normalizeCepDigits(cep) ?? "").length === 8;
    if (waDigits.length < 10 || !customerName.trim() || !cepOk || !selectedShipping) {
      return;
    }
    if (!WHATSAPP_SELLERS.length) {
      setErr("Nenhum vendedor configurado.");
      return;
    }
    setSelectedSellerPhone((prev) => {
      if (prev && WHATSAPP_SELLERS.some((s) => s.phone === prev)) return prev;
      return WHATSAPP_SELLERS[0]!.phone;
    });
    setSellerModalOpen(true);
  }, [lines.length, customerWhatsApp, customerName, cep, selectedShipping]);

  const closeSellerModal = useCallback(() => {
    if (!busy) setSellerModalOpen(false);
  }, [busy]);

  useEffect(() => {
    if (!sellerModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeSellerModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sellerModalOpen, closeSellerModal]);

  async function finalizarVarejoCheckout() {
    if (!lines.length) return;
    setShowFieldErrors(true);
    setErr(null);
    const waDigits = normalizeCheckoutWaDigits(customerWhatsApp);
    const trimmedName = customerName.trim();
    const cepOk = (normalizeCepDigits(cep) ?? "").length === 8;
    if (
      waDigits.length < 10 ||
      !trimmedName ||
      !cepOk ||
      !selectedShipping ||
      !shippingAddress ||
      cartPricing.subtotal == null
    ) {
      return;
    }

    if (MEMBER_SELLER && (await fetchIsMember(waDigits))) {
      setIsMember(true);
      await submitOrderToSeller(MEMBER_SELLER.phone, true);
      return;
    }

    setBusy(true);
    setCartNotice(null);
    try {
      const reconcileResult = await reconcileWithCatalog();
      if (reconcileResult.notice) {
        setCartNotice(reconcileResult.notice);
        throw new Error(
          "O carrinho mudou: algumas peças já não estão disponíveis. Revise e tente outra vez."
        );
      }

      const res = await fetch("/api/checkout/varejo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
          })),
          customerName: trimmedName,
          customerWhatsApp: customerWhatsApp.trim(),
          shipping: {
            service: selectedShipping.code,
            code: selectedShipping.code,
            label: selectedShipping.label,
            price: selectedShipping.price,
          },
          shippingAddress,
          subtotal: cartPricing.subtotal,
        }),
      });

      const rawText = await res.text();
      let data: {
        error?: string;
        initPoint?: string;
        orderId?: string;
        orderDisplayNumber?: number;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        throw new Error("Resposta inválida do servidor.");
      }

      if (!res.ok) {
        throw new Error(data.error ?? "Falha ao iniciar checkout");
      }

      const initPoint = data.initPoint?.trim();
      if (!initPoint) {
        throw new Error("Link de pagamento não recebido.");
      }

      clear();
      try {
        localStorage.removeItem(CART_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      nameManuallyEditedRef.current = false;
      setCustomerName("");
      setCustomerWhatsApp("+55 ");
      setCep("");
      setShippingQuote(null);
      setSelectedShipping(null);
      setShippingAddress(null);
      window.location.assign(initPoint);
    } catch (e) {
      setErr(
        e instanceof Error ? e.message : "Falha de rede ou do servidor."
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitOrderToSeller(sellerPhone: string, member = false) {
    const phone = sellerPhone.replace(/\D/g, "");
    if (!phone.length) {
      setErr("Telefone do vendedor inválido.");
      return;
    }
    if (!lines.length) return;
    const waDigits = normalizeCheckoutWaDigits(customerWhatsApp);
    if (waDigits.length < 10) {
      setErr("Informe um WhatsApp válido (com DDD).");
      return;
    }
    const trimmedName = customerName.trim();
    if (!trimmedName) {
      setErr("Informe o seu nome para enviar o pedido.");
      return;
    }
    if (!selectedShipping) {
      setShowFieldErrors(true);
      return;
    }

    setBusy(true);
    setErr(null);
    setCartNotice(null);
    try {
      const reconcileResult = await reconcileWithCatalog();
      if (reconcileResult.notice) {
        setCartNotice(reconcileResult.notice);
        throw new Error(
          "O carrinho mudou: algumas peças já não estão disponíveis. Revise e tente outra vez."
        );
      }

      const seller = WHATSAPP_SELLERS.find((s) => s.phone === sellerPhone) ?? null;
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((l) => ({
            productId: l.productId,
            quantity: l.quantity,
          })),
          customerNote: cep.trim() || undefined,
          customerName: trimmedName,
          customerWhatsApp: customerWhatsApp.trim(),
          sellerName: seller?.name ?? undefined,
          sellerPhone: seller?.phone ?? undefined,
        }),
      });

      const rawText = await res.text();
      let data: {
        error?: string;
        publicToken?: string;
        orderDisplayNumber?: number;
        receiptUrl?: string | null;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        throw new Error("Resposta inválida do servidor.");
      }

      if (!res.ok) {
        throw new Error(data.error ?? "Falha ao criar pedido");
      }

      const publicToken = data.publicToken;
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const receiptUrl =
        (data.receiptUrl?.trim() ||
          (publicToken ? `${origin}/recibo/${publicToken}` : "")) ||
        "";

      const text = buildOrderWhatsAppText(lines, {
        receiptUrl: receiptUrl || undefined,
        customerCep: cep,
        customerName: trimmedName,
        shippingQuote,
        selectedShipping,
        isMember: member,
        orderDisplayNumber:
          typeof data.orderDisplayNumber === "number"
            ? data.orderDisplayNumber
            : undefined,
      });
      const url = waMeUrl(phone, text);
      clear();
      try {
        localStorage.removeItem(CART_STORAGE_KEY);
      } catch {
        /* ignore */
      }
      nameManuallyEditedRef.current = false;
      setCustomerName("");
      setCustomerWhatsApp("+55 ");
      setCep("");
      setShippingQuote(null);
      setSelectedShipping(null);
      setSellerModalOpen(false);
      window.location.assign(url);
    } catch (e) {
      setErr(
        e instanceof Error ? e.message : "Falha de rede ou do servidor."
      );
    } finally {
      setBusy(false);
    }
  }

  function touchAdjustQuantity(productId: string, nextQty: number) {
    lastTouchRef.current = Date.now();
    setLineQuantity(productId, nextQty);
  }

  function clickAdjustQuantity(productId: string, nextQty: number) {
    // Evita clique fantasma após touch em alguns browsers mobile.
    if (Date.now() - lastTouchRef.current < 450) return;
    setLineQuantity(productId, nextQty);
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-xl font-bold text-emerald-400">Carrinho</h1>

      {cartNotice && (
        <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-sm text-amber-100">
          {cartNotice}
        </div>
      )}

      {err && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {err}
        </div>
      )}

      {portalReady && sellerModalOpen
        ? createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/75 p-4 sm:items-center"
              style={{ touchAction: "manipulation" }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="seller-modal-title"
              onClick={closeSellerModal}
            >
              <div
                className="w-full max-w-md overflow-hidden rounded-2xl border border-white/15 bg-zinc-900 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="border-b border-white/10 bg-[#075e54] px-5 py-4 text-white">
                  <div className="flex items-center gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#128c7e]">
                      <WhatsAppGlyph />
                    </div>
                    <div className="min-w-0">
                      <p
                        id="seller-modal-title"
                        className="text-base font-semibold leading-tight"
                      >
                        Enviar pedido no WhatsApp
                      </p>
                      <p className="mt-1 text-xs text-white/85">
                        Veja a foto e o ícone do WhatsApp — depois toque em Enviar pedido
                      </p>
                    </div>
                  </div>
                </div>

                <div className="max-h-[min(52vh,360px)] overflow-y-auto overscroll-contain px-4 py-4">
                  <ul className="space-y-2">
                    {WHATSAPP_SELLERS.map((s) => {
                      const checked = selectedSellerPhone === s.phone;
                      return (
                        <li key={s.phone}>
                          <button
                            type="button"
                            role="radio"
                            aria-checked={checked}
                            aria-label={`Enviar para ${s.name} no WhatsApp`}
                            onClick={() => setSelectedSellerPhone(s.phone)}
                            className={`flex w-full min-h-[60px] items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors active:opacity-90 ${
                              checked
                                ? "border-emerald-400/70 bg-emerald-950/50 ring-1 ring-emerald-500/30"
                                : "border-white/12 bg-zinc-950/60 hover:border-white/25"
                            } `}
                          >
                            <SellerChoiceAvatar seller={s} />
                            <span className="min-w-0 flex-1 text-base font-medium text-stone-100">
                              {s.name}
                            </span>
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                                checked
                                  ? "border-emerald-400 bg-emerald-500"
                                  : "border-stone-500 bg-transparent"
                              }`}
                              aria-hidden
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="flex flex-col gap-2 border-t border-white/10 bg-zinc-950 px-4 py-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={closeSellerModal}
                    className="order-2 min-h-[48px] rounded-xl border border-white/20 px-4 py-3 text-sm font-medium text-stone-200 hover:bg-white/10 disabled:opacity-50 sm:order-1"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={
                      busy || !selectedSellerPhone || !WHATSAPP_SELLERS.length
                    }
                    onClick={() => {
                      if (selectedSellerPhone) {
                        void submitOrderToSeller(selectedSellerPhone);
                      }
                    }}
                    className="order-1 min-h-[48px] rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 sm:order-2"
                  >
                    {busy ? "A enviar…" : "Enviar pedido"}
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {lines.length === 0 ? (
        <p className="mt-8 text-stone-400">
          Carrinho vazio.{" "}
          <button
            type="button"
            onClick={goBackToCatalog}
            className="font-medium text-stone-400 transition-colors hover:text-stone-200"
          >
            Voltar
          </button>
        </p>
      ) : (
        <div className="mt-8 space-y-8">
          {cartLineSections.map((section) => {
            const g = section.lines;
            if (!g.length) return null;
            return (
              <section
                key={section.key}
                className="rounded-2xl border border-white/[0.06] bg-zinc-900/40 p-4 shadow-sm ring-1 ring-white/[0.03]"
              >
                <h2 className="mb-4 text-lg font-semibold text-stone-100">
                  {section.title}
                </h2>
                <ul className="space-y-4">
                  {g.map((line) => {
                    const linePricing = linePricingByProductId.get(line.productId);
                    const unitPrice = linePricing?.unitPrice ?? null;
                    return (
                    <li
                      key={line.productId}
                      className="flex gap-3 border-b border-white/[0.06] pb-4 last:border-0 last:pb-0"
                    >
                      <ClickableImageThumb
                        src={line.product.drive_image_url}
                        driveFileId={line.driveFileId}
                        label={`${line.product.brand} — ${line.product.color}`}
                        className="relative h-[4.5rem] w-[3.25rem] shrink-0 overflow-hidden rounded-md bg-zinc-950"
                        sizes="52px"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="font-medium text-stone-100">
                            {line.product.brand} — {line.product.color}
                          </p>
                          {!cartPricing.isWholesaleCart && unitPrice != null && (
                            <span className="shrink-0 text-sm font-semibold tabular-nums text-stone-300">
                              {formatMoneyBrl(unitPrice)}
                            </span>
                          )}
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                          <div className="inline-flex h-8 items-center rounded-full border border-white/[0.1] bg-white/[0.03] p-0.5 touch-manipulation">
                            <button
                              type="button"
                              aria-label="Diminuir quantidade"
                              className="flex h-7 w-7 items-center justify-center rounded-full text-base leading-none text-stone-300 transition hover:bg-white/[0.08] hover:text-white active:bg-white/[0.12] disabled:opacity-35"
                              disabled={busy}
                              onTouchStart={(e) => {
                                e.preventDefault();
                                touchAdjustQuantity(
                                  line.productId,
                                  line.quantity - 1
                                );
                              }}
                              onClick={() =>
                                clickAdjustQuantity(
                                  line.productId,
                                  line.quantity - 1
                                )
                              }
                            >
                              −
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              aria-label="Quantidade"
                              value={line.quantity}
                              onChange={(e) => {
                                const raw = e.target.value.replace(/\D/g, "");
                                if (raw === "") return;
                                const n = Number.parseInt(raw, 10);
                                if (!Number.isFinite(n)) return;
                                setLineQuantity(line.productId, n);
                              }}
                              className="h-7 w-10 border-0 bg-transparent p-0 text-center text-base font-medium tabular-nums text-stone-100 outline-none focus:ring-0"
                            />
                            <button
                              type="button"
                              aria-label="Aumentar quantidade"
                              className="flex h-7 w-7 items-center justify-center rounded-full text-base leading-none text-stone-300 transition hover:bg-white/[0.08] hover:text-white active:bg-white/[0.12] disabled:opacity-35"
                              disabled={
                                busy || line.quantity >= line.product.stock
                              }
                              onTouchStart={(e) => {
                                e.preventDefault();
                                touchAdjustQuantity(
                                  line.productId,
                                  line.quantity + 1
                                );
                              }}
                              onClick={() =>
                                clickAdjustQuantity(
                                  line.productId,
                                  line.quantity + 1
                                )
                              }
                            >
                              +
                            </button>
                          </div>
                          <span className="text-[11px] text-stone-500">
                            máx. {line.product.stock}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeLine(line.productId)}
                            aria-label="Remover do carrinho"
                            title="Remover"
                            className="flex h-7 w-7 items-center justify-center rounded-full text-base leading-none text-red-400/90 transition hover:bg-red-500/10 hover:text-red-300"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}

          {isVarejoReview ? (
            <>
              <CartOrderSummary
                categoryTotals={categoryTotals}
                pricing={cartPricing}
              />

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={beginVarejoCheckout}
                  className="w-full rounded-xl bg-emerald-700 px-5 py-3.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  Iniciar Compra
                </button>
                <button
                  type="button"
                  onClick={goBackToCatalog}
                  className="w-full rounded-xl border border-white/15 px-5 py-3.5 text-sm font-medium text-stone-300 transition-colors hover:border-white/25 hover:bg-white/[0.04]"
                >
                  Continuar comprando
                </button>
              </div>
            </>
          ) : (
            <>
              {isVarejoCheckout && (
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutStep("review");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="text-sm font-medium text-stone-400 transition-colors hover:text-stone-200"
                >
                  ← Voltar ao carrinho
                </button>
              )}

              <CartOrderSummary
                categoryTotals={categoryTotals}
                pricing={cartPricing}
                shippingPrice={
                  mpCheckout && !selectedShipping?.priceOnRequest
                    ? selectedShipping?.price ?? null
                    : null
                }
                shippingNote={
                  mpCheckout && selectedShipping?.priceOnRequest
                    ? "A combinar"
                    : null
                }
              />

              <div className="max-w-xs">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="checkout-customer-whatsapp"
                    className="text-sm font-medium text-stone-300"
                  >
                    WhatsApp <span className="text-red-400">*</span>
                  </label>
                  {memberCheckout ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-violet-200">
                      ★ Membro
                    </span>
                  ) : null}
                </div>
                <div className="relative mt-2">
                  <input
                    id="checkout-customer-whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={customerWhatsApp}
                    onChange={(e) => {
                      nameManuallyEditedRef.current = false;
                      const digits = e.target.value.replace(/\D/g, "");
                      const brDigits = digits.startsWith("55")
                        ? digits
                        : `55${digits}`;
                      const national = brDigits.slice(2, 13);
                      const ddd = national.slice(0, 2);
                      const first = national.slice(2, 7);
                      const second = national.slice(7, 11);
                      const formatted = `+55 ${ddd}${first ? ` ${first}` : ""}${second ? `-${second}` : ""}`;
                      setCustomerWhatsApp(formatted.trimEnd());
                    }}
                    maxLength={20}
                    className={requiredInputClass(
                      showFieldErrors &&
                        normalizeCheckoutWaDigits(customerWhatsApp).length < 10
                    )}
                    placeholder="+55 11 99999-9999"
                    aria-invalid={
                      showFieldErrors &&
                      normalizeCheckoutWaDigits(customerWhatsApp).length < 10
                    }
                  />
                  <FieldInvalidMark
                    show={
                      showFieldErrors &&
                      normalizeCheckoutWaDigits(customerWhatsApp).length < 10
                    }
                  />
                </div>
                <FieldRequiredHint
                  show={
                    showFieldErrors &&
                    normalizeCheckoutWaDigits(customerWhatsApp).length < 10
                  }
                />
                {memberCheckout ? (
                  <p className="mt-2 text-xs leading-relaxed text-violet-200/80">
                    Você é membro da comunidade: seu pedido vai direto pro
                    WhatsApp do {MEMBER_SELLER?.name}.
                  </p>
                ) : null}
              </div>

              <div className="max-w-xs">
                <label
                  htmlFor="checkout-customer-name"
                  className="text-sm font-medium text-stone-300"
                >
                  Seu nome <span className="text-red-400">*</span>
                </label>
                <div className="relative mt-2">
                  <input
                    id="checkout-customer-name"
                    type="text"
                    autoComplete="name"
                    value={customerName}
                    onChange={(e) => {
                      nameManuallyEditedRef.current = true;
                      setCustomerName(e.target.value);
                    }}
                    maxLength={120}
                    className={requiredInputClass(
                      showFieldErrors && !customerName.trim()
                    )}
                    placeholder="Nome completo"
                    aria-invalid={showFieldErrors && !customerName.trim()}
                  />
                  <FieldInvalidMark
                    show={showFieldErrors && !customerName.trim()}
                  />
                </div>
                <FieldRequiredHint
                  show={showFieldErrors && !customerName.trim()}
                />
              </div>

              <div className="max-w-sm">
                <label
                  htmlFor="checkout-cep"
                  className="text-sm font-medium text-stone-300"
                >
                  CEP para frete <span className="text-red-400">*</span>
                </label>
                <div className="relative mt-2">
                  <input
                    id="checkout-cep"
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={cep}
                    onChange={(e) => setCep(e.target.value)}
                    maxLength={9}
                    className={`${requiredInputClass(
                      showFieldErrors &&
                        (normalizeCepDigits(cep) ?? "").length !== 8,
                      "tabular-nums"
                    )}`}
                    placeholder="00000-000"
                    aria-invalid={
                      showFieldErrors &&
                      (normalizeCepDigits(cep) ?? "").length !== 8
                    }
                  />
                  <FieldInvalidMark
                    show={
                      showFieldErrors &&
                      (normalizeCepDigits(cep) ?? "").length !== 8
                    }
                  />
                </div>
                <FieldRequiredHint
                  show={
                    showFieldErrors &&
                    (normalizeCepDigits(cep) ?? "").length !== 8
                  }
                />
                <CartShippingQuote
                  lines={lines}
                  cep={cep}
                  checkoutMode={mpCheckout ? "varejo" : "atacado"}
                  onQuoteChange={setShippingQuote}
                  onSelectionChange={setSelectedShipping}
                />
                {showFieldErrors && !selectedShipping ? (
                  <p className="mt-2 text-center text-xs text-red-500" role="alert">
                    Escolha uma opção de frete
                  </p>
                ) : null}
                {mpCheckout &&
                (selectedShipping || showFieldErrors) ? (
                  <CartVarejoShippingAddress
                    cep={cep}
                    customerName={customerName}
                    showErrors={showFieldErrors}
                    onChange={setShippingAddress}
                  />
                ) : null}
              </div>

              <div className={isVarejoCheckout ? "space-y-3" : "flex flex-wrap gap-3"}>
                {memberCheckout ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={submitMemberOrder}
                    className={`rounded-xl bg-emerald-700 px-5 py-3.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 ${
                      isVarejoCheckout ? "w-full" : ""
                    }`}
                  >
                    {busy ? "A processar…" : `Enviar pedido pro ${MEMBER_SELLER?.name} no WhatsApp`}
                  </button>
                ) : isVarejoCheckout ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void finalizarVarejoCheckout()}
                      className="w-full rounded-xl bg-emerald-700 px-5 py-3.5 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                    >
                      {busy ? "A processar…" : "Finalizar compra"}
                    </button>
                    <p className="text-center text-sm leading-relaxed text-stone-400">
                      Ao finalizar o pedido nossa equipe enviará as atualizações
                      do pedido pelo Whatsapp indicado
                    </p>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openSellerModal}
                    className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    Enviar pedido no WhatsApp
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
