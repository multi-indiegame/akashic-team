/**
 * akashic serve 用の team バックエンド。
 *
 * ゲーム開発者が sandbox.config.js の client.external から参照する。
 *
 * WHY: akashic serve は client.external に渡された 1 ファイルを、module と exports
 * しか無いスコープで評価する。require() が無いので依存はすべてバンドルする
 * （scripts/build.js）。
 */
import { create, getDock } from "@multi-indiegame/akashic-serve-extension-dock";
import {
    RESERVED_PLAYER_ID,
    Team,
    TeamAction,
    TeamNotification,
    TeamPlugin,
    TeamResult,
    TeamStore,
    buildTeamNotificationEvent,
    decodeTeamNotification,
} from "@multi-indiegame/akashic-team-plugin";

interface GameContentLike {
    onTick?: {
        add(handler: (arg: { events?: unknown[] } | undefined) => void): void;
    };
}

/** akashic serve がページに出しているもののうち、使う部分だけ */
interface ServeGlobals {
    store?: {
        /** id はコンテンツから見た `g.game.selfId` と一致する */
        player?: { id?: string } | null;
        currentLocalInstance?: { gameContent?: GameContentLike } | null;
        currentPlay?: { playId?: number | string } | null;
    } | null;
}

/**
 * WHY: このファイルはインスタンスが作られるたびに評価し直されるが、画面を出すのは
 * 最初に登録したコピーだけ。状態を window に置いて全部のコピーで共有する。
 */
interface SharedState {
    teams: TeamStore;
    playId: string | null;
    render: () => void;
    attached: WeakSet<GameContentLike>;
}

const host = window as unknown as {
    akashicServe?: ServeGlobals;
    __testbed?: ServeGlobals;
    __akashicTeamServe?: SharedState;
};

let body: HTMLElement | null = null;

const shared: SharedState = (host.__akashicTeamServe ??= {
    teams: new TeamStore(),
    playId: null,
    render,
    attached: new WeakSet<GameContentLike>(),
});

function store() {
    return (host.akashicServe ?? host.__testbed)?.store;
}

function currentPlayId(): string | null {
    const raw = store()?.currentPlay?.playId;
    return raw == null ? null : String(raw);
}

// ------------------------------------------------------------ 要求と通知

/**
 * WHY: 通知は playlog に載って全インスタンスへ配られなければならない。
 * g.game.raiseEvent() では予約 playerId を名乗れない。akashic serve は debug 権限の
 * AMFlow を叩く HTTP API を持つのでそれを使う。
 */
async function notify(
    action: TeamAction,
    notification: TeamNotification,
): Promise<TeamResult> {
    const { teamId } = notification;
    const res = await fetch(
        `/api/public/v1/plays/${currentPlayId() ?? "latest"}/playlog`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                events: [buildTeamNotificationEvent(action, notification)],
            }),
        },
    );
    if (!res.ok) {
        console.error(
            `[akashic-team-serve] akashic serve の playlog API が ${res.status} を返しました`,
        );
        return { ok: false, teamId, reason: "Unknown" };
    }
    return { ok: true, teamId };
}

const plugin = new TeamPlugin({
    join: ({ teamId, teamName, playerId }) =>
        notify("joined", {
            teamId,
            teamName: shared.teams.get(teamId)?.teamName ?? teamName,
            playerId,
        }),
    leave: ({ teamId, playerId }) =>
        notify("left", {
            teamId,
            teamName: shared.teams.get(teamId)?.teamName ?? teamId,
            playerId,
        }),
});

// ------------------------------------------------------------ 所属の追跡

/**
 * WHY: coe コンテンツでは、通知は Controller の broadcast() に載せ替えられて
 * playerId の無い MessageEvent として流れる。
 */
function accept(event: unknown): void {
    if (!Array.isArray(event)) {
        return;
    }
    const payload = decodeTeamNotification(
        event[2] ?? RESERVED_PLAYER_ID,
        event[3],
    );
    if (payload && shared.teams.apply(payload)) {
        shared.render();
    }
}

function attach(): boolean {
    const content = store()?.currentLocalInstance?.gameContent;
    if (!content?.onTick) {
        return false;
    }
    const playId = currentPlayId();
    if (playId !== shared.playId) {
        shared.playId = playId;
        shared.teams = new TeamStore();
        shared.render();
    }
    if (!shared.attached.has(content)) {
        shared.attached.add(content);
        void follow(content, playId);
    }
    return true;
}

/** onTick に繋ぐ前に流れた分を playlog から拾い、その後は onTick で追う */
async function follow(
    content: GameContentLike,
    playId: string | null,
): Promise<void> {
    let waiting: unknown[] | null = [];
    content.onTick!.add((arg) => {
        for (const event of arg?.events ?? []) {
            if (waiting) {
                waiting.push(event);
            } else {
                accept(event);
            }
        }
    });
    const past = playId == null ? [] : await fetchPastEvents(playId);
    if (playId === shared.playId) {
        // WHY: 両方に含まれるイベントがあっても、同じ並びを続けて適用した最後の
        // 状態は変わらない
        past.concat(waiting).forEach(accept);
    }
    waiting = null;
}

async function fetchPastEvents(playId: string): Promise<unknown[]> {
    try {
        const res = await fetch(`/api/plays/${playId}/playlog`);
        if (res.ok) {
            const { tickList } = (await res.json()) as { tickList?: unknown };
            return collectEvents(tickList);
        }
    } catch (_err) {
        // 以降の参加・脱退は onTick で追える
    }
    return [];
}

/**
 * WHY: playlog の形は cli-serve の内部の取り決めで、版によって変わりうる。
 * 通知らしい配列を拾い、decodeTeamNotification に判定させる。
 */
function collectEvents(value: unknown, depth = 0): unknown[] {
    if (!Array.isArray(value) || depth > 6) {
        return [];
    }
    if (
        typeof value[0] === "number" &&
        value[3] !== null &&
        typeof value[3] === "object" &&
        !Array.isArray(value[3])
    ) {
        return [value];
    }
    return value.flatMap((child) => collectEvents(child, depth + 1));
}

// ------------------------------------------------------------ 画面

function render(): void {
    if (!body) {
        return;
    }
    const scrollTop = body.scrollTop;
    const selfId = store()?.player?.id ?? null;
    const teams = shared.teams.list();
    const joined = teams.filter(
        (team) => selfId !== null && team.playerIds.includes(selfId),
    );
    body.textContent = "";
    body.append(
        heading("このプレイヤーに表示される所属"),
        teamList(joined, selfId, "所属しているチームはありません"),
        heading("すべてのチーム（動作確認用）"),
        teamList(teams, selfId, "チームはまだありません"),
    );
    body.scrollTop = scrollTop;
}

function heading(text: string): HTMLElement {
    return create(
        "div",
        { fontWeight: "600", marginTop: "8px" },
        { textContent: text },
    );
}

function teamList(
    teams: Team[],
    selfId: string | null,
    emptyText: string,
): HTMLElement {
    if (teams.length === 0) {
        return create(
            "div",
            { fontSize: "12px", opacity: "0.7", marginTop: "8px" },
            { textContent: emptyText },
        );
    }
    const list = create("div", {});
    for (const { teamId, teamName, playerIds } of teams) {
        const row = create("div", {
            borderLeft: "3px solid #4a7bd0",
            padding: "2px 0 2px 8px",
            margin: "6px 0",
            overflowWrap: "anywhere",
        });
        row.append(
            create(
                "div",
                { fontWeight: "600" },
                {
                    textContent: `${teamName}（${teamId}） ${playerIds.length}人`,
                },
            ),
            ...playerIds.map((playerId) =>
                create(
                    "div",
                    {},
                    {
                        textContent:
                            playerId +
                            (playerId === selfId ? "（このプレイヤー）" : ""),
                    },
                ),
            ),
        );
        list.append(row);
    }
    return list;
}

getDock().register({
    id: "team",
    label: "チーム",
    heading: "チーム（実行基盤の代役）",
    build: () => {
        body = create("div", {
            font: '13px/1.6 system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif',
            maxHeight: "60vh",
            overflowY: "auto",
        });
        render();
        return body;
    },
    onClose: () => {
        body = null;
    },
});

if (!attach()) {
    const timer = setInterval(() => {
        if (attach()) {
            clearInterval(timer);
        }
    }, 200);
}

export default () => {
    const game = { external: {} as { [key: string]: unknown } };
    plugin.onload(game);
    return game.external[plugin.name];
};
