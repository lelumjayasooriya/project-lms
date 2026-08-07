# Lumen

A learning platform where instructors publish courses, students buy whole
courses or individual lectures, and loyalty points earned by finishing courses
can be spent on new ones.

Built with React 19, TypeScript, Vite, Tailwind CSS 4, and Firebase
(Auth + Firestore). Media uploads go to Cloudinary via unsigned presets.

## Features

- **Catalog** — search, category/level/price filters, ratings, related courses
- **Course builder** — sections, video/embed/article lectures, free previews,
  per-lecture pricing, Cloudinary uploads
- **Checkout** — full-course or per-lecture purchase, payable with money or
  loyalty points
- **Player** — progress tracking, resources, completion certificates
- **Loyalty points** — signup bonus, completion rewards, redemption, full
  audit ledger
- **Messaging** — real-time 1:1 chat with typing indicators, read receipts,
  and attachments
- **Reviews** — course and instructor reviews with instructor replies
- **Three dashboards** — student, instructor, and a full admin panel
  (users, moderation, loyalty economy, transactions, platform settings)

## Getting started

```bash
npm install
cp .env.example .env   # fill in your Firebase + Cloudinary values
npm run dev
```

### Firebase setup

1. Create a Firebase project with **Authentication → Email/Password** enabled
   and a **Firestore** database.
2. Deploy the security rules:

   ```bash
   npx firebase deploy --only firestore:rules
   ```

3. **Bootstrap the first administrator.** The rules deliberately prevent any
   account from creating itself with the admin role. Register a normal account
   in the app, then in the Firebase console edit its `users/{uid}` document
   and set `role` to `"admin"`. Every later admin can be promoted from
   `/admin/users` inside the app.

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

## Architecture notes

- `src/services/` — all Firestore access; pages never import the SDK directly.
- Documents store timestamps as **epoch milliseconds**, not Firestore
  Timestamps, so they survive JSON round-trips and sort naturally.
- Aggregates (course rating, enrollment count) are **denormalised on write**
  so list pages read a single collection.
- `firestore.rules` is written against the exact queries the services issue —
  read the header comment in that file before tightening anything.

## Known production gaps

- **Payments are not integrated.** Checkout grants access without charging a
  card; the mount point for a Stripe Payment Element is marked in
  `src/pages/Checkout.tsx`.
- **The points economy is client-trusted.** Purchases, completions, and point
  awards are written by the browser. Before charging real money, move those
  flows into Cloud Functions and tighten the rules accordingly — the specifics
  are documented at the top of `firestore.rules`.
