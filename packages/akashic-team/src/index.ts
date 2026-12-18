import {
    EXTERNAL_KEY,
    Team,
    TeamExternal,
    TeamNotification,
    TeamNotificationPayload,
    TeamResult,
    TeamStore,
    TeamTarget,
    decodeTeamNotification,
    normalizePlayerName,
} from "./protocol";

export {
    NOTIFICATION_TYPE,
    NOTIFICATION_VERSION,
    RESERVED_PLAYER_ID,
    Team,
    TeamAction,
    TeamNotification,
    TeamNotificationPayload,
    TeamResult,
    TeamResultReason,
    TeamTarget,
    // WHY: サブパス (@multi-indiegame/akashic-team/protocol) は package.json の
    // exports 由来で、Akashic の g._require は exports を解釈しない。
    // アダプタが本体エントリだけで完結できるよう、decode もここから出す。
    decodeTeamNotification,
} from "./protocol";

/*
 * WHY: lib に DOM を含めていないので console の型が無い。設定ミスを知らせる
 * 警告にだけ使うので、必要な形だけをここで宣言する。
 */
declare const console: { warn?: (...data: unknown[]) => void } | undefined;

/**
 * 参加の成立。全インスタンスが同一 tick で同一内容を受け取る。
 * 参加に伴ってゲーム状態を変えるときは、ここで行う。
 */
export const onTeamJoined: g.Trigger<TeamNotification> =
    new g.Trigger<TeamNotification>();

/** 脱退の成立。性質は onTeamJoined と同じ */
export const onTeamLeft: g.Trigger<TeamNotification> =
    new g.Trigger<TeamNotification>();

const _store = new TeamStore();

function findExternal(): TeamExternal | null {
    const external = g.game.external as { [key: string]: unknown } | undefined;
    if (!external) {
        return null;
    }
    const found = external[EXTERNAL_KEY] as TeamExternal | undefined;
    if (
        !found ||
        typeof found.join !== "function" ||
        typeof found.leave !== "function"
    ) {
        return null;
    }
    return found;
}

function handleMessage(ev: g.MessageEvent): void {
    const payload = decodeTeamNotification(
        ev.player ? ev.player.id : null,
        ev.data,
    );
    if (payload) {
        acceptTeamNotification(payload);
    }
}

/**
 * 確定した通知を状態へ取り込む。
 *
 * 通常は g.Scene#onMessage から呼ばれる。MessageEvent を tick に載せない
 * フレームワークの上では、別の経路で運ばれてきた通知をアダプタがここへ渡す
 * （例: @multi-indiegame/akashic-team-coe）。
 *
 * 発行者の検証（予約 playerId を名乗っているか）は**呼び出し側の責務**。
 *
 * @internal アダプタ用。通常のコンテンツは使わない。
 */
export function acceptTeamNotification(payload: TeamNotificationPayload): void {
    // WHY: 同じ確定が再送されてもゲームを二重に進めないよう、状態が実際に
    // 変わったときだけ発火する
    if (!_store.apply(payload)) {
        return;
    }
    const trigger = payload.action === "joined" ? onTeamJoined : onTeamLeft;
    trigger.fire({
        teamId: payload.teamId,
        teamName: payload.teamName,
        playerId: payload.playerId,
    });
}

let _bridgeInstalled = false;
let _warnedAboutSwallowing = false;

/**
 * 通知の運搬をアダプタが引き受けたことを申告する。
 *
 * @internal アダプタ用。通常のコンテンツは使わない。
 */
export function markNotificationBridgeInstalled(): void {
    _bridgeInstalled = true;
}

/**
 * WHY: 通知が届かないと「joinTeam() は ok を返すのに所属が変わらない」という、
 * 原因を追いにくい壊れ方をする。coe の Scene は onCommandReceive を持つので、
 * これを目印にする。coe に依存すると版を固定することになるので、型ではなく
 * 形で見る。
 */
function warnIfNotificationsAreSwallowed(scene: g.Scene): void {
    if (_bridgeInstalled || _warnedAboutSwallowing) {
        return;
    }
    const suspect = scene as unknown as { onCommandReceive?: unknown };
    if (!suspect.onCommandReceive) {
        return;
    }
    _warnedAboutSwallowing = true;
    if (typeof console !== "undefined" && console && console.warn) {
        console.warn(
            "[akashic-team] coe を使ったシーンでは、チームの参加・脱退の通知を" +
                "受け取れません。@multi-indiegame/akashic-team-coe を" +
                "導入してください。",
        );
    }
}

/**
 * WHY: MessageEvent は Game ではなく `g.Scene#onMessage` にしか届かず、Scene は
 * コンテンツが自由に積み替える。カレントシーンが変わるたびに登録し直すことで、
 * コンテンツ側に「Scene を変えるな」という制約を課さずに受信を担保する
 * （PROTOCOL.md 7-6）。
 */
function attachToScene(scene: g.Scene | undefined): void {
    if (!scene || scene.onMessage.contains(handleMessage)) {
        return;
    }
    scene.onMessage.add(handleMessage);
    warnIfNotificationsAreSwallowed(scene);
}

g.game.onSceneChange.add(attachToScene);
attachToScene(g.game.scene());

/**
 * このインスタンスから参加・脱退できるか。
 *
 * **結果はローカル。** 同じ実行基盤の上でも、プレイヤーの画面では true、
 * アクティブインスタンスでは false になる。参加ボタンを出すかどうかのような
 * ローカルな判断にだけ使い、ゲーム状態をこれで分岐させないこと。
 */
export function isSupported(): boolean {
    return findExternal() !== null && !!g.game.selfId;
}

/**
 * このインスタンスのプレイヤーをチームに参加させる。1 人が複数のチームに
 * 参加できる。
 *
 * アクティブインスタンスのようにプレイヤーのいないインスタンスで呼ぶと、何も
 * せずに reason:"NotSupported" を返す。
 *
 * callback はローカル。ゲーム状態は onTeamJoined の中で変えること。
 */
export function joinTeam(
    team: string | TeamTarget,
    callback?: (result: TeamResult) => void,
): void {
    const target: TeamTarget =
        typeof team === "string" ? { teamId: team } : team;
    const { teamId } = target;
    request(teamId, callback, (external, playerId, done) => {
        const playerName = normalizePlayerName(target.playerName);
        external.join({
            teamId,
            teamName: target.teamName === undefined ? teamId : target.teamName,
            playerId,
            ...(playerName === undefined ? {} : { playerName }),
            callback: done,
        });
    });
}

/**
 * このインスタンスのプレイヤーをチームから脱退させる。参加していなければ
 * 何も変わらない。
 *
 * 呼べるインスタンスと callback の性質は {@link joinTeam} と同じ。
 */
export function leaveTeam(
    teamId: string,
    callback?: (result: TeamResult) => void,
): void {
    request(teamId, callback, (external, playerId, done) =>
        external.leave({ teamId, playerId, callback: done }),
    );
}

function request(
    teamId: string,
    callback: ((result: TeamResult) => void) | undefined,
    send: (
        external: TeamExternal,
        playerId: string,
        done: (result: TeamResult) => void,
    ) => void,
): void {
    const done = (result: TeamResult): void => {
        if (callback) {
            callback(result || { ok: false, teamId, reason: "Unknown" });
        }
    };
    const external = findExternal();
    const playerId = g.game.selfId;
    if (!external || !playerId) {
        done({ ok: false, teamId, reason: "NotSupported" });
        return;
    }
    send(external, playerId, done);
}

/** メンバーのいるチームをすべて返す。全インスタンスで同じ結果になる */
export function teams(): Team[] {
    return _store.list();
}

/**
 * このインスタンスのプレイヤーが所属しているチームを返す。
 *
 * **結果はローカル。** プレイヤーのいないインスタンスでは空になる。ゲーム状態を
 * これで分岐させないこと。
 */
export function myTeams(): Team[] {
    return g.game.selfId ? playerTeams(g.game.selfId) : [];
}

/** プレイヤーが所属しているチームを返す。全インスタンスで同じ結果になる */
export function playerTeams(playerId: string): Team[] {
    return _store
        .list()
        .filter((team) => team.playerIds.indexOf(playerId) !== -1);
}

/** チームのメンバーの playerId を参加した順に返す。全インスタンスで同じ結果になる */
export function teamMembers(teamId: string): string[] {
    const team = _store.get(teamId);
    return team ? team.playerIds : [];
}

/** プレイヤーがチームのメンバーか。全インスタンスで同じ結果になる */
export function isTeamMember(teamId: string, playerId: string): boolean {
    return teamMembers(teamId).indexOf(playerId) !== -1;
}
