# @multi-indiegame/akashic-team-serve

[`@multi-indiegame/akashic-team`](../akashic-team) を使ったゲームを、`akashic serve` の上で動作確認するためのバックエンド。

Akashic Engine のマルチモードで動くコンテンツを作っている方向けです。実行基盤に組み込むには [`@multi-indiegame/akashic-team-plugin`](../akashic-team-plugin) を使ってください。

- チームとメンバーを `akashic serve` の画面に表示します
- 所属が変わるたびに、`akashic serve` を起動した端末にも表示します
- 受け付けられなかった呼び出しと、その理由を端末に表示します

> **[`@akashic-extension/coe`](https://github.com/akashic-games/coe) を使ったコンテンツでは、画面に表示されません。** [`@multi-indiegame/akashic-team-serve-coe`](../akashic-team-serve-coe) を使ってください。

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
npm install --save-dev @multi-indiegame/akashic-team-serve
```

### 3. sandbox.config.js に書く

**`server.external` と `client.external` の両方**に書きます。

```js
module.exports = {
  // ... 既存の設定
  server: {
    external: {
      team: require.resolve("@multi-indiegame/akashic-team-serve/server.js"),
    },
  },
  client: {
    external: {
      team: require.resolve("@multi-indiegame/akashic-team-serve"),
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
```

「送信先」が `akashic serve` の URL と違うときは、[待ち受け先を指定](#akashic-serve-の待ち受け先を指定する)してください。

## 確認のしかた

画面右端の**「チーム」タブ**を開くと、次の 2 つが表示されます。

- **このプレイヤーに表示される所属**: そのウィンドウのプレイヤーが所属しているチーム
- **すべてのチーム（動作確認用）**: プレイ中の全チーム

複数のプレイヤーで試すときは、ウィンドウを追加で開いてください。

端末には、所属が変わるたびに次のように表示されます。

```
[akashic-team-serve] "赤チーム" (red): "たろう", "はなこ" / "偵察班" (scout): "たろう"
```

呼び出しが受け付けられなかったときは、理由が表示されます。

```
[akashic-team-serve] joinTeam() の指定を受け付けませんでした (teamId: blue, reason: TeamNotFound)
```

| `reason`                                                                                  | 対処                                                     |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `TeamNotFound`                                                                            | `joinTeam()` の前に `createTeam()` を呼んでください      |
| `InvalidTeamId` `InvalidTeamName` `TeamNameTooLong` `InvalidPlayerId` `InvalidPlayerName` | [使える値](../akashic-team#使える値)に合わせてください   |
| `TooManyTeams` `TooManyMemberships`                                                       | 使わなくなったチームの削除や脱退で、数を減らしてください |

どちらも表示されないときは、[全インスタンスで実行される場所](../akashic-team#全インスタンスで実行される場所で呼ぶ)で呼んでいるか確認してください。

## 設定

`sandbox.config.js` の中で `configure()` を呼びます。指定した項目だけが変わります。

```js
const teamServe = require("@multi-indiegame/akashic-team-serve/server.js");

teamServe.configure({
  serveOrigin: "http://localhost:3400",
  limits: { teamsPerPlay: 4 },
});
```

### akashic serve の待ち受け先を指定する

`serveOrigin` に `http://ホスト名:ポート` の形で指定します。環境変数でも指定できます。

```sh
AKASHIC_TEAM_SERVE_ORIGIN=http://localhost:3400 akashic serve --port 3400
```

### 上限を本番に合わせる

`limits` に、確認したい実行基盤の上限を指定します。項目は [`@multi-indiegame/akashic-team-plugin`](../akashic-team-plugin#new-teamplugin-backend-limits-) を参照してください。

## 制限

### 動作確認用の MessageEvent がコンテンツにも配信される

所属が変わるたびに、次の MessageEvent が全インスタンスに配信されます。コンテンツで `g.MessageEvent` を扱っている場合は、自分宛でない `type` を無視してください。

| 項目     | 値                                    |
| -------- | ------------------------------------- |
| playerId | `:multi-indiegame`                    |
| type     | `@multi-indiegame/akashic-team-serve` |

このイベントは playlog のダウンロードにも含まれます。本番の実行基盤では配信されません。

### メンバーが多いと一部が表示されない

送信量が 80KB を超えると、一部のメンバーを除いて画面に表示します。画面と端末の両方にその旨が表示されます。端末には全員が表示されます。

### 名前の表示は本番と異なる

ゲームが申告した表示名と playerId をそのまま表示します。本番では、実行基盤が決めた名前が表示されます。

## ライセンス

MIT
