/// <reference lib="deno.ns" />
import { assertEquals } from '@std/assert';
import { activityOf, meterTone, share } from './session_activity.ts';
import { formatDuration } from './ui.ts';

const now = Date.parse('2026-10-11T12:00:00.000Z');
const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();

Deno.test('activity: watched, held or recently used is active; otherwise idle, with when the reaper closes it', () => {
	const base = { viewer_count: 0, human_has_control: false };
	assertEquals(activityOf({ ...base, last_used_at: ago(30) }, undefined, now).active, true);
	assertEquals(activityOf({ ...base, viewer_count: 1, last_used_at: ago(4000) }, undefined, now).active, true);
	assertEquals(
		activityOf({ ...base, human_has_control: true, last_used_at: ago(4000) }, undefined, now).reason,
		'A person holds control',
	);
	const idle = activityOf({ ...base, last_used_at: ago(600) }, { idle_seconds: 600, idle_timeout_s: 1800 }, now);
	assertEquals([idle.active, idle.idleSeconds, idle.closesIn], [false, 600, 1200]);
	assertEquals(idle.reason, 'Idle for 10 min', 'the idle reason uses the one duration style');
	// The server's idle time wins over the browser's clock; a watched session is never reaped.
	assertEquals(
		activityOf({ ...base, last_used_at: ago(10) }, { idle_seconds: 900, idle_timeout_s: 1800 }, now).active,
		false,
	);
	assertEquals(
		activityOf({ ...base, viewer_count: 2, last_used_at: ago(10) }, { idle_seconds: 900, idle_timeout_s: 1800 }, now)
			.closesIn,
		null,
	);
});

Deno.test('meters: share is clamped and unknown is empty; tones follow the fill; durations read naturally', () => {
	assertEquals(share(512, 1024), 0.5);
	assertEquals(share(2048, 1024), 1);
	assertEquals(share(null, 1024), 0);
	assertEquals(share(5, null), 0);
	assertEquals([meterTone(0.2), meterTone(0.75), meterTone(0.95)], ['ok', 'warn', 'danger']);
});

Deno.test('durations: one style on every screen — the two largest units, rounded once at the smaller', () => {
	// Sessions (idle time, the reaper's TTL), the Tasks run log and the System uptime tile all read this one formatter.
	const s = 1000;
	assertEquals([formatDuration(850), formatDuration(1234), formatDuration(9_960)], ['850 ms', '1.2 s', '10 s']);
	assertEquals([formatDuration(45 * s), formatDuration(720 * s), formatDuration(125 * s)], [
		'45 s',
		'12 min',
		'2 min 5 s',
	]);
	assertEquals([formatDuration(7500 * s), formatDuration(7200 * s)], ['2 h 5 min', '2 h']);
	assertEquals(formatDuration((3 * 86_400 + 4 * 3600 + 59) * s), '3 d 4 h', 'days, for an uptime');
	// Rounding happens once: 59.6 s is a minute, and 1 h 59 min 59.6 s is two hours, never `1 min 60 s` or `1 h 60 min`.
	assertEquals([formatDuration(59_600), formatDuration(7_199_600)], ['1 min', '2 h']);
	assertEquals([formatDuration(-1), formatDuration(Number.NaN)], ['', ''], 'no span, no words');
});
