import {
    EXTERNAL_KEY,
    TeamExternal,
    TeamMember,
    isValidTeamId,
    isValidTeamName,
    normalizePlayerName,
} from "./protocol";
import {
    TeamAction,
    TeamMessage,
    buildTeamMessage,
    decodeTeamMessage,
} from "./message";

export { MESSAGE_TYPE, TeamMessage, decodeTeamMessage } from "./message";

/*
 * WHY: lib に DOM を含めていないので console の型が無い。使い方の誤りを知らせる
 * 警告にだけ使うので、必要な形だけをここで宣言する。
 */
declare const console: { warn?: (...data: unknown[]) => void } | undefined;

export interface Team {
    teamId: string;
    /** 登録されたチーム名。登録が無ければ teamId */
    teamName: string;
    /** メンバーの playerId。参加した順 */
    playerIds: string[];
}

export interface TeamMembership {
    teamId: string;
    playerId: string;
}

export interface TeamNaming {
    teamId: string;
    teamName: string;
}

/** 参加するチーム */
export interface TeamTarget {
    teamId: string;
    /**
     * 参加するプレイヤーの表示名。任意。
     *
     * 実行基盤がそのプレイヤーの名前を出せないときに、代わりに表示されることがある。
     */
    playerName?: string;
}

/**
 * {@link serializeState} が返す値。JSON として妥当な値だけを含む。
 * 中身を直接読み書きせず、{@link deserializeState} に渡すこと。
 */
export interface TeamStateSerialization {
    members: { teamId: string; members: TeamMember[] }[];
    names: TeamNaming[];
}

/** プレイヤーが参加した。全インスタンスが同じタイミングで受け取る */
export const onTeamJoined: g.Trigger<TeamMembership> =
    new g.Trigger<TeamMembership>();

/** プレイヤーが脱退した。{@link clearTeam} では、メンバー全員の分が発火する */
export const onTeamLeft: g.Trigger<TeamMembership> =
    new g.Trigger<TeamMembership>();

/** チーム名が変わった。全インスタンスが同じタイミングで受け取る */
export const onTeamNameChanged: g.Trigger<TeamNaming> =
    new g.Trigger<TeamNaming>();

const _members: Map<string, TeamMember[]> = new Map();
const _names: Map<string, string> = new Map();

// ------------------------------------------------------------ 操作

/**
 * この画面のプレイヤーをチームに参加させる。1 人が複数のチームに参加できる。
 * アクティブインスタンスのように、プレイヤーのいないインスタンスでは何もしない。
 *
 * ローカルイベント（ローカルエンティティのボタンが押されたときなど）をきっかけに
 * 呼ぶこと。それ以外の場所で呼ぶと、途中参加やリロードのときに、意図しない
 * タイミングで参加する。
 */
export function joinTeam(team: string | TeamTarget): void {
    const target: TeamTarget =
        typeof team === "string" ? { teamId: team } : team;
    const playerId = g.game.selfId;
    if (!playerId) {
        return;
    }
    const playerName = normalizePlayerName(target.playerName);
    send("joinTeam", {
        action: "join",
        teamId: target.teamId,
        playerId,
        ...(playerName === undefined ? {} : { playerName }),
    });
}

/**
 * この画面のプレイヤーをチームから脱退させる。
 *
 * 呼べるインスタンスときっかけは {@link joinTeam} と同じ。
 */
export function leaveTeam(teamId: string): void {
    const playerId = g.game.selfId;
    if (!playerId) {
        return;
    }
    send("leaveTeam", { action: "leave", teamId, playerId });
}

/**
 * チームのメンバーを全員脱退させる。登録したチーム名は残る。
 *
 * アクティブインスタンスでだけ実行される。ほかのインスタンスでは何もしないので、
 * 全インスタンスで実行される場所にそのまま書ける。
 */
export function clearTeam(teamId: string): void {
    if (!g.game.isActiveInstance()) {
        return;
    }
    send("clearTeam", { action: "clear", teamId });
}

/**
 * チーム名を登録する。すでに登録があれば上書きする。
 *
 * 最初の名前はアクティブインスタンスで登録する。プレイヤーの画面から呼ぶときは、
 * ローカルイベントをきっかけにすること。それ以外の場所で呼ぶと、途中参加や
 * リロードのときに、意図しないタイミングで名前が上書きされる。
 */
export function setTeamName(teamId: string, teamName: string): void {
    if (!isValidTeamName(teamName)) {
        warn(`setTeamName(): 使えないチーム名です: ${quote(teamName)}`);
        return;
    }
    send("setTeamName", { action: "name", teamId, teamName });
}

function send(caller: string, action: TeamAction): void {
    if (!isValidTeamId(action.teamId)) {
        warn(`${caller}(): 使えない teamId です: ${quote(action.teamId)}`);
        return;
    }
    g.game.raiseEvent(new g.MessageEvent(buildTeamMessage(action)));
}

function quote(value: unknown): string {
    return typeof value === "string" ? JSON.stringify(value) : String(value);
}

function warn(message: string): void {
    if (typeof console !== "undefined" && console && console.warn) {
        console.warn(`[akashic-team] ${message}`);
    }
}

// ------------------------------------------------------------ 参照

/** メンバーのいるチームをすべて返す */
export function teams(): Team[] {
    return Array.from(_members.keys()).map((teamId) => ({
        teamId,
        teamName: teamName(teamId),
        playerIds: teamMembers(teamId),
    }));
}

/**
 * この画面のプレイヤーが所属しているチームを返す。
 *
 * **結果は画面によって異なる。** ゲーム状態をこれで分岐させないこと。
 */
export function myTeams(): Team[] {
    return g.game.selfId ? playerTeams(g.game.selfId) : [];
}

/** プレイヤーが所属しているチームを返す */
export function playerTeams(playerId: string): Team[] {
    return teams().filter((team) => team.playerIds.indexOf(playerId) !== -1);
}

/** チームのメンバーの playerId を参加した順に返す */
export function teamMembers(teamId: string): string[] {
    return (_members.get(teamId) || []).map((member) => member.playerId);
}

/** プレイヤーがチームのメンバーか */
export function isTeamMember(teamId: string, playerId: string): boolean {
    return teamMembers(teamId).indexOf(playerId) !== -1;
}

/** チーム名を返す。登録が無ければ teamId をそのまま返す */
export function teamName(teamId: string): string {
    return _names.get(teamId) || teamId;
}

// ------------------------------------------------------------ スナップショット

/**
 * 現在の所属とチーム名を、スナップショットに含められる形で返す。
 *
 * `g.game.requestSaveSnapshot()` に渡す関数の中で呼ぶこと。
 */
export function serializeState(): TeamStateSerialization {
    return {
        members: Array.from(_members.entries()).map(([teamId, members]) => ({
            teamId,
            members: copyMembers(members),
        })),
        names: Array.from(_names.entries()).map(([teamId, teamName]) => ({
            teamId,
            teamName,
        })),
    };
}

/**
 * 所属とチーム名を {@link serializeState} を呼んだ時点の状態に戻す。
 *
 * {@link onTeamJoined} などのトリガーは発火しない。
 */
export function deserializeState(state: TeamStateSerialization): void {
    if (
        !state ||
        !Array.isArray(state.members) ||
        !Array.isArray(state.names)
    ) {
        warn("deserializeState(): serializeState() の値ではありません");
        return;
    }
    _members.clear();
    _names.clear();
    state.members.forEach(({ teamId, members }) =>
        _members.set(teamId, copyMembers(members)),
    );
    state.names.forEach(({ teamId, teamName }) => _names.set(teamId, teamName));
    report();
}

function copyMembers(members: TeamMember[]): TeamMember[] {
    return members.map((member) => ({ ...member }));
}

// ------------------------------------------------------------ 受信

/**
 * 受信したメッセージを状態へ取り込む。
 *
 * 通常は g.Scene#onMessage から呼ばれる。MessageEvent を tick に載せない
 * フレームワークの上では、別の経路で運ばれてきたメッセージをアダプタがここへ渡す
 * （例: @multi-indiegame/akashic-team-coe）。
 *
 * @internal アダプタ用。通常のコンテンツは使わない。
 */
export function acceptTeamMessage(message: TeamMessage): void {
    const { teamId } = message;
    switch (message.action) {
        case "join":
            join(teamId, message.playerId, message.playerName);
            return;
        case "leave":
            if (isTeamMember(teamId, message.playerId)) {
                remove(teamId, [message.playerId]);
            }
            return;
        case "clear":
            if (_members.has(teamId)) {
                remove(teamId, teamMembers(teamId));
            }
            return;
        case "name":
            rename(teamId, message.teamName);
    }
}

function join(teamId: string, playerId: string, declaredName: unknown): void {
    const name = normalizePlayerName(declaredName);
    const members = _members.get(teamId) || [];
    const joined = members.filter((member) => member.playerId === playerId)[0];
    if (joined) {
        if (name !== undefined && name !== joined.name) {
            joined.name = name;
            report();
        }
        return;
    }
    members.push(name === undefined ? { playerId } : { playerId, name });
    _members.set(teamId, members);
    report();
    onTeamJoined.fire({ teamId, playerId });
}

function remove(teamId: string, playerIds: string[]): void {
    const rest = (_members.get(teamId) || []).filter(
        (member) => playerIds.indexOf(member.playerId) === -1,
    );
    if (rest.length > 0) {
        _members.set(teamId, rest);
    } else {
        _members.delete(teamId);
    }
    report();
    playerIds.forEach((playerId) => onTeamLeft.fire({ teamId, playerId }));
}

function rename(teamId: string, newName: string): void {
    if (teamName(teamId) === newName) {
        return;
    }
    _names.set(teamId, newName);
    if (_members.has(teamId)) {
        report();
    }
    onTeamNameChanged.fire({ teamId, teamName: newName });
}

/** 実行基盤へ現在の状態を伝える。対応していない実行基盤では何もしない */
function report(): void {
    const external = g.game.external as { [key: string]: unknown } | undefined;
    const team = external && (external[EXTERNAL_KEY] as TeamExternal);
    if (!team || typeof team.update !== "function") {
        return;
    }
    const states = Array.from(_members.entries()).map(([teamId, members]) => ({
        teamId,
        name: teamName(teamId),
        members: copyMembers(members),
    }));
    // WHY: 例外が伝わると、このインスタンスだけ onTeamJoined などが発火せず、
    // ほかのインスタンスとゲームの状態がずれる
    try {
        team.update(states);
    } catch (err) {
        warn(`実行基盤へ所属を伝えられませんでした: ${String(err)}`);
    }
}

function handleMessage(ev: g.MessageEvent): void {
    const message = decodeTeamMessage(ev.data);
    if (message) {
        acceptTeamMessage(message);
    }
}

let _bridgeInstalled = false;
let _warnedAboutSwallowing = false;

/**
 * メッセージの運搬をアダプタが引き受けたことを申告する。
 *
 * @internal アダプタ用。通常のコンテンツは使わない。
 */
export function markMessageBridgeInstalled(): void {
    _bridgeInstalled = true;
}

/**
 * WHY: coe の Scene は MessageEvent を tick に載せないので、joinTeam() を呼んでも
 * 所属が変わらない。coe の Scene は onCommandReceive を持つので、これを目印にする。
 * coe に依存すると版を固定することになるので、型ではなく形で見る。
 */
function warnIfMessagesAreSwallowed(scene: g.Scene): void {
    if (_bridgeInstalled || _warnedAboutSwallowing) {
        return;
    }
    const suspect = scene as unknown as { onCommandReceive?: unknown };
    if (!suspect.onCommandReceive) {
        return;
    }
    _warnedAboutSwallowing = true;
    warn(
        "coe を使ったシーンでは、チームへの参加・脱退が反映されません。" +
            "@multi-indiegame/akashic-team-coe を導入してください。",
    );
}

/**
 * WHY: MessageEvent は Game ではなく `g.Scene#onMessage` にしか届かず、Scene は
 * コンテンツが自由に積み替える。カレントシーンが変わるたびに登録し直すことで、
 * コンテンツ側に「Scene を変えるな」という制約を課さずに受信を担保する。
 */
function attachToScene(scene: g.Scene | undefined): void {
    if (!scene || scene.onMessage.contains(handleMessage)) {
        return;
    }
    scene.onMessage.add(handleMessage);
    warnIfMessagesAreSwallowed(scene);
}

g.game.onSceneChange.add(attachToScene);
attachToScene(g.game.scene());
