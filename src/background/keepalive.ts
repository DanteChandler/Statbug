// Keeping the MV3 service worker alive.
// Chrome suspends an idle worker (~30s) and kills setInterval, which silently
// stopped polling. Two defences: an open overlay tab pings us over a port
// (message traffic resets the idle timer), and a 1-minute alarm wakes the
// worker if it was suspended anyway (re-running this module restarts polling).

export const setupKeepalive = (pollTick: () => void) => {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== "statbug-keepalive") return
    port.onMessage.addListener((msg) => {
      if (msg?.type === "PING") port.postMessage({ type: "PONG" })
    })
  })

  try {
    chrome.alarms?.create("statbug-keepalive", { periodInMinutes: 1 })
    chrome.alarms?.onAlarm.addListener((alarm) => {
      if (alarm.name === "statbug-keepalive") pollTick()
    })
  } catch (e) {
    console.warn("Alarms API not available", e)
  }
}
