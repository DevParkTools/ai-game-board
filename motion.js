const MOTION = (() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = matchMedia("(hover: hover) and (pointer: fine)");
  const EASE = "cubic-bezier(.2,.7,.2,1)";
  const COLORS = ["#ffcf3f", "#5ee6c5", "#ff7a9c", "#6b4eff"];
  const calm = () => reduce.matches || root.classList.contains("still");
  const UP = "0 28px";

  const show = (element, delay) => {
    element.classList.remove("wait");
    if (calm()) return;
    element.classList.toggle("drawn", element.classList.contains("head"));
    element.animate({ opacity: [0, 1], translate: [element.dataset.from ?? UP, "0 0"] }, { duration: 550, delay, easing: EASE, fill: "backwards" });
  };

  const watcher = new IntersectionObserver((entries) => {
    let order = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      watcher.unobserve(entry.target);
      show(entry.target, Math.min(order++, 8) * 60);
    }
  });

  const enter = (elements) => {
    if (calm()) return;
    for (const element of elements) {
      element.classList.add("wait");
      watcher.observe(element);
    }
  };

  const fill = (parent, fragment) => {
    const waiting = !parent.dataset.filled || parent.querySelector(".wait");
    parent.replaceChildren(fragment);
    if (parent.childElementCount) parent.dataset.filled = "1";
    if (waiting) enter(parent.children);
  };

  const swap = (parent, fragment) => {
    if (calm()) {
      parent.replaceChildren(fragment);
      return;
    }
    const before = new Map();
    const pending = new Set();
    for (const element of parent.children) {
      if (element.classList.contains("wait")) pending.add(element.dataset.id);
      else if (element.dataset.id) before.set(element.dataset.id, element.getBoundingClientRect());
    }
    parent.replaceChildren(fragment);
    const fresh = [];
    const moves = [];
    for (const element of parent.children) {
      const old = before.get(element.dataset.id);
      if (!old || pending.has(element.dataset.id)) {
        fresh.push(element);
        continue;
      }
      const now = element.getBoundingClientRect();
      const x = old.left - now.left;
      const y = old.top - now.top;
      const near = Math.min(old.top, now.top) < innerHeight && Math.max(old.bottom, now.bottom) > 0;
      if (near && (Math.abs(x) > 1 || Math.abs(y) > 1)) moves.push([element, x, y]);
    }
    for (const [element, x, y] of moves) element.animate({ translate: [`${x}px ${y}px`, "0 0"] }, { duration: 400, easing: EASE });
    enter(fresh);
  };

  const split = (element, letters, step) => {
    const text = element.textContent;
    if (calm() || !text) return;
    const fragment = document.createDocumentFragment();
    let order = 0;
    for (const part of letters ? [...text] : text.split(/(\s+)/)) {
      if (!part.trim()) {
        fragment.append(part);
        continue;
      }
      const piece = document.createElement("span");
      piece.className = "piece";
      piece.textContent = part;
      fragment.append(piece);
      piece.animate({ opacity: [0, 1], translate: [letters ? "0 0" : "0 .5em", "0 0"] }, { duration: letters ? 1 : 500, delay: 150 + order++ * step, easing: EASE, fill: "backwards" });
    }
    element.replaceChildren(fragment);
  };

  let counting = 0;
  let counted = "";
  const count = (element, text) => {
    if (text === counted) return;
    const first = !counted;
    counted = text;
    cancelAnimationFrame(counting);
    if (!first || calm()) {
      element.textContent = text;
      return;
    }
    const parts = text.split(/(\d+)/);
    const start = performance.now();
    const tick = (now) => {
      const ratio = Math.min(1, Math.max(0, (now - start) / 1100));
      const eased = 1 - (1 - ratio) ** 3;
      element.textContent = parts.map((part, index) => (index % 2 ? Math.round(part * eased) : part)).join("");
      if (ratio < 1) counting = requestAnimationFrame(tick);
    };
    counting = requestAnimationFrame(tick);
  };

  const pop = (element) => {
    if (element && !calm()) element.animate({ scale: [1, 1.3, 0.92, 1] }, { duration: 380, easing: "ease-out" });
  };

  const burst = (element) => {
    if (calm()) return;
    const box = element.getBoundingClientRect();
    const host = element.closest("dialog") ?? document.body;
    for (let index = 0; index < 12; index++) {
      const spark = document.createElement("i");
      spark.className = "spark";
      spark.style.background = COLORS[index % COLORS.length];
      host.append(spark);
      const base = spark.getBoundingClientRect();
      const x = box.left + box.width / 2 - base.left;
      const y = box.top + box.height / 2 - base.top;
      const angle = (index / 12) * Math.PI * 2;
      const reach = 36 + (index % 3) * 12;
      spark.animate({ transform: [`translate(${x}px,${y}px)`, `translate(${x + Math.cos(angle) * reach}px,${y + Math.sin(angle) * reach}px) scale(.2)`], opacity: [1, 0] }, { duration: 650, easing: "ease-out", fill: "forwards" }).onfinish = () => spark.remove();
    }
    pop(element);
  };

  const slide = (element, offset) => {
    if (!calm()) element.animate({ opacity: [0.3, 1], translate: [`${offset * 32}px 0`, "0 0"] }, { duration: 260, easing: EASE });
  };

  const fade = (change) => {
    if (calm() || !document.startViewTransition) change();
    else document.startViewTransition(change);
  };

  const ghosts = (parent) => {
    if (parent.childElementCount) return;
    for (let index = 0; index < 8; index++) {
      const ghost = document.createElement("div");
      ghost.className = "ghost";
      ghost.setAttribute("aria-hidden", "true");
      parent.append(ghost);
    }
  };

  const clearGhosts = (parent) => {
    for (const ghost of parent.querySelectorAll(".ghost")) ghost.remove();
  };

  const ripple = (event) => {
    const target = event.target.closest("button, .actions a, .stores a");
    if (!target || target.disabled || calm() || target.closest("h3, #threads, .dots, .belt, #bestList")) return;
    if (getComputedStyle(target).position === "static") target.style.position = "relative";
    target.style.overflow = "hidden";
    const box = target.getBoundingClientRect();
    const size = Math.max(box.width, box.height) * 2;
    const wave = document.createElement("i");
    wave.className = "ripple";
    wave.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px`;
    target.append(wave);
    wave.animate({ transform: ["scale(0)", "scale(1)"], opacity: [0.25, 0] }, { duration: 550, easing: "ease-out" }).onfinish = () => wave.remove();
  };

  let hovered = null;
  let pointer = null;
  const release = () => {
    if (!hovered) return;
    hovered.classList.remove("tilt");
    hovered.style.translate = "";
    hovered = null;
  };
  const follow = () => {
    const event = pointer;
    pointer = null;
    const target = calm() ? null : event.target.closest?.("#list article, .actions a, .actions button");
    if (target !== hovered) release();
    if (!target) return;
    hovered = target;
    const box = target.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    if (target.tagName !== "ARTICLE") {
      target.style.translate = `${(x - 0.5) * 10}px ${(y - 0.5) * 8}px`;
      return;
    }
    target.classList.add("tilt");
    target.style.setProperty("--rx", `${(0.5 - y) * 6}deg`);
    target.style.setProperty("--ry", `${(x - 0.5) * 6}deg`);
    target.style.setProperty("--x", `${x * 100}%`);
    target.style.setProperty("--y", `${y * 100}%`);
  };

  const start = () => {
    const bar = document.querySelector(".bar");
    const progress = document.getElementById("progress");
    let last = scrollY;
    let queued = false;
    const scrolled = () => {
      queued = false;
      const length = root.scrollHeight - innerHeight;
      progress.style.transform = `scaleX(${length > 0 ? Math.min(1, scrollY / length) : 0})`;
      bar.classList.toggle("raised", scrollY > 8);
      if (Math.abs(scrollY - last) < 6) return;
      bar.classList.toggle("away", scrollY > last && scrollY > 240 && !calm() && !bar.querySelector("details[open]") && !bar.querySelector(":focus-visible"));
      last = scrollY;
    };
    addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(scrolled);
    }, { passive: true });
    bar.addEventListener("focusin", () => bar.classList.remove("away"));
    scrolled();

    const links = [...document.querySelectorAll(".bar nav a, #dock a:not(#savedTab)")];
    const spy = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        for (const link of links) {
          if (link.hash !== `#${entry.target.id}`) continue;
          if (entry.isIntersecting) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        }
      }
    }, { rootMargin: "-45% 0px -54% 0px" });
    for (const section of document.querySelectorAll("main section[id]")) spy.observe(section);

    const strip = document.getElementById("strip");
    new IntersectionObserver(([entry]) => strip.classList.toggle("rest", !entry.isIntersecting)).observe(strip);

    for (const box of document.querySelectorAll(".split")) {
      box.children[0].dataset.from = "-32px 0";
      for (const child of [...box.children].slice(1)) child.dataset.from = "32px 0";
    }
    enter(document.querySelectorAll(".head, .lead, #whyList li, .split > *, .faq > h2, .faq > details, #connectMine, #board .pick"));

    document.addEventListener("pointerdown", ripple);
    if (mouse.matches) {
      document.addEventListener("pointermove", (event) => {
        if (!pointer) requestAnimationFrame(follow);
        pointer = event;
      }, { passive: true });
      root.addEventListener("pointerleave", release);
    }
  };

  addEventListener("pageswap", (event) => {
    if (calm()) event.viewTransition?.skipTransition();
  });

  return { calm, start, fill, swap, split, count, pop, burst, slide, fade, ghosts, clearGhosts };
})();
