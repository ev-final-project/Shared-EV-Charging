// Opens turn-by-turn navigation in Waze or Google Maps, the same way from every button:
// the navigation app if it is installed, otherwise its page in the App Store / Google Play.
// iPhone: the app's own scheme (waze://, comgooglemaps://). If we are still on screen a moment later,
//   the app isn't installed, so we open the App Store app (itms-apps://).
//   (An https link from the home-screen web app opens inside the app's own window: a blank screen.)
// Android: an intent:// link with the app's package. Chrome opens the app, or Google Play if it is missing.
// Computer: the navigation website in a new tab (there is no app to install).
import { Linking, Platform } from 'react-native';

import { googleMapsNavigationUrl, wazeNavigationUrl } from './google';

export type NavApp = 'waze' | 'google';

const APPS: Record<NavApp, { appStoreId: string; androidPackage: string }> = {
  waze: { appStoreId: '323229106', androidPackage: 'com.waze' },
  google: { appStoreId: '585027354', androidPackage: 'com.google.android.apps.maps' },
};

const schemeUrl = (app: NavApp, lat: number, lng: number) =>
  app === 'waze'
    ? `waze://?ll=${lat},${lng}&navigate=yes`
    : `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`;

const webUrl = (app: NavApp, lat: number, lng: number) =>
  app === 'waze' ? wazeNavigationUrl(lat, lng) : googleMapsNavigationUrl(lat, lng);

const appStoreUrl = (app: NavApp) => `itms-apps://apps.apple.com/app/id${APPS[app].appStoreId}`;
const playStoreUrl = (app: NavApp) => `https://play.google.com/store/apps/details?id=${APPS[app].androidPackage}`;

// The https navigation link, handed to Chrome on Android as "open in this app, or install it from Google Play".
function androidIntentUrl(app: NavApp, lat: number, lng: number) {
  const web = webUrl(app, lat, lng).replace(/^https:\/\//, '');
  const fallback = encodeURIComponent(playStoreUrl(app));
  return `intent://${web}#Intent;scheme=https;package=${APPS[app].androidPackage};S.browser_fallback_url=${fallback};end`;
}

const userAgent = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
const isIOS = () =>
  /iphone|ipad|ipod/i.test(userAgent()) ||
  (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /android/i.test(userAgent());

function openInNewTab(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Tries a link that leaves the page for an app. If the page is still visible after a moment, runs fallback().
function tryAppOr(url: string, fallback: () => void) {
  let left = false;
  const onHide = () => {
    if (document.visibilityState === 'hidden') left = true;
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', onHide);
  window.location.href = url;
  setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onHide);
    if (!left && document.visibilityState === 'visible') fallback();
  }, 1500);
}

export function openNavigation(app: NavApp, lat: number, lng: number): void {
  if (Platform.OS !== 'web') {
    const scheme = schemeUrl(app, lat, lng);
    const store = Platform.OS === 'ios' ? appStoreUrl(app) : playStoreUrl(app);
    Linking.canOpenURL(scheme)
      .then((ok) => Linking.openURL(ok ? scheme : store))
      .catch(() => Linking.openURL(store));
    return;
  }

  if (isIOS()) {
    tryAppOr(schemeUrl(app, lat, lng), () => {
      window.location.href = appStoreUrl(app);
    });
    return;
  }

  if (isAndroid()) {
    window.location.href = androidIntentUrl(app, lat, lng);
    return;
  }

  openInNewTab(webUrl(app, lat, lng));
}
