import {
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
    collection,
    doc,
    getDocs,
    setDoc,
    deleteDoc,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {
    auth,
    db,
    CAFE_COLLECTION,
    isProfileExpired,
    formatExpireDate,
    toDateInputValue,
    getProfileUrl
} from './firebase-config.js';
import { createDefaultProfile, THEME_FIELDS, DEFAULT_THEME, CARD_DEFINITIONS, getCardVisibility } from './default-profile.js';
import { parseQuickAdd, getQuickAddHelp, profileToQuickAddText } from './quick-add.js';

const AUTH_SESSION_KEY = 'auraAdminExplicitLogin';
const AUTH_TIME_KEY = 'auraAdminLoginTime';
const SESSION_MAX_MS = 8 * 60 * 60 * 1000;
const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

let profiles = [];
let currentFilter = 'all';
let isLoading = false;

const loginScreen = document.getElementById('login-screen');
const adminScreen = document.getElementById('admin-screen');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const profilesContainer = document.getElementById('profiles-container');
const emptyState = document.getElementById('empty-state');
const editModal = document.getElementById('edit-modal');
const profileForm = document.getElementById('profile-form');
const statusBanner = document.getElementById('status-banner');
const retryLoadBtn = document.getElementById('retry-load-btn');
const addProfileBtn = document.getElementById('add-profile-btn');
const themeFieldsEl = document.getElementById('theme-fields');
const cardVisibilityEl = document.getElementById('card-visibility-fields');

let idleTimer = null;
let authReady = false;
let loginInProgress = false;
let lastParsedProfile = null;

const quickTerminal = document.getElementById('quick-terminal');
const quickTerminalOutput = document.getElementById('quick-terminal-output');
const quickTerminalInput = document.getElementById('quick-terminal-input');

function markExplicitLogin() {
    sessionStorage.setItem(AUTH_SESSION_KEY, '1');
    sessionStorage.setItem(AUTH_TIME_KEY, String(Date.now()));
}

function clearExplicitLogin() {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(AUTH_TIME_KEY);
}

function hasValidExplicitSession() {
    if (sessionStorage.getItem(AUTH_SESSION_KEY) !== '1') return false;
    const loginTime = parseInt(sessionStorage.getItem(AUTH_TIME_KEY) || '0', 10);
    if (!loginTime) return false;
    return Date.now() - loginTime < SESSION_MAX_MS;
}

function showAdminPanel(user) {
    loginScreen.classList.add('hidden');
    adminScreen.classList.remove('hidden');
    document.body.classList.add('dashboard-mode');
    document.getElementById('admin-email').textContent = user.email;
    resetIdleTimer();
}

function showLoginPanel() {
    adminScreen.classList.add('hidden');
    loginScreen.classList.remove('hidden');
    document.body.classList.remove('dashboard-mode');
    hideStatus();
    profiles = [];
    clearIdleTimer();
    document.getElementById('login-email').value = '';
    document.getElementById('login-password').value = '';
}

async function forceLogout(reason) {
    clearExplicitLogin();
    clearIdleTimer();
    try {
        await signOut(auth);
    } catch (e) {
        console.error(e);
    }
    showLoginPanel();
    if (reason) showLoginError(reason);
}

function resetIdleTimer() {
    clearIdleTimer();
    idleTimer = setTimeout(() => {
        forceLogout('Session expired due to inactivity. Please sign in again.');
    }, IDLE_TIMEOUT_MS);
}

function clearIdleTimer() {
    if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
    }
}

['click', 'keydown', 'mousemove', 'touchstart', 'scroll'].forEach(evt => {
    document.addEventListener(evt, () => {
        if (authReady && !adminScreen.classList.contains('hidden')) resetIdleTimer();
    }, { passive: true });
});

function initCardVisibilityFields() {
    if (!cardVisibilityEl) return;
    cardVisibilityEl.innerHTML = CARD_DEFINITIONS.map(c => `
        <label class="inline card-toggle" title="${escapeHtml(c.hint)}">
            <input type="checkbox" id="card-${c.key}" data-card-key="${c.key}" checked>
            ${escapeHtml(c.label)}
        </label>
    `).join('');
}

function readCardsFromForm() {
    const cards = {};
    CARD_DEFINITIONS.forEach(c => {
        const el = document.getElementById(`card-${c.key}`);
        cards[c.key] = el ? el.checked : true;
    });
    return cards;
}

function fillCardVisibilityForm(profile = {}) {
    CARD_DEFINITIONS.forEach(c => {
        const el = document.getElementById(`card-${c.key}`);
        if (el) el.checked = getCardVisibility(profile, c.key);
    });
}

function resetCardVisibilityForm() {
    CARD_DEFINITIONS.forEach(c => {
        const el = document.getElementById(`card-${c.key}`);
        if (el) el.checked = true;
    });
}

function initThemeFields() {
    themeFieldsEl.innerHTML = THEME_FIELDS.map(f => `
        <div class="form-row">
            <label for="theme-${f.key}">${f.label}</label>
            <input type="text" id="theme-${f.key}" data-theme-key="${f.key}" placeholder="${f.placeholder}">
        </div>
    `).join('');
}

function showToast(message, type = 'success') {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}

function showStatus(message, type = 'info') {
    statusBanner.textContent = message;
    statusBanner.className = `status-banner ${type}`;
    statusBanner.classList.remove('hidden');
}

function hideStatus() {
    statusBanner.classList.add('hidden');
}

function showLoginError(msg) {
    loginError.textContent = msg;
    loginError.classList.remove('hidden');
}

function hideLoginError() {
    loginError.classList.add('hidden');
}

function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getFirebaseErrorMessage(err) {
    const code = err?.code || '';
    const messages = {
        'permission-denied': 'Firestore permission denied. Publish firestore.rules in Firebase Console → Firestore → Rules.',
        'unauthenticated': 'Session expired. Please log in again.',
        'not-found': 'Firestore database not found. Create it in Firebase Console.',
        'unavailable': 'Firebase unavailable. Check your internet connection.',
        'failed-precondition': 'Firestore not set up yet. Create the database first.'
    };
    return messages[code] || err?.message || 'Unknown Firebase error';
}

function sanitizeForFirestore(value) {
    if (value === undefined) return null;
    if (value === null) return null;
    if (Array.isArray(value)) return value.map(sanitizeForFirestore);
    if (typeof value === 'object' && !(value instanceof Date)) {
        const out = {};
        Object.keys(value).forEach(key => {
            const sanitized = sanitizeForFirestore(value[key]);
            if (sanitized !== undefined) out[key] = sanitized;
        });
        return out;
    }
    return value;
}

function setBusy(busy) {
    isLoading = busy;
    [addProfileBtn, retryLoadBtn].forEach(btn => { if (btn) btn.disabled = busy; });
    const saveBtn = profileForm.querySelector('button[type="submit"]');
    if (saveBtn) saveBtn.disabled = busy;
}

async function ensureAuthReady(user) {
    await user.getIdToken(true);
}

function getSelectedLanguages() {
    const langs = [];
    if (document.getElementById('lang-en').checked) langs.push('en');
    if (document.getElementById('lang-ar').checked) langs.push('ar');
    return langs;
}

function readThemeFromForm() {
    const theme = { ...DEFAULT_THEME };
    THEME_FIELDS.forEach(f => {
        const el = document.getElementById(`theme-${f.key}`);
        if (el && el.value.trim()) theme[f.key] = el.value.trim();
    });
    return theme;
}

function fillThemeForm(theme = {}) {
    THEME_FIELDS.forEach(f => {
        const el = document.getElementById(`theme-${f.key}`);
        if (el) el.value = theme[f.key] || DEFAULT_THEME[f.key] || '';
    });
}

async function loadProfiles() {
    setBusy(true);
    showStatus('Loading profiles…', 'info');
    retryLoadBtn.classList.add('hidden');
    try {
        const snap = await getDocs(collection(db, CAFE_COLLECTION));
        profiles = snap.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        renderProfiles();
        updateStats();
        hideStatus();
    } catch (err) {
        console.error(err);
        const msg = getFirebaseErrorMessage(err);
        showStatus(msg, 'error');
        retryLoadBtn.classList.remove('hidden');
        showToast(msg, 'error');
        profiles = [];
        renderProfiles();
        updateStats();
    } finally {
        setBusy(false);
    }
}

function updateStats() {
    const expired = profiles.filter(p => isProfileExpired(p.expireDate));
    document.getElementById('stat-total').textContent = profiles.length;
    document.getElementById('stat-active').textContent = profiles.length - expired.length;
    document.getElementById('stat-expired').textContent = expired.length;
}

function getFilteredProfiles() {
    if (currentFilter === 'active') return profiles.filter(p => !isProfileExpired(p.expireDate));
    if (currentFilter === 'expired') return profiles.filter(p => isProfileExpired(p.expireDate));
    return profiles;
}

function renderProfiles() {
    const filtered = getFilteredProfiles();
    profilesContainer.innerHTML = '';
    if (filtered.length === 0) {
        emptyState.classList.remove('hidden');
        emptyState.querySelector('p').textContent = currentFilter === 'all'
            ? 'No profiles yet. Click "+ Add Profile" to create one.'
            : `No ${currentFilter} profiles found.`;
        return;
    }
    emptyState.classList.add('hidden');

    filtered.forEach(profile => {
        const expired = isProfileExpired(profile.expireDate);
        const url = getProfileUrl(profile.slug || profile.id);
        const langs = (profile.languages || ['en']).map(l => `<span class="lang-tag">${l.toUpperCase()}</span>`).join('');
        const card = document.createElement('div');
        card.className = `profile-card${expired ? ' expired' : ''}`;
        card.innerHTML = `
            <div class="profile-card-header">
                <img src="${escapeHtml(profile.logo || '')}" alt="" onerror="this.style.display='none'">
                <div>
                    <h3>${escapeHtml(profile.name || 'Unnamed')}</h3>
                    <div class="meta">${escapeHtml(profile.type || 'cafe')} · ${escapeHtml(profile.slug || profile.id)}</div>
                    <div class="lang-tags">${langs}</div>
                    <span class="status-badge">${expired ? 'Expired' : 'Active'}</span>
                </div>
            </div>
            <a class="profile-link" href="${expired ? '#' : escapeHtml(url)}" ${expired ? 'onclick="return false;"' : 'target="_blank"'}>${escapeHtml(url)}</a>
            <div class="expire-info ${expired ? 'expired-text' : ''}">${expired ? 'Expired' : 'Expires'}: ${formatExpireDate(profile.expireDate)}</div>
            <div class="card-actions">
                <button type="button" class="btn btn-primary btn-sm" data-action="edit" data-id="${escapeHtml(profile.id)}">Edit</button>
                <button type="button" class="btn btn-ghost btn-sm" data-action="copy" data-url="${escapeHtml(url)}">Copy Link</button>
                <button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(profile.id)}">Delete</button>
            </div>`;
        profilesContainer.appendChild(card);
    });

    profilesContainer.querySelectorAll('[data-action="edit"]').forEach(btn => {
        btn.addEventListener('click', () => openEditModal(btn.dataset.id));
    });
    profilesContainer.querySelectorAll('[data-action="copy"]').forEach(btn => {
        btn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(btn.dataset.url);
                showToast('Link copied');
            } catch {
                showToast('Could not copy link', 'error');
            }
        });
    });
    profilesContainer.querySelectorAll('[data-action="delete"]').forEach(btn => {
        btn.addEventListener('click', () => deleteProfile(btn.dataset.id));
    });
}

function openEditModal(id, prefilledData = null) {
    document.getElementById('modal-title').textContent = id ? 'Edit Profile' : 'Add Profile';
    document.getElementById('profile-doc-id').value = id || '';

    let data;
    if (prefilledData) {
        data = prefilledData;
        if (id) data = { ...profiles.find(p => p.id === id), ...prefilledData };
    } else if (id) {
        data = profiles.find(p => p.id === id);
    } else {
        data = createDefaultProfile();
    }
    if (!data) {
        showToast('Profile not found', 'error');
        return;
    }

    applyProfileToForm(data, id);
    editModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function applyProfileToForm(data, docId = '') {
    if (docId !== undefined) document.getElementById('profile-doc-id').value = docId || '';

    document.getElementById('profile-name').value = data.name || '';
    document.getElementById('profile-slug').value = data.slug || '';
    document.getElementById('profile-type').value = data.type || 'cafe';
    document.getElementById('profile-expire').value = toDateInputValue(data.expireDate);
    document.getElementById('profile-logo').value = data.logo || '';
    document.getElementById('profile-favicon').value = data.favicon || '';

    const langs = (data.languages || ['en', 'ar']).filter(l => l === 'en' || l === 'ar');
    document.getElementById('lang-en').checked = langs.includes('en');
    document.getElementById('lang-ar').checked = langs.includes('ar');

    document.getElementById('welcome-en').value = data.welcomeText?.en || '';
    document.getElementById('welcome-ar').value = data.welcomeText?.ar || '';

    let menuLinks = data.menuLinks || {};
    if (!menuLinks.ar && !menuLinks.en) {
        const legacy = data.translations?.en?.menu || data.translations?.ar?.menu || [];
        menuLinks = { ar: legacy[0]?.link || '', en: legacy[1]?.link || '' };
    }
    document.getElementById('menu-link-ar').value = menuLinks.ar || '';
    document.getElementById('menu-link-en').value = menuLinks.en || '';

    fillCardVisibilityForm(data);

    document.getElementById('payment-instapay').value = data.payment?.instapay?.url || data.payment?.instapay?.number || '';
    document.getElementById('payment-vodafone').value = data.payment?.vodafoneCash?.number || data.payment?.vodafoneCash?.url || '';
    document.getElementById('google-review-url').value = data.googleReview?.url || '';
    document.getElementById('wifi-network').value = data.wifi?.networkName || '';
    document.getElementById('wifi-password').value = data.wifi?.password || '';

    fillThemeForm(data.theme);

    document.getElementById('location-hours').value = data.location?.hours || '';
    document.getElementById('location-map-link').value = data.location?.mapLink || '';
    document.getElementById('location-map-image').value = data.location?.mapImage || '';

    const t = data.translations || {};
    document.getElementById('address-en').value = t.en?.address || '';
    document.getElementById('address-ar').value = t.ar?.address || '';

    document.getElementById('social-whatsapp').value = data.social?.whatsapp || '';
    document.getElementById('social-whatsappChannel').value = data.social?.whatsappChannel || '';
    document.getElementById('social-facebook').value = data.social?.facebook || '';
    document.getElementById('social-instagram').value = data.social?.instagram || '';
    document.getElementById('social-tiktok').value = data.social?.tiktok || '';
    document.getElementById('social-telegram').value = data.social?.telegram || '';
}

function closeEditModal() {
    editModal.classList.add('hidden');
    document.body.style.overflow = '';
    profileForm.reset();
    document.getElementById('lang-en').checked = true;
    document.getElementById('lang-ar').checked = true;
    resetCardVisibilityForm();
}

function buildProfileFromForm(existing = {}) {
    const slug = document.getElementById('profile-slug').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const languages = getSelectedLanguages();
    if (languages.length === 0) {
        throw new Error('Select at least one language (English or Arabic).');
    }

    const baseTranslations = existing.translations || createDefaultProfile().translations;
    const translations = {};
    languages.forEach(lang => {
        if (baseTranslations[lang]) {
            translations[lang] = {
                ...baseTranslations[lang],
                address: document.getElementById(`address-${lang}`)?.value.trim() || baseTranslations[lang].address
            };
        }
    });

    const cards = readCardsFromForm();

    return {
        name: document.getElementById('profile-name').value.trim(),
        slug,
        type: document.getElementById('profile-type').value,
        expireDate: document.getElementById('profile-expire').value || '',
        logo: document.getElementById('profile-logo').value.trim(),
        favicon: document.getElementById('profile-favicon').value.trim(),
        welcomeText: {
            en: document.getElementById('welcome-en').value.trim(),
            ar: document.getElementById('welcome-ar').value.trim()
        },
        theme: readThemeFromForm(),
        languages,
        menuLinks: {
            ar: document.getElementById('menu-link-ar').value.trim(),
            en: document.getElementById('menu-link-en').value.trim()
        },
        payment: {
            enabled: cards.instapay || cards.vodafoneCash,
            instapay: {
                url: document.getElementById('payment-instapay').value.trim(),
                label: 'Instapay'
            },
            vodafoneCash: {
                number: document.getElementById('payment-vodafone').value.trim(),
                label: 'Vodafone Cash'
            }
        },
        wifi: {
            enabled: cards.wifi,
            networkName: document.getElementById('wifi-network').value.trim(),
            password: document.getElementById('wifi-password').value.trim()
        },
        googleReview: {
            enabled: cards.googleReview,
            url: document.getElementById('google-review-url').value.trim()
        },
        cards,
        translations,
        social: {
            whatsapp: document.getElementById('social-whatsapp').value.trim(),
            whatsappChannel: document.getElementById('social-whatsappChannel').value.trim(),
            facebook: document.getElementById('social-facebook').value.trim(),
            instagram: document.getElementById('social-instagram').value.trim(),
            tiktok: document.getElementById('social-tiktok').value.trim(),
            telegram: document.getElementById('social-telegram').value.trim()
        },
        location: {
            hours: document.getElementById('location-hours').value.trim(),
            mapLink: document.getElementById('location-map-link').value.trim(),
            mapImage: document.getElementById('location-map-image').value.trim()
        },
        updatedAt: serverTimestamp()
    };
}

async function saveProfileData(profileData, existingId = '') {
    const slug = (profileData.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (!slug) throw new Error('URL slug is required');

    const duplicate = profiles.find(p => p.slug === slug && p.id !== existingId);
    if (duplicate) throw new Error('Another profile uses this slug');

    const existing = existingId ? profiles.find(p => p.id === existingId) : {};
    const merged = {
        ...createDefaultProfile(),
        ...existing,
        ...profileData,
        slug,
        translations: {
            ...(existing.translations || createDefaultProfile().translations),
            ...(profileData.translations || {})
        },
        theme: { ...DEFAULT_THEME, ...(existing.theme || {}), ...(profileData.theme || {}) },
        updatedAt: serverTimestamp()
    };

    if (!existingId) merged.createdAt = serverTimestamp();

    const id = existingId || slug;
    const data = sanitizeForFirestore(merged);
    if (auth.currentUser) await ensureAuthReady(auth.currentUser);
    await setDoc(doc(db, CAFE_COLLECTION, id), data, { merge: true });
    return id;
}

async function saveProfileFromQuick(profileData) {
    const existing = profiles.find(p => p.slug === profileData.slug || p.id === profileData.slug);
    setBusy(true);
    try {
        await saveProfileData(profileData, existing?.id || '');
        showToast(existing ? 'Profile updated via Quick Add' : 'Profile created via Quick Add');
        terminalLog(`Saved → preview.html?id=${profileData.slug}`, 'success');
        await loadProfiles();
        lastParsedProfile = null;
    } catch (err) {
        terminalLog(err.message, 'error');
        showToast(err.message, 'error');
    } finally {
        setBusy(false);
    }
}

async function saveProfile(e) {
    e.preventDefault();
    if (isLoading) return;

    const docId = document.getElementById('profile-doc-id').value;
    const slug = document.getElementById('profile-slug').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (!slug) {
        showToast('URL slug is required', 'error');
        return;
    }

    const duplicate = profiles.find(p => p.slug === slug && p.id !== docId);
    if (duplicate) {
        showToast('Another profile uses this slug', 'error');
        return;
    }

    let data;
    try {
        const existing = docId ? profiles.find(p => p.id === docId) : {};
        data = sanitizeForFirestore(buildProfileFromForm(existing));
    } catch (err) {
        showToast(err.message, 'error');
        return;
    }

    const id = docId || slug;
    setBusy(true);
    try {
        if (auth.currentUser) await ensureAuthReady(auth.currentUser);
        if (!docId) data.createdAt = serverTimestamp();
        await setDoc(doc(db, CAFE_COLLECTION, id), data, { merge: true });
        showToast(docId ? 'Profile updated — colors & fonts applied on save' : 'Profile created');
        closeEditModal();
        await loadProfiles();
    } catch (err) {
        console.error(err);
        const msg = getFirebaseErrorMessage(err);
        showToast(msg, 'error');
        showStatus(msg, 'error');
    } finally {
        setBusy(false);
    }
}

async function deleteProfile(id) {
    const profile = profiles.find(p => p.id === id);
    if (!profile || !confirm(`Delete "${profile.name}"?`)) return;
    setBusy(true);
    try {
        if (auth.currentUser) await ensureAuthReady(auth.currentUser);
        await deleteDoc(doc(db, CAFE_COLLECTION, id));
        showToast('Profile deleted');
        await loadProfiles();
    } catch (err) {
        showToast(getFirebaseErrorMessage(err), 'error');
    } finally {
        setBusy(false);
    }
}

initThemeFields();
initCardVisibilityFields();

function terminalLog(text, type = 'system') {
    const line = document.createElement('div');
    line.className = `line-${type}`;
    line.textContent = text;
    quickTerminalOutput.appendChild(line);
    quickTerminalOutput.scrollTop = quickTerminalOutput.scrollHeight;
}

function openQuickTerminal(prefill = '') {
    quickTerminal.classList.remove('hidden');
    if (!quickTerminalOutput.childElementCount) {
        terminalLog('AURA Quick Add ready. Type help for commands.', 'system');
    }
    quickTerminalInput.value = prefill;
    quickTerminalInput.focus();
}

function closeQuickTerminal() {
    quickTerminal.classList.add('hidden');
}

async function runQuickAddInput() {
    const input = quickTerminalInput.value.trim();
    if (!input) return;

    terminalLog(`$ ${input.split('\n')[0]}${input.includes('\n') ? ' ...' : ''}`, 'cmd');
    quickTerminalInput.value = '';

    const result = parseQuickAdd(input, lastParsedProfile);

    if (result.type === 'noop') return;

    if (result.type === 'help') {
        terminalLog(result.message, 'system');
        return;
    }

    if (result.type === 'clear') {
        quickTerminalOutput.innerHTML = '';
        lastParsedProfile = null;
        terminalLog('Terminal cleared.', 'system');
        return;
    }

    if (result.type === 'error') {
        terminalLog(result.message, 'error');
        return;
    }

    if (result.type === 'edit') {
        const profile = profiles.find(p => p.slug === result.slug || p.id === result.slug);
        if (!profile) {
            terminalLog(`Profile not found: ${result.slug}`, 'error');
            return;
        }
        lastParsedProfile = profile;
        quickTerminalInput.value = profileToQuickAddText(profile);
        terminalLog(`Loaded "${profile.name}". Edit fields and type save.`, 'success');
        return;
    }

    if (result.type === 'save') {
        if (!lastParsedProfile) {
            terminalLog('Nothing to save. Parse a profile first.', 'error');
            return;
        }
        await saveProfileFromQuick(lastParsedProfile);
        return;
    }

    if (result.type === 'open') {
        if (!lastParsedProfile) {
            terminalLog('Nothing to open. Parse a profile first.', 'error');
            return;
        }
        const existing = profiles.find(p => p.slug === lastParsedProfile.slug);
        openEditModal(existing?.id || null, lastParsedProfile);
        closeQuickTerminal();
        return;
    }

    if (result.type === 'profile') {
        lastParsedProfile = result.profile;
        terminalLog(result.message, 'success');
        terminalLog(`  slug: ${result.profile.slug} · langs: ${(result.profile.languages || []).join(',')}`, 'system');
        terminalLog('Type save to publish, or open to review in editor.', 'system');
    }
}

document.getElementById('quick-add-btn').addEventListener('click', () => openQuickTerminal());
document.getElementById('quick-terminal-close').addEventListener('click', closeQuickTerminal);
document.getElementById('quick-run-btn').addEventListener('click', () => runQuickAddInput());
document.getElementById('quick-save-btn').addEventListener('click', async () => {
    if (!lastParsedProfile) {
        await runQuickAddInput();
    }
    if (lastParsedProfile) await saveProfileFromQuick(lastParsedProfile);
});
document.getElementById('quick-open-btn').addEventListener('click', () => {
    if (!lastParsedProfile) {
        terminalLog('Parse a profile first, then open in editor.', 'error');
        return;
    }
    const existing = profiles.find(p => p.slug === lastParsedProfile.slug);
    openEditModal(existing?.id || null, lastParsedProfile);
    closeQuickTerminal();
});

quickTerminalInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        runQuickAddInput();
    }
    if (e.key === 'Escape') closeQuickTerminal();
});

document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (quickTerminal.classList.contains('hidden')) openQuickTerminal();
        else closeQuickTerminal();
    }
    if (e.key === 'Escape' && !editModal.classList.contains('hidden')) closeEditModal();
    else if (e.key === 'Escape' && !quickTerminal.classList.contains('hidden')) closeQuickTerminal();
});

loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    hideLoginError();
    const submitBtn = loginForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    loginInProgress = true;
    try {
        await signInWithEmailAndPassword(
            auth,
            document.getElementById('login-email').value.trim(),
            document.getElementById('login-password').value
        );
        markExplicitLogin();
    } catch (err) {
        showLoginError(err.code === 'auth/invalid-credential' ? 'Invalid email or password' : err.message);
    } finally {
        loginInProgress = false;
        submitBtn.disabled = false;
    }
});

document.getElementById('logout-btn').addEventListener('click', () => forceLogout());
addProfileBtn.addEventListener('click', () => openEditModal(null));
retryLoadBtn.addEventListener('click', () => loadProfiles());
document.getElementById('close-modal').addEventListener('click', closeEditModal);
document.getElementById('cancel-edit').addEventListener('click', closeEditModal);
profileForm.addEventListener('submit', saveProfile);

document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentFilter = tab.dataset.filter;
        renderProfiles();
    });
});

editModal.addEventListener('click', e => { if (e.target === editModal) closeEditModal(); });

onAuthStateChanged(auth, async user => {
    const allowed = user && (hasValidExplicitSession() || loginInProgress);

    if (allowed) {
        authReady = true;
        showAdminPanel(user);
        try {
            await ensureAuthReady(user);
            if (hasValidExplicitSession() || loginInProgress) {
                await loadProfiles();
            }
        } catch (err) {
            showStatus(getFirebaseErrorMessage(err), 'error');
            retryLoadBtn.classList.remove('hidden');
        }
    } else {
        authReady = false;
        if (user) {
            await signOut(auth);
            return;
        }
        showLoginPanel();
    }
});

if (window.location.protocol === 'file:') {
    showLoginError('Use a local server: python -m http.server 3456 → http://localhost:3456/admin.html');
}
