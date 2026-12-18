# @multi-indiegame/akashic-team-coe

[`@akashic-extension/coe`](https://github.com/akashic-games/coe) を使ったコンテンツで、[`@multi-indiegame/akashic-team`](../akashic-team) を動かすためのアダプタ。

**coe の `Scene` を使うコンテンツでは、このアダプタが必要です。** 無い場合、`joinTeam()` の callback が `ok: true` を返しても所属は変わらず、`onTeamJoined` も発火しません。

## インストール

拡張ライブラリ本体とアダプタを、両方とも `akashic install` してください。

```sh
akashic install @multi-indiegame/akashic-team @multi-indiegame/akashic-team-coe
```

## 使い方

`attachCoeController()` に Controller を渡します。**Scene を作る前に、一度だけ呼んでください。**

```javascript
const coe = require("@akashic-extension/coe");
const team = require("@multi-indiegame/akashic-team");
const { attachCoeController } = require("@multi-indiegame/akashic-team-coe");

const controller = new MyController();
attachCoeController(controller);

const scene = new coe.Scene({ game: g.game, controller });

// 参加ボタン。押した人の画面だけで実行される
scene.onLoad.add(() => {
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
});

team.onTeamJoined.add(({ teamId, playerId }) => {
  // 全インスタンスが同じタイミングで受け取る
});

g.game.pushScene(scene);
```

`joinTeam()` と `leaveTeam()` は `Scene` の側で呼んでください。`Controller` の中で呼ぶと、プレイヤーのいないインスタンスなので `NotSupported` になります。

`setTeamName()` は `Controller` の中でも呼べます。最初のチーム名は `Controller` で登録してください。

所属の参照を含め、ほかの使い方は [`@multi-indiegame/akashic-team`](../akashic-team) と同じです。

### コマンドの処理から通知を除く

参加・脱退とチーム名の通知は、コンテンツの `onCommandReceive` にも渡されます。知らない形のコマンドを処理できない場合は、`isTeamCommand()` で除いてください。除いても、所属とチーム名の更新には影響しません。

```javascript
const { isTeamCommand } = require("@multi-indiegame/akashic-team-coe");

scene.onCommandReceive.add((command) => {
  if (isTeamCommand(command)) return;
  dispatch(command);
});
```

Controller の `onActionReceive` にも、同じ内容が `action.data` として渡されます。同じように `isTeamCommand(action.data)` で除けます。

## 動作確認

`akashic serve` で確かめるには [`@multi-indiegame/akashic-team-serve`](../akashic-team-serve) を使ってください。

## ライセンス

MIT
