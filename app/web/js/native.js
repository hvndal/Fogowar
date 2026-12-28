// The iPhone app's side of the bridge. In a browser `native` is null and the web APIs are used.
export const native = (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mosswalk) || null;

export function post(message) {
  if (!native) return;
  try { native.postMessage(message); } catch (e) { /* the app went away */ }
}
