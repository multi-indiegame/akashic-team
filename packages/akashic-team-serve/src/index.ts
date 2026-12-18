/**
 * akashic serve 用の team バックエンド。
 *
 * ゲーム開発者が sandbox.config.js の client.external から参照する。
 *
 * WHY: akashic serve は client.external に渡された 1 ファイルを、module と exports
 * しか無いスコープで評価する。require() が無いので依存はすべてバンドルする
 * （scripts/build.js）。
 *
 * WHY: 所属は全インスタンスで同じになるので、画面で動いているインスタンスから
 * 受け取ったものをそのまま表示する。途中から開いた画面でも、ゲームが最新の状態に
 * 追いつけば表示も追いつく。
 */
import { create, getDock } from "@multi-indiegame/akashic-serve-extension-dock";
import {
    TeamMember,
    TeamPlugin,
    TeamState,
} from "@multi-indiegame/akashic-team-plugin";

/** akashic serve がページに出しているもののうち、使う部分だけ */
interface ServeGlobals {
    store?: {
        /** id はコンテンツから見た `g.game.selfId` と一致する */
        player?: { id?: string } | null;
    } | null;
}

/**
 * WHY: このファイルはインスタンスが作られるたびに評価し直されるが、画面を出すのは
 * 最初に登録したコピーだけ。状態を window に置いて全部のコピーで共有する。
 */
interface SharedState {
    teams: TeamState[];
    render: () => void;
    /** いま画面で動いているインスタンスに渡した external */
    current: object | null;
}

const host = window as unknown as {
    akashicServe?: ServeGlobals;
    __testbed?: ServeGlobals;
    __akashicTeamServe?: SharedState;
};

let body: HTMLElement | null = null;

const shared: SharedState = (host.__akashicTeamServe ??= {
    teams: [],
    render,
    current: null,
});

function store() {
    return (host.akashicServe ?? host.__testbed)?.store;
}

function show(teams: TeamState[]): void {
    shared.teams = teams;
    shared.render();
}

// ------------------------------------------------------------ 画面

function render(): void {
    if (!body) {
        return;
    }
    const scrollTop = body.scrollTop;
    const selfId = store()?.player?.id ?? null;
    const { teams } = shared;
    const joined = teams.filter(
        (team) =>
            selfId !== null &&
            team.members.some((member) => member.playerId === selfId),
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
    teams: TeamState[],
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
    for (const { teamId, name, members } of teams) {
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
                    textContent: `${name}（${teamId}） ${members.length}人`,
                },
            ),
            ...members.map((member) =>
                create(
                    "div",
                    {},
                    {
                        textContent:
                            memberLabel(member) +
                            (member.playerId === selfId
                                ? "（このプレイヤー）"
                                : ""),
                    },
                ),
            ),
        );
        list.append(row);
    }
    return list;
}

function memberLabel({ playerId, name }: TeamMember): string {
    return name === undefined ? playerId : `${name} [${playerId}]`;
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

export default () => {
    const plugin = new TeamPlugin({
        update: (teams) => {
            // WHY: 新しいプレイへ切り替えた直後に、前のプレイから呼ばれうる
            if (shared.current === plugin) {
                show(teams);
            }
        },
    });
    shared.current = plugin;
    show([]);
    return plugin.createExternal();
};
