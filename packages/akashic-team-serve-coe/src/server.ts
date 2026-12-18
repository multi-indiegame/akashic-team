/**
 * coe コンテンツ用の、akashic serve 向け team バックエンド（サーバ側）。
 *
 * ゲーム開発者が sandbox.config.js の `server.external` から参照する。
 * @multi-indiegame/akashic-team-serve との違いは、チームの情報を MessageEvent ではなく
 * OperationEvent でブラウザ側へ運ぶことだけ。
 */
import createTeamExternal = require("@multi-indiegame/akashic-team-serve/server.js");

type TeamServeCoeOptions = Omit<createTeamExternal.Options, "transport">;

/** akashic serve に渡す external を作る */
function createTeamExternalForCoe() {
    return createTeamExternal({ transport: "operation" });
}

namespace createTeamExternalForCoe {
    export type Options = TeamServeCoeOptions;

    /**
     * 設定を渡す。**sandbox.config.js の中で呼ぶこと。**
     *
     * 指定したキーだけが変わる。プレイを作り直すと反映される。
     */
    export function configure(options: Options): void {
        createTeamExternal.configure(options);
    }
}

// WHY: `export default` だと exports.default に入り、akashic serve から呼べない
export = createTeamExternalForCoe;
