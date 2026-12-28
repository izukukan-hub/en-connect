"use client";

import { useState, useTransition } from "react";
import type { Store, Lang } from "@/lib/notion";
import { redeemStore } from "./actions";

const TEXT: Record<
  Lang,
  {
    confirm: (name: string) => string;
    used: string;
    pending: string;
    redeem: string;
    expiredAlert: string;
    hours: string;
    holiday: string;
  }
> = {
  ja: {
    confirm: (name) =>
      `【店舗スタッフの方へ】\n「${name}」のクーポンを使用済みにします。よろしいですか？`,
    used: "使用済み",
    pending: "処理中...",
    redeem: "来店済みにする（店舗スタッフ操作）",
    expiredAlert: "このクーポンの有効期限は終了しています。",
    hours: "営業時間",
    holiday: "定休日",
  },
  en: {
    confirm: (name) => `[For store staff] Mark the coupon for "${name}" as used?`,
    used: "Used",
    pending: "Processing...",
    redeem: "Mark as visited (store staff only)",
    expiredAlert: "This coupon has expired.",
    hours: "Hours",
    holiday: "Closed",
  },
};

export function StoreCard({
  store,
  guestId,
  lang,
  initiallyUsed,
}: {
  store: Store;
  guestId: string;
  lang: Lang;
  initiallyUsed: boolean;
}) {
  const [used, setUsed] = useState(initiallyUsed);
  const [isPending, startTransition] = useTransition();
  const t = TEXT[lang];

  function handleRedeem() {
    const ok = window.confirm(t.confirm(store.name));
    if (!ok) return;

    startTransition(async () => {
      const result = await redeemStore(guestId, store.id, store.name);
      if (result.ok) {
        setUsed(true);
      } else {
        window.alert(t.expiredAlert);
      }
    });
  }

  return (
    <div className="flex gap-4 rounded-lg border p-4">
      {store.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={store.imageUrl}
          alt={store.name}
          className="h-20 w-20 shrink-0 rounded object-cover"
        />
      )}
      <div className="flex flex-1 flex-col gap-1">
        <h2 className="font-semibold">{store.name}</h2>
        {store.address && <p className="text-xs text-gray-500">{store.address}</p>}
        {store.description && <p className="text-sm text-gray-700">{store.description}</p>}
        {(store.hours || store.holiday) && (
          <p className="text-xs text-gray-500">
            {store.hours && `${t.hours}: ${store.hours}`}
            {store.hours && store.holiday && "　"}
            {store.holiday && `${t.holiday}: ${store.holiday}`}
          </p>
        )}
        {store.couponLabel && (
          <span className="mt-1 inline-block w-fit rounded bg-rose-600 px-2 py-0.5 text-sm font-bold text-white">
            {store.couponLabel}
          </span>
        )}
        {store.couponNote && <p className="text-sm text-gray-700">{store.couponNote}</p>}
        <div className="mt-2">
          {used ? (
            <span className="inline-block rounded bg-gray-200 px-3 py-1 text-sm text-gray-500">
              {t.used}
            </span>
          ) : (
            <button
              type="button"
              onClick={handleRedeem}
              disabled={isPending}
              className="rounded bg-black px-3 py-1 text-sm text-white disabled:opacity-50"
            >
              {isPending ? t.pending : t.redeem}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
