# akashic-team

ゲーム内のチームを扱う [Akashic Engine](https://akashic-games.github.io/) 拡張。

ゲームの中でプレイヤーがチームに参加・脱退でき、チームに名前をつけられます。誰がどのチームにいるかはゲームから参照でき、対応している実行基盤では、ゲーム画面の外にもチームのメンバーが表示されます。

## パッケージ

| パッケージ                                                           | 使う人                   | 内容                                               |
| -------------------------------------------------------------------- | ------------------------ | -------------------------------------------------- |
| [@multi-indiegame/akashic-team](packages/akashic-team)               | ゲーム開発者             | コンテンツに入れる拡張ライブラリ                   |
| [@multi-indiegame/akashic-team-coe](packages/akashic-team-coe)       | coe を使うゲームの開発者 | coe コンテンツで参加・脱退を受け取るためのアダプタ |
| [@multi-indiegame/akashic-team-serve](packages/akashic-team-serve)   | ゲーム開発者             | `akashic serve` で動作確認するためのバックエンド   |
| [@multi-indiegame/akashic-team-plugin](packages/akashic-team-plugin) | 実行基盤の開発者         | 参加・脱退の要求を受け付けるプラグイン             |

## 設計の指針

**参加・脱退を要求するのは、そのプレイヤーの画面で動くインスタンスです。** 要求を実行基盤が確定すると、全インスタンスに同じタイミングで通知されます。チーム名の登録は、アクティブインスタンスを含むどのインスタンスからでも要求できます。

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
