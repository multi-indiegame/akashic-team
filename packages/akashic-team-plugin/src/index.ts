import {
    EXTERNAL_KEY,
    ObjectSignature,
    TeamExternal,
    TeamLimits,
    UNTRUSTED_SIGNATURE,
    isValidTeamId,
    readLimit,
} from "@multi-indiegame/akashic-team/protocol";

export {
    DEFAULT_LIMITS,
    EXTERNAL_KEY,
    TEAM_ID_PATTERN,
    TeamLimits,
    isValidTeamId,
    readLimit,
} from "@multi-indiegame/akashic-team/protocol";

export interface TeamMember {
    /** in-game playerId。コンテンツが渡した値で、実在するとは限らない */
    playerId: string;
    /** コンテンツが申告した表示名。検証していない値。申告が無ければキーごと無い */
    name?: string;
}

export interface Team {
    teamId: string;
    name: string;
    /** 参加した順 */
    members: TeamMember[];
}

/** 要求を受け付けなかった理由 */
export type TeamRejectReason =
    /** teamId が形式に合わない */
    | "InvalidTeamId"
    /** チーム名が空、または制御文字を含む */
    | "InvalidTeamName"
    /** チーム名が長すぎる */
    | "TeamNameTooLong"
    /** playerId が文字列でない、空、または長すぎる */
    | "InvalidPlayerId"
    /** 申告された表示名が使えない。**名前だけを無視し、参加は受け付ける** */
    | "InvalidPlayerName"
    /** 作られていないチームへの参加 */
    | "TeamNotFound"
    /** チームの数の上限を超えた */
    | "TooManyTeams"
    /** 所属の総数の上限を超えた */
    | "TooManyMemberships";

export interface RejectedTeamRequest {
    operation: keyof TeamExternal;
    reason: TeamRejectReason;
    /**
     * 対象の teamId。
     *
     * コンテンツが渡した値なので、制御文字を `?` に置き換え、長いものは
     * 切り詰めてある。
     */
    teamId: string;
}

/**
 * 実行基盤が実装する側。
 *
 * 所属の保存、playerId が誰かの判断、メンバーへの表示はすべて実装側の責務。
 */
export interface TeamBackend {
    /**
     * 所属が変わるたびに、そのプレイの**全チームの現在の状態**を受け取る。
     *
     * 差分ではないので、受け取った内容で置き換えればよい。渡した値をプラグインが
     * 後から書き換えることはない。
     */
    update(teams: Team[]): void;
    /**
     * 受け付けなかった要求を受け取る。
     *
     * ログに残すと、投稿者が原因を調べられる。
     */
    reject?(rejected: RejectedTeamRequest): void;
}

export interface TeamPluginParameterObject {
    backend: TeamBackend;
    /** この実行基盤が課す上限。省略した項目は既定値になる */
    limits?: TeamLimits;
}

interface TeamState {
    name: string;
    /** playerId → 申告された表示名 */
    members: Map<string, string | undefined>;
}

/**
 * アクティブインスタンスの `g.game.external.team` を組み立てる。
 *
 * 所属の状態を持つので、**1 プレイにつき 1 つ作ること。**
 */
export class TeamPlugin {
    name: string = EXTERNAL_KEY;
    untrustedSignature: ObjectSignature = UNTRUSTED_SIGNATURE;
    _backend: TeamBackend;
    _limits: TeamLimits;
    _teams: Map<string, TeamState> = new Map();
    _membershipCount = 0;

    constructor(param: TeamPluginParameterObject) {
        this._backend = param.backend;
        this._limits = { ...param.limits };
    }

    /** `g.game.external.team` に入れるオブジェクトを返す */
    createExternal(): TeamExternal {
        return {
            createTeam: (teamId, options) =>
                this._createTeam(teamId, options?.name),
            deleteTeam: (teamId) => this._deleteTeam(teamId),
            joinTeam: (teamId, player) =>
                this._joinTeam(teamId, player?.playerId, player?.name),
            leaveTeam: (teamId, playerId) => this._leaveTeam(teamId, playerId),
        };
    }

    _createTeam(teamId: unknown, name: unknown): void {
        if (!isValidTeamId(teamId)) {
            this._reject("createTeam", teamId, "InvalidTeamId");
            return;
        }
        if (!isPrintable(name)) {
            this._reject("createTeam", teamId, "InvalidTeamName");
            return;
        }
        if (countCodePoints(name) > readLimit(this._limits, "teamNameLength")) {
            this._reject("createTeam", teamId, "TeamNameTooLong");
            return;
        }
        const team = this._teams.get(teamId);
        if (team) {
            if (team.name !== name) {
                team.name = name;
                this._update();
            }
            return;
        }
        if (this._teams.size >= readLimit(this._limits, "teamsPerPlay")) {
            this._reject("createTeam", teamId, "TooManyTeams");
            return;
        }
        this._teams.set(teamId, { name, members: new Map() });
        this._update();
    }

    _deleteTeam(teamId: string): void {
        const team = this._teams.get(teamId);
        if (!team) {
            return;
        }
        this._membershipCount -= team.members.size;
        this._teams.delete(teamId);
        this._update();
    }

    _joinTeam(teamId: unknown, playerId: unknown, name: unknown): void {
        if (!isValidTeamId(teamId)) {
            this._reject("joinTeam", teamId, "InvalidTeamId");
            return;
        }
        if (
            typeof playerId !== "string" ||
            playerId === "" ||
            playerId.length > readLimit(this._limits, "playerIdLength")
        ) {
            this._reject("joinTeam", teamId, "InvalidPlayerId");
            return;
        }
        const team = this._teams.get(teamId);
        if (!team) {
            this._reject("joinTeam", teamId, "TeamNotFound");
            return;
        }
        const joined = team.members.has(playerId);
        if (
            !joined &&
            this._membershipCount >=
                readLimit(this._limits, "membershipsPerPlay")
        ) {
            this._reject("joinTeam", teamId, "TooManyMemberships");
            return;
        }
        const declaredName = this._readPlayerName(teamId, name);
        if (joined) {
            if (
                declaredName === undefined ||
                declaredName === team.members.get(playerId)
            ) {
                return;
            }
        } else {
            this._membershipCount++;
        }
        team.members.set(playerId, declaredName);
        this._update();
    }

    _leaveTeam(teamId: string, playerId: string): void {
        if (this._teams.get(teamId)?.members.delete(playerId)) {
            this._membershipCount--;
            this._update();
        }
    }

    _readPlayerName(teamId: string, name: unknown): string | undefined {
        if (name == null || name === "") {
            return undefined;
        }
        if (
            !isPrintable(name) ||
            countCodePoints(name) > readLimit(this._limits, "playerNameLength")
        ) {
            this._reject("joinTeam", teamId, "InvalidPlayerName");
            return undefined;
        }
        return name;
    }

    _update(): void {
        const teams: Team[] = [];
        for (const [teamId, team] of this._teams) {
            const members: TeamMember[] = [];
            for (const [playerId, name] of team.members) {
                members.push(
                    name === undefined ? { playerId } : { playerId, name },
                );
            }
            teams.push({ teamId, name: team.name, members });
        }
        // WHY: 実行基盤の都合でコンテンツの進行を止めない
        try {
            this._backend.update(teams);
        } catch (_err) {}
    }

    _reject(
        operation: keyof TeamExternal,
        teamId: unknown,
        reason: TeamRejectReason,
    ): void {
        try {
            this._backend.reject?.({
                operation,
                reason,
                teamId: describeTeamId(teamId),
            });
        } catch (_err) {}
    }
}

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

function isPrintable(value: unknown): value is string {
    return (
        typeof value === "string" &&
        value.trim() !== "" &&
        !CONTROL_CHARACTERS.test(value)
    );
}

function countCodePoints(value: string): number {
    let count = 0;
    for (const _ of value) {
        count++;
    }
    return count;
}

const MAX_DESCRIBED_LENGTH = 64;

/** WHY: 改行を含む値をそのままログへ出すと、別の行に見せかけられる */
function describeTeamId(teamId: unknown): string {
    if (typeof teamId !== "string") {
        return `(${typeof teamId})`;
    }
    const safe = teamId
        .slice(0, MAX_DESCRIBED_LENGTH)
        .replace(new RegExp(CONTROL_CHARACTERS.source, "g"), "?");
    return teamId.length > MAX_DESCRIBED_LENGTH ? `${safe}...` : safe;
}
