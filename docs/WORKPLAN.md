<div dir="rtl">

# תוכנית עבודה

תוכנית בשלבים לבניית אפליקציית שיתוף עמדות הטעינה מתוך סיפורי המשתמש (US-01 … US-107, ראו [USER_STORIES.md](USER_STORIES.md)).
שני אנשים: **A = שחר**, **B = יגל**. עובדים על שלב אחד בכל פעם. כל שלב מסתיים
במשהו שעובד באתר החי (https://shared-ev-charging.vercel.app).

איך עובדים (ענפים, PR, מיגרציות, הוספת סיפורים): ראו [CONTRIBUTING.md](../CONTRIBUTING.md).
תכנון המערכת: ראו [ARCHITECTURE.md](ARCHITECTURE.md).

## סטטוס

מעדכנים את הטבלה הזו ב-PR שמסיים שלב.

| שלב | שם | סטטוס |
|---|---|---|
| 0 | הקמת הצוות | ✅ |
| 1 | חשבון ומצבים (נהג/מארח) | ✅ |
| — | משימת המנחה: עמדות ממשלתיות בבאר שבע לפי רדיוס | ✅ |
| 1.5 | אימות זהות ואישור אדמין | ⬜ |
| 2 | מארח: עמדות | ⬜ |
| 3 | מארח: זמינות | ⬜ |
| 4 | נהג: חיפוש ומפה | ⬜ |
| 5 | פרטי עמדה | ⬜ |
| 6 | בקשות הזמנה ואישור | ⬜ |
| 7 | סשן טעינה | ⬜ |
| 7.5 | תור לעמדה תפוסה | ⬜ |
| 8 | דירוגים ודיווחים | ⬜ |
| 9 | התראות | ⬜ |
| 10 | הודעות | ⬜ |
| 11 | ניהול (אדמין) | ⬜ |
| 12 | ליטוש, בדיקות, הגשה | ⬜ |

בוצע עוד לפני התוכנית: US-01 הרשמה, US-02 התחברות, US-06 התנתקות, טבלת `profiles`, פריסה לווב.

## כללים לכל שלב

1. **מחלקים לפי תיקיות, לא לפי קבצים.** בכל שלב ל-A ול-B יש תיקיות שונות, כך שהענפים שלהם
   לא מתנגשים. החלוקה מופיעה בכל שלב.
2. **אחראי מסד נתונים אחד לכל שלב.** רק מי שמסומן "DB" כותב מיגרציות באותו שלב.
   השני כותב קוד לפי מבנה הטבלאות שסוכם ומופיע בסעיף של השלב.
3. **קודם מסכמים את המבנה.** ביום הראשון של כל שלב שניהם קוראים את סעיף השלב, אחראי ה-DB
   דוחף את המיגרציה, ואז שניהם בונים מסכים.
4. **"גמור" זה:** כל הסיפורים של השלב עובדים באתר החי, `npm run typecheck` עובר,
   וטבלת הסטטוס למעלה מעודכנת.

## שלב 0: הקמת הצוות

מטרה: שניכם יכולים להריץ, לשנות ולפרוס את האפליקציה.

| מי | משימה |
|---|---|
| A | למזג את `web/vercel` ו-`docs/*` ל-`main`; להגדיר ב-Vercel את `main` כענף הייצור |
| A | להזמין את B לריפו ב-GitHub, לארגון ב-Supabase ולפרויקט ב-Vercel |
| A | ב-Supabase: לכבות **Confirm email**; להגדיר Site URL לכתובת של Vercel |
| B | לעשות clone, ‏`npm install`, להעתיק `.env.example` ל-`.env` עם ערכי הענן, `npm run web` |
| שניהם | כל אחד יוצר משתמש בדיקה באתר החי; לקרוא את הקובץ הזה ואת CONTRIBUTING.md |

## שלב 1: חשבון ומצבים

סיפורים: US-03, US-04, US-05, US-07, US-09, US-11, US-12, US-13, US-14

| | A (DB) | B |
|---|---|---|
| אחריות | `app/(auth)/`, `app/profile/`, `supabase/` | `app/_layout.tsx`, `app/(driver)/`, `app/(host)/`, `lib/mode.ts` |
| בונה | שכחתי סיסמה (US-03), עריכת פרופיל (US-04), העלאת תמונת פרופיל לבאקט `avatars` (US-05) | מעבר בין מצב נהג למצב מארח: שתי קבוצות טאבים, המצב נשמר ומשוחזר בפתיחה (US-07, 09, 11–14) |

DB: ל-`profiles` נוספים `phone text`, ‏`is_host boolean default false`. באקט אחסון `avatars`
(קריאה ציבורית, כתיבה רק לבעלים).

## משימת המנחה: עמדות טעינה ממשלתיות

- נתוני משרד התחבורה (data.gov.il, קובץ SHP) סוננו לבאר שבע ונטענו לטבלה `public_stations` במסד הנתונים (לא בקוד).
- הפונקציה `nearby_public_stations(lat, lng, radius_km)` מחזירה עמדות לפי קרבה.
- מסך החיפוש מציג את העמדות לפי המיקום של המשתמש, ברדיוס 5, 10 או 20 ק״מ.
- טעינה מחדש של הנתונים: `python3 scripts/import-gov-stations.py <zip>` ואז `npx supabase db push --remote`.

## שלב 1.5: אימות זהות ואישור אדמין

סיפורים: US-96 … US-101

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `app/admin/verifications*` | `app/verify/*`, `app/host-application/*`, `app/_layout.tsx` |
| בונה | תפקיד אדמין, מסך בקשות ממתינות, צפייה במסמך, אישור/דחייה עם סיבה (US-100, 101) | העלאת תעודה אחרי הרשמה, מסך "ממתין לאישור", שליחה מחדש אחרי דחייה (US-96–98), בקשה להפוך למארח (US-99) |

DB: ‏`profiles.role` (`user|admin`) ו-`is_admin()`; ‏`verification_requests` (user_id, kind `identity|host`,
file_paths, status `pending|approved|rejected`, reason, reviewed_by, reviewed_at); באקט **פרטי** `verification-docs`.

כללים:
- האכיפה במסד הנתונים (RLS), לא רק במסכים. משתמש לא יכול לשנות לעצמו `role`, ‏`identity_verified` או `is_host`.
  היום `is_host` פתוח לעדכון על ידי המשתמש, והמיגרציה של השלב חייבת לסגור את זה.
- מספר הטלפון ב-`profiles` גלוי היום לכל משתמש מחובר; להגביל לבעלים, לאדמין ולצד השני בהזמנה מאושרת.
- את המסמך רואים רק מי שהעלה אותו והאדמין, והקובץ נמחק אחרי ההחלטה.
- בפיתוח ובהדגמה משתמשים רק במסמכים מומצאים, לא בתעודות אמיתיות.
- המשתמשים הקיימים (שחר, יגל) מסומנים כמאושרים וכאדמינים במיגרציה או ידנית ב-Supabase.

## שלב 2: מארח: עמדות

סיפורים: US-08, US-44, US-45, US-46, US-47, US-48, US-50, US-51, US-52, US-53, US-56, US-57

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `app/(host)/stations/new*`, `components/MapPicker*` | `app/(host)/stations/index*`, `app/(host)/stations/[id]*` |
| בונה | "להפוך למארח" (US-08), טופס הוספת עמדה עם בחירה על מפה ותמונות (US-44–48), פרסום (US-50) | רשימת העמדות שלי (US-51), עמוד ניהול (US-52), עריכה (US-53), השבתה/הפעלה (US-56, 57) |

DB: ‏`stations` (host_id, name, description, address, location geography, connector_type,
power_kw, price_per_hour, status `draft|active|inactive|suspended`), ‏`station_photos`,
באקט `station-photos`. RLS: כולם קוראים עמדות `active`, המארח מנהל את שלו.

## שלב 3: מארח: זמינות

סיפורים: US-49, US-54, US-55

| | A | B (DB) |
|---|---|---|
| אחריות | `app/(host)/stations/[id]/availability*` | `supabase/`, `lib/availability.ts` |
| בונה | עורך לוח זמנים שבועי (US-49, 54) וחסימת תאריכים (US-55) | טבלאות ופונקציה `get_free_slots(station_id, date)` שמשמשת בשלבים 4–6 |

DB: ‏`availability_rules` (station_id, weekday, start_time, end_time), ‏`availability_blocks`
(station_id, period tstzrange).

## שלב 4: נהג: חיפוש ומפה

סיפורים: US-15 … US-25

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `app/(driver)/index*`, `components/SearchBar*`, `components/Filters*` | `app/(driver)/map*`, `components/StationCard*`, `components/StationMap*` |
| בונה | שורת חיפוש איפה/מתי/שעה (US-15–18), ‏RPC ‏`search_stations`, רשימת תוצאות ומסננים (US-19–21, 25) | כרטיסי עמדה (US-20), תצוגת מפה עם OSM, מעבר רשימה/מפה, חיפוש תוך כדי הזזת המפה (US-22–24) |

DB: ‏RPC ‏`search_stations(lat, lng, radius_km, start, end, connector, min_power, max_price)`.

## שלב 5: פרטי עמדה

סיפורים: US-26, US-27, US-28 (ומקום שמור לדירוג ולמארח של US-69, US-70)

| | A | B |
|---|---|---|
| אחריות | `app/station/[id]*` | `components/SlotPicker*`, `components/HostCard*` |
| בונה | עמוד פרטים עם תמונות, מידע ומפה משוערת (US-26, 28) | שעות פנויות לתאריך שנבחר בעזרת `get_free_slots` (US-27), כרטיס מארח זמני |

DB: אין (משתמשים בטבלאות של שלבים 2–3).

## שלב 6: בקשות הזמנה ואישור

סיפורים: US-10, US-29 … US-37, US-58 … US-63, US-65, US-102

לוח הבקרה של המארח (US-10): ‏B. חשיפת הכתובת המדויקת רק אחרי אישור (US-102): ‏A, ב-RLS.

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `app/station/[id]/book*`, `app/(driver)/bookings*` | `app/(host)/requests*`, `app/(host)/bookings*` |
| בונה | בחירת שעה ותצוגת מחיר (US-29, 30), ‏RPC ‏`create_booking`, אישור (US-31, 32), ההזמנות שלי: סטטוס, קרובות, היסטוריה, פרטים, ביטול (US-33–37) | רשימת בקשות ופרטים, אישור/דחייה (US-58–61), הזמנות קרובות/קודמות לעמדה (US-62, 63), ביטול על ידי המארח (US-65) |

DB: ‏`bookings` (station_id, driver_id, period tstzrange, total_price, status
`pending|approved|rejected|cancelled|active|completed`), אילוץ GiST נגד חפיפה של הזמנות approved/active.
‏RPC: ‏`create_booking`, ‏`respond_booking`, ‏`cancel_booking`. המחיר מחושב בשרת.

## שלב 7: סשן טעינה

סיפורים: US-38 … US-43, US-64

| | A | B (DB) |
|---|---|---|
| אחריות | `app/booking/[id]*` (צד הנהג) | `supabase/`, `app/(host)/stations/[id]/sessions*` |
| בונה | קישור ניווט (US-38), כפתורי הגעתי / התחלה / סיום, תצוגה פעילה, סיכום (US-39–43) | ‏RPC ‏`update_session` למעברי סטטוס, תצוגת המארח לסשנים פעילים (US-64) |

DB: ל-`bookings` נוספים `arrived_at`, ‏`started_at`, ‏`finished_at`.

## שלב 7.5: תור לעמדה תפוסה

סיפורים: US-103 … US-107

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `lib/queue.ts` | `components/QueueCard*`, `app/(host)/stations/[id]/queue*` |
| בונה | ‏RPC ‏`join_queue`, ‏`confirm_turn`, ‏`leave_queue` וקידום התור | הצטרפות, מקום בתור חי, אישור תור, יציאה (US-103–106), תצוגת התור למארח (US-107) |

תנאים (**הצעה, מחכה לאישור**):
- רכב אחד בלבד בעמדה בכל רגע. הבא בתור לא מגיע לפני שהקודם סיים.
- רק משתמש מאומת, ובתור אחד בלבד בכל פעם. הסדר לפי זמן ההצטרפות.
- כשהעמדה מתפנה, לראשון יש 10 דקות לאשר, ואחרת התור עובר לבא.
- הזמנה מאושרת קודמת לתור: לא מציעים תור אם אין מספיק זמן עד ההזמנה הבאה.
- הכתובת המדויקת נחשפת רק כשהתור הגיע ואושר.

DB: ‏`station_queue` (station_id, driver_id, joined_at, status `waiting|offered|confirmed|expired|left|removed`, offered_until).

## שלב 8: דירוגים ודיווחים

סיפורים: US-66 … US-72

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `app/booking/[id]/review*` | `app/station/[id]/reviews*`, `app/host/[id]*`, `components/ReportForm*` |
| בונה | טופס דירוג וביקורת, רק להזמנות שהסתיימו (US-66–68) | ביקורות בעמוד העמדה וממוצע (US-69), פרופיל מארח ציבורי (US-70), דיווח על בעיה עם סיבה (US-71, 72) |

DB: ‏`reviews` (booking_id ייחודי, rating 1–5, comment), ‏`reports` (reporter_id, station_id,
reason enum, description, status `open|reviewing|resolved|dismissed`).

## שלב 9: התראות

סיפורים: US-73 … US-79

| | A | B (DB) |
|---|---|---|
| אחריות | `app/notifications*`, `components/NotificationBell*` | `supabase/` |
| בונה | רשימת התראות, פתיחה מובילה להזמנה, סימון כנקרא, תג לא-נקראו (US-73, 79) | טבלת `notifications` וטריגרים על יצירת הזמנה ושינוי סטטוס (US-74–77), תזכורות עם pg_cron (US-78) |

DB: ‏`notifications` (user_id, type, booking_id, read_at). רק בתוך האפליקציה; התראות פוש לא בתכולה.

## שלב 10: הודעות

סיפורים: US-89 … US-95

אפשר לבנות את השיחה עצמה (US-89–93) מיד אחרי שלב 6; ‏US-94 ו-US-95 תלויים בשלבים 8–9.

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `app/messages/[id]*`, `lib/messages.ts` | `app/messages/index*`, כפתורי "צור קשר עם המארח" ב-`app/station/[id]*` וב-`app/booking/[id]*` |
| בונה | מסך שיחה עם הודעות חיות דרך Supabase Realtime (US-90), כרטיס הזמנה למעלה (US-92), סטטוס קריאה (US-93) | רשימת שיחות עם מונה לא-נקראו (US-91), כניסות ל"צור קשר" (US-89), התראה על הודעה חדשה (US-94), דיווח על הודעה (US-95) |

DB: ‏`conversations` (driver_id, host_id, booking_id, ייחודי לכל הזמנה), ‏`messages`
(conversation_id, sender_id, body, read_at). RLS: רק שני המשתתפים קוראים וכותבים.
Realtime מופעל על `messages`. התראות ודיווחים משתמשים בטבלאות של שלבים 8–9.

## שלב 11: ניהול (אדמין)

סיפורים: US-80 … US-88

| | A (DB) | B |
|---|---|---|
| אחריות | `supabase/`, `app/admin/index*`, `app/admin/users*` | `app/admin/stations*`, `app/admin/reports*` |
| בונה | תפקיד אדמין ולוח בקרה עם מספרים (US-80), רשימת משתמשים/פרטים/השעיה (US-81–83) | רשימת עמדות (US-84), בדיקת דיווחים (US-85), אזהרה/השעיה/הפעלה מחדש של עמדה (US-86–88) |

DB: ‏`profiles.suspended_at`, ‏`station_warnings`; ‏RLS לאדמין בלבד דרך `is_admin()` (התפקיד והפונקציה כבר קיימים משלב 1.5).

## שלב 12: ליטוש, בדיקות, הגשה

| | A | B |
|---|---|---|
| בונה | נתוני דמו, בדיקות מסד נתונים ל-RLS ולחפיפת הזמנות | מעבר עיצוב על גדלי טלפון, README ותסריט הדגמה, פריסה סופית |

## לא בסיפורי המשתמש (נחליט בהמשך)

- תשלום (בארכיטקטורה הישנה היה שלב תשלום מדומה; אף סיפור לא מבקש אותו).
- מתגי `trust_features` (מרעיון המחקר המקורי). אימות הזהות נכנס לשלב 1.5.

כשמחליטים, מוסיפים אותם כסיפורים חדשים; ראו "Adding or changing stories" ב-CONTRIBUTING.md.

</div>
