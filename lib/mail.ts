import nodemailer from "nodemailer";

// ロリポップのSMTPから reservation@en-connect.jp の名前で送る。
// 接続情報は環境変数で設定する（.env.example 参照）。
function transporter() {
  const port = Number(process.env.SMTP_PORT ?? 465);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

export async function sendMail(opts: { to: string; subject: string; text: string }) {
  const from = process.env.MAIL_FROM ?? process.env.SMTP_USER!;
  await transporter().sendMail({
    from: `En-Connect <${from}>`,
    to: opts.to,
    // 返信は普段のBooking.com対応窓口に届くようにする
    replyTo: process.env.MAIL_REPLY_TO ?? from,
    subject: opts.subject,
    text: opts.text,
  });
}
