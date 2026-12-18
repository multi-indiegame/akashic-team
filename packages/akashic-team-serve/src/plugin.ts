/**
 * akashic serve のブラウザ側で、チームの所属を画面に出すプラグイン。
 *
 * ゲーム開発者が sandbox.config.js の client.external から参照する。
 *
 * WHY: akashic serve は client.external に渡された 1 ファイルを、module と exports
 * しか無いスコープで評価する。require() が無いので依存はすべてバンドルする
 * （scripts/build-plugin.js）。
 */
import { create, getDock } from "@multi-indiegame/akashic-serve-extension-dock";
import type { Team, TeamMember } from "@multi-indiegame/akashic-team-plugin";
import { Snapshot, decodeSnapshot } from "./channel";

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
        // WHY: cli-serve は playId を文字列で持つ。送られてくる側は数値
        currentPlay?: { playId?: number | string } | null;
    } | null;
}

/**
 * WHY: このファイルはインスタンスが作られるたびに評価し直されるが、画面を出すのは
 * 最初に登録したコピーだけ。状態を window に置いて全部のコピーで共有する。
 */
interface SharedState {
    latest: Snapshot | null;
    playId: number | null;
    render: () => void;
    attached: WeakSet<GameContentLike>;
}

const host = window as unknown as {
    akashicServe?: ServeGlobals;
    __testbed?: ServeGlobals;
    __akashicTeamServe?: SharedState;
};

const shared: SharedState = (host.__akashicTeamServe ??= {
    latest: null,
    playId: null,
    render,
    attached: new WeakSet<GameContentLike>(),
});

let body: HTMLElement | null = null;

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

function store() {
    return (host.akashicServe ?? host.__testbed)?.store;
}

function currentPlayId(): number | null {
    const raw = store()?.currentPlay?.playId;
    return raw == null ? null : Number(raw);
}

function render(): void {
    if (!body) {
        return;
    }
    const scrollTop = body.scrollTop;
    const selfId = store()?.player?.id ?? null;
    const latest = shared.latest;
    const teams = latest?.teams ?? [];
    const joined = teams.filter((team) => isMember(team, selfId));
    body.textContent = "";
    body.appendChild(heading("このプレイヤーに表示される所属"));
    body.appendChild(
        teamList(joined, selfId, "所属しているチームはありません"),
    );
    body.appendChild(heading("すべてのチーム（動作確認用）"));
    body.appendChild(teamList(teams, selfId, "チームはまだありません"));
    if (latest) {
        body.appendChild(
            note(
                `最終更新 ${new Date(latest.at).toLocaleTimeString()}` +
                    (latest.truncated
                        ? "（メンバーが多いため、一部を表示していません）"
                        : ""),
            ),
        );
    }
    body.scrollTop = scrollTop;
}

function isMember(team: Team, playerId: string | null): boolean {
    return team.members.some((member) => member.playerId === playerId);
}

function heading(text: string): HTMLElement {
    return create(
        "div",
        { fontWeight: "600", marginTop: "8px" },
        { textContent: text },
    );
}

function note(text: string): HTMLElement {
    return create(
        "div",
        { fontSize: "12px", opacity: "0.7", marginTop: "8px" },
        { textContent: text },
    );
}

function teamList(
    teams: Team[],
    selfId: string | null,
    emptyText: string,
): HTMLElement {
    if (teams.length === 0) {
        return note(emptyText);
    }
    const list = create("div", {});
    for (const team of teams) {
        const row = create("div", {
            borderLeft: "3px solid #4a7bd0",
            padding: "2px 0 2px 8px",
            margin: "6px 0",
            overflowWrap: "anywhere",
        });
        row.appendChild(
            create(
                "div",
                { fontWeight: "600" },
                {
                    textContent: `${team.name}（${team.teamId}） ${team.members.length}人`,
                },
            ),
        );
        for (const member of team.members) {
            row.appendChild(
                create(
                    "div",
                    {},
                    {
                        textContent:
                            describeMember(member) +
                            (member.playerId === selfId
                                ? "（このプレイヤー）"
                                : ""),
                    },
                ),
            );
        }
        list.appendChild(row);
    }
    return list;
}

function describeMember(member: TeamMember): string {
    return member.name === undefined
        ? member.playerId
        : `${member.name} [${member.playerId}]`;
}

function accept(event: unknown): void {
    const snapshot = decodeSnapshot(event);
    if (
        !snapshot ||
        (snapshot.playId != null && snapshot.playId !== shared.playId)
    ) {
        return;
    }
    if (shared.latest && shared.latest.seq >= snapshot.seq) {
        return;
    }
    shared.latest = snapshot;
    shared.render();
}

function attach(): boolean {
    const content = store()?.currentLocalInstance?.gameContent;
    if (!content?.onTick) {
        return false;
    }
    const playId = currentPlayId();
    if (playId !== shared.playId) {
        shared.playId = playId;
        shared.latest = null;
        shared.render();
    }
    if (shared.attached.has(content)) {
        return true;
    }
    shared.attached.add(content);
    content.onTick.add((arg) => arg?.events?.forEach(accept));
    void recover(playId);
    return true;
}

/** onTick に繋ぐ前に流れた分を、playlog から拾い直す */
async function recover(playId: number | null): Promise<void> {
    if (playId == null) {
        return;
    }
    try {
        const res = await fetch(`/api/plays/${playId}/playlog`);
        if (res.ok) {
            const { tickList } = (await res.json()) as { tickList?: unknown };
            collectEvents(tickList).forEach(accept);
        }
    } catch (_err) {
        // 次に所属が変わったときに追いつく
    }
}

/**
 * WHY: playlog の形は cli-serve の内部の取り決めで、版によって変わりうる。
 * イベントらしい配列を拾い、decodeSnapshot に判定させる。
 */
function collectEvents(value: unknown, depth = 0): unknown[] {
    if (!Array.isArray(value) || depth > 6) {
        return [];
    }
    if (typeof value[0] === "number" && value.length >= 4) {
        return [value];
    }
    return value.flatMap((child) => collectEvents(child, depth + 1));
}

if (!attach()) {
    const timer = setInterval(() => {
        if (attach()) {
            clearInterval(timer);
        }
    }, 200);
}

// WHY: akashic serve は module.exports を 2 段で呼び、戻り値を
// g.game.external.<名前> に入れる。所属を伝えられるのはアクティブインスタンス
// だけなので、ブラウザ側へは何も渡さない
export default () => ({});
