(() => {
  "use strict";
  const LANGUAGES = {en:"English",fr:"Français",de:"Deutsch",es:"Español",it:"Italiano",pt:"Português",nl:"Nederlands",pl:"Polski"};
  const SUPPORTED = Object.keys(LANGUAGES);
  const EUROPE = new Set(["AD","AL","AT","AX","BA","BE","BG","BY","CH","CY","CZ","DE","DK","EE","ES","FI","FO","FR","GB","GG","GI","GR","HR","HU","IE","IM","IS","IT","JE","LI","LT","LU","LV","MC","MD","ME","MK","MT","NL","NO","PL","PT","RO","RS","RU","SE","SI","SK","SM","TR","UA","VA","XK"]);
  const COUNTRY_LANGUAGE = {GB:"en",IE:"en",FR:"fr",DE:"de",AT:"de",ES:"es",IT:"it",PT:"pt",NL:"nl",PL:"pl"};
  const MULTILINGUAL_COUNTRIES = {BE:{allowed:["fr","nl"],fallback:"fr"},CH:{allowed:["de","fr","it"],fallback:"de"},LU:{allowed:["fr","de"],fallback:"fr"}};
  const loading = document.getElementById("app-loading");
  const site = document.getElementById("site");
  let config = window.SITE_CONFIG || {};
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
  function applyTranslations(dict,lang){
    document.documentElement.lang=lang;document.title=dict.pageTitle||"A personal story | Sponsored content";
    const meta=document.querySelector('meta[name="description"]');if(meta&&dict.metaDescription)meta.content=dict.metaDescription;
    document.querySelectorAll("[data-i18n]").forEach(el=>{const key=el.getAttribute("data-i18n");if(Object.prototype.hasOwnProperty.call(dict,key))el.textContent=dict[key];});
    const brand=String(config.brandName||"Your Brand Journal");
    ["brand-name","breadcrumb-brand","footer-brand-name","footer-brand-copy","byline-brand"].forEach(id=>{const el=document.getElementById(id);if(el)el.textContent=id==="byline-brand"?`${brand} · Sponsored content`:brand;});
    const date=document.getElementById("updated-date");if(date){const locale=lang==="pt"?"pt-PT":lang;date.textContent=new Intl.DateTimeFormat(locale,{day:"numeric",month:"short",year:"numeric"}).format(new Date());}
    const year=document.getElementById("year");if(year)year.textContent=new Date().getFullYear();
  }
  function setupLanguageSelector(lang){const sel=document.getElementById("language-select");sel.innerHTML="";Object.entries(LANGUAGES).forEach(([code,label])=>{const o=document.createElement("option");o.value=code;o.textContent=label;o.selected=code===lang;sel.appendChild(o);});sel.addEventListener("change",()=>{if(SUPPORTED.includes(sel.value))goToLanguage(sel.value);});}
  async function loadPublicConfig(){
    try{
      const response=await fetch("/api/public-config",{cache:"no-store",credentials:"same-origin"});
      if(!response.ok)return;
      const data=await response.json();
      if(Array.isArray(data.whatsappNumbers)){
        config={...config,whatsappNumbers:data.whatsappNumbers};
      }
    }catch(error){
      console.warn("Could not load live WhatsApp settings; using local fallback.",error);
    }
  }
  function setupWhatsApp(dict) {
    const configured = Array.isArray(config.whatsappNumbers)
      ? config.whatsappNumbers
      : [config.whatsappNumber];
    const numbers = [...new Set(configured
      .map(value => String(value ?? "").trim())
      .filter(value => /^\+?[\d\s().-]+$/.test(value))
      .map(value => value.replace(/\D/g, ""))
      .filter(value => /^[1-9]\d{7,14}$/.test(value)))];
    const message = encodeURIComponent(dict.whatsappMessage || "Hello");
    const chatUrl = number => `https://wa.me/${number}?text=${message}`;

    document.querySelectorAll(".whatsapp-link").forEach(link => {
      if (!numbers.length) {
        link.href = "#contact";
        link.setAttribute("aria-disabled", "true");
        link.classList.add("whatsapp-unconfigured");
        link.addEventListener("click", event => {
          event.preventDefault();
          window.alert(dict.whatsappSetupHint || "Add a WhatsApp number in config.js.");
        });
        return;
      }

      link.href = chatUrl(numbers[0]);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.removeAttribute("aria-disabled");
      link.classList.remove("whatsapp-unconfigured");

      const chooseNumber = () => {
        link.href = chatUrl(numbers[Math.floor(Math.random() * numbers.length)]);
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

  async function init(){let lang=currentLanguage();if(!lang&&!isLocalPreview()){const country=await getVisitorCountry();goToLanguage(resolveLanguage(country));return;}lang=lang||"en";try{const dict=await loadLanguage(lang);await loadPublicConfig();applyTranslations(dict,lang);setupLanguageSelector(lang);setupWhatsApp(dict);setupCommentActions(lang);site.hidden=false;loading.hidden=true;}catch(err){console.error(err);if(lang!=="en"){goToLanguage("en");return;}loading.textContent="The page could not be loaded. Please refresh and try again.";}}
  init();
})();
