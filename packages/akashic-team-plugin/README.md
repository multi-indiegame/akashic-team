# @multi-indiegame/akashic-team-plugin

コンテンツが [@multi-indiegame/akashic-team](../akashic-team) で要求したチームへの参加・脱退とチーム名の登録を、コンテンツ実行基盤が受け付けるためのプラグイン。

実行基盤の開発者向けです。ゲームを作る方は [@multi-indiegame/akashic-team](../akashic-team) を、`akashic serve` での動作確認には [@multi-indiegame/akashic-team-serve](../akashic-team-serve) を使ってください。

## インストール

```sh
npm install @multi-indiegame/akashic-team-plugin
```

## 組み込み方

### プレイヤーの画面

`agv.AkashicGameView` に登録します。

```typescript
import { TeamPlugin } from "@multi-indiegame/akashic-team-plugin";

view.registerExternalPlugin(
  new TeamPlugin({
    async join({ teamId, playerId, playerName }) {
      const res = await postToYourServer("/team/join", {
        playId,
        teamId,
        playerName,
      });
      return res.ok
        ? { ok: true, teamId }
        : { ok: false, teamId, reason: "LimitExceeded" };
    },
    async leave({ teamId, playerId }) {
      const res = await postToYourServer("/team/leave", { playId, teamId });
      return res.ok
        ? { ok: true, teamId }
        : { ok: false, teamId, reason: "Unknown" };
    },
    async setTeamName({ teamId, teamName }) {
      const res = await postToYourServer("/team/name", {
        playId,
        teamId,
        teamName,
      });
      return res.ok
        ? { ok: true, teamId }
        : { ok: false, teamId, reason: "Unknown" };
    },
  }),
);
```

### アクティブインスタンス

チーム名の登録だけを受け付けます。`join` と `leave` は渡さないでください。headless-driver の `RunnerV3` では `externalValue` に渡します。

```typescript
const plugin = new TeamPlugin({
  async setTeamName({ teamId, teamName }) {
    await saveTeamName(playId, teamId, teamName);
    return { ok: true, teamId };
  },
});

const runner = new RunnerV3({
  executionMode: "active",
  externalValue: { team: plugin.createExternal() },
  // ...
});
```

### 通知の注入

参加・脱退・チーム名の登録を確定したら、サーバーからプレイへ通知を注入します。**通知を注入するまで、コンテンツの中の所属とチーム名は変わりません。**

```typescript
import { buildTeamNotificationEvent } from "@multi-indiegame/akashic-team-plugin";

amflow.sendEvent(
  buildTeamNotificationEvent({ action: "joined", teamId, playerId }),
);
amflow.sendEvent(
  buildTeamNotificationEvent({ action: "named", teamId, teamName }),
);
```

## 実行基盤が満たすこと

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md) に加えて、この拡張は次を求めます。

- **参加・脱退するプレイヤーは、サーバー側の認証情報から決める。** 渡された `playerId` は照合だけに使い、一致しなければ `Unauthorized` を返す
- 所属とチーム名をサーバーに保存し、変わったときだけ通知を注入する。すでに参加しているチームへの参加、参加していないチームからの脱退、同じチーム名の登録は、通知を注入せずに `ok: true` を返す
- 確定した順番のとおりに通知を注入する
- 通知の `playerId` には、コンテンツへ申告している in-game playerId（`g.game.selfId` の値）を使う
- チーム名は最後に登録されたものを使い、登録が無ければ `teamId` を使う。登録は、メンバーでないプレイヤーとアクティブインスタンスからも受け付ける。メンバーのいないチームの名前も保存する
- チームの数、所属の数、登録できるチーム名の数、要求の頻度に上限を設け、超えたら `LimitExceeded` を返す
- 所属しているチームの名前とメンバーを、そのメンバー本人に表示し、参加・脱退とチーム名の変更をプレイ中に反映する。ほかのチームの情報は表示しない

`teamId` とチーム名の形式はプラグインが検証しますが、クライアント側の検証です。サーバーでも `isValidTeamId()` と `isValidTeamName()` で検証してください。

## 受け取った値の扱い

- `playerName` は、コンテンツが申告した検証していない値です。権限の判定や本人の特定には使わず、実行基盤が確認した名前と区別できる形で表示してください
- 名前の公開に同意していないプレイヤーの、アカウント名やアカウントを特定できる id を、メンバー一覧に含めないでください
- チーム名と `playerName` は、テキストとしてエスケープしてください

## API

### `new TeamPlugin(backend)`

| `backend` のメソッド                      | 呼ばれるとき                   |
| ----------------------------------------- | ------------------------------ |
| `join({ teamId, playerId, playerName? })` | 参加を要求されたとき           |
| `leave({ teamId, playerId })`             | 脱退を要求されたとき           |
| `setTeamName({ teamId, teamName })`       | チーム名の登録を要求されたとき |

いずれも `{ ok, teamId, reason? }` の Promise を返してください。省略したメソッドは、コンテンツからは `NotSupported` になります。`reason` は [`@multi-indiegame/akashic-team` の一覧](../akashic-team#callback-の結果)から選びます。例外を投げた場合は `Unknown` としてコンテンツに返ります。

要求は 1 つずつ、前の Promise が完了してから渡されます。完了しない Promise を返すと以降の要求が処理されないので、通信にはタイムアウトを設けてください。

形式に合わない `teamId` とチーム名は `InvalidTeam` としてコンテンツに返り、`backend` は呼ばれません。形式に合わない `playerName` は `undefined` になります。

### `plugin.createExternal()`

`g.game.external.team` に入れるオブジェクトを返します。`AkashicGameView` に登録する場合は呼ぶ必要はありません。

### `buildTeamNotificationEvent(change)`

プレイに注入する MessageEvent を返します。`change` は次のいずれかです。

- `{ action: "joined", teamId, playerId }`
- `{ action: "left", teamId, playerId }`
- `{ action: "named", teamId, teamName }`

### `decodeTeamNotification(senderPlayerId, data)`

MessageEvent がこの拡張の通知なら内容を、違えば `null` を返します。

## ライセンス

MIT
