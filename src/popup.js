// popup.js — v0.6.0
//
// シンプル構成:
// - ボタン押す → アクティブタブで executeScript({ func: injectedScrapePage })
// - 結果の Markdown をクリップボードへ
// - プレビュー表示 + 再コピーボタン
//
// v0.6.0: 詳細ページの innerText を Markdown らしく整形する formatter を追加
//   - 案件番号 / 単価 / 企業名 / 作業場所 / 契約形態 をバレットに
//   - 作業内容 / 要求スキル / 開発環境 / 案件特徴 / 精算・お支払い / その他募集要項 を ### 見出しに
//   - 開発環境内の DB / クラウド / フレームワーク / その他ツールをサブバレットに
//   - 必須 / 歓迎を太字に
//   - レバテック側の定型注意書きを削除

const $ = (sel) => document.querySelector(sel);

const extractBtn = $("#extract-btn");
const statusEl = $("#status");
const resultSection = $("#result-section");
const resultView = $("#result-view");
const resultMode = $("#result-mode");
const copyAgainBtn = $("#copy-again");

let lastMarkdown = "";

function setStatus(text, isError = false) {
  statusEl.textContent = text || "";
  statusEl.classList.toggle("error", isError);
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    setStatus(`クリップボードへの書き込みに失敗: ${e.message}`, true);
    return false;
  }
}

// ============================================================
// 注入される関数 (executeScript 経由でアクティブタブで実行される)
// closure 外を参照しちゃダメなので helper も全部この中に書く
// ============================================================
function injectedScrapePage() {
  function textOf(el) {
    return el ? (el.innerText || el.textContent || "").trim() : "";
  }
  function selectIn(root, suffix) {
    return root.querySelector(`[class*="__${suffix}"]`);
  }

  const cardEls = Array.from(
    document.querySelectorAll("article[class*='recommendationCard']"),
  );

  // ── リストページ: タイトル一覧だけ作る ───────────────────────
  if (cardEls.length > 0) {
    const cards = cardEls.map((article, idx) => {
      const titleEl = article.querySelector(
        "h3[class*='__title'], [class*='__title']:not([class*='titleBlock'])",
      );
      const linkEl = article.querySelector("a[class*='__stretchedLink']");
      const title = textOf(titleEl) || textOf(linkEl);
      const url = linkEl
        ? new URL(linkEl.getAttribute("href"), location.href).href
        : "";
      const status = textOf(selectIn(article, "status"));
      const priceValue = textOf(selectIn(article, "priceValue"));
      const priceUnit = textOf(selectIn(article, "priceUnit"));
      const price = (priceValue + " " + priceUnit).trim();
      const location_ = textOf(selectIn(article, "locationText"));
      return { idx, title, url, status, price, location: location_ };
    });

    const header = [
      "# レバテック案件リスト（概要のみ）",
      `Page: ${document.title}`,
      `URL: ${location.href}`,
      `CapturedAt: ${new Date().toISOString()}`,
      `Mode: list-overview`,
      `Count: ${cards.length} 件`,
      "",
      "> 詳細は各案件をクリックして詳細ページを開き、そこで再度この拡張を使ってください。",
      "",
    ].join("\n");
    const body = cards
      .map((c) => {
        const lines = [`## ${c.idx + 1}. ${c.title || "(無題)"}`];
        if (c.url) lines.push(`URL: ${c.url}`);
        if (c.status) lines.push(`Status: ${c.status}`);
        if (c.price) lines.push(`単価: ${c.price}`);
        if (c.location) lines.push(`勤務地: ${c.location}`);
        return lines.join("\n");
      })
      .join("\n\n");
    return {
      mode: "list-overview",
      count: cards.length,
      markdown: header + body,
    };
  }

  // ── 詳細ページ: main 本文を Markdown 化 ───────────────────────
  const candidates = ["main", '[role="main"]', "article", "body"];
  let root = null;
  for (const sel of candidates) {
    const el = document.querySelector(sel);
    if (el) {
      root = el;
      break;
    }
  }
  if (!root) {
    return {
      mode: "no-content",
      count: 0,
      markdown: `# レバテック案件抽出\nURL: ${location.href}\n\n本文が見つかりませんでした。`,
    };
  }

  // ノイズ除去: 構造タグ + role で落とす（クラス名は誤爆怖いので触らない）
  const clone = root.cloneNode(true);
  const noiseSelectors = [
    "nav",
    "aside",
    "header",
    "footer",
    "script",
    "style",
    "noscript",
    "button",
    "form",
    '[role="navigation"]',
    '[role="banner"]',
    '[role="complementary"]',
    '[role="contentinfo"]',
  ];
  for (const sel of noiseSelectors) {
    clone.querySelectorAll(sel).forEach((n) => n.remove());
  }

  const noiseLines = new Set([
    "お気に入り",
    "シェア",
    "応募する",
    "応募",
    "保存",
    "印刷",
    "お問い合わせ",
    "お問合せ",
    "戻る",
    "閉じる",
    "もっと見る",
    "詳細を見る",
    "ログイン",
    "新規登録",
    "メニュー",
  ]);
  const rawText = (clone.innerText || clone.textContent || "")
    .replace(/　/g, " ")
    .replace(/[ \t]+/g, " ")
    .split("\n")
    .filter((line) => !noiseLines.has(line.trim()))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // ── formatter: innerText を Markdown らしく整形 ──────────────
  function formatDetail(input) {
    let t = input;

    // 1. 定型ノイズの削除
    const boilerplate = [
      /^コーディネーター提案リスト\s*/,
      /表示単価はあくまでも目安・一例です。[\s\S]*?変動する場合がございます。/g,
      /詳細なご希望は担当のコーディネーターにお伝え下さい。/g,
      /記載の単価は、原則週5日稼働を想定しております。/g,
      /上記案件の商談をご希望されますか？[\s\S]*?確認へお進みください。/g,
      /選択してください必須商談希望辞退/g,
      /商談希望辞退/g,
      /※商談のお引き合いに必要な要求スキル[\s\S]*?割合が異なります。/g,
      /提案に回答する\s*$/,
      /回答を選択し、確認へお進みください。/g,
      // 案件の詳細 はサブセクションのメタヘッダなので落とす
      /案件の詳細(?=作業内容|要求スキル|募集職種)/g,
    ];
    for (const re of boilerplate) t = t.replace(re, "\n");

    // 2. セクション見出し → ### 化 (順序重要: 長い名前を先に)
    const sections = [
      "精算・お支払い",
      "その他募集要項",
      "作業内容",
      "要求スキル",
      "募集職種",
      "開発環境",
      "案件特徴",
    ];
    for (const sec of sections) {
      // 最初の 1 件だけ見出し化（誤爆防止）
      t = t.replace(new RegExp(sec), `\n\n### ${sec}\n`);
    }

    // 3. トップのメタデータラベル → バレット化
    const metaLabels = [
      "案件番号",
      "単価",
      "企業名",
      "作業場所",
      "契約形態",
    ];
    for (const label of metaLabels) {
      t = t.replace(new RegExp(`${label}[：:]?`), `\n- **${label}**: `);
    }

    // 4. 開発環境セクション内のラベル
    const envLabels = ["DB", "クラウド", "フレームワーク", "その他ツール"];
    for (const label of envLabels) {
      t = t.replace(new RegExp(label), `\n- **${label}**: `);
    }

    // 5. その他募集要項内のラベル
    const reqLabels = [
      "商談回数",
      "商流",
      "募集人数",
      "最低稼働日数",
      "作業期間",
      "服装",
    ];
    for (const label of reqLabels) {
      t = t.replace(new RegExp(label), `\n- **${label}**: `);
    }

    // 6. 精算・お支払い内のラベル
    const payLabels = ["精算条件", "支払いサイト"];
    for (const label of payLabels) {
      t = t.replace(new RegExp(label), `\n- **${label}**: `);
    }

    // 7. 必須 / 歓迎
    t = t.replace(/【必須】/g, "\n\n**必須**\n");
    t = t.replace(/【歓迎】/g, "\n\n**歓迎**\n");

    // 7.5. 案件特徴セクション内のタグを縦展開
    //      "20代活躍中30代活躍中長期案件..." → 各行 - bullet に
    const featureTokens = [
      "20代活躍中",
      "30代活躍中",
      "40代活躍中",
      "50代活躍中",
      "若手活躍中",
      "シニア活躍中",
      "長期案件",
      "短期案件",
      "新技術に積極的",
      "急募",
      "自社サービスあり",
      "自社内開発が多い",
      "駅近",
      "時短可",
      "土日休み",
      "リーダーポジション",
      "外国籍可",
      "副業可",
      "スキルアップ",
      "裁量大きい",
      "服装自由",
      "オフィス綺麗",
    ];
    const featureRe = new RegExp(featureTokens.join("|"), "g");
    t = t.replace(
      /(### 案件特徴\n)([\s\S]*?)(?=\n### |$)/,
      (_match, header, body) => {
        const tags = body.match(featureRe) || [];
        if (!tags.length) return header + body;
        const restText = body.replace(featureRe, "").trim();
        return (
          header +
          tags.map((tag) => `- ${tag}`).join("\n") +
          (restText ? "\n\n" + restText : "")
        );
      },
    );

    // 8. 案件番号の後ろにくっついた稼働バッジを分割
    //    例: "- **案件番号**: ANK0000621644週5日フルリモートオンライン商談可"
    //    → "- **案件番号**: ANK0000621644\n- 週5日\n- フルリモート\n- オンライン商談可"
    const badgeRe =
      /(週\d+日|フルリモート|一部リモート|リモート不可|フル出社|一部出社|オンライン商談可|オンライン商談不可)/g;
    t = t.replace(
      /(- \*\*案件番号\*\*:\s*[A-Z]+\d+)([^\n]*)/,
      (_full, prefix, rest) => {
        const badges = rest.match(badgeRe) || [];
        if (!badges.length) return prefix + rest;
        const restText = rest.replace(badgeRe, "").trim();
        return (
          prefix +
          "\n" +
          badges.map((b) => `- ${b}`).join("\n") +
          (restText ? "\n" + restText : "")
        );
      },
    );

    // 9. クリーンナップ
    t = t.replace(/[ \t]+\n/g, "\n");
    t = t.replace(/\n[ \t]+/g, "\n");
    t = t.replace(/\n{3,}/g, "\n\n");

    return t.trim();
  }

  const formatted = formatDetail(rawText);

  // ── 案件タイトルを heading として取り出す ────────────────────
  // main 配下の見出しから 【...】 を含むやつ、もしくは og:title をヒューリスティックに
  let caseTitle = "";
  const heads = Array.from(
    document.querySelectorAll("main h1, main h2, main h3, h1, h2"),
  );
  for (const h of heads) {
    const t = (h.innerText || "").trim();
    if (/【.+?】/.test(t) || /案件$/.test(t)) {
      caseTitle = t;
      break;
    }
  }
  if (!caseTitle) {
    // og:title or meta title からフォールバック
    const og = document
      .querySelector('meta[property="og:title"]')
      ?.getAttribute("content");
    if (og) caseTitle = og.trim();
  }
  if (!caseTitle) {
    // formatted text の先頭の 【...】 パターンを探す
    const m = formatted.match(/【[^】]+】[^\n]{5,}/);
    if (m) caseTitle = m[0].trim();
  }
  if (!caseTitle) caseTitle = document.title || "(無題)";
  // page title 末尾の "| ITフリーランス..." を削る
  caseTitle = caseTitle.replace(/\s*[|｜]\s*ITフリーランス.*$/, "").trim();

  const markdown = [
    "# レバテック案件抽出",
    `URL: ${location.href}`,
    `CapturedAt: ${new Date().toISOString()}`,
    `Mode: detail-page`,
    "",
    `## ${caseTitle}`,
    `URL: ${location.href}`,
    "",
    formatted,
  ].join("\n");

  return { mode: "detail-page", count: 1, markdown };
}

// ============================================================
// メイン: ボタンクリック
// ============================================================
extractBtn.addEventListener("click", async () => {
  extractBtn.disabled = true;
  setStatus("抽出中...");
  resultSection.hidden = true;
  lastMarkdown = "";
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id) throw new Error("アクティブタブが取得できません");
    if (!/levtech\.jp/.test(tab.url || "")) {
      throw new Error("レバテックのページで使ってください (levtech.jp)");
    }

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: injectedScrapePage,
    });
    const result = results?.[0]?.result;
    if (!result) throw new Error("抽出結果が取得できませんでした");

    lastMarkdown = result.markdown;
    await copyToClipboard(lastMarkdown);

    resultSection.hidden = false;
    resultMode.textContent = `${result.mode} / ${result.count} 件`;
    resultView.textContent = lastMarkdown;
    setStatus(`コピーしました (${result.count} 件)`);
  } catch (e) {
    setStatus(String(e?.message || e), true);
  } finally {
    extractBtn.disabled = false;
  }
});

copyAgainBtn.addEventListener("click", async () => {
  if (!lastMarkdown) return;
  if (await copyToClipboard(lastMarkdown)) {
    setStatus("コピーしました");
  }
});
