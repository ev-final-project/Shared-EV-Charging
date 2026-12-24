// מחוות של אפליקציה באתר (באייפון, כשהאתר מותקן למסך הבית):
// 1. משיכה למטה כשהרשימה כבר למעלה: מרעננת את הדף.
// 2. נגיעה בשורת השעון למעלה: גוללת את המסך הפתוח עד למעלה.
//
// הדף עצמו לא נגלל (body קבוע ב-index.html), ולכן הדפדפן לא עושה את שני הדברים בעצמו: הוא מכיר רק גלילה של הדף.
// לנגיעה בשעון: נותנים למסמך פיקסל אחד של גלילה ומחזיקים אותו על 1. נגיעה בשעון גוללת את המסמך ל-0,
// ואז גוללים את הרשימות שעל המסך ומחזירים ל-1. התוכן לא זז, כי ה-body קבוע.
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { colors } from '@/components/ui';

// נבדק ב-IntroAnimation: אחרי ריענון במשיכה לא מציגים שוב את הנפשת הפתיחה.
export const PULL_REFRESH_FLAG = 'pull-refresh';

const PULL_MAX = 90; // הכי רחוק שהעיגול יורד
const PULL_TRIGGER = 70; // מכאן שחרור מרענן
const IGNORE = '.gm-style, [role="dialog"], [aria-modal="true"]'; // מפה וחלונות: הגרירה שלהם

function isStandalone() {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

function scrollsY(el: Element) {
  const o = getComputedStyle(el).overflowY;
  return (o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight;
}

// האם יש מעל נקודת הנגיעה רשימה שלא נמצאת בראש שלה.
function scrolledAbove(target: Element | null) {
  for (let el = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollTop > 0 && scrollsY(el)) return true;
  }
  return false;
}

// גוללת למעלה כל רשימה שרואים על המסך (לא מסכים מוסתרים מאחור).
function scrollVisibleToTop() {
  document.querySelectorAll<HTMLElement>('#root *').forEach((el) => {
    if (el.scrollTop <= 0 || !scrollsY(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top >= window.innerHeight) return;
    const hit = document.elementFromPoint(r.left + r.width / 2, Math.max(r.top, 0) + Math.min(r.height, window.innerHeight) / 2);
    if (!hit || !el.contains(hit)) return;
    el.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function isEditing() {
  const a = document.activeElement;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || (a as HTMLElement).isContentEditable);
}

function makeIndicator() {
  const style = document.createElement('style');
  style.textContent = `
@keyframes ptr-spin { to { transform: rotate(360deg); } }
#ptr { position: fixed; left: 50%; top: 0; width: 36px; height: 36px; margin-left: -18px; border-radius: 18px;
  background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,0.18); z-index: 10000; pointer-events: none;
  display: flex; align-items: center; justify-content: center; opacity: 0; }
#ptr > div { width: 18px; height: 18px; border-radius: 9px; border: 3px solid ${colors.border};
  border-top-color: ${colors.primary}; }
#ptr.spin > div { animation: ptr-spin 0.7s linear infinite; }
#ptr.back { transition: transform 0.2s ease, opacity 0.2s ease; }`;
  document.head.appendChild(style);
  const el = document.createElement('div');
  el.id = 'ptr';
  el.setAttribute('aria-hidden', 'true');
  el.appendChild(document.createElement('div'));
  document.body.appendChild(el);
  const show = (d: number) => {
    el.classList.remove('back');
    el.style.opacity = String(Math.min(d / PULL_TRIGGER, 1));
    el.style.transform = `translateY(calc(env(safe-area-inset-top) + ${d - 36}px))`;
    (el.firstChild as HTMLElement).style.transform = `rotate(${d * 4}deg)`;
  };
  const hide = () => {
    el.classList.add('back');
    el.style.opacity = '0';
    el.style.transform = 'translateY(-36px)';
  };
  const spin = () => {
    show(PULL_TRIGGER);
    el.classList.add('spin');
  };
  return { show, hide, spin, remove: () => (el.remove(), style.remove()) };
}

function setupPullToRefresh(onTouch: (touching: boolean) => void) {
  const ind = makeIndicator();
  let start: { x: number; y: number; target: Element | null } | null = null;
  let pulling = false;
  let dist = 0;
  let refreshing = false;

  const down = (e: TouchEvent) => {
    onTouch(true);
    if (refreshing || e.touches.length !== 1) return (start = null);
    const target = e.target as Element | null;
    if (target?.closest?.(IGNORE) || scrolledAbove(target)) return (start = null);
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY, target };
    pulling = false;
    dist = 0;
  };
  const move = (e: TouchEvent) => {
    if (!start) return;
    const dy = e.touches[0].clientY - start.y;
    const dx = e.touches[0].clientX - start.x;
    if (!pulling) {
      if (Math.abs(dx) > Math.abs(dy) || dy < -5 || scrolledAbove(start.target)) return (start = null);
      if (dy < 10) return;
      pulling = true;
    }
    dist = Math.max(0, Math.min((dy - 10) * 0.5, PULL_MAX));
    ind.show(dist);
  };
  const up = () => {
    onTouch(false);
    if (start && pulling && dist >= PULL_TRIGGER) {
      refreshing = true;
      ind.spin();
      try {
        sessionStorage.setItem(PULL_REFRESH_FLAG, '1');
      } catch {}
      setTimeout(() => window.location.reload(), 150);
    } else if (pulling) {
      ind.hide();
    }
    start = null;
    pulling = false;
  };

  document.addEventListener('touchstart', down, { passive: true });
  document.addEventListener('touchmove', move, { passive: true });
  document.addEventListener('touchend', up, { passive: true });
  document.addEventListener('touchcancel', up, { passive: true });
  return () => {
    document.removeEventListener('touchstart', down);
    document.removeEventListener('touchmove', move);
    document.removeEventListener('touchend', up);
    document.removeEventListener('touchcancel', up);
    ind.remove();
  };
}

function setupStatusBarTap(isTouching: () => boolean) {
  const style = document.createElement('style');
  style.textContent = 'html { height: calc(100% + 1px); }';
  document.head.appendChild(style);
  let lastBlur = 0;
  const park = () => {
    if (!isEditing() && window.scrollY !== 1) window.scrollTo(0, 1);
  };
  const onScroll = () => {
    if (window.scrollY > 0) return;
    // אצבע על המסך או מקלדת שנפתחה/נסגרה: לא נגיעה בשעון.
    if (isTouching() || isEditing() || Date.now() - lastBlur < 1000) return void setTimeout(park, 300);
    scrollVisibleToTop();
    setTimeout(park, 50);
  };
  const onBlur = () => {
    lastBlur = Date.now();
    setTimeout(park, 1000);
  };
  park();
  const t = setTimeout(park, 500); // אחרי שהדף סיים להיטען
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('focusout', onBlur);
  return () => {
    clearTimeout(t);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('focusout', onBlur);
    style.remove();
  };
}

export function WebGestures() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !isStandalone()) return;
    let touching = false;
    let touchEnd = 0;
    const stopPull = setupPullToRefresh((t) => {
      touching = t;
      if (!t) touchEnd = Date.now();
    });
    const stopTap = setupStatusBarTap(() => touching || Date.now() - touchEnd < 600);
    return () => {
      stopPull();
      stopTap();
    };
  }, []);
  return null;
}
