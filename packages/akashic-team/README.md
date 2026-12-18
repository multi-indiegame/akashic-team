# @multi-indiegame/akashic-team

ゲーム内のチームを扱うための Akashic Engine 拡張ライブラリ（コンテンツ側）。

プレイヤーがチームに参加・脱退でき、誰がどのチームにいるかをゲームから参照できます。対応している実行基盤では、ゲーム画面の外にもチームのメンバーが本人たちに表示されます。1 人が複数のチームに参加できます。

チームの範囲は 1 回のプレイの中だけです。プレイが終わるとチームも無くなります。

この拡張に対応していない実行基盤でも、ゲームの中のチームは同じように動きます。ゲーム画面の外の表示だけが出ません。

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

[`@akashic-extension/coe`](https://github.com/akashic-games/coe) を使う場合は、[@multi-indiegame/akashic-team-coe](../akashic-team-coe) も必要です。

## 使い方

### チームに参加する

ゲームの参加ボタンが押されたときに、チームにも参加させます。

```javascript
const team = require("@multi-indiegame/akashic-team");

const joinButton = new g.FilledRect({
  scene,
  local: true,
  touchable: true,
  cssColor: "red",
  width: 120,
  height: 40,
});
joinButton.onPointDown.add(() => {
  g.game.raiseEvent(new g.MessageEvent({ type: "join" })); // ゲームの参加処理
  team.joinTeam("red");
});
scene.append(joinButton);
```

`joinTeam()` に playerId は渡しません。ボタンを押した画面のプレイヤーが参加します。

参加は、全インスタンスに同じタイミングで反映されます。参加に合わせてゲームの状態を変えるときは、`onTeamJoined` を使ってください。

```javascript
team.onTeamJoined.add(({ teamId, playerId }) => {
  // redCountLabel は人数を表示する g.Label
  redCountLabel.text = `赤: ${team.teamMembers("red").length}人`;
  redCountLabel.invalidate();
});
team.onTeamLeft.add(({ teamId, playerId }) => {
  // ...
});
```

チームを作る操作はありません。メンバーが 1 人でもいればチームがあり、いなくなると無くなります。

### チームから脱退する

```javascript
leaveButton.onPointDown.add(() => {
  team.leaveTeam("red");
});
```

プレイヤーがゲームから離れても、自動では脱退しません。

### 全員を脱退させる

何回も続けて遊ぶゲームで、次の回の参加を受け付け直すときなどは、`clearTeam()` でメンバーを全員脱退させます。

```javascript
function startNextRound() {
  team.clearTeam("red");
  team.clearTeam("blue");
  // ...
}
```

`clearTeam()` はアクティブインスタンスでだけ実行されます。全インスタンスで実行される場所にそのまま書いてください。メンバー全員の分の `onTeamLeft` が発火します。登録したチーム名は残ります。

### チーム名を登録する

`setTeamName()` で、`teamId` に表示用の名前をつけます。登録しなければ `teamId` がそのまま表示されます。

最初の名前は、アクティブインスタンスで登録します。

```javascript
scene.onLoad.add(() => {
  if (g.game.isActiveInstance()) {
    team.setTeamName("red", "赤チーム");
    team.setTeamName("blue", "青チーム");
  }
});
```

プレイヤーがチーム名を決めるゲームでは、ボタンが押されたときに変更します。チームのメンバーでなくても変更できます。

```javascript
const renameButton = new g.FilledRect({
  scene,
  local: true,
  touchable: true,
  cssColor: "gray",
  width: 120,
  height: 40,
});
renameButton.onPointDown.add(() => {
  team.setTeamName("red", "レッドドラゴンズ");
});
scene.append(renameButton);
```

何度でも変更でき、最後に登録した名前になります。変更を受け取って画面を更新するには、[`onTeamNameChanged`](#onteamnamechanged) を使ってください。

### 所属を調べる

```javascript
// 自分が所属しているチーム
team.myTeams(); // [{ teamId: "red", teamName: "赤チーム", playerIds: ["u_1", "u_2"] }]

// 赤チームのメンバー
team.teamMembers("red"); // ["u_1", "u_2"]

// 同じチームへの攻撃は無効にする
if (
  team.isTeamMember("red", attackerId) &&
  team.isTeamMember("red", targetId)
) {
  return;
}
```

## 注意点

> **プレイヤーの画面からの参加・脱退・チーム名の変更は、ローカルイベント（ローカルエンティティのボタンが押されたときなど）をきっかけにしてください。** それ以外の場所で呼ぶと、途中参加やリロードのときに、意図しないタイミングで参加・脱退したり、名前が上書きされたりします。

- `myTeams()` の結果は画面によって異なります。自分の所属の表示など、その画面だけの処理に使ってください。勝敗の判定などゲームの進行には、ほかの関数を使ってください
- このライブラリが送る MessageEvent は、ゲームの `onMessage` にも渡されます。`ev.data.type` は `@multi-indiegame/akashic-team` です。知らない `type` は無視してください
- スナップショットを使うゲームでは、所属情報をスナップショットに含めてください。[`serializeState()` と `deserializeState()`](#スナップショット) を使います

## メンバーに表示される情報

実行基盤の画面でチームのメンバーが見られるのは、自分が所属するチームの名前とメンバーです。メンバーの名前を決めるのは実行基盤です。実行基盤が名前を出せないプレイヤーのために、ゲーム内での表示名を添えられます。

```javascript
team.joinTeam({ teamId: "red", playerName: "ゲスト123" });
```

## API

### 操作

| 関数                            | 内容                                             | 呼べるインスタンス     |
| ------------------------------- | ------------------------------------------------ | ---------------------- |
| `joinTeam(team)`                | この画面のプレイヤーをチームに参加させる         | プレイヤーの画面       |
| `leaveTeam(teamId)`             | この画面のプレイヤーをチームから脱退させる       | プレイヤーの画面       |
| `clearTeam(teamId)`             | メンバーを全員脱退させる                         | アクティブインスタンス |
| `setTeamName(teamId, teamName)` | チーム名を登録する。すでに登録があれば上書きする | すべて                 |

`joinTeam()` の `team` は、`teamId` の文字列か `{ teamId, playerName }` です。

呼べないインスタンスでは何も起きません。[使える値](#使える値)に合わない `teamId` とチーム名は無視され、コンソールに警告が出ます。

### `onTeamJoined` / `onTeamLeft`

参加・脱退を知らせる `g.Trigger` です。`{ teamId, playerId }` を受け取ります。すでに参加しているチームへの参加と、参加していないチームからの脱退では発火しません。

### `onTeamNameChanged`

チーム名が変わったことを知らせる `g.Trigger` です。`{ teamId, teamName }` を受け取ります。

### 参照

| 関数                             | 返す値                                                     |
| -------------------------------- | ---------------------------------------------------------- |
| `myTeams()`                      | この画面のプレイヤーが所属しているチーム。いなければ空配列 |
| `teams()`                        | メンバーのいるすべてのチーム                               |
| `playerTeams(playerId)`          | そのプレイヤーが所属しているチーム                         |
| `teamMembers(teamId)`            | メンバーの playerId。参加した順。チームが無ければ空配列    |
| `isTeamMember(teamId, playerId)` | メンバーなら `true`                                        |
| `teamName(teamId)`               | 登録されたチーム名。登録が無ければ `teamId`                |

チームは `{ teamId, teamName, playerIds }` の形です。

### スナップショット

| 関数                      | 内容                                                              |
| ------------------------- | ----------------------------------------------------------------- |
| `serializeState()`        | 現在の所属とチーム名を、スナップショットに含められる形で返す      |
| `deserializeState(state)` | 所属とチーム名を、`serializeState()` を呼んだ時点の状態に復元する |

```javascript
// 保存
g.game.requestSaveSnapshot(() => {
  return { snapshot: { team: team.serializeState() } };
});

// 復元（main スクリプト）
module.exports = (param) => {
  if (param.snapshot) {
    team.deserializeState(param.snapshot.team);
  }
  // ...
};
```

復元では `onTeamJoined` などは発火しません。人数などの表示は、復元したあとに `teams()` や `teamMembers()` の値で作ってください。

スナップショットの使い方は、[Akashic Engine のチュートリアル](https://akashic-games.github.io/tutorial/v3/multiplay/snapshot.html)を参照してください。

## 使える値

| 種類         | 制限                                                             |
| ------------ | ---------------------------------------------------------------- |
| `teamId`     | 半角英数字と `_` `-` `:` を 1〜32 文字。`__proto__` は使えません |
| チーム名     | 32 文字まで。空文字と改行は不可                                  |
| `playerName` | 64 文字まで。改行は不可。合わないときは無視されます              |

## 動作確認

`akashic serve` では、設定なしで参加・脱退を試せます。チームとメンバーを画面で確かめるには、[@multi-indiegame/akashic-team-serve](../akashic-team-serve) を設定してください。

## 実行基盤の連携機能

実行基盤によっては、チームの所属情報を使った独自の機能を提供していることがあります。これらはこの拡張の機能ではなく、有無や内容は実行基盤によって異なります。

参考: [みんなでゲーム! のチームチャット](https://github.com/multi-indiegame/akashic-platform/blob/main/docs/team-chat.md)

## 実行基盤を作る方は

[@multi-indiegame/akashic-team-plugin](../akashic-team-plugin) を参照してください。

## 仕様

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol) に従います。

## ライセンス

MIT
