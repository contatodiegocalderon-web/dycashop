"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WHATSAPP_SELLERS } from "@/lib/sellers";
import { waMeUrl } from "@/lib/whatsapp";

const DISMISSED_KEY = "dy_atacado_bubble_dismissed_v1";
const ROUND_KEY = "dy_atacado_wa_round";

const WHATSAPP_MESSAGE =
  "Olá! Vi o vídeo no site e quero entender como funciona o atacado/revenda.";

const BUBBLE_PREVIEW_SRC = "/videos/atacado/bolha-preview.mp4";
const BUBBLE_POSTER_SRC = "/videos/atacado/bolha-poster.jpg";
const FULL_VIDEO_SRC = "/videos/atacado/como-funciona-atacado.mp4";
const FULL_VIDEO_POSTER = "/videos/atacado/modal-poster.jpg";

function nextWhatsAppUrl() {
  let n = 0;
  try {
    n = Number.parseInt(localStorage.getItem(ROUND_KEY) || "0", 10) || 0;
  } catch {
    n = 0;
  }
  const seller = WHATSAPP_SELLERS[n % WHATSAPP_SELLERS.length];
  try {
    localStorage.setItem(ROUND_KEY, String(n + 1));
  } catch {
    /* ignore */
  }
  return waMeUrl(seller.phone, WHATSAPP_MESSAGE);
}

/**
 * Bolha flutuante com vídeo em loop (estilo "como funciona o atacado?").
 * Fica fixa na tela, acompanha a navegação e abre um modal com o vídeo completo.
 */
export function WholesaleVideoBubble() {
  const [ready, setReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [open, setOpen] = useState(false);
  const [nearFooter, setNearFooter] = useState(false);
  const [videoStarted, setVideoStarted] = useState(false);
  const modalVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(DISMISSED_KEY) === "1");
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  // Esconde a bolha suavemente ao chegar no rodapé, para não tapar as
  // informações de contato/vendedores enquanto o visitante rola a página.
  useEffect(() => {
    const footer = document.getElementById("site-footer");
    if (!footer || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setNearFooter(entry.isIntersecting),
      // Margem positiva: detecta o rodapé um pouco antes dele entrar na tela,
      // dando tempo da transição de opacidade terminar antes de qualquer sobreposição.
      { rootMargin: "0px 0px 180px 0px" }
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) {
      modalVideoRef.current?.pause();
      setVideoStarted(false);
    }
  }, [open]);

  const handleDismiss = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  const handleWhatsApp = useCallback(() => {
    window.open(nextWhatsAppUrl(), "_blank", "noopener,noreferrer");
  }, []);

  if (!ready || dismissed) return null;

  return (
    <>
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 transition-opacity duration-300 ease-out"
        style={{
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          opacity: nearFooter ? 0 : 1,
        }}
        aria-hidden={nearFooter}
      >
        <div className="relative mx-4 flex items-end justify-start sm:mx-5">
          <div
            className="relative mb-5 flex flex-col items-center gap-1.5"
            style={{ pointerEvents: nearFooter ? "none" : "auto" }}
          >
            <span className="max-w-[92px] rounded-full border border-white/[0.08] bg-black/55 px-2.5 py-1 text-center text-[10px] font-medium leading-snug text-stone-400/90 shadow-sm backdrop-blur-sm">
              como funciona o atacado?
            </span>

            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label="Ver vídeo: como funciona o atacado"
              className="group relative flex h-16 w-16 items-center justify-center rounded-full"
            >
              <span
                aria-hidden
                className="motion-safe:animate-bubble-ring absolute inset-0 rounded-full bg-amber-400/25"
              />
              <span className="relative block h-16 w-16 overflow-hidden rounded-full ring-2 ring-amber-300/60 shadow-[0_6px_24px_-6px_rgba(0,0,0,0.6)] transition group-hover:ring-amber-300/90 group-active:scale-95">
                <video
                  src={BUBBLE_PREVIEW_SRC}
                  poster={BUBBLE_POSTER_SRC}
                  className="h-full w-full object-cover"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="none"
                  aria-hidden
                />
              </span>

              <span
                role="button"
                tabIndex={0}
                aria-label="Fechar"
                onClick={handleDismiss}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") handleDismiss(e as unknown as React.MouseEvent);
                }}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white/10 bg-zinc-900 text-stone-400 shadow transition hover:text-stone-100"
              >
                <svg
                  viewBox="0 0 24 24"
                  width={11}
                  height={11}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </span>
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Como funciona o atacado"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121214] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3">
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-stone-200">
                Como funciona o atacado?
              </p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar vídeo"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-stone-300 transition hover:bg-white/[0.12] hover:text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  width={16}
                  height={16}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="relative bg-black">
              <video
                ref={modalVideoRef}
                src={FULL_VIDEO_SRC}
                poster={FULL_VIDEO_POSTER}
                className="mx-auto block aspect-[9/16] max-h-[65vh] w-auto"
                controls={videoStarted}
                playsInline
                preload="none"
                onPlay={() => setVideoStarted(true)}
              />
              {!videoStarted && (
                <button
                  type="button"
                  onClick={() => modalVideoRef.current?.play()}
                  aria-label="Reproduzir vídeo"
                  className="absolute inset-0 flex items-center justify-center bg-black/10 transition hover:bg-black/20"
                >
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-black shadow-lg transition hover:scale-105 active:scale-95">
                    <svg viewBox="0 0 24 24" width={26} height={26} fill="currentColor" aria-hidden>
                      <path d="M8 5.14v13.72c0 .9.98 1.45 1.75.99l11-6.86a1.15 1.15 0 000-1.98l-11-6.86A1.15 1.15 0 008 5.14z" />
                    </svg>
                  </span>
                </button>
              )}
            </div>

            <div className="space-y-3 p-4">
              <p className="text-center text-xs leading-relaxed text-stone-400">
                Comece com o que cabe no seu bolso e monte sua renda revendendo DYCASHOP.
                Fale com a gente e tire suas dúvidas sobre o atacado.
              </p>
              <button
                type="button"
                onClick={handleWhatsApp}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-emerald-600/90 px-4 py-3 text-sm font-bold uppercase tracking-wide text-white shadow-inner shadow-black/20 transition hover:bg-emerald-500 active:scale-[0.99]"
              >
                <svg
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.149-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.881 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Falar sobre o atacado
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
