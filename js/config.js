// 90's Bwoy Clothing (Deen) · shop settings
// ------------------------------------------------------------------
// 1) FIREBASE: paste the web-app config from the Firebase console.
//    While apiKey is empty the shop runs in PREVIEW MODE: sample products,
//    and owner-page changes are saved in that browser only.
//    Backend files (database rules, tests, setup steps) live in ../backend/.
// 2) CLOUDINARY (optional, recommended with 4 photos per item): free photo
//    hosting. Empty = photos are shrunk and stored inside the product.
// 3) SHOP: WhatsApp number for orders, area, socials.
// ------------------------------------------------------------------

export const FIREBASE_CONFIG = {
  // Project "90s-bwoy-clothing" (id bwoy-clothing-90s), on Salim's Google account. Set up 2026-11-19.
  apiKey: "AIzaSyAAiFs5zhPoW3knCAkXP2zVO3JlAGxf-zU",
  authDomain: "bwoy-clothing-90s.firebaseapp.com",
  projectId: "bwoy-clothing-90s",
  storageBucket: "bwoy-clothing-90s.firebasestorage.app",
  messagingSenderId: "492380466164",
  appId: "1:492380466164:web:7c160bc6a6e867ebe4a7a1",
};

export const CLOUDINARY = {
  cloudName: "rszr8xhk",  // Salim's Cloudinary (shared by clients; one folder each)
  uploadPreset: "deens-shop",  // UNSIGNED preset → folder "deens", public IDs auto-generated
};

export const SHOP = {
  name: "90's Bwoy Clothing",
  // Deen's WhatsApp (055 833 8483). Switched from Salim's demo number on 2026-11-30.
  whatsapp: "233558338483",
  currency: "GH₵",
  area: "Accra",
  snapchat: "https://www.snapchat.com/add/deen_salim23",
  tiktok: "",    // none yet (empty = hidden)
  instagram: "", // none yet (empty = hidden)
};

export const CATEGORIES = [
  { id: "tees", label: "Graphic tees" },
  { id: "jackets", label: "Jackets" },
  { id: "hoodies", label: "Hoodies" },
  { id: "jeans", label: "Baggy jeans" },
  { id: "shorts", label: "Shorts" },
  { id: "sneakers", label: "Sneakers" },
  { id: "caps", label: "Caps" },
  { id: "bags", label: "Bags" },
];

export const CONDITIONS = ["New with tags", "Like new", "Very good", "Good"];
export const MAX_PHOTOS = 4;

// ---- Testing only: http://localhost…/?emulator=1 talks to the local Firebase emulator ----
const params = new URLSearchParams(location.search);
export const USE_EMULATOR =
  params.has("emulator") && ["localhost", "127.0.0.1"].includes(location.hostname);
if (USE_EMULATOR) {
  Object.assign(FIREBASE_CONFIG, { apiKey: "demo-key", authDomain: "demo-deens.firebaseapp.com", projectId: "demo-deens", appId: "demo" });
}

export const LIVE = Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
