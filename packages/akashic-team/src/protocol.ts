/**
 * g にも DOM にも触れない層。コンテンツ側パッケージと実行基盤向けパッケージの
 * 双方がこのファイルだけを共有する。
 *
 * 仕様: https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md
 */

import type { MessageEvent } from "@akashic/playlog";

/**
 * 通知イベントの発行者として使う予約 playerId。
 *
 * WHY: XML の名前空間 URI と同じ扱いで、実行基盤の運営者が誰であってもこの文字列の
 * まま注入する。自分の org 名に置き換えると、その基盤の上でコンテンツが通知を
 * 受け取れなくなる。
 */
export const RESERVED_PLAYER_ID = ":multi-indiegame";

/** `g.game.external` 上のキー */
export const EXTERNAL_KEY = "team";

/** 通知イベントの type */
export const NOTIFICATION_TYPE = "@multi-indiegame/akashic-team";

/** この type の payload の版。受信側は完全一致のものだけ採用する */
export const NOTIFICATION_VERSION = 1;

/**
 * playlog.EventCode.Message
 *
 * WHY: EventCode は const enum で、import type では値として参照できないので数値で持つ。
 */
const EVENT_CODE_MESSAGE = 32;

/** 参加するチーム */
export interface TeamTarget {
    teamId: string;
    /**
     * コンテンツが申告する、参加するプレイヤーの表示名。任意。
     *
     * 実行基盤がそのプレイヤーの名前を出せないときに、メンバーを見分ける手がかりと
     * して使われることがある。通知には載らない。
     */
    playerName?: string;
}

/** 要求が成立しなかった理由 */
export type TeamResultReason =
    /**
     * この拡張に対応していない実行基盤か、プレイヤーのいないインスタンス
     * （アクティブインスタンスなど）での参加・脱退。ライブラリが返す
     */
    | "NotSupported"
    /** teamId かチーム名が使えない値だった */
    | "InvalidTeam"
    /** 実行基盤が認めなかった */
    | "Unauthorized"
    /** 実行基盤が設けている件数上限・レート制限に達した */
    | "LimitExceeded"
    /** 上のいずれにも当てはまらない、または理由が分からない */
    | "Unknown";

export interface TeamResult {
    ok: boolean;
    teamId: string;
    reason?: TeamResultReason;
}

/** `g.game.external.team.join` に渡す引数 */
export interface JoinRequest {
    teamId: string;
    /** 参加するプレイヤー。ライブラリが `g.game.selfId` を入れる */
    playerId: string;
    playerName?: string;
    callback: (result: TeamResult) => void;
}

/** `g.game.external.team.leave` に渡す引数 */
export interface LeaveRequest {
    teamId: string;
    /** 脱退するプレイヤー。ライブラリが `g.game.selfId` を入れる */
    playerId: string;
    callback: (result: TeamResult) => void;
}

/** `g.game.external.team.setTeamName` に渡す引数 */
export interface SetTeamNameRequest {
    teamId: string;
    teamName: string;
    callback: (result: TeamResult) => void;
}

/**
 * `g.game.external.team` に生えるオブジェクト。
 *
 * アクティブインスタンスでは `setTeamName` だけが生える。
 */
export interface TeamExternal {
    join?: (request: JoinRequest) => void;
    leave?: (request: LeaveRequest) => void;
    setTeamName?: (request: SetTeamNameRequest) => void;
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
        join: { type: "function", callbackProp: "arguments[0].callback" },
        leave: { type: "function", callbackProp: "arguments[0].callback" },
        setTeamName: {
            type: "function",
            callbackProp: "arguments[0].callback",
        },
    },
};

// ------------------------------------------------------------ 使える値

/** teamId の形式。半角英数字と `_` `-` `:` を 1〜32 文字 */
export const TEAM_ID_PATTERN = /^[a-zA-Z0-9_:-]{1,32}$/;

/** チーム名の長さの上限（コードポイント数） */
export const MAX_TEAM_NAME_LENGTH = 32;

/** 申告される表示名の長さの上限（コードポイント数） */
export const MAX_PLAYER_NAME_LENGTH = 64;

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

// ------------------------------------------------------------ 通知

/** 参加・脱退の成立。コンテンツが受け取る値 */
export interface TeamMembership {
    teamId: string;
    playerId: string;
}

/** チーム名の登録の成立。コンテンツが受け取る値 */
export interface TeamNaming {
    teamId: string;
    teamName: string;
}

/** 実行基盤が確定した変化 */
export type TeamChange =
    | ({ action: "joined" | "left" } & TeamMembership)
    | ({ action: "named" } & TeamNaming);

export type TeamNotificationPayload = TeamChange & {
    type: string;
    version: number;
};

/**
 * playlog の MessageEvent。
 *
 * WHY: AMFlow の sendEvent などへそのまま渡せるよう playlog の型に合わせる。
 */
export type NotificationEvent = MessageEvent;

/**
 * 実行基盤が参加・脱退・チーム名の登録の確定時に注入するイベントを組み立てる。
 *
 * `playerId` は実行基盤がコンテンツへ申告している in-game playerId
 * （コンテンツが `ev.player.id` で観測している値）を渡すこと。
 */
export function buildTeamNotificationEvent(
    change: TeamChange,
): NotificationEvent {
    const envelope = { type: NOTIFICATION_TYPE, version: NOTIFICATION_VERSION };
    const payload: TeamNotificationPayload =
        change.action === "named"
            ? {
                  ...envelope,
                  action: change.action,
                  teamId: change.teamId,
                  teamName: change.teamName,
              }
            : {
                  ...envelope,
                  action: change.action,
                  teamId: change.teamId,
                  playerId: change.playerId,
              };
    return [EVENT_CODE_MESSAGE, 0, RESERVED_PLAYER_ID, payload];
}

/** 受信した MessageEvent が自分宛の通知かを判定する。宛先違い・版違いは null */
export function decodeTeamNotification(
    senderPlayerId: string | null | undefined,
    data: unknown,
): TeamNotificationPayload | null {
    if (senderPlayerId !== RESERVED_PLAYER_ID) {
        return null;
    }
    if (!data || typeof data !== "object") {
        return null;
    }
    const { type, version, action, teamId, teamName, playerId } = data as {
        [key: string]: unknown;
    };
    if (
        type !== NOTIFICATION_TYPE ||
        version !== NOTIFICATION_VERSION ||
        !isValidTeamId(teamId)
    ) {
        return null;
    }
    if (action === "named") {
        return isValidTeamName(teamName)
            ? { type, version, action, teamId, teamName }
            : null;
    }
    if (action === "joined" || action === "left") {
        return typeof playerId === "string" && playerId !== ""
            ? { type, version, action, teamId, playerId }
            : null;
    }
    return null;
}

// ------------------------------------------------------------ 所属の状態

export interface Team {
    teamId: string;
    /** 登録されたチーム名。登録が無ければ teamId */
    teamName: string;
    /** メンバーの in-game playerId。参加した順 */
    playerIds: string[];
}

/**
 * 通知を積み上げた所属とチーム名の状態。
 *
 * チームは最初の参加ででき、メンバーがいなくなると無くなる。チーム名は teamId への
 * 紐づけで、メンバーがいなくても残る。
 */
export class TeamStore {
    _members: Map<string, string[]> = new Map();
    _names: Map<string, string> = new Map();

    /** 通知を取り込む。状態が変わったときだけ true を返す */
    apply(change: TeamChange): boolean {
        const { teamId } = change;
        if (change.action === "named") {
            if (this.nameOf(teamId) === change.teamName) {
                return false;
            }
            this._names.set(teamId, change.teamName);
            return true;
        }
        const members = this._members.get(teamId) || [];
        const index = members.indexOf(change.playerId);
        if ((change.action === "joined") === (index !== -1)) {
            return false;
        }
        if (change.action === "joined") {
            members.push(change.playerId);
            this._members.set(teamId, members);
            return true;
        }
        members.splice(index, 1);
        if (members.length === 0) {
            this._members.delete(teamId);
        }
        return true;
    }

    /** すべてのチームのコピー。できた順 */
    list(): Team[] {
        return Array.from(this._members.keys()).map((teamId) => ({
            teamId,
            teamName: this.nameOf(teamId),
            playerIds: this.membersOf(teamId),
        }));
    }

    membersOf(teamId: string): string[] {
        return (this._members.get(teamId) || []).slice();
    }

    nameOf(teamId: string): string {
        return this._names.get(teamId) || teamId;
    }
}
