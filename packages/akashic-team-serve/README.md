# @multi-indiegame/akashic-team-serve

[`@multi-indiegame/akashic-team`](../akashic-team) を使ったゲームを、`akashic serve` の上で動作確認するためのバックエンド。

ゲームを作っている方向けです。実行基盤に組み込むには [`@multi-indiegame/akashic-team-plugin`](../akashic-team-plugin) を使ってください。

チームとメンバーを `akashic serve` の画面に表示します。参加・脱退そのものは、このパッケージが無くても `akashic serve` で動きます。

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

```js
module.exports = {
  // ... 既存の設定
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

参加しても表示が変わらないときは、次を確認してください。

- ブラウザのコンソールに `[akashic-team]` の警告が出ていないか
- coe を使っている場合は、[`@multi-indiegame/akashic-team-coe`](../akashic-team-coe) を設定しているか

## 本番との違い

ゲームが申告した表示名と playerId をそのまま表示します。本番では、実行基盤が決めた名前が表示されます。

## ライセンス

MIT
