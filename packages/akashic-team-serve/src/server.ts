/**
 * akashic serve のアクティブインスタンスでチーム名の登録を受け付ける。
 *
 * ゲーム開発者が sandbox.config.js の server.external から参照する。
 *
 * WHY: akashic serve は server.external のモジュールを require し、module.exports を
 * 引数なしで呼んで、戻り値を g.game.external.<名前> に入れる。
 */
import {
    TeamPlugin,
    TeamResult,
    buildTeamNotificationEvent,
} from "@multi-indiegame/akashic-team-plugin";
import { resolveServeOrigin } from "./serve-origin";

const ATTEMPTS = 5;
const RETRY_MS = 500;

async function setTeamName({
    teamId,
    teamName,
}: {
    teamId: string;
    teamName: string;
}): Promise<TeamResult> {
    const origin = resolveServeOrigin();
    const body = JSON.stringify({
        events: [
            buildTeamNotificationEvent({ action: "named", teamId, teamName }),
        ],
    });
    let failure = "";
    for (let i = 0; i < ATTEMPTS; i++) {
        // WHY: 起動直後のシーンから呼ばれると、akashic serve がまだ待ち受けを
        // 始めていないか、プレイを登録し終えていないことがある
        if (i > 0) {
            await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        }
        try {
            const res = await fetch(
                `${origin}/api/public/v1/plays/latest/playlog`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body,
                },
            );
            if (res.ok) {
                return { ok: true, teamId };
            }
            failure = `playlog API が ${res.status} を返しました`;
        } catch (err) {
            failure = String(err);
        }
    }
    console.error(
        `[akashic-team-serve] ${origin} へチーム名を送れませんでした: ${failure}。` +
            "akashic serve の URL と違う場合は、環境変数 AKASHIC_TEAM_SERVE_ORIGIN で指定してください",
    );
    return { ok: false, teamId, reason: "Unknown" };
}

export = () => new TeamPlugin({ setTeamName }).createExternal();
