// Whether Statbug can draw on a tab.

export type OverlayProblem = "refresh" | "unsupported"

// The content script answers any message. Nothing does on pages Statbug can't
// run on, or that were open before it was installed or updated.
export const canShowOverlay = (tabId: number): Promise<boolean> =>
  chrome.tabs.sendMessage(tabId, { type: "PING" }).then(
    () => true,
    () => false
  )

// Chrome blocks all extensions on its web store
const isWebPage = (url = "") =>
  /^https?:/.test(url) &&
  !/^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/.test(
    url
  )

export const getOverlayProblem = async (
  tab: chrome.tabs.Tab | undefined
): Promise<OverlayProblem | null> => {
  if (!tab?.id) return "unsupported"
  if (await canShowOverlay(tab.id)) return null
  if (!isWebPage(tab.url)) return "unsupported"
  // It will be ready once the page has loaded
  return tab.status === "loading" ? null : "refresh"
}
