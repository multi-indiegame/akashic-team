# @multi-indiegame/akashic-team-plugin

コンテンツが [@multi-indiegame/akashic-team](../akashic-team) で扱うチームの所属を、コンテンツ実行基盤が受け取るためのプラグイン。

実行基盤の開発者向けです。ゲームを作る方は [@multi-indiegame/akashic-team](../akashic-team) を、`akashic serve` での動作確認には [@multi-indiegame/akashic-team-serve](../akashic-team-serve) を使ってください。

## インストール

```sh
npm install @multi-indiegame/akashic-team-plugin
```

## 組み込み方

**アクティブインスタンスの `g.game.external.team` に入れます。** headless-driver の `RunnerV3` では `externalValue` に渡します。

```typescript
import { TeamPlugin } from "@multi-indiegame/akashic-team-plugin";

const plugin = new TeamPlugin({
  update(teams) {
    // [{ teamId: "red", name: "赤チーム", members: [{ playerId: "u_123", name: "たろう" }] }]
    saveTeams(playId, teams);
  },
});

const runner = new RunnerV3({
  executionMode: "active",
  externalValue: { team: plugin.createExternal() },
  // ...
});
```

所属を決めるのはコンテンツです。参加・脱退はコンテンツの中の MessageEvent で確定し、実行基盤には結果だけが伝わります。実行基盤からコンテンツへの通知はありません。

## 実行基盤が満たすこと

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md) 6.B の「実効化」として、この拡張は次を求めます。

- **所属しているチームの名前とメンバーを、そのメンバー本人に表示する。** 参加・脱退・チーム名の変更は、プレイ中に反映する
- 所属していないチームの情報は表示しない

## 受け取った値の扱い

- `playerId` は、実行基盤がコンテンツへ申告している in-game playerId です。コンテンツが渡した文字列なので、実在の参加者とは限りません
- メンバーの `name` は、コンテンツが申告した検証していない値です。権限の判定や本人の特定には使わず、実行基盤が確認した名前と区別できる形で表示してください
- 名前の公開に同意していないプレイヤーの、アカウント名やアカウントを特定できる id を、メンバー一覧に含めないでください
- チーム名と `name` は、テキストとしてエスケープしてください
- チームとメンバーの数に上限はありません。保存や送信の量を抑えるには、実行基盤の側で切り詰めてください

## API

### `new TeamPlugin(backend)`

`backend.update(teams)` は、所属かチーム名が変わるたびに呼ばれます。受け取る値は、メンバーのいる全チームの現在の状態です。差分ではないので、前の内容と置き換えてください。全員が脱退すると空配列になります。

短い間隔で所属が変わると、`update` も同じ回数だけ呼ばれます。保存や送信の負荷が問題になる場合は、最新の状態だけを間隔を空けて処理してください。

| 項目                 | 内容                                           |
| -------------------- | ---------------------------------------------- |
| `teamId`             | チームの id。`TEAM_ID_PATTERN` に合う文字列    |
| `name`               | チーム名。登録が無ければ `teamId`              |
| `members[].playerId` | メンバーの playerId。参加した順                |
| `members[].name`     | コンテンツが申告した表示名。申告が無ければ無し |

形式に合わないチームとメンバーは、除いてから渡されます。

### `plugin.createExternal()`

`g.game.external.team` に入れるオブジェクトを返します。

## ライセンス

MIT
