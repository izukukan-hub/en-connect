import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mail";
import { buildCheckinMail, type Lang, type RoomType } from "@/lib/checkin-templates";

// 毎日1回(vercel.json のcron)呼ばれ、チェックインが3日後の予約へ案内メールを送る。
// Vercel Cronは Authorization: Bearer <CRON_SECRET> を付けて呼び出す。
export const dynamic = "force-dynamic";

// クーポンアプリの公開URL（独自ドメインが使えるようになったら env で上書きする）
const COUPON_BASE_URL = process.env.COUPON_BASE_URL ?? "https://en-connect-six.vercel.app";
// クーポン内容の準備ができるまでは、メールにクーポンURLを載せない（"true" でON）
const COUPON_MAIL_ENABLED = process.env.COUPON_MAIL_ENABLED === "true";

const DAY = 24 * 60 * 60 * 1000;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  // 日本時間の「今日」の0時 → 3日後の0時
  const jstToday = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const target = new Date(new Date(`${jstToday}T00:00:00+09:00`).getTime() + 3 * DAY);

  const list = await prisma.reservation.findMany({
    where: { checkIn: target, checkInSentAt: null },
  });

  const results: { bookingId: string; ok: boolean; error?: string }[] = [];
  for (const r of list) {
    try {
      // メールアドレスが無い予約（Apps Script取り込み分）は、このメールでは送れない。
      // 案内はGAS側のリマインド（スタッフ経由でOTAメッセージへ）で届いている想定なのでスキップする。
      if (!r.guestEmail) {
        await prisma.reservation.update({
          where: { id: r.id },
          data: { checkInSentAt: new Date(), lastError: "guestEmail未設定のためスキップ（OTA経由はGAS側で案内済み）" },
        });
        results.push({ bookingId: r.bookingId, ok: true });
        continue;
      }

      // クーポンアプリ用のGuestをまだ発行していなければ、ここで発行する（ONの間だけ）
      let couponUrl: string | undefined;
      if (COUPON_MAIL_ENABLED) {
        let guestId = r.guestId;
        if (!guestId) {
          const guest = await prisma.guest.create({
            data: { name: r.guestName, checkIn: r.checkIn, checkOut: r.checkOut, lang: r.lang },
          });
          guestId = guest.id;
          await prisma.reservation.update({ where: { id: r.id }, data: { guestId } });
        }
        const guest = await prisma.guest.findUniqueOrThrow({ where: { id: guestId } });
        couponUrl = `${COUPON_BASE_URL}/c/${guest.token}`;
      }

      const mail = buildCheckinMail({
        roomType: r.roomType as RoomType,
        lang: r.lang as Lang,
        guestName: r.guestName,
        checkIn: r.checkIn.toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }),
        couponUrl,
      });
      await sendMail({ to: r.guestEmail, ...mail });
      await prisma.reservation.update({
        where: { id: r.id },
        data: { checkInSentAt: new Date(), lastError: null },
      });
      results.push({ bookingId: r.bookingId, ok: true });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      await prisma.reservation.update({ where: { id: r.id }, data: { lastError: error } });
      results.push({ bookingId: r.bookingId, ok: false, error });
    }
  }
  return Response.json({ target, count: list.length, results });
}
