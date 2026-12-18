import {
    EXTERNAL_KEY,
    TeamExternal,
    TeamOptions,
    TeamPlayer,
} from "./protocol";

export {
    DEFAULT_LIMITS,
    TEAM_ID_PATTERN,
    TeamLimits,
    TeamOptions,
    TeamPlayer,
    isValidTeamId,
} from "./protocol";

/*
 * WHY: lib に DOM を含めていないので console の型が無い。設定ミスを知らせる
 * 警告にだけ使うので、必要な形だけをここで宣言する。
 */
declare const console: { warn?: (...data: unknown[]) => void } | undefined;

function findExternal(): TeamExternal | null {
    const external = g.game.external as { [key: string]: unknown } | undefined;
    if (!external) {
        return null;
    }
    const found = external[EXTERNAL_KEY] as TeamExternal | undefined;
    if (
        !found ||
        typeof found.createTeam !== "function" ||
        typeof found.deleteTeam !== "function" ||
        typeof found.joinTeam !== "function" ||
        typeof found.leaveTeam !== "function"
    ) {
        return null;
    }
    return found;
}

function canDetectActiveInstance(): boolean {
    const game = g.game as unknown as { isActiveInstance?: () => boolean };
    return typeof game.isActiveInstance === "function";
}

let _warnedAboutDetection = false;

function warnIfCannotDetect(): void {
    if (_warnedAboutDetection) {
        return;
    }
    _warnedAboutDetection = true;
    if (typeof console !== "undefined" && console && console.warn) {
        console.warn(
            "[akashic-team] この実行基盤では g.game.isActiveInstance() が" +
                "使えないため、チームの所属を伝えられません。" +
                "Akashic Engine の版を上げてください。",
        );
    }
}

/**
 * 伝える先の external を返す。伝えられないインスタンスでは null。
 *
 * WHY: 所属はメンバーにだけ見せる情報の範囲を決める。プレイヤーの手元で動く
 * インスタンスからの呼び出しを通すと、本人の操作だけでどのチームにも入れてしまう。
 */
function findReportableExternal(): TeamExternal | null {
    const external = findExternal();
    if (!external) {
        return null;
    }
    if (!canDetectActiveInstance()) {
        warnIfCannotDetect();
        return null;
    }
    return g.game.isActiveInstance() ? external : null;
}

/**
 * このインスタンスからチームの所属を伝えられるか。
 *
 * **結果はローカル。** 同じ実行基盤の上でも、アクティブインスタンスでは true、
 * プレイヤーの画面では false になる。**ゲーム状態をこれで分岐させないこと。**
 */
export function isSupported(): boolean {
    return (
        findExternal() !== null &&
        canDetectActiveInstance() &&
        g.game.isActiveInstance()
    );
}

/**
 * チームを作る。すでにある teamId を渡すと、所属はそのままでチーム名を更新する。
 *
 * ほかの関数と同じく、アクティブインスタンスで実行されたときにだけ伝わる。
 * 全インスタンスで実行してもよい。
 */
export function createTeam(teamId: string, options: TeamOptions): void {
    const external = findReportableExternal();
    if (external) {
        external.createTeam(teamId, options);
    }
}

/** チームを削除する。メンバーは全員脱退する */
export function deleteTeam(teamId: string): void {
    const external = findReportableExternal();
    if (external) {
        external.deleteTeam(teamId);
    }
}

/**
 * プレイヤーをチームに参加させる。1 人が複数のチームに参加できる。
 *
 * 先に {@link createTeam} で作ったチームにだけ参加できる。すでに参加している
 * プレイヤーを渡すと、name があるときだけ表示名を更新する。
 *
 * **playerId には `ev.player.id` の値を渡すこと。** `ev.data` に入れて送られた id は、
 * 送信者がほかのプレイヤーの id に書き換えられる。
 */
export function joinTeam(teamId: string, player: string | TeamPlayer): void {
    const external = findReportableExternal();
    if (external) {
        external.joinTeam(
            teamId,
            typeof player === "string" ? { playerId: player } : player,
        );
    }
}

/** プレイヤーをチームから脱退させる。参加していなければ何もしない */
export function leaveTeam(teamId: string, playerId: string): void {
    const external = findReportableExternal();
    if (external) {
        external.leaveTeam(teamId, playerId);
    }
}
