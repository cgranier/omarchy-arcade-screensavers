// Makes a hosted page installable as an app and playable offline. Loaded only
// over https; local Omarchy installs never request it. The page names itself:
// <script src="webapp.js" data-manifest data-icon data-title data-color data-keep>
(() => {
  const me = document.currentScript, d = me.dataset, root = new URL("./", me.src), add = (tag, a) => { const e = document.createElement(tag); Object.assign(e, a); document.head.appendChild(e); };
  add("link", { rel: "manifest", href: d.manifest }); add("link", { rel: "apple-touch-icon", href: d.icon });
  for (const [name, content] of [["theme-color", d.color], ["apple-mobile-web-app-capable", "yes"], ["apple-mobile-web-app-title", d.title], ["apple-mobile-web-app-status-bar-style", d.bar || "black"]]) add("meta", { name, content });
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || ["standalone", "fullscreen", "minimal-ui"].some((m) => matchMedia(`(display-mode:${m})`).matches);
  let ask = null; const tell = () => dispatchEvent(new Event("webapp:change"));
  window.WebApp = {
    standalone, get offer() { return !standalone && matchMedia("(pointer:coarse)").matches && !!(ask || ios); },
    // Android asks for you; iPhones only install from the Share menu
    install() { if (!ask) return "Tap Share, then\nAdd to Home Screen"; const a = ask; ask = null; a.prompt(); a.userChoice.finally(tell); return ""; },
  };
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask = e; tell(); }); addEventListener("appinstalled", () => { ask = null; tell(); });
  // The first visit loads before the worker is in charge, so the page saves itself
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(new URL("sw.js", root)).then(() => navigator.serviceWorker.ready).then(() => caches.open("omarchy-arcade-v1")).then((c) => c.addAll([location.origin + location.pathname.replace(/index\.html$/, ""), ...(d.keep || "").split(" ").filter(Boolean).map((k) => new URL(k, location.href).href)])).catch(() => {});
  tell();
})();
