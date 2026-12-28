(() => {
  'use strict';

  const hero = document.querySelector('.commercial-hero');
  if (!hero) return;
  let promotion = null;
  let snow = null;
  let decoration = null;
  let stylesheet = null;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width: 700px)');
  const localDay = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const money = new Intl.NumberFormat('es-AR', {
    style: 'currency', currency: 'ARS', maximumFractionDigits: 0
  });
  let campaign = null;
  let loading = false;
  let revision = '';

  function render() {
    const today = localDay.format(new Date());
    const active = campaign && (!campaign.starts_on || campaign.starts_on <= today)
      && (!campaign.ends_on || campaign.ends_on >= today);
    const decorated = Boolean(active && campaign.decoration_enabled);
    const offered = Boolean(active && campaign.offer_enabled);
    if ((decorated || offered) && !stylesheet) {
      stylesheet = document.createElement('link');
      stylesheet.rel = 'stylesheet';
      stylesheet.href = '/css/season-campaign.css?v=navidad-2026';
      document.head.append(stylesheet);
    }
    if (decorated && !decoration) {
      hero.insertAdjacentHTML('afterbegin', '<div class="season-decor" aria-hidden="true"><div class="season-glow"></div></div><div class="season-snow" aria-hidden="true"></div>');
      decoration = hero.querySelector('.season-decor');
      snow = hero.querySelector('.season-snow');
    } else if (!decorated && decoration) {
      decoration.remove();
      snow.remove();
      decoration = snow = null;
    }
    hero.classList.toggle('season-decorated', decorated);
    if (offered && !promotion) {
      hero.querySelector('.hero-actions').insertAdjacentHTML('beforebegin', `
        <section class="season-promotion" aria-labelledby="season-offer-title">
          <p class="season-kicker">PROMOCIÓN NAVIDEÑA</p>
          <h2 id="season-offer-title"><span data-season-title></span> <strong data-season-price></strong></h2>
          <p class="season-description" data-season-description></p>
          <a class="season-cta" data-cro-event="season_christmas_whatsapp" data-service="Desarrollo web personalizado" target="_blank" rel="noopener noreferrer">Solicitá tu web <span aria-hidden="true">→</span></a>
          <p class="season-terms">El dominio propio se renueva cada año. Promoción para webs personalizadas.</p>
        </section>`);
      promotion = hero.querySelector('.season-promotion');
      revision = '';
    } else if (!offered && promotion) {
      promotion.remove();
      promotion = null;
    }
    if (!decorated && !offered && stylesheet) {
      stylesheet.remove();
      stylesheet = null;
    }
    if (offered && revision !== campaign.updated_at) {
      const price = money.format(campaign.price).replace(/\s/g, '');
      promotion.querySelector('[data-season-title]').textContent = campaign.title;
      promotion.querySelector('[data-season-price]').textContent = price;
      promotion.querySelector('[data-season-description]').textContent = campaign.description;
      const message = `¡Hola, CVStudio! Me interesa la promoción navideña de desarrollo web personalizado por ${price}. Quisiera recibir más información`;
      promotion.querySelector('a').href = 'https://wa.me/5492964652318?text=' + encodeURIComponent(message);
      revision = campaign.updated_at;
    }

    const count = decorated && campaign.snow_enabled && !motion.matches ? (phone.matches ? 15 : 30) : 0;
    if (!snow || snow.childElementCount === count) return;
    const flakes = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const flake = document.createElement('i');
      flake.style.setProperty('--x', `${Math.random() * 100}%`);
      flake.style.setProperty('--size', `${1 + Math.random() ** 2 * 5}px`);
      flake.style.setProperty('--opacity', String(.22 + Math.random() * .55));
      flake.style.setProperty('--speed', `${12 + Math.random() * 17}s`);
      flake.style.setProperty('--delay', `${-Math.random() * 26}s`);
      flake.style.setProperty('--drift', `${Math.random() * 75 - 37}px`);
      flakes.append(flake);
    }
    snow.replaceChildren(flakes);
  }

  async function refresh() {
    render();
    if (loading || document.hidden || !window.CVSTUDIO_SUPABASE_URL || !window.CVSTUDIO_SUPABASE_PUBLISHABLE_KEY) return;
    loading = true;
    try {
      const url = new URL('/rest/v1/cvstudio_season_campaign', window.CVSTUDIO_SUPABASE_URL);
      url.searchParams.set('select', 'decoration_enabled,snow_enabled,offer_enabled,title,price,description,starts_on,ends_on,updated_at');
      const response = await fetch(url, {
        headers: { apikey: window.CVSTUDIO_SUPABASE_PUBLISHABLE_KEY },
        cache: 'no-store',
        signal: AbortSignal.timeout(5000)
      });
      if (!response.ok) throw new Error('Campaign unavailable');
      [campaign = null] = await response.json();
    } catch {
      campaign = null;
    } finally {
      loading = false;
      render();
    }
  }

  motion.addEventListener('change', render);
  phone.addEventListener('change', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  // Check the schedule locally every 15 seconds without requesting the server.
  setInterval(render, 15000);
  setInterval(refresh, 120000);
  refresh();
})();
