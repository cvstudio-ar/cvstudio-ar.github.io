const sessionKey = 'cvstudio.demo-monzon.welcome.v1';
const duration = 1700;

export function showWelcome(overlay, heroImage, logo) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, 'seen');
  } catch {
    // The welcome still works when the browser blocks session storage.
  }

  overlay.querySelector('.welcome-background').src = heroImage;
  overlay.querySelector('.welcome-logo').src = logo;
  const track = overlay.querySelector('.welcome-track');
  const percent = overlay.querySelector('.welcome-percent');
  let start;
  let frame;
  let pause;
  let leaving = false;

  function hide() {
    if (leaving) return;
    leaving = true;
    window.cancelAnimationFrame(frame);
    window.clearTimeout(pause);
    window.removeEventListener('pointerdown', hide);
    window.removeEventListener('keydown', hide);
    overlay.classList.add('welcome-finished', 'welcome-leaving');
    window.setTimeout(() => { overlay.hidden = true; }, 270);
  }

  function advance(now) {
    start ??= now;
    const progress = Math.min((now - start) / duration, 1);
    track.style.setProperty('--weld-progress', progress);
    const label = Math.floor(progress * 100) + ' %';
    if (percent.textContent !== label) percent.textContent = label;
    if (progress < 1) {
      frame = window.requestAnimationFrame(advance);
    } else {
      overlay.classList.add('welcome-finished');
      pause = window.setTimeout(hide, 95);
    }
  }

  overlay.hidden = false;
  window.addEventListener('pointerdown', hide);
  window.addEventListener('keydown', hide);
  frame = window.requestAnimationFrame(advance);
}
