import { createDefaultProfile, DEFAULT_THEME, DEFAULT_CARDS } from './default-profile.js';

const CARD_KEY_MAP = {
    card_menu: 'menu',
    menu_on: 'menu',
    card_instapay: 'instapay',
    instapay_on: 'instapay',
    card_vodafone: 'vodafoneCash',
    card_vodafone_cash: 'vodafoneCash',
    vodafone_on: 'vodafoneCash',
    card_wifi: 'wifi',
    card_google_review: 'googleReview',
    card_social: 'social',
    social_on: 'social',
    card_visit: 'visitUs',
    card_visit_us: 'visitUs',
    visit_on: 'visitUs'
};

const THEME_KEY_MAP = {
    theme_primary: 'colorPrimary',
    theme_secondary: 'colorSecondary',
    theme_text: 'colorText',
    theme_subtitle: 'colorSubtitle',
    theme_bg_start: 'colorBgStart',
    theme_bg_end: 'colorBgEnd',
    theme_card: 'colorCard',
    theme_card_content: 'colorCardContent',
    theme_map_btn: 'colorMapBtn',
    font_body: 'fontBody',
    font_display: 'fontDisplay'
};

export function getQuickAddHelp() {
    return `AURA Quick Add — type key=value lines or use commands:

COMMANDS
  help              Show this help
  add "Name"        Quick create (auto slug + 1yr expiry)
  add slug "Name" cafe 2027-12-31
  save              Save last parsed profile to Firebase
  open              Open last parsed profile in editor
  edit slug         Load existing profile into parser
  clear             Clear terminal

FIELDS (key=value or key: value)
  name, slug, type, expire, logo, favicon, langs
  welcome_en, welcome_ar
  menu_ar, menu_en
  instapay, vodafone, instapay_link, wifi, wifi_pass
  google_review, google_review_on
  card_menu, card_instapay, card_vodafone, card_wifi
  card_google_review, card_social, card_visit_us  (true/false)
  whatsapp, whatsapp_channel, facebook, instagram, tiktok, telegram
  hours, map, map_img, address_en, address_ar
  theme_primary, theme_secondary, font_body, font_display
  payment_on, wifi_on  (legacy — toggles instapay+vodafone or wifi)

EXAMPLE
  name=ACE Cafe
  slug=ace-cafe
  type=cafe
  expire=2027-06-30
  langs=en,ar
  logo=https://example.com/logo.png
  instapay=https://ipn.eg/S/YOUR_HANDLE/instapay/XXXXX
  vodafone=01098765432
  google_review=https://g.page/r/YOUR_PLACE_ID/review
  google_review_on=true
  card_wifi=true
  card_social=true
  card_visit_us=true
  wifi=ACE_Guest
  wifi_pass=welcome123
  save`;
}

function slugify(text) {
    return String(text || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'new-cafe';
}

function parseBool(val) {
    const v = String(val).trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(v)) return true;
    if (['false', '0', 'no', 'off'].includes(v)) return false;
    return null;
}

function parseLines(input) {
    const pairs = {};
    const lines = input.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    for (const line of lines) {
        if (line.startsWith('#')) continue;
        const match = line.match(/^([a-zA-Z0-9_]+)\s*[:=]\s*(.+)$/);
        if (match) {
            pairs[match[1].toLowerCase()] = match[2].trim().replace(/^["']|["']$/g, '');
        }
    }
    return pairs;
}

function setNested(obj, path, value) {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) {
        if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
        cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
}

function defaultExpireDate() {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
}

function applyPairsToProfile(base, pairs) {
    const profile = JSON.parse(JSON.stringify(base));

    if (pairs.name) profile.name = pairs.name;
    if (pairs.slug) profile.slug = slugify(pairs.slug);
    else if (pairs.name && !profile.slug) profile.slug = slugify(pairs.name);

    if (pairs.type) profile.type = pairs.type === 'restaurant' ? 'restaurant' : 'cafe';
    if (pairs.expire || pairs.expiry) profile.expireDate = pairs.expire || pairs.expiry;
    if (pairs.logo) {
        profile.logo = pairs.logo;
        if (!pairs.favicon) profile.favicon = pairs.logo;
    }
    if (pairs.favicon) profile.favicon = pairs.favicon;

    if (pairs.langs || pairs.languages) {
        profile.languages = (pairs.langs || pairs.languages)
            .split(/[,+\s]+/)
            .map(l => l.trim().toLowerCase())
            .filter(l => l === 'en' || l === 'ar');
    }
    if (!profile.languages?.length) profile.languages = ['en', 'ar'];

    if (pairs.welcome_en) profile.welcomeText.en = pairs.welcome_en;
    if (pairs.welcome_ar) profile.welcomeText.ar = pairs.welcome_ar;
    if (pairs.name && !pairs.welcome_en) profile.welcomeText.en = `Welcome to ${pairs.name}`;
    if (pairs.name && !pairs.welcome_ar) profile.welcomeText.ar = `مرحبًا بكم في ${pairs.name}`;

    if (pairs.menu_ar) profile.menuLinks.ar = pairs.menu_ar;
    if (pairs.menu_en) profile.menuLinks.en = pairs.menu_en;

    if (pairs.instapay || pairs.instapay_link) {
        profile.payment.instapay.url = pairs.instapay || pairs.instapay_link;
    }
    if (pairs.vodafone || pairs.vodafone_cash) {
        profile.payment.vodafoneCash.number = pairs.vodafone || pairs.vodafone_cash;
    }
    if (pairs.wifi || pairs.wifi_name) profile.wifi.networkName = pairs.wifi || pairs.wifi_name;
    if (pairs.wifi_pass || pairs.wifi_password) profile.wifi.password = pairs.wifi_pass || pairs.wifi_password;

    if (pairs.google_review || pairs.google_review_url) {
        profile.googleReview.url = pairs.google_review || pairs.google_review_url;
    }

    if (!profile.cards) profile.cards = { ...DEFAULT_CARDS };
    Object.entries(CARD_KEY_MAP).forEach(([pairKey, cardKey]) => {
        const val = parseBool(pairs[pairKey]);
        if (val !== null) profile.cards[cardKey] = val;
    });

    const reviewOn = parseBool(pairs.google_review_on);
    if (reviewOn !== null) {
        profile.googleReview.enabled = reviewOn;
        profile.cards.googleReview = reviewOn;
    }

    const payOn = parseBool(pairs.payment_on ?? pairs.payment);
    if (payOn !== null) {
        profile.payment.enabled = payOn;
        profile.cards.instapay = payOn;
        profile.cards.vodafoneCash = payOn;
    }
    const wifiOn = parseBool(pairs.wifi_on);
    if (wifiOn !== null) {
        profile.wifi.enabled = wifiOn;
        profile.cards.wifi = wifiOn;
    }

    profile.payment.enabled = profile.cards.instapay || profile.cards.vodafoneCash;
    profile.wifi.enabled = profile.cards.wifi;
    profile.googleReview.enabled = profile.cards.googleReview;

    if (pairs.whatsapp) profile.social.whatsapp = pairs.whatsapp;
    if (pairs.whatsapp_channel) profile.social.whatsappChannel = pairs.whatsapp_channel;
    if (pairs.facebook) profile.social.facebook = pairs.facebook;
    if (pairs.instagram) profile.social.instagram = pairs.instagram;
    if (pairs.tiktok) profile.social.tiktok = pairs.tiktok;
    if (pairs.telegram) profile.social.telegram = pairs.telegram;

    if (pairs.hours) profile.location.hours = pairs.hours;
    if (pairs.map || pairs.map_link) profile.location.mapLink = pairs.map || pairs.map_link;
    if (pairs.map_img) profile.location.mapImage = pairs.map_img;
    if (pairs.address_en) profile.translations.en.address = pairs.address_en;
    if (pairs.address_ar) profile.translations.ar.address = pairs.address_ar;

    profile.theme = { ...DEFAULT_THEME, ...(profile.theme || {}) };
    Object.entries(THEME_KEY_MAP).forEach(([pairKey, themeKey]) => {
        if (pairs[pairKey]) profile.theme[themeKey] = pairs[pairKey];
    });

    if (!profile.expireDate) profile.expireDate = defaultExpireDate();
    if (!profile.slug && profile.name) profile.slug = slugify(profile.name);

    return profile;
}

function parseAddCommand(args) {
    const profile = createDefaultProfile();
    profile.expireDate = defaultExpireDate();

    if (!args.length) {
        return { error: 'Usage: add slug "Name" [cafe|restaurant] [expire-date]' };
    }

    let slug = '';
    let name = '';
    let type = 'cafe';
    let expire = defaultExpireDate();

    if (args.length === 1) {
        name = args[0].replace(/^["']|["']$/g, '');
        slug = slugify(name);
    } else {
        const qMatch = args.join(' ').match(/^(\S+)\s+"([^"]+)"(?:\s+(\S+))?(?:\s+(\S+))?/);
        if (qMatch) {
            slug = slugify(qMatch[1]);
            name = qMatch[2];
            if (qMatch[3]) {
                if (qMatch[3] === 'cafe' || qMatch[3] === 'restaurant') type = qMatch[3];
                else expire = qMatch[3];
            }
            if (qMatch[4]) expire = qMatch[4];
        } else {
            slug = slugify(args[0]);
            name = args[1]?.replace(/^["']|["']$/g, '') || args[0];
            if (args[2] === 'cafe' || args[2] === 'restaurant') type = args[2];
            if (args[3]) expire = args[3];
            else if (args[2] && args[2] !== 'cafe' && args[2] !== 'restaurant') expire = args[2];
        }
    }

    profile.name = name;
    profile.slug = slug;
    profile.type = type;
    profile.expireDate = expire;
    profile.welcomeText.en = `Welcome to ${name}`;
    profile.welcomeText.ar = `مرحبًا بكم في ${name}`;

    return { profile, message: `Parsed: ${name} (${slug}) · expires ${expire}` };
}

export function parseQuickAdd(input, existingProfile = null) {
    const trimmed = input.trim();
    if (!trimmed) return { type: 'noop' };

    const firstLine = trimmed.split(/\r?\n/)[0].trim();
    const lower = firstLine.toLowerCase();

    if (lower === 'help' || lower === '?') {
        return { type: 'help', message: getQuickAddHelp() };
    }

    if (lower === 'clear') {
        return { type: 'clear' };
    }

    if (lower.startsWith('add ')) {
        const args = (firstLine.slice(4).trim().match(/("[^"]+"|'[^']+'|\S+)/g) || [])
            .map(a => a.replace(/^["']|["']$/g, ''));
        const parsed = parseAddCommand(args);
        if (parsed.error) return { type: 'error', message: parsed.error };
        const blockPairs = parseLines(trimmed);
        const profile = applyPairsToProfile(parsed.profile, blockPairs);
        return { type: 'profile', profile, message: parsed.message };
    }

    if (lower === 'save') {
        return { type: 'save' };
    }

    if (lower === 'open') {
        return { type: 'open' };
    }

    if (lower.startsWith('edit ')) {
        const slug = firstLine.slice(5).trim().toLowerCase();
        return { type: 'edit', slug };
    }

    const pairs = parseLines(trimmed);
    if (Object.keys(pairs).length === 0) {
        return {
            type: 'error',
            message: 'Unknown command. Type help for syntax.'
        };
    }

    const base = existingProfile
        ? JSON.parse(JSON.stringify(existingProfile))
        : createDefaultProfile({ expireDate: defaultExpireDate() });

    const profile = applyPairsToProfile(base, pairs);
    const fields = Object.keys(pairs).length;
    return {
        type: 'profile',
        profile,
        message: `Parsed ${fields} field(s) → ${profile.name || profile.slug}`
    };
}

export function profileToQuickAddText(profile) {
    if (!profile) return '';
    const lines = [
        `name=${profile.name || ''}`,
        `slug=${profile.slug || ''}`,
        `type=${profile.type || 'cafe'}`,
        `expire=${profile.expireDate || ''}`,
        `langs=${(profile.languages || []).join(',')}`,
        profile.logo ? `logo=${profile.logo}` : '',
        profile.welcomeText?.en ? `welcome_en=${profile.welcomeText.en}` : '',
        profile.welcomeText?.ar ? `welcome_ar=${profile.welcomeText.ar}` : '',
        profile.menuLinks?.ar ? `menu_ar=${profile.menuLinks.ar}` : '',
        profile.menuLinks?.en ? `menu_en=${profile.menuLinks.en}` : '',
        (profile.payment?.instapay?.url || profile.payment?.instapay?.number)
            ? `instapay=${profile.payment.instapay.url || profile.payment.instapay.number}` : '',
        (profile.payment?.vodafoneCash?.number || profile.payment?.vodafoneCash?.url)
            ? `vodafone=${profile.payment.vodafoneCash.number || profile.payment.vodafoneCash.url}` : '',
        profile.googleReview?.url ? `google_review=${profile.googleReview.url}` : '',
        profile.wifi?.networkName ? `wifi=${profile.wifi.networkName}` : '',
        profile.wifi?.password ? `wifi_pass=${profile.wifi.password}` : '',
        profile.social?.whatsapp ? `whatsapp=${profile.social.whatsapp}` : '',
        profile.location?.hours ? `hours=${profile.location.hours}` : '',
        profile.location?.mapLink ? `map=${profile.location.mapLink}` : '',
        profile.translations?.en?.address ? `address_en=${profile.translations.en.address}` : '',
        profile.theme?.colorPrimary ? `theme_primary=${profile.theme.colorPrimary}` : '',
        profile.theme?.fontBody ? `font_body=${profile.theme.fontBody}` : ''
    ].filter(Boolean);

    const cardExportKeys = {
        menu: 'card_menu',
        instapay: 'card_instapay',
        vodafoneCash: 'card_vodafone',
        wifi: 'card_wifi',
        googleReview: 'card_google_review',
        social: 'card_social',
        visitUs: 'card_visit_us'
    };
    const cards = profile.cards || {};
    Object.entries(cardExportKeys).forEach(([key, pairKey]) => {
        if (cards[key] === false) lines.push(`${pairKey}=false`);
    });

    return lines.join('\n');
}
