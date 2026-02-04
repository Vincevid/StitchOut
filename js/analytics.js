// ============================================
// Analytics Abstraction Layer
// Provider: Plausible Analytics
// Swap providers by changing this file + the <script> tag in index.html
// ============================================

/**
 * Initialize analytics command queue.
 * Call this before any tracking — buffers events until the provider script loads.
 */
export function initAnalytics() {
  window.plausible = window.plausible || function () {
    (window.plausible.q = window.plausible.q || []).push(arguments);
  };
}

/**
 * Track a custom event.
 * @param {string} name  - Event name (e.g. 'File Upload')
 * @param {Object} [props] - Optional key/value properties
 */
export function trackEvent(name, props) {
  if (typeof window.plausible !== 'function') return;
  window.plausible(name, { props });
}

/**
 * Track a page view.
 * No-op for Plausible (auto-tracked), exists for provider compatibility.
 */
export function trackPageView() {
  // Plausible tracks page views automatically via its script tag.
}
