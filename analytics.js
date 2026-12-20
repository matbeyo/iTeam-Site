/**
 * Google tag (gtag.js) — Google Analytics 4 + Google Ads, with Google Consent Mode v2.
 *
 * Privacy-first setup:
 *   • All storage (analytics + advertising) is DENIED by default — no tracking
 *     or advertising cookies are stored until the visitor clicks "אישור" (Accept)
 *     in the cookie banner.
 *   • The banner UI lives in cookie-consent.js (loaded at the bottom of this
 *     file) and flips consent to "granted" once the visitor accepts.
 *   • The choice is remembered in localStorage, so the banner shows only once.
 *
 * Tag IDs are defined here once — change them in this single place.
 *   GA_MEASUREMENT_ID — Google Analytics 4 (website traffic)
 *   GOOGLE_ADS_ID     — Google Ads (conversion tracking & remarketing)
 */
(function () {
    var GA_MEASUREMENT_ID = 'G-5RR5E57Z5F';   // Google Analytics 4
    var GOOGLE_ADS_ID = 'AW-715641717';        // Google Ads
    var CONSENT_KEY = 'iteam-cookie-consent';  // shared with cookie-consent.js: 'granted' | 'denied'

    // --- gtag bootstrap (must run before any consent/config calls) ---
    window.dataLayer = window.dataLayer || [];
    function gtag() { dataLayer.push(arguments); }
    window.gtag = gtag;

    // --- Apply any previously saved choice as the default consent state ---
    var saved = null;
    try { saved = localStorage.getItem(CONSENT_KEY); } catch (e) {}
    var consentState = saved === 'granted' ? 'granted' : 'denied';

    // Consent Mode — analytics + advertising storage all gated behind consent.
    gtag('consent', 'default', {
        ad_storage: consentState,
        ad_user_data: consentState,
        ad_personalization: consentState,
        analytics_storage: consentState,
        wait_for_update: 500
    });

    // --- Load the gtag.js library from Google (one library serves both tags) ---
    var gaScript = document.createElement('script');
    gaScript.async = true;
    // URL uses the Google Ads ID so Google's tag verifier finds AW-… in the page source.
    // One gtag.js library still serves both tags (GA4 + Ads) via the gtag('config', …) calls below.
    gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=' + GOOGLE_ADS_ID;
    document.head.appendChild(gaScript);

    // --- Initialize both tags (they honor the consent state set above) ---
    gtag('js', new Date());
    gtag('config', GA_MEASUREMENT_ID); // Google Analytics
    // allow_enhanced_conversions lets the Ads tag attach the hashed lead
    // details set via gtag('set', 'user_data', …) below (Enhanced Conversions).
    gtag('config', GOOGLE_ADS_ID, { allow_enhanced_conversions: true });

    // Enhanced Conversions expects phone numbers in E.164 (+972…) format.
    // Accepts local Israeli input like "050-1234567" or "03 1234567".
    function phoneToE164(phone) {
        var digits = String(phone || '').replace(/\D/g, '');
        if (!digits) return '';
        if (digits.indexOf('972') === 0) return '+' + digits;
        if (digits.charAt(0) === '0') return '+972' + digits.slice(1);
        return '+' + digits;
    }

    // --- Google Ads conversion ---
    // Call window.iteamTrackLeadConversion({ email, phone }) when a lead
    // completes (e.g. the contact form is submitted successfully). The
    // conversion label lives here next to the tag IDs; it honors Consent Mode
    // just like the tags above.
    var ADS_LEAD_CONVERSION_LABEL = 'AW-715641717/ArPTCKj1-OQZEPWmn9UC';
    window.iteamTrackLeadConversion = function (lead) {
        // Enhanced Conversions: hand the Google tag the lead's email/phone as
        // "user-provided data". gtag normalizes and SHA-256-hashes the values
        // in the browser before anything is sent, and Consent Mode's
        // ad_user_data signal gates whether they are sent at all. Must be set
        // BEFORE the conversion event fires on this page.
        lead = lead || {};
        var userData = {};
        if (lead.email) { userData.email = String(lead.email).trim().toLowerCase(); }
        var e164 = phoneToE164(lead.phone);
        if (e164) { userData.phone_number = e164; }
        if (userData.email || userData.phone_number) {
            gtag('set', 'user_data', userData);
        }

        // Google Ads: count the submission as a lead conversion.
        gtag('event', 'conversion', { send_to: ADS_LEAD_CONVERSION_LABEL });
        // Google Analytics 4: log a standard lead event so the same submission
        // shows up in GA4 (Reports → Engagement → Events, name: generate_lead).
        // Scope it explicitly to GA4 so it is not routed to the Ads destination
        // alongside the dedicated conversion event above.
        gtag('event', 'generate_lead', { send_to: GA_MEASUREMENT_ID });
        // Meta: one event id shared by the browser pixel and the server report
        // below, so Meta counts the lead once even when both arrive.
        var metaEventId = 'lead-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
        // Meta Pixel: count the submission as a Lead only while Meta consent is
        // active. Using the consent-aware wrapper prevents a pre-consent event
        // from sitting in fbq's queue and being replayed after a later opt-in.
        if (window.iteamMetaPixel && typeof window.iteamMetaPixel.track === 'function') {
            window.iteamMetaPixel.track('Lead', {}, { eventID: metaEventId });
        }
        // Meta Conversions API (server side, /api/meta-lead): visitors from a
        // Meta ad often never answer the cookie banner, so the pixel above
        // misses their lead. For ad visitors only (fbclid in the URL), tell our
        // own server, which reports "a lead came from this ad click" to Meta.
        // No cookies; no name/email/phone — only the ad's click id and the
        // browser type. See api/src/meta-capi.js and the privacy policy.
        sendMetaServerLead(metaEventId);
    };

    // --- Contact clicks on the paid landing pages (lp/) ---
    // Many ad visitors call or open WhatsApp instead of filling in the form,
    // and those leads were invisible. Each click on a tel: or wa.me link is
    // logged as a GA4 custom event "contact_click" (method: phone|whatsapp;
    // GA4 has no recommended event for this) and as the Meta standard event
    // "Contact". No personal data is sent; both honor consent exactly like
    // the lead events above (Consent Mode for Google, the consent-aware
    // wrapper for Meta).
    window.iteamTrackContact = function (method) {
        gtag('event', 'contact_click', { method: method, send_to: GA_MEASUREMENT_ID });
        if (window.iteamMetaPixel && typeof window.iteamMetaPixel.track === 'function') {
            window.iteamMetaPixel.track('Contact');
        }
    };
    document.addEventListener('click', function (e) {
        if (!document.body || !document.body.classList.contains('lp-page')) return;
        var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!a) return;
        var href = a.getAttribute('href') || '';
        if (href.indexOf('tel:') === 0) window.iteamTrackContact('phone');
        else if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) window.iteamTrackContact('whatsapp');
    }, true);

    var PAGE_LOADED_AT = Date.now(); // ≈ when the visitor landed from the ad
    function sendMetaServerLead(eventId) {
        try {
            var fbclid = new URLSearchParams(window.location.search).get('fbclid');
            if (!fbclid || !window.fetch) return;
            fetch('/api/meta-lead', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fbclid: fbclid,
                    eventId: eventId,
                    url: window.location.href,
                    clickTime: PAGE_LOADED_AT
                }),
                keepalive: true
            }).catch(function () {});
        } catch (e) {}
    }

    // --- Load the cookie-consent banner UI ---
    var ccScript = document.createElement('script');
    ccScript.async = true;
    ccScript.src = '/cookie-consent.js';
    document.head.appendChild(ccScript);

    // --- Load the Meta (Facebook) Pixel — consent-gated, like the tags above.
    // It self-gates on the same 'iteam-cookie-consent' choice, so it sends
    // nothing to Facebook until the visitor accepts in the banner. ---
    var fbScript = document.createElement('script');
    fbScript.async = true;
    fbScript.src = '/meta-pixel.js';
    document.head.appendChild(fbScript);
})();
