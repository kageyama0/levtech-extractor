# Levtech Extractor

レバテック (`platform.levtech.jp` / `freelance.levtech.jp`) の **案件詳細ページ** から本文を Markdown 化してクリップボードへコピーする Chrome 拡張です。

> API キー不要。拡張内では AI を呼びません。抽出した Markdown を Claude (Desktop / Web) に貼り付けて「自分に合う案件か」「アピール文をどう書くか」を相談する運用です。

## インストール (開発モード)

1. このリポジトリをクローン or ZIP ダウンロード
2. Chrome で `chrome://extensions/` を開く
3. 右上の **「デベロッパーモード」** を ON
4. **「パッケージ化されていない拡張機能を読み込む」** → このリポジトリのルートディレクトリを選択

## 使い方

1. レバテックの **案件詳細ページ** を開く（リストから 1 件クリック）
2. ツールバーの拡張アイコン → **「このページを Markdown でコピー」**
3. Markdown がクリップボードへ
4. Claude に貼って相談:
   - 「自分のスキル (〜〜) に合いそうか教えて」
   - 「この案件にアピールする提案文を 400 字で書いて」
   - 「単価と稼働形態を要約して」

> **リストページで押すとタイトル一覧だけ取れます。** 各案件の詳細は、その案件をクリックして詳細ページを開いてから再度この拡張を押してください（一気には取りません）。

## 出力イメージ

```markdown
# レバテック案件抽出
URL: https://platform.levtech.jp/p/recommend/list/xxxxxxx/
Mode: detail-page

## 【TypeScript/Node.js/React】〇〇 Web サービス開発案件
- **案件番号**: ANK0000xxxxxx
- 週5日
- フルリモート
- **単価**: 〜5,680 円/時
- **企業名**: 〇〇株式会社
- **作業場所**: 恵比寿（東京都）
- **契約形態**: 業務委託

### 作業内容
...

### 要求スキル
**必須**
- Node.js を用いた開発経験 (3 年以上)

**歓迎**
- toC 向け Web サービスの開発経験

### 開発環境
- **DB**: PostgreSQL
- **クラウド**: GCP
- **フレームワーク**: React, Next.js, NestJS

### 案件特徴
- 20 代活躍中
- 長期案件
- 急募
```

## 構成

```
manifest.json
src/
├── popup.html
├── popup.js   # アクティブタブに executeScript で関数注入 → main を整形して Markdown 化
└── popup.css
```

content script も background service worker も storage も不要。permissions は `activeTab` と `scripting` のみ。
