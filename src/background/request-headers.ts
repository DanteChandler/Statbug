const DNR_ACTION_MODIFY_HEADERS =
  "modifyHeaders" as chrome.declarativeNetRequest.RuleActionType
const DNR_HEADER_REMOVE =
  "remove" as chrome.declarativeNetRequest.HeaderOperation
const DNR_HEADER_SET = "set" as chrome.declarativeNetRequest.HeaderOperation
const DNR_RESOURCE_XHR =
  "xmlhttprequest" as chrome.declarativeNetRequest.ResourceType

// NBA's CDN can reject extension-origin requests with 403s.
// This MV3 rule makes NBA JSON calls look like they came from nba.com itself.
export const setupNbaRequestHeaders = () => {
  const dnr = chrome.declarativeNetRequest
  if (!dnr?.updateDynamicRules) return

  dnr.updateDynamicRules(
    {
      removeRuleIds: [1],
      addRules: [
        {
          id: 1,
          priority: 1,
          action: {
            type: DNR_ACTION_MODIFY_HEADERS,
            requestHeaders: [
              {
                header: "origin",
                operation: DNR_HEADER_REMOVE
              },
              {
                header: "referer",
                operation: DNR_HEADER_SET,
                value: "https://www.nba.com/"
              }
            ]
          },
          condition: {
            regexFilter:
              "^https://(cdn\\.nba\\.com/static/json|nba-prod-us-east-1-mediaops-stats\\.s3\\.amazonaws\\.com/NBA)/",
            resourceTypes: [DNR_RESOURCE_XHR],
            // Only rewrite Statbug's own requests, never those of web pages
            initiatorDomains: [chrome.runtime.id]
          }
        }
      ]
    },
    () => {
      if (chrome.runtime.lastError) {
        console.warn(
          "Unable to configure NBA request headers:",
          chrome.runtime.lastError.message
        )
      }
    }
  )
}
