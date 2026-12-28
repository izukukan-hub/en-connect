// チェックイン前（現在は3日前）に送る案内メールの文面。
// 部屋タイプ（FEMALE=女性用2F / MIXED=男女共用3F）× 言語（ja / en）で切り替える。
// ※ 文面・暗証番号は、Booking.comに作成済みの定型文に合わせて確認・修正すること。
//   2F（女性用）の暗証番号は 0678（環境変数 DOOR_CODE_2F で上書き可）。

export type RoomType = "FEMALE" | "MIXED";
export type Lang = "ja" | "en";

const ENTRANCE = process.env.DOOR_CODE_ENTRANCE ?? "0789";
const CODE_3F = process.env.DOOR_CODE_3F ?? "0789";
const CODE_2F = process.env.DOOR_CODE_2F ?? "0678";
const WHATSAPP = process.env.WHATSAPP_NUMBER ?? "+81557557869";

export function buildCheckinMail(p: {
  roomType: RoomType;
  lang: Lang;
  guestName: string | null;
  checkIn: string; // 表示用の日付 例: 2026-12-21
  couponUrl?: string; // 周辺店舗クーポンアプリの、このお客様専用URL
}): { subject: string; text: string } {
  const floorCode = p.roomType === "FEMALE" ? CODE_2F : CODE_3F;
  const floor = p.roomType === "FEMALE" ? "2F" : "3F";
  if (p.roomType === "FEMALE" && !CODE_2F) {
    throw new Error("DOOR_CODE_2F が未設定です");
  }

  if (p.lang === "ja") {
    return {
      subject: `【En-Connect】チェックインのご案内(${p.checkIn})`,
      text: `${p.guestName ?? "お客様"} 様

ご宿泊(${p.checkIn})まであと3日となりました。チェックインのご案内です。
チェックインは 15:00〜21:00、チェックアウトは 10:00 までです。

■ 暗証番号
・玄関(entrance): ${ENTRANCE}
・${floor}のお部屋: ${floorCode}

■ 鍵の開け方(KEYLEX 500)
1. Cボタンを押します。
2. 暗証番号を入力します。
3. 鍵のつまみを右いっぱいに回します。
4. ドアノブを回して開けます。

■ 住所
〒414-0002 静岡県伊東市湯川1-1-1(伊東駅から徒歩5分)
${p.couponUrl ? `\n■ 周辺店舗のクーポン\n滞在中に使える、伊東の周辺店舗のクーポンはこちらです。\n${p.couponUrl}\n` : ""}
ご不明な点がありましたら、このメールにご返信ください。

En-Connect`,
    };
  }
  return {
    subject: `[En-Connect] Check-in information (${p.checkIn})`,
    text: `Dear ${p.guestName ?? "Guest"},

Your stay (${p.checkIn}) is only 3 days away. Here is your check-in information.
Check-in: 15:00-21:00 / Check-out: by 10:00.

■ Door codes
- Entrance: ${ENTRANCE}
- ${floor} room: ${floorCode}

■ How to unlock (KEYLEX 500)
1. Press the "C" button.
2. Enter the code.
3. Turn the lock knob all the way to the right.
4. Turn the door knob to open the door.

■ Address
1-1-1 Yukawa, Ito, Shizuoka 414-0002 (5-minute walk from Ito Station)
${p.couponUrl ? `\n■ Local coupons\nHere are coupons for shops around Ito you can use during your stay.\n${p.couponUrl}\n` : ""}
If you have any questions, please reply to this email.${WHATSAPP ? `\nWhatsApp: ${WHATSAPP}` : ""}

En-Connect`,
  };
}
