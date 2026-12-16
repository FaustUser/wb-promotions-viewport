"use strict";

const options = document.getElementById("promotion-sort");
const choices = [...options.querySelectorAll("input")];
const statusMessage = document.getElementById("status");
const defaultMessage = statusMessage.textContent;
let savedChoice;
let saveAttempt = 0;

chrome.storage.local.get("promotionSort").then(({ promotionSort }) => {
  savedChoice = choices.find((choice) => choice.value === promotionSort) ?? choices[0];
  savedChoice.checked = true;
  options.disabled = false;
}).catch(() => {
  showError("Не удалось загрузить выбор. Откройте меню заново.");
});

options.addEventListener("change", async ({ target: choice }) => {
  const attempt = ++saveAttempt;
  statusMessage.removeAttribute("data-error");
  statusMessage.textContent = defaultMessage;
  try {
    await chrome.storage.local.set({ promotionSort: choice.value });
    savedChoice = choice;
  } catch {
    if (attempt !== saveAttempt) return;
    savedChoice.checked = true;
    showError("Не удалось сохранить выбор. Попробуйте ещё раз.");
  }
});

function showError(message) {
  statusMessage.setAttribute("data-error", "");
  statusMessage.textContent = message;
}
