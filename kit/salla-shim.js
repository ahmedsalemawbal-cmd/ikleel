/*
 * Ikleel preview — a small stand-in for Salla's storefront SDK and web components, so the theme's
 * own templates, styles and scripts can run as a static site. Preview only: on Salla the real SDK
 * and components take over.
 */
(function () {
  'use strict';

  var P = window.IK_PREVIEW || {};
  var PRODUCTS = P.products || [];

  (function fakeRecommendations() {
    var realFetch = window.fetch ? window.fetch.bind(window) : null;
    window.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.indexOf('/recommendations/v1/products/customers-also-bought') === -1) {
        return realFetch(input, init);
      }
      var id = Number((url.match(/[?&]product_id=(\d+)/) || [])[1]);
      var main = PRODUCTS.filter(function (p) { return p.id === id; })[0];
      var off = /[?&]fbt=0\b/.test(location.search);
      var ids = off || !main ? [] : PRODUCTS.filter(function (p) { return p.id !== id && !p.bundle && p.cat !== main.cat; })
        .slice(0, 4).map(function (p) { return {id: p.id}; });
      return new Promise(function (resolve) {
        setTimeout(function () {
          resolve(new Response(JSON.stringify({status: 200, success: true, data: ids}),
            {status: 200, headers: {'Content-Type': 'application/json'}}));
        }, 250);
      });
    };
  })();
  var TIERS = P.tiers || [];
  var FREE_SHIPPING = Number(P.freeShipping) || 0;
  var CART_KEY = 'ikleel-preview-cart';
  var WISH_KEY = 'ikleel-preview-wishlist';

  /* ------------------------------------------------------------ helpers */
  var esc = function (v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  var r2 = function (n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; };
  var money = function (v, withSymbol) {
    var text = (Number(v) || 0).toFixed(2);
    return withSymbol === false ? text : text + ' ر.س';
  };
  var getPath = function (obj, path) {
    return String(path).split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
  };
  var byId = function (id) {
    id = Number(id);
    for (var i = 0; i < PRODUCTS.length; i++) if (PRODUCTS[i].id === id) return PRODUCTS[i];
    return null;
  };
  var apiProduct = function (p) {
    return {
      id: p.id, name: p.name, url: p.url, type: 'product', status: 'sale', is_available: true, is_out_of_stock: false,
      price: p.price, regular_price: p.regular, sale_price: p.regular > p.price ? p.price : 0, is_on_sale: p.regular > p.price,
      image: {url: p.image, alt: p.name}
    };
  };
  var pctFor = function (q) {
    var pct = 0;
    TIERS.forEach(function (t) { if (q >= t.quantity) pct = t.percentage; });
    return pct;
  };
  var pieces = function (n) {
    return n === 1 ? 'قطعة واحدة' : n === 2 ? 'قطعتين' : (n <= 10 ? n + ' قطع' : n + ' قطعة');
  };
  var read = function (key, fallback) {
    try { var v = JSON.parse(sessionStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  };
  var write = function (key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  };
  var ICON = {
    search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20.5 20.5 16 16"/></svg>',
    user: '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.4-3.6 4.2-5.2 7.5-5.2s6.1 1.6 7.5 5.2"/></svg>',
    share: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.3 10.8 15.7 6.7M8.3 13.2l7.4 4.1"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
    close: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    trash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    truck: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v9H3z"/><path d="M14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/></svg>'
  };

  /* ------------------------------------------------------------- events */
  var handlers = {};
  var on = function (name, cb) { (handlers[name] = handlers[name] || []).push(cb); };
  var emit = function (name) {
    var args = Array.prototype.slice.call(arguments, 1);
    (handlers[name] || []).slice().forEach(function (cb) {
      try { cb.apply(null, args); } catch (e) { console.error('[preview] handler for ' + name, e); }
    });
  };

  var domReady = new Promise(function (resolve) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { resolve(); });
    else resolve();
  });

  /* --------------------------------------------------------------- cart */
  var cart = read(CART_KEY, {items: [], next: 1});
  var lineTotal = function (line) {
    var p = byId(line.product_id);
    var unit = p ? p.price : 0;
    return r2(unit * line.quantity * (1 - pctFor(line.quantity) / 100));
  };
  var summary = function () {
    var count = 0, before = 0, total = 0;
    cart.items.forEach(function (line) {
      var p = byId(line.product_id);
      count += line.quantity;
      before += (p ? p.price : 0) * line.quantity;
      total += lineTotal(line);
    });
    total = r2(total);
    var remaining = FREE_SHIPPING ? r2(Math.max(0, FREE_SHIPPING - total)) : 0;
    return {
      id: 1, count: count, sub_total: total, total: total, discount: r2(before - total),
      free_shipping_bar: FREE_SHIPPING ? {
        minimum_amount: FREE_SHIPPING, has_free_shipping: remaining === 0,
        percent: Math.min(100, Math.round(total / FREE_SHIPPING * 100)), remaining: remaining
      } : null
    };
  };
  var saveCart = function () { write(CART_KEY, cart); };
  var cartItems = function () {
    return cart.items.map(function (line) {
      var p = byId(line.product_id) || {};
      return {
        id: line.id, product_id: line.product_id, product_name: p.short || p.name, product_image: p.image,
        quantity: line.quantity, total: lineTotal(line), original_price: p.regular || p.price,
        price: p.price, has_discount: lineTotal(line) < r2((p.regular || p.price) * line.quantity),
        is_on_sale: (p.regular || 0) > p.price, url: p.url, options: []
      };
    });
  };

  /* --------------------------------------------------------------- toast */
  var toast = function (text) {
    var el = document.createElement('div');
    el.className = 'ik-pv-toast';
    el.textContent = text;
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('is-on'); });
    setTimeout(function () { el.classList.remove('is-on'); setTimeout(function () { el.remove(); }, 300); }, 2200);
  };

  /* ------------------------------------------------------------- the SDK */
  var notifier = null;
  var langs = Object.assign({
    'pages.cart.add_to_cart': 'أضف إلى السلة', 'pages.cart.book_now': 'احجز الآن',
    'pages.products.out_of_stock': 'نفدت الكمية', 'pages.products.starting_price': 'يبدأ من',
    'pages.products.remained': 'متبقي', 'pages.products.donation_amount': 'مبلغ التبرع',
    'pages.products.pre_order_now': 'اطلب مسبقاً', 'pages.products.donation_exceed': '',
    'blocks.header.main_menu': 'القائمة', 'blocks.home.display_all': 'عرض الكل', 'common.titles.more': 'المزيد',
    'pages.cart.added_to_cart': 'تمت الإضافة إلى السلة', 'pages.cart.view_cart': 'عرض السلة',
    'pages.cart.complete_order': 'إتمام الطلب', 'pages.checkout.show_more': 'عرض المزيد',
    'pages.products.bought_together_title': 'كمّل طلبك',
    'pages.products.bought_together_subtitle': 'اكتشف ما يشتريه العملاء مع هذا المنتج.',
    'pages.products.buy_together_for': 'اشتريها معًا بـ', 'common.messages.error': 'صار خطأ، حاول مرة ثانية'
  }, P.lang || {});

  var salla = {
    onReady: function (cb) {
      return domReady.then(function () { if (typeof cb === 'function') cb(); });
    },
    log: function () { if (P.debug) console.log.apply(console, arguments); },
    logger: {
      info: function () {}, log: function () {},
      warn: function () { console.warn.apply(console, arguments); },
      error: function () { console.error.apply(console, arguments); }
    },
    money: money,
    config: {
      get: function (path, fallback) { var v = getPath(P.config || {}, path); return v === undefined ? fallback : v; },
      isGuest: function () { return true; },
      currency: function () { return {code: 'SAR', symbol: 'ر.س'}; }
    },
    lang: {
      get: function (key) { return key in langs ? langs[key] : String(key).split('.').pop(); },
      getLocale: function () { return 'ar'; },
      onLoaded: function (cb) { return domReady.then(function () { if (typeof cb === 'function') cb(); }); },
      addBulk: function (bulk) {
        Object.keys(bulk || {}).forEach(function (k) { if (!(k in langs)) langs[k] = bulk[k].ar || bulk[k].en || k; });
      },
      setMessages: function () {}
    },
    helpers: {
      number: function (n) { return String(n); },
      inputDigitsOnly: function () {},
      addParamToUrl: function (key, value) { var u = new URL(location.href); u.searchParams.set(key, value); return u.toString(); }
    },
    url: {
      asset: function (p) { return 'public/' + String(p || '').replace(/^\//, ''); },
      is_placeholder: function (u) { return !u || String(u).indexOf('placeholder') !== -1; },
      get: function (p) { return p === 'cart' ? 'cart.html' : (p ? '#' : 'index.html'); },
      is_page: function (slug) { return getPath(P.config, 'page.slug') === slug; }
    },
    storage: {
      get: function (key, fallback) {
        if (key === 'cart') return summary();
        if (key === 'salla::wishlist') return read(WISH_KEY, []);
        return fallback;
      },
      set: function () {}
    },
    event: {
      on: on, emit: emit, dispatch: function (name, data) { emit(name, data); },
      document: {
        onClick: function (selector, cb) {
          document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest(selector)) cb(e); });
        }
      }
    },
    notify: {
      setNotifier: function (fn) { notifier = fn; },
      success: function (m) { notifier ? notifier(m, 'success') : toast(m); },
      error: function (m) { notifier ? notifier(m, 'error') : toast(m); },
      info: function (m) { toast(m); }
    },
    wishlist: {
      toggle: function (id) {
        id = Number(id);
        var list = read(WISH_KEY, []);
        var added = list.indexOf(id) === -1;
        list = added ? list.concat(id) : list.filter(function (x) { return x !== id; });
        write(WISH_KEY, list);
        document.querySelectorAll('.btn--wishlist[data-id="' + id + '"]').forEach(function (b) {
          b.classList.toggle('is-added', added); b.classList.toggle('not-added', !added);
        });
        document.querySelectorAll('.s-product-card-wishlist-btn[data-id="' + id + '"]').forEach(function (b) {
          b.classList.toggle('s-product-card-wishlist-added', added); b.classList.toggle('not-added', !added);
        });
        toast(added ? 'أُضيف للمفضلة' : 'أُزيل من المفضلة');
        emit(added ? 'wishlist::added' : 'wishlist::removed', {}, id);
      },
      event: {
        onAdded: function (cb) { on('wishlist::added', cb); },
        onRemoved: function (cb) { on('wishlist::removed', cb); }
      }
    },
    comment: {event: {onAdded: function () {}}},
    form: {
      onSubmit: function (action, event) {
        if (event && event.preventDefault) event.preventDefault();
        var form = event && event.target && (event.target.closest ? event.target.closest('form') : event.target);
        if (action === 'cart.addItem' && form) {
          var data = new FormData(form);
          salla.cart.addItem({id: Number(data.get('id')), quantity: Number(data.get('quantity')) || 1}, form);
        }
        return false;
      }
    },
    product: {
      fetch: function (params) {
        params = params || {};
        var value = params.source_value, list;
        if (params.source === 'selected') {
          list = [].concat(value || []).map(Number).map(byId).filter(Boolean);
        } else if (params.source === 'related') {
          var current = byId(value);
          list = PRODUCTS.filter(function (p) { return p.id !== Number(value) && !p.bundle; });
          if (current) {
            list = list.filter(function (p) { return p.cat !== current.cat; })
              .concat(list.filter(function (p) { return p.cat === current.cat; }));
          }
        } else if (params.source === 'sales') {
          list = PRODUCTS.slice().sort(function (a, b) { return b.reviews - a.reviews; });
        } else {
          list = PRODUCTS.slice();
        }
        if (params.limit) list = list.slice(0, params.limit);
        return new Promise(function (resolve) {
          setTimeout(function () { resolve({data: list.map(apiProduct)}); }, 250);
        });
      },
      getPrice: function (data) {
        var id = Number(data && data.get ? data.get('id') : 0) || getPath(P.config, 'page.id');
        var p = byId(id);
        setTimeout(function () {
          if (!p) return emit('product::price.updated.failed', {});
          emit('product::price.updated', {data: {
            price: p.price, regular_price: p.regular, has_sale_price: p.regular > p.price, sku: '', barcode: ''
          }});
        }, 150);
        return Promise.resolve();
      },
      event: {
        onPriceUpdated: function (cb) { on('product::price.updated', cb); },
        onPriceUpdateFailed: function (cb) { on('product::price.updated.failed', cb); }
      }
    },
    cart: {
      addItem: function (item, form) {
        if (typeof FormData !== 'undefined' && item instanceof FormData) {
          item = {id: item.get('id'), quantity: item.get('quantity')};
        }
        var id = Number(item.id), qty = Math.max(1, Number(item.quantity) || 1);
        var buttons = form ? form.querySelectorAll('salla-add-product-button button') : [];
        buttons.forEach(function (b) { b.classList.add('is-loading'); b.disabled = true; });
        return new Promise(function (resolve) {
          setTimeout(function () {
            buttons.forEach(function (b) { b.classList.remove('is-loading'); b.disabled = false; });
            var line = cart.items.filter(function (l) { return l.product_id === id; })[0];
            if (line) line.quantity = Math.min(99, line.quantity + qty);
            else { line = {id: cart.next++, product_id: id, quantity: qty}; cart.items.push(line); }
            saveCart();
            var response = {data: {cart: summary(), googleTags: {event: 'addToCart'}}};
            emit('cart::item.added', response, id);
            emit('Product Added', [{cart_item_id: line.id, product_id: id}]);
            emit('cart::updated', summary());
            resolve(response);
          }, 420);
        });
      },
      quickAdd: function (id, quantity) { return salla.cart.addItem({id: id, quantity: quantity || 1}); },
      submit: function () { location.href = 'checkout.html'; },
      latest: function () { return Promise.resolve({data: {cart: summary()}}); },
      api: {
        details: function () {
          var s = summary(); s.items = cartItems();
          return Promise.resolve({data: {cart: s}});
        }
      },
      setQuantity: function (lineId, qty) {
        cart.items = cart.items.map(function (l) { if (l.id === lineId) l.quantity = qty; return l; }).filter(function (l) { return l.quantity > 0; });
        saveCart(); emit('cart::updated', summary());
      },
      event: {
        onUpdated: function (cb) { on('cart::updated', cb); },
        onItemAdded: function (cb) { on('cart::item.added', cb); },
        onItemAddedFailed: function (cb) { on('cart::item.added.failed', cb); },
        onLatestFetched: function (cb) { on('cart::latest.fetched', cb); }
      }
    },
    api: {
      request: function (url) {
        if (/^offers\/product\//.test(url)) {
          return Promise.resolve({data: TIERS.length ? [{
            id: 7, type: 'discounts_table',
            details: {apply_to: 'all', discounts: TIERS.map(function (t) { return {quantity: t.quantity, percentage: t.percentage, discounted_amount: null}; })}
          }] : []});
        }
        return Promise.resolve({data: []});
      },
      withoutNotifier: function (fn) { return fn(); },
      component: { getMenus: function () { return Promise.resolve({data: P.menus || []}); } }
    }
  };
  window.salla = salla;
  window.Salla = salla;

  // The cart as Salla would report it once the page loads.
  domReady.then(function () { setTimeout(function () { emit('cart::updated', summary()); }, 120); });

  /* --------------------------------------------------------- components */
  // Elements written in the page are connected before their children are parsed: wait for the page.
  var whenParsed = function (fn) {
    if (document.readyState === 'loading') domReady.then(fn); else fn();
  };
  var define = function (name, proto) {
    if (customElements.get(name)) return;
    class PreviewElement extends HTMLElement {}
    Object.keys(proto || {}).forEach(function (k) { PreviewElement.prototype[k] = proto[k]; });
    // like Salla's components, mark the element "hydrated" once drawn (the theme hides loading placeholders then)
    var drawn = PreviewElement.prototype.connectedCallback;
    PreviewElement.prototype.connectedCallback = function () {
      var self = this;
      if (drawn) drawn.call(this);
      whenParsed(function () { self.classList.add('hydrated'); });
    };
    customElements.define(name, PreviewElement);
  };
  var once = function (fn) {
    return function () {
      var self = this;
      if (self.__ikDone) return;
      self.__ikDone = true;
      whenParsed(function () { fn.call(self); });
    };
  };

  // Components that render nothing in the preview.
  ['salla-trust-badges', 'salla-apps-icons', 'salla-bullet-delivery-tag', 'salla-login-modal', 'salla-offer-modal',
    'salla-quick-order', 'salla-offer', 'salla-conditional-offer', 'salla-count-down', 'salla-progress-bar',
    'salla-free-shipping-tag', 'salla-localization-modal', 'salla-metadata', 'salla-gifting', 'salla-product-options',
    'salla-scopes', 'salla-filters', 'salla-social', 'salla-loyalty', 'salla-tiered-offer', 'salla-quick-buy',
    'salla-modal', 'salla-swiper'].forEach(function (name) {
    define(name, {
      connectedCallback: function () { this.style.display = 'none'; },
      open: function () {}, close: function () {}
    });
  });

  // Add ?fbt=0 to the address to see the page as a new store does: Salla has no suggestions yet,
  // so the theme draws the block itself.
  define('salla-bought-together', {
    connectedCallback: once(function () {
      var self = this;
      var limit = Math.min(4, Number(this.getAttribute('limit')) || 3);
      var id = Number(getPath(P.config, 'page.id'));
      var off = /[?&]fbt=0\b/.test(location.search) || !getPath(P.config, 'store.settings.product.bought_together');
      this.classList.add('s-bought-together-entry');
      this.innerHTML = '<div class="s-bought-together-skeleton" style="height:180px"></div>';
      setTimeout(function () {
        var main = byId(id);
        if (off || !main) { self.innerHTML = ''; return; }
        var items = [main].concat(PRODUCTS.filter(function (p) { return p.id !== id && !p.bundle && p.cat !== main.cat; }).slice(0, limit));
        var selected = items.map(function (p) { return p.id; });
        var total = function () {
          return money(items.filter(function (p) { return selected.indexOf(p.id) !== -1; })
            .reduce(function (sum, p) { return sum + p.price; }, 0));
        };
        self.innerHTML = '<div class="s-bought-together-header"><h3 class="s-bought-together-title">' + esc(salla.lang.get('pages.products.bought_together_title')) +
          '</h3><p class="s-bought-together-subtitle">' + esc(salla.lang.get('pages.products.bought_together_subtitle')) + '</p></div>' +
          '<div class="s-bought-together-list">' + items.map(function (p) {
            return '<div class="s-bought-together-item" data-id="' + p.id + '"><label class="s-bought-together-checkbox-label">' +
              '<input type="checkbox" class="s-bought-together-checkbox" checked><span class="s-bought-together-checkmark"></span></label>' +
              '<a class="s-bought-together-item-link" href="' + esc(p.url) + '"><img class="s-bought-together-item-img" src="' + esc(p.image) +
              '" alt="' + esc(p.name) + '" loading="lazy"><span class="s-bought-together-item-name">' + esc(p.name) + '</span></a>' +
              '<span class="s-bought-together-item-price">' + money(p.price) + '</span></div>';
          }).join('') + '</div>' +
          '<salla-button class="s-bought-together-btn"><span>' + esc(salla.lang.get('pages.products.buy_together_for')) + ' ' + total() + '</span></salla-button>';
        var button = self.querySelector('.s-bought-together-btn button');
        var paint = function () {
          button.querySelector('span').textContent = salla.lang.get('pages.products.buy_together_for') + ' ' + total();
          button.disabled = !selected.length;
        };
        self.querySelectorAll('.s-bought-together-item').forEach(function (row) {
          var pid = Number(row.dataset.id);
          row.querySelector('input').addEventListener('change', function (e) {
            selected = e.target.checked ? selected.concat(pid) : selected.filter(function (x) { return x !== pid; });
            row.classList.toggle('s-bought-together-item--unchecked', !e.target.checked);
            paint();
          });
        });
        button.addEventListener('click', function () {
          if (!selected.length || button.disabled) return;
          button.disabled = true;
          button.classList.add('is-loading');
          selected.reduce(function (chain, pid) {
            return chain.then(function () { return salla.cart.addItem({id: pid, quantity: 1}); });
          }, Promise.resolve()).then(function () { button.classList.remove('is-loading'); paint(); });
        });
      }, 700);
    })
  });

  define('salla-button', {
    connectedCallback: once(function () {
      var type = this.getAttribute('type') || 'button';
      var shape = this.getAttribute('shape') || 'btn';
      var fill = this.getAttribute('fill') || 'solid';
      var color = this.getAttribute('color') || 'primary';
      this.classList.add('s-button-wrap');
      this.innerHTML = '<button type="' + esc(type) + '" class="s-button-element s-button-' + esc(shape) +
        ' s-button-' + esc(fill) + ' s-button-' + esc(color) + '"' +
        (this.getAttribute('aria-label') ? ' aria-label="' + esc(this.getAttribute('aria-label')) + '"' : '') + '>' +
        this.innerHTML + '</button>';
      var wish = read(WISH_KEY, []);
      var id = Number(this.dataset.id);
      if (id && wish.indexOf(id) !== -1) {
        if (this.classList.contains('btn--wishlist')) this.classList.add('is-added');
        if (this.classList.contains('s-product-card-wishlist-btn')) this.classList.add('s-product-card-wishlist-added');
      }
    })
  });

  define('salla-add-product-button', {
    connectedCallback: once(function () {
      var self = this;
      var label = this.innerHTML.trim() || salla.lang.get('pages.cart.add_to_cart');
      var isSubmit = this.getAttribute('type') === 'submit';
      var status = this.getAttribute('product-status') || 'sale';
      var out = status !== 'sale';
      // same classes as Salla's button: fill="outline" gives s-button-outline s-button-primary-outline
      var look = out ? 's-button-outline s-button-light-outline s-button-light'
        : (this.getAttribute('fill') === 'outline' ? 's-button-outline s-button-primary-outline' : 's-button-solid s-button-primary');
      this.innerHTML = '<div class="s-button-wrap s-add-product-button-main">' +
        '<button type="' + (isSubmit && !out ? 'submit' : 'button') + '" class="s-button-element s-button-btn ' +
        look + ' s-button-wide"' +
        (out ? ' disabled' : '') + '><span class="s-button-text">' +
        (out ? esc(salla.lang.get('pages.products.out_of_stock')) : label) + '</span></button></div>';
      if (!isSubmit && !out) {
        this.querySelector('button').addEventListener('click', function (e) {
          e.preventDefault();
          var btn = this;
          btn.classList.add('is-loading'); btn.disabled = true;
          salla.cart.addItem({id: Number(self.getAttribute('product-id')), quantity: 1}).then(function () {
            btn.classList.remove('is-loading'); btn.disabled = false;
          });
        });
      }
    })
  });

  define('salla-quantity-input', {
    connectedCallback: once(function () {
      var self = this;
      var max = Number(this.getAttribute('max')) || 99;
      var value = Math.max(1, Number(this.getAttribute('value')) || 1);
      this.classList.add('s-quantity-input');
      this.innerHTML = '<div class="s-quantity-input-container">' +
        '<button type="button" class="s-quantity-input-increase-button s-quantity-input-button" aria-label="زيادة الكمية">' + ICON.plus + '</button>' +
        '<input class="s-quantity-input-input" type="number" inputmode="numeric" readonly min="1" max="' + max + '" name="' +
        esc(this.getAttribute('name') || 'quantity') + '" value="' + value + '" aria-label="' + esc(this.getAttribute('aria-label') || 'الكمية') + '">' +
        '<button type="button" class="s-quantity-input-decrease-button s-quantity-input-button" aria-label="تقليل الكمية">' + ICON.minus + '</button></div>';
      this.__input = this.querySelector('input');
      this.__max = max;
      this.querySelector('.s-quantity-input-increase-button').addEventListener('click', function () { self.increase(); });
      this.querySelector('.s-quantity-input-decrease-button').addEventListener('click', function () { self.decrease(); });
    }),
    componentOnReady: function () { return Promise.resolve(this); },
    setValue: function (v, fire) {
      if (!this.__input) return Promise.resolve();
      var value = Math.min(this.__max, Math.max(1, Math.floor(Number(v)) || 1));
      var changed = String(value) !== this.__input.value;
      this.__input.value = value;
      if (fire !== false && changed) {
        var input = this.__input;
        clearTimeout(this.__t);
        this.__t = setTimeout(function () {
          input.dispatchEvent(new CustomEvent('change', {bubbles: true, detail: {quantity: value}}));
        }, 100);
      }
      return Promise.resolve();
    },
    increase: function () { return this.setValue(Number(this.__input.value) + 1); },
    decrease: function () { return this.setValue(Number(this.__input.value) - 1); }
  });

  define('salla-slider', {
    connectedCallback: once(function () {
      var self = this;
      var items = this.querySelector('[slot="items"]');
      var thumbs = this.querySelector('[slot="thumbs"]');
      if (!items) return;
      var main = document.createElement('div');
      main.className = 'ik-pv-gallery__main';
      var track = document.createElement('div');
      track.className = 'ik-pv-gallery__track';
      Array.prototype.slice.call(items.children).forEach(function (slide) { track.appendChild(slide); });
      items.remove();
      main.appendChild(track);
      // badges and buttons that sit on the picture
      Array.prototype.slice.call(this.children).forEach(function (child) {
        if (child !== thumbs && child !== main) main.appendChild(child);
      });
      var slides = Array.prototype.slice.call(track.children);
      var dots = document.createElement('div');
      dots.className = 'ik-pv-gallery__dots';
      dots.innerHTML = slides.length > 1 ? slides.map(function () { return '<span></span>'; }).join('') : '';
      main.appendChild(dots);
      this.insertBefore(main, this.firstChild);
      this.classList.add('ik-pv-gallery');
      var thumbItems = thumbs ? Array.prototype.slice.call(thumbs.children) : [];
      if (thumbs) thumbs.classList.add('ik-pv-gallery__thumbs');
      var setActive = function (i) {
        Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('is-on', k === i); });
        thumbItems.forEach(function (t, k) { t.classList.toggle('swiper-slide-thumb-active', k === i); });
        self.dispatchEvent(new CustomEvent('slideChange', {detail: {activeIndex: i}}));
      };
      thumbItems.forEach(function (t, k) {
        t.addEventListener('click', function () {
          var s = slides[k];
          if (s) track.scrollTo({left: s.offsetLeft - track.offsetLeft, behavior: 'smooth'});
          setActive(k);
        });
      });
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) { if (e.isIntersecting && e.intersectionRatio > 0.6) setActive(slides.indexOf(e.target)); });
        }, {root: track, threshold: [0.6]});
        slides.forEach(function (s) { io.observe(s); });
      }
      setActive(0);
    })
  });

  define('salla-rating-stars', {
    connectedCallback: once(function () {
      var value = Number(this.getAttribute('value')) || 0;
      var reviews = this.getAttribute('reviews');
      this.innerHTML = '<span class="ik-pv-stars"><span class="ik-pv-stars__icons" style="--ik-fill:' + Math.round(value / 5 * 100) +
        '%" aria-hidden="true">★★★★★</span><b>' + value.toFixed(1) + '</b>' +
        (reviews ? '<span class="ik-pv-stars__count">' + esc(reviews) + ' تقييم</span>' : '') + '</span>';
    })
  });

  define('salla-installment', {
    connectedCallback: once(function () {
      var self = this;
      var paint = function (price) {
        self.innerHTML = '<div class="ik-pv-inst"><div class="ik-pv-inst__text"><b>قسّمها على 4 دفعات بدون فوائد</b><span>' +
          money(r2(price / 4)) + ' كل دفعة · متوافق مع الشريعة</span></div><div class="ik-pv-inst__chips"><span>تابي</span><span>تمارا</span></div></div>';
      };
      paint(Number(this.getAttribute('price')) || 0);
      on('product::price.updated', function (res) { paint(Number(res && res.data && res.data.price) || 0); });
    })
  });

  define('salla-payments', {
    connectedCallback: once(function () {
      this.innerHTML = '<ul class="ik-pv-pay">' + ['مدى', 'Apple Pay', 'فيزا', 'ماستركارد', 'STC Pay', 'تابي', 'تمارا']
        .map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul>';
    })
  });

  var openSearch = function () {
    var layer = document.querySelector('.ik-pv-search');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'ik-pv-search';
      layer.innerHTML = '<form class="ik-pv-search__box" action="category.html"><input name="q" type="search" placeholder="ابحث عن عشبة، زيت، عسل…" aria-label="بحث">' +
        '<button type="submit" aria-label="بحث">' + ICON.search + '</button><button type="button" class="ik-pv-search__close" aria-label="إغلاق">' + ICON.close + '</button></form>';
      document.body.appendChild(layer);
      layer.addEventListener('click', function (e) { if (e.target === layer || e.target.closest('.ik-pv-search__close')) layer.classList.remove('is-on'); });
    }
    layer.classList.add('is-on');
    setTimeout(function () { layer.querySelector('input').focus(); }, 50);
  };
  on('search::open', openSearch);
  on('login::open', function () { toast('تسجيل الدخول يعمل في المتجر على سلة'); });
  on('scopes::open', function () {});

  define('salla-search', {
    connectedCallback: once(function () {
      if (!this.hasAttribute('inline')) { this.style.display = 'none'; return; }
      // same structure as Salla's inline search: icon, field and the action button inside one wrapper
      this.innerHTML = '<form class="s-search-container s-search-inline" action="category.html"><div class="s-search-input-wrapper">' +
        '<span class="s-search-icon-wrap"><span class="s-search-icon">' + ICON.search + '</span></span>' +
        '<input class="s-search-input" name="q" type="search" placeholder="ابحث عن عشبة، زيت، عسل…" aria-label="بحث">' +
        '<div class="s-search-action"><button type="submit" class="s-button-element s-button-btn s-button-solid s-button-primary" aria-label="بحث">' + ICON.search + '</button></div></div></form>';
    })
  });

  define('salla-cart-summary', {
    connectedCallback: once(function () {
      var icon = this.querySelector('[slot="icon"]');
      // same structure as Salla's cart summary: icon, count, then the amount
      this.innerHTML = '<a href="cart.html" class="s-cart-summary-wrapper" aria-label="السلة"><div id="s-cart-icon" class="s-cart-summary-icon"></div>' +
        '<span class="s-cart-summary-count" hidden>0</span><p class="s-cart-summary-content"><b class="s-cart-summary-total"></b></p></a>';
      if (icon) this.querySelector('.s-cart-summary-icon').appendChild(icon);
      var self = this;
      var paint = function (s) {
        var c = self.querySelector('.s-cart-summary-count');
        c.textContent = s.count > 99 ? '99+' : s.count;
        c.hidden = !s.count;
        self.querySelector('.s-cart-summary-total').textContent = s.count ? money(s.total) : '';
      };
      paint(summary());
      on('cart::updated', paint);
    }),
    animateToCart: function () {
      var self = this;
      self.classList.remove('ik-pv-bump');
      void self.offsetWidth;
      self.classList.add('ik-pv-bump');
      return Promise.resolve();
    }
  });

  define('salla-user-menu', {
    connectedCallback: once(function () {
      this.innerHTML = '<button type="button" class="ik-nav__btn ik-pv-user" aria-label="حسابي">' + ICON.user + '</button>';
      this.querySelector('button').addEventListener('click', function () { emit('login::open'); });
    })
  });

  define('salla-breadcrumb', {
    connectedCallback: once(function () {
      var crumbs = P.breadcrumbs || [];
      this.innerHTML = '<ol class="ik-pv-crumbs">' + crumbs.map(function (c, i) {
        return '<li>' + (c.url && i < crumbs.length - 1 ? '<a href="' + esc(c.url) + '">' + esc(c.name) + '</a>' : '<span>' + esc(c.name) + '</span>') + '</li>';
      }).join('') + '</ol>';
    })
  });

  define('salla-social-share', {
    connectedCallback: once(function () {
      this.innerHTML = '<button type="button" class="ik-pv-round" aria-label="مشاركة">' + ICON.share + '</button>';
      this.querySelector('button').addEventListener('click', function () {
        if (navigator.share) { navigator.share({title: document.title, url: location.href}).catch(function () {}); return; }
        if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { toast('تم نسخ الرابط'); });
      });
    })
  });

  define('salla-menu', {
    connectedCallback: once(function () {
      var links = ['من نحن', 'الشحن والتوصيل', 'الاسترجاع والاستبدال', 'سياسة الخصوصية', 'الأسئلة الشائعة'];
      this.innerHTML = '<ul class="ik-pv-links' + (this.hasAttribute('topnav') ? ' is-top' : '') + '">' +
        links.map(function (l) { return '<li><a href="#">' + l + '</a></li>'; }).join('') + '</ul>';
    })
  });

  define('salla-contacts', {
    connectedCallback: once(function () {
      var wa = (P.store && P.store.whatsapp) || '';
      if (this.hasAttribute('is-header')) {
        this.innerHTML = '<span class="ik-pv-contact-top">واتساب: <span dir="ltr">' + esc(wa) + '</span></span>';
        return;
      }
      this.innerHTML = '<h3>تواصل معنا</h3><ul class="ik-pv-links"><li>واتساب: <span dir="ltr">' + esc(wa) + '</span></li><li>من الأحد إلى الخميس، 9 ص – 9 م</li></ul>';
    })
  });

  var productCard = function (p) {
    var json = {
      id: p.id, name: p.short || p.name, url: p.url, image: {url: p.image, alt: p.short || p.name},
      price: p.price, sale_price: p.regular > p.price ? p.price : 0, regular_price: p.regular,
      is_on_sale: p.regular > p.price, rating: {stars: p.stars}, status: 'sale', type: 'product',
      promotion_title: p.promo === 'جديد' ? 'جديد' : '', add_to_cart_label: 'أضف إلى السلة', quantity: 40,
      subtitle: p.bundle ? p.contents : ''
    };
    return '<custom-salla-product-card product="' + esc(JSON.stringify(json)) + '"></custom-salla-product-card>';
  };

  // Same wrapper classes as Salla's salla-products-list, so the theme's grid rules apply here too.
  define('salla-products-list', {
    connectedCallback: once(function () {
      var limit = Number(this.getAttribute('limit')) || 0;
      var q = new URLSearchParams(location.search).get('q');
      var list = PRODUCTS.filter(function (p) { return !q || (p.name + ' ' + p.cat).indexOf(q) !== -1; });
      if (limit) list = list.slice(0, limit);
      var kind = this.hasAttribute('filters-results') ? 's-products-list-filters-results' : 's-products-list-vertical-cards';
      this.innerHTML = list.length
        ? '<div class="s-products-list-wrapper ' + kind + '">' + list.map(productCard).join('') + '</div>'
        : '<p class="ik-pv-empty">ما لقينا منتجات بهذا الاسم.</p>';
    })
  });

  // Slides carry Salla's s-products-slider-card class; arrows scroll a screenful on laptops.
  define('salla-products-slider', {
    connectedCallback: once(function () {
      var source = this.getAttribute('source') || '';
      var value = this.getAttribute('source-value') || '';
      var chosen = [];
      try { chosen = [].concat(JSON.parse(value || '[]')).map(Number); } catch (e) { chosen = []; }
      var list;
      if (source === 'selected') {
        // the merchant's own pick, in the order chosen
        list = chosen.map(function (id) { return PRODUCTS.find(function (p) { return p.id === id; }); }).filter(Boolean);
      } else {
        // related products leave out the one on screen; the home rows leave out bundles, which have their own row
        var current = Number(value);
        list = PRODUCTS.filter(function (p) { return p.id !== current && !(source && p.bundle); });
        if (source === 'offers') list = list.filter(function (p) { return p.regular > p.price; });
        if (source === 'best') list = list.slice().sort(function (a, b) { return b.reviews - a.reviews; });
      }
      list = list.slice(0, 10);
      var sub = this.getAttribute('sub-title') || '';
      var arrow = function (dir, label, path) {
        return '<button type="button" class="ik-pv-arrow" data-dir="' + dir + '" aria-label="' + label + '">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg></button>';
      };
      this.innerHTML = '<div class="ik-section-head"><div class="ik-section-head__text"><h2 class="ik-section-head__title">' + esc(this.getAttribute('block-title') || '') + '</h2>' +
        (sub ? '<p class="ik-section-head__sub">' + esc(sub) + '</p>' : '') + '</div>' +
        '<div class="ik-pv-head-end"><a class="ik-link" href="' + esc(this.getAttribute('display-all-url') || 'category.html') + '">عرض الكل</a>' +
        '<span class="ik-pv-arrows">' + arrow('prev', 'السابق', 'M9 6l6 6-6 6') + arrow('next', 'التالي', 'M15 6l-6 6 6 6') + '</span></div></div>' +
        '<div class="ik-pv-row s-products-slider-wrapper">' + list.map(function (p) {
          return '<div class="s-products-slider-card swiper-slide">' + productCard(p) + '</div>';
        }).join('') + '</div>';
      var row = this.querySelector('.ik-pv-row');
      this.querySelectorAll('.ik-pv-arrow').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var rtl = getComputedStyle(row).direction === 'rtl';
          var step = row.clientWidth * (btn.dataset.dir === 'next' ? 1 : -1);
          row.scrollBy({left: rtl ? -step : step, behavior: 'smooth'});
        });
      });
    })
  });

  define('salla-comments', {
    connectedCallback: once(function () {
      var p = byId(this.getAttribute('item-id')) || {stars: 4.8, reviews: 0};
      var dist = [84, 11, 3, 1, 1];
      this.innerHTML = '<section class="container ik-pv-reviews"><div class="ik-pv-reviews__card">' +
        '<div class="ik-pv-reviews__head"><h2>تقييمات العملاء</h2><a href="#" class="ik-link">اكتب تقييمك</a></div>' +
        '<div class="ik-pv-reviews__sum"><div class="ik-pv-reviews__avg"><b>' + Number(p.stars).toFixed(1) + '</b><span class="ik-pv-stars__icons" style="--ik-fill:' +
        Math.round(p.stars / 5 * 100) + '%">★★★★★</span><small>' + p.reviews + ' تقييم</small></div><div class="ik-pv-reviews__bars">' +
        dist.map(function (w, i) { return '<div><span>' + (5 - i) + '</span><i><em style="width:' + w + '%"></em></i></div>'; }).join('') +
        '</div></div>' +
        [['نورة', 'منتج ممتاز ورائحته طبيعية، لاحظت الفرق من ثاني أسبوع. التغليف مرتب والتوصيل سريع.'],
         ['عبدالله', 'طلبت قطعتين بالخصم ووصلت خلال يومين، الجودة نفس الوصف بالضبط.']].map(function (r) {
          return '<article class="ik-pv-review"><div><b>' + r[0] + '</b><span class="ik-pv-stars__icons" style="--ik-fill:100%">★★★★★</span></div><p>' + r[1] + '</p><small>شراء موثّق</small></article>';
        }).join('') + '</div></section>';
    })
  });

  /* --------------------------------------------------- cart & checkout pages */
  domReady.then(function () {
    var cartPage = document.getElementById('ik-preview-cart');
    if (cartPage) {
      var paint = function () {
        var items = cartItems(), s = summary();
        if (!items.length) {
          cartPage.innerHTML = '<div class="ik-pv-empty-cart"><h1>سلتك فاضية</h1><p>اختر منتجاتك وارجع هنا لإتمام الطلب.</p><a class="ik-pv-btn" href="index.html">تسوّق الآن</a></div>';
          return;
        }
        var ship = s.free_shipping_bar;
        cartPage.innerHTML = '<h1 class="ik-pv-title">سلة المشتريات</h1>' +
          (ship ? '<div class="ik-ship' + (ship.has_free_shipping ? ' is-reached' : '') + '"><div class="ik-ship__text">' + ICON.truck + '<span>' +
            (ship.has_free_shipping ? 'مبروك! طلبك مؤهل للشحن المجاني' : 'أضف ' + money(ship.remaining) + ' لسلتك واحصل على شحن مجاني') +
            '</span></div><div class="ik-ship__bar"><span style="width:' + ship.percent + '%"></span></div></div>' : '') +
          '<ul class="ik-pv-cart">' + items.map(function (it) {
            var pct = pctFor(it.quantity);
            return '<li><a href="' + esc(it.url) + '"><img src="' + esc(it.product_image) + '" alt=""></a><div class="ik-pv-cart__info"><a href="' + esc(it.url) + '">' +
              esc(it.product_name) + '</a>' + (pct ? '<span class="ik-pv-cart__deal">خصم الكمية ' + pct + '٪</span>' : '') +
              '<div class="ik-pv-cart__row"><div class="ik-pv-cart__qty"><button data-q="1" data-id="' + it.id + '" aria-label="زيادة">' + ICON.plus + '</button><b>' + it.quantity +
              '</b><button data-q="-1" data-id="' + it.id + '" aria-label="تقليل">' + ICON.minus + '</button></div><div class="ik-pv-cart__price"><b>' + money(it.total) + '</b>' +
              (pct ? '<s>' + money(r2(it.price * it.quantity)) + '</s>' : '') + '</div></div></div><button class="ik-pv-cart__del" data-del="' + it.id + '" aria-label="حذف">' + ICON.trash + '</button></li>';
          }).join('') + '</ul>' +
          '<div class="ik-pv-total"><div><span>المجموع</span><b>' + money(s.total + s.discount) + '</b></div>' +
          (s.discount ? '<div class="is-save"><span>خصم الكمية</span><b>− ' + money(s.discount) + '</b></div>' : '') +
          '<div><span>الشحن</span><b>' + (ship && ship.has_free_shipping ? 'مجاني' : 'يُحسب عند الدفع') + '</b></div>' +
          '<div class="is-grand"><span>الإجمالي</span><b>' + money(s.total) + '</b></div>' +
          '<a class="ik-pv-btn" href="checkout.html">إتمام الطلب</a><a class="ik-pv-btn ik-pv-btn--ghost" href="index.html">متابعة التسوق</a></div>';
      };
      cartPage.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        var line = cart.items.filter(function (l) { return l.id === Number(b.dataset.id || b.dataset.del); })[0];
        if (!line) return;
        salla.cart.setQuantity(line.id, b.dataset.del ? 0 : Math.min(99, line.quantity + Number(b.dataset.q)));
        paint();
      });
      paint();
    }
    var checkout = document.getElementById('ik-preview-checkout');
    if (checkout) {
      var s = summary();
      checkout.innerHTML = '<div class="ik-pv-empty-cart"><h1>هنا تبدأ صفحة الدفع في سلة</h1><p>في المتجر الفعلي ينتقل العميل لصفحة الدفع الآمنة من سلة: العنوان، الشحن، والدفع بمدى وApple Pay وتابي وتمارا.</p>' +
        (s.count ? '<p class="ik-pv-sum">' + pieces(s.count) + ' · الإجمالي ' + money(s.total) + '</p>' : '') +
        '<a class="ik-pv-btn" href="index.html">رجوع للمتجر</a></div>';
    }
  });
})();
