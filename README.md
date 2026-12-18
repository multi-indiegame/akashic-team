# akashic-team

ゲーム内のチームを扱う [Akashic Engine](https://akashic-games.github.io/) 拡張。

ゲームの中でプレイヤーがチームに参加・脱退でき、チームに名前をつけられます。誰がどのチームにいるかはゲームから参照でき、対応している実行基盤では、ゲーム画面の外にもチームのメンバーが表示されます。

## パッケージ

| パッケージ                                                           | 使う人                   | 内容                                                 |
| -------------------------------------------------------------------- | ------------------------ | ---------------------------------------------------- |
| [@multi-indiegame/akashic-team](packages/akashic-team)               | ゲーム開発者             | コンテンツに入れる拡張ライブラリ                     |
| [@multi-indiegame/akashic-team-coe](packages/akashic-team-coe)       | coe を使うゲームの開発者 | coe コンテンツで拡張ライブラリを動かすためのアダプタ |
| [@multi-indiegame/akashic-team-serve](packages/akashic-team-serve)   | ゲーム開発者             | `akashic serve` で動作確認するためのバックエンド     |
| [@multi-indiegame/akashic-team-plugin](packages/akashic-team-plugin) | 実行基盤の開発者         | 所属を受け取るプラグイン                             |

## 設計の指針

**所属は、受信したイベントだけから決まります。** 参加・脱退は MessageEvent として全インスタンスに送られ、どのインスタンスも同じ所属になります。途中参加やリロードでも再現できます。

**所属を決めるのはゲームです。** 実行基盤はアクティブインスタンスから現在の所属を受け取るだけで、変更しません。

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
