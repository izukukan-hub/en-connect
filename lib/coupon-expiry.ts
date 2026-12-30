const DAY = 24 * 60 * 60 * 1000;

export type CouponExpiryInfo =
  | { hasExpiry: false }
  | { hasExpiry: true; expired: boolean; lastValidDate: Date };

/** クーポンはチェックインの翌日まで有効（チェックインの2日後の0時以降は無効） */
export function couponExpiryInfo(checkIn: Date | null, now: Date = new Date()): CouponExpiryInfo {
  if (!checkIn) return { hasExpiry: false };
  const lastValidDate = new Date(checkIn.getTime() + DAY);
  const cutoff = new Date(checkIn.getTime() + 2 * DAY);
  return { hasExpiry: true, expired: now.getTime() >= cutoff.getTime(), lastValidDate };
}
