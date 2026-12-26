#!/usr/bin/env node
"use strict";
// The hosted arcade as an installable app: manifests, icons, offline play, updates,
// the Save to phone buttons, and the Cabinet button that must not cover the score.
// Serves the repo over https under the real host name (needs openssl).
const https = require("https"), fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert"), { execFileSync } = require("child_process");
let pw; for (const p of [process.env.PLAYWRIGHT_CORE, "playwright-core", "/usr/lib/node_modules/@playwright/cli/node_modules/playwright-core"]) { try { if (p) { pw = require(p); break; } } catch (_) {} }
if (!pw) { console.error("playwright-core not found; set PLAYWRIGHT_CORE"); process.exit(2); }
const HOST = "arcade.cgranier.com", GAME = "/games/silicon-raid-3d/", TYPES = { html: "text/html", js: "text/javascript", svg: "image/svg+xml", png: "image/png", webmanifest: "application/manifest+json" };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "arcade-app-")), errors = []; let stamp = "";
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", tmp + "/k.pem", "-out", tmp + "/c.pem", "-days", "2", "-subj", "/CN=" + HOST], { stdio: "ignore" });
  const spki = require("crypto").createHash("sha256").update(new (require("crypto").X509Certificate)(fs.readFileSync(tmp + "/c.pem")).publicKey.export({ type: "spki", format: "der" })).digest("base64");
  const srv = https.createServer({ key: fs.readFileSync(tmp + "/k.pem"), cert: fs.readFileSync(tmp + "/c.pem") }, (q, r) => { let u = path.normalize(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html"; fs.readFile(path.join(__dirname, u), (e, d) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[u.split(".").pop()] || "text/plain", "cache-control": "no-store" }); r.end(e ? "" : u.endsWith(".html") ? d + stamp : d); }); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const base = `https://${HOST}:${srv.address().port}`;
  const open = (dir, extra) => pw.chromium.launchPersistentContext(tmp + dir, Object.assign({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium", viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, args: ["--headless=new", "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--ignore-certificate-errors-spki-list=" + spki, `--host-resolver-rules=MAP ${HOST} 127.0.0.1`] }, extra));
  const c = await open("/a"), cached = (p) => p.evaluate(async () => (await (await caches.open("omarchy-arcade-v1")).keys()).map((r) => new URL(r.url).pathname).sort());
  const watch = (p) => p.on("pageerror", (e) => errors.push(String(e)));
  const until = async (f, what) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error("timed out: " + what); };
  try {
    for (const [url, name] of [[GAME, "Silicon Raid 3D"], ["/", "Omarchy Arcade"]]) {
      const p = await c.newPage(); watch(p); await p.goto(base + url); await until(() => p.evaluate(() => !!window.WebApp && !!document.querySelector("link[rel=manifest]")), "webapp.js"); const cdp = await c.newCDPSession(p);
      const m = await cdp.send("Page.getAppManifest"), j = JSON.parse(m.data); assert.deepEqual(m.errors, []); assert.equal(j.name, name); assert.equal(j.display, "fullscreen"); assert.equal(await p.evaluate(() => document.querySelectorAll("meta[name=theme-color]").length), 1); const bad = (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors; assert.equal(JSON.stringify(bad), "[]", name + " installable");
      for (const i of [...j.icons.map((q) => [q.src, +q.sizes.split("x")[0], m.url]), [await p.evaluate(() => document.querySelector("link[rel=apple-touch-icon]").href), 180]]) { const w = await p.evaluate(async (u) => { const im = new Image(); im.src = u; await im.decode(); return [im.naturalWidth, im.naturalHeight]; }, new URL(i[0], i[2]).href); assert.deepEqual(w, [i[1], i[1]], i[0]); }
      if (url === GAME) await until(async () => { const k = await cached(p); return k.includes(GAME) && k.includes("/shared/three.min.js"); }, "game saved on the first visit"); console.log("ok  installable: " + name); await p.close();
    }
    { // on a computer the game runs inside the arcade, whose Cabinet button steps aside while playing
      const k = await open("/d", { viewport: { width: 1000, height: 640 }, isMobile: false, hasTouch: false }), p = await k.newPage(); watch(p);
      try { await p.goto(base + "/"); await p.locator(".card", { hasText: "Silicon Raid 3D" }).first().click(); let f; await until(() => (f = p.frames().find((q) => q !== p.mainFrame() && q.url().includes(GAME))), "game frame"); await f.waitForSelector("#menu.show", { timeout: 30000 }); const pill = p.locator("#backBtn");
        assert(await pill.isVisible(), "shown over the menu"); await f.locator("#btnPlay").click(); await until(async () => !(await pill.isVisible()), "hidden while playing"); await until(() => f.evaluate(() => document.body.dataset.mode === "play"), "unfold"); await p.keyboard.press("Escape"); await until(() => pill.isVisible(), "back when paused");
        await f.locator("#btnResume").click(); await until(async () => !(await pill.isVisible()), "hidden again"); await p.keyboard.press("Escape"); await f.locator("#btnLeave").click(); await until(() => p.locator("#hub").isVisible(), "Leave returns to the arcade"); console.log("ok  Cabinet button"); } finally { await k.close(); }
    }
    { // on a phone it opens as its own page, so it can be saved by itself, and Leave comes back
      const p = await c.newPage(); watch(p); await p.goto(base + "/"); const go = () => p.locator(".card", { hasText: "Silicon Raid 3D" }).first().tap(); await go(); await p.waitForURL((u) => u.pathname === GAME); await p.waitForSelector("#menu.show", { timeout: 30000 }); await until(() => p.locator("#btnSave").isVisible(), "Save to phone in the game");
      const m = JSON.parse((await (await c.newCDPSession(p)).send("Page.getAppManifest")).data); assert.equal(m.name, "Silicon Raid 3D"); const full = () => p.evaluate(() => !!document.fullscreenElement), paused = () => p.locator("#pause.show").isVisible();
      await p.locator("#btnPlay").tap(); await until(full, "Play goes full screen"); await p.evaluate(() => document.exitFullscreen()); await until(paused, "leaving full screen pauses"); await p.locator("#btnResume").tap(); await until(full, "Resume goes back to it"); assert(!(await paused())); await until(() => p.locator("#tPause").isVisible(), "3D"); await p.locator("#tPause").tap(); await p.locator("#btnLeave").tap(); await p.waitForURL((u) => u.pathname === "/"); assert(await p.locator("#hub").isVisible()); await go(); await p.waitForURL((u) => u.pathname === GAME); await p.goBack(); assert(await p.locator("#hub").isVisible(), "back button"); console.log("ok  own page on a phone"); await p.close();
    }
    { // iPhones have no install prompt, so the button explains
      const i = await open("/b", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1", viewport: { width: 375, height: 667 } }), p = await i.newPage(); watch(p); await p.addInitScript(() => addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); e.stopImmediatePropagation(); }));
      try { await p.goto(base + GAME); await p.waitForSelector("#menu.show #btnSave:visible", { timeout: 30000 }); await p.waitForTimeout(700); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/ios1.jpg", type: "jpeg" }); await p.locator("#btnSave").tap(); assert(/Add to Home Screen/.test(await p.locator("#btnSave").textContent())); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/ios2.jpg", type: "jpeg" });
        await p.goto(base + "/"); await p.locator("#saveBtn").tap(); await p.locator(".unlock-toast.show", { hasText: "Add to Home Screen" }).waitFor({ timeout: 5000 }); await p.waitForTimeout(400); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + "/ios3.jpg", type: "jpeg" }); console.log("ok  iPhone instructions"); } finally { await i.close(); }
    }
    { // a new release replaces the saved copy at once, then everything goes offline
      const p = await c.newPage(); watch(p); stamp = "<i id=v2></i>"; await p.goto(base + GAME); assert.equal(await p.locator("#v2").count(), 1, "network first"); await p.goto(base + "/"); await until(async () => (await cached(p)).includes("/"), "arcade saved"); await new Promise((r) => setTimeout(r, 500)); srv.closeAllConnections(); await new Promise((ok) => srv.close(ok));
      await p.goto(base + GAME + "?cabinet=0"); await p.waitForSelector("#menu.show", { timeout: 30000 }); assert.equal(await p.locator("#v2").count(), 1, "the newest copy is the one kept"); await p.locator("#btnPlay").tap(); await until(() => p.evaluate(() => document.body.dataset.mode === "play"), "plays offline"); await p.goto(base + "/"); assert(await p.locator(".card").count() > 10, "arcade offline"); console.log("ok  offline and updates"); await p.close();
    }
    assert.deepEqual(errors, []); console.log("ALL PASSED");
  } finally { await c.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
