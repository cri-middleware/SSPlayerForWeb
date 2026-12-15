[**English**](./README.md) | [**日本語**](./README.ja.md)

# ssplayer-tyranobuilder

**ティラノビルダー** で **SpriteStudio** のアニメを使えるようにするプラグインです。コンポーネントパレットから配置するだけで、シナリオを書く必要はありません。

> **対象読者:** ティラノビルダーで制作する方。シナリオを手書きする場合は
> [`ssplayer-tyranoscript`](../ssplayer-tyranoscript/README.ja.md)
> を使ってください（同じ `[ss_*]` タグを TyranoScript に追加します）。

▶️ **[オンラインデモ](https://cri-middleware.github.io/SSPlayerForWeb/examples/tyranoscript/)** —
エディタ用プラグイン自体はブラウザで動かせませんが、これは同梱しているランタイムと同じもので、TyranoScript のサンプルで動かしています。

![ティラノビルダーのシーンに「SpriteStudio 表示」を置いたところ。パレットの「プラグイン」に SpriteStudio のコンポーネントが並び、右の設定で Ringo.ssab とアニメーション wait1 を選んでいる](../../docs/assets/tyranobuilder/show-component.webp)

## クイックスタート

**ゲームを作る場合**はこのまま下へ。入れる → 追加する → 配置する、の順で、シナリオは書きません。その先（編集の取り込み、全コンポーネント、うまくいかないとき）も同じ道の続きで、[ティラノビルダーガイド](https://cri-middleware.github.io/SSPlayerForWeb/ja/usage/tyranobuilder)にあります。**プラグイン自体を変更する場合**は下の[コントリビューター向け](#コントリビューター向け--ソースからビルド)、その後 [CONTRIBUTING.md](../../CONTRIBUTING.md) へ。

ティラノビルダーと、**SpriteStudio 7.6 以上**で作成したプロジェクトを用意してください。

1. **導入**: [`ssplayer.tbp` 7.0.0-beta.2](https://github.com/cri-middleware/SSPlayerForWeb/releases/download/ssplayer-tyranobuilder-v7.0.0-beta.2/ssplayer.tbp) をダウンロードします（ほかの版は [GitHub Releases](https://github.com/cri-middleware/SSPlayerForWeb/releases?q=ssplayer-tyranobuilder&expanded=true) にあります）。ティラノビルダーでメニューの **プロジェクト → プラグイン** を開き、**プラグインを追加** でそのファイルを選びます。ティラノビルダーはファイル名からプラグイン名を決めるので、`ssplayer.tbp` の名前は変えないでください。必要なのはこのファイルだけです（TyranoScript 用プラグインの `init.ks`・`main.js`・`ssruntime_bg.wasm` も入っています）。
2. **アニメを追加**: SpriteStudio のプロジェクトを `.sspj` だけでなくフォルダごと、ゲームのフォルダの `SpriteStudio_Source/` にコピーし（初めてプロジェクトを開いたときにプラグインが作ります）、プロジェクトを開くか開き直します。開くときに変換され、メッセージで知らせます。

   ```
   mygame/
   ├── SpriteStudio_Source/
   │   └── Ringo/            ← プロジェクトのフォルダをそのまま
   │       ├── Ringo.sspj
   │       ├── Ringo.png
   │       └── …
   └── data/others/ssdata/
       └── Ringo/            ← プロジェクトを開いたときに変換される
           ├── Ringo.ssab
           └── Ringo.png
   ```

3. **配置**: コンポーネントパレットの **プラグイン** から **SpriteStudio 表示** を配置し、プルダウンでアニメを選びます。

SpriteStudio で編集したら、そのコンポーネントの **今すぐ再変換** を押してください。エディタを開いている間、裏で変換が走ることはありません。ティラノビルダーのスタンダード版が読み込めるプラグインは 2 つまでで、これで 1 つを使います。

SpriteStudio のデータが手元に無くても始められます。[公式のサンプルデータ](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/)がそのまま使えます。キャラクターなら [Ringo](https://www.webtech.co.jp/help/ja/spritestudio7/download/sample/#ringo) が手頃です。自分のアニメーションを作るには SpriteStudio 本体を使います（[製品サイト](https://www.webtech.co.jp/spritestudio/)）。

**次に読む:** [ティラノビルダーガイド](https://cri-middleware.github.io/SSPlayerForWeb/ja/usage/tyranobuilder) ·
[コンポーネント](https://cri-middleware.github.io/SSPlayerForWeb/ja/usage/tyranobuilder-components) ·
[うまくいかないとき](https://cri-middleware.github.io/SSPlayerForWeb/ja/usage/tyranobuilder#troubleshooting) ·
[制約と適用範囲](https://cri-middleware.github.io/SSPlayerForWeb/ja/limitations#tyranoscript-tyranobuilder)

---

## コントリビューター向け — ソースからビルド

*プラグインの利用者はここまで。以下はプラグインを開発する人向けです。*

```sh
pnpm --filter ssplayer-tyranoscript  run build   # ランタイム側
pnpm --filter ssplayer-tyranobuilder run build
pnpm --filter ssplayer-tyranobuilder run pack    # → dist/pack/ssplayer.tbp
pnpm --filter ssplayer-tyranobuilder run test
```

ビルドのたびにインストールダイアログを操作するのは手間なので、プロジェクトへ直接配置できます:

```sh
node packages/ssplayer-tyranobuilder/scripts/install.mjs mygame --sample
```

`~/TyranoBuilder/myproject` 配下のプロジェクト名か、任意の場所のパスを指定します。指定しなければ、1 つだけならそれを使い、複数なら候補を並べます。`--sample` は SDK の
Ringo を `SpriteStudio_Source/` に置くので、初回から変換対象があります。

その後プロジェクトを開き直してください。TyranoBuilder のメインウィンドウには DevTools
が無いので、確認先は `<project>/ss_import_log.txt` です（実行環境と全変換履歴がセッションをまたいで追記されます）。

[`examples/tyranobuilderexample`](../../examples/tyranobuilderexample) は、すぐに開けるサンプルプロジェクトです。Ringo にコンポーネントを使うシーンが 1 つ入っています。ビルダーで雛形用の新規プロジェクトを作り、`pnpm --filter tyranobuilderexample run setup <そのプロジェクト>` を実行します。詳しくはその README を参照してください。

エディタ内部の仕組み（ベンダー非公開の部分を含む）はソースのコメント（主に `src/plugin.builder.ts`、`src/builderTypes.d.ts`、`src/buttonParam.ts`）にあります。変換そのもの（記録ファイル、「変更された」の判定、Worker、ログ）は MZ のプラグインと共有する [`ssconverter-importer`](../ssconverter-importer) のものです。本物のエディタをスクリプトから操作する方法はドキュメントサイトの[ビルドガイド](https://cri-middleware.github.io/SSPlayerForWeb/ja/development/build)に、パッケージをまたぐ設計の理由は[プレイヤーの構成](https://cri-middleware.github.io/SSPlayerForWeb/ja/development/architecture)にあります。残タスクは [ROADMAP.md](./ROADMAP.md) にあります。

## ライセンス

BSD-3-Clause — [LICENSE.md](./LICENSE.md) を参照してください。
