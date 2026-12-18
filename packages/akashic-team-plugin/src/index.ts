import {
    EXTERNAL_KEY,
    ObjectSignature,
    TeamExternal,
    TeamMember,
    TeamState,
    UNTRUSTED_SIGNATURE,
    isValidPlayerId,
    isValidTeamId,
    isValidTeamName,
    normalizePlayerName,
} from "@multi-indiegame/akashic-team/protocol";

export {
    EXTERNAL_KEY,
    MAX_PLAYER_NAME_LENGTH,
    MAX_TEAM_NAME_LENGTH,
    TEAM_ID_PATTERN,
    TeamMember,
    TeamState,
    isValidTeamId,
    isValidTeamName,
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

/** 実行基盤が実装する側。所属の保存とメンバーへの表示は実装側の責務 */
export interface TeamBackend {
    /**
     * 所属かチーム名が変わるたびに、メンバーのいる**全チームの現在の状態**を受け取る。
     *
     * 差分ではないので、受け取った内容で置き換えればよい。
     */
    update(teams: TeamState[]): void;
}

export class TeamPlugin implements ExternalPluginLike {
    name: string = EXTERNAL_KEY;
    untrustedSignature: ObjectSignature = UNTRUSTED_SIGNATURE;
    _backend: TeamBackend;

    constructor(backend: TeamBackend) {
        this._backend = backend;
    }

    onload(game: { external: { [key: string]: unknown } }): void {
        game.external[EXTERNAL_KEY] = this.createExternal();
    }

    /** `g.game.external.team` に入れるオブジェクトを作る */
    createExternal(): TeamExternal {
        return {
            update: (teams) => this._backend.update(normalizeTeams(teams)),
        };
    }
}

/**
 * WHY: コンテンツは拡張ライブラリを通さずに `g.game.external.team` を呼べる。
 * 想定外の値で実行基盤の処理が例外にならないよう、形の合うものだけを写し取る。
 */
function normalizeTeams(teams: unknown): TeamState[] {
    const result: Map<string, TeamState> = new Map();
    for (const team of toArray<TeamState>(teams)) {
        if (
            !team ||
            !isValidTeamId(team.teamId) ||
            !isValidTeamName(team.name)
        ) {
            continue;
        }
        const { teamId, name } = team;
        const members: Map<string, TeamMember> = new Map();
        for (const member of toArray<TeamMember>(team.members)) {
            if (!member || !isValidPlayerId(member.playerId)) {
                continue;
            }
            const { playerId } = member;
            const playerName = normalizePlayerName(member.name);
            members.set(
                playerId,
                playerName === undefined
                    ? { playerId }
                    : { playerId, name: playerName },
            );
        }
        if (members.size > 0) {
            result.set(teamId, {
                teamId,
                name,
                members: Array.from(members.values()),
            });
        }
    }
    return Array.from(result.values());
}

function toArray<T>(value: unknown): (T | null | undefined)[] {
    return Array.isArray(value) ? value : [];
}
