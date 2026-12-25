// Modern Web Guidance utilities:
// 1. Consistent ARIA sync & polite live region for :user-invalid validation
// 2. Progressive enhancement fallback for <dialog closedby="any"> on Safari

let initialized = false;

export function initModernWebEnhancements(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  // --- 1. Polite live region + aria-invalid / aria-describedby sync ---
  const announcer = document.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.className = "visually-hidden";
  document.body.append(announcer);

  let announceTimer: number | undefined;
  let announcedField: Element | null = null;
  const flagged = new WeakSet<Element>();
  const announced = new WeakSet<Element>();
  const dirtyState = new WeakMap<Element, { interacted: boolean; blurred: boolean }>();
  const supportsUserInvalid = typeof CSS !== "undefined" && CSS.supports("selector(:user-invalid)");

  const linkError = (el: HTMLElement, shown: boolean) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const announceError = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const errorEl = document.getElementById(errorId);
    if (!errorEl) return;
    const labelText = el.labels?.[0]?.textContent?.trim();
    const prefix = labelText ? `${labelText}: ` : "";
    window.clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = window.setTimeout(() => {
      announcer.textContent = prefix + (errorEl.textContent || "").replace(/\s+/g, " ").trim();
    }, 450);
  };

  const syncAria = (target: EventTarget | null, announce = false) => {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) {
      return;
    }
    const invalid = supportsUserInvalid
      ? target.matches(":user-invalid")
      : target.classList.contains("user-invalid-fallback");

    if (invalid) {
      if (announce && !announced.has(target)) {
        announceError(target);
        announced.add(target);
      }
      target.setAttribute("aria-invalid", "true");
      linkError(target, true);
      flagged.add(target);
    } else if (flagged.has(target) || target.getAttribute("aria-invalid") !== "true") {
      target.setAttribute("aria-invalid", "false");
      linkError(target, false);
      flagged.delete(target);
      announced.delete(target);
      if (announcedField === target) {
        window.clearTimeout(announceTimer);
        announcer.textContent = "";
      }
    }
  };

  const updateFallback = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
    const isValid = el.validity.valid;
    el.classList.toggle("user-invalid-fallback", !isValid);
    el.classList.toggle("user-valid-fallback", isValid);
  };

  document.addEventListener(
    "blur",
    (e) => {
      const t = e.target;
      if (!supportsUserInvalid && (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement)) {
        const st = dirtyState.get(t) || { interacted: false, blurred: false };
        st.blurred = true;
        dirtyState.set(t, st);
        if (st.interacted) updateFallback(t);
      }
      syncAria(t, true);
    },
    true
  );

  document.addEventListener("input", (e) => {
    const t = e.target;
    if (!supportsUserInvalid && (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement)) {
      const st = dirtyState.get(t) || { interacted: false, blurred: false };
      st.interacted = true;
      dirtyState.set(t, st);
      if (st.blurred) updateFallback(t);
    }
    if (t instanceof HTMLElement && t.hasAttribute("aria-invalid")) {
      syncAria(t, false);
    }
  });

  document.addEventListener(
    "change",
    (e) => {
      syncAria(e.target, true);
    },
    true
  );

  document.addEventListener(
    "invalid",
    (e) => {
      const t = e.target;
      if (!supportsUserInvalid && (t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement)) {
        dirtyState.set(t, { interacted: true, blurred: true });
        updateFallback(t);
      }
      if (t instanceof Element) announced.add(t);
      syncAria(t, false);
    },
    true
  );

  // --- 2. Safari fallback for <dialog closedby="any"> ---
  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e: PointerEvent, dlg: HTMLDialogElement) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedDialog: HTMLDialogElement | null = null;
    document.addEventListener("pointerdown", (e) => {
      if (e.target instanceof HTMLDialogElement && e.target.open && e.target.getAttribute("closedby") === "any") {
        pressedDialog = isOutside(e, e.target) ? e.target : null;
      } else {
        pressedDialog = null;
      }
    });
    document.addEventListener("pointerup", (e) => {
      if (pressedDialog && e.target === pressedDialog && isOutside(e, pressedDialog)) {
        pressedDialog.close();
      }
      pressedDialog = null;
    });
  }
}
