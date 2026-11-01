// Theme (system / light / dark), mobile menu, language menu, copy email,
// scroll reveals and the onboarding animations. Works without it too.
(function () {
  "use strict";

  var root = document.documentElement;
  var dark = window.matchMedia("(prefers-color-scheme: dark)");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");

  function store(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) {}
  }
  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  // ---------------------------------------------------------- theme

  function mode() {
    return root.dataset.theme || "system";
  }
  function isDark() {
    var m = mode();
    return m === "dark" || (m === "system" && dark.matches);
  }
  function syncThemeButtons() {
    var m = mode();
    document.querySelectorAll("[data-theme-set]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.themeSet === m));
    });
  }
  function setTheme(m) {
    if (m === "light" || m === "dark") {
      root.dataset.theme = m;
      store("theme", m);
    } else {
      delete root.dataset.theme;
      store("theme", null);
    }
    syncThemeButtons();
    reloadAnimations();
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-theme-set]");
    if (b) setTheme(b.dataset.themeSet);
  });
  dark.addEventListener("change", function () {
    if (mode() === "system") reloadAnimations();
  });
  syncThemeButtons();

  // ---------------------------------------------------------- language

  // Remember an explicit choice, so a later visit to "/" can offer it.
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-lang-set]");
    if (a) store("lang", a.dataset.langSet);
  });
  document.addEventListener("click", function (e) {
    document.querySelectorAll("details.menu[open]").forEach(function (d) {
      if (!d.contains(e.target)) d.removeAttribute("open");
    });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    document.querySelectorAll("details.menu[open]").forEach(function (d) {
      d.removeAttribute("open");
      d.querySelector("summary").focus();
    });
    if (menuOpen()) toggleMenu(false);
  });

  // ---------------------------------------------------------- mobile menu

  var menuBtn = document.querySelector("[data-menu-open]");
  var panel = document.getElementById("mobile-nav");
  function menuOpen() {
    return panel && !panel.hidden;
  }
  function toggleMenu(open) {
    if (!panel || !menuBtn) return;
    panel.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.innerHTML = menuBtn.innerHTML.replace(
      open ? /<path d="M4 7h16M4 12h16M4 17h16"\/>/ : /<path d="M6 6l12 12M18 6 6 18"\/>/,
      open ? '<path d="M6 6l12 12M18 6 6 18"/>' : '<path d="M4 7h16M4 12h16M4 17h16"/>',
    );
  }
  if (menuBtn) {
    menuBtn.addEventListener("click", function () {
      toggleMenu(!menuOpen());
    });
    panel.addEventListener("click", function (e) {
      if (e.target.closest("a")) toggleMenu(false);
    });
    window.matchMedia("(min-width: 1081px)").addEventListener("change", function (m) {
      if (m.matches) toggleMenu(false);
    });
  }

  // ---------------------------------------------------------- header

  var header = document.querySelector("[data-header]");
  function onScroll() {
    if (header) header.classList.toggle("is-scrolled", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // ---------------------------------------------------------- copy email

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-copy]");
    if (!b || !navigator.clipboard) return;
    navigator.clipboard.writeText(b.dataset.copy).then(function () {
      var label = b.querySelector("span");
      var before = label.textContent;
      label.textContent = b.dataset.copied;
      setTimeout(function () {
        label.textContent = before;
      }, 1800);
    });
  });

  // ---------------------------------------------------------- reveal

  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !still.matches) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("is-in");
            io.unobserve(en.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    reveals.forEach(function (el) {
      io.observe(el);
    });
  } else {
    reveals.forEach(function (el) {
      el.classList.add("is-in");
    });
  }

  // ---------------------------------------------------------- legal table of contents

  var tocLinks = document.querySelectorAll(".toc a");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var byId = {};
    tocLinks.forEach(function (a) {
      byId[a.getAttribute("href").slice(1)] = a;
    });
    var tocIo = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          tocLinks.forEach(function (a) {
            a.classList.remove("is-active");
          });
          var a = byId[en.target.id];
          if (a) a.classList.add("is-active");
        });
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    document.querySelectorAll(".legal-section").forEach(function (s) {
      tocIo.observe(s);
    });
  }

  // ---------------------------------------------------------- blog filter

  var filter = document.querySelector("[data-blog-filter]");
  if (filter) {
    var cards = document.querySelectorAll("[data-blog-list] > [data-cat]");
    filter.addEventListener("click", function (e) {
      var b = e.target.closest("[data-filter]");
      if (!b) return;
      var cat = b.dataset.filter;
      filter.querySelectorAll("[data-filter]").forEach(function (x) {
        var on = x === b;
        x.classList.toggle("is-on", on);
        x.setAttribute("aria-pressed", String(on));
      });
      cards.forEach(function (c) {
        c.hidden = cat !== "all" && c.dataset.cat !== cat;
        c.classList.add("is-in");
      });
    });
  }

  // ---------------------------------------------------------- animations

  // The app's own onboarding animations (Lottie): play the intro once, then
  // loop the "loop" marker. Reduce Motion keeps the still picture.
  var players = [];
  function loadAnimations() {
    if (still.matches || !window.lottie) return;
    document.querySelectorAll("[data-lottie]").forEach(function (box) {
      var name = box.dataset.lottie;
      var anim = window.lottie.loadAnimation({
        container: box,
        renderer: "svg",
        loop: false,
        autoplay: false,
        path: "/img/" + name + "-" + (isDark() ? "dark" : "light") + ".json",
        rendererSettings: { preserveAspectRatio: "xMidYMid meet", progressiveLoad: true },
      });
      anim.addEventListener("DOMLoaded", function () {
        box.classList.add("is-playing");
        var loop = ((anim.animationData && anim.animationData.markers) || []).filter(function (m) {
          return m.cm === "loop";
        })[0];
        anim.loop = true;
        // Intro once, then the loop segment repeats (lottie loops the last one).
        if (loop) anim.playSegments([[0, loop.tm], [loop.tm, loop.tm + loop.dr]], true);
        else anim.play();
        var vis = new IntersectionObserver(function (en) {
          if (en[0].isIntersecting) anim.play();
          else anim.pause();
        });
        vis.observe(box);
        box._vis = vis;
      });
      players.push({ box: box, anim: anim });
    });
  }
  function reloadAnimations() {
    players.forEach(function (p) {
      if (p.box._vis) p.box._vis.disconnect();
      p.anim.destroy();
      p.box.classList.remove("is-playing");
    });
    players = [];
    loadAnimations();
  }
  if (document.readyState === "complete") loadAnimations();
  else window.addEventListener("load", loadAnimations);
  still.addEventListener("change", reloadAnimations);
})();
