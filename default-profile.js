export const THEME_FIELDS = [
    { key: 'colorText', label: 'Text Color', placeholder: '#3a2c13' },
    { key: 'colorPrimary', label: 'Primary Color', placeholder: '#b98a5a' },
    { key: 'colorSecondary', label: 'Secondary / Border', placeholder: '#d1a782' },
    { key: 'colorSubtitle', label: 'Subtitle Color', placeholder: '#7c5a1a' },
    { key: 'colorBgStart', label: 'Background Start', placeholder: '#f8e1c1' },
    { key: 'colorBgEnd', label: 'Background End', placeholder: '#ffe5b4' },
    { key: 'colorCard', label: 'Card Background', placeholder: '#fffbe6' },
    { key: 'colorCardContent', label: 'Slide Content BG', placeholder: 'rgba(255,255,255,0.92)' },
    { key: 'colorMapBtn', label: 'Map Button Color', placeholder: '#4285F4' },
    { key: 'fontBody', label: 'Body Font (Google Font name)', placeholder: 'Manrope' },
    { key: 'fontDisplay', label: 'Display Font (Google Font name)', placeholder: 'UnifrakturCook' }
];

export const DEFAULT_THEME = {
    colorText: '#3a2c13',
    colorPrimary: '#b98a5a',
    colorSecondary: '#d1a782',
    colorSubtitle: '#7c5a1a',
    colorBgStart: '#f8e1c1',
    colorBgEnd: '#ffe5b4',
    colorCard: '#fffbe6',
    colorCardContent: 'rgba(255, 255, 255, 0.92)',
    colorMapBtn: '#4285F4',
    fontBody: 'Manrope',
    fontDisplay: 'UnifrakturCook'
};

export const DEFAULT_CARDS = {
    menu: true,
    instapay: true,
    vodafoneCash: true,
    wifi: true,
    googleReview: true,
    social: true,
    visitUs: true
};

export const CARD_DEFINITIONS = [
    { key: 'menu', label: 'Menu', hint: 'Menu slide with language menu cards' },
    { key: 'instapay', label: 'Instapay', hint: 'Instapay payment card' },
    { key: 'vodafoneCash', label: 'Vodafone Cash', hint: 'Vodafone Cash number card' },
    { key: 'wifi', label: 'WiFi', hint: 'WiFi network & password card' },
    { key: 'googleReview', label: 'Google Review', hint: 'Google review slide' },
    { key: 'social', label: 'Social Links', hint: 'Follow Us slide' },
    { key: 'visitUs', label: 'Visit Us', hint: 'Location, hours & map slide' }
];

export function resolveCards(profile = {}) {
    const cards = { ...DEFAULT_CARDS, ...(profile.cards || {}) };
    if (!profile.cards) {
        if (profile.payment?.enabled === false) {
            cards.instapay = false;
            cards.vodafoneCash = false;
        }
        if (profile.wifi?.enabled === false) cards.wifi = false;
        if (profile.googleReview?.enabled === false) cards.googleReview = false;
    }
    return cards;
}

export function getCardVisibility(profile, key) {
    return resolveCards(profile)[key] !== false;
}

function baseTranslations() {
    return {
        en: {
            langTitle: 'Select Language',
            menuTitle: 'Our Menu',
            menuAr: 'Arabic Menu',
            menuEn: 'English Menu',
            open: 'Open',
            payWifiTitle: 'Payment & WiFi',
            instapay: 'Instapay',
            instapayHint: 'Tap to pay via InstaPay app',
            vodafoneCash: 'Vodafone Cash',
            vodafoneCashHint: 'Tap to pay via Vodafone Cash app',
            payNow: 'Pay',
            wifiTitle: 'WiFi',
            wifiNetwork: 'Network',
            wifiPassword: 'Password',
            copy: 'Copy',
            copied: 'Copied!',
            googleReview: 'Review us on Google',
            googleReviewTitle: 'Google Review',
            googleReviewHint: 'Share your experience with us',
            googleReviewBtn: 'Review',
            followUs: 'Follow Us',
            visitUs: 'Visit Us',
            workingHours: 'Working Hours',
            everyday: 'Everyday:',
            location: 'Location',
            address: 'Your address here',
            viewMap: 'View on Google Maps',
            whatsappChat: 'WhatsApp Chat',
            whatsappChannel: 'WhatsApp Channel',
            facebook: 'Facebook',
            instagram: 'Instagram',
            tiktok: 'TikTok',
            telegram: 'Telegram'
        },
        ar: {
            langTitle: 'اختر اللغة',
            menuTitle: 'قائمتنا',
            menuAr: 'القائمة العربية',
            menuEn: 'القائمة الإنجليزية',
            open: 'افتح',
            payWifiTitle: 'الدفع والواي فاي',
            instapay: 'إنستاباي',
            instapayHint: 'اضغط للدفع عبر تطبيق إنستاباي',
            vodafoneCash: 'فودافون كاش',
            vodafoneCashHint: 'اضغط للدفع عبر تطبيق فودافون كاش',
            payNow: 'ادفع',
            wifiTitle: 'واي فاي',
            wifiNetwork: 'الشبكة',
            wifiPassword: 'كلمة المرور',
            copy: 'نسخ',
            copied: 'تم النسخ!',
            googleReview: 'قيّمنا على Google',
            googleReviewTitle: 'تقييم Google',
            googleReviewHint: 'شاركنا تجربتك معنا',
            googleReviewBtn: 'تقييم',
            followUs: 'تابعنا',
            visitUs: 'زورونا',
            workingHours: 'ساعات العمل',
            everyday: 'يوميًا:',
            location: 'الموقع',
            address: 'عنوانك هنا',
            viewMap: 'عرض على خرائط جوجل',
            whatsappChat: 'دردشة واتساب',
            whatsappChannel: 'قناة واتساب',
            facebook: 'فيسبوك',
            instagram: 'انستجرام',
            tiktok: 'تيك توك',
            telegram: 'تليجرام'
        }
    };
}

export function createDefaultProfile(overrides = {}) {
    const slug = overrides.slug || 'new-cafe';
    return {
        name: overrides.name || 'New Cafe',
        slug,
        type: overrides.type || 'cafe',
        expireDate: overrides.expireDate || '',
        logo: 'https://i.postimg.cc/J4GRYkbJ/IMG-0453.png',
        favicon: 'https://i.postimg.cc/J4GRYkbJ/IMG-0453.png',
        welcomeText: {
            en: 'Welcome to Our Cafe',
            ar: 'مرحبًا بكم في مقهانا'
        },
        theme: { ...DEFAULT_THEME, ...(overrides.theme || {}) },
        languages: ['en', 'ar'],
        menuLinks: {
            ar: '',
            en: ''
        },
        payment: {
            enabled: true,
            instapay: { url: '', label: 'Instapay' },
            vodafoneCash: { number: '', label: 'Vodafone Cash' }
        },
        wifi: {
            enabled: true,
            networkName: '',
            password: ''
        },
        googleReview: {
            enabled: true,
            url: ''
        },
        cards: { ...DEFAULT_CARDS },
        translations: baseTranslations(),
        social: {
            whatsapp: '',
            whatsappChannel: '',
            facebook: '',
            instagram: '',
            tiktok: '',
            telegram: ''
        },
        location: {
            hours: '12:00 PM – 2:00 AM',
            mapLink: '',
            mapImage: ''
        },
        ...overrides
    };
}

export function getTranslationPack(lang, profile = {}) {
    const base = baseTranslations();
    const pack = base[lang] || base.en;
    const stored = profile.translations?.[lang] || {};
    return { ...pack, ...stored };
}

export function buildTranslationsFromForm(languages, menuLinks, addresses, existing = {}) {
    const defaults = baseTranslations();
    const existingTranslations = existing.translations || {};
    const out = {};
    languages.forEach(lang => {
        if (!defaults[lang]) return;
        out[lang] = {
            ...defaults[lang],
            ...(existingTranslations[lang] || {}),
            address: addresses[lang] || existingTranslations[lang]?.address || defaults[lang].address
        };
    });
    return out;
}
