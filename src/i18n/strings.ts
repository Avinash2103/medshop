// UI text in three languages. Medicine names stay in English everywhere.
// To add a string: add the key to `en` first, TypeScript will then
// force you to add it to `hi` and `mr` as well.
// Sprint 1 text lives in strings.sprint1.ts and is merged in below.

import { en1, hi1, mr1 } from "./strings.sprint1";
import { enD, hiD, mrD } from "./strings.daily";
import { enA, hiA, mrA } from "./strings.auth";

const en0 = {
  appName: "MedShop",
  language: "Language",
  home: "Home",
  newBill: "New Bill",
  newBillDesc: "Sell medicines and print the bill",
  purchase: "Purchase Entry",
  purchaseDesc: "Enter a supplier bill, stock goes up",
  stock: "Stock",
  stockDesc: "Batch-wise stock and expiry",
  expiry: "Expiry Alert",
  expiryDesc: "Expired and expiring soon",
  reports: "Reports",
  reportsDesc: "Sales, GST, Schedule H1 register",
  settings: "Settings",
  settingsDesc: "Shop details, printer, backup",
  todaySale: "Today's sale",
  bills: "{n} bills",
  nearExpiry: "Expiring within {n} days",
  expiredInStock: "Expired, still on shelf",
  lowStock: "Below reorder level",
  batches: "batches",
  items: "items",
  searchPlaceholder: "Search medicine by name, salt, company or barcode",
  searchHint: "F4 or / to search",
  noResults: "No medicine found for “{q}”",
  colMedicine: "Medicine",
  colCompany: "Company",
  colStock: "Stock",
  colMrp: "MRP",
  colExpiry: "Expiry",
  colRack: "Rack",
  outOfStock: "Out of stock",
  comingSoon: "This screen will be built in Sprint {n}.",
  backHome: "Back to Home (Esc)",
  noDbTitle: "Running in a browser",
  noDbBody: "The database works only inside the desktop app. Start it with: npm run tauri dev",
  dbError: "Could not open the database: {msg}",
};

const en = { ...en0, ...en1, ...enD, ...enA };
export type StringKey = keyof typeof en;
type Dict0 = Record<keyof typeof en0, string>;

const hi0: Dict0 = {
  appName: "MedShop",
  language: "भाषा",
  home: "होम",
  newBill: "नया बिल",
  newBillDesc: "दवा बेचें और बिल प्रिंट करें",
  purchase: "खरीद एंट्री",
  purchaseDesc: "सप्लायर का बिल डालें, स्टॉक बढ़ेगा",
  stock: "स्टॉक",
  stockDesc: "बैच के हिसाब से स्टॉक और एक्सपायरी",
  expiry: "एक्सपायरी अलर्ट",
  expiryDesc: "एक्सपायर और जल्दी एक्सपायर होने वाली दवाएँ",
  reports: "रिपोर्ट",
  reportsDesc: "बिक्री, GST, Schedule H1 रजिस्टर",
  settings: "सेटिंग्स",
  settingsDesc: "दुकान की जानकारी, प्रिंटर, बैकअप",
  todaySale: "आज की बिक्री",
  bills: "{n} बिल",
  nearExpiry: "{n} दिन में एक्सपायर",
  expiredInStock: "एक्सपायर, अभी भी शेल्फ़ पर",
  lowStock: "रीऑर्डर लेवल से कम",
  batches: "बैच",
  items: "दवाएँ",
  searchPlaceholder: "दवा का नाम, सॉल्ट, कंपनी या बारकोड से खोजें",
  searchHint: "खोजने के लिए F4 या /",
  noResults: "“{q}” से कोई दवा नहीं मिली",
  colMedicine: "दवा",
  colCompany: "कंपनी",
  colStock: "स्टॉक",
  colMrp: "MRP",
  colExpiry: "एक्सपायरी",
  colRack: "रैक",
  outOfStock: "स्टॉक ख़त्म",
  comingSoon: "यह स्क्रीन Sprint {n} में बनेगी।",
  backHome: "होम पर जाएँ (Esc)",
  noDbTitle: "ब्राउज़र में चल रहा है",
  noDbBody: "डेटाबेस सिर्फ़ desktop app में चलता है। चलाएँ: npm run tauri dev",
  dbError: "डेटाबेस नहीं खुला: {msg}",
};

const mr0: Dict0 = {
  appName: "MedShop",
  language: "भाषा",
  home: "होम",
  newBill: "नवीन बिल",
  newBillDesc: "औषधे विका आणि बिल प्रिंट करा",
  purchase: "खरेदी नोंद",
  purchaseDesc: "पुरवठादाराचे बिल टाका, स्टॉक वाढेल",
  stock: "स्टॉक",
  stockDesc: "बॅचनुसार स्टॉक आणि एक्स्पायरी",
  expiry: "एक्स्पायरी सूचना",
  expiryDesc: "मुदत संपलेली आणि लवकर संपणारी औषधे",
  reports: "अहवाल",
  reportsDesc: "विक्री, GST, Schedule H1 नोंदवही",
  settings: "सेटिंग्ज",
  settingsDesc: "दुकानाची माहिती, प्रिंटर, बॅकअप",
  todaySale: "आजची विक्री",
  bills: "{n} बिले",
  nearExpiry: "{n} दिवसांत एक्स्पायर",
  expiredInStock: "मुदत संपलेली, अजून शेल्फवर",
  lowStock: "रीऑर्डर पातळीपेक्षा कमी",
  batches: "बॅच",
  items: "औषधे",
  searchPlaceholder: "औषधाचे नाव, सॉल्ट, कंपनी किंवा बारकोडने शोधा",
  searchHint: "शोधण्यासाठी F4 किंवा /",
  noResults: "“{q}” साठी कोणतेही औषध सापडले नाही",
  colMedicine: "औषध",
  colCompany: "कंपनी",
  colStock: "स्टॉक",
  colMrp: "MRP",
  colExpiry: "एक्स्पायरी",
  colRack: "रॅक",
  outOfStock: "स्टॉक संपला",
  comingSoon: "ही स्क्रीन Sprint {n} मध्ये तयार होईल.",
  backHome: "होमवर जा (Esc)",
  noDbTitle: "ब्राउझरमध्ये चालू आहे",
  noDbBody: "डेटाबेस फक्त desktop app मध्ये चालतो. चालवा: npm run tauri dev",
  dbError: "डेटाबेस उघडला नाही: {msg}",
};

const hi = { ...hi0, ...hi1, ...hiD, ...hiA };
const mr = { ...mr0, ...mr1, ...mrD, ...mrA };

export const dictionaries = { en, hi, mr } as const;
export type Lang = keyof typeof dictionaries;
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी" },
  { code: "mr", label: "मराठी" },
];
