import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

// Replace with your Firebase project settings (Firebase Console → Project settings)
const firebaseConfig = {
    apiKey: "AIzaSyAGbbBQ9dBGZP-FO2EpA9-asL5Blz0fke4",
    authDomain: "auracafes-4eadb.firebaseapp.com",
    projectId: "auracafes-4eadb",
    storageBucket: "auracafes-4eadb.firebasestorage.app",
    messagingSenderId: "530540501197",
    appId: "1:530540501197:web:f83f4fcd30505fc6cc3184"
  };

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const CAFE_COLLECTION = 'cafeProfiles';

export function isProfileExpired(expireDate) {
    if (!expireDate) return false;
    const expiry = new Date(expireDate);
    if (Number.isNaN(expiry.getTime())) return false;
    expiry.setHours(23, 59, 59, 999);
    return new Date() > expiry;
}

export function formatExpireDate(expireDate) {
    if (!expireDate) return 'No expiry';
    const d = new Date(expireDate);
    if (Number.isNaN(d.getTime())) return 'Invalid date';
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function toDateInputValue(expireDate) {
    if (!expireDate) return '';
    const d = new Date(expireDate);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
}

export function getProfileUrl(slug) {
    const base = window.location.href.replace(/[^/]*$/, '');
    return `${base}preview.html?id=${encodeURIComponent(slug)}`;
}
