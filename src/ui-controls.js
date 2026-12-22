import { saved, save } from "./storage.js";
export function setupAppearance(initial, onChange) {
  const button = document.querySelector("#theme-toggle"),
    menu = document.querySelector("#theme-menu");
  const names = { light: "White", dark: "Dark", gradient: "Gradient" };
  const close = () => {
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
  };
  function update(theme) {
    button.title = names[theme] + " theme · Change theme";
    button.setAttribute("aria-label", "Change color theme: " + names[theme]);
    document.querySelector("#theme-tooltip").textContent =
      names[theme] + " · Switch theme";
    menu
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.theme === theme)),
      );
  }
  update(initial);
  button.onclick = () => {
    menu.hidden = !menu.hidden;
    button.setAttribute("aria-expanded", String(!menu.hidden));
  };
  menu.querySelectorAll("button").forEach(
    (b) =>
      (b.onclick = () => {
        update(b.dataset.theme);
        close();
        onChange(b.dataset.theme);
        button.focus();
      }),
  );
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".theme-control")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) {
      close();
      button.focus();
    }
  });
}
export function setupDraggableAgent(button, open) {
  let drag = null,
    suppressUntil = 0,
    position = saved("agent-position", null);
  const clamp = (n, max) => Math.min(Math.max(8, n), Math.max(8, max - 8));
  function place(x, y, persist = false) {
    const maxX = innerWidth - button.offsetWidth,
      maxY = innerHeight - button.offsetHeight;
    const left = clamp(x, maxX),
      top = clamp(y, maxY);
    button.style.left = left + "px";
    button.style.top = top + "px";
    button.style.right = "auto";
    button.style.bottom = "auto";
    position = { x: left / Math.max(1, maxX), y: top / Math.max(1, maxY) };
    if (persist) save("agent-position", position);
  }
  function restore() {
    if (
      position &&
      !button.hidden &&
      Number.isFinite(position.x) &&
      Number.isFinite(position.y)
    )
      place(
        position.x * (innerWidth - button.offsetWidth),
        position.y * (innerHeight - button.offsetHeight),
      );
  }
  restore();
  window.addEventListener("resize", restore);
  button.title = "Open Astropedia · Drag to move · Alt + arrow keys to reposition";
  button.setAttribute("aria-label", "Open Astropedia");
  button.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const r = button.getBoundingClientRect();
    drag = {
      x: e.clientX,
      y: e.clientY,
      left: r.left,
      top: r.top,
      moved: false,
    };
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved) {
      button.classList.add("dragging");
      place(drag.left + dx, drag.top + dy);
    }
  };
  function finish() {
    if (drag?.moved) {
      suppressUntil = Date.now() + 400;
      save("agent-position", position);
    }
    drag = null;
    button.classList.remove("dragging");
  }
  button.onpointerup = finish;
  button.onpointercancel = finish;
  button.onclick = (e) => {
    if (Date.now() < suppressUntil) {
      e.preventDefault();
      return;
    }
    open();
  };
  button.onkeydown = (e) => {
    if (
      !e.altKey ||
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
    )
      return;
    e.preventDefault();
    const r = button.getBoundingClientRect();
    place(
      r.left + (e.key === "ArrowLeft" ? -24 : e.key === "ArrowRight" ? 24 : 0),
      r.top + (e.key === "ArrowUp" ? -24 : e.key === "ArrowDown" ? 24 : 0),
      true,
    );
  };
}
