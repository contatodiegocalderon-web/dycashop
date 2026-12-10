"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CartLine } from "@/types";
import {
  cartLinesToWeightInput,
  normalizeCepDigits,
} from "@/lib/cart-shipping-weight";
import {
  isShippingOption,
  type ShippingCarrierId,
  type ShippingQuoteOption,
  type ShippingQuotePayload,
} from "@/lib/shipping-quote-types";
import { formatCepCityState } from "@/lib/cep-lookup";

type Props = {
  lines: CartLine[];
  cep: string;
  onQuoteChange?: (quote: ShippingQuotePayload | null) => void;
  onSelectionChange?: (option: ShippingQuoteOption | null) => void;
  checkoutMode?: "varejo" | "atacado";
};

const EXCURSION_MIN_PIECES = 5;

const EXCURSION_OPTION: ShippingQuoteOption = {
  label: "TRANSPORTADORA/EXCURSÃO",
  code: "excursao",
  carrier: "truck",
  price: 0,
  priceFormatted: "A combinar",
  priceOnRequest: true,
  deliveryDays: 0,
  deliveryLabel: "Combinar com a loja",
};

function CarrierMark({ carrier }: { carrier?: ShippingCarrierId }) {
  if (carrier === "truck") {
    return (
      <span
        className="flex h-8 w-12 shrink-0 items-center justify-center text-stone-100"
        aria-hidden
      >
        <svg viewBox="0 0 48 28" className="h-6 w-9" fill="none">
          <path
            d="M3 7.5h22.5V20H3V7.5Z"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <path
            d="M25.5 12h7.2L38 17.2V20H25.5V12Z"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="22.2" r="2.6" fill="currentColor" />
          <circle cx="32.5" cy="22.2" r="2.6" fill="currentColor" />
        </svg>
      </span>
    );
  }

  if (carrier === "jadlog" || carrier === "loggi" || carrier === "correios") {
    const src =
      carrier === "jadlog"
        ? "/jadlog-logo.png"
        : carrier === "loggi"
          ? "/loggi-logo.png"
          : "/correios-logo.png";
    const alt =
      carrier === "jadlog" ? "Jadlog" : carrier === "loggi" ? "Loggi" : "Correios";
    return (
      <span className="flex h-8 w-12 shrink-0 items-center justify-center rounded-md bg-white px-1">
        <Image
          src={src}
          alt={alt}
          width={72}
          height={28}
          className="h-6 w-auto object-contain"
        />
      </span>
    );
  }

  if (carrier === "jt") {
    return (
      <span className="flex h-8 w-14 shrink-0 items-center justify-center rounded-md bg-white text-[11px] font-black tracking-tight text-red-600">
        J&T
      </span>
    );
  }

  return <span className="w-2 shrink-0" aria-hidden />;
}

function ShippingOptionCard({
  option,
  selected,
  onSelect,
}: {
  option: ShippingQuoteOption;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
        selected
          ? "border-emerald-500/60 bg-emerald-950/25 ring-1 ring-emerald-500/30"
          : "border-white/15 bg-zinc-950/40 hover:border-white/25"
      }`}
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          selected
            ? "border-emerald-500 bg-emerald-500"
            : "border-stone-500 bg-transparent"
        }`}
        aria-hidden
      >
        {selected ? (
          <span className="h-2 w-2 rounded-full bg-white" />
        ) : null}
      </span>
      <CarrierMark carrier={option.carrier} />
      <div className="min-w-0 flex-1">
        {option.priceOnRequest ? (
          <>
            <p className="text-sm font-bold leading-none text-stone-100">
              Excursão
            </p>
            <p className="mt-1 text-xs leading-none text-stone-400">
              Transportadora
            </p>
          </>
        ) : (
          <>
            <p className="text-sm font-bold leading-tight text-stone-100">
              {option.label}
            </p>
            <p className="mt-0.5 text-xs leading-tight text-stone-500">
              {option.deliveryLabel}
            </p>
          </>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p
          className={`whitespace-nowrap font-bold text-emerald-400 ${
            option.priceOnRequest ? "text-sm" : "text-base"
          }`}
        >
          {option.priceFormatted}
        </p>
        {option.originalPriceFormatted &&
          option.originalPriceFormatted !== option.priceFormatted && (
            <p className="text-xs text-stone-500 line-through">
              {option.originalPriceFormatted}
            </p>
          )}
      </div>
    </button>
  );
}

export function CartShippingQuote({
  lines,
  cep,
  onQuoteChange,
  onSelectionChange,
  checkoutMode = "atacado",
}: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quote, setQuote] = useState<ShippingQuotePayload | null>(null);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const requestSeq = useRef(0);
  const onQuoteChangeRef = useRef(onQuoteChange);
  const onSelectionChangeRef = useRef(onSelectionChange);
  onQuoteChangeRef.current = onQuoteChange;
  onSelectionChangeRef.current = onSelectionChange;

  const cepDigits = useMemo(() => normalizeCepDigits(cep), [cep]);
  const itemsKey = useMemo(
    () =>
      JSON.stringify(
        cartLinesToWeightInput(lines).sort((a, b) =>
          a.category.localeCompare(b.category, "pt-BR")
        )
      ),
    [lines]
  );

  const weightItems = useMemo(
    () =>
      JSON.parse(itemsKey) as ReturnType<typeof cartLinesToWeightInput>,
    [itemsKey]
  );
  const totalPieces = useMemo(
    () => lines.reduce((sum, line) => sum + Math.max(0, line.quantity), 0),
    [lines]
  );
  const showExcursion = totalPieces >= EXCURSION_MIN_PIECES;

  useEffect(() => {
    onQuoteChangeRef.current?.(quote);
  }, [quote]);

  useEffect(() => {
    if (!cepDigits || weightItems.length === 0) {
      setQuote(null);
      setError(null);
      setLoading(false);
      setSelectedCode(null);
      onSelectionChange?.(null);
      return;
    }

    const seq = ++requestSeq.current;
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      setQuote(null);
      void (async () => {
        const timeout = window.setTimeout(() => ac.abort(), 55_000);
        try {
          const res = await fetch("/api/shipping/quote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cep: cepDigits,
              items: weightItems,
            }),
            signal: ac.signal,
          });
          const raw = await res.text();
          let data: ShippingQuotePayload & { error?: string };
          try {
            data = JSON.parse(raw) as ShippingQuotePayload & { error?: string };
          } catch {
            throw new Error(
              "Não foi possível calcular o frete agora. Tente de novo."
            );
          }
          if (requestSeq.current !== seq) return;
          if (!res.ok) throw new Error(data.error ?? "Falha ao calcular frete");
          setQuote(data);
        } catch (e) {
          if (requestSeq.current !== seq) return;
          const aborted = e instanceof DOMException && e.name === "AbortError";
          setQuote(null);
          setSelectedCode(null);
          setError(
            aborted
              ? "O cálculo demorou demais. Verifique o CEP e tente de novo."
              : e instanceof Error
                ? e.message
                : "Erro ao calcular frete"
          );
        } finally {
          window.clearTimeout(timeout);
          if (requestSeq.current === seq) setLoading(false);
        }
      })();
    }, 500);

    return () => {
      ac.abort();
      window.clearTimeout(timer);
    };
  }, [cepDigits, itemsKey, weightItems]);

  const quotedOptions = useMemo(() => {
    if (!quote) return [] as ShippingQuoteOption[];
    const fromList = (quote.options ?? []).filter(isShippingOption);
    if (fromList.length) return fromList;
    return [quote.sedex, quote.pac].filter(isShippingOption);
  }, [quote]);

  const options = useMemo(() => {
    if (!quote) return [] as ShippingQuoteOption[];
    return showExcursion ? [...quotedOptions, EXCURSION_OPTION] : quotedOptions;
  }, [quote, quotedOptions, showExcursion]);

  const destinationLabel =
    quote?.destinationCity && quote?.destinationState
      ? formatCepCityState({
          city: quote.destinationCity,
          state: quote.destinationState,
        })
      : null;

  useEffect(() => {
    if (!quote) return;
    if (!options.length) {
      setSelectedCode(null);
      return;
    }
    setSelectedCode((prev) => {
      if (prev && options.some((o) => o.code === prev)) return prev;
      return null;
    });
  }, [quote, options]);

  useEffect(() => {
    if (!selectedCode) {
      onSelectionChangeRef.current?.(null);
      return;
    }
    const opt = options.find((o) => o.code === selectedCode) ?? null;
    onSelectionChangeRef.current?.(opt);
  }, [selectedCode, options]);

  if (!cepDigits) {
    return (
      <p className="mt-2 text-xs text-stone-500">
        Informe o CEP para ver as opções de frete
      </p>
    );
  }

  if (loading && !quote) {
    return (
      <div
        className="mt-3 flex items-center gap-3 rounded-lg border border-stone-800 bg-stone-950/60 px-3 py-3"
        aria-live="polite"
        role="status"
      >
        <span
          className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-stone-600 border-t-stone-200"
          aria-hidden
        />
        <p className="text-sm text-stone-300">
          Carregando opções de frete. Aguarde.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mt-3 space-y-2">
        <p className="rounded-lg border border-amber-900/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
          {error}
        </p>
        {showExcursion ? (
          <div role="radiogroup">
            <ShippingOptionCard
              option={EXCURSION_OPTION}
              selected={selectedCode === EXCURSION_OPTION.code}
              onSelect={() => setSelectedCode(EXCURSION_OPTION.code)}
            />
          </div>
        ) : null}
      </div>
    );
  }

  if (!quote) return null;

  if (!options.length) {
    return (
      <p className="mt-3 text-xs text-stone-500">
        Frete indisponível para este CEP no momento.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-2" aria-live="polite" role="radiogroup">
      {options.map((option) => (
        <ShippingOptionCard
          key={option.code}
          option={option}
          selected={selectedCode === option.code}
          onSelect={() => setSelectedCode(option.code)}
        />
      ))}
      <div className="space-y-0.5 pt-0.5">
        {destinationLabel ? (
          <p className="text-xs font-semibold text-stone-400">{destinationLabel}</p>
        ) : null}
        <p className="text-[10px] leading-snug text-stone-600">
          {checkoutMode === "varejo"
            ? "Preencha o endereço abaixo para envio via SuperFrete."
            : "Os demais dados para entrega serão solicitados pelo vendedor no WhatsApp."}
        </p>
      </div>
    </div>
  );
}
