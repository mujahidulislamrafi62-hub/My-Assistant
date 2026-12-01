# JS Golden Company — ওয়েবসাইট ও অ্যাডমিন প্যানেল সেটআপ

সাইটের সব লেখা, ছবি, যোগাযোগের তথ্য আর সেকশন অ্যাডমিন প্যানেল (`/admin/`) থেকে বদলানো যায়।
লেখাগুলো Firebase Firestore-এ, ছবি Firebase Storage-এ সেভ হয়, আর লগইন হয় Firebase Authentication দিয়ে।
ওয়েবসাইটের কোয়োট ফর্ম থেকে আসা অনুরোধগুলো অ্যাডমিনের **Quote requests** পাতায় দেখা যায়।

Firebase যুক্ত না করলে সাইট `content.js`-এর লেখা দিয়ে চলে, আর অ্যাডমিন "Demo mode"-এ চলে।
Demo mode-এ পরিবর্তন শুধু ওই ব্রাউজারেই থাকে, ভিজিটররা দেখতে পায় না।

## ফাইলগুলো কী

| ফাইল | কাজ |
|---|---|
| `index.html` | ওয়েবসাইট |
| `content.js` | সাইটের মূল (ডিফল্ট) লেখা ও ছবির তালিকা |
| `icons.js` | আইকনগুলো |
| `firebase-config.js` | আপনার Firebase-এর তথ্য এখানে বসবে |
| `admin/` | অ্যাডমিন প্যানেল (`yourdomain.com/admin/`) |
| `firebase/firestore.rules`, `firebase/storage.rules` | Firebase-এর নিরাপত্তা নিয়ম |

## ১. Firebase প্রজেক্ট বানানো

1. https://console.firebase.google.com → **Add project** → নাম দিন (যেমন `jsgolden-website`)। Google Analytics লাগবে না।
2. প্রজেক্টের ভেতরে **Project settings (⚙️) → General → Your apps → Web (`</>`)** চাপুন, অ্যাপের নাম দিয়ে **Register app** করুন। Firebase Hosting টিক দেবেন না।
3. যে `firebaseConfig` দেখাবে সেটা কপি করে `firebase-config.js`-এ বসান:

```js
window.FIREBASE_CONFIG = {
  apiKey: "....",
  authDomain: "jsgolden-website.firebaseapp.com",
  projectId: "jsgolden-website",
  storageBucket: "jsgolden-website.appspot.com",
  messagingSenderId: "....",
  appId: "...."
};
```

এই তথ্য গোপন না; ওয়েবসাইটে থাকার জন্যই বানানো। নিরাপত্তা আসে নিচের নিয়মগুলো (rules) থেকে।

## ২. লগইন (Authentication)

1. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable**।
2. **Users → Add user** → অ্যাডমিনের ইমেইল আর একটা শক্ত পাসওয়ার্ড দিন।
3. **Authentication → Settings → Authorized domains**-এ আপনার ডোমেইন (যেমন `yourdomain.com`) যোগ করুন।

## ৩. Firestore (লেখা ও কোয়োট অনুরোধ)

1. **Build → Firestore Database → Create database** → লোকেশন বেছে নিন (যেমন `europe-west` বা `me-central`) → **Start in production mode**।
2. **Rules** ট্যাবে `firebase/firestore.rules` ফাইলের পুরো লেখা বসান।
3. `your-admin-email@example.com`-এর জায়গায় ধাপ ২-এর অ্যাডমিন ইমেইল (ছোট হাতের অক্ষরে) লিখে **Publish** করুন।

## ৪. Storage (ছবি আপলোড)

1. **Build → Storage → Get started** → production mode।
   (নতুন Firebase প্রজেক্টে Storage চালু করতে Blaze প্ল্যানে যেতে বলতে পারে। এই সাইটের মতো ছোট ব্যবহারে খরচ সাধারণত বিনামূল্যের সীমার মধ্যেই থাকে।)
2. **Rules** ট্যাবে `firebase/storage.rules` বসান, অ্যাডমিন ইমেইল বদলে **Publish** করুন।

## ৫. Hostinger-এ আপলোড

`public_html`-এ পুরো ফোল্ডারটা আপলোড করুন (`index.html`, `content.js`, `icons.js`, `firebase-config.js`, `admin/`, `img/`, `brand/`)।
`firebase/` ফোল্ডার আর `SETUP.md` আপলোড না করলেও চলবে।

## ৬. ব্যবহার

1. `yourdomain.com/admin/` খুলে অ্যাডমিন ইমেইল-পাসওয়ার্ড দিয়ে লগইন করুন।
2. বাঁ পাশ থেকে সেকশন বেছে লেখা/ছবি বদলান। প্রতিটা লেখার পাশে ইংরেজি (EN) আর আরবি (AR) বক্স আছে।
3. কোনো শব্দ ব্র্যান্ডের গ্রেডিয়েন্ট রঙে দেখাতে চাইলে `[[এভাবে]]` লিখুন।
4. **Preview** চাপলে সেভ না করেই সাইটে কেমন দেখাবে দেখা যায়। **Save & publish** চাপলে সঙ্গে সঙ্গে সাইটে চলে যায়।
5. বড় পরিবর্তনের আগে **Backup & restore** থেকে একটা ব্যাকআপ ডাউনলোড করে রাখুন।
