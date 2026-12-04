// 90's Bwoy Clothing · product data (shared by the shop and the owner page)
//
// PREVIEW mode (no Firebase config): sample products; the owner page saves
// changes in this browser's localStorage only, so a visitor never sees them.
// LIVE mode: products live in Firestore `products/{id}`. Anyone can read a
// product that isn't hidden; only logins listed in `admins/{uid}` can write.
// The rules that enforce this are in ../backend/firestore.rules.

import { FIREBASE_CONFIG, CLOUDINARY, LIVE, USE_EMULATOR, CATEGORIES, SHOP, CONDITIONS, MAX_PHOTOS } from "./config.js";
import { SAMPLE_PRODUCTS } from "./sample-products.js";

export { LIVE, CATEGORIES, SHOP, CONDITIONS, MAX_PHOTOS };

/* ---------- Helpers ---------- */
export const money = (n) => `${SHOP.currency} ${Number(n).toLocaleString("en-GH", { maximumFractionDigits: 2 })}`;
const inStock = (p) => p.options.filter((o) => !o.soldOut);
/** Sold out = marked sold out, or every size sold out. */
export const isSoldOut = (p) => Boolean(p.soldOut) || inStock(p).length === 0;
export const fromPrice = (p) => Math.min(...(inStock(p).length ? inStock(p) : p.options).map((o) => Number(o.price)));
export const samePrice = (p) => new Set(p.options.map((o) => Number(o.price))).size === 1;
export const cover = (p) => (p.photos && p.photos[0]) || "";
export const categoryLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label ?? "Other";
export const isNew = (p) => Date.now() - (p.createdAt || 0) < 14 * 864e5;
const byNewest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);

/** Tidy a product before saving. Throws Error with a friendly message. */
export function cleanProduct(p) {
  const name = String(p.name || "").trim();
  if (!name) throw new Error("Please give the item a name.");
  if (name.length > 80) throw new Error("Keep the name under 80 letters.");
  if (!CATEGORIES.some((c) => c.id === p.category)) throw new Error("Please pick a category.");
  const photos = (p.photos || []).filter(Boolean).slice(0, MAX_PHOTOS);
  if (!photos.length) throw new Error("Please add at least one photo.");
  const options = (p.options || [])
    .map((o) => ({ label: String(o.label || "").trim().slice(0, 20), price: Math.round(Number(o.price) * 100) / 100, soldOut: Boolean(o.soldOut) }))
    .filter((o) => o.label || o.price);
  if (!options.length) throw new Error("Add at least one size with a price.");
  if (options.some((o) => !o.label)) throw new Error("Each price needs a size, e.g. M or 42. One size? Write \"One size\".");
  if (options.some((o) => !(o.price > 0) || o.price > 100000)) throw new Error("Each size needs a price above 0.");
  if (options.length > 12) throw new Error("Up to 12 sizes per item.");
  const choices = [...new Set((p.choices || []).map((c) => String(c).trim().slice(0, 30)).filter(Boolean))].slice(0, 12);
  return {
    name,
    category: p.category,
    description: String(p.description || "").trim().slice(0, 600),
    condition: CONDITIONS.includes(p.condition) ? p.condition : "",
    options,
    choiceTitle: choices.length ? String(p.choiceTitle || "Colour").trim().slice(0, 20) || "Colour" : "",
    choices,
    photos,
    soldOut: Boolean(p.soldOut),
    preorder: Boolean(p.preorder),
    hidden: Boolean(p.hidden),
    createdAt: Number(p.createdAt) || Date.now(),
  };
}

/* ---------- Preview store (localStorage) ---------- */
const KEY = "deens-preview-v2"; // v2: new categories (Deen, 19 Nov)
function readPreview() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(saved)) return saved;
  } catch {}
  return structuredClone(SAMPLE_PRODUCTS);
}
function writePreview(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    throw new Error("This phone's storage is full. Try a smaller photo or reset the preview.");
  }
}
export function resetPreview() {
  try { localStorage.removeItem(KEY); } catch {}
}

/* ---------- Firebase (loaded only when configured) ---------- */
const V = "10.12.2";
let fbPromise, authPromise;
function firebase() {
  fbPromise ??= (async () => {
    const [{ initializeApp }, fs] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
    ]);
    const app = initializeApp(FIREBASE_CONFIG);
    const db = fs.getFirestore(app);
    if (USE_EMULATOR) fs.connectFirestoreEmulator(db, "127.0.0.1", 8080);
    return { app, fs, db };
  })();
  fbPromise.catch(() => (fbPromise = null));
  return fbPromise;
}
function firebaseAuth() {
  authPromise ??= (async () => {
    const [{ app, fs, db }, au] = await Promise.all([
      firebase(),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    ]);
    const auth = au.getAuth(app);
    if (USE_EMULATOR) au.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    return { fs, db, au, auth };
  })();
  authPromise.catch(() => (authPromise = null));
  return authPromise;
}

/* ---------- Products ---------- */
/** Shop: visible products. Owner page: pass { all: true } to include hidden ones. */
export async function getProducts({ all = false } = {}) {
  if (!LIVE) return readPreview().filter((p) => all || !p.hidden).sort(byNewest);
  const { fs, db } = all ? await firebaseAuth() : await firebase();
  const col = fs.collection(db, "products");
  const snap = await fs.getDocs(all ? col : fs.query(col, fs.where("hidden", "==", false)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(byNewest);
}

/** Create (no id) or update (with id). Returns the saved product. */
export async function saveProduct(p) {
  const data = cleanProduct(p);
  if (!LIVE) {
    const list = readPreview();
    const id = p.id || `p-${Date.now().toString(36)}`;
    const i = list.findIndex((x) => x.id === id);
    const saved = { ...data, id };
    if (i >= 0) list[i] = saved; else list.push(saved);
    writePreview(list);
    return saved;
  }
  const { fs, db } = await firebaseAuth();
  const ref = p.id ? fs.doc(db, "products", p.id) : fs.doc(fs.collection(db, "products"));
  await fs.setDoc(ref, { ...data, updatedAt: fs.serverTimestamp() });
  return { ...data, id: ref.id };
}

/** Quick switches from the product list (sold out / hidden). */
export async function setFlags(product, flags) {
  return saveProduct({ ...product, ...flags });
}

export async function deleteProduct(id) {
  if (!LIVE) return writePreview(readPreview().filter((p) => p.id !== id));
  const { fs, db } = await firebaseAuth();
  await fs.deleteDoc(fs.doc(db, "products", id));
}

/* ---------- Orders ----------
   Every order sent from the bag is also saved here, so the owner has a list even when the
   WhatsApp chat is gone. Anyone can CREATE an order (status "new"); only admins can
   read, move it along (status, deposit paid) or delete it. Rules: ../backend/firestore.rules.
   PREVIEW: orders are kept in this browser only (so the owner page on the same phone shows them). */
export const ORDER_STATUSES = [
  { id: "new", label: "New" },
  { id: "confirmed", label: "Confirmed" },
  { id: "paid", label: "Paid" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
];
const OKEY = "deens-orders-v1";
function readOrders() {
  try { const s = JSON.parse(localStorage.getItem(OKEY)); if (Array.isArray(s)) return s; } catch {}
  return [];
}
function writeOrders(list) {
  try { localStorage.setItem(OKEY, JSON.stringify(list.slice(0, 200))); } catch {}
}

/** Short code shown in the chat message and on the owner page, e.g. "7KQ2PX" (no 0/O/1/I). */
export function newOrderRef() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...crypto.getRandomValues(new Uint8Array(6))].map((x) => abc[x % abc.length]).join("");
}

export function cleanOrder(o) {
  const t = (v, max) => String(v ?? "").trim().slice(0, max);
  const items = (o.items || []).slice(0, 30).map((l) => ({
    id: t(l.id, 60), name: t(l.name, 80), option: t(l.option, 20), choice: t(l.choice, 30),
    qty: Math.max(1, Math.min(99, Math.round(Number(l.qty) || 1))),
    price: Math.max(0, Math.round(Number(l.price) * 100) / 100), pre: Boolean(l.pre),
  }));
  if (!items.length) throw new Error("The bag is empty.");
  return {
    items,
    total: Math.round(items.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100,
    name: t(o.name, 60) || "Customer",
    how: o.how === "Pick up" ? "Pick up" : "Delivery",
    area: t(o.area, 120),
    note: t(o.note, 300),
    via: o.via === "whatsapp" ? "whatsapp" : "snapchat",
    status: "new",
    depositPaid: false,
  };
}

/** Save a new order under its code. Never blocks the customer: callers ignore failures. */
export async function saveOrder(ref, o) {
  const data = cleanOrder(o);
  if (!LIVE) { const list = readOrders(); list.unshift({ ...data, id: ref, createdAt: Date.now() }); writeOrders(list); return; }
  const { fs, db } = await firebase();
  await fs.setDoc(fs.doc(db, "orders", ref), { ...data, createdAt: fs.serverTimestamp() });
}

/** Owner page: newest first. */
export async function getOrders() {
  if (!LIVE) return readOrders();
  const { fs, db } = await firebaseAuth();
  const snap = await fs.getDocs(fs.query(fs.collection(db, "orders"), fs.orderBy("createdAt", "desc"), fs.limit(300)));
  return snap.docs.map((d) => { const x = d.data(); return { ...x, id: d.id, createdAt: x.createdAt?.toMillis?.() ?? Date.now() }; });
}

/** Owner page: change status and/or depositPaid. */
export async function updateOrder(id, changes) {
  const ok = {};
  if (ORDER_STATUSES.some((s) => s.id === changes.status)) ok.status = changes.status;
  if (typeof changes.depositPaid === "boolean") ok.depositPaid = changes.depositPaid;
  if (!LIVE) { const list = readOrders(); Object.assign(list.find((x) => x.id === id) || {}, ok); writeOrders(list); return; }
  const { fs, db } = await firebaseAuth();
  await fs.updateDoc(fs.doc(db, "orders", id), { ...ok, updatedAt: fs.serverTimestamp() });
}

export async function deleteOrder(id) {
  if (!LIVE) return writeOrders(readOrders().filter((x) => x.id !== id));
  const { fs, db } = await firebaseAuth();
  await fs.deleteDoc(fs.doc(db, "orders", id));
}

/* ---------- Photos ---------- */
/** Shrink a photo from the phone camera to a JPEG data URL. */
export function shrinkPhoto(file, maxSide = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That file isn't a photo we can read. Try a JPG or PNG.")); };
    img.src = url;
  });
}

/** Returns the URL to store on the product. */
export async function uploadPhoto(file) {
  const useCloud = LIVE && CLOUDINARY.cloudName && CLOUDINARY.uploadPreset;
  if (!useCloud) {
    // Stored inside the product: keep it small (preview uses localStorage; a Firestore doc
    // holds max 1MB and an item can have 4 photos).
    return shrinkPhoto(file, LIVE ? 720 : 560, LIVE ? 0.72 : 0.68);
  }
  const body = new FormData();
  body.append("file", await shrinkPhoto(file, 1400, 0.85));
  body.append("upload_preset", CLOUDINARY.uploadPreset);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/image/upload`, { method: "POST", body });
  if (!res.ok) throw new Error("The photo didn't upload. Check your internet and try again.");
  const { secure_url } = await res.json();
  // Ask Cloudinary for a phone-sized, auto-format copy.
  return secure_url.replace("/upload/", "/upload/f_auto,q_auto,w_900/");
}

/* ---------- Owner sign-in (live mode) ---------- */
export async function onOwner(cb) {
  if (!LIVE) return cb({ preview: true });
  const { fs, db, au, auth } = await firebaseAuth();
  au.onAuthStateChanged(auth, async (user) => {
    if (!user) return cb(null);
    let admin = false;
    try { admin = (await fs.getDoc(fs.doc(db, "admins", user.uid))).exists(); } catch {}
    cb({ user, admin });
  });
}
export async function signIn(email, password) {
  const { au, auth } = await firebaseAuth();
  try {
    await au.signInWithEmailAndPassword(auth, email.trim(), password);
  } catch (e) {
    const bad = ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"];
    throw new Error(bad.includes(e.code) ? "Wrong email or password." :
      e.code === "auth/too-many-requests" ? "Too many tries. Wait a few minutes and try again." :
      "Couldn't sign in. Check your internet and try again.");
  }
}
export async function signOut() {
  const { au, auth } = await firebaseAuth();
  await au.signOut(auth);
}

/** Start downloading the database code early. */
export function warmUp() { if (LIVE) firebase().catch(() => {}); }
