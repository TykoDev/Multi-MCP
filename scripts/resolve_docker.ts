/**
 * @module
 * The Docker CLI, found once for every Docker tier. Run as a script (`deno task resolve:docker`), it prints the
 * absolute path the container, sandbox and Compose tiers grant to `--allow-run`; imported, {@linkcode grantedDocker}
 * is how those tiers find the binary that grant names.
 */
import { DELIMITER, join, resolve } from '@std/path';

/** Every `PATH` entry's `docker` (`docker.exe` on Windows), absolute, in `PATH` order. Reads `PATH`. */
export function dockerCandidates(): string[] {
	const executable = Deno.build.os === 'windows' ? 'docker.exe' : 'docker';
	return (Deno.env.get('PATH') ?? '').split(DELIMITER)
		.filter((entry) => entry !== '')
		.map((entry) => resolve(join(entry.replace(/^"|"$/g, ''), executable)));
}

/**
 * The first Docker CLI on `PATH` this process's run grant names, or `undefined`. A tier runs that absolute path, never
 * `docker` by name, so the binary it spawns is the one `resolve:docker` granted.
 */
export async function grantedDocker(): Promise<string | undefined> {
	for (const candidate of dockerCandidates()) {
		try {
			if ((await Deno.permissions.query({ name: 'run', command: candidate })).state === 'granted') return candidate;
		} catch { /* a PATH entry the permissions API cannot spell */ }
	}
	return undefined;
}

if (import.meta.main) {
	for (const candidate of dockerCandidates()) {
		try {
			if ((await Deno.stat(candidate)).isFile) {
				console.log(candidate);
				Deno.exit(0);
			}
		} catch (cause) {
			if (!(cause instanceof Deno.errors.NotFound) && !(cause instanceof Deno.errors.PermissionDenied)) throw cause;
		}
	}
	console.error('Docker CLI is not on PATH');
	Deno.exit(1);
}
