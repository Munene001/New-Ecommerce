"use client";

// A live promotion as a strip at the top of the shop home: its name, "Up to X% off" and a live
// countdown (seconds), above a row of its own small product cards that always slides and loops
// (2 on a phone, up to 6 on a wide screen; one card every 4 s; swipeable; short lists are
// repeated to fill).
// Tap a product → its page. Tap the header or "View all" → the promotion filter (like a category).
// Full width (edge to edge). Christmas: pine green base, holly red accents, gold details (thin
// gold lines above and below, swinging bell),
// white cards.
// ✕ hides the strip for the rest of the day (per promotion, in localStorage); choosing the offer
// in the filter's "Offers" brings it back.
// Light on the page: the countdown writes its digits straight into the DOM (no React render of
// the strip each second), and both it and the carousel stop while the strip is off screen or the
// tab is hidden.
import { useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import useEmblaCarousel from "embla-carousel-react";
import { Icon } from "@iconify/react";
import {
  LivePromotion, LivePromotionProduct, PromotionPalette, promotionPalette, countdownLabel, upToLabel,
  liveDiscountLabel,
} from "@/lib/promotions";
import { stockLabel } from "@/lib/stock";
import FestiveBell from "@/app/components/layout/festiveBell";

const AUTOPLAY_MS = 4000; // one card every 4 s
const SLIDE_DURATION = 40; // embla scroll speed (default 25; higher = slower, smoother)
// Enough cards for the row to fill the widest screen (6) twice, so it always loops
const MIN_SLIDES = 12;

/**
 * Runs `tick` every `ms` only while `el` is on screen and the tab is visible (and once each time it
 * comes back into view). Returns the cleanup.
 */
function whileVisible(el: Element, ms: number, tick: () => void): () => void {
  let onScreen = true;
  const io = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
  });
  io.observe(el);
  const t = setInterval(() => {
    if (onScreen && !document.hidden) tick();
  }, ms);
  return () => {
    clearInterval(t);
    io.disconnect();
  };
}

/** "Ends in 2d 04:12:09": updates its own text each second, without re-rendering the strip. */
function Countdown({ endsAt, palette, bell }: { endsAt: string; palette: PromotionPalette; bell: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const digitsRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    const digits = digitsRef.current;
    if (!box || !digits) return;
    const tick = () => {
      const left = countdownLabel(endsAt, new Date());
      box.hidden = left === null; // hidden once ended
      if (left !== null && digits.textContent !== left) digits.textContent = left;
    };
    tick();
    return whileVisible(box, 1000, tick);
  }, [endsAt]);

  // Hidden until the first tick in the browser (the server can't know the time left)
  return (
    <div ref={boxRef} hidden className="flex items-center gap-2 text-sm" aria-live="off">
      {bell && <FestiveBell />}
      <span className="opacity-90">Ends in</span>
      <span ref={digitsRef} className="font-mono font-bold tabular-nums px-2 py-0.5 rounded-sm"
        style={{ backgroundColor: "rgba(0,0,0,0.25)", color: palette.highlight }} />
    </div>
  );
}

// "Closed today" per promotion. A closed strip comes back the next day.
const CLOSE_EVENT = "promo-strip-closed";
const closedKey = (shopSlug: string, id: number) => `promo_strip_closed_${shopSlug}_${id}`;
const subscribeClosed = (cb: () => void) => {
  window.addEventListener(CLOSE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CLOSE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};
const isClosedToday = (key: string) => {
  try {
    return localStorage.getItem(key) === new Date().toDateString();
  } catch {
    return false;
  }
};

/** Show a strip closed with ✕ again (choosing the offer in the filter does this). */
export function reopenPromotionStrip(shopSlug: string, id: number) {
  try {
    localStorage.removeItem(closedKey(shopSlug, id));
  } catch { /* nothing stored */ }
  window.dispatchEvent(new Event(CLOSE_EVENT));
}

const ksh = (n: number | null) => (n === null ? "" : `ksh ${Number(n).toLocaleString()}`);

/** The promotion's own product card: square image, "-x%" corner ribbon, name, price bar. */
function PromoProductCard({ product, shopSlug, palette }: {
  product: LivePromotionProduct; shopSlug: string; palette: PromotionPalette;
}) {
  const off = product.regularPrice && product.promoPrice && product.promoPrice < product.regularPrice
    ? Math.round(((product.regularPrice - product.promoPrice) / product.regularPrice) * 100)
    : 0;
  const stock = stockLabel(product.stock);
  const soldOut = stock?.kind === "out";
  return (
    <Link href={`/${shopSlug}/${product.slug}`} draggable={false}
      className="block h-full bg-white rounded-md overflow-hidden text-black no-underline group shadow-sm">
      <div className="relative w-full aspect-square bg-gray-100 overflow-hidden">
        {off > 0 && !soldOut && (
          <div className="absolute top-0 left-0 z-10 text-[11px] font-bold px-2 py-1 rounded-br-md"
            style={{ backgroundColor: palette.accent, color: palette.accentText }}>
            -{off}%
          </div>
        )}
        {product.image ? (
          <Image src={product.image} alt={product.name} fill unoptimized draggable={false}
            sizes="(max-width: 640px) 40vw, (max-width: 1024px) 25vw, 17vw"
            className={`object-cover group-hover:scale-105 transition-transform duration-300 ${soldOut ? "grayscale opacity-60" : ""}`} />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400">
            <Icon icon="mdi:image-off" className="w-7 h-7" />
          </div>
        )}
        {stock && (
          <div className={`absolute bottom-0 inset-x-0 z-10 text-center text-[11px] font-semibold py-0.5 ${
            soldOut ? "bg-black/70 text-white" : "bg-white/90"}`}
            style={soldOut ? undefined : { color: palette.accent }}>
            {stock.text}
          </div>
        )}
      </div>
      {/* Room for two lines even when the name is short, so the prices line up */}
      <div className="px-2.5 pt-2 pb-1.5">
        <p title={product.name} className="min-h-9 text-[13px] leading-[18px] font-medium line-clamp-2 break-words group-hover:underline">
          {product.name}
        </p>
      </div>
      <div className="flex items-baseline gap-1.5 px-2.5 py-1.5"
        style={{ backgroundColor: palette.bg, color: palette.text }}>
        <span className="text-[13px] font-bold">{product.isVariable ? "from " : ""}{ksh(product.promoPrice)}</span>
        {off > 0 && <span className="text-[11px] line-through opacity-75">{ksh(product.regularPrice)}</span>}
      </div>
    </Link>
  );
}

interface Props {
  promotion: LivePromotion;
  shopSlug: string;
  onSelect: (slug: string) => void; // apply the promotion filter
}

export default function PromotionStrip({ promotion, shopSlug, onSelect }: Props) {
  const palette = promotionPalette(promotion);
  const isChristmas = promotion.theme === "christmas";
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: true, align: "start", duration: SLIDE_DURATION });
  const badge = upToLabel(promotion) ?? liveDiscountLabel(promotion);
  const key = closedKey(shopSlug, promotion.id);
  const closed = useSyncExternalStore(subscribeClosed, () => isClosedToday(key), () => false);

  // Always moving while on screen: one card every few seconds, looping (swipe still works)
  useEffect(() => {
    if (!emblaApi) return;
    return whileVisible(emblaApi.rootNode(), AUTOPLAY_MS, () => emblaApi.scrollNext());
  }, [emblaApi]);

  // Repeat a short list so the row always fills and loops
  const slides: LivePromotionProduct[] = [];
  while (promotion.products.length && slides.length < MIN_SLIDES) slides.push(...promotion.products);

  const apply = () => onSelect(promotion.slug);
  const close = () => {
    try {
      localStorage.setItem(key, new Date().toDateString());
    } catch { /* private mode: hides until the next event only */ }
    window.dispatchEvent(new Event(CLOSE_EVENT));
  };

  if (closed) return null;

  return (
    <section aria-label={promotion.name} className="pt-4 font-[Poppins]">
      <div className="relative overflow-hidden shadow-sm"
        style={{
          backgroundColor: palette.bg, color: palette.text,
          // Edge to edge: the gold frame is a line above and below only
          ...(isChristmas ? { boxShadow: `inset 0 2px 0 ${palette.highlight}, inset 0 -2px 0 ${palette.highlight}` } : {}),
        }}>
        {/* Christmas: candy-cane ribbon along the top */}
        {isChristmas && (
          <div aria-hidden="true" className="h-1.5"
            style={{ background: `repeating-linear-gradient(90deg, ${palette.accent} 0 14px, #FFFFFF 14px 28px)` }} />
        )}

        {/* Header: tap → filter */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3 pb-3">
          <button type="button" onClick={apply} className="flex items-center gap-2 min-w-0 text-left">
            {isChristmas && <span aria-hidden="true" className="text-xl">🎄</span>}
            <span className="text-lg md:text-xl font-semibold truncate">{promotion.name}</span>
            {badge && (
              <span className="text-xs md:text-sm font-bold px-2 py-1 rounded-sm whitespace-nowrap"
                style={{ backgroundColor: palette.accent, color: palette.accentText }}>
                {badge}
              </span>
            )}
          </button>

          <div className="flex items-center gap-3">
            <Countdown endsAt={promotion.endsAt} palette={palette} bell={isChristmas} />
            <button type="button" onClick={apply}
              className="text-sm font-semibold px-3 py-1.5 rounded-sm whitespace-nowrap"
              style={{ backgroundColor: palette.highlight, color: palette.highlightText }}>
              View all →
            </button>
            <button type="button" onClick={close} aria-label={`Hide ${promotion.name} for today`}
              className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-black/20 transition-colors">
              <Icon icon="mdi:close" className="w-5 h-5" />
            </button>
          </div>
        </div>
        {(promotion.message || promotion.description) && (
          <p className="px-4 -mt-1 pb-2 text-sm opacity-90 line-clamp-1">{promotion.message || promotion.description}</p>
        )}

        {/* Product cards, sliding */}
        <div className="px-2 sm:px-3 pb-4">
          <div className="overflow-hidden" ref={emblaRef}>
            <div className="flex">
              {slides.map((p, i) => (
                <div key={`${p.id}-${i}`}
                  className="min-w-0 flex-[0_0_50%] sm:flex-[0_0_25%] lg:flex-[0_0_20%] xl:flex-[0_0_16.666%] px-2">
                  <PromoProductCard product={p} shopSlug={shopSlug} palette={palette} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
