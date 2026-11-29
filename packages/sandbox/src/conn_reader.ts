/**
 * Buffered reads over one byte connection: CRLF lines, exact lengths, whatever arrives, an HTTP head, and the framing
 * of a chunked body. The Docker engine client (`engine.ts`) and the git forwarder (`git_forwarder.ts`) both read
 * HTTP/1.1 by hand over raw connections; each answers a malformed or short stream with its own error type, so the
 * failures are built by a factory the caller passes in.
 */
import { headEnd } from './proxy.ts';

/** Why a read failed; the caller turns each into its own error and message. */
export type ReadFailure = 'line-too-long' | 'ended-early' | 'ended-inside-frame' | 'too-large' | 'bad-chunk';

/** The one method a {@linkcode ConnReader} needs from its connection. */
export interface ReadableConn {
	read(buffer: Uint8Array): Promise<number | null>;
}

/** How much one `read` asks the connection for. */
const READ_CHUNK = 64 * 1024;

/** Buffered reads over one connection. Lines decode as `encoding`; an HTTP head always decodes as Latin-1. */
export class ConnReader {
	#buffer = new Uint8Array(0);
	#start = 0;
	#eof = false;
	readonly #conn: ReadableConn;
	readonly #fail: (failure: ReadFailure) => Error;
	readonly #decoder: TextDecoder;

	constructor(conn: ReadableConn, fail: (failure: ReadFailure) => Error, encoding: 'utf-8' | 'latin1') {
		this.#conn = conn;
		this.#fail = fail;
		this.#decoder = new TextDecoder(encoding);
	}

	/** Bytes read from the connection and not yet handed out. */
	get buffered(): number {
		return this.#buffer.length - this.#start;
	}

	/** Whatever is buffered and not yet read, handed over. */
	take(): Uint8Array {
		const rest = this.#buffer.slice(this.#start);
		this.#buffer = new Uint8Array(0);
		this.#start = 0;
		return rest;
	}

	async #fill(): Promise<boolean> {
		if (this.#eof) return false;
		const chunk = new Uint8Array(READ_CHUNK);
		const n = await this.#conn.read(chunk);
		if (n === null) {
			this.#eof = true;
			return false;
		}
		const next = new Uint8Array(this.buffered + n);
		next.set(this.#buffer.subarray(this.#start));
		next.set(chunk.subarray(0, n), this.buffered);
		this.#buffer = next;
		this.#start = 0;
		return true;
	}

	/** One CRLF-terminated line, without its CRLF; fails past `max` bytes or at the end of the stream. */
	async line(max: number): Promise<string> {
		for (;;) {
			const view = this.#buffer.subarray(this.#start);
			for (let i = 0; i + 1 < view.length; i++) {
				if (view[i] === 13 && view[i + 1] === 10) {
					const text = this.#decoder.decode(view.subarray(0, i));
					this.#start += i + 2;
					return text;
				}
			}
			if (view.length > max) throw this.#fail('line-too-long');
			if (!(await this.#fill())) throw this.#fail('ended-early');
		}
	}

	/** The head up to its blank line (not included), as Latin-1 text; null when it does not fit or never ends. */
	async head(max: number): Promise<string | null> {
		for (;;) {
			const view = this.#buffer.subarray(this.#start);
			const end = headEnd(view);
			if (end >= 0) {
				if (end > max) return null;
				this.#start += end + 4;
				return new TextDecoder('latin1').decode(view.subarray(0, end));
			}
			if (view.length > max) return null;
			if (!(await this.#fill())) return null;
		}
	}

	/** Exactly `n` bytes; fails at the end of the stream. */
	async exact(n: number): Promise<Uint8Array> {
		while (this.buffered < n) {
			if (!(await this.#fill())) throw this.#fail('ended-early');
		}
		const out = this.#buffer.slice(this.#start, this.#start + n);
		this.#start += n;
		return out;
	}

	/** Exactly `n` bytes, or null when the stream ends cleanly before the first of them. */
	async exactOrEnd(n: number): Promise<Uint8Array | null> {
		while (this.buffered < n) {
			if (!(await this.#fill())) {
				if (this.buffered === 0) return null;
				throw this.#fail('ended-inside-frame');
			}
		}
		return await this.exact(n);
	}

	/** Up to `max` bytes, whatever is buffered first; null at the end of the stream. */
	async some(max: number): Promise<Uint8Array | null> {
		if (this.buffered === 0 && !(await this.#fill())) return null;
		const n = Math.min(max, this.buffered);
		const out = this.#buffer.slice(this.#start, this.#start + n);
		this.#start += n;
		return out;
	}

	/** Everything up to the end of the stream; fails once more than `max` bytes are buffered. */
	async rest(max: number): Promise<Uint8Array> {
		while (await this.#fill()) {
			if (this.buffered > max) throw this.#fail('too-large');
		}
		return this.take();
	}

	/** A chunked body's next size line (extensions ignored): the chunk's length, 0 for the last chunk. */
	async chunkSize(): Promise<number> {
		const sizeLine = (await this.line(1024)).split(';')[0]!.trim();
		if (!/^[0-9a-fA-F]{1,8}$/.test(sizeLine)) throw this.#fail('bad-chunk');
		return parseInt(sizeLine, 16);
	}

	/** After the last chunk: the trailer lines, each at most `max` bytes, up to the blank line that ends them. */
	async skipTrailers(max: number): Promise<void> {
		while ((await this.line(max)) !== '');
	}

	/** The CRLF that ends one chunk's data. */
	async chunkEnd(): Promise<void> {
		if ((await this.line(2)) !== '') throw this.#fail('bad-chunk');
	}
}
