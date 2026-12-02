import { defaultAboutImage, imageUrl } from './content.js?v=8';

export const differentialIcons = {
  measure: { label: 'Medición', path: 'M4 15 15 4l5 5L9 20zM12 7l2 2m-5 1 2 2m-5 1 2 2' },
  shield: { label: 'Garantía', path: 'M12 22s7-3 7-11V6l-7-3-7 3v5c0 8 7 11 7 11zm-3-10 2 2 4-4' },
  contact: { label: 'Atención', path: 'M4 11a8 8 0 0 1 16 0v5a3 3 0 0 1-3 3h-3m-10-8H3v5h4v-5zm16 0h1v5h-4v-5z' },
  tool: { label: 'Herramienta', path: 'M13 7a5 5 0 0 0-6 6l-4 4a2 2 0 0 0 3 3l5-5a5 5 0 0 0 6-6l-3 3-2-2 3-3z' }
};

const sessionKey = 'cvstudio.demo-monzon.about-open.v1';
const namespace = 'http://www.w3.org/2000/svg';

function difference(item) {
  const li = document.createElement('li');
  const icon = document.createElementNS(namespace, 'svg');
  const path = document.createElementNS(namespace, 'path');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '1.7');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.setAttribute('stroke-linecap', 'round');
  path.setAttribute('d', (Object.hasOwn(differentialIcons, item.icon) ? differentialIcons[item.icon] : differentialIcons.shield).path);
  icon.append(path);
  li.append(icon, item.title);
  return li;
}

export function createAbout(section) {
  const shutter = section.querySelector('#about-shutter');
  const sheet = shutter.querySelector('.shutter-sheet');
  const illustration = section.querySelector('#about-illustration');
  const photo = section.querySelector('.about-photo');
  const defaultMark = shutter.querySelector('#shutter-default-mark');
  const customMark = shutter.querySelector('#shutter-custom-mark');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let settings;
  let observer;
  let visible = false;
  let played = false;
  let opening = false;
  let timer;

  try {
    played = sessionStorage.getItem(sessionKey) === 'yes';
  } catch {
    // The in-page flag still prevents repeated openings.
  }

  function rememberOpening() {
    played = true;
    try {
      sessionStorage.setItem(sessionKey, 'yes');
    } catch {
      // The current page remains open even without session storage.
    }
  }

  function finish() {
    opening = false;
    shutter.hidden = true;
    shutter.classList.remove('is-opening');
    window.clearTimeout(timer);
  }

  function update() {
    if (!settings) return;
    const shutterAllowed = Boolean(observer && settings.shutterEnabled && !motion.matches);
    if (!shutterAllowed) finish();
    else if (!played) {
      shutter.hidden = false;
      if (visible && !document.hidden) {
        rememberOpening();
        opening = true;
        shutter.classList.add('is-opening');
        timer = window.setTimeout(finish, settings.duration * 1000 + 180);
      }
    } else if (!opening) {
      shutter.hidden = true;
    }
    section.classList.toggle('welding-active', Boolean(observer && visible && !document.hidden &&
      !motion.matches && !settings.aboutUsePhoto && settings.illustrationAnimated && (shutter.hidden || opening)));
  }

  sheet.addEventListener('animationend', event => {
    if (event.target === sheet && event.animationName === 'shutter-open') finish();
  });
  section.addEventListener('focusin', () => {
    if (shutter.hidden) return;
    rememberOpening();
    finish();
    update();
  });
  motion.addEventListener?.('change', update);
  document.addEventListener('visibilitychange', update);
  if (typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }, { threshold: 0 });
    observer.observe(section);
  }

  return data => {
    const duration = Math.min(4, Math.max(.6, Number(data.shutterDuration) || 1.8));
    settings = { ...data, duration };
    section.style.setProperty('--shutter-duration', duration + 's');
    section.style.setProperty('--shutter-color', /^#[a-f0-9]{6}$/i.test(data.shutterColor) ? data.shutterColor : '#d50000');
    section.style.setProperty('--weld-level', Math.max(0, Math.min(100, Number(data.weldIntensity) || 0)) / 100);
    section.classList.toggle('welding-sparks', data.weldSparks);
    section.classList.toggle('welding-reflections', data.weldReflections);
    const symbol = imageUrl(data.shutterSymbol);
    defaultMark.toggleAttribute('hidden', Boolean(symbol));
    customMark.hidden = !symbol;
    if (symbol) customMark.src = symbol;
    illustration.toggleAttribute('hidden', Boolean(data.aboutUsePhoto));
    photo.hidden = !data.aboutUsePhoto;
    if (data.aboutUsePhoto) {
      const source = imageUrl(data.aboutImage) || defaultAboutImage;
      photo.src = source;
      photo.classList.toggle('about-cutout', source === defaultAboutImage);
    }
    section.querySelector('h2').textContent = data.aboutTitle;
    const paragraphs = data.aboutText.split(/(?<=[^\r\n])\r?\n\r?\n(?=[\s\S])/).map(text => {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      return paragraph;
    });
    section.querySelector('#about-text').replaceChildren(...paragraphs);
    section.querySelector('#about-differences').replaceChildren(...data.differentials.filter(item => item.visible).map(difference));
    update();
  };
}
