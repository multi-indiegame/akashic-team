# @multi-indiegame/akashic-team

ゲーム内のチームを実行基盤へ伝えるための Akashic Engine 拡張ライブラリ（コンテンツ側）。

「このプレイヤーは赤チーム」とゲームから伝えると、対応している実行基盤が、ゲーム画面の外でチームのメンバーを本人たちに表示します。1 人が複数のチームに参加でき、途中で脱退もできます。

チームの範囲は 1 回のプレイの中だけです。プレイが終わるとチームも無くなります。

## インストール

```sh
akashic install @multi-indiegame/akashic-team
```

`game.json` に次が入っていれば成功です。

```jsonc
"environment": {
  "external": {
    "team": "0"
  }
}
```

## 使い方

```javascript
const team = require("@multi-indiegame/akashic-team");

// チームを作る
team.createTeam("red", { name: "赤チーム" });
team.createTeam("scout", { name: "偵察班" });

// 参加する。複数のチームに参加できる
scene.onMessage.add((ev) => {
  if (ev.data.type === "join-red") {
    team.joinTeam("red", ev.player.id);
  }
});

// 脱退する
team.leaveTeam("red", playerId);

// チームを無くす。メンバーは全員脱退する
team.deleteTeam("scout");
```

`playerId` には `ev.player.id` の値を渡してください。**`ev.data` に入れて送られた playerId は使わないでください。** 送信者がほかのプレイヤーの id に書き換えて、そのプレイヤーをチームに出入りさせられます。

### 所属の管理はゲーム側で行う

このライブラリに、現在の所属を調べる関数はありません。得点計算や勝敗の判定など、ゲームの進行に使う所属はゲーム側の変数で管理し、変わるたびにこのライブラリで伝えてください。

```javascript
function joinRed(playerId) {
  redMembers.push(playerId); // ゲームの進行に使う
  team.joinTeam("red", playerId); // 実行基盤へ伝える
}
```

プレイヤーが抜けたときも、自動では脱退しません。ゲームから外すプレイヤーは `leaveTeam()` で脱退させてください。

## 全インスタンスで実行される場所で呼ぶ

**所属が伝わるのは、アクティブインスタンスで実行されたときだけです。** プレイヤーの画面でしか通らない分岐の中で呼ぶと、何も起きません。

```javascript
// 伝わらない。この分岐はプレイヤーの画面でしか通らない
if (ev.player.id === g.game.selfId) {
  team.joinTeam("red", ev.player.id);
}
```

ローカルエンティティのボタンで参加させるときは、`g.game.raiseEvent()` で全インスタンスへ送り、受け取った側で `joinTeam()` を呼んでください。

[`@akashic-extension/coe`](https://github.com/akashic-games/coe) を使う場合は、`Controller` の中で呼んでください。

## メンバーに表示される情報

チームのメンバーが見られるのは、自分が所属するチームの名前とメンバーです。所属していないチームは表示されないので、人狼ゲームの役職のように、ほかのプレイヤーに知られたくないチームにも使えます。

メンバーの名前を決めるのは実行基盤です。実行基盤が名前を出せないプレイヤーのために、ゲーム内での表示名を添えられます。

```javascript
team.joinTeam("red", { playerId: ev.player.id, name: "ゲスト123" });
```

## API

### `createTeam(teamId, { name })`

チームを作ります。すでにある `teamId` を渡すと、メンバーはそのままでチーム名を更新します。

### `deleteTeam(teamId)`

チームを無くします。メンバーは全員脱退します。

### `joinTeam(teamId, player)`

プレイヤーをチームに参加させます。`player` は playerId の文字列か、`{ playerId, name }` です。先に `createTeam()` で作ったチームにだけ参加できます。

すでに参加しているプレイヤーを渡すと、`name` があるときだけ表示名を更新します。

### `leaveTeam(teamId, playerId)`

プレイヤーをチームから脱退させます。参加していなければ何もしません。

### `isSupported()`

このインスタンスから所属を伝えられるかを返します。

**結果はインスタンスによって異なります。** 対応している実行基盤でも、アクティブインスタンスでは `true`、プレイヤーの画面では `false` になります。ゲームの状態をこの値で分岐させないでください。

対応していない実行基盤（素の `akashic serve` など）ではつねに `false` です。ほかの関数は何もせず、例外も出さないので、同じコンテンツをそのまま動かせます。

## 使える値

| 種類               | 制限                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------- |
| `teamId`           | 半角英数字と `_` `-` `:` を 1〜32 文字（`TEAM_ID_PATTERN`）。`__proto__` は使えません |
| チーム名           | 既定 16 文字まで。空文字と改行は不可                                                  |
| `playerId`         | 既定 64 文字まで                                                                      |
| プレイヤーの表示名 | 既定 64 文字まで。改行は不可                                                          |
| チームの数         | 1 プレイで同時に 50 まで（既定）                                                      |
| 所属の総数         | 1 プレイで 500 まで（既定）。1 人が 2 チームに参加していれば 2 と数えます             |

既定とある上限は、実行基盤によって異なることがあります。

制限に合わない呼び出しは無視されます。プレイヤーの表示名だけが合わないときは、表示名なしで参加します。無視された呼び出しとその理由は、[`akashic serve` での動作確認](../akashic-team-serve)で端末に表示されます。

## 動作確認

`akashic serve` で確かめるには [@multi-indiegame/akashic-team-serve](../akashic-team-serve) を使ってください。[`@akashic-extension/coe`](https://github.com/akashic-games/coe) を使ったコンテンツでは、代わりに [@multi-indiegame/akashic-team-serve-coe](../akashic-team-serve-coe) を使ってください。

## 実行基盤の連携機能

実行基盤によっては、チームの所属情報を使った独自の機能を提供していることがあります。これらはこの拡張の機能ではなく、有無や内容は実行基盤によって異なります。

参考: [みんなでゲーム! のチームチャット](https://github.com/multi-indiegame/akashic-platform/blob/main/docs/team-chat.md)

## 実行基盤を作る方は

[@multi-indiegame/akashic-team-plugin](../akashic-team-plugin) を参照してください。

## 仕様

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol) に従います。

## ライセンス

MIT
