/**
 * akashic serve 用の team バックエンド（サーバ側）。
 *
 * ゲーム開発者が sandbox.config.js の `server.external` から参照する。ブラウザ側
 * （`client.external`）はパッケージ名そのものが指す lib/index.js のほう。
 *
 * WHY: akashic serve は `server.external` に書かれたパスを require し、その
 * `module.exports` を引数なしで呼んで、戻り値をアクティブインスタンスの
 * `g.game.external.<名前>` に入れる。
 */
import {
    RejectedTeamRequest,
    Team,
    TeamBackend,
    TeamLimits,
    TeamPlugin,
} from "@multi-indiegame/akashic-team-plugin";
import { DEFAULT_OPERATION_CODE, SnapshotTransport } from "./channel";
import { SnapshotSender } from "./playlog";
import { resolveServeOrigin } from "./serve-origin";

class ServeBackend implements TeamBackend {
    _sender: SnapshotSender;

    constructor(sender: SnapshotSender) {
        this._sender = sender;
    }

    update(teams: Team[]): void {
        // WHY: playerId もチーム名もコンテンツが決めた文字列なので、JSON の形で出して
        // ログの行を偽装されないようにする
        console.log(
            `[akashic-team-serve] ${
                teams.length === 0
                    ? "チームはありません"
                    : teams.map(describeTeam).join(" / ")
            }`,
        );
        this._sender.send(teams);
    }

    reject(rejected: RejectedTeamRequest): void {
        console.warn(
            `[akashic-team-serve] ${rejected.operation}() の指定を受け付けませんでした ` +
                `(teamId: ${rejected.teamId}, reason: ${rejected.reason})`,
        );
    }
}

function describeTeam(team: Team): string {
    const members = team.members.map((member) =>
        JSON.stringify(member.name ?? member.playerId),
    );
    return `${JSON.stringify(team.name)} (${team.teamId}): ${members.join(", ") || "メンバーなし"}`;
}

interface TeamServeOptions {
    /** akashic serve の待ち受け先。省略すると cli-serve の設定から拾う */
    serveOrigin?: string;
    /** 本番の実行基盤に合わせて上限を試したいときに指定する */
    limits?: TeamLimits;
    /**
     * チームの情報をブラウザ側へ運ぶ playlog イベントの種別。既定は `message`。
     *
     * 通常は指定しない。`@multi-indiegame/akashic-team-serve-coe` が `operation` を渡す。
     */
    transport?: SnapshotTransport;
    /**
     * `transport` が `operation` のときの操作プラグインコード。
     * コンテンツの操作プラグインと番号が衝突するときに変える。
     */
    operationCode?: number;
}

function readOperationCode(specified: number | undefined): number {
    if (specified === undefined) {
        return DEFAULT_OPERATION_CODE;
    }
    if (Number.isSafeInteger(specified) && specified >= 0) {
        return specified;
    }
    console.warn(
        `[akashic-team-serve] 操作プラグインコードには 0 以上の整数を指定してください（${JSON.stringify(specified)}）。` +
            `既定の ${DEFAULT_OPERATION_CODE} を使います`,
    );
    return DEFAULT_OPERATION_CODE;
}

/**
 * WHY: akashic serve はこのモジュールを引数なしで呼ぶので、設定は先に受け取って
 * おく。sandbox.config.js から require したものと同じインスタンスになる。
 */
let _configured: TeamServeOptions = {};

/**
 * akashic serve に渡す external を作る。
 *
 * akashic serve からは引数なしで呼ばれる。引数は `configure()` の指定より優先する。
 */
function createTeamExternal(overrides: TeamServeOptions = {}) {
    const options = { ..._configured, ...overrides };
    const origin = resolveServeOrigin(options.serveOrigin);
    const transport = options.transport ?? "message";
    const operationCode = readOperationCode(options.operationCode);
    const plugin = new TeamPlugin({
        backend: new ServeBackend(
            new SnapshotSender(origin, transport, operationCode),
        ),
        limits: options.limits,
    });
    console.log(
        "[akashic-team-serve] チームの所属を受け取ります。" +
            "akashic serve の画面の「チーム」タブで確認できます。",
    );
    console.log(
        `[akashic-team-serve] 送信先: ${origin.protocol}://${origin.hostname}:${origin.port}`,
    );
    if (transport === "operation") {
        console.log(
            `[akashic-team-serve] 使用する操作プラグインコード: ${operationCode}`,
        );
    }
    return plugin.createExternal();
}

namespace createTeamExternal {
    export type Options = TeamServeOptions;

    /**
     * 設定を渡す。**sandbox.config.js の中で呼ぶこと。**
     *
     * 指定したキーだけが変わる。プレイを作り直すと反映される。
     */
    export function configure(options: Options): void {
        _configured = { ..._configured, ...options };
    }
}

// WHY: `export default` だと exports.default に入り、akashic serve から呼べない
export = createTeamExternal;
