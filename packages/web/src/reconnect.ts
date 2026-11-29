/**
 * The reconnect policy every live socket shares: the control plane's viewer and the two MCP Apps embeds
 * (`embed_live.ts`, `embed_stream.ts`). Data and arithmetic only, no DOM, so an embed bundle pulls in nothing else.
 */

/** Auto-reconnect backoff (R6): 750 ms doubling to 15 s. */
const RECONNECT_BASE_MS = 750;
const RECONNECT_MAX_MS = 15_000;

/**
 * How long a dropped view keeps trying before it gives up for good (B6.2).
 *
 * This replaces the old eight-attempt budget, which with exponential backoff
 * expired after about a minute — long enough for a page reload, nowhere near
 * long enough for a laptop to come off standby, a VPN to re-establish, or a
 * server to finish restarting. Ten minutes is the window in which a recording
 * session is still plausibly the *same* session, and the credential is still in
 * memory. Past it, the honest answer is that this view is gone.
 *
 * The window opens on the first drop after a good connection and is measured
 * from there, so a view that reconnects cleanly starts a fresh ten minutes and
 * one that flaps for ten minutes still stops.
 */
export const RECOVERY_WINDOW_MS = 600_000;

/**
 * How long to wait before reconnect attempt `attempt`, given what is left of the
 * recovery window and any cool-off a 429 imposed (B6.2, F3).
 *
 * It is the whole of the retry policy and the only part of it that can be
 * asserted without a browser: the backoff grows, a cool-off outranks it, and
 * neither may push the next attempt past the end of the window — waiting beyond
 * the deadline would mean the last attempt never happens.
 */
export function nextRetryDelayMs(attempt: number, remainingMs: number, coolOffMs = 0): number {
	const backoff = Math.min(RECONNECT_BASE_MS * 2 ** (attempt - 1), RECONNECT_MAX_MS);
	return Math.min(Math.max(backoff, coolOffMs), remainingMs);
}
