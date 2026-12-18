# akashic-team

ゲーム内のチームを実行基盤へ伝える [Akashic Engine](https://akashic-games.github.io/) 拡張。

ゲームが「このプレイヤーは赤チーム」と伝えると、対応している実行基盤が、ゲーム画面の外でチームのメンバーを本人たちに表示します。複数のチームへの参加と、途中での脱退ができます。

## パッケージ

| パッケージ                                                                 | 使う人           | 内容                                                                              |
| -------------------------------------------------------------------------- | ---------------- | --------------------------------------------------------------------------------- |
| [@multi-indiegame/akashic-team](packages/akashic-team)                     | ゲーム開発者     | コンテンツに入れる拡張ライブラリ                                                  |
| [@multi-indiegame/akashic-team-serve](packages/akashic-team-serve)         | ゲーム開発者     | `akashic serve` で動作確認するためのバックエンド                                  |
| [@multi-indiegame/akashic-team-serve-coe](packages/akashic-team-serve-coe) | ゲーム開発者     | coe コンテンツを `akashic serve` で動作確認するためのバックエンド（experimental） |
| [@multi-indiegame/akashic-team-plugin](packages/akashic-team-plugin)       | 実行基盤の開発者 | 所属を受け取るプラグイン                                                          |

## 設計の指針

**所属を伝えられるのはアクティブインスタンスだけです。** 所属は、誰に何を見せるかを決める情報です。プレイヤーの手元で動くインスタンスからも受け付けると、相手チームに入り込めてしまいます。

**実行基盤からコンテンツへの通知はありません。** 所属を決めるのはゲームで、実行基盤の側では変更しません。

**この拡張が扱うのは所属だけです。** 所属情報を使った機能を実行基盤が提供する場合、その仕様は実行基盤が定めます。

## 開発

```sh
npm install
npm run build
npm run format
```

## 仕様

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol) に従います。

## ライセンス

MIT
