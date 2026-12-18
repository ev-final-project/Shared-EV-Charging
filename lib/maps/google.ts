// הגדרות Google Maps: המפתח וה-Map ID (העיצוב שלנו) מגיעים מ-.env ומ-Vercel.
// המפתח חשוף בדפדפן, ולכן הוא מוגבל ב-Google Cloud לכתובות האתר ולשירותים שבשימוש.
export const GOOGLE_MAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '';

// בלי Map ID משלנו משתמשים במזהה הדמו של Google: מפה רגילה, בלי העיצוב.
export const GOOGLE_MAP_ID = process.env.EXPO_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

export const hasGoogleMaps = GOOGLE_MAPS_KEY.length > 0;
