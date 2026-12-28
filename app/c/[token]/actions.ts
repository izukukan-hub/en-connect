"use server";

import { prisma } from "@/lib/prisma";
import { couponExpiryInfo } from "@/lib/coupon-expiry";

export async function redeemStore(
  guestId: string,
  storeId: string,
  storeName: string,
): Promise<{ ok: boolean }> {
  const guest = await prisma.guest.findUnique({ where: { id: guestId } });
  if (!guest) return { ok: false };

  const expiry = couponExpiryInfo(guest.checkOut);
  if (expiry.hasExpiry && expiry.expired) return { ok: false };

  await prisma.redemption.upsert({
    where: { guestId_storeId: { guestId, storeId } },
    update: {},
    create: { guestId, storeId, storeName },
  });
  return { ok: true };
}
