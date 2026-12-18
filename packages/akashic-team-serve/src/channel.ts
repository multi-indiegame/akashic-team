/**
 * サーバ側とブラウザ側で共有する、動作確認用の通り道の取り決め。
 *
 * WHY: **これはこの拡張の仕様ではない。** akashic-team は実行基盤からコンテンツへの
 * 通知を定めない拡張なので、type にはこの serve パッケージの名前を使う。
 *
 * WHY: g にも DOM にも Node にも触れない。ブラウザ側のバンドルに Node の
 * モジュールを引き込まないようにする。
 */
import type { Team, TeamMember } from "@multi-indiegame/akashic-team-plugin";

/** PROTOCOL.md 3.1 の予約 playerId */
const RESERVED_PLAYER_ID = ":multi-indiegame";

/** playlog.EventCode.Message */
const EVENT_CODE_MESSAGE = 32;

/** playlog.EventCode.Operation */
const EVENT_CODE_OPERATION = 64;

/**
 * スナップショットを載せる playlog イベントの種別。
 *
 * WHY: coe (@akashic-extension/coe) はアクティブインスタンスに届いた MessageEvent を
 * tick に載せないので、coe コンテンツでは `operation` を使う。OperationEvent は本来、
 * コンテンツが game.json で宣言した操作プラグインのための種別なので、既定にはしない。
 */
export type SnapshotTransport = "message" | "operation";

/**
 * OperationEvent で運ぶときの操作プラグインコードの既定値。
 *
 * WHY: code には予約の仕組みが無い。コンテンツがよく使う小さい番号を避ける。
 * 0x6d69 は "mi"（multi-indiegame）。
 */
export const DEFAULT_OPERATION_CODE = 0x6d69;

const SNAPSHOT_TYPE = "@multi-indiegame/akashic-team-serve";
const SNAPSHOT_VERSION = 1;

export interface Snapshot {
    /** どのプレイのチームか。解決できなかったときは null */
    playId: number | null;
    /** 送った順。受け取る側は古い番号を無視する */
    seq: number;
    /** 送った時刻（ミリ秒） */
    at: number;
    /** 大きすぎて一部のメンバーを除いたか */
    truncated: boolean;
    teams: Team[];
}

/** スナップショットを playlog のイベントに仕立てる */
export function encodeSnapshotEvent(
    snapshot: Snapshot,
    transport: SnapshotTransport,
    operationCode: number,
): unknown[] {
    const data = {
        ...snapshot,
        type: SNAPSHOT_TYPE,
        version: SNAPSHOT_VERSION,
    };
    return transport === "operation"
        ? [
              EVENT_CODE_OPERATION,
              0,
              RESERVED_PLAYER_ID,
              operationCode,
              data,
              false,
          ]
        : [EVENT_CODE_MESSAGE, 0, RESERVED_PLAYER_ID, data];
}

/**
 * 受け取ったイベントが自分宛のスナップショットかを判定する。宛先違い・版違いは null
 *
 * WHY: 操作プラグインコードは利用者が変えられるので、判定には使わない。
 */
export function decodeSnapshot(event: unknown): Snapshot | null {
    if (!Array.isArray(event) || event[2] !== RESERVED_PLAYER_ID) {
        return null;
    }
    const data = asObject(
        event[0] === EVENT_CODE_MESSAGE
            ? event[3]
            : event[0] === EVENT_CODE_OPERATION
              ? event[4]
              : null,
    );
    if (
        data.type !== SNAPSHOT_TYPE ||
        data.version !== SNAPSHOT_VERSION ||
        !Array.isArray(data.teams)
    ) {
        return null;
    }
    return {
        playId: typeof data.playId === "number" ? data.playId : null,
        seq: typeof data.seq === "number" ? data.seq : 0,
        at: typeof data.at === "number" ? data.at : 0,
        truncated: data.truncated === true,
        teams: data.teams.map(readTeam),
    };
}

function readTeam(value: unknown): Team {
    const team = asObject(value);
    return {
        teamId: String(team.teamId),
        name: String(team.name),
        members: Array.isArray(team.members)
            ? team.members.map(readMember)
            : [],
    };
}

function readMember(value: unknown): TeamMember {
    const member = asObject(value);
    const playerId = String(member.playerId);
    return typeof member.name === "string"
        ? { playerId, name: member.name }
        : { playerId };
}

function asObject(value: unknown): { [key: string]: unknown } {
    return value && typeof value === "object"
        ? (value as { [key: string]: unknown })
        : {};
}
