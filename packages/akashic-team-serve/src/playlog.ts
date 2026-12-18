/**
 * チームの状態を akashic serve の playlog へ流す。
 *
 * WHY: 所属が伝わるのは akashic serve の**サーバ側**（`server.external`）で、
 * ブラウザ側からは見えない。cli-serve には `server.external` のモジュールから
 * ブラウザへ送る口が無いので、playlog に載せてパッシブインスタンスへ配る。
 */
import * as http from "http";
import * as https from "https";
import type { Team } from "@multi-indiegame/akashic-team-plugin";
import { SnapshotTransport, encodeSnapshotEvent } from "./channel";

/**
 * cli-serve は 100KB を超える本文を 413 で拒否する。
 *
 * WHY: 拒否されると、メンバーが減るまで画面が更新されなくなる。
 */
const MAX_BODY_BYTES = 80 * 1024;

/** 送信に失敗したときに、もう一度試すまでの間隔 */
const RETRY_MS = 3000;

/** 応答を待つ時間 */
const REQUEST_TIMEOUT_MS = 5000;

/** 同じ理由の警告を出し直すまでの間隔 */
const WARN_INTERVAL_MS = 30 * 1000;

/** プレイの解決をやり直す回数と間隔 */
const RESOLVE_ATTEMPTS = 3;
const RESOLVE_RETRY_MS = 500;

export interface ServeOrigin {
    protocol: string;
    hostname: string;
    port: number;
}

interface HttpResult {
    status: number;
    text: string;
}

/** 1 プレイにつき 1 つ作る。送り先のプレイを起動時に 1 回だけ決める */
export class SnapshotSender {
    _origin: ServeOrigin;
    _transport: SnapshotTransport;
    _operationCode: number;
    _playId: number | null = null;
    _pending: Team[] | null = null;
    /** プレイの解決中か送信中。送信を重ねて順序が入れ替わるのを防ぐ */
    _busy = true;
    _seq = 0;
    _warnedAt: Map<string, number> = new Map();

    constructor(
        origin: ServeOrigin,
        transport: SnapshotTransport,
        operationCode: number,
    ) {
        this._origin = origin;
        this._transport = transport;
        this._operationCode = operationCode;
        void this._resolvePlayId(Date.now()).then(() => {
            this._busy = false;
            void this._flush();
        });
    }

    send(teams: Team[]): void {
        this._pending = teams;
        void this._flush();
    }

    async _flush(): Promise<void> {
        if (this._busy) {
            return;
        }
        this._busy = true;
        while (this._pending) {
            const teams = this._pending;
            this._pending = null;
            if (!(await this._post(teams))) {
                // 待つ間に新しい状態が来ていれば、そちらを送る
                this._pending ??= teams;
                await sleep(RETRY_MS);
            }
        }
        this._busy = false;
    }

    async _post(teams: Team[]): Promise<boolean> {
        const body = this._buildBody(teams);
        const play = this._playId ?? "latest";
        try {
            const { status } = await request(
                this._origin,
                "POST",
                `/api/public/v1/plays/${play}/playlog`,
                body,
            );
            if (status === 200) {
                return true;
            }
            this._warn(
                `status:${status}`,
                `akashic serve の playlog API が ${status} を返しました。画面の表示が古いままになります`,
            );
        } catch (err) {
            const message = (err as Error).message;
            this._warn(
                `error:${message}`,
                `akashic serve へチームの情報を送れませんでした: ${message}`,
            );
        }
        return false;
    }

    _buildBody(teams: Team[]): string {
        const seq = ++this._seq;
        const wrap = (sent: Team[], truncated: boolean): string =>
            JSON.stringify({
                events: [
                    encodeSnapshotEvent(
                        {
                            playId: this._playId,
                            seq,
                            at: Date.now(),
                            truncated,
                            teams: sent,
                        },
                        this._transport,
                        this._operationCode,
                    ),
                ],
            });
        const full = wrap(teams, false);
        if (Buffer.byteLength(full) <= MAX_BODY_BYTES) {
            return full;
        }
        this._warn(
            "truncated",
            "メンバーが多いため、一部を除いて画面へ送りました",
        );
        const sent: Team[] = [];
        let rest = MAX_BODY_BYTES - Buffer.byteLength(wrap([], true));
        for (const team of teams) {
            const members: Team["members"] = [];
            const copy = { ...team, members };
            rest -= sizeOf(copy);
            if (rest < 0) {
                break;
            }
            sent.push(copy);
            for (const member of team.members) {
                const size = sizeOf(member);
                if (size > rest) {
                    break;
                }
                rest -= size;
                members.push(member);
            }
        }
        return wrap(sent, true);
    }

    /**
     * 自分がどのプレイに属するかを決める。
     *
     * WHY: `server.external` には playId が渡らない。プレイはこのモジュールが
     * 呼ばれるより先に作られるので、その時刻以前に作られた最新のプレイを選ぶ。
     */
    async _resolvePlayId(bornAt: number): Promise<void> {
        for (let i = 0; i < RESOLVE_ATTEMPTS; i++) {
            if (i > 0) {
                await sleep(RESOLVE_RETRY_MS);
            }
            try {
                const { text } = await request(
                    this._origin,
                    "GET",
                    "/api/plays",
                );
                this._playId = findOwnPlayId(text, bornAt);
            } catch (_err) {}
            if (this._playId != null) {
                return;
            }
        }
        this._warn(
            "unresolved-play",
            "どのプレイのチームかを決められませんでした。" +
                "最新のプレイへ送るので、複数のプレイを開いていると表示が混ざります",
        );
    }

    _warn(reason: string, message: string): void {
        const now = Date.now();
        const last = this._warnedAt.get(reason);
        if (last != null && now - last < WARN_INTERVAL_MS) {
            return;
        }
        this._warnedAt.set(reason, now);
        console.warn(`[akashic-team-serve] ${message}`);
    }
}

function findOwnPlayId(text: string, bornAt: number): number | null {
    const { data } = JSON.parse(text) as {
        data?: { playId?: unknown; createdAt?: unknown }[];
    };
    let found: { id: number; createdAt: number } | null = null;
    for (const play of data ?? []) {
        const id = Number(play.playId);
        const createdAt = Number(play.createdAt);
        if (
            Number.isFinite(id) &&
            createdAt <= bornAt &&
            (!found || createdAt >= found.createdAt)
        ) {
            found = { id, createdAt };
        }
    }
    return found && found.id;
}

function request(
    origin: ServeOrigin,
    method: string,
    path: string,
    body?: string,
): Promise<HttpResult> {
    return new Promise((resolve, reject) => {
        const client = origin.protocol === "https" ? https : http;
        const req = client.request(
            {
                host: origin.hostname,
                port: origin.port,
                path,
                method,
                headers:
                    body === undefined
                        ? {}
                        : {
                              "content-type": "application/json",
                              "content-length": Buffer.byteLength(body),
                          },
            },
            (res) => {
                let text = "";
                res.setEncoding("utf8");
                res.on("data", (chunk: string) => (text += chunk));
                res.on("end", () =>
                    resolve({ status: res.statusCode ?? 0, text }),
                );
                res.on("error", reject);
            },
        );
        req.on("error", reject);
        req.setTimeout(REQUEST_TIMEOUT_MS, () =>
            req.destroy(
                new Error(`${REQUEST_TIMEOUT_MS} ミリ秒以内に応答がありません`),
            ),
        );
        req.end(body);
    });
}

function sizeOf(value: unknown): number {
    return Buffer.byteLength(JSON.stringify(value)) + 1;
}

/** WHY: 待っている間も akashic serve を終了できるよう、タイマーで引き止めない */
function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, ms).unref();
    });
}
