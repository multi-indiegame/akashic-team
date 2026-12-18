/**
 * akashic serve の待ち受け先を決める。
 *
 * WHY: server.external のモジュールは引数なしで呼ばれ、ポートもホストも渡されない。
 * 同じプロセスで動くことを使って、cli-serve の起動引数と設定から読む。
 */
export function resolveServeOrigin(): string {
    const specified = process.env["AKASHIC_TEAM_SERVE_ORIGIN"];
    if (specified) {
        return specified.replace(/\/+$/, "");
    }
    const config = readServerGlobalConfig();
    const protocol = config.protocol ?? "http";
    const hostname = readOption(["--hostname", "-H"]) ?? config.hostname;
    const port = readOption(["--port", "-p"]) ?? config.port ?? 3300;
    return `${protocol}://${hostname ?? "localhost"}:${port}`;
}

interface ServerGlobalConfig {
    protocol?: string;
    hostname?: string;
    port?: number;
}

/**
 * WHY: cli-serve の内部で、公開 API ではない。グローバルに入れた cli-serve からは
 * 読めないこともあるので、読めなければ既定値に任せる。
 */
function readServerGlobalConfig(): ServerGlobalConfig {
    try {
        return (
            require("@akashic/akashic-cli-serve/lib/server/common/ServerGlobalConfig.js")
                .serverGlobalConfig ?? {}
        );
    } catch (_err) {
        return {};
    }
}

function readOption(names: string[]): string | null {
    const argv = process.argv;
    for (let i = 0; i < argv.length; i++) {
        for (const name of names) {
            if (argv[i] === name && i + 1 < argv.length) {
                return argv[i + 1];
            }
            if (argv[i].startsWith(name + "=")) {
                return argv[i].slice(name.length + 1);
            }
        }
    }
    return null;
}
