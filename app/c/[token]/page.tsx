import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveStores, type Store, type Lang } from "@/lib/notion";
import { StoreCard } from "./store-card";

export const dynamic = "force-dynamic";

const TEXT = {
  ja: {
    titleSuffix: "限定クーポン",
    defaultGuest: "ご宿泊のお客様",
    subtitle: "伊東エリアの提携店舗でご利用いただけます。",
    loadError: "店舗情報の取得に失敗しました。時間をおいて再度お試しください。",
    empty: "現在ご利用いただけるクーポンはありません。",
  },
  en: {
    titleSuffix: "'s exclusive coupons",
    defaultGuest: "Dear guest",
    subtitle: "Available at partner shops in the Ito area.",
    loadError: "Failed to load store information. Please try again later.",
    empty: "No coupons are available right now.",
  },
} satisfies Record<Lang, Record<string, string>>;

export default async function GuestCouponPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const guest = await prisma.guest.findUnique({
    where: { token },
    include: { redemptions: true },
  });
  if (!guest) notFound();

  const lang: Lang = guest.lang === "en" ? "en" : "ja";
  const t = TEXT[lang];

  let stores: Store[] = [];
  let loadError = false;
  try {
    stores = await getActiveStores(lang);
  } catch {
    loadError = true;
  }

  const usedStoreIds = new Set(guest.redemptions.map((r) => r.storeId));

  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="mb-1 text-xl font-semibold">
        {lang === "en"
          ? `${guest.name ?? t.defaultGuest}${t.titleSuffix}`
          : `${guest.name ? `${guest.name}様` : t.defaultGuest}${t.titleSuffix}`}
      </h1>
      <p className="mb-8 text-sm text-gray-500">{t.subtitle}</p>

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
    </div>
  );
}
