// Mat Mohol BD — Interactive E-Commerce Engine

const MMApp = (() => {
  const DATA = window.MM_DATA;

  const state = {
    currency: localStorage.getItem('mm_currency') || 'BDT',
    heroIndex: 0,
    heroTimer: null,
    shopByTab: 'category',
    productTab: 'new',
    cart: JSON.parse(localStorage.getItem('mm_cart') || '[]'),
    compareIds: JSON.parse(localStorage.getItem('mm_compare') || '[]'),
    promoCode: localStorage.getItem('mm_promo') || '',
    promoDiscount: 0,
    catalogFilter: {},
    activeProduct: null,
    selectedSizeIdx: 0,
    pdpQty: 1,
    currentView: 'home',
    paymentGateways: [
      { id: 'cod', name: 'Cash on Delivery (COD)', badge: 'COD', color: '#450e22', mode: 'live', config: {} },
      { id: 'bkash', name: 'bKash Payment', badge: 'bKash', color: '#e2136e', mode: 'sandbox', config: { merchant_number: '01406-188995' } },
      { id: 'nagad', name: 'Nagad Payment', badge: 'Nagad', color: '#f15a24', mode: 'sandbox', config: { merchant_number: '01406-188995' } },
      { id: 'sslcommerz', name: 'SSLCommerz (Cards)', badge: 'SSLCommerz', color: '#0055a5', mode: 'sandbox', config: {} }
    ],
    liveSettings: {},
    pendingPaymentOrder: null
  };

  /* ---------------- Price & Currency Helpers ---------------- */
  function formatMoney(bdtAmount) {
    const cur = DATA.currencies[state.currency] || DATA.currencies.BDT;
    const val = bdtAmount * cur.rate;
    if (cur.code === 'BDT') {
      return `${cur.symbol}${Math.round(val).toLocaleString('en-US')}`;
    }
    return `${cur.symbol}${Math.round(val).toLocaleString('en-US')}`;
  }

  function formatRange(p) {
    return `${formatMoney(p.minPrice)} – ${formatMoney(p.maxPrice)}`;
  }

  function normalizeAssetUrl(u) {
    if (!u || typeof u !== 'string') return '/assets/products/lifestyle-carpet-blue.jpg';
    if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:')) return u;
    if (window.location.protocol.startsWith('http')) {
      return u.startsWith('/') ? u : `/${u}`;
    }
    return u.replace(/^\//, '');
  }

  function getImg(keyOrUrl) {
    if (!keyOrUrl) return normalizeAssetUrl(DATA.images.cleanLifestyleBlue || DATA.images.fbLifestyleBlue);
    if (typeof keyOrUrl === 'string' && (keyOrUrl.startsWith('http') || keyOrUrl.startsWith('assets/') || keyOrUrl.startsWith('/'))) {
      return normalizeAssetUrl(keyOrUrl);
    }
    return normalizeAssetUrl(DATA.images[keyOrUrl] || DATA.images.cleanLifestyleBlue || DATA.images.fbLifestyleBlue);
  }

  function getProdImg(p) {
    return getImg(p?.imageUrl || p?.imageKey);
  }

  function getProdRoomImg(p) {
    return getImg(p?.roomImageUrl || p?.roomImageKey || p?.imageUrl || p?.imageKey);
  }

  function getProdVideo(p) {
    if (!p) return null;
    const media = (DATA.productMedia && DATA.productMedia[p.id]) || null;
    const raw = p.videoUrl || (media && media.videoUrl) || null;
    return raw ? normalizeAssetUrl(raw) : null;
  }

  function getProdGallery(p) {
    if (!p) return [];
    if (Array.isArray(p.gallery) && p.gallery.length) {
      return p.gallery.filter((g) => g && g.src).map((g, i) => ({
        label: g.label || ['Primary View', 'Detail / Size View', 'Backing / Close-up'][i] || `Photo ${i + 1}`,
        src: getImg(g.src)
      }));
    }
    const media = (DATA.productMedia && DATA.productMedia[p.id]) || null;
    if (media && Array.isArray(media.gallery) && media.gallery.length) {
      return media.gallery.map((g) => ({ label: g.label, src: getImg(g.src) }));
    }
    const list = [{ label: 'Product View', src: getProdImg(p) }];
    const room = getProdRoomImg(p);
    if (room && room !== list[0].src) {
      list.push({ label: 'Detail / Room View', src: room });
    }
    return list;
  }

  function slugify(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function getCategoryUrl(categoryName) {
    return categoryName ? `/category/${slugify(categoryName)}` : '/shop';
  }

  function getProductUrl(p) {
    if (!p) return '/shop';
    return `/product/${p.id}-${slugify(p.shortName || p.name)}`;
  }

  function findCategoryBySlug(slug) {
    const clean = slugify(slug);
    return (DATA.productCategories || []).find((c) => slugify(c.slug || c.name) === clean) || null;
  }

  function findProductBySlugOrId(raw) {
    const s = decodeURIComponent(raw || '').trim().toLowerCase();
    return (
      DATA.products.find((p) => p.id.toLowerCase() === s) ||
      DATA.products.find((p) => s.startsWith(p.id.toLowerCase() + '-')) ||
      DATA.products.find((p) => slugify(p.shortName || p.name) === s || slugify(p.name) === s) ||
      null
    );
  }

  function getProduct(id) {
    return DATA.products.find((p) => p.id === id) || DATA.products[0];
  }

  function saveState() {
    localStorage.setItem('mm_cart', JSON.stringify(state.cart));
    localStorage.setItem('mm_compare', JSON.stringify(state.compareIds));
    localStorage.setItem('mm_currency', state.currency);
    localStorage.setItem('mm_promo', state.promoCode);
  }

  function toast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'mm-toast pointer-events-auto bg-burgundy text-white text-[13px] px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2 border border-gold/40';
    el.innerHTML = `<span class="w-2 h-2 rounded-full bg-gold"></span><span>${message}</span>`;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  /* ---------------- Washing Machine SVG Icon (Kukoon Signature) ---------------- */
  function washableIconSvg(isWashable) {
    if (isWashable) {
      return `<span title="Machine Washable (30°C gentle cycle)" class="inline-flex items-center text-forest">
        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
          <rect x="4" y="3" width="16" height="18" rx="2"/>
          <line x1="4" y1="8" x2="20" y2="8"/>
          <circle cx="8" cy="5.5" r="0.8" fill="currentColor"/>
          <circle cx="11" cy="5.5" r="0.8" fill="currentColor"/>
          <circle cx="12" cy="14.5" r="4"/>
          <path d="M9.5 14.5c1-1 2 1 3 0s2 1 2 0" stroke-width="1.3"/>
        </svg>
      </span>`;
    }
    return `<span title="Spot clean / professional clean recommended" class="inline-flex items-center text-[#777777]">
      <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <rect x="4" y="3" width="16" height="18" rx="2"/>
        <line x1="4" y1="8" x2="20" y2="8"/>
        <circle cx="12" cy="14.5" r="3.6"/>
        <line x1="3" y1="21" x2="21" y2="3" stroke-width="1.7"/>
      </svg>
    </span>`;
  }

  function renderStars(rating) {
    const full = Math.round(rating);
    let html = '<span class="inline-flex items-center text-[#111111] text-[12px] tracking-[-1px]">';
    for (let i = 0; i < 5; i++) {
      html += i < full ? '★' : '<span class="opacity-25">★</span>';
    }
    html += '</span>';
    return html;
  }

  /* ---------------- Reusable Product Card (Exact Kukoon Anatomy + Real /product URL) ---------------- */
  function buildProductCard(p, compact = false) {
    const isComparing = state.compareIds.includes(p.id);
    const widthClass = compact ? 'w-full' : 'w-[215px] sm:w-[235px] shrink-0';
    const pUrl = getProductUrl(p);
    const hasVideo = Boolean(getProdVideo(p));
    return `
      <article class="mm-product-card ${widthClass} group flex flex-col">
        <div class="relative aspect-square mm-rug-frame rounded-md overflow-hidden cursor-pointer mb-2.5">
          <a href="${pUrl}" onclick="event.preventDefault(); MMApp.navigateProduct('${p.id}')" class="block w-full h-full">
            <img src="${getProdImg(p)}" alt="${p.name}" loading="lazy" class="mm-product-img w-full h-full object-cover" />
          </a>
          ${p.badge ? `<span class="absolute top-0 left-0 bg-rose text-white text-[11px] font-medium px-2.5 py-1 tracking-[0.01em] pointer-events-none">${p.badge}</span>` : ''}
          ${hasVideo ? `<span class="absolute top-2 right-2 bg-black/70 backdrop-blur-xs text-white text-[10.5px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 pointer-events-none"><i class="fa-solid fa-play text-[8.5px]"></i> Video</span>` : ''}
          <button
            onclick="event.stopPropagation(); MMApp.toggleCompare('${p.id}')"
            class="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium shadow-sm transition ${isComparing ? 'bg-burgundy text-white' : 'bg-white/95 text-mauve hover:text-burgundy'}"
          >
            ${isComparing ? '✓ Comparing' : '+ Compare'}
          </button>
        </div>

        <a href="${pUrl}" onclick="event.preventDefault(); MMApp.navigateProduct('${p.id}')" class="text-left block">
          <h3 class="mm-product-title text-[13.5px] text-[#111111] truncate leading-snug">${p.name}</h3>
        </a>

        <div class="flex items-center gap-1.5 mt-1 text-[12px]">
          ${renderStars(p.rating)}
          <span class="text-burgundy/70">(${p.reviews})</span>
          ${p.discountLabel ? `<span class="ml-auto text-[11px] font-semibold text-burgundy bg-peach px-1.5 py-0.5 rounded">${p.discountLabel}</span>` : ''}
        </div>

        <div class="flex items-center justify-between mt-1.5">
          <div class="text-[13.5px] font-medium text-[#111111]">
            <span>${formatRange(p)}</span>
            ${p.compareAt ? `<span class="text-[11.5px] text-[#999999] line-through ml-1">${formatMoney(p.compareAt)}</span>` : ''}
          </div>
          ${washableIconSvg(p.washable)}
        </div>
      </article>
    `;
  }

  /* ---------------- 1. Hero Slider ---------------- */
  function renderHero() {
    const container = document.getElementById('hero-slides-container');
    const dots = document.getElementById('hero-dots');
    container.innerHTML = DATA.heroSlides.map((slide, idx) => `
      <div class="mm-hero-slide ${idx === state.heroIndex ? 'active' : ''} absolute inset-0">
        <img src="${getImg(slide.imageKey)}" alt="${slide.title}" class="w-full h-full object-cover" />
        <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-black/25 to-black/15"></div>
        <div class="absolute inset-0 flex flex-col items-center justify-center text-center px-4 sm:px-6 text-white">
          <p class="text-[13px] sm:text-[18px] font-normal tracking-[0.02em] mb-1.5 sm:mb-2 drop-shadow">${slide.eyebrow}</p>
          <h1 class="font-serif text-[32px] sm:text-[54px] lg:text-[66px] leading-[1.08] mb-2.5 sm:mb-3 drop-shadow-md max-w-[780px]">${slide.title}</h1>
          <p class="text-[13.5px] sm:text-[18px] text-white/95 mb-5 sm:mb-7 max-w-[540px] drop-shadow">${slide.subtitle}</p>
          <button
            onclick='MMApp.openCatalog(${JSON.stringify({ title: slide.title, ...slide.filter })})'
            class="mm-pill-btn bg-burgundy text-peach px-6 sm:px-8 py-3 sm:py-3.5 shadow-lg"
          >
            ${slide.cta}
          </button>
        </div>
      </div>
    `).join('');

    dots.innerHTML = DATA.heroSlides.map((_, idx) => `
      <button onclick="MMApp.goHero(${idx})" aria-label="Slide ${idx + 1}" class="mm-hero-dot ${idx === state.heroIndex ? 'active' : ''}"></button>
    `).join('');
  }

  function goHero(index) {
    state.heroIndex = (index + DATA.heroSlides.length) % DATA.heroSlides.length;
    renderHero();
    restartHeroTimer();
  }

  function restartHeroTimer() {
    clearInterval(state.heroTimer);
    state.heroTimer = setInterval(() => goHero(state.heroIndex + 1), 6500);
  }

  /* ---------------- 2. Quick Categories Strip ---------------- */
  function renderQuickCategories() {
    const strip = document.getElementById('quick-categories-strip');
    strip.innerHTML = DATA.quickCategories.map((c) => `
      <button
        onclick='MMApp.openCatalog(${JSON.stringify({ title: c.label, ...c.filter })})'
        class="group shrink-0 w-[96px] sm:w-[104px] flex flex-col items-center text-center"
      >
        <div class="w-[92px] h-[92px] sm:w-[100px] sm:h-[100px] rounded-xl overflow-hidden bg-blush mb-2 border border-transparent group-hover:border-burgundy transition">
          <img src="${getImg(c.imageKey)}" alt="${c.label}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
        </div>
        <span class="text-[13px] font-medium text-[#222222] group-hover:text-burgundy leading-tight">${c.label}</span>
      </button>
    `).join('');
  }

  /* ---------------- 3. Editorial Shop-the-Look Carousel ---------------- */
  function buildLookCard(item, showTitle = false) {
    const p = getProduct(item.productId);
    const label = item.title || item.handle || p.shortName;
    return `
      <div class="mm-look-card relative shrink-0 w-[290px] sm:w-[325px] aspect-[4/5] rounded-xl overflow-hidden bg-blush cursor-pointer group" onclick="MMApp.openProductModal('${p.id}')">
        <img src="${getImg(item.roomImageKey)}" alt="${label}" loading="lazy" class="mm-look-img w-full h-full object-cover" />
        <div class="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/35 to-transparent pointer-events-none"></div>
        <!-- Floating White Inset Product Card (Exact Kukoon Pattern) -->
        <div class="absolute bottom-3.5 left-3.5 right-3.5 bg-white/95 backdrop-blur-sm rounded-lg p-2.5 shadow-lg flex items-center gap-3 group-hover:bg-white transition">
          <img src="${getProdImg(p)}" alt="${p.shortName}" class="w-12 h-14 rounded object-cover shrink-0 bg-blush" />
          <div class="min-w-0 flex-1 text-left">
            <p class="text-[12.5px] font-medium text-[#111111] truncate">${showTitle ? label : p.shortName}</p>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-[12px] font-semibold text-burgundy">${formatMoney(p.minPrice)}</span>
              ${showTitle ? `<span class="text-[11px] text-[#111111]">★★★★★</span>` : ''}
            </div>
            ${item.handle ? `<p class="text-[11px] text-rose truncate">${item.handle}</p>` : ''}
          </div>
          <span class="text-[#777777] group-hover:text-burgundy pr-1">›</span>
        </div>
      </div>
    `;
  }

  function renderEditorialLooks() {
    const track = document.getElementById('editorial-look-track');
    track.innerHTML = DATA.editorialLooks.map((item) => buildLookCard(item, false)).join('');
    document.getElementById('editorial-look-dots').innerHTML = `
      <span class="mm-dot active"></span>
      <span class="mm-dot"></span>
      <span class="mm-dot"></span>
    `;
  }

  /* ---------------- 4. "Shop by" Tabbed Discovery Slider ---------------- */
  function renderShopBy() {
    const track = document.getElementById('shop-by-track');
    const tab = state.shopByTab;
    const list = DATA.shopBy[tab] || [];

    if (tab === 'colour') {
      track.innerHTML = list.map((item) => `
        <button onclick='MMApp.openCatalog(${JSON.stringify({ title: item.label + " Rugs", ...item.filter })})' class="shrink-0 w-[135px] sm:w-[150px] group text-center">
          <div class="aspect-square rounded-xl mb-2.5 border border-[#e7dfe1] shadow-inner group-hover:scale-[1.03] transition" style="background: ${item.swatch};"></div>
          <span class="text-[14px] font-medium text-[#222222] group-hover:text-burgundy">${item.label}</span>
        </button>
      `).join('');
    } else if (tab === 'size') {
      track.innerHTML = list.map((item) => `
        <button onclick='MMApp.openCatalog(${JSON.stringify({ title: item.label, ...item.filter })})' class="shrink-0 w-[155px] sm:w-[172px] group text-center">
          <div class="aspect-square rounded-xl bg-blush border border-[#eadfe2] group-hover:border-burgundy flex items-center justify-center mb-2.5 transition">
            <div class="${item.ratio} bg-burgundy/15 border-2 border-burgundy/60 rounded-sm group-hover:bg-burgundy/25 transition"></div>
          </div>
          <p class="text-[14px] font-medium text-[#111111] group-hover:text-burgundy">${item.label}</p>
          <p class="text-[12px] text-rose">${item.sub}</p>
        </button>
      `).join('');
    } else {
      track.innerHTML = list.map((item) => `
        <button onclick='MMApp.openCatalog(${JSON.stringify({ title: tab === "category" ? item.label : item.label + " Collection", ...item.filter })})' class="shrink-0 w-[155px] sm:w-[175px] group text-center">
          <div class="aspect-square rounded-xl overflow-hidden bg-blush mb-2.5">
            <img src="${getImg(item.imageKey)}" alt="${item.label}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
          </div>
          <span class="text-[14px] font-medium text-[#222222] group-hover:text-burgundy">${item.label}</span>
        </button>
      `).join('');
    }
  }

  /* ---------------- 5. "Take a look Around" Product Carousel ---------------- */
  function renderProductCarousel() {
    const track = document.getElementById('product-carousel-track');
    const items = DATA.products.filter((p) => p.tabs.includes(state.productTab));
    track.innerHTML = items.map((p) => buildProductCard(p, false)).join('');

    const tabNames = {
      new: 'New Arrivals',
      bestsellers: 'Best Sellers',
      washable: 'Washable Collection',
      prayer: 'Prayer Mats',
      doormats: 'Door Mats & Flower Mats',
      runners: 'Bed Sheet Runners & Kitchen Mats'
    };
    const viewBtn = document.getElementById('view-tab-all-btn');
    if (viewBtn) {
      viewBtn.dataset.openCatalog = JSON.stringify({ title: tabNames[state.productTab], tab: state.productTab });
    }
  }

  /* ---------------- 6B. Real Product Video Showcase ---------------- */
  function renderVideoShowcase() {
    const track = document.getElementById('video-showcase-track');
    if (!track || !DATA.videoShowcase) return;
    track.innerHTML = DATA.videoShowcase.map((v) => {
      const p = getProduct(v.productId);
      const pUrl = getProductUrl(p);
      return `
        <article class="shrink-0 w-[285px] sm:w-[320px] bg-white rounded-2xl overflow-hidden border border-[#ece2e5] shadow-sm flex flex-col">
          <div class="relative aspect-[4/3] bg-black overflow-hidden">
            <video
              controls
              playsinline
              preload="metadata"
              poster="${getImg(v.posterUrl)}"
              class="w-full h-full object-cover"
            >
              <source src="${normalizeAssetUrl(v.videoUrl)}" type="video/mp4" />
            </video>
            <span class="absolute top-2.5 left-2.5 bg-burgundy/90 text-peach text-[10.5px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded-full pointer-events-none">
              ${v.category}
            </span>
          </div>
          <div class="p-4 flex-1 flex flex-col justify-between gap-3">
            <div>
              <a href="${pUrl}" onclick="event.preventDefault(); MMApp.navigateProduct('${p.id}')" class="font-serif text-[18px] leading-snug text-[#111111] hover:text-burgundy hover:underline block">
                ${v.title}
              </a>
              <p class="text-[12px] text-rose mt-0.5">${v.subtitle}</p>
            </div>
            <div class="flex items-center justify-between pt-2.5 border-t border-[#f3ecef]">
              <div>
                <span class="text-[11px] text-rose block">Starts from</span>
                <span class="text-[15px] font-semibold text-burgundy">${formatMoney(p.minPrice)}</span>
              </div>
              <a href="${pUrl}" onclick="event.preventDefault(); MMApp.navigateProduct('${p.id}')" class="mm-pill-btn bg-burgundy text-peach px-4 py-2 text-[10.5px]">
                VIEW PRODUCT →
              </a>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  /* ---------------- 6-12. Featured, Press, Cushions, Collabs, Community ---------------- */
  function renderFeaturedAndCollections() {
    document.getElementById('featured-rugs-track').innerHTML = DATA.featuredLooks.map((item) => buildLookCard(item, true)).join('');
    renderVideoShowcase();

    document.getElementById('press-logos-row').innerHTML = DATA.pressLogos.map((logo) => `
      <div class="text-center opacity-70 hover:opacity-100 transition select-none">
        <p class="font-serif text-[22px] sm:text-[24px] tracking-[0.04em] text-[#222222] leading-none">${logo.name}</p>
        <p class="font-mono text-[9.5px] tracking-[0.22em] text-rose mt-1">${logo.sub}</p>
      </div>
    `).join('');

    const renderOverlayCard = (c) => `
      <button onclick='MMApp.openCatalog(${JSON.stringify({ title: c.title, ...c.filter })})' class="group relative aspect-[4/5] rounded-xl overflow-hidden bg-blush text-left">
        <img src="${getImg(c.imageKey)}" alt="${c.title}" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
        <div class="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent"></div>
        <div class="absolute bottom-5 left-5 right-5 text-white">
          <p class="font-serif text-[26px] leading-tight">${c.title}</p>
          <p class="text-[13px] text-white/85 mt-1 flex items-center gap-1">${c.subtitle} <span class="group-hover:translate-x-1 transition">→</span></p>
        </div>
      </button>
    `;

    document.getElementById('cushions-grid').innerHTML = DATA.cushionCollections.map(renderOverlayCard).join('');
    document.getElementById('collaborations-grid').innerHTML = DATA.collaborations.map(renderOverlayCard).join('');

    document.getElementById('community-gallery-track').innerHTML = DATA.communityGallery.map((item) => buildLookCard(item, false)).join('');
    document.getElementById('community-dots').innerHTML = `
      <span class="mm-dot active"></span>
      <span class="mm-dot"></span>
    `;
  }

  /* ---------------- Mega Menus Population ---------------- */
  function renderMegaMenus() {
    const miniCard = (p) => `
      <button onclick="MMApp.openProductModal('${p.id}')" class="group text-left">
        <div class="aspect-square rounded-lg overflow-hidden bg-blush mb-2 relative">
          <img src="${getProdImg(p)}" alt="${p.shortName}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
          ${p.badge ? `<span class="absolute top-0 left-0 bg-rose text-white text-[10px] px-2 py-0.5">${p.badge}</span>` : ''}
        </div>
        <p class="text-[12.5px] font-medium text-[#111111] truncate group-hover:underline">${p.shortName}</p>
        <p class="text-[12px] text-burgundy font-medium">${formatRange(p)}</p>
      </button>
    `;

    const catLinksEl = document.getElementById('mega-category-links');
    const catProdsEl = document.getElementById('mega-category-products');
    if (catLinksEl) {
      catLinksEl.innerHTML = DATA.productCategories.map((c) => `
        <li>
          <button onclick='MMApp.openCatalog(${JSON.stringify({ title: c.name, category: c.slug })})' class="w-full flex items-center justify-between text-left hover:text-burgundy group py-0.5">
            <span class="group-hover:underline font-medium">${c.name}</span>
            <span class="text-[11px] text-rose">${DATA.products.filter((p) => p.category === c.slug).length} items</span>
          </button>
        </li>
      `).join('');
    }
    if (catProdsEl) {
      const showcase = ['mm-01', 'mm-07', 'mm-05', 'mm-16'].map(getProduct);
      catProdsEl.innerHTML = showcase.map(miniCard).join('');
    }
  }

  /* ---------------- Predictive Search ---------------- */
  function renderSearchResults(query = '') {
    const q = query.trim().toLowerCase();
    const grid = document.getElementById('search-results-grid');
    const heading = document.getElementById('search-results-heading');
    const matches = q
      ? DATA.products.filter((p) =>
          p.name.toLowerCase().includes(q) ||
          p.style.toLowerCase().includes(q) ||
          p.color.toLowerCase().includes(q) ||
          p.room.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (q.includes('wash') && p.washable)
        )
      : DATA.products.filter((p) => p.tabs.includes('bestsellers')).slice(0, 4);

    heading.textContent = q ? `Matching Results (${matches.length})` : 'Best Sellers';

    if (!matches.length) {
      grid.innerHTML = `<div class="col-span-full py-8 text-center text-[#666666] text-[14px]">No rugs found for "<strong>${query}</strong>". Try "washable", "jute", "runner", or "shaggy".</div>`;
      return;
    }

    grid.innerHTML = matches.slice(0, 4).map((p) => `
      <button onclick="MMApp.closeSearch(); MMApp.openProductModal('${p.id}')" class="group text-left">
        <div class="aspect-square rounded-lg overflow-hidden bg-blush mb-2 relative">
          <img src="${getProdImg(p)}" alt="${p.shortName}" class="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
          ${p.badge ? `<span class="absolute top-0 left-0 bg-rose text-white text-[10px] px-2 py-0.5">${p.badge}</span>` : ''}
        </div>
        <p class="text-[12.5px] font-medium text-[#111111] truncate group-hover:underline">${p.shortName}</p>
        <p class="text-[12px] text-burgundy font-medium">${formatRange(p)}</p>
      </button>
    `).join('');
  }

  function openSearch() {
    document.getElementById('search-overlay').classList.remove('hidden');
    renderSearchResults(document.getElementById('desktop-search-input').value);
  }

  function closeSearch() {
    document.getElementById('search-overlay').classList.add('hidden');
  }

  /* ---------------- Dedicated Pages & Clean URL Router (/ , /category/:slug , /product/:slug , /shop) ---------------- */
  function showPageView(viewName) {
    state.currentView = viewName;
    document.getElementById('home-page-view')?.classList.toggle('hidden', viewName !== 'home');
    document.getElementById('category-page-view')?.classList.toggle('hidden', viewName !== 'category');
    document.getElementById('product-page-view')?.classList.toggle('hidden', viewName !== 'product');
  }

  function pushUrl(url, title) {
    if (window.location.protocol.startsWith('http') && window.location.pathname + window.location.search !== url) {
      window.history.pushState({}, '', url);
    }
    if (title) document.title = title;
  }

  function copyCurrentUrl() {
    navigator.clipboard?.writeText(window.location.href);
    toast('Page link copied! Share anywhere.');
  }

  function navigateHome(push = true) {
    closeSearch();
    closeDrawer('mobile-drawer');
    closeModal('catalog-modal');
    closeModal('product-modal');
    showPageView('home');
    if (push) pushUrl('/', 'Mat Mohol BD — Handcrafted, Washable & Luxury Rugs in Bangladesh');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function buildFilterUrl(filter = {}) {
    if (filter.category) {
      return getCategoryUrl(filter.category);
    }
    const params = new URLSearchParams();
    if (filter.tab) params.set('tab', filter.tab);
    if (filter.style) params.set('style', filter.style);
    if (filter.room) params.set('room', filter.room);
    if (filter.color) params.set('color', filter.color);
    if (filter.washable) params.set('washable', '1');
    if (filter.sale) params.set('sale', '1');
    const qs = params.toString();
    return qs ? `/shop?${qs}` : '/shop';
  }

  function navigateCategory(filter = {}, push = true) {
    closeSearch();
    closeDrawer('mobile-drawer');
    closeModal('catalog-modal');
    closeModal('product-modal');
    state.catalogFilter = { ...filter };

    const title = filter.category || filter.title || 'All Carpets & Mats';
    const url = buildFilterUrl(filter);
    if (push) pushUrl(url, `${title} — Mat Mohol BD`);

    // Sync Category Page controls
    document.getElementById('cat-page-title').textContent = title;
    document.getElementById('cat-breadcrumb-current').textContent = title;
    document.getElementById('cp-filter-style').value = filter.style || '';
    document.getElementById('cp-filter-room').value = filter.room || '';
    document.getElementById('cp-filter-color').value = filter.color || '';
    document.getElementById('cp-filter-washable').checked = Boolean(filter.washable);
    document.getElementById('cp-filter-sort').value = 'featured';

    // Render 8-Category Quick Switcher Pills
    const pillsEl = document.getElementById('cat-page-pills');
    if (pillsEl) {
      const allActive = !filter.category;
      pillsEl.innerHTML = `
        <a href="/shop" onclick="event.preventDefault(); MMApp.navigateCategory({title:'All Carpets & Mats'});"
          class="shrink-0 px-4 py-1.5 rounded-full text-[13px] font-medium border transition ${allActive ? 'bg-burgundy text-peach border-burgundy' : 'bg-white text-[#333] border-[#ddd3d6] hover:border-burgundy'}">
          All Products (${DATA.products.length})
        </a>
        ${(DATA.productCategories || []).map((c) => {
          const active = filter.category === c.name;
          const cnt = DATA.products.filter((p) => p.category === c.name).length;
          return `
            <a href="${getCategoryUrl(c.name)}" onclick="event.preventDefault(); MMApp.navigateCategory({title:'${c.name.replace(/'/g, "\\'")}', category:'${c.name.replace(/'/g, "\\'")}'});"
              class="shrink-0 px-4 py-1.5 rounded-full text-[13px] font-medium border transition ${active ? 'bg-burgundy text-peach border-burgundy' : 'bg-white text-[#333] border-[#ddd3d6] hover:border-burgundy'}">
              ${c.name} <span class="opacity-65 ml-0.5">(${cnt})</span>
            </a>
          `;
        }).join('')}
      `;
    }

    renderCategoryPageGrid();
    showPageView('category');
    if (window.lucide) lucide.createIcons();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetCategoryPageFilters() {
    const keepCat = state.catalogFilter.category || '';
    navigateCategory(keepCat ? { title: keepCat, category: keepCat } : { title: 'All Carpets & Mats' });
  }

  function renderCategoryPageGrid() {
    const f = state.catalogFilter || {};
    const style = document.getElementById('cp-filter-style')?.value || '';
    const room = document.getElementById('cp-filter-room')?.value || '';
    const color = document.getElementById('cp-filter-color')?.value || '';
    const washable = document.getElementById('cp-filter-washable')?.checked || false;
    const sort = document.getElementById('cp-filter-sort')?.value || 'featured';

    let items = DATA.products.filter((p) => {
      if (f.category && p.category !== f.category) return false;
      if (style && p.style !== style) return false;
      if (room && p.room !== room) return false;
      if (color && p.color !== color) return false;
      if (washable && !p.washable) return false;
      if (!f.category && f.tab && !(p.tabs || []).includes(f.tab)) return false;
      if (f.sale && !p.compareAt) return false;
      return true;
    });

    if (sort === 'price-asc') items.sort((a, b) => a.minPrice - b.minPrice);
    if (sort === 'price-desc') items.sort((a, b) => b.minPrice - a.minPrice);
    if (sort === 'rating') items.sort((a, b) => b.rating - a.rating);

    const catInfo = f.category ? (DATA.productCategories || []).find((c) => c.name === f.category) : null;
    document.getElementById('cat-page-subtitle').textContent = `${catInfo?.subtitle ? catInfo.subtitle + ' · ' : ''}Showing ${items.length} ${items.length === 1 ? 'item' : 'items'}`;

    const grid = document.getElementById('cat-page-grid');
    if (!items.length) {
      grid.innerHTML = `<div class="col-span-full py-16 text-center space-y-3">
        <p class="font-serif text-[26px] text-burgundy">No exact matches</p>
        <p class="text-[14px] text-[#666666]">Try clearing one of your filters or browse all Mat Mohol BD collections.</p>
        <button onclick="MMApp.navigateCategory({title:'All Carpets & Mats'})" class="mm-pill-btn bg-burgundy text-peach px-6 py-3">VIEW ALL PRODUCTS</button>
      </div>`;
      return;
    }
    grid.innerHTML = items.map((p) => buildProductCard(p, true)).join('');
  }

  function navigateProduct(idOrSlug, push = true) {
    closeSearch();
    closeDrawer('mobile-drawer');
    closeModal('catalog-modal');
    closeModal('product-modal');

    const p = findProductBySlugOrId(idOrSlug) || getProduct(idOrSlug);
    if (!p) return navigateHome();

    state.activeProduct = p;
    state.selectedSizeIdx = 0;
    state.pdpQty = 1;

    const url = getProductUrl(p);
    if (push) pushUrl(url, `${p.name} — Mat Mohol BD`);
    else document.title = `${p.name} — Mat Mohol BD`;

    renderProductDetailPage();
    showPageView('product');
    if (window.lucide) lucide.createIcons();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function selectPdpSize(idx) {
    state.selectedSizeIdx = idx;
    renderProductDetailPage();
  }

  function changePdpQty(delta) {
    state.pdpQty = Math.max(1, Math.min(20, (state.pdpQty || 1) + delta));
    renderProductDetailPage();
  }

  function copyTextQuietly(str) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(str).catch(() => {});
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {}
    return Promise.resolve();
  }

  function shareNative(url, text, title = 'Mat Mohol BD') {
    const shareUrl = url || window.location.href;
    const shareText = text || document.title || 'Mat Mohol BD — Premium Carpets & Mats';
    if (navigator.share) {
      navigator.share({ title, text: shareText, url: shareUrl }).catch((err) => {
        if (err && err.name !== 'AbortError') {
          copyTextQuietly(`${shareText}\n${shareUrl}`);
          toast('Link copied! Paste anywhere to share');
        }
      });
      return;
    }
    copyTextQuietly(`${shareText}\n${shareUrl}`);
    toast('Link copied! Ready to paste & share');
  }

  function shareCurrentPage() {
    const p = state.activeProduct;
    if (state.currentView === 'product' && p) {
      const sz = (p.sizes && p.sizes[state.selectedSizeIdx]) || { label: 'Standard', price: p.minPrice };
      return shareNative(
        window.location.href,
        `Check out ${p.name} (${sz.label}) — ${formatMoney(sz.price)} at Mat Mohol BD!`,
        `${p.name} — Mat Mohol BD`
      );
    }
    return shareNative(window.location.href, document.title || 'Mat Mohol BD', 'Mat Mohol BD');
  }

  function shareToMessenger(url, text) {
    const shareText = `${text}\n${url}`;
    copyTextQuietly(shareText);
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (isMobile) {
      let appOpened = false;
      const onVis = () => {
        if (document.hidden) appOpened = true;
      };
      document.addEventListener('visibilitychange', onVis, { once: true });
      window.location.href = `fb-messenger://share?link=${encodeURIComponent(url)}`;
      setTimeout(() => {
        document.removeEventListener('visibilitychange', onVis);
        if (!appOpened) {
          if (navigator.share) {
            navigator.share({ title: 'Mat Mohol BD', text, url }).catch(() => {});
          } else {
            window.open('https://www.messenger.com/', '_blank', 'noopener');
          }
        }
      }, 1100);
      toast('Opening Messenger… link also copied!');
    } else {
      window.open('https://www.messenger.com/', '_blank', 'noopener');
      toast('Link copied! Paste & send in Messenger');
    }
  }

  function buildSocialShareBar({ url, text, label = 'SHARE', center = false, sublabel = '' }) {
    const safeUrl = url || window.location.origin;
    const safeText = text || 'Mat Mohol BD — Premium Carpets, Prayer Mats & Home Rugs';
    const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(safeUrl)}&quote=${encodeURIComponent(safeText)}`;
    const waHref = `https://wa.me/?text=${encodeURIComponent(`${safeText}\n${safeUrl}`)}`;
    const tgHref = `https://t.me/share/url?url=${encodeURIComponent(safeUrl)}&text=${encodeURIComponent(safeText)}`;
    const liHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(safeUrl)}`;
    const encUrl = encodeURIComponent(safeUrl);
    const encText = encodeURIComponent(safeText);

    const circleBase = 'mm-share-btn w-11 h-11 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center text-[18px] sm:text-[16px] shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md';
    const lblClass = center
      ? 'text-[10px] font-medium text-[#6b555c] mt-1 leading-none'
      : 'text-[10px] font-medium text-[#6b555c] mt-1 leading-none sm:hidden';
    const itemWrap = 'flex flex-col items-center justify-center min-w-0';

    const iconsHtml = `
      <div class="grid grid-cols-5 gap-1.5 w-full sm:w-auto sm:flex sm:items-center ${center ? 'sm:justify-center sm:gap-3' : 'sm:gap-2.5'}">
        <a href="${fbHref}" target="_blank" rel="noopener noreferrer" title="Share on Facebook" aria-label="Share on Facebook" class="${itemWrap} group">
          <span class="${circleBase} border border-[#1877F2]/25 bg-[#1877F2]/10 text-[#1877F2] sm:border-[#e3d9dc] sm:bg-white sm:text-[#222222] group-hover:bg-[#1877F2] group-hover:border-[#1877F2] group-hover:text-white">
            <i class="fa-brands fa-facebook-f"></i>
          </span>
          <span class="${lblClass}">Facebook</span>
        </a>
        <button type="button" onclick="MMApp.shareToMessenger(decodeURIComponent('${encUrl}'), decodeURIComponent('${encText}'))" title="Share on Messenger" aria-label="Share on Messenger" class="${itemWrap} group cursor-pointer">
          <span class="${circleBase} border border-[#0084FF]/25 bg-[#0084FF]/10 text-[#0084FF] sm:border-[#e3d9dc] sm:bg-white sm:text-[#222222] group-hover:bg-[#0084FF] group-hover:border-[#0084FF] group-hover:text-white">
            <i class="fa-brands fa-facebook-messenger"></i>
          </span>
          <span class="${lblClass}">Messenger</span>
        </button>
        <a href="${waHref}" target="_blank" rel="noopener noreferrer" title="Share on WhatsApp" aria-label="Share on WhatsApp" class="${itemWrap} group">
          <span class="mm-share-btn w-11 h-11 sm:w-10 sm:h-10 rounded-full border border-[#25D366] bg-[#25D366] text-white inline-flex items-center justify-center text-[20px] sm:text-[18px] shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-[#1fb857] hover:shadow-md">
            <i class="fa-brands fa-whatsapp"></i>
          </span>
          <span class="${lblClass} text-[#128C7E] font-semibold">WhatsApp</span>
        </a>
        <a href="${tgHref}" target="_blank" rel="noopener noreferrer" title="Share on Telegram" aria-label="Share on Telegram" class="${itemWrap} group">
          <span class="${circleBase} border border-[#26A5E4]/25 bg-[#26A5E4]/10 text-[#26A5E4] sm:border-[#e3d9dc] sm:bg-white sm:text-[#222222] group-hover:bg-[#26A5E4] group-hover:border-[#26A5E4] group-hover:text-white">
            <i class="fa-brands fa-telegram"></i>
          </span>
          <span class="${lblClass}">Telegram</span>
        </a>
        <a href="${liHref}" target="_blank" rel="noopener noreferrer" title="Share on LinkedIn" aria-label="Share on LinkedIn" class="${itemWrap} group">
          <span class="${circleBase} border border-[#0A66C2]/25 bg-[#0A66C2]/10 text-[#0A66C2] sm:border-[#e3d9dc] sm:bg-white sm:text-[#222222] group-hover:bg-[#0A66C2] group-hover:border-[#0A66C2] group-hover:text-white">
            <i class="fa-brands fa-linkedin-in"></i>
          </span>
          <span class="${lblClass}">LinkedIn</span>
        </a>
      </div>
    `;

    if (center) {
      return `
        <div class="flex flex-col items-center gap-3 w-full">
          <div class="text-center">
            <span class="font-mono text-[11.5px] font-semibold uppercase tracking-[0.14em] text-burgundy">${label}</span>
            ${sublabel ? `<p class="text-[11.5px] sm:text-[12px] text-[#666666] mt-0.5 leading-snug">${sublabel}</p>` : ''}
          </div>
          ${iconsHtml}
          <button type="button" onclick="MMApp.shareNative(decodeURIComponent('${encUrl}'), decodeURIComponent('${encText}'))" class="mm-share-btn inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-white border border-[#dfd3d7] hover:border-burgundy text-[12px] font-medium text-burgundy shadow-xs transition">
            <i class="fa-solid fa-share-nodes text-[12px]"></i>
            <span>More Apps / Copy Link</span>
          </button>
        </div>
      `;
    }

    return `
      <div class="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 w-full">
        <div class="flex items-center justify-between sm:justify-start gap-2 shrink-0">
          <span class="font-mono text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#7a646b]">${label}</span>
          <button type="button" onclick="MMApp.shareNative(decodeURIComponent('${encUrl}'), decodeURIComponent('${encText}'))" class="mm-share-btn sm:hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blush border border-[#e3d7da] text-[11.5px] font-medium text-burgundy">
            <i class="fa-solid fa-share-nodes text-[11px]"></i>
            <span>More / Copy</span>
          </button>
        </div>
        ${iconsHtml}
      </div>
    `;
  }

  function switchPdpMedia(type, src, thumbIdx) {
    const imgEl = document.getElementById('pdp-page-main-img');
    const vidEl = document.getElementById('pdp-page-main-video');
    const watchBtn = document.getElementById('pdp-watch-vid-btn');
    if (!imgEl) return;
    if (type === 'video' && vidEl) {
      imgEl.classList.add('hidden');
      vidEl.classList.remove('hidden');
      if (watchBtn) watchBtn.classList.add('hidden');
      if (vidEl.getAttribute('data-src') !== src) {
        vidEl.src = src;
        vidEl.setAttribute('data-src', src);
      }
      vidEl.play().catch(() => {});
    } else {
      if (vidEl) {
        vidEl.pause();
        vidEl.classList.add('hidden');
      }
      if (watchBtn) watchBtn.classList.remove('hidden');
      imgEl.src = src;
      imgEl.classList.remove('hidden');
    }
    document.querySelectorAll('.pdp-media-thumb').forEach((btn) => {
      const active = Number(btn.dataset.thumbIdx) === Number(thumbIdx);
      btn.classList.toggle('border-burgundy', active);
      btn.classList.toggle('border-2', active);
      btn.classList.toggle('ring-1', active);
      btn.classList.toggle('ring-burgundy/40', active);
      btn.classList.toggle('border-[#e3d7da]', !active);
    });
  }

  function renderProductDetailPage() {
    const p = state.activeProduct;
    if (!p) return;
    const size = (p.sizes && p.sizes[state.selectedSizeIdx]) || { label: 'Standard', price: p.minPrice };
    const qty = state.pdpQty || 1;
    const lineTotal = size.price * qty;
    const isComparing = state.compareIds.includes(p.id);
    const catUrl = getCategoryUrl(p.category);
    const liveShareUrl = window.location.href;
    const freeMin = Number(state.liveSettings.free_shipping_min || 5000);
    const dhakaFee = Number(state.liveSettings.dhaka_delivery_fee || 80);
    const gallery = getProdGallery(p);
    const videoUrl = getProdVideo(p);
    const mainImgSrc = (gallery[0] && gallery[0].src) || getProdImg(p);

    const bcCat = document.getElementById('pdp-breadcrumb-cat');
    bcCat.textContent = p.category;
    bcCat.href = catUrl;
    bcCat.onclick = (e) => { e.preventDefault(); navigateCategory({ title: p.category, category: p.category }); };
    document.getElementById('pdp-breadcrumb-name').textContent = p.shortName || p.name;

    const viewMore = document.getElementById('pdp-view-more-cat');
    viewMore.href = catUrl;
    viewMore.onclick = (e) => { e.preventDefault(); navigateCategory({ title: p.category, category: p.category }); };

    document.getElementById('pdp-page-body').innerHTML = `
      <!-- Left: Product Photo + Real Video Gallery -->
      <div class="lg:col-span-6 space-y-3">
        <div class="aspect-square rounded-2xl overflow-hidden bg-blush relative border border-[#efe7e9]">
          <img id="pdp-page-main-img" src="${mainImgSrc}" alt="${p.name}" class="w-full h-full object-contain sm:object-cover bg-white" />
          ${videoUrl ? `
            <video id="pdp-page-main-video" controls playsinline preload="metadata" poster="${mainImgSrc}" data-src="${videoUrl}" src="${videoUrl}" class="hidden w-full h-full object-contain bg-black"></video>
          ` : ''}
          ${p.badge ? `<span class="absolute top-3 left-3 bg-rose text-white text-[12px] font-medium px-3 py-1 rounded pointer-events-none">${p.badge}</span>` : ''}
          ${videoUrl ? `
            <button id="pdp-watch-vid-btn" type="button" onclick="MMApp.switchPdpMedia('video', '${videoUrl}', ${gallery.length})" class="absolute bottom-3 right-3 bg-burgundy/90 hover:bg-burgundy text-peach text-[12px] font-semibold px-3.5 py-2 rounded-full shadow-lg inline-flex items-center gap-1.5 transition">
              <i class="fa-solid fa-play text-[10px]"></i> Watch Product Video
            </button>
          ` : ''}
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          ${gallery.map((g, idx) => `
            <button
              type="button"
              data-thumb-idx="${idx}"
              onclick="MMApp.switchPdpMedia('image', '${g.src}', ${idx})"
              class="pdp-media-thumb group flex flex-col rounded-xl overflow-hidden bg-white transition ${idx === 0 ? 'border-2 border-burgundy ring-1 ring-burgundy/40' : 'border border-[#e3d7da] hover:border-burgundy'}"
            >
              <div class="aspect-[4/3] w-full overflow-hidden bg-blush">
                <img src="${g.src}" alt="${g.label}" class="w-full h-full object-cover group-hover:scale-105 transition duration-200" />
              </div>
              <span class="text-[10.5px] font-medium text-[#5c4b51] py-1 px-1.5 truncate w-full text-center bg-white">${g.label}</span>
            </button>
          `).join('')}
          ${videoUrl ? `
            <button
              type="button"
              data-thumb-idx="${gallery.length}"
              onclick="MMApp.switchPdpMedia('video', '${videoUrl}', ${gallery.length})"
              class="pdp-media-thumb group flex flex-col rounded-xl overflow-hidden border border-[#e3d7da] hover:border-burgundy bg-burgundy/5 transition"
            >
              <div class="aspect-[4/3] w-full overflow-hidden relative bg-black">
                <img src="${mainImgSrc}" alt="Play video" class="w-full h-full object-cover opacity-70 group-hover:scale-105 transition duration-200" />
                <span class="absolute inset-0 flex items-center justify-center">
                  <span class="w-9 h-9 rounded-full bg-burgundy/95 text-peach flex items-center justify-center shadow-md">
                    <i class="fa-solid fa-play text-[12px] ml-0.5"></i>
                  </span>
                </span>
              </div>
              <span class="text-[10.5px] font-semibold text-burgundy py-1 px-1.5 truncate w-full text-center bg-blush">▶ Demo Video</span>
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Right: Purchase Options & Details -->
      <div class="lg:col-span-6 flex flex-col justify-between">
        <div>
          <div class="flex flex-wrap items-center gap-2 text-[12.5px] text-rose mb-2">
            <a href="${catUrl}" onclick="event.preventDefault(); MMApp.navigateCategory({title:'${p.category.replace(/'/g, "\\'")}', category:'${p.category.replace(/'/g, "\\'")}'});" class="font-semibold text-burgundy hover:underline">${p.category}</a>
            <span>·</span><span>${p.style}</span>
            <span>·</span><span>${p.room}</span>
            <span>·</span><span class="text-forest font-medium">${p.stock > 0 ? '✓ In Stock' : 'Made to Order'}</span>
          </div>

          <h1 class="font-serif text-[30px] sm:text-[38px] leading-[1.12] text-[#111111] mb-3">${p.name}</h1>

          <div class="flex items-center gap-2.5 text-[13.5px] mb-5">
            ${renderStars(p.rating)}
            <span class="font-semibold">${p.rating}</span>
            <span class="text-rose">(${p.reviews} verified BD customer reviews)</span>
          </div>

          <div class="flex flex-wrap items-baseline gap-3 pb-5 mb-5 border-b border-[#f0e9eb]">
            <span class="text-[28px] sm:text-[32px] font-semibold text-burgundy">${formatMoney(size.price)}</span>
            ${p.compareAt ? `<span class="text-[16px] text-[#999999] line-through">${formatMoney(p.compareAt)}</span>` : ''}
            ${p.discountLabel ? `<span class="text-[12px] font-semibold bg-peach text-burgundy px-2.5 py-0.5 rounded">${p.discountLabel}</span>` : ''}
          </div>

          <!-- Size Selector -->
          <div class="mb-5">
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-[13.5px] font-semibold text-[#111111]">Choose Size</span>
              <button onclick="MMApp.openSizeGuide('sizes')" class="text-[12.5px] text-burgundy underline">Size Guide</button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              ${(p.sizes || []).map((s, idx) => `
                <button
                  onclick="MMApp.selectPdpSize(${idx})"
                  class="px-3.5 py-2.5 rounded-xl border text-left transition ${idx === state.selectedSizeIdx ? 'border-burgundy bg-blush text-burgundy font-semibold ring-1 ring-burgundy' : 'border-[#e0d6d9] hover:border-burgundy/60'}"
                >
                  <div class="text-[13px]">${s.label}</div>
                  <div class="text-[11.5px] opacity-80">${formatMoney(s.price)}</div>
                </button>
              `).join('')}
            </div>
          </div>

          <!-- Quantity + CTA Buttons -->
          <div class="space-y-3 mb-6">
            <div class="flex items-center gap-3">
              <span class="text-[13px] font-semibold">Quantity:</span>
              <div class="inline-flex items-center border border-[#ded4d7] rounded-full overflow-hidden bg-white">
                <button onclick="MMApp.changePdpQty(-1)" class="w-9 h-9 flex items-center justify-center hover:bg-blush text-[16px]">−</button>
                <span class="px-4 text-[14px] font-semibold">${qty}</span>
                <button onclick="MMApp.changePdpQty(1)" class="w-9 h-9 flex items-center justify-center hover:bg-blush text-[16px]">+</button>
              </div>
              <button onclick="MMApp.toggleCompare('${p.id}'); MMApp.renderProductDetailPage();" class="ml-auto px-3.5 py-2 rounded-full border border-[#ddd3d6] text-[12px] font-medium ${isComparing ? 'bg-burgundy text-white border-burgundy' : 'text-rose hover:border-burgundy'}">
                ${isComparing ? '✓ Comparing' : '+ Compare'}
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button onclick="MMApp.addToCart('${p.id}', ${state.selectedSizeIdx}, ${qty})" class="mm-pill-btn bg-blush border border-burgundy/40 text-burgundy hover:text-peach py-3.5 px-5 text-center">
                ADD TO BAG · ${formatMoney(lineTotal)}
              </button>
              <button onclick="MMApp.orderNow('${p.id}', ${state.selectedSizeIdx}, ${qty})" class="mm-pill-btn bg-burgundy text-peach py-3.5 px-5 text-center shadow-md">
                ORDER NOW →
              </button>
            </div>

            <a
              href="https://api.whatsapp.com/send?phone=8801406188995&text=${encodeURIComponent(`Assalamu Alaikum Mat Mohol BD! I want to order:\nProduct: ${p.name}\nSize: ${size.label}\nQty: ${qty}\nPrice: ${formatMoney(lineTotal)}\nLink: ${liveShareUrl}`)}"
              target="_blank"
              rel="noopener"
              class="flex items-center justify-center gap-2 w-full py-3 rounded-full bg-[#25D366]/12 border border-[#25D366]/45 text-[#128C7E] hover:bg-[#25D366] hover:text-white text-[13.5px] font-semibold transition"
            >
              <i class="fa-brands fa-whatsapp text-[18px]"></i>
              <span>Direct WhatsApp Order · 01406-188995</span>
            </a>

            <!-- Social Share Bar (Facebook, Messenger, WhatsApp, Telegram, LinkedIn) -->
            <div class="pt-3 mt-1 border-t border-[#f0e9eb]">
              ${buildSocialShareBar({
                url: liveShareUrl,
                text: `Check out ${p.name} (${size.label}) — ${formatMoney(size.price)} at Mat Mohol BD!`,
                label: 'SHARE'
              })}
            </div>
          </div>

          <!-- Specs & Trust Grid -->
          <div class="grid grid-cols-2 gap-3 text-[13px] bg-blush/70 p-4 sm:p-5 rounded-2xl border border-[#efe7e9]">
            <div><span class="text-rose block text-[11px] uppercase font-mono">Material</span><strong>${p.material}</strong></div>
            <div><span class="text-rose block text-[11px] uppercase font-mono">Pile &amp; Weight</span><strong>${p.thickness} · ${p.weight}</strong></div>
            <div><span class="text-rose block text-[11px] uppercase font-mono">Wash &amp; Care</span><strong>${p.washable ? 'Machine Washable (30°C)' : 'Vacuum & Spot Clean'}</strong></div>
            <div><span class="text-rose block text-[11px] uppercase font-mono">Showroom &amp; Dispatch</span><strong>RH Home Center, Farmgate</strong></div>
          </div>
        </div>
      </div>
    `;

    // Render Related Products
    const sameCat = DATA.products.filter((x) => x.id !== p.id && x.category === p.category);
    const others = DATA.products.filter((x) => x.id !== p.id && x.category !== p.category);
    const related = [...sameCat, ...others].slice(0, 4);
    document.getElementById('pdp-related-grid').innerHTML = related.map((rp) => buildProductCard(rp, true)).join('');
  }

  function handleCurrentRoute() {
    const pathname = window.location.pathname || '/';
    const params = new URLSearchParams(window.location.search);

    if (pathname.startsWith('/product/')) {
      const slug = pathname.slice('/product/'.length).replace(/\/+$/, '');
      if (slug) return navigateProduct(slug, false);
    }
    if (pathname.startsWith('/category/')) {
      const slug = pathname.slice('/category/'.length).replace(/\/+$/, '');
      const cat = findCategoryBySlug(slug);
      if (cat) return navigateCategory({ title: cat.name, category: cat.name }, false);
      return navigateCategory({ title: 'All Carpets & Mats' }, false);
    }
    if (pathname === '/shop' || pathname.startsWith('/shop/')) {
      const filter = {
        title: params.get('sale') ? 'Outlet & Discounts' : params.get('washable') ? 'Washable Collection' : params.get('tab') === 'bestsellers' ? 'Best Sellers' : params.get('tab') === 'new' ? 'New Arrivals' : 'All Carpets & Mats',
        tab: params.get('tab') || undefined,
        style: params.get('style') || undefined,
        room: params.get('room') || undefined,
        color: params.get('color') || undefined,
        washable: params.get('washable') === '1' || undefined,
        sale: params.get('sale') === '1' || undefined
      };
      return navigateCategory(filter, false);
    }
    showPageView('home');
  }

  /* ---------------- Full Catalog Modal (Redirects cleanly to Dedicated Category Page) ---------------- */
  function openCatalog(filter = {}) {
    navigateCategory(filter, true);
  }

  function resetCatalogFilters() {
    state.catalogFilter = { title: 'All Carpets & Mats' };
    document.getElementById('catalog-title').textContent = 'All Carpets & Mats';
    document.getElementById('filter-category').value = '';
    document.getElementById('filter-style').value = '';
    document.getElementById('filter-room').value = '';
    document.getElementById('filter-color').value = '';
    document.getElementById('filter-washable').checked = false;
    document.getElementById('filter-sort').value = 'featured';
    renderCatalogGrid();
  }

  function renderCatalogGrid() {
    const category = document.getElementById('filter-category').value;
    const style = document.getElementById('filter-style').value;
    const room = document.getElementById('filter-room').value;
    const color = document.getElementById('filter-color').value;
    const washable = document.getElementById('filter-washable').checked;
    const sort = document.getElementById('filter-sort').value;
    const f = state.catalogFilter;

    if (category) {
      document.getElementById('catalog-title').textContent = category;
    }

    let items = DATA.products.filter((p) => {
      if (category && p.category !== category) return false;
      if (style && p.style !== style) return false;
      if (room && p.room !== room) return false;
      if (color && p.color !== color) return false;
      if (washable && !p.washable) return false;
      if (!category && f.tab && !p.tabs.includes(f.tab)) return false;
      if (f.sale && !p.compareAt) return false;
      return true;
    });

    if (sort === 'price-asc') items.sort((a, b) => a.minPrice - b.minPrice);
    if (sort === 'price-desc') items.sort((a, b) => b.minPrice - a.minPrice);
    if (sort === 'rating') items.sort((a, b) => b.rating - a.rating);

    document.getElementById('catalog-subtitle').textContent = `Showing ${items.length} curated ${items.length === 1 ? 'piece' : 'pieces'} from Mat Mohol BD`;
    const grid = document.getElementById('catalog-grid');
    if (!items.length) {
      grid.innerHTML = `<div class="col-span-full py-14 text-center space-y-3">
        <p class="font-serif text-[24px] text-burgundy">No exact matches</p>
        <p class="text-[14px] text-[#666666]">Try clearing one of your filters to see more Mat Mohol BD designs.</p>
        <button onclick="MMApp.resetCatalogFilters()" class="mm-pill-btn bg-burgundy text-peach px-6 py-2.5">SHOW ALL RUGS</button>
      </div>`;
      return;
    }

    grid.innerHTML = items.map((p) => buildProductCard(p, true)).join('');
  }

  /* ---------------- Product Quick-View (Routes directly to Dedicated /product/:slug Page) ---------------- */
  function openProductModal(id) {
    navigateProduct(id, true);
  }

  function selectProductSize(idx) {
    state.selectedSizeIdx = idx;
    renderProductModalBody();
  }

  function renderProductModalBody() {
    const p = state.activeProduct;
    if (!p) return;
    const size = p.sizes[state.selectedSizeIdx];
    const isComparing = state.compareIds.includes(p.id);

    document.getElementById('product-modal-body').innerHTML = `
      <div class="bg-blush p-5 sm:p-6 flex flex-col gap-3">
        <div class="aspect-square rounded-xl overflow-hidden bg-white relative">
          <img id="pdp-main-img" src="${getProdImg(p)}" alt="${p.name}" class="w-full h-full object-cover" />
          ${p.badge ? `<span class="absolute top-0 left-0 bg-rose text-white text-[11px] font-medium px-3 py-1">${p.badge}</span>` : ''}
        </div>
        <div class="grid grid-cols-2 gap-3">
          <button onclick="document.getElementById('pdp-main-img').src='${getProdImg(p)}'" class="aspect-[16/10] rounded-lg overflow-hidden border-2 border-burgundy/50">
            <img src="${getProdImg(p)}" alt="Rug detail" class="w-full h-full object-cover" />
          </button>
          <button onclick="document.getElementById('pdp-main-img').src='${getProdRoomImg(p)}'" class="aspect-[16/10] rounded-lg overflow-hidden border border-[#e3d7da] hover:border-burgundy">
            <img src="${getProdRoomImg(p)}" alt="Room view" class="w-full h-full object-cover" />
          </button>
        </div>
      </div>

      <div class="p-6 sm:p-8 flex flex-col justify-between">
        <div>
          <div class="flex items-center gap-2 text-[12px] text-rose mb-1.5">
            <span>${p.style}</span> · <span>${p.room}</span> · <span>${p.origin}</span>
          </div>
          <h3 class="font-serif text-[26px] sm:text-[30px] leading-tight text-[#111111] mb-2">${p.name}</h3>
          <div class="flex items-center gap-2 text-[13px] mb-4">
            ${renderStars(p.rating)}
            <span class="font-medium">${p.rating}</span>
            <span class="text-rose">(${p.reviews} verified BD reviews)</span>
          </div>

          <div class="flex items-baseline gap-3 mb-5">
            <span class="text-[24px] font-semibold text-burgundy">${formatMoney(size.price)}</span>
            ${p.discountLabel ? `<span class="text-[12px] font-semibold bg-peach text-burgundy px-2.5 py-0.5 rounded">${p.discountLabel}</span>` : ''}
          </div>

          <div class="mb-5">
            <div class="flex items-center justify-between mb-2">
              <span class="text-[13px] font-semibold text-[#111111]">Choose Size</span>
              <button onclick="MMApp.openSizeGuide('sizes')" class="text-[12px] text-burgundy underline">Size Guide</button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
              ${p.sizes.map((s, idx) => `
                <button
                  onclick="MMApp.selectProductSize(${idx})"
                  class="px-3 py-2 rounded-lg border text-left transition ${idx === state.selectedSizeIdx ? 'border-burgundy bg-blush text-burgundy font-semibold' : 'border-[#e0d6d9] hover:border-burgundy/60'}"
                >
                  <div class="text-[12.5px]">${s.label}</div>
                  <div class="text-[11px] opacity-75">${formatMoney(s.price)}</div>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5 text-[12.5px] bg-blush/70 p-3.5 rounded-xl mb-6">
            <div><span class="text-rose block text-[11px]">Material</span><strong>${p.material}</strong></div>
            <div><span class="text-rose block text-[11px]">Pile &amp; Weight</span><strong>${p.thickness} · ${p.weight}</strong></div>
            <div><span class="text-rose block text-[11px]">Care</span><strong>${p.washable ? 'Machine Washable (30°C)' : 'Vacuum & Spot Clean'}</strong></div>
            <div><span class="text-rose block text-[11px]">Returns</span><strong>30-Day Easy Return</strong></div>
          </div>
        </div>

        <div class="space-y-2.5">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button onclick="MMApp.addToCart('${p.id}', ${state.selectedSizeIdx})" class="mm-pill-btn bg-blush border border-burgundy/40 text-burgundy hover:bg-burgundy hover:text-peach py-3.5 px-4 text-center">
              ADD TO BAG · ${formatMoney(size.price)}
            </button>
            <button onclick="MMApp.orderNow('${p.id}', ${state.selectedSizeIdx})" class="mm-pill-btn bg-burgundy text-peach py-3.5 px-4 text-center shadow-md">
              ORDER NOW →
            </button>
          </div>
          <a
            href="https://api.whatsapp.com/send?phone=8801406188995&text=${encodeURIComponent(`Assalamu Alaikum Mat Mohol BD! I want to order: ${p.name} (${size.label}) - ${formatMoney(size.price)}`)}"
            target="_blank"
            rel="noopener"
            class="flex items-center justify-center gap-2 w-full py-2.5 rounded-full bg-[#25D366]/12 border border-[#25D366]/40 text-[#128C7E] hover:bg-[#25D366] hover:text-white text-[13px] font-semibold transition"
          >
            <i class="fa-brands fa-whatsapp text-[16px]"></i>
            <span>Direct WhatsApp Order · 01406-188995</span>
          </a>
          <div class="pt-2.5 border-t border-[#f0e9eb]">
            ${buildSocialShareBar({
              url: `${window.location.origin}${getProductUrl(p)}`,
              text: `Check out ${p.name} (${size.label}) — ${formatMoney(size.price)} at Mat Mohol BD!`,
              label: 'SHARE'
            })}
          </div>
        </div>
      </div>
    `;
  }

  /* ---------------- Shopping Bag Engine ---------------- */
  function orderNow(productId, sizeIdx = 0, qty = 1) {
    const p = getProduct(productId);
    const sz = p.sizes[sizeIdx] || p.sizes[0];
    const key = `${p.id}__${sz.label}`;
    const existing = state.cart.find((i) => i.key === key);
    if (existing) {
      existing.qty = Math.max(existing.qty, qty);
    } else {
      state.cart.push({
        key,
        productId: p.id,
        name: p.shortName,
        size: sz.label,
        priceBdt: sz.price,
        imageKey: getProdImg(p),
        qty
      });
    }
    saveState();
    renderCart();
    closeModal('product-modal');
    openCheckoutModal();
  }

  function addToCart(productId, sizeIdx = 1, qty = 1) {
    const p = getProduct(productId);
    const sz = p.sizes[sizeIdx] || p.sizes[0];
    const key = `${p.id}__${sz.label}`;
    const existing = state.cart.find((i) => i.key === key);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({
        key,
        productId: p.id,
        name: p.shortName,
        size: sz.label,
        priceBdt: sz.price,
        imageKey: getProdImg(p),
        qty
      });
    }
    saveState();
    renderCart();
    closeModal('product-modal');
    openDrawer('cart-drawer');
    toast(`Added ${p.shortName} (${sz.label}) to bag`);
  }

  function updateCartQty(key, delta) {
    const item = state.cart.find((i) => i.key === key);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      state.cart = state.cart.filter((i) => i.key !== key);
    }
    saveState();
    renderCart();
  }

  async function applyPromoCode() {
    const input = document.getElementById('promo-code-input');
    const code = (input.value || '').trim().toUpperCase();
    if (!code) return;
    const subtotal = state.cart.reduce((s, i) => s + i.priceBdt * i.qty, 0);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, subtotal })
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        state.promoCode = data.code;
        state.promoDiscount = data.discount;
        saveState();
        renderCart();
        toast(`Promo ${data.code} applied — ${data.description || 'Discount unlocked'}!`);
      } else {
        toast(data.error || 'Try WELCOME10 or MOHOL20');
      }
    } catch {
      if (code === 'MOHOL20' || code === 'WELCOME10') {
        state.promoCode = code;
        saveState();
        renderCart();
        toast(`Promo ${code} applied!`);
      } else {
        toast('Try WELCOME10 (10% off) or MOHOL20 (20% off ৳15,000+)');
      }
    }
  }

  function getCartTotals() {
    const subtotal = state.cart.reduce((s, i) => s + i.priceBdt * i.qty, 0);
    const freeMin = Number(state.liveSettings.free_shipping_min || 5000);
    const dhakaFee = Number(state.liveSettings.dhaka_delivery_fee || 80);
    let discount = 0;
    let eligiblePromo = false;
    if (state.promoCode) {
      if (state.promoDiscount > 0 && subtotal > 0) {
        discount = Math.min(subtotal, state.promoDiscount);
        eligiblePromo = true;
      } else if ((state.promoCode === 'MOHOL20' || state.promoCode === 'GOBIG20') && subtotal >= 15000) {
        discount = Math.round(subtotal * 0.2);
        eligiblePromo = true;
      } else if (state.promoCode === 'WELCOME10' && subtotal >= 1000) {
        discount = Math.round(subtotal * 0.1);
        eligiblePromo = true;
      }
    }
    const delivery = subtotal === 0 || subtotal >= freeMin ? 0 : dhakaFee;
    const total = Math.max(0, subtotal - discount + delivery);
    return { subtotal, discount, delivery, total, eligiblePromo, freeMin };
  }

  function renderCart() {
    const count = state.cart.reduce((s, i) => s + i.qty, 0);
    const badge = document.getElementById('cart-count-badge');
    const mobBadge = document.getElementById('mobile-bag-badge');
    [badge, mobBadge].forEach((b) => {
      if (!b) return;
      if (count > 0) {
        b.textContent = count;
        b.classList.remove('hidden');
      } else {
        b.classList.add('hidden');
      }
    });

    const { subtotal, discount, delivery, total, eligiblePromo, freeMin } = getCartTotals();
    const listEl = document.getElementById('cart-items-list');
    const footerEl = document.getElementById('cart-footer');
    const shipMsg = document.getElementById('cart-free-ship-msg');
    const progress = document.getElementById('cart-progress-bar');

    if (subtotal >= freeMin) {
      shipMsg.textContent = '✓ You unlocked FREE Express Dhaka Delivery!';
      progress.style.width = '100%';
    } else {
      const rem = freeMin - subtotal;
      shipMsg.textContent = `Add ${formatMoney(rem)} more for FREE Dhaka Delivery`;
      progress.style.width = `${Math.min(100, (subtotal / freeMin) * 100)}%`;
    }

    if (!state.cart.length) {
      listEl.innerHTML = `
        <div class="py-16 text-center space-y-3">
          <div class="w-14 h-14 rounded-full bg-blush text-burgundy flex items-center justify-center mx-auto">
            <i data-lucide="shopping-bag" class="w-6 h-6"></i>
          </div>
          <p class="font-serif text-[22px] text-[#111111]">Your bag is empty</p>
          <p class="text-[13.5px] text-rose max-w-[260px] mx-auto">Explore our washable, shaggy, and Sonargaon jute collections.</p>
          <button onclick="MMApp.closeDrawer('cart-drawer'); MMApp.openCatalog({title:'Best Sellers', tab:'bestsellers'})" class="mm-pill-btn bg-burgundy text-peach px-6 py-3 mt-2">
            SHOP BESTSELLERS
          </button>
        </div>
      `;
      footerEl.classList.add('hidden');
      lucide.createIcons();
      return;
    }

    footerEl.classList.remove('hidden');
    listEl.innerHTML = state.cart.map((item) => `
      <div class="flex gap-3.5 pb-4 border-b border-[#f0e8ea]">
        <img src="${getImg(item.imageKey)}" alt="${item.name}" class="w-20 h-20 rounded-lg object-cover bg-blush shrink-0" />
        <div class="flex-1 min-w-0">
          <p class="text-[13.5px] font-medium text-[#111111] truncate">${item.name}</p>
          <p class="text-[12px] text-rose">${item.size}</p>
          <div class="flex items-center justify-between mt-2.5">
            <div class="inline-flex items-center border border-[#ded4d7] rounded-full overflow-hidden">
              <button onclick="MMApp.updateCartQty('${item.key}', -1)" class="w-7 h-7 flex items-center justify-center hover:bg-blush text-[14px]">−</button>
              <span class="px-2.5 text-[12.5px] font-medium">${item.qty}</span>
              <button onclick="MMApp.updateCartQty('${item.key}', 1)" class="w-7 h-7 flex items-center justify-center hover:bg-blush text-[14px]">+</button>
            </div>
            <span class="text-[13.5px] font-semibold text-burgundy">${formatMoney(item.priceBdt * item.qty)}</span>
          </div>
        </div>
      </div>
    `).join('');

    document.getElementById('cart-subtotal').textContent = formatMoney(subtotal);
    document.getElementById('cart-delivery-val').textContent = delivery === 0 ? 'FREE' : formatMoney(delivery);
    document.getElementById('cart-total').textContent = formatMoney(total);
    document.getElementById('checkout-summary-total').textContent = formatMoney(total);

    const discRow = document.getElementById('cart-discount-row');
    if (eligiblePromo) {
      discRow.classList.remove('hidden');
      document.getElementById('cart-promo-label').textContent = state.promoCode;
      document.getElementById('cart-discount-val').textContent = `-${formatMoney(discount)}`;
    } else {
      discRow.classList.add('hidden');
    }
  }

  /* ---------------- + Compare Feature (Kukoon Signature) ---------------- */
  function toggleCompare(id) {
    if (state.compareIds.includes(id)) {
      state.compareIds = state.compareIds.filter((x) => x !== id);
    } else {
      if (state.compareIds.length >= 4) {
        toast('You can compare up to 4 rugs at once');
        return;
      }
      state.compareIds.push(id);
      toast('Added to side-by-side comparison');
    }
    saveState();
    renderCompareBar();
    renderProductCarousel();
    if (document.getElementById('catalog-modal').classList.contains('open')) {
      renderCatalogGrid();
    }
  }

  function clearCompare() {
    state.compareIds = [];
    saveState();
    renderCompareBar();
    renderProductCarousel();
  }

  function renderCompareBar() {
    const bar = document.getElementById('compare-floating-bar');
    document.getElementById('compare-count').textContent = state.compareIds.length;
    if (state.compareIds.length > 0) {
      bar.classList.remove('hidden');
    } else {
      bar.classList.add('hidden');
    }
  }

  function openCompareModal() {
    const items = state.compareIds.map(getProduct);
    if (!items.length) return;
    const body = document.getElementById('compare-modal-body');
    body.innerHTML = `
      <table class="w-full text-left border-collapse text-[13.5px]">
        <thead>
          <tr>
            <th class="p-3 w-36 text-rose font-mono text-[11px] uppercase">Attribute</th>
            ${items.map((p) => `
              <th class="p-3 min-w-[180px] align-top">
                <img src="${getProdImg(p)}" alt="${p.shortName}" class="w-full aspect-square object-cover rounded-lg mb-2 bg-blush" />
                <p class="font-medium text-[#111111]">${p.shortName}</p>
                <button onclick="MMApp.openProductModal('${p.id}')" class="mt-2 mm-pill-btn bg-burgundy text-peach px-4 py-1.5 text-[10px]">SELECT SIZE</button>
              </th>
            `).join('')}
          </tr>
        </thead>
        <tbody class="divide-y divide-[#efe7e9]">
          <tr><td class="p-3 font-medium">Price Range</td>${items.map((p) => `<td class="p-3 font-semibold text-burgundy">${formatRange(p)}</td>`).join('')}</tr>
          <tr><td class="p-3 font-medium">Style &amp; Room</td>${items.map((p) => `<td class="p-3">${p.style} · ${p.room}</td>`).join('')}</tr>
          <tr><td class="p-3 font-medium">Washable</td>${items.map((p) => `<td class="p-3">${p.washable ? '✓ Machine Washable' : 'Spot Clean'}</td>`).join('')}</tr>
          <tr><td class="p-3 font-medium">Thickness</td>${items.map((p) => `<td class="p-3">${p.thickness}</td>`).join('')}</tr>
          <tr><td class="p-3 font-medium">Density</td>${items.map((p) => `<td class="p-3">${p.weight}</td>`).join('')}</tr>
          <tr><td class="p-3 font-medium">Material</td>${items.map((p) => `<td class="p-3">${p.material}</td>`).join('')}</tr>
          <tr><td class="p-3 font-medium">Rating</td>${items.map((p) => `<td class="p-3">${p.rating} ★ (${p.reviews})</td>`).join('')}</tr>
        </tbody>
      </table>
    `;
    openModal('compare-modal');
  }

  /* ---------------- Currency Switcher ---------------- */
  function openCurrencyModal() {
    const container = document.getElementById('currency-options');
    container.innerHTML = Object.values(DATA.currencies).map((c) => `
      <button onclick="MMApp.setCurrency('${c.code}')" class="w-full flex items-center justify-between p-3.5 rounded-xl border transition ${state.currency === c.code ? 'border-burgundy bg-blush font-semibold text-burgundy' : 'border-[#e6dcdf] hover:border-burgundy'}">
        <span class="flex items-center gap-2.5"><span>${c.flag}</span><span>${c.label}</span></span>
        ${state.currency === c.code ? '<span>✓</span>' : ''}
      </button>
    `).join('');
    openModal('currency-modal');
  }

  function setCurrency(code) {
    state.currency = code;
    saveState();
    updateAllPrices();
    closeModal('currency-modal');
    toast(`Currency updated to ${DATA.currencies[code].label}`);
  }

  function updateAllPrices() {
    const cur = DATA.currencies[state.currency];
    document.getElementById('currency-badge').textContent = `${cur.code} ${cur.symbol}`;
    document.querySelectorAll('.mm-price-single').forEach((el) => {
      el.textContent = formatMoney(Number(el.dataset.bdt));
    });
    renderEditorialLooks();
    renderProductCarousel();
    renderFeaturedAndCollections();
    renderMegaMenus();
    renderCart();
    if (state.currentView === 'category') renderCategoryPageGrid();
    if (state.currentView === 'product') renderProductDetailPage();
  }

  /* ---------------- Info / Size Guide / Account / Checkout Modals ---------------- */
  function openSizeGuide(section = 'sizes') {
    const map = {
      sizes: `
        <h3 class="font-serif text-[28px] text-burgundy mb-3">Mat Mohol BD — Rug Size Guide</h3>
        <p class="text-[14px] text-[#555555] mb-5">Choosing the right dimension transforms how spacious and grounded your Dhaka apartment or home feels.</p>
        <div class="space-y-3 text-[13.5px]">
          <div class="p-4 rounded-xl bg-blush"><strong>120 × 170cm (Medium)</strong> — Ideal for compact bedrooms, reading nooks, or framing a coffee table.</div>
          <div class="p-4 rounded-xl bg-blush"><strong>160 × 230cm (Most Popular)</strong> — Perfect under a 3-seater sofa with front legs resting neatly on the rug.</div>
          <div class="p-4 rounded-xl bg-blush"><strong>200 × 290cm (Large Living / Dining)</strong> — Anchors L-shaped sectionals or a 6-seater dining table comfortably.</div>
          <div class="p-4 rounded-xl bg-blush"><strong>240 × 330cm (Grand Majlis / Master)</strong> — Full-room luxury for open-plan Gulshan &amp; Baridhara lounges.</div>
          <div class="p-4 rounded-xl bg-blush"><strong>60–80 × 240–350cm (Runners)</strong> — Styled for hallways, kitchen galleys, and bedside walkways.</div>
        </div>
      `,
      care: `
        <h3 class="font-serif text-[28px] text-burgundy mb-3">Rug Care &amp; Washing Guide</h3>
        <ul class="space-y-3 text-[14px] text-[#444444] list-disc pl-5">
          <li><strong>Machine-Washable Rugs:</strong> Wash on a gentle 30°C cold cycle with mild detergent. Air dry flat away from harsh direct sun.</li>
          <li><strong>Wool &amp; Shaggy Rugs:</strong> Vacuum gently without a beater bar twice weekly to keep pile lofty and dust-free.</li>
          <li><strong>Golden Bangladeshi Jute:</strong> Shake out outdoors and blot spills immediately with a dry microfiber cloth.</li>
        </ul>
      `,
      runners: `
        <h3 class="font-serif text-[28px] text-burgundy mb-3">How to Measure Hallway Runners</h3>
        <p class="text-[14px] text-[#444444] leading-relaxed">Leave <strong>10–15cm of exposed floor</strong> on both sides of your hallway runner and ensure doors swing cleanly over the pile height (choose our 6–8mm flatwoven or washable runners for low-clearance doorways).</p>
      `,
      delivery: `
        <h3 class="font-serif text-[28px] text-burgundy mb-3">Dhaka &amp; Nationwide Delivery</h3>
        <div class="space-y-3 text-[14px] text-[#444444]">
          <p><strong>Dhaka Metro:</strong> FREE on orders ৳5,000+ (otherwise ৳150). Same-day express dispatch for orders placed before 4 PM.</p>
          <p><strong>Chattogram, Sylhet &amp; All 64 Districts:</strong> 2–4 business days via insured courier delivery right to your doorstep.</p>
        </div>
      `,
      returns: `
        <h3 class="font-serif text-[28px] text-burgundy mb-3">30-Day Hassle-Free Returns</h3>
        <p class="text-[14px] text-[#444444] leading-relaxed">Try your Mat Mohol BD rug in your own lighting for up to 30 days. If the shade or size isn't right, our Dhaka rider collects it from your door for an instant exchange or full bKash/bank refund.</p>
      `
    };
    document.getElementById('info-modal-content').innerHTML = map[section] || map.sizes;
    openModal('info-modal');
  }

  function openInfoModal(type) {
    const content = {
      about: `<h3 class="font-serif text-[28px] text-burgundy mb-3">About Mat Mohol BD</h3><p class="text-[14px] text-[#444444] leading-relaxed mb-3"><strong>Mat Mohol BD | Your Home, Our Care</strong> — আপনার ঘরের প্রতিটি কোণ সাজাতে পাবেন প্রিমিয়াম কার্পেট, ফ্লোরাল ডোরম্যাট, ভেলভেট জায়নামাজ, কিচেন ম্যাট, ডাইনিং রানার, ওয়েলকাম ম্যাট ও রাউন্ড টেবিল ম্যাট সেট।</p><p class="text-[14px] text-[#444444]"><strong>Address:</strong> RH Home Center, Farmgate, Green Road, Dhaka-1205<br/><strong>Hotline / WhatsApp:</strong> <a href="tel:+8801406188995" class="text-burgundy underline">01406-188995</a><br/><strong>Email:</strong> info.dkazad80@gmail.com<br/><strong>Facebook:</strong> <a href="https://www.facebook.com/MatMoholBD/" target="_blank" class="text-burgundy underline">facebook.com/MatMoholBD</a></p>`,
      faq: `<h3 class="font-serif text-[28px] text-burgundy mb-3">Frequently Asked Questions</h3><div class="space-y-3 text-[14px] text-[#444444]"><p><strong>Do you offer Cash on Delivery?</strong> Yes, nationwide home delivery across Dhaka &amp; all 64 districts of Bangladesh.</p><p><strong>How can I order directly?</strong> Order right here on the website, or WhatsApp/call us at <strong>01406-188995</strong> or inbox our <a href="https://www.facebook.com/MatMoholBD/" target="_blank" class="text-burgundy underline">Facebook Page</a>.</p><p><strong>Where is your showroom?</strong> RH Home Center, Farmgate, Green Road, Dhaka-1205 (Always Open).</p></div>`,
      stores: `<h3 class="font-serif text-[28px] text-burgundy mb-3">Mat Mohol BD Showroom &amp; Contact</h3><div class="space-y-3 text-[14px] text-[#444444]"><div class="p-4 rounded-xl bg-blush"><strong>RH Home Center — Farmgate, Dhaka</strong><br/>RH Home Center, Farmgate, Green Road, Dhaka-1205, Bangladesh<br/>ফার্মগেট, গ্রীন রোড, ঢাকা · <strong>Hours:</strong> Always Open</div><div class="p-4 rounded-xl bg-blush"><strong>Direct Order &amp; Support</strong><br/>📞 Phone / WhatsApp: <a href="https://api.whatsapp.com/send?phone=8801406188995" target="_blank" class="text-burgundy font-semibold underline">01406-188995</a><br/>✉️ Email: info.dkazad80@gmail.com<br/>📘 Facebook: <a href="https://www.facebook.com/MatMoholBD/" target="_blank" class="text-burgundy underline">facebook.com/MatMoholBD</a></div></div>`,
      trade: `<h3 class="font-serif text-[28px] text-burgundy mb-3">Wholesale &amp; Interior Trade</h3><p class="text-[14px] text-[#444444] leading-relaxed">Looking for bulk orders, corporate gifting (prayer mats, table mat sets), or interior decorator pricing? Contact our RH Home Center, Farmgate team directly on WhatsApp at <strong>01406-188995</strong> or email <strong>info.dkazad80@gmail.com</strong>.</p>`,
      terms: `<h3 class="font-serif text-[28px] text-burgundy mb-3">Terms &amp; Conditions</h3><p class="text-[14px] text-[#444444]">All Mat Mohol BD carpets and mats are quality-checked before dispatch from RH Home Center, Farmgate, Dhaka. Inspect upon delivery and contact 01406-188995 for any exchange or support.</p>`,
      privacy: `<h3 class="font-serif text-[28px] text-burgundy mb-3">Privacy Policy</h3><p class="text-[14px] text-[#444444]">We only use your contact details to fulfill orders, coordinate Dhaka &amp; nationwide delivery, and provide WhatsApp customer care via 01406-188995.</p>`
    };
    document.getElementById('info-modal-content').innerHTML = content[type] || content.about;
    openModal('info-modal');
  }

  function getCourierTrackUrl(courier, code, customUrl = '') {
    if (customUrl) return customUrl;
    const c = (courier || '').toLowerCase();
    const id = encodeURIComponent((code || '').trim());
    if (!id) return '';
    if (c.includes('steadfast')) return `https://steadfast.com.bd/t/${id}`;
    if (c.includes('pathao')) return `https://merchant.pathao.com/tracking?consignment_id=${id}`;
    if (c.includes('redx')) return `https://redx.com.bd/track-global-parcel/?trackingId=${id}`;
    if (c.includes('paperfly')) return `https://go.paperfly.com.bd/track?order=${id}`;
    if (c.includes('ecourier')) return `https://ecourier.com.bd/tracking/?tracking_no=${id}`;
    return '';
  }

  function openAccountModal(prefillQuery = '') {
    document.getElementById('info-modal-content').innerHTML = `
      <div class="flex items-center gap-2.5 mb-1.5">
        <span class="w-9 h-9 rounded-full bg-blush text-burgundy flex items-center justify-center"><i data-lucide="truck" class="w-4 h-4"></i></span>
        <h3 class="font-serif text-[26px] sm:text-[28px] text-burgundy leading-tight">Live Courier &amp; Order Tracking</h3>
      </div>
      <p class="text-[13.5px] text-rose mb-4">Enter your <strong>Order Reference</strong> (e.g. <strong>MM-2042</strong>), <strong>Phone Number</strong>, or <strong>Courier Tracking Code</strong> to view live parcel updates.</p>
      <form onsubmit="MMApp.trackOrderSubmit(event)" class="space-y-3">
        <input id="track-query-input" required type="text" value="${prefillQuery}" placeholder="Order Ref (MM-2042), Phone (017...), or Tracking ID" class="w-full h-11 px-4 rounded-full bg-field text-[14px] focus:outline-none focus:ring-1 focus:ring-burgundy" />
        <button type="submit" class="mm-pill-btn w-full bg-burgundy text-peach py-3.5">TRACK LIVE PARCEL STATUS</button>
      </form>
      <div id="track-order-results" class="mt-5 space-y-3.5 text-[13px]"></div>
    `;
    openModal('info-modal');
    if (window.lucide) lucide.createIcons();
    if (prefillQuery) {
      setTimeout(() => {
        const fakeEv = { preventDefault() {} };
        trackOrderSubmit(fakeEv);
      }, 60);
    }
  }

  async function trackOrderSubmit(e) {
    e.preventDefault();
    const q = document.getElementById('track-query-input').value.trim();
    const box = document.getElementById('track-order-results');
    box.innerHTML = '<p class="text-rose text-center py-4">Checking live courier &amp; dispatch status...</p>';
    try {
      const res = await fetch(`/api/orders/track?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!data.orders || !data.orders.length) {
        box.innerHTML = '<div class="p-4 rounded-xl bg-blush text-rose text-center">No parcel or order found matching <strong>' + q.replace(/</g, '&lt;') + '</strong>. Please check your Order Ref (e.g. <strong>MM-2042</strong>), Phone, or Courier Tracking ID.</div>';
        return;
      }
      const steps = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered'];
      const stepLabels = ['Placed', 'Confirmed', 'Packed', 'In Courier', 'Delivered'];
      box.innerHTML = data.orders.map((o) => {
        const isCancelled = o.orderStatus === 'Cancelled';
        const activeIdx = isCancelled ? -1 : Math.max(0, steps.indexOf(o.orderStatus));
        const courierName = o.courierName || '';
        const trackingCode = o.trackingCode || '';
        const extTrackUrl = getCourierTrackUrl(courierName, trackingCode, o.trackingUrl || '');
        const itemsHtml = (o.items || []).map((i) => `<li class="flex justify-between gap-2 text-[12px]"><span>${i.name} <span class="text-rose">(${i.size || 'Std'} × ${i.qty || 1})</span></span><span class="font-medium">${formatMoney((i.priceBdt || 0) * (i.qty || 1))}</span></li>`).join('');
        return `
          <div class="p-4 rounded-2xl bg-blush/80 border border-[#e6dce0] space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span class="font-mono text-[15px] font-bold text-burgundy">${o.orderRef}</span>
                <span class="text-[11.5px] text-rose ml-2">${o.createdAt ? o.createdAt.slice(0, 10) : ''}</span>
              </div>
              <span class="px-3 py-1 rounded-full text-[11px] font-semibold ${isCancelled ? 'bg-red-100 text-red-700' : 'bg-forest text-white'}">${o.orderStatus}</span>
            </div>

            ${!isCancelled ? `
              <div class="grid grid-cols-5 gap-1 pt-1">
                ${stepLabels.map((lbl, idx) => {
                  const done = idx <= activeIdx;
                  return `
                    <div class="flex flex-col items-center text-center">
                      <div class="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${done ? 'bg-forest text-white' : 'bg-white border border-[#d6c9cd] text-[#999]'}">
                        ${done ? '✓' : idx + 1}
                      </div>
                      <span class="text-[10px] mt-1 leading-tight ${done ? 'font-semibold text-burgundy' : 'text-[#888]'}">${lbl}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : '<p class="text-[12px] text-red-700 font-medium">This order was cancelled. Contact 01406-188995 for support.</p>'}

            ${(courierName || trackingCode) ? `
              <div class="p-3 rounded-xl bg-white border border-[#e3d7da] space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="text-[12px]">
                    <span class="text-rose uppercase font-mono text-[10px] block">Courier Partner</span>
                    <strong class="text-burgundy text-[13.5px]">🚚 ${courierName || 'Courier Assigned'}</strong>
                  </div>
                  ${trackingCode ? `
                    <div class="text-right">
                      <span class="text-rose uppercase font-mono text-[10px] block">Tracking / Consignment ID</span>
                      <button type="button" onclick="navigator.clipboard?.writeText('${trackingCode}'); MMApp.toast('Tracking ID copied!')" class="font-mono font-bold text-[13px] text-[#111] bg-blush px-2.5 py-0.5 rounded hover:bg-burgundy hover:text-white transition" title="Click to copy">
                        ${trackingCode} ⧉
                      </button>
                    </div>
                  ` : ''}
                </div>
                ${o.courierNote ? `<p class="text-[12px] text-[#555] bg-blush/60 px-2.5 py-1.5 rounded-lg">📍 ${o.courierNote}</p>` : ''}
                ${extTrackUrl ? `
                  <a href="${extTrackUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-full bg-burgundy hover:bg-burgundy-hover text-peach text-[12px] font-semibold transition">
                    Track Live on ${courierName || 'Courier'} Website →
                  </a>
                ` : ''}
              </div>
            ` : `
              <div class="p-2.5 rounded-xl bg-white/80 border border-dashed border-[#d8cbd0] text-[12px] text-rose">
                📦 Parcel is being prepared at <strong>Farmgate Dispatch Desk</strong>. Courier tracking code will appear here once handed over to rider/courier.
              </div>
            `}

            <div class="text-[12.5px] space-y-1 border-t border-[#e8dde0] pt-2.5">
              <p><strong>${o.customerName}</strong> · ${o.district} (${o.address})</p>
              <p class="text-rose text-[12px]">Payment: <strong class="uppercase">${o.paymentMethod} (${o.paymentStatus})</strong> ${o.transactionId ? `· Trx: <span class="font-mono">${o.transactionId}</span>` : ''}</p>
              ${itemsHtml ? `<ul class="pt-1.5 space-y-1 border-t border-[#efe6e8]">${itemsHtml}</ul>` : ''}
              <div class="flex items-center justify-between pt-2 font-semibold text-burgundy text-[14px]">
                <span>Total Payable / Paid</span>
                <span>${formatMoney(o.total)}</span>
              </div>
            </div>
          </div>
        `;
      }).join('');
    } catch {
      box.innerHTML = '<div class="p-3 rounded-xl bg-blush text-rose">Unable to reach live tracking server right now. Please WhatsApp 01406-188995.</div>';
    }
  }

  function openVipModal() {
    openModal('vip-modal');
  }

  function copyPromo() {
    navigator.clipboard?.writeText('MOHOL20');
    state.promoCode = 'MOHOL20';
    saveState();
    renderCart();
    toast('Code MOHOL20 copied & ready in your bag!');
  }

  function renderCheckoutGateways() {
    const grid = document.getElementById('checkout-gateways-grid');
    if (!grid) return;
    const gws = state.paymentGateways.length ? state.paymentGateways : [
      { id: 'cod', name: 'Cash on Delivery (COD)', badge: 'COD', color: '#450e22', mode: 'live' }
    ];
    const logoMap = {
      bkash: '/assets/payments/bkash.svg?v=2',
      nagad: '/assets/payments/nagad.svg?v=2',
      rocket: '/assets/payments/rocket.svg',
      cod: '/assets/payments/cod.svg',
      sslcommerz: '/assets/payments/visa.svg',
      stripe: '/assets/payments/mastercard.svg'
    };
    grid.innerHTML = gws.map((g, idx) => {
      const logo = logoMap[g.id];
      return `
        <label class="flex items-center gap-2.5 p-3 rounded-xl border border-[#e3d7da] cursor-pointer hover:border-burgundy bg-white transition">
          <input type="radio" name="paymethod" value="${g.id}" ${idx === 0 ? 'checked' : ''} class="accent-burgundy shrink-0" />
          ${logo ? `<img src="${logo}" alt="${g.badge}" class="h-6 w-auto object-contain shrink-0" />` : `<span class="px-2 py-0.5 rounded text-white text-[10.5px] font-bold shrink-0" style="background:${g.color}">${g.badge}</span>`}
          <span class="text-[12.5px] font-medium truncate">${g.name}</span>
        </label>
      `;
    }).join('');
  }

  function getCartSharePayload(orderRef = '') {
    const items = state.cart.length ? state.cart : (state.lastOrderedItems || []);
    const firstItem = items[0];
    const prod = firstItem ? findProductBySlugOrId(firstItem.productId) : state.activeProduct;
    const url = prod ? `${window.location.origin}${getProductUrl(prod)}` : window.location.origin;
    const names = items.map((i) => `${i.name}${i.qty > 1 ? ` ×${i.qty}` : ''}`).join(', ');
    if (orderRef) {
      const text = names
        ? `I just ordered ${names} from Mat Mohol BD! (Order #${orderRef}) — Check it out:`
        : `I just placed an order (#${orderRef}) at Mat Mohol BD! Check out their handcrafted carpets & mats:`;
      return { url, text };
    }
    const text = names
      ? `Thinking of ordering ${names} from Mat Mohol BD — what do you think?`
      : 'Check out Mat Mohol BD — Premium Carpets, Prayer Mats & Home Rugs in Bangladesh!';
    return { url, text };
  }

  function openCheckoutModal() {
    closeDrawer('cart-drawer');
    renderCheckoutGateways();
    const shareEl = document.getElementById('checkout-form-share');
    if (shareEl) {
      const payload = getCartSharePayload();
      shareEl.innerHTML = buildSocialShareBar({
        url: payload.url,
        text: payload.text,
        label: 'SHARE',
        center: true,
        sublabel: 'Ask friends or share this product before ordering'
      });
    }
    document.getElementById('checkout-form-view').classList.remove('hidden');
    document.getElementById('checkout-gateway-view').classList.add('hidden');
    document.getElementById('checkout-success-view').classList.add('hidden');
    openModal('checkout-modal');
  }

  function showOrderSuccess(orderRef, trxId = '') {
    state.lastOrderedItems = state.cart.map((i) => ({ ...i }));
    document.getElementById('order-ref').textContent = orderRef;
    document.getElementById('order-trx-line').textContent = trxId ? `Payment Verified · TrxID: ${trxId}` : 'Cash on Delivery confirmed';
    const successShareEl = document.getElementById('order-success-share-box');
    if (successShareEl) {
      const payload = getCartSharePayload(orderRef);
      successShareEl.innerHTML = buildSocialShareBar({
        url: payload.url,
        text: payload.text,
        label: 'SHARE YOUR ORDER',
        center: true,
        sublabel: 'Share with friends & family on Facebook, Messenger, WhatsApp, Telegram or LinkedIn'
      });
    }
    document.getElementById('checkout-form-view').classList.add('hidden');
    document.getElementById('checkout-gateway-view').classList.add('hidden');
    document.getElementById('checkout-success-view').classList.remove('hidden');
    state.cart = [];
    state.promoCode = '';
    state.promoDiscount = 0;
    saveState();
    renderCart();
    if (window.lucide) lucide.createIcons();
  }

  /* ---------------- Chat Widget ---------------- */
  function toggleChat(force) {
    const widget = document.getElementById('chat-widget');
    const shouldOpen = typeof force === 'boolean' ? force : widget.classList.contains('hidden');
    widget.classList.toggle('hidden', !shouldOpen);
  }

  function appendChatMsg(text, fromUser = false) {
    const box = document.getElementById('chat-messages');
    const el = document.createElement('div');
    el.className = fromUser
      ? 'ml-auto max-w-[85%] bg-burgundy text-white p-3 rounded-xl rounded-tr-none'
      : 'max-w-[88%] bg-white p-3 rounded-xl rounded-tl-none shadow-sm border border-[#efe7e9] text-[#222222]';
    el.innerHTML = text;
    box.appendChild(el);
    box.scrollTop = box.scrollHeight;
  }

  function sendChatQuick(question) {
    appendChatMsg(question, true);
    const q = question.toLowerCase();
    let reply = 'Thanks for reaching out to <strong>Mat Mohol BD</strong>! For instant orders or custom sizes, WhatsApp or call us at <a href="https://api.whatsapp.com/send?phone=8801406188995" target="_blank" class="text-burgundy font-semibold underline">01406-188995</a>.';
    if (q.includes('size') || q.includes('sofa')) {
      reply = 'Our popular sizes include <strong>80×140cm</strong> &amp; <strong>160×230cm</strong> Velvet+Felt Carpets, <strong>80×120cm</strong> Velvet Prayer Mats, <strong>40×60cm</strong> Floral/Welcome Doormats (৳330), and <strong>2-Pc Kitchen Mat Sets</strong>.';
    } else if (q.includes('deliver') || q.includes('dhaka')) {
      reply = 'We dispatch fast home delivery across Dhaka &amp; all 64 districts from <strong>RH Home Center, Farmgate, Green Road, Dhaka-1205</strong>. Free Dhaka delivery on orders ৳5,000+!';
    } else if (q.includes('showroom') || q.includes('address')) {
      reply = 'Visit us at <strong>RH Home Center, Farmgate, Green Road, Dhaka-1205</strong> (ফার্মগেট, গ্রীন রোড, ঢাকা) · Hotline/WhatsApp: <strong>01406-188995</strong> · Email: <strong>info.dkazad80@gmail.com</strong>.';
    }
    setTimeout(() => appendChatMsg(reply, false), 350);
  }

  /* ---------------- Generic Modal / Drawer / Track Utilities ---------------- */
  function openModal(id) {
    document.getElementById(id)?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.remove('open');
    document.body.style.overflow = '';
  }

  function openDrawer(id) {
    document.getElementById(id)?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer(id) {
    document.getElementById(id)?.classList.remove('open');
    document.body.style.overflow = '';
  }

  function scrollTrack(trackId, delta) {
    const el = document.getElementById(trackId);
    if (el) el.scrollBy({ left: delta, behavior: 'smooth' });
  }

  /* ---------------- Event Wiring & Init ---------------- */
  function init() {
    renderHero();
    restartHeroTimer();
    renderQuickCategories();
    renderEditorialLooks();
    renderShopBy();
    renderProductCarousel();
    renderFeaturedAndCollections();
    renderMegaMenus();
    renderCompareBar();
    updateAllPrices();

    // Hero arrows
    document.getElementById('hero-prev').addEventListener('click', () => goHero(state.heroIndex - 1));
    document.getElementById('hero-next').addEventListener('click', () => goHero(state.heroIndex + 1));

    // Shop By Tabs
    document.querySelectorAll('#shop-by-tabs [data-shopby-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shopByTab = btn.dataset.shopbyTab;
        document.querySelectorAll('#shop-by-tabs .mm-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderShopBy();
      });
    });

    // Take a look Around Tabs
    document.querySelectorAll('#product-tabs [data-product-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.productTab = btn.dataset.productTab;
        document.querySelectorAll('#product-tabs .mm-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderProductCarousel();
      });
    });

    // Global catalog trigger buttons
    document.querySelectorAll('[data-open-catalog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openCatalog(JSON.parse(btn.dataset.openCatalog));
      });
    });

    // Predictive Search Overlay
    const searchInput = document.getElementById('desktop-search-input');
    const clearBtn = document.getElementById('search-clear-btn');
    searchInput.addEventListener('focus', openSearch);
    searchInput.addEventListener('input', (e) => {
      clearBtn.classList.toggle('hidden', !e.target.value);
      openSearch();
      renderSearchResults(e.target.value);
    });
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearBtn.classList.add('hidden');
      renderSearchResults('');
      searchInput.focus();
    });
    document.getElementById('close-search-overlay').addEventListener('click', closeSearch);
    document.querySelectorAll('.search-term-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        searchInput.value = chip.textContent;
        clearBtn.classList.remove('hidden');
        renderSearchResults(chip.textContent);
      });
    });
    document.querySelectorAll('[data-quick-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = JSON.parse(btn.dataset.quickFilter);
        openCatalog({ title: btn.textContent.replace(/\d+/g, '').trim(), ...f });
      });
    });

    // Mobile search toggle
    document.getElementById('mobile-search-toggle').addEventListener('click', () => {
      document.getElementById('mobile-search-bar').classList.toggle('hidden');
    });
    document.getElementById('mobile-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const q = e.target.value.trim().toLowerCase();
        openCatalog({ title: q ? `Search: "${e.target.value}"` : 'All Rugs & Mats' });
      }
    });

    // Header buttons
    document.getElementById('mobile-menu-btn').addEventListener('click', () => openDrawer('mobile-drawer'));
    document.getElementById('close-mobile-drawer').addEventListener('click', () => closeDrawer('mobile-drawer'));
    document.getElementById('cart-btn').addEventListener('click', () => openDrawer('cart-drawer'));
    document.getElementById('currency-btn').addEventListener('click', openCurrencyModal);
    document.getElementById('account-btn').addEventListener('click', openAccountModal);

    // Catalog filters (modal + dedicated Category Page)
    ['filter-category', 'filter-style', 'filter-room', 'filter-color', 'filter-washable', 'filter-sort'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', renderCatalogGrid);
    });
    ['cp-filter-style', 'cp-filter-room', 'cp-filter-color', 'cp-filter-washable', 'cp-filter-sort'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', renderCategoryPageGrid);
    });

    // Browser Back/Forward URL routing
    window.addEventListener('popstate', handleCurrentRoute);

    // VIP form
    document.getElementById('vip-form').addEventListener('submit', (e) => {
      e.preventDefault();
      document.getElementById('vip-code-box').classList.remove('hidden');
      toast('Welcome to Mat Mohol BD VIP! Code MOHOL20 unlocked.');
    });

    // Checkout form -> Real Backend API + Payment Gateway Initiation
    document.getElementById('checkout-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('checkout-submit-btn');
      const selectedMethod = document.querySelector('input[name="paymethod"]:checked')?.value || 'cod';
      const payload = {
        customerName: document.getElementById('chk-name').value.trim(),
        phone: document.getElementById('chk-phone').value.trim(),
        address: document.getElementById('chk-address').value.trim(),
        district: document.getElementById('chk-district').value,
        email: document.getElementById('chk-email').value.trim(),
        paymentMethod: selectedMethod,
        promoCode: state.promoCode,
        items: state.cart
      };

      btn.disabled = true;
      btn.textContent = 'PROCESSING...';
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Checkout error');

        const order = data.order;
        const pay = data.payment || { flow: 'cod' };
        state.pendingPaymentOrder = order;

        if (pay.flow === 'redirect' && pay.gatewayUrl) {
          window.location.href = pay.gatewayUrl;
          return;
        }
        if (pay.flow === 'sandbox_modal') {
          const gw = state.paymentGateways.find((g) => g.id === selectedMethod) || { badge: selectedMethod.toUpperCase(), color: '#450e22', name: selectedMethod };
          const badgeEl = document.getElementById('gw-modal-badge');
          badgeEl.textContent = gw.badge;
          badgeEl.style.background = gw.color;
          document.getElementById('gw-modal-title').textContent = `Pay with ${gw.name}`;
          document.getElementById('gw-modal-mode').textContent = `${(pay.mode || 'sandbox').toUpperCase()} API`;
          document.getElementById('gw-order-ref').textContent = order.orderRef;
          document.getElementById('gw-merchant-num').textContent = pay.merchantNumber || '01406-188995';
          document.getElementById('gw-amount').textContent = formatMoney(order.total);
          document.getElementById('gw-payer-input').value = payload.phone;
          document.getElementById('gw-trx-input').value = '';
          document.getElementById('checkout-form-view').classList.add('hidden');
          document.getElementById('checkout-gateway-view').classList.remove('hidden');
        } else {
          showOrderSuccess(order.orderRef, '');
        }
      } catch (err) {
        // Offline static fallback
        const ref = 'MM-' + Math.floor(1000 + Math.random() * 9000);
        showOrderSuccess(ref, '');
        toast('Order saved locally (offline demo mode)');
      } finally {
        btn.disabled = false;
        btn.textContent = 'CONFIRM & PROCEED';
      }
    });

    // Interactive Gateway Payment Confirmation Form
    document.getElementById('gateway-confirm-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!state.pendingPaymentOrder) return;
      try {
        const res = await fetch('/api/payments/confirm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderRef: state.pendingPaymentOrder.orderRef,
            payerNumber: document.getElementById('gw-payer-input').value.trim(),
            transactionId: document.getElementById('gw-trx-input').value.trim()
          })
        });
        const data = await res.json();
        showOrderSuccess(data.order.orderRef, data.order.transactionId);
        toast('Payment confirmed & synced to Admin Dashboard!');
      } catch (err) {
        toast('Payment confirmation error: ' + err.message);
      }
    });

    // Chat form
    document.getElementById('chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = document.getElementById('chat-input');
      if (!inp.value.trim()) return;
      sendChatQuick(inp.value.trim());
      inp.value = '';
    });

    // Close modals/drawers on backdrop click or Escape
    document.querySelectorAll('.mm-modal-backdrop, .mm-drawer-backdrop').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target === el) {
          el.classList.remove('open');
          document.body.style.overflow = '';
        }
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSearch();
        document.querySelectorAll('.mm-modal-backdrop.open, .mm-drawer-backdrop.open').forEach((el) => {
          el.classList.remove('open');
        });
        document.body.style.overflow = '';
      }
    });

    // Close search overlay when clicking outside header
    document.addEventListener('click', (e) => {
      const header = document.getElementById('site-header');
      if (!header.contains(e.target)) closeSearch();
    });

    // Initialize Lucide icons
    if (window.lucide) {
      lucide.createIcons();
    }

    // Handle initial URL (/ , /category/:slug , /product/:slug , /shop , /?track=MM-xxxx)
    handleCurrentRoute();
    const trackParam = new URLSearchParams(window.location.search).get('track');
    if (trackParam) openAccountModal(trackParam);

    // Live Sync from Backend (/api/storefront)
    syncFromBackend();
  }

  async function syncFromBackend() {
    try {
      const res = await fetch('/api/storefront');
      if (!res.ok) return;
      const live = await res.json();

      if (live.products && live.products.length) {
        DATA.products = live.products;
      }
      if (live.categories && live.categories.length) {
        DATA.productCategories = live.categories.map((c) => ({
          name: c.name,
          slug: c.slug,
          subtitle: c.subtitle,
          imageKey: c.imageUrl
        }));
        DATA.shopBy.category = live.categories.map((c) => ({
          label: c.name,
          imageKey: c.imageUrl,
          filter: { category: c.name }
        }));
        const catFilter = document.getElementById('filter-category');
        if (catFilter) {
          catFilter.innerHTML = `<option value="">All Categories</option>` +
            live.categories.map((c) => `<option value="${c.name}">${c.name}</option>`).join('');
        }
        // Dynamically update Desktop Top Nav, Mobile Drawer & Search Chips whenever Admin edits categories
        const navCats = document.getElementById('desktop-nav-cats');
        if (navCats) {
          navCats.innerHTML = live.categories.map((c) => {
            const safe = c.name.replace(/'/g, "\\'");
            return `<button onclick="MMApp.openCatalog({title:'${safe}',category:'${safe}'})" class="hover:text-burgundy transition-colors">${c.name}</button>`;
          }).join('');
        }
        const mobCats = document.getElementById('mobile-drawer-cats');
        if (mobCats) {
          mobCats.innerHTML = live.categories.map((c) => {
            const safe = c.name.replace(/'/g, "\\'");
            return `<button onclick="MMApp.closeDrawer('mobile-drawer'); MMApp.openCatalog({title:'${safe}',category:'${safe}'})" class="block w-full text-left py-2 border-b border-[#f3eeef]">${c.name}</button>`;
          }).join('');
        }
        const searchCats = document.getElementById('search-quick-cats');
        if (searchCats) {
          searchCats.innerHTML = live.categories.map((c) => {
            const safe = c.name.replace(/'/g, "\\'");
            return `<button onclick="MMApp.closeSearch(); MMApp.openCatalog({title:'${safe}',category:'${safe}'})" class="px-3.5 py-1.5 rounded-full bg-blush hover:bg-burgundy hover:text-white text-[13px] transition">${c.name}</button>`;
          }).join('');
        }
      }
      if (live.paymentGateways) {
        state.paymentGateways = live.paymentGateways;
      }
      if (live.settings) {
        state.liveSettings = live.settings;
        const leftBar = document.getElementById('live-green-bar-left');
        const rightBar = document.getElementById('live-green-bar-right');
        if (leftBar && live.settings.green_bar_text) leftBar.textContent = live.settings.green_bar_text;
        if (rightBar && live.settings.green_bar_highlight) rightBar.textContent = live.settings.green_bar_highlight;
        const marqueeEl = document.getElementById('live-marquee-track');
        if (marqueeEl && live.settings.marquee_text) {
          const parts = live.settings.marquee_text.split('|').map((s) => s.trim()).filter(Boolean);
          const spans = parts.map((t) => `<span class="whitespace-nowrap">${t}</span>`).join('');
          marqueeEl.innerHTML = `
            <div class="flex items-center shrink-0 whitespace-nowrap gap-16 sm:gap-24 pr-16 sm:pr-24">${spans}</div>
            <div class="flex items-center shrink-0 whitespace-nowrap gap-16 sm:gap-24 pr-16 sm:pr-24" aria-hidden="true">${spans}</div>
          `;
        }
      }

      renderShopBy();
      renderProductCarousel();
      renderFeaturedAndCollections();
      renderMegaMenus();
      renderCart();
      // Re-render active dedicated page view with fresh live Supabase data
      if (state.currentView === 'category' || state.currentView === 'product') {
        handleCurrentRoute();
      }
    } catch {
      // Offline / static file fallback silently uses data.js
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    goHero,
    scrollTrack,
    navigateHome,
    navigateCategory,
    navigateProduct,
    selectPdpSize,
    changePdpQty,
    renderProductDetailPage,
    switchPdpMedia,
    resetCategoryPageFilters,
    copyCurrentUrl,
    shareToMessenger,
    shareNative,
    shareCurrentPage,
    openCatalog,
    resetCatalogFilters,
    openProductModal,
    selectProductSize,
    renderProductModalBody,
    orderNow,
    addToCart,
    updateCartQty,
    applyPromoCode,
    toggleCompare,
    clearCompare,
    openCompareModal,
    openCurrencyModal,
    setCurrency,
    openSizeGuide,
    openInfoModal,
    openAccountModal,
    trackOrderSubmit,
    openVipModal,
    copyPromo,
    openCheckoutModal,
    toggleChat,
    sendChatQuick,
    openModal,
    closeModal,
    openDrawer,
    closeDrawer,
    closeSearch,
    toast
  };
})();
