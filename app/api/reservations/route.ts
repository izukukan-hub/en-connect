import { prisma } from "@/lib/prisma";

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
    typeof b.guestEmail !== "string" ||
    !["FEMALE", "MIXED"].includes(b.roomType) ||
    !["ja", "en"].includes(b.lang) ||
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
    lang: b.lang,
    guestEmail: b.guestEmail,
    checkIn,
    checkOut,
  };
  // 変更・再送でも同じ予約番号なら上書きする（送信済みの記録は残す）
  await prisma.reservation.upsert({
    where: { bookingId: b.bookingId },
    create: { bookingId: b.bookingId, ...data },
    update: data,
  });
  return Response.json({ ok: true });
}
