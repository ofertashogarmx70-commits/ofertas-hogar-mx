(() => {
  const DEFAULT_WA_URL = "https://whatsapp.com/channel/0029Vb9ZjXT8aKvOQ0UEAe3m";
  const FALLBACK_SVG =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">' +
        '<rect width="320" height="240" fill="#f1f5f9"/>' +
        '<text x="160" y="128" font-family="Arial,sans-serif" font-size="48" text-anchor="middle" fill="#64748b">🏠</text>' +
      "</svg>"
    );

  let allProducts = [];
  let activeCategory = "Todos";
  let highlightedCode = "";

  const els = {
    brandName: document.getElementById("brandName"),
    topWaBtn: document.getElementById("topWaBtn"),
    bannerWaBtn: document.getElementById("bannerWaBtn"),
    emptyWaBtn: document.getElementById("emptyWaBtn"),
    footerWaLink: document.getElementById("footerWaLink"),
    couponsSection: document.getElementById("couponsSection"),
    couponsGrid: document.getElementById("couponsGrid"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    categoryChips: document.getElementById("categoryChips"),
    resultsCount: document.getElementById("resultsCount"),
    showAllBtn: document.getElementById("showAllBtn"),
    productsGrid: document.getElementById("productsGrid"),
    emptyState: document.getElementById("emptyState"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    storefrontBox: document.getElementById("storefrontBox"),
    storefrontLink: document.getElementById("storefrontLink"),
    updatedNote: document.getElementById("updatedNote"),
    toast: document.getElementById("toast"),
  };

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2400);
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showToast(successMsg);
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function applyConfig(cfg) {
    const waUrl = (cfg && cfg.whatsapp_channel_url) || DEFAULT_WA_URL;
    const brand = (cfg && cfg.brand_name) || "Ofertas Hogar MX";

    if (els.brandName) els.brandName.textContent = brand;
    document.title = `${brand} — Catálogo de Soluciones en Mercado Libre`;

    [els.topWaBtn, els.bannerWaBtn, els.emptyWaBtn, els.footerWaLink].forEach((a) => {
      if (a) a.href = waUrl;
    });

    if (cfg && cfg.ml_storefront_url && els.storefrontBox && els.storefrontLink) {
      els.storefrontLink.href = cfg.ml_storefront_url;
      els.storefrontBox.classList.remove("hidden");
    }

    if (cfg && cfg.updated_at && els.updatedNote) {
      try {
        const d = new Date(cfg.updated_at);
        els.updatedNote.textContent = `Catálogo actualizado: ${d.toLocaleDateString("es-MX", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })}`;
      } catch {
        els.updatedNote.textContent = "";
      }
    }
  }

  function renderCoupons(coupons) {
    if (!Array.isArray(coupons) || coupons.length === 0) {
      els.couponsSection.classList.add("hidden");
      return;
    }

    els.couponsSection.classList.remove("hidden");
    els.couponsGrid.innerHTML = coupons
      .map((c) => {
        const code = escapeHtml(c.code || "CUPON");
        const discount = escapeHtml(c.discount_text || "Descuento activo en Mercado Libre");
        const expires = c.expires_text ? `⏳ ${escapeHtml(c.expires_text)}` : "⚡ Cupón por tiempo limitado";
        const note = c.note ? ` · ${escapeHtml(c.note)}` : "";
        const url = escapeHtml(c.affiliate_url || "#");
        return `
          <article class="coupon-card">
            <div class="coupon-top">
              <span class="coupon-code">${code}</span>
              <button type="button" class="btn-copy-code" data-copy-code="${code}">📋 Copiar</button>
            </div>
            <p class="coupon-desc">${discount}</p>
            <p class="coupon-meta">${expires}${note}</p>
            <a class="btn-coupon-ml" href="${url}" target="_blank" rel="noopener noreferrer sponsored">
              🛒 Usar cupón en Mercado Libre
            </a>
          </article>
        `;
      })
      .join("");

    els.couponsGrid.querySelectorAll("[data-copy-code]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.getAttribute("data-copy-code") || "";
        copyText(code, `✅ Cupón ${code} copiado`);
      });
    });
  }

  function matchesQuery(product, rawQuery) {
    const q = normalizeText(rawQuery);
    if (!q) return true;

    const cleanDigits = q.replace(/^#/, "");
    const codeNorm = normalizeText(product.code);
    const numNorm = String(product.code_num || "");
    const idStr = String(product.id || "");

    if (
      codeNorm.includes(q) ||
      numNorm === cleanDigits ||
      numNorm.endsWith(cleanDigits) && /^\d+$/.test(cleanDigits) && parseInt(numNorm, 10) === parseInt(cleanDigits, 10) ||
      idStr === cleanDigits
    ) {
      return true;
    }

    const haystack = normalizeText(`${product.code} ${product.title} ${product.summary} ${product.category}`);
    return q.split(/\s+/).every((term) => haystack.includes(term));
  }

  function renderProducts() {
    const query = els.searchInput.value.trim();
    els.clearSearchBtn.classList.toggle("hidden", !query);

    let filtered = allProducts.filter((p) => {
      const catOk = activeCategory === "Todos" || p.category === activeCategory;
      return catOk && matchesQuery(p, query);
    });

    // Si hay un código resaltado desde deep-link (#010), ponerlo primero
    if (highlightedCode) {
      filtered.sort((a, b) => {
        const aHit = normalizeText(a.code) === normalizeText(highlightedCode) ? 1 : 0;
        const bHit = normalizeText(b.code) === normalizeText(highlightedCode) ? 1 : 0;
        return bHit - aHit;
      });
    }

    const hasActiveFilter = Boolean(query) || activeCategory !== "Todos";
    els.showAllBtn.classList.toggle("hidden", !hasActiveFilter);

    if (filtered.length === 0) {
      els.productsGrid.innerHTML = "";
      els.emptyState.classList.remove("hidden");
      els.resultsCount.textContent = "0 productos encontrados";
      return;
    }

    els.emptyState.classList.add("hidden");
    els.resultsCount.textContent =
      filtered.length === 1
        ? "Mostrando 1 producto"
        : `Mostrando ${filtered.length} de ${allProducts.length} productos`;

    els.productsGrid.innerHTML = filtered
      .map((p) => {
        const isHit = highlightedCode && normalizeText(p.code) === normalizeText(highlightedCode);
        const imgSrc = escapeHtml(p.image || FALLBACK_SVG);
        const priceTag = p.price
          ? `<span class="tag-price">Ref. $${escapeHtml(p.price)} ${escapeHtml(p.currency || "MXN")}</span>`
          : "";
        const fullTag = p.is_full ? `<span class="tag-full">⚡ Envío FULL</span>` : "";
        const summaryHtml = p.summary
          ? `<p class="product-summary">${escapeHtml(p.summary)}</p>`
          : "";

        return `
          <article class="product-card ${isHit ? "highlighted" : ""}" id="prod-${escapeHtml(p.code_num)}">
            <div class="product-media">
              <span class="code-badge">${escapeHtml(p.code)}</span>
              <span class="cat-badge">${escapeHtml(p.category || "Hogar")}</span>
              <img src="${imgSrc}" alt="${escapeHtml(p.title)}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'" />
            </div>
            <div class="product-body">
              <h3 class="product-title">${escapeHtml(p.title)}</h3>
              ${summaryHtml}
              <div class="product-tags">
                ${priceTag}
                ${fullTag}
              </div>
              <div class="product-actions">
                <a class="btn-ml" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer sponsored">
                  🛒 Ver producto en Mercado Libre
                </a>
                <button type="button" class="btn-share-code" data-share-code="${escapeHtml(p.code)}">
                  🔗 Copiar enlace directo (${escapeHtml(p.code)})
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    els.productsGrid.querySelectorAll("[data-share-code]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.getAttribute("data-share-code") || "";
        const baseUrl = window.location.href.split("#")[0].split("?")[0];
        const shareUrl = `${baseUrl}${code}`;
        copyText(shareUrl, `✅ Enlace de ${code} copiado`);
      });
    });
  }

  function applyDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("c") || params.get("q") || "";
    const fromHash = (window.location.hash || "").replace(/^#/, "").trim();
    const raw = (fromQuery || fromHash).trim();
    if (!raw) return;

    const digits = raw.replace(/^#/, "");
    if (/^\d{1,4}$/.test(digits)) {
      const padded = `#${digits.padStart(3, "0")}`;
      highlightedCode = padded;
      els.searchInput.value = padded;
    } else {
      els.searchInput.value = raw;
    }
  }

  function resetFilters() {
    highlightedCode = "";
    activeCategory = "Todos";
    els.searchInput.value = "";
    els.categoryChips.querySelectorAll(".chip").forEach((c) => {
      c.classList.toggle("active", c.getAttribute("data-cat") === "Todos");
    });
    if (window.location.hash || window.location.search) {
      history.replaceState(null, "", window.location.pathname);
    }
    renderProducts();
  }

  async function init() {
    const cacheBust = `?v=${Date.now()}`;
    const [cfgRes, prodRes, coupRes] = await Promise.allSettled([
      fetch(`./site_config.json${cacheBust}`).then((r) => (r.ok ? r.json() : {})),
      fetch(`./products.json${cacheBust}`).then((r) => (r.ok ? r.json() : [])),
      fetch(`./coupons.json${cacheBust}`).then((r) => (r.ok ? r.json() : [])),
    ]);

    if (cfgRes.status === "fulfilled") applyConfig(cfgRes.value);
    if (coupRes.status === "fulfilled") renderCoupons(coupRes.value);
    if (prodRes.status === "fulfilled" && Array.isArray(prodRes.value)) {
      allProducts = prodRes.value;
    }

    applyDeepLink();
    renderProducts();

    els.searchInput.addEventListener("input", () => {
      highlightedCode = "";
      renderProducts();
    });

    els.clearSearchBtn.addEventListener("click", () => {
      els.searchInput.value = "";
      highlightedCode = "";
      els.searchInput.focus();
      renderProducts();
    });

    els.categoryChips.addEventListener("click", (ev) => {
      const btn = ev.target.closest(".chip");
      if (!btn) return;
      activeCategory = btn.getAttribute("data-cat") || "Todos";
      els.categoryChips.querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("active", c === btn);
      });
      renderProducts();
    });

    els.showAllBtn.addEventListener("click", resetFilters);
    els.resetFiltersBtn.addEventListener("click", resetFilters);

    window.addEventListener("hashchange", () => {
      applyDeepLink();
      renderProducts();
    });
  }

  init();
})();
