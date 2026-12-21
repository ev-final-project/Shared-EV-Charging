// Opens turn-by-turn navigation in Waze or Google Maps, the same way from every button.
// On iPhone/iPad, an https link from the home-screen web app opens inside the app's own window
// (a blank white screen) instead of the navigation app. There we open the app's own scheme
// (waze://, comgooglemaps://), and if it isn't installed, the https page in a separate browser window.
import { Linking, Platform } from 'react-native';

import { googleMapsNavigationUrl, wazeNavigationUrl } from './google';

export type NavApp = 'waze' | 'google';

const schemeUrl = (app: NavApp, lat: number, lng: number) =>
  app === 'waze'
    ? `waze://?ll=${lat},${lng}&navigate=yes`
    : `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`;

const webUrl = (app: NavApp, lat: number, lng: number) =>
  app === 'waze' ? wazeNavigationUrl(lat, lng) : googleMapsNavigationUrl(lat, lng);

const isIOSWeb = () =>
  Platform.OS === 'web' &&
  typeof navigator !== 'undefined' &&
  (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

function openInNewWindow(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function openNavigation(app: NavApp, lat: number, lng: number): void {
  const web = webUrl(app, lat, lng);

  if (Platform.OS !== 'web') {
    const scheme = schemeUrl(app, lat, lng);
    Linking.canOpenURL(scheme)
      .then((ok) => Linking.openURL(ok ? scheme : web))
      .catch(() => Linking.openURL(web));
    return;
  }

  if (!isIOSWeb()) {
    openInNewWindow(web);
    return;
  }

  // iPhone: try the installed app. If we are still on screen a moment later, it isn't installed.
  let left = false;
  const onHide = () => {
    if (document.visibilityState === 'hidden') left = true;
  };
  document.addEventListener('visibilitychange', onHide);
  window.location.href = schemeUrl(app, lat, lng);
  setTimeout(() => {
    document.removeEventListener('visibilitychange', onHide);
    if (!left && document.visibilityState === 'visible') openInNewWindow(web);
  }, 1500);
}
