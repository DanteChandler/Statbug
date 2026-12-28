import { useEffect, useState } from "react"

import { normalizeDisplayMode } from "~shared/settings"

// Holds a port to the service worker open while an overlay is active
export const useKeepalive = () => {
  const [keepaliveActive, setKeepaliveActive] = useState(false)

  useEffect(() => {
    try {
      chrome.storage.local.get(["displayMode"], (result) => {
        setKeepaliveActive(normalizeDisplayMode(result.displayMode) !== "off")
      })
    } catch {}

    const onStorage = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string
    ) => {
      if (area === "local" && changes.displayMode) {
        setKeepaliveActive(
          normalizeDisplayMode(changes.displayMode.newValue) !== "off"
        )
      }
    }
    const onMessage = (msg: any) => {
      if (msg?.type === "SET_DISPLAY_MODE") {
        setKeepaliveActive(normalizeDisplayMode(msg.mode) !== "off")
      }
    }
    chrome.storage.onChanged.addListener(onStorage)
    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      chrome.storage.onChanged.removeListener(onStorage)
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [])

  // Keep the MV3 service worker awake while an overlay is active so its
  // 5s polling intervals don't get killed after 30s of idle time.
  useEffect(() => {
    if (!keepaliveActive) return

    let disposed = false
    let port: chrome.runtime.Port | null = null
    let pingTimer: ReturnType<typeof setInterval> | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null

    const clearTimers = () => {
      if (pingTimer) {
        clearInterval(pingTimer)
        pingTimer = null
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
    }

    const connect = () => {
      if (disposed) return
      clearTimers()
      try {
        port = chrome.runtime.connect({ name: "statbug-keepalive" })
        port.onDisconnect.addListener(() => {
          port = null
          clearTimers()
          if (!disposed) reconnectTimer = setTimeout(connect, 1000)
        })
        pingTimer = setInterval(() => {
          try {
            port?.postMessage({ type: "PING" })
          } catch {}
        }, 20000)
      } catch {
        if (!disposed) reconnectTimer = setTimeout(connect, 3000)
      }
    }

    connect()
    return () => {
      disposed = true
      clearTimers()
      try {
        port?.disconnect()
      } catch {}
      port = null
    }
  }, [keepaliveActive])
}
