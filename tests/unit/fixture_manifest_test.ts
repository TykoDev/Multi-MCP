/**
 * The capture corpus is hash-pinned: every page `tests/fixtures/manifest.json` lists is the exact HTML its recorded
 * CDP captures were taken from. An edited page with old captures would let a test pass against a tree the page no
 * longer produces, so the pin is checked rather than only claimed.
 */
import { assert, assertEquals } from '@std/assert';
import { encodeHex } from '@std/encoding/hex';

interface Manifest {
	readonly pages: ReadonlyArray<{ readonly page: string; readonly html_sha256: string }>;
}

Deno.test('fixture manifest: every listed page matches its pinned SHA-256', async () => {
	const manifest = JSON.parse(await Deno.readTextFile('tests/fixtures/manifest.json')) as Manifest;
	assert(manifest.pages.length > 0, 'the manifest lists pages');
	for (const { page, html_sha256 } of manifest.pages) {
		const bytes = await Deno.readFile(`tests/fixtures/pages/${page}`);
		const digest = encodeHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
		assertEquals(digest, html_sha256, `${page} changed without a new capture and pin`);
	}
});
