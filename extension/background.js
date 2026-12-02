/**
 * Library Extension — Background Service Worker
 * 
 * Listens for tab updates and sends messages to content scripts
 * when the user navigates to a Udemy course page.
 */

const UDEMY_COURSE_PATTERN = /^https?:\/\/(www\.)?udemy\.com\/course\//;

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url && UDEMY_COURSE_PATTERN.test(tab.url)) {
    chrome.tabs.sendMessage(tabId, {
      action: 'INJECT_LIBRARY_UI',
      url: tab.url
    }).catch(() => {
      // Content script may not be ready yet — safe to ignore
    });
  }
});

// Handle messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'GET_TOKEN') {
    // Retrieve JWT token from extension storage
    chrome.storage.local.get(['library_token'], (result) => {
      sendResponse({ token: result.library_token || null });
    });
    return true; // Keep message channel open for async response
  }

  if (message.action === 'SET_TOKEN') {
    chrome.storage.local.set({ library_token: message.token }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});
