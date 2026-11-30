/**
 * 未返信メールアラート
 *
 * info@ennokama.com 宛のメールが res.enkama@gmail.com に転送されている前提で、
 * 「最後のメッセージが相手からで、そこから一定時間返信していないスレッド」を
 * 検出し、res.enkama@gmail.com のGmailから info@ennokama.com 宛にまとめて通知する。
 * （アラート自体は自分側アドレスからの送信なので、未返信としては検出されない）
 *
 * セットアップ手順は README.md を参照。
 */

const CONFIG = {
  // 通知の宛先（Gmail(res.enkama@gmail.com)から送信される。転送設定により結局res.enkamaにも届く）
  ALERT_TO: 'info@ennokama.com',
  // 監視対象（転送元の宛先アドレス）
  WATCH_ADDRESS: 'info@ennokama.com',
  // 自分側として扱うアドレス（これらからの送信は「返信済み」とみなす）
  OWN_ADDRESSES: ['info@ennokama.com', 'res.enkama@gmail.com'],
  // このドメインからの送信もすべて自分側（スタッフ個人アドレスでの返信など）
  OWN_DOMAINS: ['ennokama.com'],
  // 未返信とみなすまでの時間（時間）
  THRESHOLD_HOURS: 24,
  // これより古いスレッドは対象外（日）
  LOOKBACK_DAYS: 14,
  // 返信不要のスレッドに付けるラベル（付いていたら監視対象外）
  IGNORE_LABEL: '返信不要',
  // 毎日通知する時刻（時, 0-23）
  TRIGGER_HOUR: 9,
};

/** 最初に1回だけ手動実行する。毎日のトリガーを作成する。 */
function setup() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'checkUnreplied')
    .forEach((t) => ScriptApp.deleteTrigger(t));

  ScriptApp.newTrigger('checkUnreplied')
    .timeBased()
    .everyDays(1)
    .atHour(CONFIG.TRIGGER_HOUR)
    .create();

  if (!GmailApp.getUserLabelByName(CONFIG.IGNORE_LABEL)) {
    GmailApp.createLabel(CONFIG.IGNORE_LABEL);
  }
}

/** トリガーから呼ばれるメイン処理。 */
function checkUnreplied() {
  const own = new Set(
    CONFIG.OWN_ADDRESSES.concat(GmailApp.getAliases(), Session.getEffectiveUser().getEmail())
      .map((a) => a.toLowerCase())
  );
  const thresholdMs = CONFIG.THRESHOLD_HOURS * 60 * 60 * 1000;
  const now = Date.now();

  const query = [
    `to:${CONFIG.WATCH_ADDRESS}`,
    `newer_than:${CONFIG.LOOKBACK_DAYS}d`,
    'in:inbox',
    '-category:promotions',
    '-category:social',
    '-category:forums',
    `-label:${CONFIG.IGNORE_LABEL}`,
    '-in:spam',
    '-in:trash',
  ].join(' ');

  const unreplied = [];
  // 検索結果は最大500スレッドで十分
  const threads = GmailApp.search(query, 0, 500);

  for (const thread of threads) {
    const messages = thread.getMessages();
    const last = messages[messages.length - 1];
    const from = extractAddress(last.getFrom());

    // 最後のメッセージが自分側 = 返信済み
    if (own.has(from) || CONFIG.OWN_DOMAINS.some((d) => from.endsWith('@' + d))) {
      // 返信済みのスレッドはGmail上も既読にする
      if (thread.isUnread()) thread.markRead();
      continue;
    }
    // 自動送信（noreply等）は対象外
    if (/^(no-?reply|do-?not-?reply|mailer-daemon)@/i.test(from)) continue;

    const elapsed = now - last.getDate().getTime();
    if (elapsed < thresholdMs) continue;

    unreplied.push({
      subject: thread.getFirstMessageSubject() || '(件名なし)',
      from: last.getFrom(),
      date: last.getDate(),
      hours: Math.floor(elapsed / (60 * 60 * 1000)),
      url: thread.getPermalink(),
    });
  }

  if (unreplied.length === 0) return;

  unreplied.sort((a, b) => a.date - b.date); // 古い順
  sendAlert(unreplied);
}

function sendAlert(items) {
  const tz = Session.getScriptTimeZone();
  const lines = items.map((it) => {
    const when = Utilities.formatDate(it.date, tz, 'M/d HH:mm');
    const age = it.hours >= 48 ? `${Math.floor(it.hours / 24)}日経過` : `${it.hours}時間経過`;
    return `■ ${it.subject}\n  差出人: ${it.from}\n  受信: ${when}（${age}）\n  ${it.url}`;
  });

  const body = [
    `${CONFIG.WATCH_ADDRESS} 宛のメールで、${CONFIG.THRESHOLD_HOURS}時間以上返信していないものが ${items.length} 件あります。`,
    '',
    lines.join('\n\n'),
    '',
    `返信不要のスレッドには「${CONFIG.IGNORE_LABEL}」ラベルを付けると、以後通知されません。`,
  ].join('\n');

  GmailApp.sendEmail(CONFIG.ALERT_TO, `【未返信 ${items.length}件】お問い合わせメールの返信確認`, body, {
    name: '未返信アラート',
  });
}

/** "名前 <a@b.com>" から小文字のアドレスだけを取り出す。 */
function extractAddress(fromHeader) {
  const m = fromHeader.match(/<([^>]+)>/);
  return (m ? m[1] : fromHeader).trim().toLowerCase();
}
