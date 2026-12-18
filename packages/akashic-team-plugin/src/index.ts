import {
    EXTERNAL_KEY,
    JoinRequest,
    LeaveRequest,
    ObjectSignature,
    SetTeamNameRequest,
    TeamExternal,
    TeamResult,
    UNTRUSTED_SIGNATURE,
    isValidTeamId,
    isValidTeamName,
    normalizePlayerName,
} from "@multi-indiegame/akashic-team/protocol";

export {
    EXTERNAL_KEY,
    MAX_PLAYER_NAME_LENGTH,
    MAX_TEAM_NAME_LENGTH,
    NOTIFICATION_TYPE,
    NOTIFICATION_VERSION,
    NotificationEvent,
    RESERVED_PLAYER_ID,
    TEAM_ID_PATTERN,
    Team,
    TeamChange,
    TeamMembership,
    TeamNaming,
    TeamNotificationPayload,
    TeamResult,
    TeamResultReason,
    TeamStore,
    buildTeamNotificationEvent,
    decodeTeamNotification,
    isValidTeamId,
    isValidTeamName,
    normalizePlayerName,
} from "@multi-indiegame/akashic-team/protocol";

/**
 * 実行基盤の ExternalPlugin 型の最小形。
 *
 * WHY: `registerExternalPlugin()` は duck typing で、公式の @akashic/agvw に型定義なし。
 * 必要な構造のみここで定義する。
 */
export interface ExternalPluginLike {
    name: string;
    untrustedSignature?: unknown;
    onload(
        game: { external: { [key: string]: unknown } },
        databus?: unknown,
        content?: unknown,
    ): void;
}

export type TeamJoinRequest = Omit<JoinRequest, "callback">;
export type TeamLeaveRequest = Omit<LeaveRequest, "callback">;
export type TeamNameRequest = Omit<SetTeamNameRequest, "callback">;

/**
 * 実行基盤が実装する側。
 *
 * 可否の判定・所属の保存・メンバーへの表示・通知の注入はすべて実装側の責務。
 * このプラグインは呼び出しを橋渡しするだけで、セキュリティ境界ではない。
 */
export interface TeamBackend {
    /** 参加を要求する。すでに参加しているときも ok を返すこと */
    join(request: TeamJoinRequest): Promise<TeamResult>;
    /** 脱退を要求する。参加していないときも ok を返すこと */
    leave(request: TeamLeaveRequest): Promise<TeamResult>;
    /** チーム名の登録を要求する。すでに登録があれば上書きすること */
    setTeamName(request: TeamNameRequest): Promise<TeamResult>;
}

export class TeamPlugin implements ExternalPluginLike {
    name: string = EXTERNAL_KEY;
    untrustedSignature: ObjectSignature = UNTRUSTED_SIGNATURE;
    _backend: Partial<TeamBackend>;
    _pending: Promise<void> = Promise.resolve();

    /**
     * 省略したメソッドはコンテンツに提供されず、コンテンツからは非対応に見える。
     * アクティブインスタンスには `setTeamName` だけを渡す。
     */
    constructor(backend: Partial<TeamBackend>) {
        this._backend = backend;
    }

    onload(game: { external: { [key: string]: unknown } }): void {
        game.external[EXTERNAL_KEY] = this.createExternal();
    }

    /** `g.game.external.team` に入れるオブジェクトを作る */
    createExternal(): TeamExternal {
        const backend = this._backend;
        const external: TeamExternal = {};
        if (backend.join) {
            external.join = ({ teamId, playerId, playerName, callback }) =>
                this._request(
                    teamId,
                    isValidTeamId(teamId),
                    () =>
                        backend.join!({
                            teamId,
                            playerId,
                            playerName: normalizePlayerName(playerName),
                        }),
                    callback,
                );
        }
        if (backend.leave) {
            external.leave = ({ teamId, playerId, callback }) =>
                this._request(
                    teamId,
                    isValidTeamId(teamId),
                    () => backend.leave!({ teamId, playerId }),
                    callback,
                );
        }
        if (backend.setTeamName) {
            external.setTeamName = ({ teamId, teamName, callback }) =>
                this._request(
                    teamId,
                    isValidTeamId(teamId) && isValidTeamName(teamName),
                    () => backend.setTeamName!({ teamId, teamName }),
                    callback,
                );
        }
        return external;
    }

    /**
     * WHY: 参加の直後に脱退したとき、通信の前後で順序が入れ替わると参加したままに
     * なる。前の要求の結果を待ってから次を送る。
     */
    _request(
        teamId: string,
        valid: boolean,
        send: () => Promise<TeamResult>,
        callback: (result: TeamResult) => void,
    ): void {
        if (!valid) {
            callback({ ok: false, teamId, reason: "InvalidTeam" });
            return;
        }
        const unknown: TeamResult = { ok: false, teamId, reason: "Unknown" };
        const result = this._pending.then(send).then(
            (value) => value || unknown,
            () => unknown,
        );
        this._pending = result.then(() => {});
        void result.then(callback);
    }
}
