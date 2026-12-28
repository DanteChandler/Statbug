import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  fetchJsonFromCandidates,
  isNotYetAvailable,
  NbaFetchError
} from "~nba/api"

const urls = ["https://cdn.test/a.json", "https://s3.test/a.json"]
const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
})

const failure = async () => {
  try {
    await fetchJsonFromCandidates(urls)
  } catch (err) {
    return err as NbaFetchError
  }
  throw new Error("expected a failure")
}

describe("fetchJsonFromCandidates", () => {
  it("stops at the first success", async () => {
    fetchMock.mockResolvedValue(new Response('{"ok":1}'))
    expect(await fetchJsonFromCandidates(urls)).toEqual({ ok: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: "no-cache" })
  })

  it.each([
    ["an HTTP error", () => Promise.resolve(new Response("", { status: 403 }))],
    ["a network error", () => Promise.reject(new Error("offline"))],
    ["invalid JSON", () => Promise.resolve(new Response("<html>"))]
  ])("tries the next URL after %s", async (_label, first) => {
    fetchMock
      .mockImplementationOnce(first)
      .mockResolvedValueOnce(new Response('{"ok":2}'))
    expect(await fetchJsonFromCandidates(urls)).toEqual({ ok: 2 })
  })

  it("records one status per URL when all fail", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response("", { status: 500 }))
    const err = await failure()
    expect(err).toBeInstanceOf(NbaFetchError)
    expect(err.statuses).toEqual([null, 500])
    expect(err.message).toContain("cdn.test/a.json: offline")
    expect(err.message).toContain("s3.test/a.json: 500")
  })
})

describe("isNotYetAvailable", () => {
  it.each([
    [[403, 403], true],
    [[403, 404], true],
    [[403, 500], false],
    [[404, null], false],
    [[], false]
  ])("%j -> %s", (statuses, expected) => {
    expect(isNotYetAvailable(new NbaFetchError("x", statuses))).toBe(expected)
  })

  it("is false for other errors", () => {
    expect(isNotYetAvailable(new Error("403"))).toBe(false)
  })
})
