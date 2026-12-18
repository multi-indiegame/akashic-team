# @multi-indiegame/akashic-team-plugin

コンテンツが [@multi-indiegame/akashic-team](../akashic-team) で要求したチームへの参加・脱退を、コンテンツ実行基盤が受け付けるためのプラグイン。

実行基盤の開発者向けです。ゲームを作る方は [@multi-indiegame/akashic-team](../akashic-team) を、`akashic serve` での動作確認には [@multi-indiegame/akashic-team-serve](../akashic-team-serve) を使ってください。

## インストール

```sh
npm install @multi-indiegame/akashic-team-plugin
```

## 組み込み方

プレイヤーの画面で動かす `agv.AkashicGameView` に登録します。

```typescript
import { TeamPlugin } from "@multi-indiegame/akashic-team-plugin";

view.registerExternalPlugin(
  new TeamPlugin({
    async join({ teamId, teamName, playerId, playerName }) {
      const res = await postToYourServer("/team/join", {
        playId,
        teamId,
        teamName,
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
  }),
);
```

参加・脱退を確定したら、サーバーからプレイへ通知を注入します。**通知を注入するまで、コンテンツの中の所属は変わりません。**

```typescript
import { buildTeamNotificationEvent } from "@multi-indiegame/akashic-team-plugin";

amflow.sendEvent(
  buildTeamNotificationEvent("joined", { teamId, teamName, playerId }),
);
```

## 実行基盤が満たすこと

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md) に加えて、この拡張は次を求めます。

- **参加・脱退するプレイヤーは、サーバー側の認証情報から決める。** 渡された `playerId` は照合だけに使い、一致しなければ `Unauthorized` を返す
- 所属をサーバーに保存し、所属が変わったときだけ通知を注入する。すでに参加しているチームへの参加と、参加していないチームからの脱退は、通知を注入せずに `ok: true` を返す
- 確定した順番のとおりに通知を注入する
- 通知の `playerId` には、コンテンツへ申告している in-game playerId（`g.game.selfId` の値）を使う
- チーム名は、チームがある間は最初の参加で渡されたものを使う。メンバーがいなくなったらチームを無くす
- チームの数、所属の数、参加・脱退の頻度に上限を設け、超えたら `LimitExceeded` を返す
- 所属しているチームの名前とメンバーを、そのメンバー本人に表示し、参加・脱退をプレイ中に反映する。ほかのチームの情報は表示しない

`teamId` とチーム名の形式はプラグインが検証しますが、クライアント側の検証です。サーバーでも `isValidTeamId()` と `isValidTeamName()` で検証してください。

## 受け取った値の扱い

- `playerName` は、コンテンツが申告した検証していない値です。権限の判定や本人の特定には使わず、実行基盤が確認した名前と区別できる形で表示してください
- 名前の公開に同意していないプレイヤーの、アカウント名やアカウントを特定できる id を、メンバー一覧に含めないでください
- チーム名と `playerName` は、テキストとしてエスケープしてください

## API

### `new TeamPlugin(backend)`

| `backend` のメソッド                                | 呼ばれるとき         |
| --------------------------------------------------- | -------------------- |
| `join({ teamId, teamName, playerId, playerName? })` | 参加を要求されたとき |
| `leave({ teamId, playerId })`                       | 脱退を要求されたとき |

どちらも `{ ok, teamId, reason? }` の Promise を返してください。`reason` は [`@multi-indiegame/akashic-team` の一覧](../akashic-team#callback-の結果)から選びます。例外を投げた場合は `Unknown` としてコンテンツに返ります。

要求は 1 つずつ、前の Promise が完了してから渡されます。完了しない Promise を返すと以降の要求が処理されないので、通信にはタイムアウトを設けてください。

形式に合わない `teamId` とチーム名は `InvalidTeam` としてコンテンツに返り、`backend` は呼ばれません。形式に合わない `playerName` は `undefined` になります。

### `buildTeamNotificationEvent(action, { teamId, teamName, playerId })`

プレイに注入する MessageEvent を返します。`action` は `"joined"` か `"left"` です。

### `decodeTeamNotification(senderPlayerId, data)`

MessageEvent がこの拡張の通知なら内容を、違えば `null` を返します。

## ライセンス

MIT
