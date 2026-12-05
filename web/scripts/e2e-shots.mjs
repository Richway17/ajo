// Drives the real app in headless Chrome with brand-new wallets that hold 0 SOL the whole time.
// 1) create a circle with practice members, pay, practice members pay, pot auto-releases
// 2) invite link: a fresh wallet claims a named open seat
// 3) pay-your-share link in the browser, plus the Solana Action (Blink) endpoint signed and sent from Node
// Usage: node scripts/e2e-shots.mjs <base-url> <out-dir>
import puppeteer from "puppeteer-core";
import { Connection, Keypair, Transaction } from "@solana/web3.js";
import fs from "node:fs";

const [base = "http://localhost:3100", out = "../screenshots"] = process.argv.slice(2);
const rpc = new Connection(process.env.RPC || "https://api.devnet.solana.com", "confirmed");
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
const DESK = { width: 1440, height: 1000, deviceScaleFactor: 1 };
const MOB = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function session(kp, viewport = DESK) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.setViewport(viewport);
  await page.evaluateOnNewDocument((s) => localStorage.setItem("ajo-e2e-secret", s), JSON.stringify(Array.from(kp.secretKey)));
  const h = {
    page,
    click: async (txt) => {
      await page.bringToFront();
      const ok = await page.evaluate((t) => {
        const els = [...document.querySelectorAll("button,a")].filter((b) => b.textContent.trim().startsWith(t) && !b.disabled);
        const el = els.find((b) => b.offsetParent !== null) || els[0];
        if (el) { el.click(); return true; } return false;
      }, txt);
      if (!ok) throw new Error("no button: " + txt);
    },
    wait: (txt, timeout = 60000) => page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), { timeout, polling: 500 }, txt),
    shot: async (name, full = true) => { await sleep(1500); await page.screenshot({ path: `${out}/${name}.png`, fullPage: full }); console.log("shot", name); },
    connect: async () => {
      await sleep(1500);
      const label = await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /^Connect/.test(b.textContent.trim()))?.textContent.trim());
      if (label) {
        await h.click(label);
        await page.waitForSelector(".wallet-adapter-modal-list button");
        await page.evaluate(() => [...document.querySelectorAll(".wallet-adapter-modal-list button")].find((b) => b.textContent.includes("Test wallet")).click());
        await sleep(800);
      }
    },
    faucet: async () => { await h.wait("Get 500 test USDC", 30000); await h.click("Get 500 test USDC"); await h.wait("500 test USDC is in your wallet", 90000); },
  };
  return h;
}
async function fill(page, sel, text) {
  await page.focus(sel);
  await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control");
  await page.keyboard.press("Backspace");
  await page.type(sel, text);
}
const sol = async (kp) => (await rpc.getBalance(kp.publicKey)) / 1e9;

const ada = Keypair.generate(), bola = Keypair.generate();
const A = await session(ada);
await A.page.goto(base, { waitUntil: "networkidle0" });
await A.wait("Live naira");
await A.shot("1-home-hero", false);

// ---- 1) practice circle ----
await A.page.goto(base + "/new", { waitUntil: "networkidle0" });
await A.connect();
await A.page.type('input[placeholder="e.g. Yaba Office Ajo"]', "Oshodi Traders Ajo");
await fill(A.page, "input.num", "20");
await A.page.type('input[placeholder="Your name"]', "Ridwan");
await A.shot("2-create");
await A.click("Create circle");
await A.page.waitForFunction(() => location.pathname.startsWith("/c/"), { timeout: 90000, polling: 500 });
await A.wait("Circle created", 30000);
await A.wait("Round 1 of 3", 90000);
await A.faucet();
await A.wait("Pay my"); await A.click("Pay my");
await A.wait("Your share is in the vault", 90000);
await A.page.waitForFunction(() => /Ask practice members to pay|Round 2 of 3/.test(document.body.innerText), { timeout: 30000 });
await A.shot("3-circle-round-open");
const ask = await A.page.evaluate(() => [...document.querySelectorAll("button")].some((b) => (b.textContent || "").includes("Ask practice members to pay") && !b.disabled));
if (ask) await A.click("Ask practice members to pay");
await A.wait("Round 2 of 3", 120000);
await A.shot("4-circle-after-payout");
console.log("practice flow ok; Ada SOL =", await sol(ada));

// mobile view of the same circle (sticky action bar)
const circle1 = A.page.url().split("?")[0];
const M = await session(ada, MOB);
await M.page.goto(circle1, { waitUntil: "networkidle0" });
await M.connect();
await M.wait("Round 2 of 3", 30000);
await M.shot("5-mobile-circle", false);
await M.page.close();

// ---- 2) invite link, fresh wallet, open named seat ----
await A.page.goto(base + "/new", { waitUntil: "networkidle0" });
await A.page.type('input[placeholder="e.g. Yaba Office Ajo"]', "Ikeja Aunties Esusu");
await fill(A.page, "input.num", "50");
await A.page.click('input[type="checkbox"]');
await A.page.type('input[placeholder="Your name"]', "Ridwan");
await A.page.type('input[placeholder^="Open seat"]', "Aunty Bola");
await A.click("Create circle");
await A.page.waitForFunction(() => location.pathname.startsWith("/c/"), { timeout: 90000, polling: 500 });
await A.wait("Copy invite link", 30000);
const circle2 = A.page.url().split("?")[0];
const id2 = circle2.split("/c/")[1];
const B = await session(bola, MOB);
await B.page.goto(circle2 + "?invite=1", { waitUntil: "networkidle0" });
await B.connect();
await B.wait("Claim seat 2", 30000);
await B.shot("6-invite-mobile", false);
await B.click("Claim seat 2");
await B.wait("You took seat 2", 90000);
console.log("invite join ok; Bola SOL =", await sol(bola));
await A.page.bringToFront();
await A.page.reload({ waitUntil: "networkidle0" });
await A.wait("Fill seats with practice members");
await A.click("Fill seats with practice members");
await A.wait("Round 1 of 3", 90000);

// ---- 3) pay link: browser + Blink ----
await B.page.goto(base + "/pay/" + id2, { waitUntil: "networkidle0" });
await B.connect();
await B.faucet();
await B.wait("Pay ₦", 30000);
await B.shot("7-pay-link-mobile", false);
await B.click("Pay ₦");
await B.wait("You've paid for round 1", 90000);
console.log("pay link ok; Bola SOL =", await sol(bola));

const meta = await fetch(`${base}/api/actions/pay/${id2}`).then((r) => r.json());
console.log("action GET:", meta.title, "|", meta.label);
// Ada pays through the Action endpoint, exactly as a Blink client would.
await A.page.goto(circle2, { waitUntil: "networkidle0" });
await A.faucet().catch(() => {}); // she may still hold USDC from circle 1
const post = await fetch(`${base}/api/actions/pay/${id2}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: ada.publicKey.toBase58() }) }).then((r) => r.json());
if (!post.transaction) throw new Error("action POST failed: " + JSON.stringify(post));
const tx = Transaction.from(Buffer.from(post.transaction, "base64"));
tx.partialSign(ada);
const sig = await rpc.sendRawTransaction(tx.serialize());
await rpc.confirmTransaction(sig, "confirmed");
console.log("blink tx", sig, "fee payer", tx.feePayer.toBase58());

const og = await fetch(`${base}/pay/${id2}/opengraph-image`);
fs.writeFileSync(`${out}/8-pay-link-og.png`, Buffer.from(await og.arrayBuffer()));
console.log("og", og.status, og.headers.get("content-type"));
await A.page.reload({ waitUntil: "networkidle0" });
await A.page.waitForFunction(() => /2\/3|3\/3|Round 2/.test(document.body.innerText), { timeout: 30000 });
await A.page.goto(base, { waitUntil: "networkidle0" });
await A.wait("Your circles", 30000);
await A.shot("9-home-full");
console.log("FINAL SOL  Ada", await sol(ada), " Bola", await sol(bola));
await browser.close();
