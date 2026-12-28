import { prisma } from "@/lib/prisma";

// クーポンアプリの公開URL（独自ドメインが使えるようになったら env で上書きする）
const COUPON_BASE_URL = process.env.COUPON_BASE_URL ?? "https://en-connect-six.vercel.app";
// クーポン内容の準備ができるまでは、クーポンURLを発行しない（"true" でON）
const COUPON_MAIL_ENABLED = process.env.COUPON_MAIL_ENABLED === "true";

// Google Apps Script がBooking.comの予約確認メールを解析して送ってくる窓口。
// ヘッダー Authorization: Bearer <INGEST_SECRET> が必要。
export async function POST(request: Request) {
  const secret = process.env.INGEST_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const b = await request.json().catch(() => null);
  if (
    !b ||
    typeof b.bookingId !== "string" ||
    !["FEMALE", "MIXED"].includes(b.roomType) ||
    (b.lang != null && !["ja", "en"].includes(b.lang)) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(b.checkIn ?? "") ||
    (b.checkOut != null && !/^\d{4}-\d{2}-\d{2}$/.test(b.checkOut))
  ) {
    return new Response("Bad Request", { status: 400 });
  }

  // 日本時間のその日の0時として保存する
  const checkIn = new Date(`${b.checkIn}T00:00:00+09:00`);
  const checkOut = b.checkOut ? new Date(`${b.checkOut}T00:00:00+09:00`) : null;
  const data = {
    guestName: typeof b.guestName === "string" ? b.guestName : null,
    roomType: b.roomType,
    lang: b.lang === "en" ? "en" : "ja",
    guestEmail: typeof b.guestEmail === "string" ? b.guestEmail : null,
    checkIn,
    checkOut,
  };
  // 変更・再送でも同じ予約番号なら上書きする（送信済みの記録は残す）
  const reservation = await prisma.reservation.upsert({
    where: { bookingId: b.bookingId },
    create: { bookingId: b.bookingId, ...data },
    update: data,
  });

  // クーポン内容の準備ができて taku さんがOKするまでは、URLを発行しない
  if (!COUPON_MAIL_ENABLED) {
    return Response.json({ ok: true });
  }

  let guestId = reservation.guestId;
  if (!guestId) {
    const guest = await prisma.guest.create({
      data: {
        name: reservation.guestName,
        checkIn: reservation.checkIn,
        checkOut: reservation.checkOut,
        lang: reservation.lang,
      },
    });
    guestId = guest.id;
    await prisma.reservation.update({ where: { id: reservation.id }, data: { guestId } });
  }
  const guest = await prisma.guest.findUniqueOrThrow({ where: { id: guestId } });
  return Response.json({ ok: true, couponUrl: `${COUPON_BASE_URL}/c/${guest.token}` });
}
