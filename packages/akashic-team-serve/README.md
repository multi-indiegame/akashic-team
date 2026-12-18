# @multi-indiegame/akashic-team-serve

[`@multi-indiegame/akashic-team`](../akashic-team) を使ったゲームを、`akashic serve` の上で動作確認するためのバックエンド。

ゲームを作っている方向けです。実行基盤に組み込むには [`@multi-indiegame/akashic-team-plugin`](../akashic-team-plugin) を使ってください。

- `joinTeam()` / `leaveTeam()` / `setTeamName()` が成立し、`onTeamJoined` などが発火します
- チームとメンバーを `akashic serve` の画面に表示します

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

[`@akashic-extension/coe`](https://github.com/akashic-games/coe) を使ったコンテンツでは、[`@multi-indiegame/akashic-team-coe`](../akashic-team-coe) も必要です。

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

ブラウザでゲームを開き、画面右端に**「チーム」タブ**が出れば設定できています。

## 確認のしかた

「チーム」タブを開くと、次の 2 つが表示されます。

- **このプレイヤーに表示される所属**: そのウィンドウのプレイヤーが所属しているチーム
- **すべてのチーム（動作確認用）**: プレイ中の全チーム

複数のプレイヤーで試すときは、ウィンドウを追加で開いてください。

参加しても表示が変わらないときは、`joinTeam()` の callback の結果を確認してください。

| 結果           | 対処                                                                                                                                     |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `NotSupported` | `sandbox.config.js` の設定と、[プレイヤーの画面で呼んでいるか](../akashic-team#参加脱退するのは呼んだ画面のプレイヤー)を確認してください |
| `InvalidTeam`  | [使える値](../akashic-team#使える値)に合わせてください                                                                                   |
| `Unknown`      | ブラウザのコンソールに出るエラーを確認してください                                                                                       |
| `ok: true`     | coe を使っている場合は、[`@multi-indiegame/akashic-team-coe`](../akashic-team-coe) を設定しているか確認してください                      |

### アクティブインスタンスで登録したチーム名が表示されない

`server.external` の設定を確認してください。設定してあるのに端末に「チーム名を送れませんでした」と出る場合は、`akashic serve` の URL を環境変数で指定してください。

```sh
AKASHIC_TEAM_SERVE_ORIGIN=http://localhost:3400 akashic serve --port 3400
```

## 本番との違い

- メンバーは playerId で表示されます。本番では、実行基盤が決めた名前が表示されます。`playerName` はこの画面に表示されません
- チームの数や要求の頻度に上限はありません。`LimitExceeded` と `Unauthorized` は返りません

## ライセンス

MIT
