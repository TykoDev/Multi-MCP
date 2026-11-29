/**
 * The core screens `app.ts` loads eagerly, re-exported from their own modules (D-089 split the former single file):
 * connect, sessions and the live viewer. The System screen is a lazy chunk; `app.ts` imports `system_view.ts` itself.
 */
export { connectView } from './connect_view.ts';
export { sessionsView } from './sessions_view.ts';
export { viewerView } from './viewer_view.ts';
