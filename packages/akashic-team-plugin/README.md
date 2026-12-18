# @multi-indiegame/akashic-team-plugin

コンテンツが [@multi-indiegame/akashic-team](../akashic-team) で伝えたチームの所属を、コンテンツ実行基盤が受け取るためのプラグイン。

実行基盤の開発者向けです。ゲームを作る方は [@multi-indiegame/akashic-team](../akashic-team) を、`akashic serve` での動作確認には [@multi-indiegame/akashic-team-serve](../akashic-team-serve) を使ってください。

## インストール

```sh
npm install @multi-indiegame/akashic-team-plugin
```

## 組み込み方

**アクティブインスタンスの `g.game.external.team` に入れます。** headless-driver の `RunnerV3` では `externalValue` に渡します。

```typescript
import { TeamPlugin } from "@multi-indiegame/akashic-team-plugin";

// 1 プレイにつき 1 つ作る
const plugin = new TeamPlugin({
  backend: {
    update(teams) {
      // [{ teamId: "red", name: "赤チーム", members: [{ playerId: "u_123", name: "たろう" }] }]
      saveTeams(playId, teams);
    },
    reject({ operation, teamId, reason }) {
      logger.warn("team request was rejected", { operation, teamId, reason });
    },
  },
});

const runner = new RunnerV3({
  executionMode: "active",
  externalValue: { team: plugin.createExternal() },
  // ...
});
```

パッシブインスタンスには入れないでください。プレイヤーが手元の操作だけで、どのチームにも参加できるようになります。

## 実行基盤が満たすこと

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md) 6.B の「実効化」として、この拡張は次を求めます。

- **所属しているチームの名前とメンバーを、そのメンバー本人に表示する。** 参加・脱退・チーム名の変更は、プレイ中に反映する
- **所属していないプレイヤーには、そのチームの名前・メンバー・存在を知らせない。** 画面に出さないだけでなく、応答にも含めない。コンテンツは、隠したい役職をチームにすることがある

## 受け取った値の扱い

- `playerId` は、実行基盤がコンテンツへ申告している in-game playerId です。コンテンツが渡した文字列をそのまま運ぶので、実在の参加者とは限りません
- メンバーの `name` は、コンテンツが申告した検証していない値です。権限の判定や本人の特定には使わず、実行基盤が確認した名前と区別できる形で表示してください
- 名前の公開に同意していないプレイヤーの、アカウント名やアカウントを特定できる id を、メンバー一覧に含めないでください
- チーム名と `name` は、テキストとしてエスケープしてください

## API

### `new TeamPlugin({ backend, limits? })`

| `backend` のメソッド | 呼ばれるとき           | 受け取る値                               |
| -------------------- | ---------------------- | ---------------------------------------- |
| `update(teams)`      | 所属が変わるたび       | 全チームの現在の状態。差分ではありません |
| `reject(rejected)`   | 要求を受け付けないとき | `{ operation, teamId, reason }`          |

`reject` は省略できますが、投稿者が確認できるログに残すことをお勧めします。コンテンツ側には、受け付けなかったことが伝わりません。

コンテンツが短い間隔で所属を変えると、`update` も同じ回数だけ呼ばれます。保存や送信の負荷が問題になる場合は、最新の状態だけを間隔を空けて処理してください。

`limits` で変えられる上限は次のとおりです。省略した項目は既定値になります。

| 項目                 | 既定値 | 対象                                                   |
| -------------------- | ------ | ------------------------------------------------------ |
| `teamsPerPlay`       | 50     | 同時に存在できるチームの数                             |
| `membershipsPerPlay` | 500    | 所属の総数。1 人が 2 チームに参加していれば 2 と数える |
| `teamNameLength`     | 16     | チーム名の文字数                                       |
| `playerIdLength`     | 64     | `playerId` の長さ                                      |
| `playerNameLength`   | 64     | コンテンツが申告する表示名の文字数                     |

### `plugin.createExternal()`

`g.game.external.team` に入れるオブジェクトを返します。

### 受け付けなかった理由

| `reason`             | 意味                                                                   |
| -------------------- | ---------------------------------------------------------------------- |
| `InvalidTeamId`      | `teamId` が形式に合わない                                              |
| `InvalidTeamName`    | チーム名が空、または制御文字を含む                                     |
| `TeamNameTooLong`    | チーム名が長い                                                         |
| `InvalidPlayerId`    | `playerId` が文字列でない、空、または長い                              |
| `InvalidPlayerName`  | 申告された表示名を使えない。**参加は受け付け、表示名だけを無視します** |
| `TeamNotFound`       | 作られていないチームに参加しようとした                                 |
| `TooManyTeams`       | チームの数の上限に達している                                           |
| `TooManyMemberships` | 所属の総数の上限に達している                                           |

## ライセンス

MIT
