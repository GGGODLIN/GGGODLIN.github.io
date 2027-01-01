// 把 daily-topic-radar 的日報複製進 public/daily/，並產出列表頁讀的 index.json。
// DIGEST_SOURCE 指向含 digest-*.html 的 reports 目錄；CI 由 deploy.yml checkout，本機自行指定。
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  FIRST_STREET_DATE,
  extractDigestMeta,
  injectDailyNav,
  publicDigestDate,
  redactDigestHtml,
  type DigestMeta,
} from "../src/data/daily-digest.ts";

const outDir = join(process.cwd(), "public", "daily");
const source = process.env.DIGEST_SOURCE;

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

if (!source || !existsSync(source)) {
  // CI 拿不到來源時要擋下，不然會默默部署一個空列表
  if (process.env.DIGEST_REQUIRED === "1") {
    console.error(JSON.stringify({ error: "DIGEST_SOURCE missing", source: source ?? null }));
    process.exit(1);
  }
  writeFileSync(join(outDir, "index.json"), "[]\n");
  console.warn(JSON.stringify({ skipped: true, reason: "DIGEST_SOURCE not set or missing" }));
  process.exit(0);
}

const dates = readdirSync(source)
  .map(publicDigestDate)
  .filter((date): date is string => date !== null)
  .sort();

interface Street {
  transform: (html: string, options: { outDir: string; fileName: string }) => string;
  compare: (before: string, after: string) => { problems: string[] };
}

async function loadStreet(): Promise<Street | null> {
  const tool = join(source!, "..", "tools", "digest-street");
  try {
    const [{ transform }, { compare }] = await Promise.all(
      ["transform.mjs", "lib/compare.mjs"].map((file) => import(pathToFileURL(resolve(tool, file)).href)),
    );
    return { transform, compare };
  } catch (error) {
    console.warn(JSON.stringify({ street: "unavailable", reason: String(error) }));
    return null;
  }
}

const street = dates.some((date) => date >= FIRST_STREET_DATE) ? await loadStreet() : null;

// 街道版少了字、連結，或轉換出錯時，那一期照舊用原版面，不擋部署。
function readerPage(html: string, date: string): string {
  if (!street || date < FIRST_STREET_DATE) return html;
  try {
    const page = street.transform(html, { outDir, fileName: `digest-${date}.html` });
    const { problems } = street.compare(html, page);
    if (problems.length > 0) throw new Error(problems.slice(0, 3).join("；"));
    return page;
  } catch (error) {
    console.warn(JSON.stringify({ street: "fallback", date, reason: String(error) }));
    return html;
  }
}

const index: DigestMeta[] = dates.map((date, i) => {
  const html = redactDigestHtml(readFileSync(join(source, `digest-${date}.html`), "utf8"));
  const page = injectDailyNav(readerPage(html, date), { prev: dates[i - 1] ?? null, next: dates[i + 1] ?? null });
  writeFileSync(join(outDir, `digest-${date}.html`), page);
  return extractDigestMeta(html, date);
});

index.reverse();
writeFileSync(join(outDir, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
console.log(JSON.stringify({ published: index.length, latest: index[0]?.date ?? null }));
