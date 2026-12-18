// The panel's styles, kept as text. CSS listed in the manifest reaches only
// the page, not the inside of the panel's Shadow DOM root, so panel.js adds
// this text there itself.
(function () {
  'use strict';

  const css = `
:host {
  all: initial;
  display: block;
  position: fixed;
  right: 24px;
  /* panel.js sets --fomo-bottom while YouTube's mini player is showing. */
  bottom: var(--fomo-bottom, 24px);
  z-index: 2000;
  pointer-events: none;
}

:host([hidden]) {
  display: none;
}

.fomo-wrap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
  font-family: system-ui, "Segoe UI", Arial, sans-serif;
  font-size: 14px;
  line-height: 1.4;
  color: #f1f1f1;
}

.fomo-button {
  pointer-events: auto;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 1px solid #3f3f3f;
  background: #212121;
  color: #f1f1f1;
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
}

.fomo-button:hover,
.fomo-button:focus-visible {
  background: #3f3f3f;
  outline: none;
}

.fomo-panel {
  pointer-events: auto;
  box-sizing: border-box;
  width: 400px;
  max-width: calc(100vw - 48px);
  /* Never taller than the room between the button and YouTube's top bars:
     176px is the button (48), the gap above it (8) and the two bars (120).
     Without this the counter and tabs go off the top of the screen when the
     button is lifted above the mini player. */
  max-height: min(70vh, 640px, max(200px, calc(100vh - var(--fomo-bottom, 24px) - 176px)));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid #3f3f3f;
  background: #212121;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
}

.fomo-panel[hidden] {
  display: none;
}

.fomo-counter {
  flex: 0 0 auto;
  margin: 0 0 8px;
}

.fomo-counter-label {
  font-size: 12px;
  color: #aaaaaa;
}

.fomo-counter-figure {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.fomo-counter-value {
  font-size: 30px;
  font-weight: 700;
  line-height: 1.2;
}

.fomo-added {
  font-size: 14px;
  font-weight: 600;
  color: #2ba640;
  animation: fomo-rise 1.4s ease-out forwards;
}

@keyframes fomo-rise {
  0% { opacity: 0; transform: translateY(6px); }
  20% { opacity: 1; transform: translateY(0); }
  70% { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(-10px); }
}

@keyframes fomo-fade {
  0% { opacity: 1; }
  70% { opacity: 1; }
  100% { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .fomo-added {
    animation-name: fomo-fade;
  }
}

.fomo-stats {
  margin-top: 2px;
  font-size: 12px;
  color: #aaaaaa;
}

.fomo-stats[hidden] {
  display: none;
}

.fomo-tabs {
  flex: 0 0 auto;
  display: flex;
  gap: 4px;
  margin: 0 0 8px;
}

.fomo-tab {
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: 16px;
  border: none;
  background: transparent;
  color: #aaaaaa;
  cursor: pointer;
}

.fomo-tab:hover {
  background: #3f3f3f;
}

.fomo-tab[aria-selected="true"] {
  background: #f1f1f1;
  color: #0f0f0f;
}

.fomo-list[hidden] {
  display: none;
}

.fomo-open {
  font-size: 13px;
  font-weight: 600;
  padding: 5px 14px;
  border-radius: 16px;
  background: #f1f1f1;
  color: #0f0f0f;
  text-decoration: none;
}

.fomo-open:hover {
  background: #d9d9d9;
}

.fomo-remove {
  font: inherit;
  margin-top: 4px;
  padding: 0;
  border: none;
  background: none;
  color: #aaaaaa;
  text-decoration: underline;
  cursor: pointer;
}

.fomo-remove:disabled {
  opacity: 0.5;
  cursor: default;
}

.fomo-message {
  margin: 8px 0;
  color: #aaaaaa;
}

.fomo-message[hidden] {
  display: none;
}

.fomo-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: #535353 transparent;
  margin: 0;
  padding: 0 10px 0 0;
  list-style: none;
}

.fomo-notice {
  margin: 0 0 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: #5c1f1f;
  color: #ffd6d6;
  font-size: 12px;
}

.fomo-notice[hidden] {
  display: none;
}

.fomo-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-top: 1px solid #3f3f3f;
}

.fomo-text {
  flex: 1 1 auto;
  min-width: 0;
}

.fomo-parked .fomo-text {
  opacity: 0.45;
}

.fomo-side {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  font-size: 12px;
}

.fomo-later {
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  padding: 6px 14px;
  border-radius: 16px;
  border: 1px solid #535353;
  background: #3f3f3f;
  color: #f1f1f1;
  cursor: pointer;
}

.fomo-later:hover {
  background: #535353;
}

.fomo-later:disabled,
.fomo-undo:disabled {
  opacity: 0.5;
  cursor: default;
}

.fomo-parked-label {
  color: #aaaaaa;
}

.fomo-undo {
  font: inherit;
  padding: 0;
  border: none;
  background: none;
  color: #3ea6ff;
  text-decoration: underline;
  cursor: pointer;
}

.fomo-row:first-child {
  border-top: none;
}

.fomo-title {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-weight: 500;
}

.fomo-details {
  margin-top: 2px;
  font-size: 12px;
  color: #aaaaaa;
}

.fomo-detail:not(:first-child)::before {
  content: "\\00B7";
  margin: 0 6px;
}
`;

  globalThis.FomoBank = Object.assign(globalThis.FomoBank || {}, { panelStyle: css });
})();
