# わんコメのテンプレート（配信の演出）

コメントビューアー [わんコメ](https://onecomme.com/) のテンプレートを作ります。コメント・ギフト・メンバー加入・レイドが来たときに、`.ssab`
のアニメーションを OBS の上で配信の演出として流します。演出は SpriteStudio でアニメーションに名前を付けるだけで決まり、テンプレートにコードを書く必要はありません。

## アニメーションの名前

イベントに応えるアニメーションは 2 種類あり、両方を使うこともできます。

- **配信の上に重ねる演出。** イベントの名前を付けます（`gift`）。専用の層で 1 回流れて消えます。同時に来た演出は同時に流れ、4 つまで重なります。それ以上は待ちます。
- **待機のキャラクター自身が演じる反応。** `idle_` にイベントの名前を続けます（`idle_gift`）。`idle`
  のループからクロスフェードで移り、終わるとループへ戻ります。反応は 1 つずつ順に流れます。待てるのは 3 つまでで、あふれると古いものから外れます。

| イベント | 重ねる演出 | キャラクター自身 |
|---|---|---|
| いつも | — | `idle`（ループ） |
| コメント | `comment` | `idle_comment` |
| 視聴者の初めてのコメント | `first`、無ければ `comment` | `idle_first`、無ければ `idle_comment` |
| 有料のギフト（スーパーチャット、Bits など） | わんコメの色の段階（1 青 〜 7 赤）の `gift_1` 〜 `gift_7`、無ければ `gift` | `idle_gift_1` 〜 `idle_gift_7`、無ければ `idle_gift` |
| メンバーシップの加入・継続、サブスクライブ、ギフトされたもの | `member` | `idle_member` |
| レイド | `raid` | `idle_raid` |

パックに無い名前のものは流れません。`idle_` のものには `idle` が要ります。どのアニメーションもブラウザソース全体に合わせて描くので、配信の画面の大きさ（1080p
なら 1920×1080）で作ります。

## 作る

repo のルートで:

```bash
pnpm install                               # ZIP を書く fflate
pnpm run download:wasm && pnpm run build   # コンバーターと、テンプレートに入れる Player とランタイム
node examples/onecomme/build.mjs sspj=path/to/effects.sspj version=1.0.0
```

プロジェクトをテクスチャを埋め込んで変換し、`examples/onecomme/out/<name>/` と `examples/onecomme/out/<name>-1.0.0.zip`
を書き出します。`<name>` はパックの名前です。

- **アニメーションのパック（`.ssae`）が複数あるプロジェクト**は、パックごとに `.ssab` ができます。流すものを `pack=<名前>`
  で選びます。指定が無ければ、候補を並べて止まります。
- **`version=`** は ZIP の名前、`template.json`、`?debug` のログに入ります。ZIP の中のフォルダには入れないので、OBS
  が指すフォルダの名前は版が変わっても同じです。
- **`thumb=`** で、わんコメのテンプレート一覧に出る画像を指定します。`.png`・`.jpg`・`.jpeg`・`.gif` のどれかで、`thumb.<拡張子>`
  として入ります。指定しなければ、SpriteStudio のマークの入った `template/thumb.jpg` が入ります。これは試すための画像です。配るテンプレートには自分の画像を指定してください。そのままだと公式の品と見間違えられます。
- **自分で変換した `.ssab`** は、`sspj=` の代わりに `ssab=` で渡します。テクスチャを埋め込んで変換したものが要ります（[アセットの準備](https://cri-middleware.github.io/SSPlayerForWeb/ja/usage/assets)
  のコンバーターの **Embedded**、コマンドラインなら `--embedded`）。
- **`rename=<役>:<アニメーション>,...`** で、名前の違うパックの上の役に別のアニメーションを当てられます。サンプルのプロジェクト Ringo
  を、キャラクター自身が演じる形にする例:

```bash
node examples/onecomme/build.mjs sspj=SpriteStudio-SDK/tests/Ringo/Ringo.sspj pack=Ringo rename=idle:wait1,idle_first:run,idle_gift:attack1,idle_member:attack1
```

オプションの一覧は `node examples/onecomme/build.mjs --help` にあります。

## 使う

1. ZIP をわんコメのテンプレート一覧にドラッグ＆ドロップします。
2. わんコメに出るテンプレートのリンクを OBS にドラッグ＆ドロップします。テンプレートはわんコメの SDK をわんコメから読むので、わんコメから開いたときだけ動きます。
3. わんコメのコメントテスターでコメントを送って確かめます。メンバー加入はギフトタイプの「サブスクライブ」です。「メンバーシップ」にチェックを入れると、メンバーのコメントになり、`comment` が流れます。

わんコメ無しでパックを確かめるときは、出力のフォルダをサーバーで配り、テンプレートを `?demo` を付けて開きます。一定の間隔でイベントが起きます。`?debug`
を付けると、イベントと選んだアニメーションをコンソールに出します。ファイルとして直接開くと、ブラウザがランタイムと `.ssab` の読み込みを止めます。

```bash
npx serve examples/onecomme/out   # http://localhost:3000/<name>/?demo を開く
```

## 配る

わんコメは、自作のテンプレートを有償・無償で配ることを認めています。条件は[クリエイター向けガイドライン](https://onecomme.com/docs/developer/guidelines)にあり、テンプレートの利用者にわんコメのクレジット表記の条件を案内することも含まれます。ZIP
には Player のライセンス（`LICENSE.ssplayer.md`）とランタイムのサードパーティーのライセンスが入っています。配るものにも残してください。
