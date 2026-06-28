import { collection, getDocs, query, where, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { db, CAFE_COLLECTION, isProfileExpired } from './firebase-config.js';
import { getTranslationPack, getCardVisibility } from './default-profile.js';

const params = new URLSearchParams(window.location.search);
const profileId = params.get('id') || params.get('slug');

const LANG_ICONS = {
    en: { src: 'https://cdn-icons-png.flaticon.com/512/323/323310.png', alt: 'English' },
    ar: { src: 'https://i.postimg.cc/LhdmTMM0/efbd5049f6f68faadf3e03ae8cd4584d.jpg', alt: 'Arabic' }
};
const PAYMENT_ICONS = {
    instapay: 'assets/payments/instapay.png',
    vodafoneCash: 'assets/payments/vodafone-cash.png',
    googleReview: 'assets/payments/google-review.png'
};
const LANG_LABELS = { en: 'English', ar: 'العربية' };

let activeProfile = null;
let contentSlides = [];
let current = 0;

function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showExpiredScreen(name) {
    document.body.innerHTML = `
        <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#1a1a2e,#16213e);color:#fff;font-family:Manrope,sans-serif;padding:2rem;text-align:center;">
            <div style="max-width:420px;background:rgba(255,255,255,0.08);border:2px solid #e74c3c;border-radius:1.5rem;padding:2.5rem 2rem;">
                <div style="font-size:3rem;margin-bottom:1rem;">⛔</div>
                <h1 style="color:#e74c3c;margin:0 0 1rem;">Profile Expired</h1>
                <p style="opacity:0.9;line-height:1.6;margin:0;">The profile for <strong>${escapeHtml(name || 'this cafe')}</strong> has expired.</p>
            </div>
        </div>`;
    document.title = 'Profile Expired';
}

function showNotFound() {
    document.body.innerHTML = `
        <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f8e1c1;font-family:Manrope,sans-serif;padding:2rem;text-align:center;">
            <div style="max-width:420px;background:#fff;border-radius:1.5rem;padding:2.5rem 2rem;">
                <h1 style="color:#b98a5a;margin:0 0 1rem;">Profile Not Found</h1>
                <p style="color:#666;margin:0;">No profile matches this link.</p>
            </div>
        </div>`;
    document.title = 'Profile Not Found';
}

function applyTheme(theme = {}) {
    const root = document.documentElement;
    const map = {
        colorText: '--color-text',
        colorPrimary: '--color-primary',
        colorSecondary: '--color-secondary',
        colorSubtitle: '--color-subtitle',
        colorBgStart: '--color-bg-start',
        colorBgEnd: '--color-bg-end',
        colorCard: '--color-card',
        colorCardContent: '--color-card-content',
        colorMapBtn: '--color-map-btn'
    };
    Object.entries(map).forEach(([key, cssVar]) => {
        if (theme[key]) root.style.setProperty(cssVar, theme[key]);
    });
    const bodyFont = theme.fontBody || 'Manrope';
    const displayFont = theme.fontDisplay || 'UnifrakturCook';
    const link = document.getElementById('google-fonts');
    if (link) {
        link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(bodyFont)}:wght@400;700&family=${encodeURIComponent(displayFont)}:wght@700&display=swap`;
    }
    root.style.setProperty('--font-body', `'${bodyFont}', sans-serif`);
    root.style.setProperty('--font-display', `'${displayFont}', cursive`);
}

async function fetchProfile() {
    if (!profileId) return null;
    const bySlug = query(collection(db, CAFE_COLLECTION), where('slug', '==', profileId));
    const slugSnap = await getDocs(bySlug);
    if (!slugSnap.empty) return { id: slugSnap.docs[0].id, ...slugSnap.docs[0].data() };
    const docSnap = await getDoc(doc(db, CAFE_COLLECTION, profileId));
    if (docSnap.exists()) return { id: docSnap.id, ...docSnap.data() };
    return null;
}

function resolvePaymentUrl(item) {
    if (!item) return '';
    const raw = (item.url || item.number || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    if (/^ipn\.eg\//i.test(raw) || raw.includes('ipn.eg/')) {
        return raw.startsWith('http') ? raw : `https://${raw.replace(/^\/+/, '')}`;
    }
    return '';
}

function resolvePaymentNumber(item) {
    if (!item) return '';
    return (item.number || item.url || '').trim();
}

function hasMenuSlide(profile) {
    if (!getCardVisibility(profile, 'menu')) return false;
    const links = getMenuLinks(profile);
    const langs = profile.languages || ['en', 'ar'];
    return (langs.includes('ar') && links.ar) || (langs.includes('en') && links.en);
}

function hasPayWifiSlide(profile) {
    const pay = profile.payment || {};
    const wifi = profile.wifi || {};
    const hasInstapay = getCardVisibility(profile, 'instapay') && resolvePaymentUrl(pay.instapay);
    const hasVodafone = getCardVisibility(profile, 'vodafoneCash') && resolvePaymentNumber(pay.vodafoneCash);
    const hasWifi = getCardVisibility(profile, 'wifi') && (wifi.networkName || wifi.password);
    return hasInstapay || hasVodafone || hasWifi;
}

function hasGoogleReviewSlide(profile) {
    const review = profile.googleReview || {};
    return getCardVisibility(profile, 'googleReview') && !!review.url;
}

function hasSocialSlide(profile) {
    if (!getCardVisibility(profile, 'social')) return false;
    const social = profile.social || {};
    return !!(social.whatsapp || social.whatsappChannel || social.facebook || social.instagram || social.tiktok || social.telegram);
}

function hasVisitUsSlide(profile) {
    if (!getCardVisibility(profile, 'visitUs')) return false;
    const loc = profile.location || {};
    const t = profile.translations || {};
    return !!(loc.hours || loc.mapLink || loc.mapImage || t.en?.address || t.ar?.address);
}

function getMenuLinks(profile) {
    if (profile.menuLinks) return profile.menuLinks;
    const menu = profile.translations?.en?.menu || profile.translations?.ar?.menu || [];
    return { ar: menu[0]?.link || '', en: menu[1]?.link || menu[0]?.link || '' };
}

function buildMenuCards(lang, profile) {
    const t = getTranslationPack(lang, profile);
    const links = getMenuLinks(profile);
    const langs = profile.languages || ['en', 'ar'];
    const cards = [];

    if (langs.includes('ar') && links.ar) {
        cards.push({
            icon: `<img src="${LANG_ICONS.ar.src}" alt="AR" style="width:40px;height:40px;border-radius:0.5rem;border:2px solid var(--color-secondary);object-fit:cover;">`,
            title: t.menuAr || 'Arabic Menu',
            link: links.ar
        });
    }
    if (langs.includes('en') && links.en) {
        cards.push({
            icon: `<img src="${LANG_ICONS.en.src}" alt="EN" style="width:40px;height:40px;border-radius:0.5rem;border:2px solid var(--color-secondary);">`,
            title: t.menuEn || 'English Menu',
            link: links.en
        });
    }
    return cards.map(c =>
        `<div class="menu-card" onclick="window.open('${escapeHtml(c.link)}', '_blank')">${c.icon}<span class="menu-title">${escapeHtml(c.title)}</span><span class="social-btn" style="margin-left:auto;">${escapeHtml(t.open || 'Open')}</span></div>`
    ).join('');
}

function buildPaymentLinkCard({ icon, title, hint, url, btnLabel }) {
    const safeUrl = escapeHtml(url);
    return `
        <div class="info-card info-card-link payment-link-card" role="link" tabindex="0" onclick="window.open('${safeUrl}', '_blank')" onkeydown="if(event.key==='Enter')window.open('${safeUrl}','_blank')">
            <div class="info-card-icon payment-icon"><img src="${icon}" alt="${escapeHtml(title)}"></div>
            <div class="info-card-body">
                <div class="info-card-title">${escapeHtml(title)}</div>
                <div class="info-card-value">${escapeHtml(hint)}</div>
            </div>
            <span class="info-card-action pay-btn">${escapeHtml(btnLabel)}</span>
        </div>`;
}

function buildPayWifiCards(lang, profile) {
    const t = getTranslationPack(lang, profile);
    const pay = profile.payment || {};
    const wifi = profile.wifi || {};
    const cards = [];

    const instapayUrl = resolvePaymentUrl(pay.instapay);
    if (getCardVisibility(profile, 'instapay') && instapayUrl) {
        cards.push(buildPaymentLinkCard({
            icon: PAYMENT_ICONS.instapay,
            title: t.instapay || 'Instapay',
            hint: t.instapayHint || 'Tap to pay via InstaPay app',
            url: instapayUrl,
            btnLabel: t.payNow || 'Pay'
        }));
    }
    const vodafoneNumber = resolvePaymentNumber(pay.vodafoneCash);
    if (getCardVisibility(profile, 'vodafoneCash') && vodafoneNumber) {
        cards.push(`
            <div class="info-card">
                <div class="info-card-icon payment-icon"><img src="${PAYMENT_ICONS.vodafoneCash}" alt="${escapeHtml(t.vodafoneCash || 'Vodafone Cash')}"></div>
                <div class="info-card-body">
                    <div class="info-card-title">${escapeHtml(t.vodafoneCash || 'Vodafone Cash')}</div>
                    <div class="info-card-value">${escapeHtml(vodafoneNumber)}</div>
                </div>
                <button type="button" class="info-card-action" data-copy="${escapeHtml(vodafoneNumber)}">${escapeHtml(t.copy || 'Copy')}</button>
            </div>`);
    }
    if (getCardVisibility(profile, 'wifi') && (wifi.networkName || wifi.password)) {
        cards.push(`
            <div class="info-card">
                <div class="info-card-icon">📶</div>
                <div class="info-card-body">
                    <div class="info-card-title">${escapeHtml(t.wifiTitle || 'WiFi')}</div>
                    ${wifi.networkName ? `<div class="info-card-value"><strong>${escapeHtml(t.wifiNetwork || 'Network')}:</strong> ${escapeHtml(wifi.networkName)}</div>` : ''}
                    ${wifi.password ? `<div class="info-card-value"><strong>${escapeHtml(t.wifiPassword || 'Password')}:</strong> ${escapeHtml(wifi.password)}</div>` : ''}
                </div>
                ${wifi.password ? `<button type="button" class="info-card-action" data-copy="${escapeHtml(wifi.password)}">${escapeHtml(t.copy || 'Copy')}</button>` : ''}
            </div>`);
    }
    return cards.join('');
}

function buildGoogleReviewCard(lang, profile) {
    const t = getTranslationPack(lang, profile);
    const review = profile.googleReview || {};
    if (!getCardVisibility(profile, 'googleReview') || !review.url) return '';
    const safeUrl = escapeHtml(review.url);
    return `
        <div class="info-card info-card-link review-link-card" role="link" tabindex="0" onclick="window.open('${safeUrl}', '_blank')" onkeydown="if(event.key==='Enter')window.open('${safeUrl}','_blank')">
            <div class="info-card-icon payment-icon"><img src="${PAYMENT_ICONS.googleReview}" alt="${escapeHtml(t.googleReview || 'Google Review')}"></div>
            <div class="info-card-body">
                <div class="info-card-title">${escapeHtml(t.googleReview || 'Review us on Google')}</div>
                <div class="info-card-value">${escapeHtml(t.googleReviewHint || 'Share your experience with us')}</div>
            </div>
            <span class="info-card-action review-btn">${escapeHtml(t.googleReviewBtn || 'Review')}</span>
        </div>`;
}

window.copyText = function (text, btn) {
    navigator.clipboard.writeText(text).then(() => {
        const orig = btn.textContent;
        btn.textContent = '✓';
        setTimeout(() => { btn.textContent = orig; }, 1500);
    }).catch(() => { window.prompt('Copy:', text); });
};

document.addEventListener('click', e => {
    const btn = e.target.closest('[data-copy]');
    if (btn) {
        e.preventDefault();
        copyText(btn.dataset.copy, btn);
    }
});

function buildSocialList(profile, t) {
    const items = [
        { key: 'whatsapp', label: t.whatsappChat, type: 'whatsapp' },
        { key: 'whatsappChannel', label: t.whatsappChannel, type: 'whatsapp' },
        { key: 'facebook', label: t.facebook, type: 'facebook' },
        { key: 'instagram', label: t.instagram, type: 'instagram' },
        { key: 'tiktok', label: t.tiktok, type: 'tiktok' },
        { key: 'telegram', label: t.telegram, type: 'telegram' }
    ];
    const social = profile.social || {};
    return items.filter(i => social[i.key]).map(i => {
        const href = social[i.key];
        let icon = '';
        if (i.type === 'whatsapp') {
            icon = `<svg width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#25D366"/><path d="M22.5 20.5c-.3-.15-1.8-.9-2.1-1-.3-.1-.5-.15-.7.15-.2.3-.8 1-1 1.2-.2.2-.4.25-.7.1-.3-.15-1.2-.45-2.3-1.45-.85-.75-1.4-1.7-1.55-1.95-.15-.25-.02-.43.13-.58.13-.13.3-.35.45-.53.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.08-.15-.7-1.6-.95-2.2-.25-.58-.5-.5-.7-.5-.18-.01-.38-.01-.58-.01-.2 0-.53.08-.8.38-.27.3-1.05 1.02-1.05 2.5 0 1.48 1.08 2.92 1.23 3.12.15.2 2.13 3.25 5.16 4.43.72.25 1.29.4 1.73.51.73.17 1.4.15 1.93.09.59-.07 1.8-.73 2.06-1.44.25-.71.25-1.32.18-1.44-.07-.12-.27-.2-.57-.36z" fill="#fff"/></svg>`;
        } else if (i.type === 'facebook') {
            icon = `<svg width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#1877F3"/><path d="M21 11h-2a1 1 0 0 0-1 1v2h3l-.5 3h-2.5v7h-3v-7h-2v-3h2v-2a4 4 0 0 1 4-4h2v3z" fill="#fff"/></svg>`;
        } else if (i.type === 'instagram') {
            icon = `<svg width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#fff"/><rect x="8" y="8" width="16" height="16" rx="5" fill="#E1306C"/><circle cx="16" cy="16" r="5" fill="#fff"/><circle cx="21" cy="11" r="1.5" fill="#fff"/></svg>`;
        } else if (i.type === 'tiktok') {
            icon = `<img src="https://i.postimg.cc/q7JLTypB/e10e3f21d3b4e0f40b04b8fee7f40da4.jpg" alt="TikTok" width="32" height="32" style="border-radius:6px;object-fit:cover;" />`;
        } else {
            icon = `<img src="https://i.postimg.cc/432zR08w/download.jpg" alt="Telegram" width="32" height="32" style="border-radius:6px;object-fit:cover;" />`;
        }
        return `<a href="${escapeHtml(href)}" class="social-btn" target="_blank" style="background:var(--color-primary);color:#fff;">${icon}${escapeHtml(i.label)}</a>`;
    }).join('');
}

function applyTranslation(lang, profile) {
    const t = getTranslationPack(lang, profile);
    if (!t) return;

    const langTitle = document.getElementById('lang-title');
    if (langTitle) langTitle.textContent = t.langTitle;

    const menuTitle = document.getElementById('menu-title');
    if (menuTitle) menuTitle.textContent = t.menuTitle;

    const menuList = document.querySelector('#slide-1 .menu-list');
    if (menuList) menuList.innerHTML = buildMenuCards(lang, profile);

    const payTitle = document.getElementById('pay-wifi-title');
    if (payTitle) payTitle.textContent = t.payWifiTitle || 'Payment & WiFi';

    const payList = document.getElementById('pay-wifi-list');
    if (payList) payList.innerHTML = buildPayWifiCards(lang, profile);

    const reviewTitle = document.getElementById('google-review-title');
    if (reviewTitle) reviewTitle.textContent = t.googleReviewTitle || t.googleReview || 'Google Review';

    const reviewList = document.getElementById('google-review-list');
    if (reviewList) reviewList.innerHTML = buildGoogleReviewCard(lang, profile);

    const followUs = document.getElementById('follow-us-title');
    if (followUs) followUs.textContent = t.followUs;

    const socialList = document.getElementById('social-list');
    if (socialList) socialList.innerHTML = buildSocialList(profile, t);

    const visitUs = document.getElementById('visit-us-title');
    if (visitUs) visitUs.textContent = t.visitUs;
    document.getElementById('working-hours').textContent = t.workingHours;
    document.getElementById('everyday').innerHTML = `<strong>${escapeHtml(t.everyday)}</strong> ${escapeHtml(profile.location?.hours || '')}`;
    document.getElementById('location-title').textContent = t.location;
    document.getElementById('address').textContent = t.address;

    const mapLink = profile.location?.mapLink || '#';
    document.getElementById('map-preview-link').href = mapLink;
    const mapImg = document.getElementById('map-preview-img');
    if (profile.location?.mapImage) mapImg.src = profile.location.mapImage;
    const viewMapBtn = document.getElementById('view-map-btn');
    viewMapBtn.href = mapLink;
    viewMapBtn.textContent = t.viewMap;
    viewMapBtn.style.background = 'var(--color-map-btn)';
    viewMapBtn.style.color = '#fff';
}

function buildContentSlides(profile) {
    const slides = [];
    const menuSlide = document.getElementById('slide-1');
    if (hasMenuSlide(profile)) {
        menuSlide.style.display = '';
        slides.push(menuSlide);
    } else {
        menuSlide.style.display = 'none';
    }
    const paySlide = document.getElementById('slide-pay');
    if (hasPayWifiSlide(profile)) {
        paySlide.style.display = '';
        slides.push(paySlide);
    } else {
        paySlide.style.display = 'none';
    }
    const reviewSlide = document.getElementById('slide-review');
    if (hasGoogleReviewSlide(profile)) {
        reviewSlide.style.display = '';
        slides.push(reviewSlide);
    } else {
        reviewSlide.style.display = 'none';
    }
    const socialSlide = document.getElementById('slide-2');
    if (hasSocialSlide(profile)) {
        socialSlide.style.display = '';
        slides.push(socialSlide);
    } else {
        socialSlide.style.display = 'none';
    }
    const visitSlide = document.getElementById('slide-3');
    if (hasVisitUsSlide(profile)) {
        visitSlide.style.display = '';
        slides.push(visitSlide);
    } else {
        visitSlide.style.display = 'none';
    }
    if (!slides.length) {
        menuSlide.style.display = '';
        slides.push(menuSlide);
    }
    return slides;
}

function buildNavDots(count) {
    const navDots = document.getElementById('nav-dots');
    navDots.innerHTML = '';
    for (let i = 0; i < count; i++) {
        const dot = document.createElement('div');
        dot.className = `nav-dot${i === 0 ? ' active' : ''}`;
        dot.dataset.index = i;
        dot.onclick = () => showSlide(i);
        navDots.appendChild(dot);
    }
}

function showSlide(idx) {
    if (!contentSlides.length) return;
    idx = Math.max(0, Math.min(idx, contentSlides.length - 1));
    contentSlides.forEach((slide, i) => {
        slide.classList.remove('active', 'in-left', 'in-right', 'fade-out', 'fade-in');
        if (i === idx) {
            slide.classList.add('active', 'fade-in');
            const logo = slide.querySelector('.slide-logo');
            if (logo) { logo.classList.remove('slide-logo'); void logo.offsetWidth; logo.classList.add('slide-logo'); }
        } else {
            slide.classList.add(i < idx ? 'in-left' : 'in-right');
        }
    });
    document.querySelectorAll('.nav-dot').forEach((dot, i) => dot.classList.toggle('active', i === idx));
    current = idx;
    const pptLogo = document.getElementById('ppt-logo');
    if (pptLogo) { pptLogo.classList.remove('visible'); void pptLogo.offsetWidth; pptLogo.classList.add('visible'); }
}

function enterMainSlides(profile, lang) {
    document.getElementById('slide-lang')?.remove();
    document.getElementById('slide-0')?.remove();
    contentSlides = buildContentSlides(profile);
    buildNavDots(contentSlides.length);
    current = 0;
    contentSlides.forEach((s, i) => {
        s.classList.remove('active', 'fade-in', 'fade-out', 'in-left', 'in-right');
        if (i === 0) s.classList.add('active', 'fade-in');
    });
    applyTranslation(lang, profile);
    showSlide(0);
    document.getElementById('nav-arrows').style.display = '';
    document.getElementById('nav-dots').style.display = '';
}

function initSlides(profile) {
    contentSlides = buildContentSlides(profile);
    buildNavDots(contentSlides.length);
    current = 0;

    document.getElementById('nav-arrows').style.display = 'none';
    document.getElementById('nav-dots').style.display = 'none';

    document.getElementById('arrow-left').onclick = () => { if (current > 0) showSlide(current - 1); };
    document.getElementById('arrow-right').onclick = () => { if (current < contentSlides.length - 1) showSlide(current + 1); };

    document.addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft' && current > 0) showSlide(current - 1);
        if (e.key === 'ArrowRight' && current < contentSlides.length - 1) showSlide(current + 1);
    });

    let startX = null;
    document.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
    document.addEventListener('touchend', e => {
        if (startX === null) return;
        const dx = e.changedTouches[0].clientX - startX;
        if (dx > 60 && current > 0) showSlide(current - 1);
        if (dx < -60 && current < contentSlides.length - 1) showSlide(current + 1);
        startX = null;
    }, { passive: true });

    setTimeout(() => {
        const pyramids = document.getElementById('pyramids-svg');
        if (pyramids) { pyramids.style.opacity = 1; pyramids.style.transform = 'translateY(0)'; }
    }, 200);

    const langs = (profile.languages || ['en', 'ar']).filter(l => LANG_LABELS[l]);

    setTimeout(() => {
        const intro = document.getElementById('slide-0');
        intro.classList.add('fade-out');
        setTimeout(() => {
            intro.classList.remove('active', 'fade-in', 'fade-out');
            if (langs.length === 1) {
                enterMainSlides(profile, langs[0]);
            } else {
                document.getElementById('slide-lang').classList.add('active', 'fade-in');
            }
        }, 0);
    }, 2000);

    document.querySelectorAll('.lang-btn').forEach(btn => {
        btn.onclick = function () {
            enterMainSlides(profile, btn.getAttribute('data-lang'));
        };
    });
}

function setupPage(profile) {
    activeProfile = profile;
    document.title = profile.name || 'Cafe Page';
    const favicon = document.getElementById('favicon');
    if (favicon && profile.favicon) favicon.href = profile.favicon;

    applyTheme(profile.theme);

    document.querySelectorAll('.site-logo').forEach(img => {
        if (profile.logo) img.src = profile.logo;
    });

    const welcome = document.getElementById('welcome-text');
    if (welcome) welcome.textContent = profile.welcomeText?.en || profile.name || '';

    const langs = (profile.languages || ['en', 'ar']).filter(l => LANG_LABELS[l]);
    const langContainer = document.getElementById('lang-buttons');
    if (langContainer && langs.length > 1) {
        langContainer.innerHTML = langs.map(lang => {
            const icon = LANG_ICONS[lang];
            return `<button type="button" class="lang-btn" data-lang="${lang}"><img src="${icon.src}" alt="${icon.alt}" />${LANG_LABELS[lang]}</button>`;
        }).join('');
    }

    initSlides(profile);
}

async function main() {
    if (!profileId) { showNotFound(); return; }
    try {
        const profile = await fetchProfile();
        if (!profile) { showNotFound(); return; }
        if (isProfileExpired(profile.expireDate)) { showExpiredScreen(profile.name); return; }
        setupPage(profile);
    } catch (err) {
        console.error(err);
        document.body.innerHTML = `<div style="padding:2rem;font-family:sans-serif;text-align:center;color:#333;"><h2>Unable to load profile</h2><p>${escapeHtml(err.message)}</p></div>`;
    }
}

document.addEventListener('touchstart', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) e.preventDefault();
    lastTouchEnd = now;
}, false);

main();
