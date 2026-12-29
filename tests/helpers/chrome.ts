import { vi } from "vitest"

type Listener = (...args: any[]) => any

const createEvent = () => {
  const listeners = new Set<Listener>()
  return {
    addListener: (fn: Listener) => void listeners.add(fn),
    removeListener: (fn: Listener) => void listeners.delete(fn),
    emit: (...args: any[]) => [...listeners].map((fn) => fn(...args)),
    listeners: () => [...listeners]
  }
}

const createPort = () => ({
  onDisconnect: createEvent(),
  onMessage: createEvent(),
  postMessage: vi.fn(),
  disconnect: vi.fn()
})

/**
 * Minimal in-memory chrome.* API. Storage callbacks and storage.onChanged run
 * asynchronously, as in Chrome.
 */
export const createChromeMock = (stored: Record<string, any> = {}) => {
  const store: Record<string, any> = { ...stored }
  const storageChanged = createEvent()
  const onMessage = createEvent()
  const onConnect = createEvent()
  const onAlarm = createEvent()
  const onRemoved = createEvent()

  const chrome = {
    storage: {
      local: {
        get: vi.fn(
          (keys: string[], cb: (r: Record<string, any>) => void) =>
            void Promise.resolve().then(() =>
              cb(
                Object.fromEntries(
                  keys.filter((k) => k in store).map((k) => [k, store[k]])
                )
              )
            )
        ),
        set: vi.fn((values: Record<string, any>) => {
          const changes: Record<string, any> = {}
          for (const [key, newValue] of Object.entries(values)) {
            if (JSON.stringify(store[key]) === JSON.stringify(newValue))
              continue
            changes[key] = { oldValue: store[key], newValue }
            store[key] = newValue
          }
          if (Object.keys(changes).length)
            void Promise.resolve().then(() =>
              storageChanged.emit(changes, "local")
            )
        })
      },
      onChanged: storageChanged
    },
    runtime: {
      id: "statbug-test-id",
      lastError: undefined as { message: string } | undefined,
      onMessage,
      onConnect,
      // By default the test's tab is the overlay's tab
      sendMessage: vi.fn((msg: any, cb?: Listener): any => {
        if (msg.type === "GET_DISPLAY_MODE")
          void Promise.resolve().then(() => cb?.({ mode: store.displayMode }))
        return Promise.resolve()
      }),
      connect: vi.fn((_info: { name: string }) => createPort())
    },
    tabs: {
      onRemoved,
      query: vi.fn((_query: any, cb?: Listener): any => {
        const tabs = [{ id: 1 }, { id: 2 }]
        return cb ? cb(tabs) : Promise.resolve(tabs)
      }),
      get: vi.fn((tabId: number): any => Promise.resolve({ id: tabId })),
      sendMessage: vi.fn((_tabId: number, _msg: any) => Promise.resolve())
    },
    alarms: { create: vi.fn(), onAlarm },
    declarativeNetRequest: { updateDynamicRules: vi.fn() }
  }

  return { chrome, store }
}

export type ChromeMock = ReturnType<typeof createChromeMock>
