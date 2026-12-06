(() => {
  "use strict";
  const LANGUAGES = {en:"English",fr:"Français",de:"Deutsch",es:"Español",it:"Italiano",pt:"Português",nl:"Nederlands",pl:"Polski"};
  const SUPPORTED = Object.keys(LANGUAGES);
  const EUROPE = new Set(["AD","AL","AT","AX","BA","BE","BG","BY","CH","CY","CZ","DE","DK","EE","ES","FI","FO","FR","GB","GG","GI","GR","HR","HU","IE","IM","IS","IT","JE","LI","LT","LU","LV","MC","MD","ME","MK","MT","NL","NO","PL","PT","RO","RS","RU","SE","SI","SK","SM","TR","UA","VA","XK"]);
  const COUNTRY_LANGUAGE = {GB:"en",IE:"en",FR:"fr",DE:"de",AT:"de",ES:"es",IT:"it",PT:"pt",NL:"nl",PL:"pl"};
  const MULTILINGUAL_COUNTRIES = {BE:{allowed:["fr","nl"],fallback:"fr"},CH:{allowed:["de","fr","it"],fallback:"de"},LU:{allowed:["fr","de"],fallback:"fr"}};
  const loading = document.getElementById("app-loading");
  const site = document.getElementById("site");
  const config = window.SITE_CONFIG || {};
  const publicConfigUrl = "https://site-config-manager.wellness-stories.workers.dev/api/public-config";
  const publicConfigTimeoutMs = 4000;
  function browserLanguage(allowed=SUPPORTED){
    const prefs=Array.isArray(navigator.languages)&&navigator.languages.length?navigator.languages:[navigator.language||"en"];
    for(const p of prefs){const code=String(p).toLowerCase().split("-")[0];if(allowed.includes(code))return code;}return null;
  }
  function resolveLanguage(country){
    const code=String(country||"").toUpperCase();if(!EUROPE.has(code))return "en";
    if(MULTILINGUAL_COUNTRIES[code])return browserLanguage(MULTILINGUAL_COUNTRIES[code].allowed)||MULTILINGUAL_COUNTRIES[code].fallback;
    if(COUNTRY_LANGUAGE[code])return COUNTRY_LANGUAGE[code];return browserLanguage()||"en";
  }
  async function getVisitorCountry(){try{const r=await fetch("/api/geo",{headers:{Accept:"application/json"},cache:"no-store",credentials:"same-origin"});if(!r.ok)return "XX";const d=await r.json();return d&&d.country?String(d.country).toUpperCase():"XX";}catch(_){return "XX";}}
  function isLocalPreview(){return ["localhost","127.0.0.1","::1"].includes(location.hostname);}
  function currentLanguage(){if(isLocalPreview()){const q=new URLSearchParams(location.search).get("lang");return SUPPORTED.includes(q)?q:"en";}const first=location.pathname.split("/").filter(Boolean)[0]||"";return SUPPORTED.includes(first)?first:null;}
  function goToLanguage(lang){if(isLocalPreview()){const u=new URL(location.href);u.searchParams.set("lang",lang);location.assign(u.toString());return;}location.replace(`/${lang}/`);}
  async function loadSiteConfig() {
    const fallback = {
      brandName: config.brandName || "Le Journal",
      whatsappNumbers: []
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), publicConfigTimeoutMs);
    try {
      const response = await fetch(publicConfigUrl, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal
      });
      if (!response.ok) return fallback;
      const data = await response.json();
      const brandName = typeof data?.brandName === "string" ? data.brandName.trim() : "";
      const configured = Array.isArray(data?.whatsappNumbers) ? data.whatsappNumbers : [];
      const whatsappNumbers = [...new Set(configured
        .filter(value => typeof value === "string")
        .map(value => value.trim())
        .filter(value => /^\+?[\d\s().-]+$/.test(value))
        .map(value => value.replace(/\D/g, ""))
        .filter(value => /^[1-9]\d{7,14}$/.test(value)))];
      return { brandName: brandName || fallback.brandName, whatsappNumbers };
    } catch {
      return fallback;
    } finally {
      clearTimeout(timer);
    }
  }
  function applyTranslations(dict,lang,brand){
    document.documentElement.lang=lang;
    const pageTitle = dict.pageTitle || "A personal story | Sponsored content";
    document.title = `${pageTitle} | ${brand}`;
    const meta=document.querySelector('meta[name="description"]');if(meta&&dict.metaDescription)meta.content=dict.metaDescription;
    document.querySelectorAll("[data-i18n]").forEach(el=>{const key=el.getAttribute("data-i18n");if(Object.prototype.hasOwnProperty.call(dict,key))el.textContent=dict[key];});
    ["brand-name","breadcrumb-brand","footer-brand-name","footer-brand-copy","byline-brand"].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=id==="byline-brand"?`${brand} · Sponsored content`:brand;});
    const date=document.getElementById("updated-date");if(date){const locale=lang==="pt"?"pt-PT":lang;date.textContent=new Intl.DateTimeFormat(locale,{day:"numeric",month:"short",year:"numeric"}).format(new Date());}
    const year=document.getElementById("year");if(year)year.textContent=new Date().getFullYear();
  }
  function setupLanguageSelector(lang){const sel=document.getElementById("language-select");sel.innerHTML="";Object.entries(LANGUAGES).forEach(([code,label])=>{const o=document.createElement("option");o.value=code;o.textContent=label;o.selected=code===lang;sel.appendChild(o);});sel.addEventListener("change",()=>{if(SUPPORTED.includes(sel.value))goToLanguage(sel.value);});}
  function setupWhatsApp(dict, numbers) {
    const message = encodeURIComponent(dict.whatsappMessage || "Hello");
    const chatUrl = number => `https://wa.me/${number}?text=${message}`;
    let lastSelectedNumber;
    function selectNumber() {
      const candidates = numbers.length > 1
        ? numbers.filter(number => number !== lastSelectedNumber)
        : numbers;
      lastSelectedNumber = candidates[Math.floor(Math.random() * candidates.length)];
      return lastSelectedNumber;
    }

    document.querySelectorAll(".whatsapp-link").forEach(link => {
      if (!numbers.length) {
        link.href = "#contact";
        link.setAttribute("aria-disabled", "true");
        link.classList.add("whatsapp-unconfigured");
        link.addEventListener("click", event => {
          event.preventDefault();
          window.alert(dict.whatsappSetupHint || "WhatsApp contact is temporarily unavailable.");
        });
        return;
      }

      link.href = chatUrl(numbers[0]);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.removeAttribute("aria-disabled");
      link.classList.remove("whatsapp-unconfigured");

      const chooseNumber = () => {
        link.href = chatUrl(selectNumber());
      };
      link.addEventListener("click", chooseNumber);
      link.addEventListener("auxclick", event => {
        if (event.button === 1) chooseNumber();
      });
    });
  }
  async function loadLanguage(lang){const r=await fetch(`/locales/${lang}.json`,{cache:"no-cache"});if(!r.ok)throw new Error(`Could not load locale: ${lang}`);return r.json();}

  function setupCommentActions(lang){
    document.querySelectorAll('.comment-like').forEach(button=>{
      button.addEventListener('click',()=>{
        const countEl=button.querySelector('.like-count');
        if(!countEl)return;
        const wasLiked=button.getAttribute('aria-pressed')==='true';
        const count=parseInt(String(countEl.textContent).replace(/\D/g,''),10)||0;
        const next=wasLiked?Math.max(0,count-1):count+1;
        countEl.textContent=new Intl.NumberFormat(lang).format(next);
        button.setAttribute('aria-pressed',String(!wasLiked));
        button.classList.toggle('is-liked',!wasLiked);
      });
    });
  }

  async function init() {
    const lang = currentLanguage();
    if (!lang) {
      const country = await getVisitorCountry();
      goToLanguage(resolveLanguage(country));
      return;
    }

    try {
      const [dict, siteConfig] = await Promise.all([loadLanguage(lang), loadSiteConfig()]);
      applyTranslations(dict, lang, siteConfig.brandName);
      setupLanguageSelector(lang);
      setupWhatsApp(dict, siteConfig.whatsappNumbers);
      setupCommentActions(lang);
      site.hidden = false;
      loading.hidden = true;
    } catch (err) {
      console.error(err);
      if (lang !== "en") {
        goToLanguage("en");
        return;
      }
      loading.textContent = "The page could not be loaded. Please refresh and try again.";
    }
  }
  init();
})();
