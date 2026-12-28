// The one tab that shows the overlay. Only this tab receives live data, and
// nothing is downloaded while there is none.

import { normalizeDisplayMode } from "~shared/settings"
import type { DisplayMode } from "~shared/types"

let overlayTargetTabId: number | null = null
let overlayMode: DisplayMode = "statbug"

export const getOverlayTab = () => overlayTargetTabId

export const setOverlayMode = (mode: unknown) => {
  overlayMode = normalizeDisplayMode(mode)
}

export const isBarShowing = () =>
  overlayTargetTabId !== null &&
  (overlayMode === "statbug" || overlayMode === "both")

const forgetIfClosed = (tabId: number) =>
  chrome.tabs.get(tabId).catch(() => {
    if (overlayTargetTabId === tabId) setOverlayTab(null)
  })

// Restores the saved tab at startup. It may have been closed since.
export const restoreOverlayTab = (tabId: number, mode: unknown) => {
  overlayTargetTabId = tabId
  setOverlayMode(mode)
  forgetIfClosed(tabId)
}

export const watchOverlayTab = () => {
  chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabId === overlayTargetTabId) setOverlayTab(null)
  })
}

// `alsoStore` is saved in the same write
export const setOverlayTab = (
  tabId: number | null,
  alsoStore: Record<string, unknown> = {}
) => {
  overlayTargetTabId = tabId
  chrome.storage.local.set({ overlayTargetTabId, ...alsoStore })
}

// Sends to the overlay tab, and forgets the tab once it has been closed. A
// message can also fail because the page is still loading, so check first.
export const sendToOverlay = (message: unknown) => {
  const tabId = overlayTargetTabId
  if (!tabId) return
  chrome.tabs.sendMessage(tabId, message).catch(() => forgetIfClosed(tabId))
}

// False on pages Statbug can't run on, or that need a refresh first
export const canShowOverlay = (tabId: number): Promise<boolean> =>
  chrome.tabs.sendMessage(tabId, { type: "PING" }).then(
    () => true,
    () => false
  )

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
