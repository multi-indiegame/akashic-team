# @multi-indiegame/akashic-team

ゲーム内のチームを扱うための Akashic Engine 拡張ライブラリ（コンテンツ側）。

プレイヤーがチームに参加・脱退でき、誰がどのチームにいるかをゲームから参照できます。対応している実行基盤では、ゲーム画面の外にもチームのメンバーが本人たちに表示されます。1 人が複数のチームに参加できます。

チームの範囲は 1 回のプレイの中だけです。プレイが終わるとチームも無くなります。

**この拡張に対応していない実行基盤では、チームに参加できません。** `joinTeam()` は `NotSupported` を返し、所属は変わりません。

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

```javascript
const team = require("@multi-indiegame/akashic-team");

// 表示するチーム名を登録する
if (g.game.isActiveInstance()) {
  team.setTeamName("red", "赤チーム");
}

// 参加ボタン。ローカルエンティティなので、押した人の画面だけで実行される
const joinButton = new g.FilledRect({
  scene,
  local: true,
  touchable: true,
  cssColor: "red",
  width: 120,
  height: 40,
});
joinButton.onPointDown.add(() => {
  team.joinTeam("red");
});
scene.append(joinButton);

// 参加・脱退が成立した。全インスタンスが同じタイミングで受け取る
team.onTeamJoined.add(({ teamId, playerId }) => {
  // redCountLabel は人数を表示する g.Label
  redCountLabel.text = `赤: ${team.teamMembers("red").length}人`;
  redCountLabel.invalidate();
});
team.onTeamLeft.add(({ teamId, playerId }) => {
  // ...
});
```

チームを作る・削除する操作はありません。メンバーが 1 人でもいればチームがあり、全員が脱退すると無くなります。

### 参加・脱退するのは、呼んだ画面のプレイヤー

`joinTeam()` と `leaveTeam()` に playerId は渡しません。**実行した画面のプレイヤー（`g.game.selfId`）が参加・脱退します。**

全員の画面で実行される場所で呼ぶと、全員が参加します。特定のプレイヤーだけを参加させるときは、上の例のようにローカルエンティティから呼ぶか、`g.game.selfId` と比べてください。

```javascript
scene.onMessage.add((ev) => {
  if (ev.data.type === "join-red" && ev.player.id === g.game.selfId) {
    team.joinTeam("red");
  }
});
```

ゲームがチーム分けを決めるときも、各プレイヤーの画面で自分のチームに参加させます。

```javascript
// assignments は全インスタンスで同じ内容の { playerId: teamId }
const teamId = assignments[g.game.selfId];
if (teamId) {
  team.joinTeam(teamId);
}
```

アクティブインスタンスのように、プレイヤーのいないインスタンスでは何も起きません。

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

何度でも変更でき、最後に登録した名前になります。全員が脱退しても、登録した名前は残ります。変更を受け取って画面を更新するには、[`onTeamNameChanged`](#onteamnamechanged) を使ってください。

> **プレイヤーの画面からチーム名を変更するときは、ローカルイベント（ローカルエンティティのボタンが押されたときなど）をきっかけにしてください。** それ以外の場所で変更すると、途中参加やリロードのときに、意図しないタイミングで名前が上書きされます。

### ゲームの状態は `onTeamJoined` / `onTeamLeft` で変える

`joinTeam()` を呼んだ時点では、まだ参加していません。得点表への追加や人数の更新は、`onTeamJoined` と `onTeamLeft` の中で行ってください。

|                                                                                 | 性質                                               | 使いみち                             |
| ------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------ |
| `onTeamJoined` / `onTeamLeft` / `onTeamNameChanged`                             | 全インスタンスが同じタイミングで同じ内容を受け取る | ゲームの状態の変更                   |
| `teams()` / `playerTeams()` / `teamMembers()` / `isTeamMember()` / `teamName()` | 全インスタンスで同じ結果になる                     | ゲームの進行、勝敗の判定             |
| `joinTeam()` などの callback、`myTeams()`、`isSupported()`                      | ローカル。インスタンスごとに結果が異なる           | ボタンの表示など、その画面だけの表示 |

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

### 脱退とチームの解散

```javascript
team.leaveTeam("red");
```

プレイヤーがゲームから離れても、自動では脱退しません。チームをまとめて解散するときは、全員の画面で実行される場所で `leaveTeam()` を呼んでください。画面を閉じているプレイヤーは脱退しないので、進行から外すプレイヤーはゲーム側でも管理してください。

## メンバーに表示される情報

実行基盤の画面でチームのメンバーが見られるのは、自分が所属するチームの名前とメンバーです。メンバーの名前を決めるのは実行基盤です。実行基盤が名前を出せないプレイヤーのために、ゲーム内での表示名を添えられます。

```javascript
team.joinTeam({ teamId: "red", playerName: "ゲスト123" });
```

## API

### `joinTeam(team, callback?)`

実行した画面のプレイヤーをチームに参加させます。`team` は `teamId` の文字列か、次のオブジェクトです。

| 項目         | 内容                                                                               |
| ------------ | ---------------------------------------------------------------------------------- |
| `teamId`     | チームを区別する id                                                                |
| `playerName` | 実行基盤がプレイヤーの名前を出せないときの表示名。省略できます。通知には載りません |

### `leaveTeam(teamId, callback?)`

実行した画面のプレイヤーをチームから脱退させます。

### `setTeamName(teamId, teamName, callback?)`

チーム名を登録します。すでに登録があれば上書きします。

### callback の結果

`{ ok, teamId, reason? }` を受け取ります。すでに参加しているチームへの参加、参加していないチームからの脱退、同じ名前の登録も `ok: true` になります。このとき `onTeamJoined` などは発火しません。

| `reason`        | 意味                                                                             |
| --------------- | -------------------------------------------------------------------------------- |
| `NotSupported`  | 対応していない実行基盤、またはプレイヤーのいないインスタンスで参加・脱退を呼んだ |
| `InvalidTeam`   | `teamId` か `teamName` が[使える値](#使える値)に合わない                         |
| `Unauthorized`  | 実行基盤が認めなかった                                                           |
| `LimitExceeded` | 実行基盤が設けている上限（チームの数、要求の頻度など）に達した                   |
| `Unknown`       | 上のいずれにも当てはまらない、または理由が分からない                             |

### `isSupported()`

このインスタンスから参加・脱退できるかを返します。参加ボタンを出すかどうかの判断に使えます。アクティブインスタンスでは、`setTeamName()` を使えるときも `false` になります。

### `onTeamJoined` / `onTeamLeft`

参加・脱退の成立を知らせる `g.Trigger` です。`{ teamId, playerId }` を受け取ります。

実行基盤の側で確定した参加・脱退も通知されることがあります。`joinTeam()` や `leaveTeam()` を呼んだかどうかに関わらず、両方のハンドラを登録してください。

### `onTeamNameChanged`

チーム名が変わったことを知らせる `g.Trigger` です。`{ teamId, teamName }` を受け取ります。

### 所属とチーム名の参照

| 関数                             | 返す値                                                     |
| -------------------------------- | ---------------------------------------------------------- |
| `myTeams()`                      | この画面のプレイヤーが所属しているチーム。いなければ空配列 |
| `teams()`                        | すべてのチーム                                             |
| `playerTeams(playerId)`          | そのプレイヤーが所属しているチーム                         |
| `teamMembers(teamId)`            | メンバーの playerId。参加した順。チームが無ければ空配列    |
| `isTeamMember(teamId, playerId)` | メンバーなら `true`                                        |
| `teamName(teamId)`               | 登録されたチーム名。登録が無ければ `teamId`                |

チームは `{ teamId, teamName, playerIds }` の形です。

## 使える値

| 種類         | 制限                                                             |
| ------------ | ---------------------------------------------------------------- |
| `teamId`     | 半角英数字と `_` `-` `:` を 1〜32 文字。`__proto__` は使えません |
| `teamName`   | 32 文字まで。空文字と改行は不可                                  |
| `playerName` | 64 文字まで。改行は不可。合わないときは無視されます              |

## 制限

- **スナップショットから起動したインスタンスには、それより前の参加・脱退とチーム名が反映されません。** スナップショットを使うコンテンツでは、`teams()` の結果をスナップショットに保存し、所属をゲーム側の変数で管理してください

## 動作確認

`akashic serve` で確かめるには、[@multi-indiegame/akashic-team-serve](../akashic-team-serve) を設定してください。設定しない場合、`joinTeam()` はつねに `NotSupported` を返します。

## 実行基盤の連携機能

実行基盤によっては、チームの所属情報を使った独自の機能を提供していることがあります。これらはこの拡張の機能ではなく、有無や内容は実行基盤によって異なります。

参考: [みんなでゲーム! のチームチャット](https://github.com/multi-indiegame/akashic-platform/blob/main/docs/team-chat.md)

## 実行基盤を作る方は

[@multi-indiegame/akashic-team-plugin](../akashic-team-plugin) を参照してください。

## 仕様

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol) に従います。

## ライセンス

MIT
