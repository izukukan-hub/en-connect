import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getActiveStores, type Store, type Lang } from "@/lib/notion";
import { couponExpiryInfo } from "@/lib/coupon-expiry";
import { StoreCard } from "./store-card";

export const dynamic = "force-dynamic";

const TEXT = {
  ja: {
    titleSuffix: "限定クーポン",
    defaultGuest: "ご宿泊のお客様",
    subtitle: "伊東のゲストハウス En-Connect にご宿泊のお客様向け、周辺提携店舗のクーポンです。",
    loadError: "店舗情報の取得に失敗しました。時間をおいて再度お試しください。",
    empty: "現在ご利用いただけるクーポンはありません。",
    validUntil: (date: string) => `有効期限: ${date}まで`,
    expired: "このクーポンの有効期限は終了しました。",
  },
  en: {
    titleSuffix: "'s exclusive coupons",
    defaultGuest: "Dear guest",
    subtitle: "For guests staying at En-Connect guesthouse in Ito, usable at partner shops nearby.",
    loadError: "Failed to load store information. Please try again later.",
    empty: "No coupons are available right now.",
    validUntil: (date: string) => `Valid until ${date}`,
    expired: "This coupon has expired.",
  },
} satisfies Record<
  Lang,
  { titleSuffix: string; defaultGuest: string; subtitle: string; loadError: string; empty: string; validUntil: (date: string) => string; expired: string }
>;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "En-Connect 限定クーポン",
    description: TEXT.ja.subtitle,
    openGraph: {
      title: "En-Connect 限定クーポン",
      description: TEXT.ja.subtitle,
      images: ["/logo-enconnect.png"],
    },
  };
}

function formatLastValidDate(date: Date, lang: Lang): string {
  return date.toLocaleDateString(lang === "en" ? "en-US" : "ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function LangSwitcher({ token, lang }: { token: string; lang: Lang }) {
  return (
    <div className="mb-4 flex gap-3 text-sm">
      <Link
        href={`/c/${token}?lang=ja`}
        className={lang === "ja" ? "font-semibold underline" : "text-gray-400"}
      >
        日本語
      </Link>
      <Link
        href={`/c/${token}?lang=en`}
        className={lang === "en" ? "font-semibold underline" : "text-gray-400"}
      >
        English
      </Link>
    </div>
  );
}

export default async function GuestCouponPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang: langParam } = await searchParams;
  const guest = await prisma.guest.findUnique({
    where: { token },
    include: { redemptions: true },
  });
  if (!guest) notFound();

  const lang: Lang = langParam === "ja" || langParam === "en" ? langParam : guest.lang === "en" ? "en" : "ja";
  const t = TEXT[lang];
  const expiry = couponExpiryInfo(guest.checkOut);

  let stores: Store[] = [];
  let loadError = false;
  if (!expiry.hasExpiry || !expiry.expired) {
    try {
      stores = await getActiveStores(lang);
    } catch {
      loadError = true;
    }
  }

  const usedStoreIds = new Set(guest.redemptions.map((r) => r.storeId));

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <Image
        src="/logo-enconnect.png"
        alt="En-Connect"
        width={434}
        height={342}
        className="mb-4 h-14 w-auto"
        priority
      />
      <LangSwitcher token={token} lang={lang} />
      <h1 className="mb-1 text-xl font-semibold">
        {lang === "en"
          ? `${guest.name ?? t.defaultGuest}${t.titleSuffix}`
          : `${guest.name ? `${guest.name}様` : t.defaultGuest}${t.titleSuffix}`}
      </h1>
      <p className="text-sm text-gray-500">{t.subtitle}</p>
      {expiry.hasExpiry && (
        <p className="mb-8 text-sm text-gray-500">
          {t.validUntil(formatLastValidDate(expiry.lastValidDate, lang))}
        </p>
      )}
      {!expiry.hasExpiry && <div className="mb-8" />}

      {expiry.hasExpiry && expiry.expired ? (
        <p className="text-gray-400">{t.expired}</p>
      ) : (
        <>
          {loadError && <p className="text-sm text-red-500">{t.loadError}</p>}

          <div className="flex flex-col gap-4">
            {stores.map((store) => (
              <StoreCard
                key={store.id}
                store={store}
                guestId={guest.id}
                lang={lang}
                initiallyUsed={usedStoreIds.has(store.id)}
              />
            ))}
            {!loadError && stores.length === 0 && <p className="text-gray-400">{t.empty}</p>}
          </div>
        </>
      )}
    </div>
  );
}
