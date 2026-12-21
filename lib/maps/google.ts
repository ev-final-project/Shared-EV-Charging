// הגדרות Google Maps: המפתח מגיע מ-.env ומ-Vercel.
// המפתח חשוף בדפדפן, ולכן הוא מוגבל ב-Google Cloud לכתובות האתר ולשירותים שבשימוש.
export const GOOGLE_MAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '';

// Map ID לרכיבים שדורשים אותו (בוחר המיקום). מפת העמדות לא משתמשת בו: יש לה עיצוב משלה (StationMap.web.tsx).
export const GOOGLE_MAP_ID = process.env.EXPO_PUBLIC_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

export const hasGoogleMaps = GOOGLE_MAPS_KEY.length > 0;

// ניווט בפועל: פותח את Google Maps (האפליקציה בטלפון, האתר במחשב) עם מסלול נסיעה אל היעד.
export const googleMapsNavigationUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving&dir_action=navigate`;

// US-115: Waze, לנהגים שמעדיפים אותו ("הכי מהיר עם Waze").
export const wazeNavigationUrl = (lat: number, lng: number) => `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
