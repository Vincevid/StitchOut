// ============================================
// Analytics Abstraction Layer
// Provider: Umami Analytics (Cloud)
// Swap providers by changing this file + the <script> tag in index.html
// ============================================

export function initAnalytics() {
  // Umami auto-initializes via its script tag.
  // Create a queue for events fired before the script loads.
  if (typeof window.umami === 'undefined') {
    window._umamiQueue = [];
    const fakeUmami = { track: (...args) => window._umamiQueue.push(args) };
    window.umami = fakeUmami;
    // Flush queue once the real Umami loads and replaces the fake object
    const check = setInterval(() => {
      if (window.umami !== fakeUmami && typeof window.umami?.track === 'function' && window._umamiQueue) {
        const q = window._umamiQueue;
        window._umamiQueue = null;
        q.forEach(args => window.umami.track(...args));
        clearInterval(check);
      }
    }, 200);
  }
}

export function trackEvent(name, props) {
  if (typeof window.umami?.track !== 'function') return;
  window.umami.track(name, props);
}

export function trackPageView() {
  // Umami auto-tracks page views via its script tag.
}
