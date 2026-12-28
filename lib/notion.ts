import { Client } from "@notionhq/client";
import type {
  PageObjectResponse,
  QueryDataSourceParameters,
} from "@notionhq/client/build/src/api-endpoints";
import { unstable_cache } from "next/cache";

export type Lang = "ja" | "en";

export type Store = {
  id: string;
  name: string;
  description: string;
  address: string;
  couponLabel: string; // 「20%OFF」「500円引き」などの短いバッジ表示用テキスト（自動生成）
  couponNote: string; // 条件・補足などの自由記述（Notionの「クーポン内容」）
  imageUrl: string | null;
  hours: string; // 営業時間
  holiday: string; // 定休日
};

function getClient() {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error("NOTION_TOKEN is not set");
  return new Client({ auth: token });
}

function plainText(prop: PageObjectResponse["properties"][string] | undefined): string {
  if (!prop) return "";
  if (prop.type === "title") return prop.title.map((t) => t.plain_text).join("");
  if (prop.type === "rich_text") return prop.rich_text.map((t) => t.plain_text).join("");
  return "";
}

/** 英語プロパティがあればそれを、無ければ日本語プロパティ（複数候補）を順に使う */
function localizedText(
  props: PageObjectResponse["properties"],
  lang: Lang,
  enKey: string,
  jaKeys: string[],
): string {
  if (lang === "en") {
    const en = plainText(props[enKey]);
    if (en) return en;
  }
  for (const key of jaKeys) {
    const v = plainText(props[key]);
    if (v) return v;
  }
  return "";
}

function selectName(prop: PageObjectResponse["properties"][string] | undefined): string | null {
  if (!prop || prop.type !== "select") return null;
  return prop.select?.name ?? null;
}

function numberValue(prop: PageObjectResponse["properties"][string] | undefined): number | null {
  if (!prop || prop.type !== "number") return null;
  return prop.number;
}

function checkboxValue(prop: PageObjectResponse["properties"][string] | undefined): boolean {
  if (!prop || prop.type !== "checkbox") return false;
  return prop.checkbox;
}

/** 割引タイプ・割引額・割引率・対象商品から、バッジ表示用の短い文言を組み立てる */
function buildCouponLabel(props: PageObjectResponse["properties"], lang: Lang): string {
  const type = selectName(props["割引タイプ"]);
  const amount = numberValue(props["割引額（円）"]);
  const percent = numberValue(props["割引率（％）"]);
  const targetItem = localizedText(props, lang, "対象商品(EN)", ["対象商品"]);

  if (lang === "en") {
    if (type === "定額" && amount != null) {
      return `¥${amount} off${targetItem ? ` (${targetItem})` : ""}`;
    }
    if (type === "定率" && percent != null) {
      return `${percent}% off${targetItem ? ` (${targetItem})` : ""}`;
    }
    if (type === "無料") {
      return targetItem ? `${targetItem} free` : "Free";
    }
    return "";
  }

  if (type === "定額" && amount != null) {
    return `${amount}円引き${targetItem ? `（${targetItem}）` : ""}`;
  }
  if (type === "定率" && percent != null) {
    return `${percent}%OFF${targetItem ? `（${targetItem}）` : ""}`;
  }
  if (type === "無料") {
    return targetItem ? `${targetItem}無料` : "無料";
  }
  return "";
}

function firstImageUrl(prop: PageObjectResponse["properties"][string] | undefined): string | null {
  if (!prop || prop.type !== "files" || prop.files.length === 0) return null;
  const file = prop.files[0];
  if (file.type === "external") return file.external.url;
  if (file.type === "file") return file.file.url;
  return null;
}

function pageCoverUrl(page: PageObjectResponse): string | null {
  const cover = page.cover;
  if (!cover) return null;
  if (cover.type === "external") return cover.external.url;
  if (cover.type === "file") return cover.file.url;
  return null;
}

function toStore(page: PageObjectResponse, lang: Lang): Store {
  const props = page.properties;
  return {
    id: page.id,
    name: localizedText(props, lang, "名前(EN)", ["Name", "名前"]),
    description: localizedText(props, lang, "概要(EN)", ["Description", "説明", "概要"]),
    address: localizedText(props, lang, "住所EN", ["Address", "住所"]),
    couponLabel: buildCouponLabel(props, lang),
    couponNote: localizedText(props, lang, "クーポン内容(EN)", ["Coupon", "クーポン内容"]),
    imageUrl: firstImageUrl(props["Image"] ?? props["画像"]) ?? pageCoverUrl(page),
    hours: localizedText(props, lang, "hours_en", ["営業時間要約", "営業時間"]),
    holiday: localizedText(props, lang, "holiday_en", ["定休日"]),
  };
}

/** Notion「Stores」データベースの最初のデータソースIDを取得する */
async function getStoresDataSourceId(notion: Client, databaseId: string): Promise<string> {
  const database = await notion.databases.retrieve({ database_id: databaseId });
  const dataSourceId = "data_sources" in database ? database.data_sources[0]?.id : undefined;
  if (!dataSourceId) throw new Error("No data source found on the Stores database");
  return dataSourceId;
}

/** Notion「Stores」データベースから、公開中（Active）の店舗一覧を取得する（60秒キャッシュ、言語ごとに別キャッシュ） */
export const getActiveStores = unstable_cache(
  fetchActiveStores,
  ["active-stores"],
  { revalidate: 60 },
);

async function fetchActiveStores(lang: Lang = "ja"): Promise<Store[]> {
  const databaseId = process.env.NOTION_STORES_DATABASE_ID;
  if (!databaseId) throw new Error("NOTION_STORES_DATABASE_ID is not set");

  const notion = getClient();
  const filterProperty = process.env.NOTION_STORES_ACTIVE_PROPERTY ?? "クーポン対象";
  const dataSourceId = await getStoresDataSourceId(notion, databaseId);

  const query: QueryDataSourceParameters = {
    data_source_id: dataSourceId,
    filter: {
      property: filterProperty,
      checkbox: { equals: true },
    },
  };

  const results: PageObjectResponse[] = [];
  let cursor: string | undefined;
  do {
    const response = await notion.dataSources.query({ ...query, start_cursor: cursor });
    results.push(...(response.results as PageObjectResponse[]));
    cursor = response.has_more ? (response.next_cursor ?? undefined) : undefined;
  } while (cursor);

  // 自社（En-Connect自身）の店舗を上位に表示する
  results.sort((a, b) => Number(checkboxValue(b.properties["自社"])) - Number(checkboxValue(a.properties["自社"])));

  return results.map((page) => toStore(page, lang));
}
