(function () {
  // ==========================================================================
  // Mobile menu: the toggle shows the nav as a full-screen panel below the
  // header. Escape closes it and returns focus to the toggle.
  // ==========================================================================
  const toggle = document.querySelector(".nav__toggle");
  const nav = document.getElementById("site-nav");
  const toggleLabel = toggle && toggle.querySelector(".nav__toggle-label");
  const wide = window.matchMedia("(min-width: 900px)");

  function setMenu(open, { restoreFocus = false } = {}) {
    toggle.setAttribute("aria-expanded", String(open));
    if (toggleLabel) toggleLabel.textContent = open ? "Close" : "Menu";
    nav.classList.toggle("is-open", open);
    document.body.classList.toggle("menu-open", open);
    if (open) {
      // Wait a frame: the panel is still visibility:hidden (so unfocusable)
      // until the class change has been applied
      const first = nav.querySelector("a");
      if (first) requestAnimationFrame(() => first.focus());
    } else if (restoreFocus) {
      toggle.focus();
    }
  }

  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", (e) => {
      if (e.target.closest("a") && !wide.matches) setMenu(false);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setMenu(false, { restoreFocus: true });
      }
    });

    // Keep focus inside the open panel: Tab past the last link wraps to the toggle
    nav.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || toggle.getAttribute("aria-expanded") !== "true") return;
      const focusable = [...nav.querySelectorAll("a, button")];
      const last = focusable[focusable.length - 1];
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        toggle.focus();
      }
    });

    wide.addEventListener("change", (e) => {
      if (e.matches) setMenu(false);
    });
  }

  // ==========================================================================
  // Speakers (js/speakers.js): draw the cards, or leave the
  // "Lineup forthcoming" notice in place while the list is empty
  // ==========================================================================
  const speakers = Array.isArray(window.PTH_SPEAKERS) ? window.PTH_SPEAKERS : [];

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const SESSION_TAG = { Keynote: "tag--filled", Panel: "tag--outline", Breakout: "tag--soft" };

  function speakerCard(s) {
    const li = el("li");
    const card = el("article", "speaker");

    if (s.photo) {
      const img = el("img", "speaker__photo");
      img.src = s.photo;
      img.alt = s.photoAlt || `Portrait of ${s.name}`;
      img.width = 800;
      img.height = 1000;
      img.loading = "lazy";
      img.decoding = "async";
      card.append(img);
    } else {
      // Mist block with the speaker's initials until a photo arrives
      const ph = el("div", "speaker__photo");
      ph.setAttribute("aria-hidden", "true");
      ph.textContent = s.name
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join("");
      card.append(ph);
    }

    if (s.session || s.field) {
      const meta = el("div", "speaker__meta");
      if (s.session) meta.append(el("span", `tag ${SESSION_TAG[s.session] || "tag--outline"}`, s.session));
      if (s.field) meta.append(el("span", "label muted", s.field));
      card.append(meta);
    }

    card.append(el("h3", "speaker__name", s.name));

    const role = el("p", "speaker__role", s.title);
    if (s.organization) role.append(el("span", null, s.organization));
    card.append(role);

    if (Array.isArray(s.expertise) && s.expertise.length) {
      const topics = el("ul", "speaker__topics");
      topics.setAttribute("aria-label", "Areas of expertise");
      s.expertise.forEach((t) => {
        const item = el("li");
        item.append(el("span", "tag tag--soft", t));
        topics.append(item);
      });
      card.append(topics);
    }

    if (s.bio) card.append(el("p", "speaker__bio", s.bio));

    li.append(card);
    return li;
  }

  document.querySelectorAll("[data-speakers-list]").forEach((wrap) => {
    const valid = speakers.filter((s) => s && s.name && s.title);
    if (!valid.length) return;
    const limit = Number(wrap.dataset.speakersLimit) || valid.length;
    const list = wrap.querySelector(".speakers");
    valid.slice(0, limit).forEach((s) => list.append(speakerCard(s)));
    wrap.hidden = false;
    const empty = wrap.parentElement.querySelector("[data-speakers-empty]");
    if (empty) empty.hidden = true;
  });

  // ==========================================================================
  // Forms: registration (register.html), questions for speakers (ask.html)
  // and feedback (feedback.html). All share the .register markup; the parent
  // fields are registration only.
  // ==========================================================================
  const form = document.querySelector(".register");

  if (form) {
    const button = form.querySelector("button[type=submit]");
    const status = form.querySelector(".register__status");
    const minorToggle = form.querySelector("[data-minor-toggle]");
    const parent = form.querySelector(".register__parent");
    const done = document.querySelector(".register__done");
    const closed = document.querySelector(".register__closed");

    // From the data-closes date (YYYY-MM-DD, local time) on, show the "closed" notice instead
    if (form.dataset.closes && closed) {
      const [y, m, d] = form.dataset.closes.split("-").map(Number);
      if (new Date() >= new Date(y, m - 1, d)) {
        form.hidden = true;
        closed.hidden = false;
      }
    }

    function setStatus(message, isError) {
      status.textContent = message;
      status.classList.toggle("is-error", Boolean(isError));
    }

    // The message for a field's current problem, from its data-error-* attributes
    function errorMessage(field) {
      const v = field.validity;
      if (v.valueMissing) return field.dataset.errorMissing || "This field is required.";
      if (v.typeMismatch || v.tooShort || v.patternMismatch || v.badInput) {
        return field.dataset.errorInvalid || "Check this field.";
      }
      if (v.tooLong) return "This is too long.";
      return field.validationMessage;
    }

    // Show or clear the inline error under a field, linked with aria-describedby
    // so screen readers read it with the field
    function markField(field) {
      const ok = field.checkValidity();
      const errorId = `${field.id}-error`;
      let error = document.getElementById(errorId);
      const described = (field.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);

      field.setAttribute("aria-invalid", String(!ok));

      if (ok) {
        if (error) error.remove();
        field.setAttribute("aria-describedby", described.filter((id) => id !== errorId).join(" "));
        if (!field.getAttribute("aria-describedby")) field.removeAttribute("aria-describedby");
        return true;
      }

      if (!error) {
        error = el("p", "field__error");
        error.id = errorId;
        field.closest(".field").append(error);
      }
      error.textContent = errorMessage(field);
      if (!described.includes(errorId)) field.setAttribute("aria-describedby", [...described, errorId].join(" "));
      return false;
    }

    function clearField(field) {
      field.removeAttribute("aria-invalid");
      const error = document.getElementById(`${field.id}-error`);
      if (error) error.remove();
      const rest = (field.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== `${field.id}-error`)
        .join(" ");
      if (rest) field.setAttribute("aria-describedby", rest);
      else field.removeAttribute("aria-describedby");
    }

    // Parent fields only count (and only submit) when the attendee is under 18.
    // Hidden fields are disabled, so they neither block submission nor send.
    function setParent(open) {
      parent.hidden = !open;
      parent.querySelectorAll("input").forEach((input) => {
        input.disabled = !open;
        if (!open) clearField(input);
      });
    }

    if (minorToggle && parent) {
      setParent(minorToggle.checked);
      minorToggle.addEventListener("change", () => {
        setParent(minorToggle.checked);
        if (minorToggle.checked) parent.querySelector("input").focus();
      });
    }

    const checkable = (field) => field.id && !field.disabled && field.name !== "company" && field.type !== "checkbox";

    // Once a field has been flagged, update it as it's corrected; check
    // others when the person leaves them, if they've typed something
    form.addEventListener("input", (e) => {
      if (checkable(e.target) && e.target.getAttribute("aria-invalid") === "true") markField(e.target);
    });

    form.addEventListener(
      "blur",
      (e) => {
        if (checkable(e.target) && e.target.value) markField(e.target);
      },
      true
    );

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (button.disabled) return;

      const fields = [...form.querySelectorAll("input, select, textarea")].filter(checkable);
      const invalid = fields.filter((field) => !markField(field));

      if (invalid.length) {
        setStatus(
          invalid.length === 1
            ? "One field needs attention. It's marked above."
            : `${invalid.length} fields need attention. They're marked above.`,
          true
        );
        invalid[0].focus();
        return;
      }

      const data = new FormData(form);
      const payload = Object.fromEntries(data);
      if (form.elements.interests) payload.interests = data.getAll("interests");
      if (minorToggle) payload.is_minor = data.has("is_minor");

      const endpoint = form.dataset.endpoint;
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      setStatus("Sending…", false);

      try {
        let emailed = false;
        if (endpoint) {
          let res;
          try {
            res = await fetch(endpoint, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                apikey: form.dataset.key,
              },
              body: JSON.stringify(payload),
            });
          } catch {
            throw Object.assign(new Error("network"), {
              userMessage: "We couldn't reach the server. Check your connection and try again. Your answers are still here.",
            });
          }
          if (!res.ok) {
            // The server's message (e.g. "already registered") is meant for people
            const body = await res.json().catch(() => ({}));
            throw Object.assign(new Error(res.statusText), {
              userMessage: body.error || "Something went wrong on our end. Please try again. Your answers are still here.",
            });
          }
          const body = await res.json().catch(() => ({}));
          emailed = body.emailed === true;
        }

        // Only now, after the server has accepted it, show the confirmation
        const doneEmail = done.querySelector("[data-done-email]");
        const doneEmailed = done.querySelector("[data-done-emailed]");
        if (doneEmail) doneEmail.textContent = payload.email;
        if (doneEmailed) doneEmailed.hidden = !emailed;
        form.hidden = true;
        done.hidden = false;
        done.focus();
      } catch (err) {
        setStatus(err.userMessage || "Something went wrong. Please try again.", true);
        status.setAttribute("tabindex", "-1");
        status.focus();
      } finally {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
    });
  }

  // ==========================================================================
  // Hero paths: move the gold route from career to career
  // ==========================================================================
  const routes = document.querySelectorAll(".paths__routes path");
  const careers = document.querySelectorAll(".paths__labels li");
  const nodes = document.querySelectorAll(".paths__nodes path");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (routes.length > 1) {
    let active = 0;

    setInterval(() => {
      if (reduceMotion.matches || document.hidden) return;
      active = (active + 1) % routes.length;
      routes.forEach((route, i) => route.classList.toggle("is-active", i === active));
      careers.forEach((career, i) => career.classList.toggle("is-active", i === active));
      nodes.forEach((node) => {
        node.classList.toggle("is-active", node.dataset.routes.split(" ").includes(String(active)));
      });
    }, 2400);
  }

  // ==========================================================================
  // Countdown to the conference, in whole calendar days in the visitor's
  // local time (midnight to midnight, so a DST change can't make it off by
  // one). It refreshes itself at the next local midnight. An empty
  // data-countdown hides it.
  // ==========================================================================
  function daysUntil(y, m, d, now = new Date()) {
    const target = Date.UTC(y, m - 1, d);
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
  }

  function renderCountdown(el) {
    const [y, m, d] = el.dataset.countdown.split("-").map(Number);
    const days = daysUntil(y, m, d);
    const num = el.querySelector("[data-countdown-days]");
    const label = el.querySelector("[data-countdown-label]");

    if (days > 0) {
      num.textContent = days;
      label.textContent = days === 1 ? "day to go" : "days to go";
    } else if (days === 0) {
      num.textContent = "Today";
      label.textContent = "See you there";
    } else {
      el.hidden = true;
    }
  }

  const countdowns = document.querySelectorAll("[data-countdown]");
  countdowns.forEach((el) => {
    if (!el.dataset.countdown) {
      el.hidden = true;
      return;
    }
    renderCountdown(el);
  });

  if (countdowns.length) {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    setTimeout(() => {
      countdowns.forEach((el) => el.dataset.countdown && renderCountdown(el));
    }, midnight - now);
  }

  // Footer year
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
})();
