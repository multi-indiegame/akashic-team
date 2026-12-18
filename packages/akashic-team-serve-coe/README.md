# @multi-indiegame/akashic-team-serve-coe

[`@akashic-extension/coe`](https://github.com/akashic-games/coe) と [`@multi-indiegame/akashic-team`](../akashic-team) を使ったゲームを、`akashic serve` の上で動作確認するためのバックエンド。

> **experimental（0.1.0）**
> チームの情報を画面に渡すために、OperationEvent を 1 つの操作プラグインコードで配信します。[コンテンツの操作プラグインと番号が衝突することがあります](#使用する操作プラグインコード)。

**coe を使ったコンテンツではこのパッケージを、使っていないコンテンツでは [`@multi-indiegame/akashic-team-serve`](../akashic-team-serve) を使ってください。** できることは同じです。

- チームとメンバーを `akashic serve` の画面に表示します
- 所属が変わるたびに、`akashic serve` を起動した端末にも表示します
- 受け付けられなかった呼び出しと、その理由を端末に表示します

## セットアップ

### 1. 拡張ライブラリ本体が入っているか確認する

`game.json` に次の記述があれば入っています。

```jsonc
"environment": {
  "external": {
    "team": "0"
  }
}
```

無ければ、先に本体をインストールしてください。

```sh
akashic install @multi-indiegame/akashic-team
```

### 2. このパッケージをインストールする

```sh
npm install --save-dev @multi-indiegame/akashic-team-serve-coe
```

### 3. sandbox.config.js に書く

**`server.external` と `client.external` の両方**に書きます。

```js
module.exports = {
  // ... 既存の設定
  server: {
    external: {
      team: require.resolve("@multi-indiegame/akashic-team-serve-coe/server.js"),
    },
  },
  client: {
    external: {
      team: require.resolve("@multi-indiegame/akashic-team-serve-coe"),
    },
  },
};
```

`require()` ではなく `require.resolve()` です。

### 4. 起動する

```sh
akashic serve
```

ブラウザでゲームを開くと、端末に次の行が出ます。

```
[akashic-team-serve] チームの所属を受け取ります。akashic serve の画面の「チーム」タブで確認できます。
[akashic-team-serve] 送信先: http://localhost:3300
[akashic-team-serve] 使用する操作プラグインコード: 28009
```

「送信先」が `akashic serve` の URL と違うときは、[待ち受け先を指定](../akashic-team-serve#akashic-serve-の待ち受け先を指定する)してください。

## 確認のしかた

画面右端の**「チーム」タブ**を開きます。タブと端末の見方は [`@multi-indiegame/akashic-team-serve` の「確認のしかた」](../akashic-team-serve#確認のしかた)と同じです。

端末には表示されるのにタブが更新されないときは、[tick が進むまでタブは更新されない](#tick-が進むまでタブは更新されない)を確認してください。

## 設定

`sandbox.config.js` の中で `configure()` を呼びます。指定した項目だけが変わります。

```js
const teamServe = require("@multi-indiegame/akashic-team-serve-coe/server.js");

teamServe.configure({
  operationCode: 30000,
  limits: { teamsPerPlay: 4 },
});
```

| 項目            | 内容                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------ |
| `operationCode` | [使用する操作プラグインコード](#使用する操作プラグインコード)。既定は `28009`              |
| `serveOrigin`   | [`akashic serve` の待ち受け先](../akashic-team-serve#akashic-serve-の待ち受け先を指定する) |
| `limits`        | [確認したい実行基盤の上限](../akashic-team-serve#上限を本番に合わせる)                     |

## 制限

### tick が進むまでタブは更新されない

coe の `Scene` は、既定（`tickGenerationMode: "manual"`）では `Controller` が `broadcast()` を呼んだときにだけ tick が進みます。この場合、**所属の変更がタブに表示されるのは、変更の次に `broadcast()` が呼ばれたときです。** 操作したときにしか `broadcast()` しないゲームでは、1 操作遅れて表示されます。

最新の所属は端末で確認してください。端末には `broadcast()` を待たずに表示されます。

### 使用する操作プラグインコード

所属が変わるたびに、操作プラグインコード `28009`（`0x6d69`）の OperationEvent が全インスタンスに配信されます。

- 同じ番号の操作プラグインを使っているコンテンツでは衝突します。`configure()` の `operationCode` で別の番号を指定してください
- `scene.onOperation` を使っているコンテンツでは、この番号の操作も渡されます。自分が使う `code` 以外は無視してください

このイベントは playlog のダウンロードにも含まれます。本番の実行基盤では配信されません。

### そのほか

[メンバーが多いと一部が表示されない](../akashic-team-serve#メンバーが多いと一部が表示されない)ことと、[名前の表示が本番と異なる](../akashic-team-serve#名前の表示は本番と異なる)ことは、`@multi-indiegame/akashic-team-serve` と同じです。

## ライセンス

MIT
