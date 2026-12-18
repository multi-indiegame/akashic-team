/**
 * g にも DOM にも触れない層。コンテンツ側パッケージと実行基盤向けパッケージの
 * 双方がこのファイルだけを共有する。
 */

/** `g.game.external` 上のキー */
export const EXTERNAL_KEY = "team";

/** teamId の形式。半角英数字と `_` `-` `:` を 1〜32 文字 */
export const TEAM_ID_PATTERN = /^[a-zA-Z0-9_:-]{1,32}$/;

/** チーム名の長さの上限（コードポイント数） */
export const MAX_TEAM_NAME_LENGTH = 32;

/** 申告される表示名の長さの上限（コードポイント数） */
export const MAX_PLAYER_NAME_LENGTH = 64;

// ------------------------------------------------------------ 実行基盤へ渡す値

export interface TeamMember {
    /** in-game playerId */
    playerId: string;
    /** コンテンツが申告した表示名。検証していない値。申告が無ければキーごと無い */
    name?: string;
}

export interface TeamState {
    teamId: string;
    /** 登録されたチーム名。登録が無ければ teamId */
    name: string;
    /** 参加した順 */
    members: TeamMember[];
}

/** `g.game.external.team` に生えるオブジェクト */
export interface TeamExternal {
    /**
     * メンバーのいる全チームの現在の状態を伝える。所属かチーム名が変わるたびに
     * ライブラリが呼ぶ。
     */
    update: (teams: TeamState[]) => void;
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
    content: { update: { type: "function", callbackProp: null } },
};

// ------------------------------------------------------------ 使える値

/**
 * 形式には合うが使えない teamId。
 *
 * WHY: 実行基盤が teamId を素のオブジェクトのキーにすると、`__proto__` への代入は
 * プロパティを作らずにプロトタイプを差し替える。
 */
const RESERVED_TEAM_IDS = ["__proto__"];

/** 制御文字、行区切り、対になっていないサロゲート */
const UNPRINTABLE =
    /[\u0000-\u001f\u007f-\u009f\u2028\u2029]|[\ud800-\udbff](?![\udc00-\udfff])|(?:^|[^\ud800-\udbff])[\udc00-\udfff]/;

export function isValidTeamId(teamId: unknown): teamId is string {
    return (
        typeof teamId === "string" &&
        RESERVED_TEAM_IDS.indexOf(teamId) < 0 &&
        TEAM_ID_PATTERN.test(teamId)
    );
}

export function isValidTeamName(teamName: unknown): teamName is string {
    return isPrintable(teamName, MAX_TEAM_NAME_LENGTH);
}

export function isValidPlayerId(playerId: unknown): playerId is string {
    return typeof playerId === "string" && playerId !== "";
}

/** 申告された表示名を、渡してよい値に揃える。使えない値は申告なしとして扱う */
export function normalizePlayerName(playerName: unknown): string | undefined {
    return isPrintable(playerName, MAX_PLAYER_NAME_LENGTH)
        ? playerName
        : undefined;
}

function isPrintable(value: unknown, maxLength: number): value is string {
    return (
        typeof value === "string" &&
        value.trim() !== "" &&
        !UNPRINTABLE.test(value) &&
        Array.from(value).length <= maxLength
    );
}
