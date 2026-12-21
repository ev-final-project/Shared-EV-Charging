# User stories

IDs are permanent: add new stories at the end with the next free number. Stage per story: see [WORKPLAN.md](WORKPLAN.md).

## 1. Registration and account
- US-01 Sign up: enter personal info and create an account.
- US-02 Log in: email and password.
- US-03 Forgot password: enter email, follow reset instructions.
- US-04 Edit profile: update personal info and save.
- US-05 Profile picture: pick an image from the device and save it.
- US-06 Log out from the profile menu.

## 2. Driver and host modes
- US-07 First login opens Driver Mode (search, my bookings).
- US-08 Become a Host from the profile and register a first station (only after admin approval, see US-99).
- US-09 Switch to Hosting from profile or menu.
- US-10 Host dashboard: stations, booking requests, upcoming reservations.
- US-11 Switch to Driving from the host menu.
- US-12 One account for both roles, no re-login.
- US-13 Navigation and features follow the selected mode.
- US-14 Reopening the app restores the last mode.

## 3. Search
- US-15 Driver home shows a search bar: location, date, time.
- US-16 "Where?": city or address.
- US-17 "When?": date from a calendar.
- US-18 Start and end time.
- US-19 Search: list of matching stations.
- US-20 Result cards: images, general location, hourly price, connector, rating.
- US-21 Filters: connector type, power, price range.
- US-22 Show Map: results on an interactive map.
- US-23 Move/zoom the map to find more stations, keeping date, time and filters.
- US-24 Show List: back to cards for the current area and filters.
- US-25 Edit location/date/time and search again.
- US-26 Open a station's details page from list or map.
- US-27 Pick a date on the details page and see free time slots.
- US-28 See the station's general location on a map before booking.

## 4. Booking (driver)
- US-29 Pick a date and an available slot.
- US-30 See the total price before confirming.
- US-31 Review and submit a booking request.
- US-32 Confirmation screen with details and status.
- US-33 My Bookings shows pending / approved / rejected / cancelled.
- US-34 Upcoming bookings list.
- US-35 Booking history.
- US-36 Booking details: station, date, time, price, status.
- US-37 Cancel an upcoming booking.
- US-38 Navigate to the station from an approved booking.
- US-39 "I've Arrived".
- US-40 "Start Charging".
- US-41 Active session status and scheduled end time.
- US-42 "Finish Charging".
- US-43 Completed booking summary: station, duration, total price.

## 5. Station management (host)
- US-44 My Stations → Add Station.
- US-45 Name, description, address, connector, power, hourly price.
- US-46 Address and location on the map.
- US-47 Upload station images.
- US-48 Set hourly price.
- US-49 Set available days and hours.
- US-50 Review and Publish Station.
- US-51 My Stations list.
- US-52 Station management page: details, availability, bookings.
- US-53 Edit station.
- US-54 Edit availability.
- US-55 Block specific dates or slots.
- US-56 Deactivate station.
- US-57 Reactivate station.

## 6. Booking management (host)
- US-58 Booking Requests list.
- US-59 Request details: driver, date, hours, price.
- US-60 Approve. (Replaced 2026-12-21: a free time is approved automatically.)
- US-61 Reject.
- US-62 Upcoming station bookings.
- US-63 Completed or cancelled station bookings.
- US-64 Active charging sessions on the station page.
- US-65 Cancel an approved future booking.

## 7. Ratings, reviews, trust
- US-66 Rate 1–5 stars after a completed session.
- US-67 Write a review.
- US-68 Submit the review.
- US-69 Station page shows average rating and reviews.
- US-70 Host public profile and ratings.
- US-71 Report a problem from station or booking page.
- US-72 Report reason: unavailable, incorrect info, technical issue.

## 8. Notifications
- US-73 Notifications list: bookings, approvals, rejections, cancellations.
- US-74 Host: new booking request.
- US-75 Driver: booking approved.
- US-76 Driver: booking rejected.
- US-77 Booking cancelled.
- US-78 Reminder before a session.
- US-79 Mark as read.

## 9. Administration
- US-80 Admin dashboard: users, stations, bookings, reports.
- US-81 Manage users.
- US-82 User details and activity.
- US-83 Suspend a user.
- US-84 Manage stations and their status.
- US-85 Review reports and update their status.
- US-86 Warn a station owner.
- US-87 Suspend a station.
- US-88 Reactivate a suspended station.

## 10. Messaging
- US-89 Contact Host from a station page or booking opens a conversation with the host.
- US-90 Send a message; it appears instantly for the other side.
- US-91 Messages screen: all conversations, last message, unread count.
- US-92 Each conversation is linked to a booking, shown as a card at the top.
- US-93 Messages show as read once the other side opened them.
- US-94 Notification on a new message.
- US-95 Report an inappropriate message.

## 11. Verification and admin approval
- US-96 Sign up includes uploading an identity document for review.
- US-97 Until an admin approves, the user sees only a "waiting for approval" screen.
- US-98 A rejected user sees the reason and can submit again.
- US-99 Host application: home address, charger photo and supporting document; hosting opens only after admin approval.
- US-100 Admin reviews sign-up requests: view the document, approve or reject with a reason.
- US-101 Admin reviews host applications: approve or reject with a reason.
- US-102 The exact address is shown only to a driver with an approved booking or an active queue turn.

## 12. Charging requests and queue
- US-103 Request a private (host) station that is occupied right now; the request waits in its queue. Public stations have no queue.
- US-104 See my place in the queue, updated live.
- US-105 When the time I asked for frees up and I am first in the queue, it is booked for me automatically.
- US-106 Leave the queue.
- US-107 Host sees the queue of their station and can remove a driver from it.
- US-108 The request says what I need: charging time (minutes) or energy (battery percent now and target).
- US-109 Request a station that is free right now; it is approved automatically.
- US-110 Host sees requests ranked by score: distance to the station 55%, requested time/energy 45%.
- US-111 Admin changes the ranking weights.
- US-112 AI estimate of charging time by car and station type; locked for now, shows "המערכת בבנייה - עדכונים בהמשך..".

## 13. Search and navigation extras
- US-113 Stations are colored by distance: 0-5, 5-10 and 10-15 km, with a legend.
- US-114 Sort stations by highest rating (needs reviews, US-69).
- US-115 Open navigation to a station in Waze.
- US-116 Automatic ID document check that helps the admin decide; the admin still makes the final decision.
- US-117 A station that is not free at the chosen time is shown locked on the map and in the list, with the reason and when it is free next.
- US-118 A locked station cannot be booked; the database enforces it, not only the screen.

## 14. App Store readiness
- US-119 Delete my account from the profile, after a confirmation: removes my profile, stations, requests, notifications and uploaded files (required by the App Store).
- US-120 Privacy policy page, linked from sign-up and the profile: what data is collected (ID documents, location, photos), why, and how to delete it.
