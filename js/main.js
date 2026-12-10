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
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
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
  // Home header over the hero (see .site-header--overlay in styles.css):
  // .is-scrolled once the page moves, .is-solid once the hero's bottom edge
  // has passed under the header. --hero-left clips the scrim to the hero.
  // --scrim-in fades the scrim in as the page scrolls, eased (smoothstep) so
  // it neither starts nor finishes abruptly. The fade is timed to the first
  // visible hero element (the ask pill, or the eyebrow on phones, where the
  // pill is hidden): it's fully in by the time that element is halfway into
  // the bar, so nothing reaches the links before the scrim does.
  // ==========================================================================
  const overlayHeader = document.querySelector(".site-header--overlay");
  const hero = document.querySelector(".hero");

  if (overlayHeader && hero) {
    let ticking = false;
    let fadeRange = 160;

    const measure = () => {
      const first = [...hero.querySelectorAll(".hero__ask, .hero__eyebrow")].find(
        (el) => el.offsetParent !== null
      );
      if (!first) return;
      const box = first.getBoundingClientRect();
      const top = box.top + window.scrollY;
      fadeRange = Math.min(200, Math.max(40, top - overlayHeader.offsetHeight + box.height / 2));
    };

    const update = () => {
      ticking = false;
      const heroBottom = hero.getBoundingClientRect().bottom;
      const p = Math.min(1, Math.max(0, window.scrollY / fadeRange));
      overlayHeader.style.setProperty("--scrim-in", (p * p * (3 - 2 * p)).toFixed(3));
      overlayHeader.style.setProperty("--hero-left", `${Math.max(0, heroBottom)}px`);
      overlayHeader.classList.toggle("is-scrolled", window.scrollY > 0);
      overlayHeader.classList.toggle("is-solid", heroBottom <= overlayHeader.offsetHeight);
    };

    const requestUpdate = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", () => {
      measure();
      requestUpdate();
    });
    // Fonts change the hero's line breaks, and so where the copy sits
    document.fonts?.ready.then(() => {
      measure();
      requestUpdate();
    });
    measure();
    update();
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
  // Countdown to the conference. data-countdown is when doors open and
  // data-countdown-end when the day finishes, as ISO times with the venue's
  // offset (2027-02-11T16:00:00-06:00). Days are whole calendar days in the
  // visitor's local time (midnight to midnight, so a DST change can't make it
  // off by one), counted to the date written in data-countdown. On the day it
  // says "Today" and data-countdown-today; after data-countdown-end, "Thanks
  // for coming". It re-checks every minute. An empty data-countdown hides it.
  // ==========================================================================
  function daysUntil(y, m, d, now = new Date()) {
    const target = Date.UTC(y, m - 1, d);
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
  }

  function renderCountdown(el) {
    const start = el.dataset.countdown;
    const [y, m, d] = start.slice(0, 10).split("-").map(Number);
    const end = new Date(el.dataset.countdownEnd || start);
    const now = new Date();
    const days = daysUntil(y, m, d, now);
    const num = el.querySelector("[data-countdown-days]");
    const label = el.querySelector("[data-countdown-label]");

    el.classList.remove("is-today", "is-past");
    if (now >= end || days < 0) {
      el.classList.add("is-past");
      num.textContent = "✓";
      label.textContent = "Thanks for coming";
    } else if (days === 0) {
      el.classList.add("is-today");
      num.textContent = "Today";
      label.textContent = el.dataset.countdownToday || "See you there";
    } else {
      num.textContent = days;
      label.textContent = days === 1 ? "day to go" : "days to go";
    }
  }

  const countdowns = [...document.querySelectorAll("[data-countdown]")].filter((el) => {
    el.hidden = !el.dataset.countdown;
    return !el.hidden;
  });
  const refreshCountdowns = () => countdowns.forEach(renderCountdown);
  refreshCountdowns();
  if (countdowns.length) setInterval(refreshCountdowns, 60000);

  // ==========================================================================
  // Liquid glass refraction (.glass, Chromium only). Each box gets an SVG
  // displacement filter in its backdrop-filter, so the photo bends at the
  // edges like a lens. The map is drawn on a canvas to the box's size: grey
  // (no bend) in the middle, and in a band --glass-bevel wide around the
  // rounded edge, each pixel pulls from further in along the edge's normal,
  // most strongly at the rim. --glass-bend is how far, in px (roughly half
  // of it at the rim). A thin line right at the rim is also brightened, as
  // thick glass catches light at its curved edge, so the glass reads as
  // glass even over the hero's dark, even wash. It's redrawn when the box changes size. Other browsers, and
  // anyone with Reduce transparency on, keep the CSS glass.
  // ==========================================================================
  const glasses = document.querySelectorAll(".glass");
  const canRefract =
    glasses.length &&
    navigator.userAgentData?.brands?.some((b) => b.brand === "Chromium") &&
    !matchMedia("(prefers-reduced-transparency: reduce)").matches;

  if (canRefract) {
    const SVG = "http://www.w3.org/2000/svg";
    const defs = document.createElementNS(SVG, "svg");
    defs.setAttribute("aria-hidden", "true");
    defs.setAttribute("focusable", "false");
    defs.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    document.body.append(defs);

    // Rounded-rectangle map: R and G hold the x and y pull (128 = none),
    // B how much of the edge glow shows (0 = none)
    const drawMap = (w, h, radius, bevel) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      const img = ctx.createImageData(w, h);
      const hw = w / 2;
      const hh = h / 2;
      const r = Math.min(radius, hw, hh);

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const px = x + 0.5 - hw;
          const py = y + 0.5 - hh;
          const qx = Math.abs(px) - (hw - r);
          const qy = Math.abs(py) - (hh - r);
          let nx;
          let ny;
          let depth; // distance in from the edge
          if (qx > 0 && qy > 0) {
            const len = Math.hypot(qx, qy) || 1;
            nx = (qx / len) * Math.sign(px);
            ny = (qy / len) * Math.sign(py);
            depth = r - len;
          } else if (qx > qy) {
            nx = Math.sign(px);
            ny = 0;
            depth = r - qx;
          } else {
            nx = 0;
            ny = Math.sign(py);
            depth = r - qy;
          }
          const t = Math.min(Math.max(1 - depth / bevel, 0), 1);
          const pull = t ** 1.6; // a lens's curve: steepest at the rim
          const i = (y * w + x) * 4;
          img.data[i] = 128 - nx * pull * 127;
          img.data[i + 1] = 128 - ny * pull * 127;
          img.data[i + 2] = pull ** 4 * 255; // only the outer few px
          img.data[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL();
    };

    glasses.forEach((el, n) => {
      const id = `glass-refract-${n}`;
      const filter = document.createElementNS(SVG, "filter");
      filter.id = id;
      filter.setAttribute("filterUnits", "userSpaceOnUse");
      filter.setAttribute("primitiveUnits", "userSpaceOnUse");
      filter.setAttribute("color-interpolation-filters", "sRGB");
      const map = document.createElementNS(SVG, "feImage");
      map.setAttribute("result", "map");
      map.setAttribute("preserveAspectRatio", "none");
      const bend = document.createElementNS(SVG, "feDisplacementMap");
      bend.setAttribute("in", "SourceGraphic");
      bend.setAttribute("in2", "map");
      bend.setAttribute("xChannelSelector", "R");
      bend.setAttribute("yChannelSelector", "G");
      bend.setAttribute("result", "bent");

      // Edge glow: the bent backdrop, brightened, shown through the map's B
      const mask = document.createElementNS(SVG, "feColorMatrix");
      mask.setAttribute("in", "map");
      mask.setAttribute("type", "matrix");
      mask.setAttribute("values", "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 0");
      mask.setAttribute("result", "band");
      const light = document.createElementNS(SVG, "feComponentTransfer");
      light.setAttribute("in", "bent");
      light.setAttribute("result", "lit");
      for (const channel of ["R", "G", "B"]) {
        const fn = document.createElementNS(SVG, `feFunc${channel}`);
        fn.setAttribute("type", "linear");
        fn.setAttribute("slope", "1.35");
        fn.setAttribute("intercept", "0.03");
        light.append(fn);
      }
      const rim = document.createElementNS(SVG, "feComposite");
      rim.setAttribute("in", "lit");
      rim.setAttribute("in2", "band");
      rim.setAttribute("operator", "in");
      rim.setAttribute("result", "rim");
      const merge = document.createElementNS(SVG, "feMerge");
      for (const layer of ["bent", "rim"]) {
        const node = document.createElementNS(SVG, "feMergeNode");
        node.setAttribute("in", layer);
        merge.append(node);
      }

      filter.append(map, bend, mask, light, rim, merge);
      defs.append(filter);

      let drawn = "";
      const update = () => {
        const w = Math.round(el.offsetWidth);
        const h = Math.round(el.offsetHeight);
        if (!w || !h) return;
        const style = getComputedStyle(el);
        const radius = parseFloat(style.borderTopLeftRadius) || 0;
        const bevel = parseFloat(style.getPropertyValue("--glass-bevel")) || 18;
        const scale = parseFloat(style.getPropertyValue("--glass-bend")) || 24;
        const key = [w, h, radius, bevel, scale].join();
        if (key === drawn) return;
        drawn = key;

        for (const node of [filter, map]) {
          node.setAttribute("x", 0);
          node.setAttribute("y", 0);
          node.setAttribute("width", w);
          node.setAttribute("height", h);
        }
        map.setAttribute("href", drawMap(w, h, radius, bevel));
        bend.setAttribute("scale", scale);
        el.style.setProperty(
          "--glass-backdrop",
          `blur(1.5px) url(#${id}) saturate(1.8) brightness(1.05)`
        );
      };

      update();
      new ResizeObserver(update).observe(el);
    });
  }

  // ==========================================================================
  // FAQ accordion: animate each <details> open and shut, so the section
  // grows and shrinks smoothly and the heading beside it (centered by CSS)
  // glides with it. Without JS, or with reduced motion, the native toggle
  // still works and simply snaps.
  // ==========================================================================
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  document.querySelectorAll(".faq details").forEach((item) => {
    const summary = item.querySelector("summary");
    if (!summary) return;
    let anim = null;
    let closing = false;

    const finish = (open) => {
      item.open = open;
      item.style.height = "";
      item.style.overflow = "";
      anim = null;
      closing = false;
    };

    summary.addEventListener("click", (e) => {
      if (reduceMotion.matches || !item.animate) return;
      e.preventDefault();

      // Start from wherever it is now, even mid-animation
      const from = item.offsetHeight;
      const shut = !item.open || closing;
      if (anim) anim.cancel();
      item.style.overflow = "hidden";

      let to;
      if (shut) {
        item.open = true;
        to = item.offsetHeight;
        closing = false;
      } else {
        to = summary.offsetHeight + (item.offsetHeight - item.clientHeight);
        closing = true;
      }

      anim = item.animate(
        { height: [`${from}px`, `${to}px`] },
        { duration: 280, easing: "cubic-bezier(0.2, 0, 0, 1)" }
      );
      anim.onfinish = () => finish(shut);
    });
  });

  // Footer year
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
})();
