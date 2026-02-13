/**
 * SafePrompt — Background Service Worker
 * Minimal for now; can be extended with context menus, badge updates, etc.
 */
chrome.runtime.onInstalled.addListener(() => {
  console.log("[SafePrompt] Extension installed.");
});

export {};
