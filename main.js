const landing = document.querySelector('#landing');
const video = landing.querySelector('.bg-video');
const burger = landing.querySelector('.burger');
const menu = landing.querySelector('#mobile-menu');
const overlay = landing.querySelector('.menu-overlay');
const logo = landing.querySelector('.logo');
const hero = landing.querySelector('.hero');
const stats = landing.querySelector('.stats');
const mobile = matchMedia('(max-width: 720px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function setMenu(open, restoreFocus = false) {
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menu.hidden = overlay.hidden = !open;
  document.body.classList.toggle('menu-open', open);
  logo.inert = hero.inert = stats.inert = open;
  if (open) menu.querySelector('a').focus();
  else if (restoreFocus) burger.focus();
}

burger.addEventListener('click', () => setMenu(menu.hidden, true));
overlay.addEventListener('click', () => setMenu(false, true));
menu.addEventListener('click', event => {
  if (event.target.closest('a')) setMenu(false, true);
});
mobile.addEventListener('change', () => { if (!mobile.matches) setMenu(false); });
document.addEventListener('keydown', event => {
  if (menu.hidden) return;
  if (event.key === 'Escape') setMenu(false, true);
  if (event.key !== 'Tab') return;
  const end = menu.lastElementChild;
  if (event.shiftKey && document.activeElement === burger) {
    event.preventDefault();
    end.focus();
  } else if (!event.shiftKey && document.activeElement === end) {
    event.preventDefault();
    burger.focus();
  }
});

function syncVideo() {
  const playing = document.body.classList.contains('landing-mode') && !reducedMotion.matches;
  if (playing) video.play().catch(() => {});
  else video.pause();
}
function onRouteChange() {
  if (!menu.hidden) setMenu(false);
  requestAnimationFrame(syncVideo);
}
window.addEventListener('hashchange', onRouteChange);
reducedMotion.addEventListener('change', syncVideo);
requestAnimationFrame(syncVideo);

const values = [...stats.querySelectorAll('[data-target]')];
function countUp(value, index) {
  const { target, decimals, suffix } = value.dataset;
  const duration = 1500 + index * 80;
  const start = performance.now() + 480 + index * 90;
  function update(now) {
    if (reducedMotion.matches) {
      value.textContent = Number(target).toFixed(Number(decimals)) + suffix;
      return;
    }
    const progress = Math.max(0, Math.min(1, (now - start) / duration));
    const eased = 1 - (1 - progress) ** 3;
    value.textContent = (Number(target) * eased).toFixed(Number(decimals)) + suffix;
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

if ('IntersectionObserver' in window && !reducedMotion.matches) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.intersectionRatio >= .25)) return;
    observer.disconnect();
    if (reducedMotion.matches) return;
    values.forEach((value, index) => {
      value.textContent = (0).toFixed(Number(value.dataset.decimals)) + value.dataset.suffix;
      countUp(value, index);
    });
  }, { threshold: .25 });
  observer.observe(stats);
}
