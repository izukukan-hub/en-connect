const DAY = 24 * 60 * 60 * 1000;

export type CouponExpiryInfo =
  | { hasExpiry: false }
  | { hasExpiry: true; expired: boolean; lastValidDate: Date };

/** クーポンはチェックアウトの翌日まで有効（チェックアウトの2日後の0時以降は無効） */
export function couponExpiryInfo(checkOut: Date | null, now: Date = new Date()): CouponExpiryInfo {
  if (!checkOut) return { hasExpiry: false };
  const lastValidDate = new Date(checkOut.getTime() + DAY);
  const cutoff = new Date(checkOut.getTime() + 2 * DAY);
  return { hasExpiry: true, expired: now.getTime() >= cutoff.getTime(), lastValidDate };
}
