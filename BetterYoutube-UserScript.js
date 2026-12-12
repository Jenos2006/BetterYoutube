// ==UserScript==
// @name         Better YouTube
// @namespace    http://tampermonkey.net/
// @version      4.1
// @description  Better YouTube by TrockenerStuhl: cleanes Redesign, Liquid Glass, ins YouTube eingebautes Menü, dynamisches Leuchten, Video-Filter, Bereits-gesehen-Filter, Schlaf-Timer, SponsorBlock, Return Dislike u.v.m.
// @author       TrockenerStuhl
// @license      CC-BY-4.0
// @updateURL    https://raw.githubusercontent.com/Jenos2006/BetterYoutube/refs/heads/main/BetterYoutube-UserScript.js
// @downloadURL  https://raw.githubusercontent.com/Jenos2006/BetterYoutube/refs/heads/main/BetterYoutube-UserScript.js
// @match        *://*.youtube.com/*
// @match        *://*.youtube-nocookie.com/*
// @icon         https://raw.githubusercontent.com/Jenos2006/BetterYoutube/refs/heads/main/BetterYoutubeLogo.ico
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      sponsor.ajay.app
// @connect      returnyoutubedislikeapi.com
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    // echtes Seitenfenster, falls vorhanden
    const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

    // Standardeinstellungen
    const DEFAULTS = {
        theme: 'mono', accent: '', customBg: '#0c0c10', customText: '#f0f0f0',
        radius: 14, blur: 14, gridCols: 0,
        animations: true, animSpeed: 1, hoverLift: true, ambientGlow: true,
        compactHeader: false, grayscaleThumbs: false, nyanBar: false, accentProgress: true, fab: false,
        thumbZoom: true, perfNoBlur: false, perfScrollHover: false, perfTick: 'normal', perfHiddenSkip: true, perfMonitor: false,
        liquidGlass: false, glassStrength: 10, scrollLag: false, scrollLagStrength: 50,
        hideShorts: false, shortsRedirect: false, hideHomeFeed: false, hidePreview: false,
        watchedMode: 'off', watchedThreshold: 90, filterWords: '',
        hideComments: false, hideEndCards: false, hideRelated: false, scrollTop: true,
        defaultQuality: 'auto', defaultSpeed: 1, volumeBoost: 100, wheelVolume: false,
        autoTheater: false, autoPlay: false, disableAutonext: false, autoConfirm: true,
        pauseOnHidden: false, autoExpandDesc: false,
        vfBright: 100, vfContrast: 100, vfSat: 100, vfMirror: false,
        autoLike: false, autoLikeThreshold: 50, cinemaDim: false, sleepMin: 0,
        sponsorBlock: true, returnDislike: true,
        adblock: true, enhancedAdblock: true, blockPremium: true,
        watchStats: true,
        ageBypass: false, ageProxy: true
    };

    // gespeicherte Einstellungen laden
    let settings = Object.assign({}, DEFAULTS, GM_getValue('yt_mod_settings', {}));
    // Timer gilt nur bis zum Neuladen
    settings.sleepMin = 0;
    const saveSettings = () => GM_setValue('yt_mod_settings', settings);
    const RELOAD_KEY = 'yt_mod_reload_pending';

    // baut Elemente ohne innerHTML (YouTube blockt das)
    const h = (tag, props = {}, ...kids) => {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(props)) {
            if (v == null || v === false) continue;
            if (k === 'class') e.className = v;
            else if (k === 'style') e.style.cssText = v;
            else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else if (k === 'checked' || k === 'value' || k === 'selected') e[k] = v;
            else e.setAttribute(k, v === true ? '' : v);
        }
        for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
        return e;
    };

    // Icon fürs Menü
    const ICON_TUNE = 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 14v2h2v-2h2v-2h-2v-2h-2v6zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z';
    const svgIcon = (d, size = 24) => {
        const ns = 'http://www.w3.org/2000/svg';
        const s = document.createElementNS(ns, 'svg');
        s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', d); p.setAttribute('fill', 'currentColor');
        s.appendChild(p);
        return s;
    };

    // kleine Meldung unten
    const toastQueue = [];
    function toast(msg, type = 'info', ms = 2400) {
        if (!document.body) { toastQueue.push([msg, type, ms]); return; }
        let box = document.getElementById('ym-toasts');
        if (!box) { box = h('div', { id: 'ym-toasts' }); document.body.appendChild(box); }
        const t = h('div', { class: 'ym-toast ym-' + type }, msg);
        box.appendChild(t);
        requestAnimationFrame(() => t.classList.add('ym-in'));
        setTimeout(() => { t.classList.remove('ym-in'); setTimeout(() => t.remove(), 350); }, ms);
    }

    // Anzeige mitten im Player
    let hudTimer;
    function hud(text) {
        const p = document.getElementById('movie_player');
        if (!p || !document.body) return toast(text);
        let el = document.getElementById('ym-hud');
        if (!el) { el = h('div', { id: 'ym-hud', class: 'ym-hud' }); }
        const host = document.fullscreenElement || document.body;
        if (el.parentElement !== host) host.appendChild(el);
        const r = p.getBoundingClientRect();
        el.style.left = (r.left + r.width / 2) + 'px';
        el.style.top = (r.top + Math.min(r.height * 0.12, 90)) + 'px';
        el.textContent = text;
        el.classList.add('ym-in');
        clearTimeout(hudTimer);
        hudTimer = setTimeout(() => el.classList.remove('ym-in'), 900);
    }

    // Farb-Helfer
    const hexToRgb = hex => {
        let x = (hex || '#000000').replace('#', '');
        if (x.length === 3) x = x.split('').map(c => c + c).join('');
        const n = parseInt(x, 16);
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };
    const mix = (a, b, p) => {
        const A = hexToRgb(a), B = hexToRgb(b);
        return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * p).toString(16).padStart(2, '0')).join('');
    };
    // helle oder dunkle Schrift passend zur Farbe
    const onColor = hex => { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#0a0a0a' : '#ffffff'; };

    // Daten von anderen Seiten holen
    const gmJSON = url => new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: 'GET', url, timeout: 8000,
            onload: r => { try { r.status === 200 ? resolve(JSON.parse(r.responseText)) : reject(r.status); } catch (e) { reject(e); } },
            onerror: reject, ontimeout: reject
        });
    });

    // Altersgrenze umgehen
    function initAgeBypass() {
        try {
            const CFG = {
                UNLOCKABLE: ['AGE_VERIFICATION_REQUIRED', 'AGE_CHECK_REQUIRED', 'CONTENT_CHECK_REQUIRED', 'LOGIN_REQUIRED'],
                VALID: ['OK', 'LIVE_STREAM_OFFLINE'],
                ACCOUNT_PROXY: 'https://youtube-proxy.zerody.one',
                AUTH_HEADERS: ['Authorization', 'X-Goog-AuthUser', 'X-Origin'],
                BLURRED_SQP: [32, 48, 56, 68, 72, 84, 88]
            };
            const isEmbed = location.pathname.indexOf('/embed/') === 0;
            const isConfirmed = location.search.includes('unlock_confirmed');
            const nativeJSONParse = W.JSON.parse;
            const nativeXHROpen = W.XMLHttpRequest.prototype.open;

            try {
                if (W.trustedTypes && W.trustedTypes.createPolicy && !W.trustedTypes.defaultPolicy) {
                    const pt = x => x;
                    W.trustedTypes.createPolicy('default', { createHTML: pt, createScriptURL: pt, createScript: pt });
                }
            } catch (e) { }

            const log = (msg, ...a) => console.info('%c[YT Age Bypass]', 'color:#9ad;font-weight:bold;', msg, ...a);
            const getCfg = n => (W.ytcfg && W.ytcfg.get ? W.ytcfg.get(n) : undefined);
            const isLoggedIn = () => {
                if (typeof getCfg('LOGGED_IN') === 'boolean') return getCfg('LOGGED_IN');
                if (typeof getCfg('DELEGATED_SESSION_ID') === 'string') return true;
                return parseInt(getCfg('SESSION_INDEX')) >= 0;
            };
            const getSigTimestamp = () => getCfg('STS') || 0;

            const startTime = (() => {
                const p = new URLSearchParams(location.search);
                const t = (p.get('t') || p.get('start') || p.get('time_continue') || '').replace('s', '');
                return t && !isNaN(t) ? parseInt(t) : 0;
            })();

            const authStore = {};
            const playerCache = {};
            const nextCache = {};

            function sendInnertube(endpoint, payload, useAuth) {
                const xhr = new XMLHttpRequest();
                xhr.open('POST', `/youtubei/${endpoint}?key=${getCfg('INNERTUBE_API_KEY')}&prettyPrint=false`, false);
                if (useAuth && isLoggedIn()) {
                    xhr.withCredentials = true;
                    CFG.AUTH_HEADERS.forEach(hd => authStore[hd] && xhr.setRequestHeader(hd, authStore[hd]));
                }
                xhr.send(JSON.stringify(payload));
                return nativeJSONParse(xhr.responseText);
            }

            function sendProxy(endpoint, payload) {
                if (!settings.ageProxy) return { errorMessage: 'proxy disabled' };
                const url = `${CFG.ACCOUNT_PROXY}/${endpoint}?${new URLSearchParams(payload)}&client=js`;
                try {
                    const xhr = new XMLHttpRequest();
                    xhr.open('GET', url, false);
                    xhr.send(null);
                    const res = nativeJSONParse(xhr.responseText);
                    res.proxied = true;
                    if (res.nextResponse) { nextCache[payload.videoId] = res.nextResponse; delete res.nextResponse; }
                    return res;
                } catch (e) { return { errorMessage: e.message }; }
            }

            function unlockPlayer(videoId, reason) {
                const clientName = getCfg('INNERTUBE_CLIENT_NAME') || 'WEB';
                const clientVersion = getCfg('INNERTUBE_CLIENT_VERSION') || '2.20220203.04.00';
                const hl = getCfg('HL') || 'en';
                const sigTs = getSigTimestamp();
                const base = { videoId, startTimeSecs: startTime, racyCheckOk: true, contentCheckOk: true };
                const pbc = { playbackContext: { contentPlaybackContext: { signatureTimestamp: sigTs } } };

                const strategies = [
                    {
                        name: 'Content-Warning-Bypass',
                        skip: !reason || !reason.includes('CHECK_REQUIRED'),
                        run: () => sendInnertube('v1/player', { context: { client: { clientName, clientVersion, hl } }, ...pbc, ...base }, true)
                    },
                    {
                        name: 'TV-Embedded',
                        run: () => sendInnertube('v1/player', {
                            context: { client: { clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', clientVersion: '2.0', clientScreen: 'WATCH', hl }, thirdParty: { embedUrl: 'https://www.youtube.com/' } },
                            ...pbc, ...base
                        }, false)
                    },
                    {
                        name: 'Creator+Auth', requiresAuth: true,
                        run: () => sendInnertube('v1/player', { context: { client: { clientName: 'WEB_CREATOR', clientVersion: '1.20210909.07.00', hl } }, ...pbc, ...base }, true)
                    },
                    {
                        name: 'Account-Proxy',
                        run: () => sendProxy('getPlayer', { videoId, reason, clientName, clientVersion, signatureTimestamp: sigTs, startTimeSecs: startTime, hl, isEmbed: +isEmbed, isConfirmed: +isConfirmed })
                    }
                ];

                for (const s of strategies) {
                    if (s.skip || (s.requiresAuth && !isLoggedIn())) continue;
                    log('Versuche:', s.name);
                    try {
                        const res = s.run();
                        if (res && CFG.VALID.includes(res.playabilityStatus && res.playabilityStatus.status)) {
                            log('✓ Erfolg über', s.name);
                            return res;
                        }
                    } catch (e) { log('✗ Fehlgeschlagen:', s.name, e.message); }
                }
                return { playabilityStatus: { status: 'FAILED' } };
            }

            function unlockPlayerResponse(pr) {
                const videoId = (pr.videoDetails && pr.videoDetails.videoId)
                    || (pr.previewPlayabilityStatus && getCfg('PLAYER_VARS') && getCfg('PLAYER_VARS').video_id);
                const reason = (pr.playabilityStatus && pr.playabilityStatus.status)
                    || (pr.previewPlayabilityStatus && pr.previewPlayabilityStatus.status);
                if (!videoId) return;

                let unlocked = playerCache[videoId];
                if (!unlocked) { unlocked = unlockPlayer(videoId, reason); playerCache[videoId] = unlocked; }
                if (!CFG.VALID.includes(unlocked.playabilityStatus && unlocked.playabilityStatus.status)) { log('Unlock fehlgeschlagen'); return; }

                if (pr.previewPlayabilityStatus) pr.previewPlayabilityStatus = unlocked.playabilityStatus;
                Object.assign(pr, unlocked);
                pr.unlocked = true;
                toast('🔓 Altersbeschränkung umgangen', 'ok');
            }

            function unlockNextResponse(data) {
                if (!data || !data.currentVideoEndpoint) return;
                const videoId = data.currentVideoEndpoint.watchEndpoint && data.currentVideoEndpoint.watchEndpoint.videoId;
                if (!videoId) return;
                const two = data.contents && data.contents.twoColumnWatchNextResults;
                if (two && two.secondaryResults && two.secondaryResults.results) return;

                let unlocked = nextCache[videoId];
                if (!unlocked) {
                    unlocked = sendProxy('getNext', {
                        videoId, hl: getCfg('HL') || 'en', isEmbed: +isEmbed,
                        clientName: getCfg('INNERTUBE_CLIENT_NAME') || 'WEB',
                        clientVersion: getCfg('INNERTUBE_CLIENT_VERSION') || '2.20220203.04.00'
                    });
                    nextCache[videoId] = unlocked;
                }
                if (two && unlocked && unlocked.contents && unlocked.contents.twoColumnWatchNextResults) {
                    two.secondaryResults = unlocked.contents.twoColumnWatchNextResults.secondaryResults;
                }
            }

            function deblurThumbnails(obj) {
                (function recurse(o) {
                    if (!o || typeof o !== 'object') return;
                    if (typeof o.url === 'string' && typeof o.height === 'number' && o.url.includes('?sqp=')) {
                        try {
                            const len = new URL(o.url).searchParams.get('sqp').length;
                            if (CFG.BLURRED_SQP.includes(len)) o.url = o.url.split('?')[0];
                        } catch (e) {}
                    }
                    for (const k in o) if (o[k] && typeof o[k] === 'object') recurse(o[k]);
                })(obj);
            }

            function processData(data) {
                try {
                    const st = data.playabilityStatus && data.playabilityStatus.status;
                    const pst = data.previewPlayabilityStatus && data.previewPlayabilityStatus.status;
                    if ((data.videoDetails && CFG.UNLOCKABLE.includes(st)) || CFG.UNLOCKABLE.includes(pst)) unlockPlayerResponse(data);
                } catch (e) { log('Player-Fehler:', e.message); }
                try { if (data.contents || data.onResponseReceivedCommands) unlockNextResponse(data); } catch (e) {}
                try { if (data.contents && data.contents.twoColumnSearchResultsRenderer) deblurThumbnails(data); } catch (e) {}
            }

            W.JSON.parse = function () {
                const data = nativeJSONParse.apply(this, arguments);
                if (data && typeof data === 'object') { try { processData(data); } catch (e) {} }
                return data;
            };

            W.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
                let full = url;
                try {
                    if (typeof url === 'string' && url[0] === '/') full = location.origin + url;
                    if (typeof full === 'string' && full.includes('/youtubei/')) {
                        const native = this.setRequestHeader;
                        this.setRequestHeader = function (name, value) {
                            if (CFG.AUTH_HEADERS.includes(name)) authStore[name] = value;
                            return native.call(this, name, value);
                        };
                    }
                } catch (e) {}
                return nativeXHROpen.call(this, method, full, ...rest);
            };

            try {
                const dataKey = '__yt_mod_playerResponse';
                const desc = Object.getOwnPropertyDescriptor(W.Object.prototype, 'playerResponse') || {
                    get() { return this[dataKey]; }, set(v) { this[dataKey] = v; }
                };
                Object.defineProperty(W.Object.prototype, 'playerResponse', {
                    set(value) { if (value && typeof value === 'object') { try { processData(value); } catch (e) {} } desc.set.call(this, value); },
                    get() { return desc.get.call(this); },
                    configurable: true
                });
            } catch (e) { log('playerResponse-Intercept fehlgeschlagen:', e.message); }

            W.__ytModClearAgeCache = () => { for (const k in playerCache) delete playerCache[k]; log('Cache geleert'); };
            log('Interceptors aktiv ✓');
        } catch (err) {
            console.error('[YT Mod] Age-Bypass Init fehlgeschlagen:', err);
        }
    }
    // nur wenn eingeschaltet
    if (settings.ageBypass) initAgeBypass();

    // Shorts im normalen Player öffnen
    function redirectShorts() {
        if (!settings.shortsRedirect) return;
        const m = location.pathname.match(/^\/shorts\/([\w-]{6,})/);
        if (m) location.replace('/watch?v=' + m[1]);
    }
    redirectShorts();

    // Farbschemata
    const THEMES = {
        mono:      { n: 'Mono',      bg: '#0a0a0a', el: '#141414', tx: '#f5f5f5', tx2: '#9a9a9a', ac: '#ffffff', card: '#181818' },
        cyberpunk: { n: 'Cyber',     bg: '#0b0b10', el: '#14141c', tx: '#e8f6f3', tx2: '#8fa3a0', ac: '#00ffcc', card: '#171722' },
        oled:      { n: 'OLED',      bg: '#000000', el: '#080808', tx: '#ffffff', tx2: '#888888', ac: '#ff4444', card: '#101010' },
        glass:     { n: 'Glas',      bg: '#14142b', el: '#1e1e3a', tx: '#ffffff', tx2: '#b4b4d6', ac: '#ff6b9d', card: '#23234a' },
        dracula:   { n: 'Dracula',   bg: '#1e1f29', el: '#282a36', tx: '#f8f8f2', tx2: '#9aa0c0', ac: '#bd93f9', card: '#2c2e3c' },
        nord:      { n: 'Nord',      bg: '#242933', el: '#2e3440', tx: '#eceff4', tx2: '#9aa7bd', ac: '#88c0d0', card: '#353c4a' },
        sunset:    { n: 'Sunset',    bg: '#1a0f1f', el: '#251530', tx: '#fff0f5', tx2: '#c9a0b8', ac: '#ff7a59', card: '#2c1a38' },
        ocean:     { n: 'Ozean',     bg: '#08141f', el: '#0e1e2d', tx: '#e6f2fb', tx2: '#8aa7bd', ac: '#4cc2ff', card: '#132839' },
        rose:      { n: 'Rosé',      bg: '#170f12', el: '#21161a', tx: '#fdeff2', tx2: '#b99aa3', ac: '#ff8fa3', card: '#2a1c21' },
        retro:     { n: 'Terminal',  bg: '#0c120c', el: '#131c13', tx: '#39ff14', tx2: '#22aa22', ac: '#39ff14', card: '#101a10', font: "'Courier New',monospace" },
        minimal:   { n: 'Hell',      bg: '#f6f6f8', el: '#ffffff', tx: '#0f0f0f', tx2: '#606060', ac: '#065fd4', card: '#ffffff', light: true },
        custom:    { n: 'Eigenes' }
    };

    // aktuelles Schema mit Akzentfarbe
    function resolveTheme() {
        let t = THEMES[settings.theme] || THEMES.mono;
        if (settings.theme === 'custom') {
            const bg = settings.customBg, tx = settings.customText;
            t = { bg, el: mix(bg, tx, .05), tx, tx2: mix(tx, bg, .42), ac: '#ffffff', card: mix(bg, tx, .08) };
        }
        const ac = settings.accent || t.ac;
        return { ...t, ac };
    }

    // alle Video-Karten
    const CARD_SEL = 'ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,yt-lockup-view-model';

    // baut das ganze Design
    function buildCSS() {
        const t = resolveTheme();
        const dur = (0.5 / (settings.animSpeed || 1)).toFixed(2) + 's';
        const onAc = onColor(t.ac);
        const grid = settings.gridCols > 0 ? `ytd-rich-grid-renderer{--ytd-rich-grid-items-per-row:${settings.gridCols}!important}` : '';
        const cards = CARD_SEL;

        const vf = [];
        if (settings.vfBright !== 100) vf.push(`brightness(${settings.vfBright / 100})`);
        if (settings.vfContrast !== 100) vf.push(`contrast(${settings.vfContrast / 100})`);
        if (settings.vfSat !== 100) vf.push(`saturate(${settings.vfSat / 100})`);
        const videoCSS = (vf.length ? `video.html5-main-video{filter:${vf.join(' ')}!important}` : '')
            + (settings.vfMirror ? `video.html5-main-video{transform:scaleX(-1)!important}` : '');
        const stagger = Array.from({ length: 12 }, (_, i) => `.ym-page.ym-anim .ym-row:nth-child(${i + 1}){animation-delay:${i * 24}ms}`).join('');

        const glass = settings.liquidGlass;
        const noBlur = settings.perfNoBlur;
        const pageVar = glass ? 'transparent' : 'var(--ym-bg)';
        const raised = glass ? rgba(t.el, .55) : 'var(--ym-el)';
        const VARS_SEL = 'html,html[dark],:root,[dark],ytd-app,ytd-page-manager,ytd-watch-flexy,ytd-browse,ytd-search,ytd-comments,ytd-watch-metadata';
        const CONTAINERS = 'ytd-page-manager,#page-manager,#content.ytd-app,ytd-watch-flexy,ytd-browse,ytd-search,ytd-two-column-browse-results-renderer,ytd-two-column-search-results-renderer,ytd-watch-flexy #columns,ytd-watch-flexy #primary,ytd-watch-flexy #secondary,ytd-comments,ytd-item-section-renderer';

        // Liquid Glass
        const gA = settings.glassStrength / 100;
        const gFill = noBlur ? rgba(t.card, .9) : t.light ? `rgba(255,255,255,${(0.4 + gA).toFixed(2)})` : `rgba(255,255,255,${gA.toFixed(2)})`;
        const gFill2 = noBlur ? rgba(t.card, .8) : t.light ? `rgba(255,255,255,${(0.2 + gA / 2).toFixed(2)})` : `rgba(255,255,255,${(gA * 0.35).toFixed(3)})`;
        const gEdge = t.light ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.26)';
        const glassSel = [
            'ytd-watch-metadata #description', 'ytd-engagement-panel-section-list-renderer', 'ytd-menu-popup-renderer',
            'ytd-multi-page-menu-renderer', 'tp-yt-paper-dialog',             'yt-chip-cloud-chip-renderer chip-shape button', '#ym-dislike',
            'yt-button-shape button.yt-spec-button-shape-next--tonal:not([aria-pressed="true"])',
            'yt-button-shape button.yt-spec-button-shape-next--outline'
        ].join(',');
        const glassCSS = !glass ? '' : `
:root{--ym-gf:${gFill};--ym-gf2:${gFill2};--ym-ge:${gEdge}}
html::before{content:'';position:fixed;inset:-25%;z-index:-1;pointer-events:none;
  background:radial-gradient(40% 40% at 20% 20%,${rgba(t.ac, .2)},transparent 70%),radial-gradient(36% 36% at 80% 25%,${rgba(mix(t.ac, '#7a5cff', .6), .26)},transparent 70%),radial-gradient(45% 45% at 60% 85%,${rgba(mix(t.ac, '#00d4ff', .5), .22)},transparent 70%);
  ${settings.animations ? 'animation:ymDrift 40s ease-in-out infinite alternate;' : ''}}
@keyframes ymDrift{from{transform:translate3d(-3%,-2%,0) rotate(0)}to{transform:translate3d(3%,3%,0) rotate(8deg)}}
#guide-content.ytd-app,ytd-mini-guide-renderer,ytd-guide-renderer,#guide-inner-content{background:transparent!important}
ytd-masthead,ytd-masthead #container.ytd-masthead{background:transparent!important}
ytd-masthead{background:linear-gradient(180deg,var(--ym-gf),var(--ym-gf2))!important;backdrop-filter:blur(26px) saturate(1.8)!important;-webkit-backdrop-filter:blur(26px) saturate(1.8)!important;
  border-bottom:1px solid var(--ym-ge)!important;box-shadow:inset 0 -1px 0 rgba(255,255,255,.05),0 8px 30px rgba(0,0,0,.25)}
ytd-searchbox #search-input,yt-searchbox input{background:transparent!important}
${glassSel}{background:linear-gradient(135deg,var(--ym-gf),var(--ym-gf2))!important;backdrop-filter:blur(20px) saturate(1.8);-webkit-backdrop-filter:blur(20px) saturate(1.8);
  border:1px solid var(--ym-ge)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(255,255,255,.05),0 10px 30px rgba(0,0,0,.25)!important}
ytd-feed-filter-chip-bar-renderer #chips-wrapper{background:${rgba(t.el, noBlur ? .95 : .4)}!important;backdrop-filter:blur(20px) saturate(1.6);-webkit-backdrop-filter:blur(20px) saturate(1.6)}
ytd-thumbnail,yt-thumbnail-view-model{outline:1px solid rgba(255,255,255,.16);outline-offset:-1px}
#ym-panel{--ym-card:${t.light ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.07)'};
  background:linear-gradient(145deg,${rgba(t.el, noBlur ? .96 : .38)},${rgba(t.el, noBlur ? .9 : .18)})!important;backdrop-filter:blur(36px) saturate(2)!important;-webkit-backdrop-filter:blur(36px) saturate(2)!important;
  border:1px solid var(--ym-ge)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.4),0 30px 90px rgba(0,0,0,.5)!important}
.ym-toast{background:linear-gradient(135deg,var(--ym-gf),var(--ym-gf2))!important;border:1px solid var(--ym-ge)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 12px 32px rgba(0,0,0,.4)!important}
`;

        return `
:root{
  --ym-bg:${t.bg};--ym-el:${t.el};--ym-el-a:${rgba(t.el, noBlur ? .96 : .78)};--ym-card:${t.card};
  --ym-tx:${t.tx};--ym-tx2:${t.tx2};--ym-ac:${t.ac};--ym-on-ac:${onAc};
  --ym-glow:${rgba(t.ac, .32)};--ym-border:${rgba(t.tx, .11)};--ym-line:${rgba(t.tx, .07)};--ym-hover:${rgba(t.ac, .10)};
  --ym-r:${settings.radius}px;--ym-blur:${settings.blur}px;--ym-dur:${dur};
  --ym-ease:cubic-bezier(.16,1,.3,1);--ym-spring:cubic-bezier(.34,1.3,.64,1);
  --ym-font:${t.font || "'Inter','Segoe UI',Roboto,system-ui,sans-serif"};
  color-scheme:${t.light ? 'light' : 'dark'};
}
${VARS_SEL}{
  --yt-spec-base-background:${pageVar}!important;
  --yt-spec-raised-background:${raised}!important;
  --yt-spec-menu-background:${raised}!important;
  --yt-spec-general-background-a:${pageVar}!important;
  --yt-spec-general-background-b:${pageVar}!important;
  --yt-spec-general-background-c:var(--ym-el)!important;
  --yt-spec-text-primary:var(--ym-tx)!important;
  --yt-spec-text-secondary:var(--ym-tx2)!important;
  --yt-spec-text-disabled:var(--ym-tx2)!important;
  --yt-spec-icon-active-other:var(--ym-tx)!important;
  --yt-spec-icon-inactive:var(--ym-tx2)!important;
  --yt-spec-10-percent-layer:var(--ym-border)!important;
  --yt-spec-5-percent-layer:var(--ym-line)!important;
  --yt-spec-20-percent-layer:var(--ym-border)!important;
  --yt-spec-outline:var(--ym-border)!important;
  --yt-spec-additive-background:var(--ym-hover)!important;
  --yt-spec-badge-chip-background:var(--ym-hover)!important;
  --yt-spec-brand-background-solid:var(--ym-el)!important;
  --yt-spec-brand-background-primary:var(--ym-el-a)!important;
  --yt-spec-suggested-action:var(--ym-hover)!important;
  --yt-spec-call-to-action:var(--ym-ac)!important;
  --yt-spec-touch-response:var(--ym-hover)!important;
}
html{background:var(--ym-bg)!important}
body,ytd-app{background:${pageVar}!important}
html,body,ytd-app{color:var(--ym-tx)!important;font-family:var(--ym-font)!important}
${CONTAINERS}{background:transparent!important}
ytd-watch-metadata #description{background:var(--ym-card)!important;border-radius:var(--ym-r)!important}
::selection{background:var(--ym-ac);color:var(--ym-on-ac)}
:focus-visible{outline:2px solid var(--ym-ac)!important;outline-offset:2px}

/* Kopfzeile */
ytd-masthead,ytd-masthead #container.ytd-masthead{background:var(--ym-el-a)!important}
ytd-masthead{backdrop-filter:blur(var(--ym-blur)) saturate(1.5)!important;-webkit-backdrop-filter:blur(var(--ym-blur)) saturate(1.5)!important;border-bottom:1px solid var(--ym-line)!important}
#guide-content.ytd-app,ytd-mini-guide-renderer{background:var(--ym-bg)!important}
ytd-guide-entry-renderer[active] #endpoint,ytd-guide-entry-renderer #endpoint:hover{background:var(--ym-hover)!important;border-radius:var(--ym-r)!important}
ytd-searchbox #search-form,ytd-searchbox yt-searchbox{border-radius:999px!important}
ytd-searchbox #search-input,yt-searchbox input{background:transparent!important}
yt-page-navigation-progress #progress{background:var(--ym-ac)!important;box-shadow:0 0 12px var(--ym-glow)}
yt-chip-cloud-chip-renderer,yt-chip-cloud-chip-renderer chip-shape button{border-radius:999px!important}

/* Karten */
${cards}{border-radius:var(--ym-r)!important}
ytd-thumbnail,yt-thumbnail-view-model,ytd-playlist-thumbnail{border-radius:var(--ym-r)!important;overflow:clip!important;isolation:isolate}
ytd-thumbnail a.ytd-thumbnail,yt-thumbnail-view-model img{border-radius:var(--ym-r)!important}
${grid}

/* Videoseite */
#movie_player,.html5-video-player,ytd-player{border-radius:var(--ym-r)}
ytd-watch-flexy:not([fullscreen]) #player-container-outer{border-radius:var(--ym-r);overflow:visible}
ytd-comments,ytd-comment-thread-renderer,ytd-comment-view-model{--yt-spec-text-secondary:var(--ym-tx2)}
like-button-view-model button[aria-pressed="true"],ytd-toggle-button-renderer.style-default-active button{background:var(--ym-ac)!important;color:var(--ym-on-ac)!important}
#subscribe-button yt-button-shape button,#subscribe-button button{transition:transform .25s var(--ym-ease),box-shadow .25s}
#subscribe-button button:hover{transform:translateY(-1px);box-shadow:0 6px 18px var(--ym-glow)}
${settings.accentProgress ? `.ytp-play-progress,.ytp-swatch-background-color{background:var(--ym-ac)!important}.ytp-scrubber-button{background:var(--ym-ac)!important}` : ''}
${videoCSS}

/* Scrollbar */
::-webkit-scrollbar{width:10px;height:10px}
::-webkit-scrollbar-track{background:var(--ym-bg)}
::-webkit-scrollbar-thumb{background:var(--ym-border);border-radius:10px;border:2px solid var(--ym-bg)}
::-webkit-scrollbar-thumb:hover{background:var(--ym-ac)}

ytd-searchbox #search-form,yt-searchbox .ytSearchboxComponentInputBox{border:1px solid var(--ym-border)!important}
ytd-searchbox:focus-within #search-form,yt-searchbox:focus-within .ytSearchboxComponentInputBox{border-color:var(--ym-ac)!important;box-shadow:0 0 0 4px var(--ym-glow),0 10px 30px -10px var(--ym-glow)!important}
html.ym-scrolling ytd-rich-item-renderer,html.ym-scrolling ytd-video-renderer,html.ym-scrolling ytd-compact-video-renderer,html.ym-scrolling yt-lockup-view-model{pointer-events:none!important}

${settings.animations ? `
/* Animationen */
@keyframes ymRise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes ymDrop{from{opacity:0;transform:translateY(-8px) scale(.98)}to{opacity:1;transform:none}}
ytd-rich-grid-row ytd-rich-item-renderer{animation:ymRise var(--ym-dur) var(--ym-ease) backwards}
ytd-rich-grid-row ytd-rich-item-renderer:nth-child(2){animation-delay:.04s}
ytd-rich-grid-row ytd-rich-item-renderer:nth-child(3){animation-delay:.08s}
ytd-rich-grid-row ytd-rich-item-renderer:nth-child(4){animation-delay:.12s}
ytd-rich-grid-row ytd-rich-item-renderer:nth-child(5){animation-delay:.16s}
ytd-rich-grid-row ytd-rich-item-renderer:nth-child(n+6){animation-delay:.2s}
ytd-watch-metadata,ytd-watch-flexy #secondary-inner{animation:ymRise calc(var(--ym-dur) + .1s) var(--ym-ease) backwards}
ytd-comment-thread-renderer{animation:ymRise .5s var(--ym-ease) backwards}
${settings.thumbZoom ? `
ytd-thumbnail,yt-thumbnail-view-model{position:relative}
ytd-thumbnail img,yt-thumbnail-view-model img{transition:transform .7s var(--ym-ease),filter .3s}
ytd-rich-item-renderer:hover ytd-thumbnail img,yt-lockup-view-model:hover yt-thumbnail-view-model img{transform:scale(1.04)}
ytd-thumbnail::after,yt-thumbnail-view-model::after{content:'';position:absolute;inset:0;pointer-events:none;z-index:2;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.16) 50%,transparent 65%);transform:translateX(-130%);transition:transform .9s var(--ym-ease)}
ytd-rich-item-renderer:hover ytd-thumbnail::after,ytd-video-renderer:hover ytd-thumbnail::after,ytd-compact-video-renderer:hover ytd-thumbnail::after,yt-lockup-view-model:hover yt-thumbnail-view-model::after{transform:translateX(130%)}
` : ''}
ytd-guide-entry-renderer #endpoint,yt-chip-cloud-chip-renderer,yt-button-shape button,like-button-view-model button{transition:background .25s,transform .35s var(--ym-spring),box-shadow .25s,color .25s}
ytd-guide-entry-renderer:hover #endpoint{transform:translateX(3px)}
yt-chip-cloud-chip-renderer:hover{transform:translateY(-1px)}
yt-chip-cloud-chip-renderer:active,yt-button-shape button:active,like-button-view-model button:active{transform:scale(.95)}
ytd-masthead yt-icon-button,ytd-masthead button{transition:transform .3s var(--ym-spring),background .25s}
ytd-masthead yt-icon-button:hover{transform:scale(1.08)}
ytd-rich-item-renderer #video-title,ytd-video-renderer #video-title,ytd-compact-video-renderer #video-title{transition:color .25s}
ytd-rich-item-renderer:hover #video-title,ytd-video-renderer:hover #video-title,ytd-compact-video-renderer:hover #video-title{color:var(--ym-ac)!important}
ytd-searchbox #search-form,yt-searchbox .ytSearchboxComponentInputBox{transition:box-shadow .45s var(--ym-ease),border-color .3s}
ytd-searchbox:hover #search-form,yt-searchbox:hover .ytSearchboxComponentInputBox{border-color:var(--ym-glow)}
ytd-searchbox #search-icon-legacy,yt-searchbox .ytSearchboxComponentSearchButton{transition:background .25s}
ytd-searchbox #search-icon-legacy:hover,yt-searchbox .ytSearchboxComponentSearchButton:hover{background:var(--ym-hover)!important}
ytd-searchbox #search-icon-legacy yt-icon,yt-searchbox .ytSearchboxComponentSearchButton svg{transition:transform .45s var(--ym-spring)}
ytd-searchbox #search-icon-legacy:hover yt-icon,yt-searchbox .ytSearchboxComponentSearchButton:hover svg{transform:scale(1.15) rotate(-10deg)}
.ytSearchboxComponentSuggestionsContainer,ytd-searchbox #search-container .sbsb_a{animation:ymDrop .3s var(--ym-ease)}
tp-yt-iron-dropdown[opened] ytd-menu-popup-renderer,tp-yt-iron-dropdown[opened] ytd-multi-page-menu-renderer{animation:ymDrop .3s var(--ym-ease)}
${settings.hoverLift ? `
ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer{transition:transform .4s var(--ym-ease),box-shadow .4s var(--ym-ease)!important}
ytd-rich-item-renderer:hover,ytd-video-renderer:hover,ytd-compact-video-renderer:hover{transform:translateY(-3px);box-shadow:0 14px 32px rgba(0,0,0,.3),0 0 0 1px var(--ym-glow);z-index:2}
` : ''}
${settings.ambientGlow ? `
ytd-watch-flexy:not([fullscreen]) #player-container-outer{box-shadow:0 20px 80px -18px var(--ym-amb,var(--ym-glow));transition:box-shadow 1.6s ease}
` : ''}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
` : ''}

${settings.grayscaleThumbs ? `ytd-thumbnail img,yt-thumbnail-view-model img{filter:grayscale(1)}
ytd-rich-item-renderer:hover ytd-thumbnail img,yt-lockup-view-model:hover yt-thumbnail-view-model img{filter:none}` : ''}
${settings.compactHeader ? `ytd-masthead,ytd-masthead #container.ytd-masthead{height:48px!important}#masthead-container.ytd-app{--ytd-masthead-height:48px!important}` : ''}
${settings.nyanBar ? `.ytp-play-progress{background:linear-gradient(90deg,#f00,#f90,#ff0,#3f0,#09f,#63f,#f3c)!important;background-size:200% 100%!important;animation:ymNyan 2s linear infinite!important}@keyframes ymNyan{to{background-position:200% 0}}` : ''}

/* Filter */
[data-ym-hidden]{display:none!important}
html[data-ym-wm="dim"] [data-ym-watched]{opacity:.4;transition:opacity .3s}
html[data-ym-wm="dim"] [data-ym-watched]:hover{opacity:1}
html[data-ym-wm="hide"] [data-ym-watched]{display:none!important}
${settings.hidePreview ? `ytd-video-preview,#video-preview,ytd-moving-thumbnail-renderer{display:none!important}` : ''}
${settings.hideShorts ? `ytd-reel-shelf-renderer,ytd-rich-section-renderer:has(ytd-reel-shelf-renderer),ytd-rich-item-renderer:has(a[href^="/shorts/"]),ytd-video-renderer:has(a[href^="/shorts/"]),ytd-grid-video-renderer:has(a[href^="/shorts/"]),ytm-shorts-lockup-view-model,ytd-guide-entry-renderer:has(a[title="Shorts"]),ytd-mini-guide-entry-renderer[aria-label="Shorts"]{display:none!important}` : ''}
${settings.hideComments ? `ytd-comments#comments{display:none!important}` : ''}
${settings.hideEndCards ? `.ytp-ce-element,.ytp-endscreen-content,.ytp-ce-covering-overlay,.ytp-cards-teaser,.ytp-pause-overlay{display:none!important}` : ''}
${settings.hideRelated ? `ytd-watch-flexy #secondary #related{display:none!important}` : ''}
${settings.hideHomeFeed ? `ytd-browse[page-subtype="home"] ytd-rich-grid-renderer #contents{display:none!important}` : ''}
html.ym-cinema ytd-masthead,html.ym-cinema #guide,html.ym-cinema #secondary,html.ym-cinema #below{opacity:.12;transition:opacity .6s var(--ym-ease)}
html.ym-cinema ytd-masthead:hover,html.ym-cinema #secondary:hover,html.ym-cinema #below:hover{opacity:1}

${settings.enhancedAdblock ? `
#masthead-ad,.video-ads.ytp-ad-module,ytd-ad-slot-renderer,ad-slot-renderer,yt-mealbar-promo-renderer,
ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],#related #player-ads,
#player-ads,ytd-display-ad-renderer,ytd-promoted-sparkles-web-renderer,ytd-in-feed-ad-layout-renderer,
ytd-banner-promo-renderer,ytd-statement-banner-renderer,ytd-merch-shelf-renderer,ytm-companion-ad-renderer,
ytd-compact-promoted-video-renderer,ytd-rich-item-renderer:has(ytd-ad-slot-renderer),
tp-yt-paper-dialog:has(yt-mealbar-promo-renderer),ytd-popup-container:has(a[href="/premium"]){display:none!important}
` : ''}

/* Meldungen */
#ym-toasts{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;align-items:center;z-index:2147483647;pointer-events:none}
.ym-toast{display:flex;align-items:center;padding:10px 18px;border-radius:999px;background:var(--ym-el-a);color:var(--ym-tx);border:1px solid var(--ym-border);
  backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
  font:600 13px var(--ym-font);box-shadow:0 12px 32px rgba(0,0,0,.4);opacity:0;transform:translateY(14px) scale(.95);transition:opacity .3s var(--ym-ease),transform .45s var(--ym-spring)}
.ym-toast.ym-in{opacity:1;transform:none}
.ym-toast.ym-ok::before{content:'';width:7px;height:7px;border-radius:50%;background:var(--ym-ac);margin-right:9px;box-shadow:0 0 10px var(--ym-ac)}
.ym-hud{position:fixed;transform:translate(-50%,-8px) scale(.95);padding:8px 18px;border-radius:999px;background:rgba(0,0,0,.62);
  backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;font:600 15px var(--ym-font);z-index:2147483000;pointer-events:none;opacity:0;
  transition:opacity .2s,transform .3s var(--ym-spring)}
.ym-hud.ym-in{opacity:1;transform:translate(-50%,0) scale(1)}
#ym-fps{position:fixed;left:14px;bottom:14px;padding:5px 12px;border-radius:999px;background:rgba(0,0,0,.65);color:#fff;font:600 12px var(--ym-font);font-variant-numeric:tabular-nums;z-index:2147483000;pointer-events:none}
#ym-fps[data-level=ok]{color:#6dff9a}
#ym-fps[data-level=mid]{color:#ffd65c}
#ym-fps[data-level=bad]{color:#ff6b6b}

/* Buttons */
#ym-mast{all:unset;box-sizing:border-box;width:40px;height:40px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;
  color:var(--ym-tx);margin-right:4px;transition:background .2s,transform .5s var(--ym-spring),color .2s}
#ym-mast:hover{background:var(--ym-hover)}
#ym-mast.ym-active{background:var(--ym-ac);color:var(--ym-on-ac);transform:rotate(90deg)}
.ym-pbtn{display:inline-flex!important;align-items:center;justify-content:center;color:#fff;opacity:.9;transition:transform .45s var(--ym-spring),opacity .2s}
.ym-pbtn:hover{opacity:1;transform:rotate(60deg)}
.ytp-fullscreen .ym-pbtn{display:none!important}
#ym-fab,#ym-top{all:unset;box-sizing:border-box;position:fixed;right:22px;width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  background:var(--ym-el-a);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:var(--ym-tx);border:1px solid var(--ym-border);cursor:pointer;z-index:2000;font-size:20px;
  box-shadow:0 8px 24px rgba(0,0,0,.4);transition:transform .45s var(--ym-spring),border-color .2s,box-shadow .2s,background .2s}
#ym-fab{bottom:22px}
#ym-top{bottom:80px;opacity:0;pointer-events:none;transform:translateY(10px)}
#ym-top.ym-show{opacity:1;pointer-events:auto;transform:none}
#ym-fab:hover,#ym-top:hover{border-color:var(--ym-ac);box-shadow:0 8px 24px rgba(0,0,0,.4),0 0 0 4px var(--ym-glow)}
#ym-fab.ym-active{background:var(--ym-ac);color:var(--ym-on-ac)}
#ym-dislike{display:inline-flex;align-items:center;gap:6px;margin-left:8px;padding:0 14px;height:36px;border-radius:999px;
  background:var(--ym-hover);color:var(--ym-tx);font:600 14px var(--ym-font);border:1px solid var(--ym-border)}

/* Menü */
#ym-panel{position:fixed;top:calc(var(--ytd-masthead-height,56px) + 10px);right:16px;width:404px;max-height:calc(100vh - var(--ytd-masthead-height,56px) - 28px);
  display:flex;flex-direction:column;visibility:visible;
  background:${rgba(t.el, noBlur ? .97 : .9)};backdrop-filter:blur(calc(var(--ym-blur) + 8px)) saturate(1.4);-webkit-backdrop-filter:blur(calc(var(--ym-blur) + 8px)) saturate(1.4);
  color:var(--ym-tx);border:1px solid var(--ym-border);border-radius:22px;z-index:2147483000;font:13px/1.45 var(--ym-font);
  box-shadow:0 30px 90px rgba(0,0,0,.55);
  transform-origin:calc(100% - 36px) 0;transition:opacity .28s var(--ym-ease),transform .5s var(--ym-spring)}
#ym-panel.ym-hidden{opacity:0;transform:translateY(-10px) scale(.95);pointer-events:none;visibility:hidden;transition:opacity .2s,transform .25s,visibility 0s .25s}
.ym-head{display:flex;align-items:center;gap:6px;padding:16px 16px 10px 20px}
.ym-head h2{margin:0;font:700 16px var(--ym-font);letter-spacing:-.015em;flex:1;display:flex;align-items:center;gap:8px}
.ym-head h2 small{font:700 10px var(--ym-font);padding:2px 7px;border-radius:999px;background:var(--ym-ac);color:var(--ym-on-ac);letter-spacing:.04em}
.ym-hl{flex:1}
.ym-by{color:var(--ym-tx2);font-size:11px;margin-top:2px}
.ym-x{all:unset;width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--ym-tx2);font-size:14px;transition:background .15s,color .15s,transform .3s var(--ym-spring)}
.ym-x:hover{background:var(--ym-hover);color:var(--ym-tx)}
.ym-x.ym-pin{opacity:.45;font-size:13px}
.ym-x.ym-pin.ym-on{opacity:1;background:var(--ym-hover)}
.ym-x:active{transform:scale(.88)}
.ym-search,.ym-input{box-sizing:border-box;margin:0;padding:10px 14px;border-radius:12px;border:1px solid var(--ym-border);background:var(--ym-card);color:var(--ym-tx);font:inherit;outline:none;transition:border-color .2s,box-shadow .2s}
.ym-search{margin:0 16px 10px;width:calc(100% - 32px)}
.ym-input{width:100%;margin-top:8px}
.ym-search:focus,.ym-input:focus{border-color:var(--ym-ac);box-shadow:0 0 0 3px var(--ym-glow)}
.ym-tabs{position:relative;display:flex;margin:0 16px;padding:3px;background:var(--ym-card);border-radius:14px;border:1px solid var(--ym-line)}
.ym-ind{position:absolute;top:3px;bottom:3px;left:0;width:0;border-radius:11px;background:var(--ym-ac);transition:transform .45s var(--ym-spring),width .45s var(--ym-spring)}
.ym-tab{all:unset;position:relative;z-index:1;flex:1;text-align:center;padding:8px 2px;border-radius:11px;cursor:pointer;color:var(--ym-tx2);font:600 11.5px var(--ym-font);transition:color .25s}
.ym-tab:hover{color:var(--ym-tx)}
.ym-tab.ym-on,.ym-tab.ym-on:hover{color:var(--ym-on-ac)}
.ym-body{overflow-y:auto;overscroll-behavior:contain;padding:8px 20px 18px;flex:1;scrollbar-width:thin}
.ym-page{display:none}
.ym-page.ym-on{display:block}
@keyframes ymRowIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.ym-page.ym-anim .ym-row{animation:ymRowIn .45s var(--ym-ease) backwards}
${stagger}
.ym-row{padding:11px 0;border-bottom:1px solid var(--ym-line)}
.ym-row:last-child{border-bottom:none}
.ym-row.ym-off{display:none!important}
.ym-row.ym-group{padding:18px 0 4px;border:none;color:var(--ym-tx2);font:700 10.5px var(--ym-font);letter-spacing:.1em;text-transform:uppercase}
.ym-row.ym-group:first-child{padding-top:10px}
.ym-row.ym-group{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between}
.ym-row.ym-group .ym-info{flex-basis:100%;text-transform:none;letter-spacing:0;font-weight:500}
.ym-lab span.ym-lt{display:inline-flex;align-items:center;gap:0;padding:0;background:none;border-radius:0;color:inherit;font-weight:600;font-size:inherit}
.ym-i{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;width:17px;height:17px;margin-left:8px;border-radius:50%;
  border:1px solid var(--ym-border);color:var(--ym-tx2);font:italic 700 10.5px/1 Georgia,serif;text-transform:none;letter-spacing:0;cursor:pointer;vertical-align:middle;
  transition:background .2s,color .2s,border-color .2s,transform .3s var(--ym-spring)}
.ym-i:hover{border-color:var(--ym-ac);color:var(--ym-tx);transform:scale(1.12)}
.ym-info-open>.ym-info{grid-template-rows:1fr}
.ym-info-open .ym-i{background:var(--ym-ac);color:var(--ym-on-ac);border-color:var(--ym-ac)}
.ym-info{display:grid;grid-template-rows:0fr;transition:grid-template-rows .4s var(--ym-ease)}
.ym-info-in{overflow:hidden;min-height:0}
.ym-info-in p{margin:8px 0 2px;padding:9px 12px;border-radius:10px;background:var(--ym-card);border-left:2px solid var(--ym-ac);color:var(--ym-tx2);font:500 12px/1.5 var(--ym-font);text-transform:none;letter-spacing:0}
.ym-btnrow{display:flex;align-items:center;gap:8px}
.ym-btnrow .ym-btn{flex:1;width:auto}
.ym-btnrow .ym-i{margin-left:0;width:24px;height:24px}
.ym-switch-row{display:flex;align-items:center;justify-content:space-between;gap:14px;cursor:pointer}
.ym-txt{display:flex;flex-direction:column;gap:2px}
.ym-txt b{font-weight:600}
.ym-txt small{color:var(--ym-tx2);font-size:11.5px;line-height:1.4}
.ym-tag{font-style:normal;font-size:10.5px;color:var(--ym-ac);font-weight:600}
.ym-switch{position:relative;flex-shrink:0;width:40px;height:24px}
.ym-switch input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer;z-index:1}
.ym-switch i{position:absolute;inset:0;border-radius:999px;background:var(--ym-border);transition:background .3s var(--ym-ease),box-shadow .3s}
.ym-switch i::after{content:'';position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--ym-tx);box-shadow:0 2px 6px rgba(0,0,0,.35);transition:transform .4s var(--ym-spring),background .2s,width .2s}
.ym-switch input:active+i::after{width:22px}
.ym-switch input:checked+i{background:var(--ym-ac);box-shadow:0 0 14px var(--ym-glow)}
.ym-switch input:checked+i::after{transform:translateX(16px);background:var(--ym-on-ac)}
.ym-switch input:checked:active+i::after{transform:translateX(12px)}
.ym-lab{display:flex;justify-content:space-between;align-items:center;margin-bottom:9px;font-weight:600}
.ym-lab span{color:var(--ym-tx2);font-weight:600;font-size:11.5px;font-variant-numeric:tabular-nums;padding:2px 9px;border-radius:999px;background:var(--ym-card)}
.ym-range{-webkit-appearance:none;appearance:none;display:block;width:100%;height:5px;border-radius:5px;margin:6px 0;outline:none;cursor:pointer;
  background:linear-gradient(90deg,var(--ym-ac) var(--p,50%),var(--ym-border) var(--p,50%))}
.ym-range::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:var(--ym-ac);border:3px solid var(--ym-el);box-shadow:0 0 0 1px var(--ym-ac),0 2px 8px rgba(0,0,0,.4);transition:transform .25s var(--ym-spring)}
.ym-range:hover::-webkit-slider-thumb{transform:scale(1.15)}
.ym-range::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:var(--ym-ac);border:3px solid var(--ym-el)}
.ym-range::-moz-range-track{background:transparent}
.ym-select{width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--ym-border);background:var(--ym-card);color:var(--ym-tx);font:inherit;cursor:pointer;outline:none}
.ym-select:focus{border-color:var(--ym-ac)}
.ym-colorrow{display:flex;align-items:center;gap:8px}
.ym-colorrow b{flex:1;font-weight:600}
.ym-color{width:44px;height:30px;padding:0;border:1px solid var(--ym-border);border-radius:9px;background:none;cursor:pointer}
.ym-btn{all:unset;box-sizing:border-box;display:block;width:100%;text-align:center;padding:10px 12px;border-radius:12px;border:1px solid var(--ym-border);
  background:var(--ym-card);color:var(--ym-tx);font:600 12.5px var(--ym-font);cursor:pointer;transition:border-color .2s,background .2s,transform .15s var(--ym-ease)}
.ym-btn:hover{border-color:var(--ym-ac);background:var(--ym-hover)}
.ym-btn:active{transform:scale(.98)}
.ym-mini{all:unset;cursor:pointer;color:var(--ym-tx2);padding:4px 9px;border-radius:8px;font-size:11.5px}
.ym-mini:hover{background:var(--ym-hover);color:var(--ym-tx)}
.ym-themes{display:grid;grid-template-columns:repeat(6,1fr);gap:12px 2px}
.ym-theme{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;font:600 10px var(--ym-font);color:var(--ym-tx2);transition:color .2s}
.ym-sw{width:34px;height:34px;border-radius:50%;border:2px solid var(--ym-border);box-shadow:0 0 0 0 var(--ym-ac);transition:box-shadow .3s var(--ym-ease),transform .35s var(--ym-spring)}
.ym-theme:hover .ym-sw{transform:scale(1.12)}
.ym-theme.ym-on{color:var(--ym-tx)}
.ym-theme.ym-on .ym-sw{box-shadow:0 0 0 3px var(--ym-ac);transform:scale(.92)}
.ym-quick{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:2px}
.ym-q{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 4px 10px;border-radius:14px;background:var(--ym-card);border:1px solid var(--ym-border);cursor:pointer;
  transition:transform .35s var(--ym-spring),border-color .2s,background .2s}
.ym-q:hover{transform:translateY(-2px);border-color:var(--ym-ac);background:var(--ym-hover)}
.ym-q:active{transform:scale(.95)}
.ym-q b{font-size:18px;line-height:1}
.ym-q span{font-size:11px;color:var(--ym-tx2);font-weight:600}
.ym-bars{display:flex;gap:8px;height:96px;margin-bottom:12px}
.ym-bar{flex:1;display:flex;flex-direction:column;align-items:center;gap:6px}
.ym-col{flex:1;width:100%;display:flex;align-items:flex-end;border-radius:8px;background:var(--ym-card)}
.ym-col i{display:block;width:100%;border-radius:8px;background:var(--ym-ac);transform-origin:bottom;animation:ymGrow .8s var(--ym-ease) backwards}
@keyframes ymGrow{from{transform:scaleY(0)}to{transform:none}}
.ym-bar span{font-size:10.5px;color:var(--ym-tx2);font-weight:600}
.ym-stat-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.ym-stat{padding:10px 12px;border-radius:12px;background:var(--ym-card);border:1px solid var(--ym-line)}
.ym-stat small{display:block;color:var(--ym-tx2);font-size:11px}
.ym-stat b{font-size:15px;font-variant-numeric:tabular-nums}
.ym-reload{display:none;align-items:center;gap:10px;margin:0 16px 14px;padding:9px 12px;border-radius:12px;background:var(--ym-hover);border:1px solid var(--ym-ac)}
.ym-reload.ym-show{display:flex}
.ym-reload span{flex:1;font-weight:600}
.ym-reload .ym-btn{width:auto;padding:6px 12px;background:var(--ym-ac);color:var(--ym-on-ac);border-color:var(--ym-ac)}
.ym-keys{display:grid;grid-template-columns:auto 1fr;gap:7px 14px;color:var(--ym-tx2);font-size:12px;align-items:center}
.ym-keys kbd{font:600 11px var(--ym-font);padding:2px 8px;border-radius:7px;background:var(--ym-card);border:1px solid var(--ym-border);color:var(--ym-tx)}
@media (max-width:600px){#ym-panel{left:8px;right:8px;width:auto}}
${glassCSS}
${noBlur ? '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' : ''}
${settings.animations ? '' : '#ym-panel,#ym-panel *{transition:none!important;animation:none!important}'}
`;
    }

    // Design in die Seite einfügen
    function injectCSS() {
        let el = document.getElementById('yt-mod-style');
        if (!el) {
            el = document.createElement('style');
            el.id = 'yt-mod-style';
            (document.head || document.documentElement).appendChild(el);
        }
        el.textContent = buildCSS();
        document.documentElement.setAttribute('data-ym-wm', settings.watchedMode);
    }
    // sofort einfügen, damit nichts aufblitzt
    injectCSS();

    // aktueller Zustand
    const state = { id: null, done: {}, segments: [], lastSkip: -1, dislikes: null, loopA: null, loopB: null, loopOn: false, statsDirty: 0, sleepAt: 0, pausedByMod: false };
    // Player-Helfer
    const getVideo = () => document.querySelector('#movie_player video, video.html5-main-video');
    const getPlayer = () => document.getElementById('movie_player');
    const getVideoId = () => new URLSearchParams(location.search).get('v');
    const isWatch = () => location.pathname === '/watch';
    const adShowing = () => { const p = getPlayer(); return !!(p && p.classList.contains('ad-showing')); };

    // Werbung überspringen
    function skipVideoAd() {
        if (!settings.enhancedAdblock || !adShowing()) return;
        const v = getVideo();
        if (v && v.duration && isFinite(v.duration) && v.duration > 0.5) {
            v.muted = true;
            v.currentTime = v.duration - 0.1;
        }
        const skip = document.querySelector('.ytp-ad-skip-button-modern,.ytp-skip-ad-button,.ytp-ad-skip-button,button[aria-label^="Skip"],button[aria-label^="Überspringen"]');
        if (skip) skip.click();
        const close = document.querySelector('.ytp-ad-overlay-close-button');
        if (close) close.click();
    }

    // Premium-Popup weg
    function removePremiumPopup() {
        if (!settings.blockPremium) return;
        document.querySelectorAll('ytd-popup-container').forEach(c => { if (c.querySelector('a[href="/premium"]')) c.remove(); });
    }

    // Adblock-Hinweis schließen
    function dismissAdblockWarning() {
        if (!settings.adblock) return;
        const msg = document.querySelector('ytd-enforcement-message-view-model');
        if (!msg) return;
        const dlg = msg.closest('tp-yt-paper-dialog') || msg;
        const dismiss = document.getElementById('dismiss-button');
        if (dismiss) dismiss.click();
        dlg.remove();
        document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach(b => { b.className = ''; b.removeAttribute('opened'); });
        const v = getVideo();
        if (v && v.paused) v.play().catch(() => {});
    }

    // „Schaust du noch?“ bestätigen
    function autoConfirm() {
        if (!settings.autoConfirm) return;
        const d = document.querySelector('ytd-popup-container yt-confirm-dialog-renderer');
        if (!d) return;
        if (/still watching|noch da|weiter(schauen|sehen|ansehen)?|pause/i.test(d.textContent || '')) {
            const b = d.querySelector('#confirm-button button, #confirm-button');
            if (b) { b.click(); toast('▶ Wiedergabe fortgesetzt'); }
        }
    }

    // Auto-Like
    function autoLike() {
        if (!settings.autoLike || !isWatch() || state.done.likedFor === state.id) return;
        const v = getVideo();
        if (!v || !v.duration || !isFinite(v.duration)) return;
        if ((v.currentTime / v.duration) * 100 < settings.autoLikeThreshold) return;
        state.done.likedFor = state.id;
        const btn = document.querySelector('like-button-view-model button, ytd-toggle-button-renderer#like-button button');
        if (btn && btn.getAttribute('aria-pressed') !== 'true') { btn.click(); toast('👍 Auto-Like', 'ok'); }
    }

    // Video automatisch starten
    function autoPlay() {
        if (!settings.autoPlay || !isWatch()) return;
        const v = getVideo();
        if (v && v.paused && v.currentTime <= 3 && v.readyState >= 2 && state.done.played !== state.id) {
            state.done.played = state.id;
            v.play().catch(() => {});
        }
    }

    // Beschreibung aufklappen
    function autoExpandDesc() {
        if (!settings.autoExpandDesc || !isWatch() || state.done.desc === state.id) return;
        const ex = document.querySelector('ytd-watch-metadata ytd-text-inline-expander:not([is-expanded]) #expand');
        if (ex) { ex.click(); state.done.desc = state.id; }
    }

    // Qualitätsnamen für YouTube
    const QUALITY = { '144p': 'tiny', '240p': 'small', '360p': 'medium', '480p': 'large', '720p': 'hd720', '1080p': 'hd1080', '1440p': 'hd1440', '2160p': 'hd2160' };
    // Standardwerte für jedes neue Video
    function applyPerVideo() {
        if (!isWatch() || adShowing()) return;
        const p = getPlayer(), v = getVideo();
        if (!p || !v || !state.id) return;
        const d = state.done;

        if (settings.defaultQuality !== 'auto' && d.q !== state.id && p.setPlaybackQualityRange) {
            const q = QUALITY[settings.defaultQuality];
            try { p.setPlaybackQualityRange(q, q); p.setPlaybackQuality && p.setPlaybackQuality(q); d.q = state.id; } catch (e) {}
        }
        if (settings.defaultSpeed !== 1 && d.speed !== state.id && v.readyState >= 1) {
            v.playbackRate = settings.defaultSpeed; d.speed = state.id;
        }
        if (settings.autoTheater && d.theater !== state.id) {
            const flexy = document.querySelector('ytd-watch-flexy');
            const btn = document.querySelector('.ytp-size-button');
            if (flexy && btn) { if (!flexy.hasAttribute('theater')) btn.click(); d.theater = state.id; }
        }
        if (settings.disableAutonext && d.autonav !== state.id) {
            const t = document.querySelector('.ytp-autonav-toggle-button');
            if (t) { if (t.getAttribute('aria-checked') === 'true') t.click(); d.autonav = state.id; }
        }
    }

    // Lautstärke über 100 %
    let audioCtx = null, gainNode = null, boundVideo = null;
    function applyBoost() {
        const v = getVideo();
        if (!v) return;
        if (settings.volumeBoost <= 100 && !gainNode) return;
        try {
            if (boundVideo !== v) {
                audioCtx = audioCtx || new (W.AudioContext || W.webkitAudioContext)();
                const src = audioCtx.createMediaElementSource(v);
                gainNode = audioCtx.createGain();
                src.connect(gainNode).connect(audioCtx.destination);
                boundVideo = v;
            }
            gainNode.gain.value = settings.volumeBoost / 100;
            if (audioCtx.state === 'suspended') audioCtx.resume();
        } catch (e) { }
    }
    document.addEventListener('click', () => { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }, true);

    // Player-Funktionen finden
    function getPlayerApi() {
        const cands = [getPlayer()];
        try { if (W.document) cands.push(W.document.getElementById('movie_player')); } catch (e) {}
        return cands.find(c => c && typeof c.getVolume === 'function' && typeof c.setVolume === 'function') || null;
    }

    // Mausrad-Lautstärke
    let wheelBusy = false, wheelBound = false;
    const onWheel = e => {
        if (!settings.wheelVolume) return;
        const t = e.target;
        if (!t || !t.closest || !t.closest('#movie_player') || t.closest('.ytp-popup,.ytp-settings-menu')) return;
        const v = getVideo();
        if (!v) return;
        e.preventDefault();
        if (wheelBusy) return;
        wheelBusy = true;
        setTimeout(() => { wheelBusy = false; }, 60);
        const dir = e.deltaY < 0 ? 5 : -5;
        try {
            let nv;
            const api = getPlayerApi();
            if (api) {
                nv = Math.max(0, Math.min(100, Math.round(api.getVolume()) + dir));
                api.setVolume(nv);
                if (nv > 0 && typeof api.isMuted === 'function' && api.isMuted()) api.unMute();
            } else {
                nv = Math.max(0, Math.min(100, Math.round((v.muted ? 0 : v.volume) * 100) + dir));
                v.volume = nv / 100;
                v.muted = nv === 0;
            }
            hud('🔊 ' + nv + ' %');
        } catch (err) { console.warn('[YT Mod] Mausrad-Lautstärke:', err); }
    };
    // erst anhängen, wenn das Video läuft
    function bindWheel() {
        if (wheelBound || !settings.wheelVolume) return;
        const v = getVideo();
        if (!v || v.paused || v.readyState < 3 || v.currentTime < 3) return;
        wheelBound = true;
        document.addEventListener('wheel', onWheel, { passive: false, capture: true });
    }

    // SponsorBlock
    async function sha256Prefix(text) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 4);
    }
    const SB_NAMES = { sponsor: 'Sponsor', selfpromo: 'Eigenwerbung', interaction: 'Bitte um Interaktion', intro: 'Intro', outro: 'Outro', preview: 'Vorschau' };
    async function loadSegments(id) {
        state.segments = [];
        if (!settings.sponsorBlock) return;
        try {
            const prefix = await sha256Prefix(id);
            const cats = encodeURIComponent(JSON.stringify(Object.keys(SB_NAMES)));
            const data = await gmJSON(`https://sponsor.ajay.app/api/skipSegments/${prefix}?categories=${cats}&actionTypes=${encodeURIComponent('["skip"]')}`);
            const entry = data.find(e => e.videoID === id);
            if (entry && id === state.id) state.segments = entry.segments.map(s => ({ start: s.segment[0], end: s.segment[1], cat: s.category }));
        } catch (e) { }
    }
    // Segment überspringen
    function sponsorTick() {
        if (!settings.sponsorBlock || !state.segments.length || adShowing()) return;
        const v = getVideo();
        if (!v || v.paused) return;
        const t = v.currentTime;
        for (const s of state.segments) {
            if (t >= s.start && t < s.end - 0.3 && state.lastSkip !== s.start) {
                state.lastSkip = s.start;
                stats.skipped = (stats.skipped || 0) + 1;
                stats.saved = (stats.saved || 0) + Math.max(0, s.end - t);
                state.statsDirty = 15;
                v.currentTime = s.end;
                toast('⏭ ' + (SB_NAMES[s.cat] || s.cat) + ' übersprungen');
                break;
            }
        }
    }

    // Dislike-Zähler
    const fmtNum = n => new Intl.NumberFormat(navigator.language || 'de', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
    async function loadDislikes(id) {
        state.dislikes = null;
        const old = document.getElementById('ym-dislike'); if (old) old.remove();
        if (!settings.returnDislike) return;
        try {
            const d = await gmJSON('https://returnyoutubedislikeapi.com/votes?videoId=' + id);
            if (id === state.id && typeof d.dislikes === 'number') state.dislikes = d.dislikes;
        } catch (e) {}
    }
    function ensureDislikeBadge() {
        if (!settings.returnDislike || state.dislikes == null || !isWatch()) return;
        let b = document.getElementById('ym-dislike');
        const host = document.querySelector('ytd-watch-metadata #top-level-buttons-computed, ytd-watch-metadata like-button-view-model, #actions segmented-like-dislike-button-view-model');
        if (!host) return;
        const target = host.closest('segmented-like-dislike-button-view-model') || host;
        if (!b) b = h('span', { id: 'ym-dislike', title: 'Dislikes (Return YouTube Dislike)' }, '👎 ' + fmtNum(state.dislikes));
        if (b.parentElement !== target.parentElement) target.parentElement.insertBefore(b, target.nextSibling);
    }

    // Loops und Extras
    function loopTick() {
        if (!state.loopOn) return;
        const v = getVideo();
        if (v && state.loopB != null && v.currentTime >= state.loopB) v.currentTime = state.loopA;
    }
    function cycleLoop() {
        const v = getVideo(); if (!v) return;
        if (state.loopA == null) { state.loopA = v.currentTime; hud('🔁 Loop-Start gesetzt'); }
        else if (state.loopB == null) {
            if (v.currentTime <= state.loopA + 0.5) return hud('Ende muss nach dem Start liegen');
            state.loopB = v.currentTime; state.loopOn = true; hud('🔁 A-B-Loop aktiv');
        } else { state.loopA = state.loopB = null; state.loopOn = false; hud('Loop beendet'); }
    }
    function toggleVideoLoop() {
        const v = getVideo(); if (!v) return;
        v.loop = !v.loop;
        hud(v.loop ? '🔂 Video-Loop an' : 'Video-Loop aus');
    }
    function togglePiP() {
        const v = getVideo(); if (!v) return;
        if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
        else if (v.requestPictureInPicture) v.requestPictureInPicture().catch(() => toast('Bild-in-Bild nicht verfügbar'));
    }
    function copyLink() {
        if (!state.id) return toast('Kein Video geöffnet');
        const v = getVideo();
        const url = `https://youtu.be/${state.id}?t=${v ? Math.floor(v.currentTime) : 0}`;
        navigator.clipboard.writeText(url).then(() => toast('🔗 Link mit Zeitstempel kopiert', 'ok'), () => toast('Kopieren fehlgeschlagen'));
    }
    // Bild speichern
    function screenshot() {
        const v = getVideo();
        if (!v || !v.videoWidth) return toast('Kein Video gefunden');
        try {
            const c = document.createElement('canvas');
            c.width = v.videoWidth; c.height = v.videoHeight;
            c.getContext('2d').drawImage(v, 0, 0);
            c.toBlob(blob => {
                if (!blob) return toast('Screenshot fehlgeschlagen');
                const a = h('a', { href: URL.createObjectURL(blob), download: `yt_${state.id || 'video'}_${Math.floor(v.currentTime)}s.png` });
                document.body.appendChild(a); a.click(); a.remove();
                if (navigator.clipboard && W.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {});
                toast('📸 Screenshot gespeichert', 'ok');
            }, 'image/png');
        } catch (e) { toast('Screenshot blockiert'); }
    }
    // Tempo ändern
    function changeSpeed(delta) {
        const v = getVideo(); if (!v) return;
        v.playbackRate = Math.min(4, Math.max(.25, Math.round((v.playbackRate + delta) * 100) / 100));
        hud('⏩ ' + v.playbackRate + '×');
    }

    // Kinomodus
    function updateCinema() {
        const v = getVideo();
        document.documentElement.classList.toggle('ym-cinema', !!(settings.cinemaDim && isWatch() && v && !v.paused && !v.ended));
    }
    document.addEventListener('play', e => { if (e.target.tagName === 'VIDEO') { updateCinema(); applyBoost(); } }, true);
    document.addEventListener('pause', e => { if (e.target.tagName === 'VIDEO') updateCinema(); }, true);
    document.addEventListener('loadeddata', e => { if (e.target.tagName === 'VIDEO') { state.lastSkip = -1; applyPerVideo(); autoPlay(); applyBoost(); } }, true);

    // pausieren beim Tab-Wechsel
    document.addEventListener('visibilitychange', () => {
        const v = getVideo();
        if (!settings.pauseOnHidden || !v) return;
        if (document.hidden) { if (!v.paused) { v.pause(); state.pausedByMod = true; } }
        else if (state.pausedByMod) { state.pausedByMod = false; v.play().catch(() => {}); }
    });

    // Nachzieh-Effekt beim Scrollen
    const LAG_SEL = 'ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,ytd-playlist-renderer,ytd-comment-thread-renderer,yt-lockup-view-model:not(ytd-rich-item-renderer *)';
    let lag = 0, lagLastY = scrollY, lagRunning = false;

    function lagReset() {
        lag = 0;
        document.querySelectorAll(LAG_SEL).forEach(e => { if (e.style.translate) e.style.translate = ''; });
    }

    // jeden Frame: Versatz berechnen und anwenden
    function lagFrame() {
        const k = settings.scrollLagStrength / 50;
        const y = scrollY, dy = y - lagLastY;
        lagLastY = y;
        lag = Math.max(-60 * k, Math.min(60 * k, lag * 0.86 + dy * 0.25 * k));
        const settled = Math.abs(lag) < 0.15 && dy === 0;
        const els = [...document.querySelectorAll(LAG_SEL)];
        const rects = els.map(e => e.getBoundingClientRect());
        const vh = innerHeight;
        els.forEach((e, i) => {
            const r = rects[i];
            if (settled || !r.height || r.bottom < -200 || r.top > vh + 200) {
                if (e.style.translate) e.style.translate = '';
                return;
            }
            const f = 0.4 + Math.min(1, Math.max(0, r.top / vh));
            e.style.translate = '0 ' + (lag * f).toFixed(1) + 'px';
        });
        if (settled) { lag = 0; lagRunning = false; return; }
        requestAnimationFrame(lagFrame);
    }

    function onLagScroll() {
        if (!settings.scrollLag || lagRunning) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        lagRunning = true;
        requestAnimationFrame(lagFrame);
    }

    // Leuchten in der Farbe des Videos
    let ambCtx = null;
    function ambientTick() {
        if (!settings.ambientGlow || !settings.animations || !isWatch()) return;
        const v = getVideo();
        if (!v || v.paused || !v.videoWidth || adShowing()) return;
        try {
            if (!ambCtx) { const c = document.createElement('canvas'); c.width = c.height = 8; ambCtx = c.getContext('2d', { willReadFrequently: true }); }
            ambCtx.drawImage(v, 0, 0, 8, 8);
            const d = ambCtx.getImageData(0, 0, 8, 8).data;
            let r = 0, g = 0, b = 0;
            for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
            const n = d.length / 4;
            r /= n; g /= n; b /= n;
            const avg = (r + g + b) / 3, k = 1.35;
            const c = x => Math.max(0, Math.min(255, Math.round(avg + (x - avg) * k)));
            const box = document.querySelector('ytd-watch-flexy #player-container-outer');
            if (box) box.style.setProperty('--ym-amb', `rgba(${c(r)},${c(g)},${c(b)},.5)`);
        } catch (e) { }
    }

    // Feed filtern
    const noFilterPage = () => /^\/(feed\/(history|library)|playlist|@[^/]+\/playlists)/.test(location.pathname);
    let watchedWasOn = false, wordsWereOn = false;
    function markCards() {
        const on = settings.watchedMode !== 'off';
        if (!on) {
            if (watchedWasOn) document.querySelectorAll('[data-ym-watched]').forEach(c => c.removeAttribute('data-ym-watched'));
            watchedWasOn = false;
            return;
        }
        watchedWasOn = true;
        if (noFilterPage()) return;
        document.querySelectorAll('ytd-thumbnail-overlay-resume-playback-renderer #progress,yt-thumbnail-overlay-progress-bar-view-model [style*="width"],.ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment').forEach(bar => {
            const w = parseFloat(bar.style.width);
            const card = bar.closest('ytd-rich-item-renderer') || bar.closest(CARD_SEL);
            if (!card || isNaN(w)) return;
            if (w >= settings.watchedThreshold) card.setAttribute('data-ym-watched', ''); else card.removeAttribute('data-ym-watched');
        });
    }
    function applyKeywordFilter() {
        const words = (settings.filterWords || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        if (!words.length) {
            if (wordsWereOn) document.querySelectorAll('[data-ym-hidden]').forEach(c => c.removeAttribute('data-ym-hidden'));
            wordsWereOn = false;
            return;
        }
        wordsWereOn = true;
        if (noFilterPage()) return;
        document.querySelectorAll(CARD_SEL).forEach(c => {
            if (c.parentElement && c.parentElement.closest(CARD_SEL)) return;
            const txt = (c.textContent || '').toLowerCase();
            if (words.some(w => txt.includes(w))) c.setAttribute('data-ym-hidden', ''); else c.removeAttribute('data-ym-hidden');
        });
    }

    // Statistik
    const dayKey = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    let stats = Object.assign({ day: dayKey(), sec: 0, total: 0, skipped: 0, saved: 0, hist: {} }, GM_getValue('yt_mod_stats', {}));
    if (!stats.hist) stats.hist = {};
    function statsTick() {
        if (!settings.watchStats) return;
        if (stats.day !== dayKey()) {
            stats.day = dayKey(); stats.sec = stats.hist[stats.day] || 0;
            Object.keys(stats.hist).sort().slice(0, -21).forEach(k => delete stats.hist[k]);
        }
        const v = getVideo();
        if (v && !v.paused && !v.ended && !adShowing() && isWatch()) {
            stats.sec++; stats.total++; state.statsDirty++;
            stats.hist[stats.day] = stats.sec;
        }
        if (state.statsDirty >= 15) { GM_setValue('yt_mod_stats', stats); state.statsDirty = 0; }
    }
    const fmtTime = s => { s = Math.round(s); const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60); return hh ? `${hh} h ${mm} min` : (mm ? `${mm} min` : `${s} s`); };

    // Schlaf-Timer
    function sleepTick() {
        if (!state.sleepAt || Date.now() < state.sleepAt) return;
        state.sleepAt = 0; settings.sleepMin = 0; saveSettings();
        const v = getVideo(); if (v) v.pause();
        toast('😴 Schlaf-Timer: Wiedergabe pausiert', 'ok', 4000);
        if (panel) rebuildPanel();
    }

    // Seitenwechsel
    function onNavigate() {
        redirectShorts();
        const id = isWatch() ? getVideoId() : null;
        if (id !== state.id) {
            state.id = id; state.done = {}; state.segments = []; state.lastSkip = -1;
            state.loopA = state.loopB = null; state.loopOn = false; state.dislikes = null;
            const v = getVideo(); if (v) v.loop = false;
            const bx = document.querySelector('ytd-watch-flexy #player-container-outer');
            if (bx) bx.style.removeProperty('--ym-amb');
            const old = document.getElementById('ym-dislike'); if (old) old.remove();
            if (id) { loadSegments(id); loadDislikes(id); }
        }
        updateCinema();
        ensureEntryPoints();
    }
    W.addEventListener('yt-navigate-finish', onNavigate);
    W.addEventListener('yt-page-data-updated', onNavigate);

    // mehrere Einstellungen auf einmal setzen
    function applyPreset(name, vals) {
        Object.assign(settings, vals);
        saveSettings(); injectCSS(); lagReset(); rebuildPanel();
        toast('⚡ ' + name + ' aktiv', 'ok');
    }

    // Menü: Aktionen
    const ACTIONS = {
        perfNormal: () => applyPreset('Normal', { animations: true, hoverLift: true, ambientGlow: true, thumbZoom: true, perfNoBlur: false, perfScrollHover: false, perfTick: 'normal' }),
        perfBalanced: () => applyPreset('Sparsam', { animations: true, hoverLift: false, ambientGlow: false, scrollLag: false, thumbZoom: false, liquidGlass: false, perfNoBlur: false, perfScrollHover: true, perfTick: 'slow' }),
        perfMax: () => applyPreset('Maximal', { animations: false, hoverLift: false, ambientGlow: false, scrollLag: false, thumbZoom: false, liquidGlass: false, nyanBar: false, perfNoBlur: true, perfScrollHover: true, perfTick: 'slower' }),
        screenshot, copyLink, pip: togglePiP, loop: cycleLoop, loopVideo: toggleVideoLoop,
        mirror: () => { setSetting('vfMirror', !settings.vfMirror); rebuildPanel(); hud(settings.vfMirror ? '↔ Gespiegelt' : 'Normal'); },
        resetFilters: () => { Object.assign(settings, { vfBright: 100, vfContrast: 100, vfSat: 100, vfMirror: false }); saveSettings(); injectCSS(); rebuildPanel(); },
        purge: () => { W.__ytModClearAgeCache ? (W.__ytModClearAgeCache(), toast('Age-Cache geleert', 'ok')) : toast('Age-Bypass ist nicht aktiv'); },
        export: () => { navigator.clipboard.writeText(JSON.stringify(settings, null, 2)).then(() => toast('Einstellungen kopiert', 'ok'), () => toast('Kopieren fehlgeschlagen')); },
        import: () => {
            const raw = prompt('Einstellungen als JSON einfügen:');
            if (!raw) return;
            try { settings = Object.assign({}, DEFAULTS, JSON.parse(raw)); saveSettings(); rebuildPanel(); injectCSS(); toast('Importiert', 'ok'); }
            catch (e) { toast('Ungültiges JSON'); }
        },
        resetAccent: () => { settings.accent = ''; saveSettings(); injectCSS(); rebuildPanel(); },
        reset: () => { if (!confirm('Alle Einstellungen zurücksetzen?')) return; settings = Object.assign({}, DEFAULTS); saveSettings(); injectCSS(); rebuildPanel(); toast('Zurückgesetzt', 'ok'); },
        resetStats: () => { stats = { day: dayKey(), sec: 0, total: 0, skipped: 0, saved: 0, hist: {} }; GM_setValue('yt_mod_stats', stats); updateStats(); toast('Statistik zurückgesetzt'); }
    };

    const Q_OPTS = [['auto', 'Automatisch'], ...Object.keys(QUALITY).map(q => [q, q])];
    // Menü: alle Einstellungen
    const SCHEMA = [
        { id: 'design', title: 'Design', items: [
            { t: 'themes' },
            { k: 'accent', t: 'color', l: 'Akzentfarbe', reset: 'resetAccent' },
            { k: 'customBg', t: 'color', l: 'Hintergrund (Eigenes)', when: s => s.theme === 'custom' },
            { k: 'customText', t: 'color', l: 'Textfarbe (Eigenes)', when: s => s.theme === 'custom' },
            { t: 'group', l: 'Glas' },
            { k: 'liquidGlass', t: 'toggle', l: 'Liquid Glass', d: 'Durchscheinende Flächen mit Unschärfe und Lichtkanten' },
            { k: 'glassStrength', t: 'range', l: 'Glas-Stärke', min: 4, max: 24, step: 1, u: ' %', when: s => s.liquidGlass },
            { t: 'group', l: 'Form' },
            { k: 'radius', t: 'range', l: 'Rundung', min: 0, max: 28, step: 1, u: ' px' },
            { k: 'blur', t: 'range', l: 'Glas-Unschärfe', min: 0, max: 30, step: 1, u: ' px' },
            { k: 'gridCols', t: 'range', l: 'Videos pro Reihe', min: 0, max: 8, step: 1, fmt: v => v === 0 ? 'Auto' : String(v) },
            { t: 'group', l: 'Bewegung' },
            { k: 'animations', t: 'toggle', l: 'Animationen', d: 'Ruhiger Einstieg und weiche Übergänge' },
            { k: 'animSpeed', t: 'range', l: 'Tempo', min: .5, max: 2, step: .1, u: '×', when: s => s.animations },
            { k: 'hoverLift', t: 'toggle', l: 'Karten beim Hover anheben', when: s => s.animations },
            { k: 'ambientGlow', t: 'toggle', l: 'Dynamisches Leuchten', d: 'Der Player strahlt in der Farbe des Videos', when: s => s.animations },
            { k: 'scrollLag', t: 'toggle', l: 'Nachzieh-Effekt beim Scrollen', d: 'Videos ziehen beim Scrollen kurz hinterher' },
            { k: 'scrollLagStrength', t: 'range', l: 'Nachzieh-Stärke', min: 20, max: 100, step: 5, u: ' %', when: s => s.scrollLag },
            { t: 'group', l: 'Details' },
            { k: 'accentProgress', t: 'toggle', l: 'Fortschrittsbalken in Akzentfarbe' },
            { k: 'compactHeader', t: 'toggle', l: 'Kompakte Kopfzeile' },
            { k: 'grayscaleThumbs', t: 'toggle', l: 'Graustufen-Thumbnails', d: 'Farbe erscheint beim Hover' },
            { k: 'nyanBar', t: 'toggle', l: 'Regenbogen-Fortschrittsbalken' },
            { k: 'fab', t: 'toggle', l: 'Schwebender Menü-Button', d: 'Zusätzlich zu Kopfzeile und Player-Leiste' }
        ] },
        { id: 'player', title: 'Player', items: [
            { t: 'group', l: 'Schnellaktionen', info: 'quick' },
            { t: 'quick', acts: [
                ['📸', 'Screenshot', 'screenshot'], ['🔁', 'A-B-Loop', 'loop'], ['🔂', 'Video-Loop', 'loopVideo'],
                ['🖼', 'Bild-in-Bild', 'pip'], ['🔗', 'Link + Zeit', 'copyLink'], ['↔', 'Spiegeln', 'mirror']
            ] },
            { t: 'group', l: 'Wiedergabe' },
            { k: 'defaultQuality', t: 'select', l: 'Standard-Qualität', opts: Q_OPTS },
            { k: 'defaultSpeed', t: 'range', l: 'Standard-Tempo', min: .5, max: 3, step: .25, u: '×' },
            { k: 'volumeBoost', t: 'range', l: 'Lautstärke-Boost', min: 100, max: 400, step: 25, u: ' %', d: 'Über 100 % kann übersteuern' },
            { k: 'wheelVolume', t: 'toggle', l: 'Lautstärke per Mausrad', d: 'Mausrad über dem Player (experimentell)' },
            { k: 'autoTheater', t: 'toggle', l: 'Automatisch Kinomodus' },
            { k: 'autoPlay', t: 'toggle', l: 'Automatisch abspielen' },
            { k: 'disableAutonext', t: 'toggle', l: 'Autoplay-Wechsel deaktivieren', d: 'Schaltet „Nächstes Video“ aus' },
            { k: 'autoConfirm', t: 'toggle', l: '„Schaust du noch?“ bestätigen' },
            { k: 'pauseOnHidden', t: 'toggle', l: 'Pausieren beim Tab-Wechsel', d: 'Läuft weiter, sobald du zurückkommst' },
            { k: 'autoExpandDesc', t: 'toggle', l: 'Beschreibung automatisch aufklappen' },
            { t: 'group', l: 'Bild' },
            { k: 'vfBright', t: 'range', l: 'Helligkeit', min: 50, max: 150, step: 5, u: ' %' },
            { k: 'vfContrast', t: 'range', l: 'Kontrast', min: 50, max: 150, step: 5, u: ' %' },
            { k: 'vfSat', t: 'range', l: 'Sättigung', min: 0, max: 200, step: 5, u: ' %' },
            { k: 'vfMirror', t: 'toggle', l: 'Video spiegeln' },
            { t: 'button', l: 'Bild zurücksetzen', a: 'resetFilters' },
            { t: 'group', l: 'Komfort' },
            { k: 'sleepMin', t: 'select', num: true, l: 'Schlaf-Timer', opts: [[0, 'Aus'], [15, '15 Minuten'], [30, '30 Minuten'], [45, '45 Minuten'], [60, '1 Stunde'], [90, '90 Minuten'], [120, '2 Stunden']] },
            { k: 'autoLike', t: 'toggle', l: 'Auto-Like' },
            { k: 'autoLikeThreshold', t: 'range', l: 'Liken ab', min: 10, max: 90, step: 5, u: ' %', when: s => s.autoLike },
            { k: 'cinemaDim', t: 'toggle', l: 'Umgebung abdunkeln', d: 'Während der Wiedergabe, Hover blendet ein' }
        ] },
        { id: 'clean', title: 'Filter', items: [
            { t: 'group', l: 'Feed' },
            { k: 'hideShorts', t: 'toggle', l: 'Shorts ausblenden' },
            { k: 'shortsRedirect', t: 'toggle', l: 'Shorts im normalen Player öffnen' },
            { k: 'hideHomeFeed', t: 'toggle', l: 'Startseiten-Feed ausblenden' },
            { k: 'hidePreview', t: 'toggle', l: 'Hover-Vorschau aus', d: 'Keine Videos beim Darüberfahren' },
            { t: 'group', l: 'Videos filtern' },
            { k: 'watchedMode', t: 'select', l: 'Bereits gesehene Videos', opts: [['off', 'Normal anzeigen'], ['dim', 'Abdunkeln'], ['hide', 'Ausblenden']] },
            { k: 'watchedThreshold', t: 'range', l: 'Als gesehen ab', min: 30, max: 100, step: 5, u: ' %', when: s => s.watchedMode !== 'off' },
            { k: 'filterWords', t: 'text', l: 'Wörter ausblenden', d: 'Kommagetrennt, prüft Titel und Kanal', ph: 'z. B. reaction, prank' },
            { t: 'group', l: 'Watch-Seite' },
            { k: 'hideComments', t: 'toggle', l: 'Kommentare ausblenden' },
            { k: 'hideRelated', t: 'toggle', l: 'Empfehlungen neben dem Video ausblenden' },
            { k: 'hideEndCards', t: 'toggle', l: 'Endkarten und Overlays ausblenden' },
            { k: 'scrollTop', t: 'toggle', l: 'Nach-oben-Button' }
        ] },
        { id: 'block', title: 'Dienste', items: [
            { k: 'sponsorBlock', t: 'toggle', l: 'SponsorBlock', d: 'Überspringt Sponsoren, Intros, Outros (sponsor.ajay.app, nur Hash-Präfix der Video-ID)' },
            { k: 'returnDislike', t: 'toggle', l: 'Dislike-Zähler', d: 'Fragt returnyoutubedislikeapi.com mit der Video-ID ab' },
            { t: 'group', l: 'Blocker' },
            { k: 'adblock', t: 'toggle', l: 'Anti-Adblock-Hinweis schließen' },
            { k: 'enhancedAdblock', t: 'toggle', l: 'Werbung ausblenden und überspringen' },
            { k: 'blockPremium', t: 'toggle', l: 'Premium-Popups entfernen' },
            { t: 'group', l: 'Erweitert' },
            { k: 'ageBypass', t: 'toggle', l: 'Altersbeschränkung umgehen', reload: true },
            { k: 'ageProxy', t: 'toggle', l: 'Proxy als letzte Option', d: 'Sendet die Video-ID an youtube-proxy.zerody.one', reload: true, when: s => s.ageBypass },
            { t: 'button', l: 'Age-Cache leeren', a: 'purge', when: s => s.ageBypass }
        ] },
        { id: 'perf', title: 'Leistung', items: [
            { t: 'group', l: 'Voreinstellungen', info: 'perfPresets' },
            { t: 'quick', search: 'voreinstellung sparsam maximal normal leistung preset', acts: [['✨', 'Normal', 'perfNormal'], ['🍃', 'Sparsam', 'perfBalanced'], ['⚡', 'Maximal', 'perfMax']] },
            { t: 'group', l: 'Gegen Ruckeln und Flecken' },
            { k: 'perfNoBlur', t: 'toggle', l: 'Unschärfe-Effekte aus', d: 'Hilft bei schwarzen Flecken und Ruckeln' },
            { k: 'thumbZoom', t: 'toggle', l: 'Thumbnail-Effekte beim Hover', d: 'Zoom und Glanz über dem Bild', when: s => s.animations },
            { k: 'perfScrollHover', t: 'toggle', l: 'Hover beim Scrollen aus', d: 'Weniger Neuzeichnen beim Scrollen' },
            { t: 'group', l: 'Hintergrundarbeit' },
            { k: 'perfTick', t: 'select', l: 'Takt der Script-Aufgaben', opts: [['normal', 'Normal'], ['slow', 'Sparsam (halb so oft)'], ['slower', 'Sehr sparsam (ein Viertel)']] },
            { k: 'perfHiddenSkip', t: 'toggle', l: 'Im Hintergrund-Tab pausieren', d: 'Optik-Aufgaben ruhen bei unsichtbarem Tab' },
            { t: 'group', l: 'Messen' },
            { k: 'perfMonitor', t: 'toggle', l: 'FPS-Anzeige', d: 'Bilder pro Sekunde und Ruckler unten links' }
        ] },
        { id: 'sys', title: 'System', items: [
            { k: 'watchStats', t: 'toggle', l: 'Watch-Statistik mitzählen' },
            { t: 'stats' },
            { t: 'group', l: 'Tastenkürzel' },
            { t: 'keys' },
            { t: 'group', l: 'Daten' },
            { t: 'button', l: 'Einstellungen kopieren (JSON)', a: 'export' },
            { t: 'button', l: 'Einstellungen importieren', a: 'import' },
            { t: 'button', l: 'Statistik zurücksetzen', a: 'resetStats' },
            { t: 'button', l: 'Auf Standard zurücksetzen', a: 'reset' }
        ] }
    ];

    // Menü-Panel
    let panel = null, statsEl = null;

    // Einstellung speichern und anwenden
    function setSetting(k, v, item) {
        settings[k] = v;
        saveSettings();
        if (item && item.reload) { GM_setValue(RELOAD_KEY, true); showReloadBar(); }
        injectCSS();
        if (k === 'volumeBoost') applyBoost();
        if (k === 'cinemaDim') updateCinema();
        if (k === 'sponsorBlock' || k === 'returnDislike') { const id = state.id; if (id) { k === 'sponsorBlock' ? loadSegments(id) : loadDislikes(id); } }
        if (k === 'defaultQuality' || k === 'defaultSpeed' || k === 'autoTheater' || k === 'disableAutonext') { state.done = {}; applyPerVideo(); }
        if (k === 'shortsRedirect') redirectShorts();
        if (k === 'sleepMin') { state.sleepAt = v ? Date.now() + v * 60000 : 0; toast(v ? `😴 Pausiert in ${v} min` : 'Schlaf-Timer aus', v ? 'ok' : 'info'); }
        if (k === 'watchedMode' || k === 'watchedThreshold') markCards();
        if (k === 'filterWords') applyKeywordFilter();
        if (k === 'fab' || k === 'animations') ensureEntryPoints();
        if (k === 'scrollLag' && !v) lagReset();
        if (k === 'perfMonitor' && v) startFps();
        if (k === 'perfScrollHover' && !v) document.documentElement.classList.remove('ym-scrolling');
        refreshVisibility();
        updateTopBtn();
    }

    function showReloadBar() { const b = panel && panel.querySelector('.ym-reload'); if (b) b.classList.add('ym-show'); }

    // Suche und Tabs
    function refreshVisibility() {
        if (!panel) return;
        const q = (panel.querySelector('.ym-search').value || '').trim().toLowerCase();
        panel.querySelectorAll('.ym-row').forEach(r => {
            const when = r._when, okWhen = !when || when(settings);
            const okSearch = !q || (r.dataset.search || '').includes(q);
            r.classList.toggle('ym-off', !(okWhen && okSearch));
        });
        panel.querySelectorAll('.ym-page').forEach(p => p.classList.toggle('ym-on', q ? true : p.dataset.page === panel.dataset.tab));
    }

    function animatePage() {
        if (!panel || !settings.animations) return;
        const pg = panel.querySelector('.ym-page.ym-on');
        if (!pg) return;
        pg.classList.remove('ym-anim'); void pg.offsetWidth; pg.classList.add('ym-anim');
        setTimeout(() => pg.classList.remove('ym-anim'), 800);
    }

    function moveInd() {
        if (!panel) return;
        const a = panel.querySelector('.ym-tab.ym-on'), ind = panel.querySelector('.ym-ind');
        if (!a || !ind) return;
        ind.style.width = a.offsetWidth + 'px';
        ind.style.transform = `translateX(${a.offsetLeft}px)`;
    }

    // kurze Infos zu jeder Funktion
    const INFO = {
        quick: 'Screenshot: speichert das aktuelle Bild als PNG und kopiert es. A-B-Loop: erster Klick setzt den Start, zweiter das Ende, dritter beendet. Video-Loop: wiederholt das ganze Video. Bild-in-Bild: Video im Mini-Fenster. Link + Zeit: kopiert einen Link, der an der aktuellen Stelle startet. Spiegeln: dreht das Bild horizontal.',
        accent: 'Überschreibt die Hauptfarbe des Themes für Schalter, Fortschrittsbalken, Hervorhebungen und das Leuchten.',
        customBg: 'Hintergrundfarbe für das Theme „Eigenes“. Karten und Flächen werden automatisch daraus abgeleitet.',
        customText: 'Textfarbe für das Theme „Eigenes“.',
        radius: 'Wie stark Thumbnails, Karten und der Player abgerundet sind. 0 = eckig.',
        blur: 'Stärke des Milchglas-Effekts bei Kopfzeile und Menü.',
        gridCols: 'Feste Anzahl Videos pro Reihe auf der Startseite. „Auto“ lässt YouTube entscheiden.',
        animations: 'Schaltet alle Animationen des Scripts ein oder aus: Einblenden der Videos, Hover-Effekte und Menü-Bewegungen.',
        animSpeed: 'Wie schnell das Einblenden der Videos abläuft. Höher = schneller.',
        hoverLift: 'Karten heben sich leicht an und werfen einen Schatten, wenn du mit der Maus darüberfährst.',
        ambientGlow: 'Misst alle paar Sekunden die Durchschnittsfarbe des Videos und lässt den Player in dieser Farbe leuchten. Kostet etwas Leistung, bei Problemen ausschalten.',
        accentProgress: 'Färbt den Fortschrittsbalken im Player mit deiner Akzentfarbe statt Rot.',
        compactHeader: 'Macht die Kopfzeile niedriger, damit mehr Platz für Videos bleibt.',
        grayscaleThumbs: 'Thumbnails sind schwarz-weiß und bekommen beim Darüberfahren ihre Farbe zurück. Weniger Ablenkung beim Scrollen.',
        nyanBar: 'Der Fortschrittsbalken im Player läuft als animierter Regenbogen. Reine Spielerei.',
        fab: 'Zeigt zusätzlich einen runden Menü-Button unten rechts. Der Button in der Kopfzeile bleibt erhalten.',
        perfPresets: 'Setzt mehrere Einstellungen auf einmal. Normal: alle Effekte an. Sparsam: Hover-Effekte, Leuchten und Nachziehen aus, Script arbeitet seltener. Maximal: zusätzlich keine Animationen und keine Unschärfe.',
        perfNoBlur: 'Schaltet alle Unschärfe- und Glas-Effekte (backdrop-filter) ab. Das hilft meistens gegen schwarze Flecken, Flackern und Ruckeln, besonders bei schwächeren Grafikkarten.',
        thumbZoom: 'Thumbnails zoomen beim Darüberfahren leicht und ein Lichtglanz läuft darüber. Ausschalten spart Rechenleistung.',
        perfScrollHover: 'Während du scrollst, reagieren Videokarten nicht auf die Maus. So muss YouTube beim Scrollen weniger neu zeichnen.',
        perfTick: 'Wie oft das Script im Hintergrund nach Neuem sucht (Filter, Buttons, Leuchten). Sparsam = halb so oft, sehr sparsam = ein Viertel. Werbung und SponsorBlock bleiben flott.',
        perfHiddenSkip: 'Wenn der Tab nicht sichtbar ist, ruhen Optik-Aufgaben. Werbung überspringen, SponsorBlock und Schlaf-Timer laufen weiter.',
        perfMonitor: 'Zeigt unten links die Bilder pro Sekunde und wie oft das Bild kurz hing. Praktisch, um zu sehen, welche Option bremst.',
        liquidGlass: 'Macht Kopfzeile, Menüs, Buttons und Beschreibung zu durchscheinendem Glas mit Unschärfe, Lichtkanten und einem sanft wandernden Farbverlauf im Hintergrund. Kostet etwas Leistung.',
        glassStrength: 'Wie milchig das Glas ist. Niedriger = durchsichtiger.',
        scrollLag: 'Beim Scrollen hinken Videos und Kommentare kurz hinterher und federn dann an ihren Platz. Weiter unten im Bild ist der Effekt stärker.',
        scrollLagStrength: 'Wie stark die Elemente hinterherziehen.',
        defaultQuality: 'Stellt beim Öffnen eines Videos automatisch diese Auflösung ein. Klappt nur, wenn das Video sie anbietet.',
        defaultSpeed: 'Abspielgeschwindigkeit, die bei jedem neuen Video gesetzt wird.',
        volumeBoost: 'Verstärkt den Ton über 100 % hinaus per WebAudio. Hohe Werte können übersteuern. Bei 100 % bleibt der normale Player-Ton unangetastet.',
        wheelVolume: 'Mit dem Mausrad über dem Player die Lautstärke in 5-%-Schritten ändern. Experimentell: wird erst aktiv, wenn das Video einige Sekunden läuft.',
        autoTheater: 'Öffnet Videos automatisch im Kinomodus (breiter Player).',
        autoPlay: 'Startet Videos automatisch, falls der Browser sie sonst pausiert lässt.',
        disableAutonext: 'Schaltet den Autoplay-Schalter im Player aus, damit nach dem Video nicht automatisch das nächste startet.',
        autoConfirm: 'Bestätigt „Schaust du noch?“, damit lange Wiedergaben nicht stoppen.',
        pauseOnHidden: 'Pausiert das Video, sobald du den Tab verlässt, und setzt es beim Zurückkommen fort.',
        autoExpandDesc: 'Klappt die Videobeschreibung beim Öffnen eines Videos automatisch auf.',
        vfBright: 'Ändert nur die Helligkeit des Videobilds, nicht der Seite. 100 % = Original.',
        vfContrast: 'Ändert nur den Kontrast des Videobilds. 100 % = Original.',
        vfSat: 'Ändert die Farbsättigung des Videobilds. 0 % = schwarz-weiß, 100 % = Original.',
        vfMirror: 'Spiegelt das Video horizontal, z. B. für Tanz- oder Gitarren-Tutorials.',
        resetFilters: 'Setzt Helligkeit, Kontrast, Sättigung und Spiegeln auf das Original zurück.',
        sleepMin: 'Pausiert das Video nach der gewählten Zeit. Gilt nur bis zum nächsten Neuladen der Seite.',
        autoLike: 'Liked ein Video automatisch, sobald du die eingestellte Schwelle erreicht hast.',
        autoLikeThreshold: 'Ab wie viel Prozent des Videos der Auto-Like ausgelöst wird.',
        cinemaDim: 'Blendet Kopfzeile, Seitenleiste und Beschreibung während der Wiedergabe stark aus. Beim Darüberfahren sind sie wieder da. Auch mit Alt + C.',
        hideShorts: 'Blendet Shorts im Feed, in der Suche und in der Seitenleiste aus.',
        shortsRedirect: 'Öffnet Shorts im normalen Player, mit Zeitleiste und Kommentaren.',
        hideHomeFeed: 'Blendet die Empfehlungen auf der Startseite aus. Suche und Abos bleiben nutzbar.',
        hidePreview: 'Unterbindet die Mini-Vorschau, die beim Darüberfahren über ein Thumbnail abgespielt wird.',
        watchedMode: 'Videos, die du großteils gesehen hast, werden abgedunkelt oder ausgeblendet. Erkannt wird das am roten Balken im Thumbnail. Verlauf und Playlists sind ausgenommen.',
        watchedThreshold: 'Ab wie viel Prozent angesehener Länge ein Video als „gesehen“ gilt.',
        filterWords: 'Blendet Videos aus, deren Titel oder Kanalname eines dieser Wörter enthält. Mit Komma trennen, Groß- und Kleinschreibung egal.',
        hideComments: 'Blendet den Kommentarbereich unter dem Video aus.',
        hideRelated: 'Blendet die Empfehlungen neben dem Video aus.',
        hideEndCards: 'Entfernt Endkarten, Info-Karten und Overlays im Player.',
        scrollTop: 'Zeigt unten rechts einen Pfeil, der nach oben scrollt, sobald du weit unten bist.',
        sponsorBlock: 'Überspringt automatisch Sponsorensegmente, Eigenwerbung, Intros und Outros, die die Community markiert hat. Dafür wird nur ein Teil des Hashs der Video-ID an sponsor.ajay.app gesendet.',
        returnDislike: 'Zeigt wieder einen Dislike-Zähler an. Die Video-ID wird dafür an returnyoutubedislikeapi.com gesendet, die Zahlen sind Schätzungen.',
        adblock: 'Schließt die Anti-Adblock-Meldung von YouTube und setzt das Video fort.',
        enhancedAdblock: 'Blendet Werbe-Elemente aus und überspringt Video-Werbung. YouTube ändert das oft, daher keine Garantie.',
        blockPremium: 'Entfernt Premium-Werbepopups.',
        ageBypass: 'Versucht, altersbeschränkte Videos ohne Anmeldung abzuspielen. Braucht Neuladen.',
        ageProxy: 'Wenn die anderen Methoden scheitern, wird die Video-ID an youtube-proxy.zerody.one (Drittanbieter) gesendet. Ausschalten, wenn du das nicht möchtest.',
        purge: 'Leert zwischengespeicherte Entsperr-Ergebnisse. Hilft, wenn ein Video trotz Bypass nicht lädt.',
        watchStats: 'Zählt lokal im Browser, wie lange du schaust. Es wird nichts gesendet.',
        export: 'Kopiert alle Einstellungen als JSON in die Zwischenablage, z. B. als Backup.',
        import: 'Fügt zuvor kopierte Einstellungen wieder ein.',
        resetStats: 'Setzt Watch-Zeit, gesparte Zeit und Diagramm auf null.',
        reset: 'Setzt alle Einstellungen auf den Standard zurück (nach Rückfrage).'
    };

    // i-Button mit ausklappbarem Text
    function attachInfo(row, key, host) {
        const text = INFO[key];
        if (!text) return;
        host.append(h('button', { class: 'ym-i', type: 'button', title: 'Info', 'aria-label': 'Info',
            onclick: e => { e.preventDefault(); e.stopPropagation(); row.classList.toggle('ym-info-open'); } }, 'i'));
        row.append(h('div', { class: 'ym-info' }, h('div', { class: 'ym-info-in' }, h('p', {}, text))));
    }

    // eine Zeile im Menü
    function buildRow(it) {
        const key = it.info || it.k || it.a;
        const search = ((it.l || '') + ' ' + (it.d || '') + ' ' + (INFO[key] || '') + ' ' + (it.t === 'themes' ? 'theme design farbe' : '')).toLowerCase();
        const row = h('div', { class: 'ym-row' + (it.t === 'group' ? ' ym-group' : ''), 'data-search': it.t === 'group' ? '' : search });
        row._when = it.when;

        if (it.t === 'group') {
            row.append(it.l);
            if (it.info) attachInfo(row, it.info, row);
        } else if (it.t === 'toggle') {
            const cb = h('input', { type: 'checkbox', checked: !!settings[it.k], onchange: () => setSetting(it.k, cb.checked, it) });
            const title = h('b', {}, it.l);
            row.append(h('label', { class: 'ym-switch-row' },
                h('span', { class: 'ym-txt' }, title, it.d ? h('small', {}, it.d) : null, it.reload ? h('em', { class: 'ym-tag' }, 'Neu laden nötig') : null),
                h('span', { class: 'ym-switch' }, cb, h('i'))));
            attachInfo(row, key, title);
        } else if (it.t === 'range') {
            const show = v => it.fmt ? it.fmt(+v) : (+v) + (it.u || '');
            const val = h('span', {}, show(settings[it.k]));
            const pct = v => ((v - it.min) / (it.max - it.min) * 100) + '%';
            const inp = h('input', { class: 'ym-range', type: 'range', min: it.min, max: it.max, step: it.step, value: settings[it.k],
                oninput: () => { val.textContent = show(inp.value); inp.style.setProperty('--p', pct(inp.value)); setSetting(it.k, +inp.value, it); } });
            inp.style.setProperty('--p', pct(settings[it.k]));
            const lt = h('span', { class: 'ym-lt' }, it.l);
            row.append(h('div', { class: 'ym-lab' }, lt, val), inp);
            if (it.d) row.append(h('div', { class: 'ym-txt' }, h('small', {}, it.d)));
            attachInfo(row, key, lt);
        } else if (it.t === 'select') {
            const sel = h('select', { class: 'ym-select', onchange: () => setSetting(it.k, it.num ? +sel.value : sel.value, it) },
                it.opts.map(([v, n]) => h('option', { value: v, selected: String(settings[it.k]) === String(v) }, n)));
            const lt = h('span', { class: 'ym-lt' }, it.l);
            row.append(h('div', { class: 'ym-lab' }, lt), sel);
            attachInfo(row, key, lt);
        } else if (it.t === 'text') {
            const inp = h('input', { class: 'ym-input', type: 'text', value: settings[it.k] || '', placeholder: it.ph || '', onchange: () => setSetting(it.k, inp.value, it) });
            const title = h('b', {}, it.l);
            row.append(h('div', { class: 'ym-txt' }, title, it.d ? h('small', {}, it.d) : null), inp);
            attachInfo(row, key, title);
        } else if (it.t === 'color') {
            const cur = settings[it.k] || resolveTheme().ac;
            const inp = h('input', { class: 'ym-color', type: 'color', value: /^#[0-9a-f]{6}$/i.test(cur) ? cur : '#ffffff', oninput: () => setSetting(it.k, inp.value, it) });
            const title = h('b', {}, it.l);
            row.append(h('div', { class: 'ym-colorrow' }, title, it.reset ? h('button', { class: 'ym-mini', onclick: ACTIONS[it.reset] }, 'Zurücksetzen') : null, inp));
            attachInfo(row, key, title);
        } else if (it.t === 'button') {
            const wrap = h('div', { class: 'ym-btnrow' }, h('button', { class: 'ym-btn', onclick: ACTIONS[it.a] }, it.l));
            row.append(wrap);
            attachInfo(row, key, wrap);
        } else if (it.t === 'quick') {
            row.dataset.search = it.search || 'screenshot loop bild-in-bild pip link zeit spiegeln schnellaktionen';
            row.append(h('div', { class: 'ym-quick' }, it.acts.map(([ico, name, act]) =>
                h('button', { class: 'ym-q', onclick: ACTIONS[act] }, h('b', {}, ico), h('span', {}, name)))));
        } else if (it.t === 'themes') {
            const grid = h('div', { class: 'ym-themes' });
            Object.entries(THEMES).forEach(([k, th]) => {
                const sw = k === 'custom'
                    ? 'conic-gradient(#f55,#fc5,#5f8,#5cf,#a6f,#f55)'
                    : `linear-gradient(135deg,${th.bg} 0 50%,${th.ac} 50% 100%)`;
                const b = h('button', { class: 'ym-theme' + (settings.theme === k ? ' ym-on' : ''), title: th.n,
                    onclick: () => {
                        settings.accent = '';
                        setSetting('theme', k);
                        rebuildPanel();
                    } }, h('span', { class: 'ym-sw', style: 'background:' + sw }), h('span', {}, th.n));
                grid.appendChild(b);
            });
            row.append(grid);
        } else if (it.t === 'stats') {
            statsEl = h('div', {});
            row.append(statsEl); updateStats();
        } else if (it.t === 'keys') {
            row.append(h('div', { class: 'ym-keys' },
                h('kbd', {}, 'Alt + M'), 'Menü öffnen / schließen',
                h('kbd', {}, 'Alt + S'), 'Screenshot',
                h('kbd', {}, 'Alt + A'), 'A-B-Loop setzen / beenden',
                h('kbd', {}, 'Alt + L'), 'Video-Loop',
                h('kbd', {}, 'Alt + P'), 'Bild-in-Bild',
                h('kbd', {}, 'Alt + T'), 'Link mit Zeitstempel kopieren',
                h('kbd', {}, 'Alt + Z'), 'Video spiegeln',
                h('kbd', {}, 'Alt + ↑ ↓'), 'Tempo ändern',
                h('kbd', {}, 'Alt + C'), 'Umgebung abdunkeln',
                h('kbd', {}, 'Esc'), 'Menü schließen'));
        }
        return row;
    }

    // Diagramm der letzten 7 Tage
    function updateStats() {
        if (!statsEl) return;
        const days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date(Date.now() - i * 864e5), k = dayKey(d);
            days.push({ s: k === stats.day ? stats.sec : (stats.hist[k] || 0), l: d.toLocaleDateString(navigator.language || 'de', { weekday: 'short' }).slice(0, 2) });
        }
        const max = Math.max(60, ...days.map(d => d.s));
        const stat = (l, v) => h('div', { class: 'ym-stat' }, h('small', {}, l), h('b', {}, v));
        statsEl.replaceChildren(
            h('div', { class: 'ym-bars' }, days.map(d => h('div', { class: 'ym-bar', title: fmtTime(d.s) },
                h('div', { class: 'ym-col' }, h('i', { style: `height:${Math.max(4, d.s / max * 100)}%` })), h('span', {}, d.l)))),
            h('div', { class: 'ym-stat-grid' },
                stat('Heute', fmtTime(stats.sec)), stat('Insgesamt', fmtTime(stats.total)),
                stat('Zeit gespart', fmtTime(stats.saved || 0)), stat('Segmente übersprungen', String(stats.skipped || 0))));
    }

    // Menü aufbauen
    function buildPanel(keepTab, open) {
        const tab = keepTab && panel ? panel.dataset.tab : SCHEMA[0].id;
        const p = h('div', { id: 'ym-panel', class: open ? '' : 'ym-hidden', 'data-tab': tab });

        const search = h('input', { class: 'ym-search', type: 'search', placeholder: 'Einstellung suchen', oninput: refreshVisibility });
        const ind = h('div', { class: 'ym-ind' });
        const tabs = h('div', { class: 'ym-tabs' }, ind, SCHEMA.map(s => h('button', {
            class: 'ym-tab' + (s.id === tab ? ' ym-on' : ''), 'data-tab': s.id,
            onclick: () => {
                search.value = '';
                p.dataset.tab = s.id;
                p.querySelectorAll('.ym-tab').forEach(x => x.classList.toggle('ym-on', x.dataset.tab === s.id));
                refreshVisibility(); moveInd(); animatePage();
                const b = p.querySelector('.ym-body'); if (b) b.scrollTop = 0;
            }
        }, s.title)));

        const body = h('div', { class: 'ym-body' }, SCHEMA.map(s => h('div', { class: 'ym-page', 'data-page': s.id }, s.items.map(buildRow))));
        const pin = h('button', { class: 'ym-x ym-pin', title: 'Angeheftet lassen', onclick: () => { p.classList.toggle('ym-pinned'); pin.classList.toggle('ym-on'); } }, '📌');
        if (panel && panel.classList.contains('ym-pinned')) { p.classList.add('ym-pinned'); pin.classList.add('ym-on'); }
        const head = h('div', { class: 'ym-head' }, h('div', { class: 'ym-hl' }, h('h2', {}, 'Better YouTube ', h('small', {}, 'V4')), h('div', { class: 'ym-by' }, 'by TrockenerStuhl')), pin, h('button', { class: 'ym-x', title: 'Schließen', onclick: () => setOpen(false) }, '✕'));
        const reload = h('div', { class: 'ym-reload' }, h('span', {}, 'Neu laden, damit es wirkt'), h('button', { class: 'ym-btn', onclick: () => { GM_setValue(RELOAD_KEY, false); location.reload(); } }, 'Neu laden'));

        p.append(head, search, tabs, body, reload);
        if (GM_getValue(RELOAD_KEY, false)) reload.classList.add('ym-show');
        return p;
    }

    function rebuildPanel() {
        if (!panel) return;
        const open = isOpen();
        const scroll = panel.querySelector('.ym-body').scrollTop;
        const np = buildPanel(true, open);
        panel.replaceWith(np);
        panel = np;
        refreshVisibility(); moveInd();
        panel.querySelector('.ym-body').scrollTop = scroll;
    }

    const isOpen = () => !!(panel && !panel.classList.contains('ym-hidden'));

    // Menü öffnen oder schließen
    function setOpen(on) {
        if (!document.body) return;
        if (!panel) {
            if (!on) return;
            panel = buildPanel(false, false);
            document.body.appendChild(panel);
            refreshVisibility(); moveInd();
            void panel.offsetWidth;
        }
        if (on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
        panel.classList.toggle('ym-hidden', !on);
        document.querySelectorAll('#ym-mast,#ym-fab').forEach(b => b.classList.toggle('ym-active', on));
        if (on) { updateStats(); moveInd(); animatePage(); }
    }
    const togglePanel = () => setOpen(!isOpen());

    // Klick daneben schließt das Menü
    document.addEventListener('pointerdown', e => {
        if (!isOpen() || panel.classList.contains('ym-pinned')) return;
        if (e.target.closest && e.target.closest('#ym-panel,#ym-mast,#ym-fab,.ym-pbtn')) return;
        setOpen(false);
    }, true);

    // Buttons in Kopfzeile und Player
    function ensureEntryPoints() {
        if (!document.body) return;
        if (!document.getElementById('ym-mast')) {
            const end = document.querySelector('ytd-masthead #end');
            if (end) end.insertBefore(h('button', { id: 'ym-mast', title: 'Better YouTube (Alt+M)', 'aria-label': 'Better YouTube', onclick: togglePanel }, svgIcon(ICON_TUNE)), end.firstChild);
        }
        if (!document.querySelector('.ym-pbtn')) {
            const rc = document.querySelector('#movie_player .ytp-right-controls');
            if (rc) rc.insertBefore(h('button', { class: 'ytp-button ym-pbtn', title: 'Better YouTube (Alt+M)', 'aria-label': 'Better YouTube', onclick: togglePanel }, svgIcon(ICON_TUNE, 22)), rc.firstChild);
        }
        const fab = document.getElementById('ym-fab');
        const need = settings.fab || (!document.getElementById('ym-mast') && performance.now() > 5000);
        if (need && !fab) document.body.appendChild(h('button', { id: 'ym-fab', title: 'Better YouTube (Alt+M)', onclick: togglePanel }, svgIcon(ICON_TUNE)));
        else if (!need && fab) fab.remove();
        if (!document.getElementById('ym-top')) {
            document.body.appendChild(h('button', { id: 'ym-top', title: 'Nach oben', onclick: () => scrollTo({ top: 0, behavior: 'smooth' }) }, '↑'));
        }
    }
    function updateTopBtn() {
        const b = document.getElementById('ym-top');
        if (b) b.classList.toggle('ym-show', settings.scrollTop && scrollY > 700);
    }

    // wiederholt eine Aufgabe im Takt der Leistungs-Einstellung
    function every(ms, fn, opt = {}) {
        const run = () => {
            const mul = Math.min({ normal: 1, slow: 2, slower: 4 }[settings.perfTick] || 1, opt.maxMul || 4);
            if (!(opt.skipHidden && settings.perfHiddenSkip && document.hidden)) {
                try { fn(); } catch (e) { console.warn('[Better YouTube]', e); }
            }
            setTimeout(run, ms * mul);
        };
        setTimeout(run, ms);
    }

    // FPS-Anzeige
    let fpsRunning = false;
    function startFps() {
        if (fpsRunning || !document.body) return;
        fpsRunning = true;
        const el = h('div', { id: 'ym-fps' }, '… fps');
        document.body.appendChild(el);
        let last = performance.now(), frames = 0, acc = 0, hangs = 0;
        const loop = now => {
            if (!settings.perfMonitor) { fpsRunning = false; el.remove(); return; }
            const dt = now - last;
            last = now;
            if (dt < 1000) { frames++; acc += dt; if (dt > 50) hangs++; }
            if (acc >= 1000) {
                const fps = Math.round(frames * 1000 / acc);
                el.textContent = fps + ' fps' + (hangs ? ' · ' + hangs + ' Ruckler' : '');
                el.dataset.level = fps >= 50 ? 'ok' : fps >= 30 ? 'mid' : 'bad';
                frames = 0; acc = 0; hangs = 0;
            }
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }

    // Start
    function init() {
        injectCSS();
        ensureEntryPoints();
        addEventListener('scroll', updateTopBtn, { passive: true });
        addEventListener('scroll', onLagScroll, { passive: true });
        // Hover beim Scrollen ausschalten
        let scrollTimer;
        addEventListener('scroll', () => {
            if (!settings.perfScrollHover) return;
            document.documentElement.classList.add('ym-scrolling');
            clearTimeout(scrollTimer);
            scrollTimer = setTimeout(() => document.documentElement.classList.remove('ym-scrolling'), 160);
        }, { passive: true });
        if (settings.perfMonitor) startFps();
        GM_setValue(RELOAD_KEY, false);
        toastQueue.splice(0).forEach(a => toast(...a));
        onNavigate();

        // Tastenkürzel
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && isOpen() && !panel.classList.contains('ym-pinned')) { setOpen(false); return; }
            if (!e.altKey || e.ctrlKey || e.metaKey) return;
            const run = fn => { e.preventDefault(); fn(); };
            switch (e.code) {
                case 'KeyM': run(togglePanel); break;
                case 'KeyS': run(screenshot); break;
                case 'KeyA': run(cycleLoop); break;
                case 'KeyL': run(toggleVideoLoop); break;
                case 'KeyP': run(togglePiP); break;
                case 'KeyT': run(copyLink); break;
                case 'KeyZ': run(ACTIONS.mirror); break;
                case 'KeyC': run(() => { setSetting('cinemaDim', !settings.cinemaDim); rebuildPanel(); toast(settings.cinemaDim ? 'Abdunkeln an' : 'Abdunkeln aus'); }); break;
                case 'ArrowUp': run(() => changeSpeed(.25)); break;
                case 'ArrowDown': run(() => changeSpeed(-.25)); break;
            }
        });

        // schneller Takt: Werbung, SponsorBlock, Loop
        every(250, () => { skipVideoAd(); sponsorTick(); loopTick(); }, { maxMul: 2 });
        // wichtige Aufgaben, laufen auch im Hintergrund
        every(800, () => {
            removePremiumPopup(); dismissAdblockWarning(); autoConfirm();
            autoLike(); autoPlay(); applyPerVideo(); applyBoost();
        });
        // Optik, nur bei sichtbarem Tab
        every(1000, () => {
            autoExpandDesc(); ensureDislikeBadge(); bindWheel(); ensureEntryPoints(); updateTopBtn();
        }, { skipHidden: true });
        // Filter prüfen
        every(1200, () => { markCards(); applyKeywordFilter(); }, { skipHidden: true });
        every(900, ambientTick, { skipHidden: true });
        // Statistik und Schlaf-Timer
        setInterval(() => { statsTick(); sleepTick(); if (isOpen()) updateStats(); }, 1000);
        addEventListener('beforeunload', () => { if (settings.watchStats) GM_setValue('yt_mod_stats', stats); });

        if (typeof GM_registerMenuCommand === 'function') GM_registerMenuCommand('Better YouTube öffnen', togglePanel);

        console.log('%c[Better YouTube] geladen', 'font-weight:bold;font-size:13px');
    }

    // starten, sobald die Seite da ist
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
