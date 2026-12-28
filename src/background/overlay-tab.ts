// The one tab that shows the overlay. Only this tab receives live data.

let overlayTargetTabId: number | null = null

export const getOverlayTab = () => overlayTargetTabId

// Restores the saved tab at startup, without writing it back
export const restoreOverlayTab = (tabId: number) => {
  overlayTargetTabId = tabId
}

// `alsoStore` is saved in the same write
export const setOverlayTab = (
  tabId: number | null,
  alsoStore: Record<string, unknown> = {}
) => {
  overlayTargetTabId = tabId
  chrome.storage.local.set({ overlayTargetTabId, ...alsoStore })
}

// Sends to the overlay tab, and forgets the tab if it can't be reached
export const sendToOverlay = (message: unknown) => {
  if (!overlayTargetTabId) return
  chrome.tabs
    .sendMessage(overlayTargetTabId, message)
    .catch(() => setOverlayTab(null))
}

export const sendModeToTab = (tabId: number, mode: string) => {
  chrome.tabs
    .sendMessage(tabId, { type: "SET_DISPLAY_MODE", mode })
    .catch(() => {})
}

export const clearOtherTabs = (targetTabId: number | null) => {
  chrome.tabs.query({ url: "<all_urls>" }, (tabs) => {
    for (const tab of tabs) {
      if (tab.id && tab.id !== targetTabId) sendModeToTab(tab.id, "off")
    }
  })
}
