# Levtech Extractor

レバテック（platform.levtech.jp / freelance.levtech.jp）の案件リスト / 詳細ページから案件情報を抽出して Markdown でクリップボードにコピーする Chrome 拡張。

> **API キー不要**。AI 呼び出しは拡張内では行いません。抽出した Markdown を Claude（Desktop / Web）に貼り付けて「自分に合う案件はどれか」「アピール文章をどう書くか」を相談する運用です。

## 機能 (v0.3.0)

- レバテックのリストページで拡張アイコン → **「案件を詳細まで抽出してコピー」** ボタンを押すと:
  1. リストカードからタイトル / 単価 / 勤務地 / 特徴 / Status を抽出
  2. **各案件詳細ページに並列 fetch (4 並列、Cookie 自動付与)** して main 要素の本文を取得
  3. 全件を `## 案件 1` / `## 案件 2` ... の見出し付き Markdown にまとめてクリップボードへ
- 進捗を「詳細取得中... 7 / 15」のようにポップアップに表示
- 詳細ページ単体で開いている場合は、そのページの main を 1 案件として Markdown 化
- 抽出結果はポップアップ内にもプレビュー表示、「もう一度コピー」で再コピー可能

## なぜ API キー不要か

拡張内では AI を呼ばないからです。やってることは「DOM の繰り返しカードを検出して、各カードの innerText を整形して Markdown にする」だけ。

- ✅ コスト 0（API キーの管理も発行も不要）
- ✅ プライバシー: 案件データが外部 API に送信されない
- ✅ Claude 側で対話履歴を活かせる（プロフィールを Claude が覚えていれば毎回貼る必要なし）

## インストール (開発モード)

1. このリポジトリをクローン or ダウンロード
2. Chrome で `chrome://extensions/` を開く
3. 右上の **「デベロッパーモード」** を ON
4. **「パッケージ化されていない拡張機能を読み込む」** → このリポジトリのルートディレクトリを選択
5. 拡張アイコンがツールバーに出れば完了

## 使い方

1. レバテックの **コーディネーター提案リスト** を開く
   - 例: `https://platform.levtech.jp/p/recommend/list/4482202/?page=1`
2. ツールバーの拡張アイコンをクリック
3. **「案件を詳細まで抽出してコピー」** を押す
4. 進捗が「詳細取得中... N / 15」と進む。完了すると Markdown が自動でクリップボードへ
5. Claude に貼り付けて相談:
   - 「以下の案件のうち、自分のスキル（〜〜）に合うのはどれ？」
   - 「案件 1 にアピールする提案文を 400 字で書いて」
   - 「各案件の単価と稼働形態を表にまとめて」

## 想定ワークフロー

```
レバテックのリストページを開く
    ↓
拡張アイコン → 抽出ボタン (Markdown が clipboard へ)
    ↓
Claude に貼り付け
    ↓
「どれが自分に合う？」「アピール文書いて」を案件ごとに相談
```

## 構成

```
manifest.json
src/
├── content.js     # DOM から案件カードを検出して Markdown 化
├── popup.html     # ポップアップ UI
├── popup.js       # 抽出指示 + クリップボードコピー
└── popup.css      # スタイル
```

たったこれだけです。background service worker も storage も options ページも不要になりました。

## 抽出ロジック

1. **リストカード抽出**: `article[class*="recommendationCard"]` をクエリ → 各カードから `__title` / `__stretchedLink` / `__status` / `__features` / `__priceValue` / `__priceUnit` / `__locationText` を抜く
2. **詳細 fetch**: 各カードの URL に対して 4 並列 fetch（content script から同一 origin に投げるので Cookie が自動で乗る）
3. **詳細パース**: `DOMParser` で取得 HTML を読み、`<main>` の innerText を整形して詳細本文に
4. **合体**: リスト情報 + 詳細本文を案件単位の Markdown に積み上げて結合

詳細ページが SSR で空っぽの場合（200 文字未満）は warning マーカー `> 詳細取得エラー: 本文が短すぎ` が付きます。その場合は detail.html サンプルを渡してくれれば SPA 対応します。

## 今後の TODO

- [ ] レバテック実 HTML サンプル（`_notes/2026-05-28/01_discussion/samples/`）を使って selector の精度を上げる
- [ ] アイコン画像 (16/48/128) 用意
- [ ] 「ページネーションを跨いで全部取る」モード（次のページに自動遷移して連結）
- [ ] 提案メール（Gmail）対応（別 manifest match 追加）

## 設計議論ログ

`/Users/kageyama0/todos_for_all_project/_notes/2026-05-28/01_discussion/levtech-extractor.md`
