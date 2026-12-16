(() => {
  "use strict";

  const pricesPath = /^\/discount-and-prices\/main-table\/?$/;
  const tooltipSelector = '[data-testid="action-tooltip-tooltip-test-id"]';
  const cardSelector = '[data-testid="action-tooltip-action-card-test-id"]';
  const marker = "data-wb-promotions-viewport";
  const xProperty = "--wb-promotions-x";
  const yProperty = "--wb-promotions-y";
  const heightProperty = "--wb-promotions-max-height";
  const margin = 8;
  const tooltips = new Map();
  let frame = 0;

  function setPixels(element, property, value) {
    const pixels = `${Math.round(value * 100) / 100}px`;
    if (element.style.getPropertyValue(property) !== pixels) {
      element.style.setProperty(property, pixels);
    }
  }

  function fitTooltip(tooltip) {
    const list = tooltip.querySelector(cardSelector)?.parentElement;
    if (!list || !tooltip.getClientRects().length) return;

    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? document.documentElement.clientWidth;
    const height = viewport?.height ?? document.documentElement.clientHeight;
    const chromeHeight = Math.max(0, tooltip.offsetHeight - list.offsetHeight);
    setPixels(tooltip, heightProperty, Math.max(1, height - 2 * margin - chromeHeight));

    const bounds = tooltip.getBoundingClientRect();
    // Keep WB's transform intact and measure from its uncorrected position.
    const originalX = bounds.left - (parseFloat(tooltip.style.getPropertyValue(xProperty)) || 0);
    const originalY = bounds.top - (parseFloat(tooltip.style.getPropertyValue(yProperty)) || 0);
    const x = Math.max(left + margin, Math.min(originalX, left + width - margin - bounds.width));
    const y = Math.max(top + margin, Math.min(originalY, top + height - margin - bounds.height));

    setPixels(tooltip, xProperty, x - originalX);
    setPixels(tooltip, yProperty, y - originalY);
  }

  function scheduleFit() {
    if (!tooltips.size || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      for (const [tooltip, observer] of tooltips) {
        if (tooltip.isConnected && pricesPath.test(location.pathname)) {
          fitTooltip(tooltip);
        } else {
          observer.disconnect();
          resizeObserver.unobserve(tooltip);
          tooltips.delete(tooltip);
          if (tooltip.isConnected) {
            tooltip.removeAttribute(marker);
            for (const property of [xProperty, yProperty, heightProperty]) {
              tooltip.style.removeProperty(property);
            }
          }
        }
      }
    });
  }

  const resizeObserver = new ResizeObserver(scheduleFit);

  function trackTooltip(tooltip) {
    if (tooltips.has(tooltip)) return;
    tooltip.setAttribute(marker, "");
    const observer = new MutationObserver(scheduleFit);
    observer.observe(tooltip, {
      attributes: true,
      attributeFilter: ["style", "class", "hidden"],
    });
    tooltips.set(tooltip, observer);
    resizeObserver.observe(tooltip);
    fitTooltip(tooltip);
  }

  new MutationObserver((records) => {
    if (pricesPath.test(location.pathname)) {
      for (const { addedNodes } of records) {
        for (const node of addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(tooltipSelector)) trackTooltip(node);
          node.querySelectorAll(tooltipSelector).forEach(trackTooltip);
          if (node.closest(tooltipSelector)) scheduleFit();
        }
      }
    }
    scheduleFit();
  }).observe(document.body, { childList: true, subtree: true });

  if (pricesPath.test(location.pathname)) {
    document.querySelectorAll(tooltipSelector).forEach(trackTooltip);
  }
  window.addEventListener("resize", scheduleFit);
  window.addEventListener("scroll", scheduleFit, { passive: true });
  window.visualViewport?.addEventListener("resize", scheduleFit);
  window.visualViewport?.addEventListener("scroll", scheduleFit);
})();
