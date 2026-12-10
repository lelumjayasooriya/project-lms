# Lumen

A learning platform where instructors publish courses, students buy whole
courses or individual lectures, and loyalty points earned by finishing courses
can be spent on new ones.

Built with React 19, TypeScript, Vite, Tailwind CSS 4, and Firebase
(Auth + Firestore). Media uploads go to Cloudinary via unsigned presets.

## Features

- **Catalog** — search, category/level/price filters, ratings, related courses
- **Course builder** — sections; video, embed, article, resource, quiz and
  assignment lectures; free previews; per-lecture pricing; Cloudinary uploads
- **Quizzes and assignments** — single, multiple and typed answers, pass marks,
  attempt and time limits; hand-ins with files, grades and feedback
- **Checkout** — full-course or per-lecture purchase with money or loyalty
  points, coupons, and orders an admin approves once they are paid
- **Player** — progress, resume position, Q&A, private timestamped notes,
  announcements, resources
- **Certificates** — issued on completion, with a public link anyone can check
- **Live classes** — scheduled per course, with calendar downloads
- **Motivation** — loyalty points with a full audit ledger, streaks, badges
- **Messaging and notifications** — real-time 1:1 chat with typing indicators,
  read receipts and attachments, plus an in-app notification centre
- **Reviews** — course and instructor reviews with instructor replies
- **Instructors** — students, grading, Q&A, announcements, coupons, earnings
  and payout requests
- **Admin panel** — users and roles, moderation, orders and refunds, manual
  enrollments, payouts, coupons, loyalty economy, platform settings

## Getting started

```bash
npm install
cp .env.example .env   # fill in your Firebase + Cloudinary values
npm run dev
```

### Firebase setup

1. Create a Firebase project with **Authentication → Email/Password** (and
   **Google**, for the Google button) enabled and a **Firestore** database.
2. Deploy the security rules and indexes. Pages that sort by date fail without
   the indexes:

   ```bash
   npx firebase deploy --only firestore:rules,firestore:indexes
   ```

3. **Bootstrap the first administrator.** The rules deliberately prevent any
   account from creating itself with the admin role. Register a normal account
   in the app, then in the Firebase console edit its `users/{uid}` document
   and set `role` to `"admin"`. Every later admin can be promoted from
   `/admin/users` inside the app.

### Taking payments

There is no card processor. By default a paid order waits under
**Admin → Transactions** until an admin confirms the money arrived and approves
it. Tell students how to pay you under **Admin → Settings → Payment
instructions**. The *instant* mode there opens every course without payment, so
keep it for demos.

### Upgrading an existing site

Deploy the rules and indexes first. Then have each instructor open their
existing courses in the builder and save once: that moves paid lecture content
out of the public course document. Until they do, it stays publicly readable.

### Cloudinary setup (optional)

Create an **unsigned upload preset** (Settings → Upload → Upload presets) and
put its name and your cloud name in `.env`. Without it, media fields still
accept pasted URLs.

## Scripts

| Command           | What it does                       |
| ----------------- | ---------------------------------- |
| `npm run dev`     | Start the dev server               |
| `npm run build`   | Typecheck and build for production |
| `npm run lint`    | Run oxlint                         |
| `npm run preview` | Serve the production build locally |
| `npm test`        | Unit-test the grading and money logic |
| `npm run test:rules` | Test the security rules (needs Java) |
| `npm run emulators` | Run Firebase locally (needs Java)  |

To develop without touching the live project, run `npm run emulators` and, in
another terminal, `VITE_USE_EMULATORS=true npm run dev`.

## Architecture notes

- `src/services/` — all Firestore access; pages never import the SDK directly.
- Documents store timestamps as **epoch milliseconds**, not Firestore
  Timestamps, so they survive JSON round-trips and sort naturally.
- Aggregates (course rating, enrollment count) are **denormalised on write**
  so list pages read a single collection.
- `firestore.rules` is written against the exact queries the services issue —
  read the header comment in that file before tightening anything.

## Known production gaps

All of these need a trusted server, such as Cloud Functions:

- **No card payments.** Orders are approved by hand.
- **Progress and quiz scores are reported by the browser.** An enrolled student
  who knows how can mark lectures complete, or read a quiz's answers.
- **Notifications are in-app only.** Nothing is emailed except Firebase's own
  password and verification messages.
- **Removing a user removes their profile**, not their sign-in.

The details are at the top of `firestore.rules`. The wording in
`src/pages/Legal.tsx` is a starting point; have it reviewed before launch.
