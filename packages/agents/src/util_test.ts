/** The agents' byte bounds: UTF-8 sizes, and truncation that never splits a character. */
import { assert, assertEquals } from '@std/assert';
import { clip, jsonBytes } from './util.ts';

const utf8 = (text: string): number => new TextEncoder().encode(text).length;

Deno.test('clip keeps text that fits and cuts the rest to the most whole characters that fit', () => {
	assertEquals(clip('abc', 3), 'abc');
	assertEquals(clip('abcdef', 4), 'abcd');
	// 'é' is two bytes: a cut inside it backs off to the character before.
	assertEquals(clip('aéb', 2), 'a');
	assertEquals(clip('aéb', 3), 'aé');
	assertEquals(clip('', 0), '');
	assertEquals(clip('x', 0), '');
});

Deno.test('clip never splits an astral character (a surrogate pair, four UTF-8 bytes)', () => {
	const text = 'a' + '😀'.repeat(50);
	for (let limit = 0; limit <= utf8(text); limit++) {
		const cut = clip(text, limit);
		assert(utf8(cut) <= limit, `limit ${limit}: ${utf8(cut)} bytes`);
		// The longest prefix of whole characters: one more character would not fit.
		const next = [...text].slice(0, [...cut].length + 1).join('');
		assert(cut === text || utf8(next) > limit, `limit ${limit}: stopped short`);
		assert(!/[\uD800-\uDBFF]$/.test(cut), `limit ${limit}: ends in a lone high surrogate`);
		assert(!cut.includes('�'), `limit ${limit}: a replacement character`);
	}
});

Deno.test('jsonBytes measures UTF-8 bytes, not UTF-16 code units', () => {
	assertEquals(jsonBytes({ a: 1 }), 7);
	assertEquals(jsonBytes('日本'), 8); // two quotes plus two three-byte characters; `.length` would say 4
	assertEquals(jsonBytes(undefined), 4); // measured as `null`, never a crash
});
