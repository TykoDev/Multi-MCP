/**
 * All-or-nothing replacement of a small text file (the login, origin and user stores): the text goes to a temporary
 * file beside the target, unique per write so two concurrent writes cannot rename each other's half-written file into
 * place, and is renamed over the target. Any failure — a full disk mid-write as much as a refused rename — removes the
 * temporary, so no `*.tmp` is left to sit beside the store.
 */

/** Replaces `path` with `text`, or leaves it as it was and throws. */
export async function replaceTextFile(path: string, text: string): Promise<void> {
	const temporary = `${path}.${crypto.randomUUID()}.tmp`;
	try {
		await Deno.writeTextFile(temporary, text);
		await Deno.rename(temporary, path);
	} catch (cause) {
		await Deno.remove(temporary).catch(() => {});
		throw cause;
	}
}

/** {@linkcode replaceTextFile} for the start-up paths that run before anything can await. */
export function replaceTextFileSync(path: string, text: string): void {
	const temporary = `${path}.${crypto.randomUUID()}.tmp`;
	try {
		Deno.writeTextFileSync(temporary, text);
		Deno.renameSync(temporary, path);
	} catch (cause) {
		try {
			Deno.removeSync(temporary);
		} catch {
			// Never written, or already gone: nothing to clean up.
		}
		throw cause;
	}
}
