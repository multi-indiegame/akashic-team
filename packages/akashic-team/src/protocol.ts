/**
 * g にも DOM にも触れない層。コンテンツ側パッケージと実行基盤向けパッケージの
 * 双方がこのファイルだけを共有する。
 *
 * 仕様: https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md
 */

/** `g.game.external` 上のキー */
export const EXTERNAL_KEY = "team";

/** チームの設定 */
export interface TeamOptions {
    /** メンバーに表示されるチーム名 */
    name: string;
}

/** チームに参加させるプレイヤー */
export interface TeamPlayer {
    /** in-game playerId（コンテンツが `ev.player.id` で観測している値） */
    playerId: string;
    /**
     * コンテンツが申告する表示名。任意。
     *
     * 実行基盤がそのプレイヤーの名前を出せないときに、メンバーを見分ける手がかりと
     * して使われることがある。検証はされない。
     */
    name?: string;
}

/**
 * 実行基盤が課す上限。
 *
 * **上限を決めるのは実行基盤**で、既定値は何も指定されなかったときに使われる。
 */
export interface TeamLimits {
    /** 1 プレイで同時に存在できるチームの数 */
    teamsPerPlay?: number;
    /** 1 プレイの所属の総数。1 人が 2 チームに所属していれば 2 と数える */
    membershipsPerPlay?: number;
    /** チーム名の長さ（コードポイント数） */
    teamNameLength?: number;
    /** playerId の長さ（UTF-16 の符号単位） */
    playerIdLength?: number;
    /** コンテンツが申告するプレイヤーの表示名の長さ（コードポイント数） */
    playerNameLength?: number;
}

/** 上限が指定されなかったときの既定値 */
export const DEFAULT_LIMITS: Required<TeamLimits> = Object.freeze({
    teamsPerPlay: 50,
    membershipsPerPlay: 500,
    teamNameLength: 16,
    playerIdLength: 64,
    playerNameLength: 64,
});

/**
 * 実行基盤が渡してきた上限を読む。
 *
 * WHY: `NaN` をそのまま採ると比較が常に偽になり、上限が効かなくなる。
 */
export function readLimit(
    limits: TeamLimits | undefined,
    name: keyof TeamLimits,
): number {
    const value = limits ? limits[name] : undefined;
    if (typeof value === "number" && isFinite(value) && value >= 0) {
        return value;
    }
    return DEFAULT_LIMITS[name];
}

/** teamId の形式。半角英数字と `_` `-` `:` を 1〜32 文字 */
export const TEAM_ID_PATTERN = /^[a-zA-Z0-9_:-]{1,32}$/;

/**
 * 形式には合うが使えない teamId。
 *
 * WHY: 実行基盤が teamId を素のオブジェクトのキーにすると、`__proto__` への代入は
 * プロパティを作らずにプロトタイプを差し替える。
 */
const RESERVED_TEAM_IDS = ["__proto__"];

export function isValidTeamId(teamId: unknown): teamId is string {
    return (
        typeof teamId === "string" &&
        RESERVED_TEAM_IDS.indexOf(teamId) < 0 &&
        TEAM_ID_PATTERN.test(teamId)
    );
}

/**
 * `g.game.external.team` に生えるオブジェクト。
 *
 * WHY: 結果を返す口を置かない。呼ばれるのはアクティブインスタンスだけで、結果を
 * 知らせる画面がない。
 */
export interface TeamExternal {
    createTeam: (teamId: string, options: TeamOptions) => void;
    deleteTeam: (teamId: string) => void;
    joinTeam: (teamId: string, player: TeamPlayer) => void;
    leaveTeam: (teamId: string, playerId: string) => void;
}

export interface FunctionSignature {
    type: "function";
    callbackProp: string | null;
}

export interface ObjectSignature {
    type: "object";
    content: { [key: string]: FunctionSignature | ObjectSignature };
}

/** `untrusted: true` の実行基盤で関数呼び出しを橋渡しするためのメタデータ */
export const UNTRUSTED_SIGNATURE: ObjectSignature = {
    type: "object",
    content: {
        createTeam: { type: "function", callbackProp: null },
        deleteTeam: { type: "function", callbackProp: null },
        joinTeam: { type: "function", callbackProp: null },
        leaveTeam: { type: "function", callbackProp: null },
    },
};
