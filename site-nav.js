(() => {
  const header = document.querySelector('.hitop-header');
  if (!header) return;
  const menu = header.querySelector('.hitop-main-nav');
  const toggle = header.querySelector('.hitop-menu-toggle');
  if (!menu || !toggle) return;
  header.dataset.navReady = '';
  const setOpen = (open) => {
    menu.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    // 기존 매물 목록 높이 계산도 새 헤더 높이에 맞춰 갱신.
    window.dispatchEvent(new Event('resize'));
  };
  toggle.addEventListener('click', () => setOpen(!menu.classList.contains('is-open')));
  menu.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
  header.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  const media = matchMedia('(max-width: 960px)');
  media.addEventListener('change', () => setOpen(false));
  if (location.pathname === '/' || location.pathname === '/index.html') {
    const about = menu.querySelector('a[href="/#about"]');
    const update = () => location.hash === '#about'
      ? about?.setAttribute('aria-current', 'location')
      : about?.removeAttribute('aria-current');
    update();
    window.addEventListener('hashchange', update);
  }
})();
