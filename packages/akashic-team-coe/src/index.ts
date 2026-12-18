import {
    RESERVED_PLAYER_ID,
    TeamNotificationPayload,
    acceptTeamNotification,
    decodeTeamNotification,
    markNotificationBridgeInstalled,
} from "@multi-indiegame/akashic-team";

/*
 * coe は届いた g.MessageEvent をすべて Controller のアクションへ変換し、
 * tick に載せない。全インスタンスへ届く経路は Controller の broadcast() だけ
 * なので、このアダプタが次の 2 つを担う。
 *
 *   送信: アクションとして届いた通知を検証し、そのまま broadcast する
 *   受信: コマンドとして届いた通知を拡張ライブラリの状態へ取り込む
 *
 * WHY: coe そのものには依存しない。依存すると利用側と coe の版を揃える必要が
 * 出るうえ、このアダプタが使うのは Trigger と broadcast() という形だけである。
 * 型ではなく形（構造）で受ける。
 */

/** このアダプタが使う Controller の形。coe の COEController が満たす。 */
export interface CoeControllerLike {
    onActionReceive: {
        add(handler: (action: CoeActionLike) => void): void;
    };
    broadcast(data: unknown, priority?: number): void;
}

/** このアダプタが使う Action の形。 */
export interface CoeActionLike {
    player?: { id?: string } | null;
    data?: unknown;
}

interface CommandTriggerLike {
    add(handler: (command: unknown) => void): void;
    contains(handler: (command: unknown) => void): boolean;
}

let _controllerAttached = false;

/**
 * 受け取ったコマンドが、チームの参加・脱退の通知か判定する。
 *
 * コンテンツのコマンド処理が未知の型を受け取ると困る場合、これで早期リターンする。
 * アダプタは別途自分で受け取っているので、ここで弾いても通知は失われない。
 */
export function isTeamCommand(command: unknown): boolean {
    return decodeCommand(command) !== null;
}

/**
 * Controller に送信側の橋渡しを仕込む。
 *
 * **Scene を作る前に、一度だけ呼ぶこと。**
 *
 * WHY: Controller を継承させるのではなく、インスタンスを受け取って
 * onActionReceive に足すだけにしてある。coe.Scene に渡せる Controller は
 * 1 つだけなので、継承を要求すると同じことをする他の拡張と衝突する。
 *
 * WHY: Scene の _controller は protected かつ「ゲーム開発者は参照しては
 * ならない」と明記されているため、Controller はコンテンツから渡してもらう。
 */
export function attachCoeController(controller: CoeControllerLike): void {
    if (_controllerAttached) {
        return;
    }
    _controllerAttached = true;

    controller.onActionReceive.add((action) => {
        // NOTE: broadcast() は playerId を落とすので、発行者を検証できるのは
        // ここだけである。
        const payload = decodeTeamNotification(
            action && action.player ? action.player.id : null,
            action ? action.data : null,
        );
        if (payload) {
            controller.broadcast(payload);
        }
    });
}

function handleCommand(command: unknown): void {
    const payload = decodeCommand(command);
    if (payload) {
        acceptTeamNotification(payload);
    }
}

function decodeCommand(command: unknown): TeamNotificationPayload | null {
    return decodeTeamNotification(RESERVED_PLAYER_ID, command);
}

/**
 * WHY: 受信側の登録漏れを防ぐため、Scene の乗り換えに追従して自動で購読する。
 */
function attachToScene(scene: g.Scene | undefined): void {
    if (!scene) {
        return;
    }
    const trigger = (scene as unknown as { onCommandReceive?: unknown })
        .onCommandReceive as CommandTriggerLike | undefined;
    if (!trigger || typeof trigger.add !== "function") {
        return;
    }
    if (trigger.contains(handleCommand)) {
        return;
    }
    trigger.add(handleCommand);
}

markNotificationBridgeInstalled();
g.game.onSceneChange.add(attachToScene);
attachToScene(g.game.scene());
