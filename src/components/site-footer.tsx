import Image from "next/image";
import Link from "next/link";
import { WHATSAPP_SELLERS } from "@/lib/sellers";

const WA_BASE = "https://wa.me";

const PAYMENT_LOGOS = [
  { src: "/payment/visa.svg", label: "Visa" },
  { src: "/payment/mastercard.svg", label: "Mastercard" },
  { src: "/payment/amex.svg", label: "American Express" },
  { src: "/payment/diners.svg", label: "Diners Club" },
  { src: "/payment/elo.svg", label: "Elo" },
  { src: "/payment/hipercard.svg", label: "Hipercard" },
  { src: "/payment/discover.svg", label: "Discover" },
  { src: "/payment/boleto.svg", label: "Boleto" },
  { src: "/payment/pix.svg", label: "Pix" },
] as const;

export function SiteFooter() {
  return (
    <footer
      id="site-footer"
      className="mt-auto border-t border-white/[0.06] bg-[#0c0c0e]/90"
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-5">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-500">
              Vendedores
            </p>
            <ul className="mt-3 flex flex-col gap-2">
              {WHATSAPP_SELLERS.map((s) => (
                <li key={s.phone}>
                  <a
                    href={`${WA_BASE}/${s.phone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-medium text-emerald-400/95 transition-colors hover:text-emerald-300"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width={20}
                      height={20}
                      fill="currentColor"
                      className="shrink-0 text-emerald-400/90"
                      aria-hidden
                    >
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.149-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.881 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                    </svg>
                    WhatsApp · {s.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-4 sm:items-end">
            <a
              href="https://instagram.com/dyfontecamisetas"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-medium text-stone-300 transition-colors hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                width={20}
                height={20}
                fill="currentColor"
                className="text-stone-400"
                aria-hidden
              >
                <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
              </svg>
              @dyfontecamisetas
            </a>

            <p className="text-xs tabular-nums text-stone-500">
              CNPJ 65.888.954/0001-28
            </p>

            <Link
              href="/"
              className="text-xs font-medium text-stone-600 transition-colors hover:text-stone-400"
            >
              Catálogo
            </Link>
          </div>
        </div>

        <div className="mt-10 border-t border-white/[0.06] pt-8">
          <p className="text-sm font-medium text-white">Meios de pagamento</p>
          <ul className="mt-3 flex flex-wrap items-center gap-1">
            {PAYMENT_LOGOS.map((logo) => (
              <li key={logo.src}>
                <Image
                  src={logo.src}
                  alt={logo.label}
                  width={32}
                  height={20}
                  className="h-5 w-auto rounded-[2px] object-contain opacity-90"
                  unoptimized
                />
              </li>
            ))}
          </ul>

          <div className="mt-8 flex justify-center">
            <Link href="/" className="block" aria-label="DYCASHOP — início">
              <Image
                src="/brand-logo.png"
                alt="DYCASHOP"
                width={120}
                height={120}
                className="h-20 w-20 object-contain sm:h-24 sm:w-24"
                unoptimized
              />
            </Link>
          </div>
        </div>
      </div>

      <div className="bg-[#1a1a1a] px-4 py-3">
        <p className="text-center text-[11px] leading-relaxed text-stone-300 sm:text-xs">
          Copyright DYCASHOP - 65.888.954/0001-28 - {new Date().getFullYear()}.
          Todos os direitos reservados.
        </p>
      </div>
    </footer>
  );
}
