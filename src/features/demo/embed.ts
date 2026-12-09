// The landing page shows the real app, signed out with sample data, inside an iframe at
// `/tasks?embed=1`. In that frame the app skips onboarding, prompts, analytics and the demo
// banner, and lets visitors try temporary tasks. Read once at load: client-side navigation
// inside the frame drops the query string, but the module (and this flag) stays.
export const IS_EMBED_DEMO = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top && new URLSearchParams(window.location.search).get('embed') === '1';
  } catch {
    // Reading window.top can throw when framed cross-origin; that is never our embed
    return false;
  }
})();

const APP_PATHS = ['/session', '/tasks', '/analytics', '/habits', '/notes'];

/** True for routes the embedded demo may show; anything else (login, landing…) opens in the top window. */
export const isEmbedAppPath = (pathname: string) => APP_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** Sends the visitor's whole tab (not the frame) to a route, e.g. /login from a "sign in" prompt. */
export const openInTopWindow = (path: string) => {
  try {
    window.top!.location.assign(path);
  } catch {
    window.location.assign(path);
  }
};
