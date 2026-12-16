(() => {
  "use strict";

  const pricesPath = /^\/discount-and-prices\/main-table\/?$/;
  const tooltipSelector = '[data-testid="action-tooltip-tooltip-test-id"]';
  const cardSelector = '[data-testid="action-tooltip-action-card-test-id"]';
  const marker = "data-wb-promotions-viewport";
  const sortMarker = "data-wb-promotions-sort";
  const orderProperty = "--wb-promotions-order";
  const xProperty = "--wb-promotions-x";
  const yProperty = "--wb-promotions-y";
  const heightProperty = "--wb-promotions-max-height";
  const margin = 8;
  const tooltips = new Map();
  const sortModes = new Map([
    ["price-asc", [readPrice, 1]],
    ["price-desc", [readPrice, -1]],
    ["end-asc", [readEndDate, 1]],
    ["end-desc", [readEndDate, -1]],
  ]);
  let sortMode;
  let frame = 0;

  function readPrice(text) {
    const price = text.match(/(\d+(?:[ \u00a0\u202f]\d{3})*(?:[,.]\d{1,2})?)\s*₽/)?.[1];
    return price === undefined ? null : Number(price.replace(/\s/g, "").replace(",", "."));
  }

  function readEndDate(text) {
    const date = text.match(/до\s*(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)(?:[,\s]+(\d{1,2}):(\d{2}))?/i);
    if (!date) return null;

    const [, dayText, monthText, yearText, hoursText = "0", minutesText = "0"] = date;
    const day = Number(dayText);
    const month = Number(monthText) - 1;
    const year = Number(yearText) + (yearText.length === 2 ? 2000 : 0);
    const hours = Number(hoursText);
    const minutes = Number(minutesText);
    if (hours > 23 || minutes > 59) return null;

    const timestamp = Date.UTC(year, month, day, hours, minutes);
    return new Date(timestamp).getUTCMonth() === month ? timestamp : null;
  }

  function clearSort(list) {
    list.removeAttribute(sortMarker);
    for (const child of list.children) child.style.removeProperty(orderProperty);
  }

  function sortCards(list, state) {
    if (state.sortedList && (!sortMode || state.sortedList !== list)) {
      clearSort(state.sortedList);
      state.sortedList = null;
    }
    if (!list || !sortMode) return;

    const [readValue, direction] = sortMode;
    const children = [...list.children];
    const cards = children.filter((child) => child.matches(cardSelector));
    const sorted = cards.map((card) => ({ card, value: readValue(card.textContent) }));
    sorted.sort((a, b) => {
      if (a.value === null) return b.value === null ? 0 : 1;
      if (b.value === null) return -1;
      return direction * (a.value - b.value);
    });

    // Keep Wildberries' DOM nodes in place so the page can still update them.
    let cardIndex = 0;
    children.forEach((child, index) => {
      const item = child.matches(cardSelector) ? sorted[cardIndex++].card : child;
      item.style.setProperty(orderProperty, index);
    });
    list.setAttribute(sortMarker, "");
    state.sortedList = list;
  }

  function setPixels(element, property, value) {
    const pixels = `${Math.round(value * 100) / 100}px`;
    if (element.style.getPropertyValue(property) !== pixels) {
      element.style.setProperty(property, pixels);
    }
  }

  function updateTooltip(tooltip, state) {
    const list = tooltip.querySelector(cardSelector)?.parentElement;
    if (state.needsSort) {
      state.needsSort = false;
      sortCards(list, state);
    }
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
      for (const [tooltip, state] of tooltips) {
        if (tooltip.isConnected && pricesPath.test(location.pathname)) {
          updateTooltip(tooltip, state);
        } else {
          state.observer.disconnect();
          resizeObserver.unobserve(tooltip);
          tooltips.delete(tooltip);
          if (state.sortedList) clearSort(state.sortedList);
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
    const state = { needsSort: true, sortedList: null, observer: null };
    state.observer = new MutationObserver((records) => {
      if (records.some(({ type }) => type !== "attributes")) {
        state.needsSort = true;
      } else if (!records.some(({ target }) => target === tooltip)) {
        return;
      }
      scheduleFit();
    });
    state.observer.observe(tooltip, {
      attributes: true,
      attributeFilter: ["style", "class", "hidden"],
      childList: true,
      characterData: true,
      subtree: true,
    });
    tooltips.set(tooltip, state);
    resizeObserver.observe(tooltip);
    updateTooltip(tooltip, state);
  }

  new MutationObserver((records) => {
    if (pricesPath.test(location.pathname)) {
      for (const { addedNodes } of records) {
        for (const node of addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(tooltipSelector)) trackTooltip(node);
          node.querySelectorAll(tooltipSelector).forEach(trackTooltip);
        }
      }
    }
    scheduleFit();
  }).observe(document.body, { childList: true, subtree: true });

  if (pricesPath.test(location.pathname)) {
    document.querySelectorAll(tooltipSelector).forEach(trackTooltip);
  }

  function setSortMode(value) {
    sortMode = sortModes.get(value) ?? null;
    for (const state of tooltips.values()) state.needsSort = true;
    scheduleFit();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.promotionSort) setSortMode(changes.promotionSort.newValue);
  });
  chrome.storage.local.get("promotionSort").then(({ promotionSort }) => {
    if (sortMode === undefined) setSortMode(promotionSort);
  });

  window.addEventListener("resize", scheduleFit);
  window.addEventListener("scroll", scheduleFit, { passive: true });
  window.visualViewport?.addEventListener("resize", scheduleFit);
  window.visualViewport?.addEventListener("scroll", scheduleFit);
})();
