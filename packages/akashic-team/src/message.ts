/**
 * 参加・脱退などを全インスタンスへ送る MessageEvent の形。
 *
 * WHY: 所属は、受信したイベントだけから決まる。途中参加やリロードで最初から
 * 実行し直しても、同じイベントから同じ所属になる。
 */
import { isValidPlayerId, isValidTeamId, isValidTeamName } from "./protocol";

/** MessageEvent の data.type */
export const MESSAGE_TYPE = "@multi-indiegame/akashic-team";

/** この type の data の版。受信側は完全一致のものだけ採用する */
export const MESSAGE_VERSION = 1;

export type TeamAction =
    | { action: "join"; teamId: string; playerId: string; playerName?: string }
    | { action: "leave"; teamId: string; playerId: string }
    | { action: "clear"; teamId: string }
    | { action: "name"; teamId: string; teamName: string };

export type TeamMessage = TeamAction & { type: string; version: number };

export function buildTeamMessage(action: TeamAction): TeamMessage {
    return { type: MESSAGE_TYPE, version: MESSAGE_VERSION, ...action };
}

/** 受信した data がこのライブラリのものかを判定する。違えば null */
export function decodeTeamMessage(data: unknown): TeamMessage | null {
    if (!data || typeof data !== "object") {
        return null;
    }
    // WHY: 送信者との照合はしない。所属は、コンテンツが自分で送る MessageEvent と
    // 同じ信頼の範囲で扱う（AGENTS.md）
    const message = data as TeamMessage;
    if (
        message.type !== MESSAGE_TYPE ||
        message.version !== MESSAGE_VERSION ||
        !isValidTeamId(message.teamId)
    ) {
        return null;
    }
    switch (message.action) {
        case "join":
        case "leave":
            return isValidPlayerId(message.playerId) ? message : null;
        case "name":
            return isValidTeamName(message.teamName) ? message : null;
        case "clear":
            return message;
        default:
            return null;
    }
}
