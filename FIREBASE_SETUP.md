# AURA Cafe Admin – Firebase Setup

## 1. Create a Firebase project
1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Create a new project (or use your existing admin account project)

## 2. Enable Authentication
1. **Build → Authentication → Get started**
2. Enable **Email/Password** sign-in
3. **Users → Add user** – create your admin account (email + password)

## 3. Enable Firestore
1. **Build → Firestore Database → Create database**
2. Start in **production mode** (you will deploy rules below)

## 4. Add your web app config
1. **Project settings → Your apps → Web app**
2. Copy the `firebaseConfig` values into `js/firebase-config.js`

Replace these placeholders:
```javascript
apiKey: 'YOUR_API_KEY',
authDomain: 'YOUR_PROJECT.firebaseapp.com',
projectId: 'YOUR_PROJECT_ID',
// ...
```

## 5. Deploy Firestore security rules
From this folder (with Firebase CLI installed):
```bash
firebase init firestore
firebase deploy --only firestore:rules
```
Or paste `firestore.rules` manually in **Firestore → Rules** in the console.

## 6. Run locally (required)
**Do not double-click `admin.html`.** Firebase modules need HTTP.

Use any static server:
```bash
npx serve .
```
Then open:
- **Admin:** `http://localhost:3000/admin.html`
- **Cafe page:** `http://localhost:3000/preview.html?id=tut-restaurant`

Add `localhost` under **Authentication → Settings → Authorized domains** if login fails.

## Troubleshooting: login works but buttons do nothing

1. **Red banner at top** – read the message. Most often it is `permission-denied`.
2. **Publish Firestore rules** – Firebase Console → Firestore → Rules → paste `firestore.rules` → **Publish**.
3. **Create Firestore database** – Build → Firestore Database → Create database (if not done yet).
4. **Use a local server** – opening the HTML file directly (`file://`) breaks Firebase actions.
5. **Hard refresh** – press `Ctrl+Shift+R` after updating files.
6. **Check browser console** – press `F12` → Console tab for errors.

## How expiry works
- Admin sets an **Expire Date** on each profile
- **Expired profiles** show in **red** in the admin dashboard
- Public link (`preview.html?id=SLUG`) shows a **blocked page** until admin sets a new future expire date
- Filter tabs: **All | Active | Expired**

## First-time setup
1. Sign in at `admin.html`
2. Click **Import TUT Sample** to add the TUT Restaurant profile
3. Edit profiles, set expire dates, and copy public links from the dashboard
