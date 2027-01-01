'use client';

import React, { useState, useEffect, useRef } from 'react';
// Firebase Imports
import { initializeApp, getApps, getApp } from "firebase/app";
import { initializeFirestore, getFirestore, doc, getDoc, setDoc, collection, getDocs, deleteDoc, query, where, orderBy, limit, getCountFromServer, increment, startAfter, getAggregateFromServer, sum, runTransaction, arrayUnion } from "firebase/firestore";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, updatePassword, EmailAuthProvider, reauthenticateWithCredential, sendPasswordResetEmail } from "firebase/auth";
import {
  Play, Lock, Unlock, Search, User, Coins, Sparkles, X, Plus, Edit, Trash2, 
  Globe, Menu, Home, HelpCircle, Gift, Info, Send, Phone,
  Users, Bell, LayoutDashboard, Upload, ShieldCheck, UserPlus, Calendar, ChevronRight,
  ChevronLeft, Copy, CheckCircle, Clock, XCircle, CreditCard, Settings, LogOut, Key, MessageCircle, MonitorPlay,
  Eye, EyeOff, Download, RefreshCw, Mail, AlertCircle, Link2, FileSpreadsheet, ListVideo, Filter
} from 'lucide-react';

// ------------------------------------------------------------------
// FIREBASE CONFIGURATION
// ------------------------------------------------------------------
const firebaseConfig = {
  apiKey: "AIzaSyAPVvbhDa1xJ97b2N4Mm7it4yY1TRSKaDw",
  authDomain: "jbsehunjaes-world.firebaseapp.com",
  projectId: "jbsehunjaes-world",
  storageBucket: "jbsehunjaes-world.firebasestorage.app",
  messagingSenderId: "605183918160",
  appId: "1:605183918160:web:a5a9e10af5a113fa32d155",
  measurementId: "G-YB2V92YDTS"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
let db: ReturnType<typeof getFirestore>;
try {
  db = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
  });
} catch {
  db = getFirestore(app);
}
const auth = getAuth(app); // သီးသန့်လုံခြုံသော Login စနစ်အတွက်
const secondaryApp = getApps().find(a => a.name === "Secondary") || initializeApp(firebaseConfig, "Secondary");
const secondaryAuth = getAuth(secondaryApp);

// ------------------------------------------------------------------
// INTERFACES & TYPES
// ------------------------------------------------------------------
interface EpLink { platform: string; url: string; }
interface EpisodeData { epLabel: string; links: EpLink[]; releaseDateRaw?: string; releaseDate: string; isVipOnly?: boolean; vipLabel?: string; vipPoints?: number; }
interface VideoCardData { id: string; title_en: string; title_mm: string; image: string; category: string; description: string; description_en?: string; totalEpisodes: number; pointsPerEp: number; episodes: EpisodeData[]; vipTelegramLink?: string; seriesType?: 'long' | 'mini'; updatedAt?: string; searchKeywords?: string[]; isLite?: boolean; }

// History tracking for usage and admin bonuses
interface UserHistoryLog { id: string; type: 'usage' | 'admin_bonus' | 'buy_vip' | 'buy_ep'; title: string; amount: number; date: string; remainingBalance?: number; }

// Personal Deposit Notification stored inside Users/{username} (0 extra reads on load!)
interface UserNotificationItem {
  id: string;
  type: 'point_approve' | 'point_reject';
  title: string;
  message: string;
  remark?: string;
  amount?: number;
  remainingBalance?: number;
  provider?: string;
  idCode?: string;
  date: string;
  isRead: boolean;
}

// User Data with createdAt, lastLoginAt, pointHistory, and personal userNotifications
interface UserData { username: string; email: string; password?: string; role: 'admin' | 'user'; points: number; vip: boolean; unlockedShows: string[]; unlockedEpisodes?: string[]; createdAt?: string; lastLoginAt?: string; pointHistory?: UserHistoryLog[]; pointAdjustment?: number | string; userNotifications?: UserNotificationItem[]; }

interface PointRequest { id: string; username: string; idCode: string; provider: string; date: string; status: 'pending' | 'approved' | 'rejected'; amount?: number; requestedAmount?: number; remark?: string; remainingBalance?: number; }
interface ContentItem { id: string; title_en: string; body_en: string; title_mm: string; body_mm: string; }
interface PromoItem { id: string; title_en: string; body_en: string; title_mm: string; body_mm: string; image?: string; }
interface SocialLink { id: string; platform: string; url: string; logo?: string; }
interface FreePrivateChannel { id: string; channelId: string; name: string; inviteUrl: string; }
interface SiteConfig { marqueeEn: string; marqueeMm: string; depositGuideEn: string; depositGuideMm: string; paymentWarningEn: string; paymentWarningMm: string; socialLinks: SocialLink[]; categoryImages?: Record<string, string>; freePrivateChannels?: FreePrivateChannel[]; autoRotateEnabled?: boolean; autoRotateDays?: number; autoRotateBatch?: number; lastAutoRotateAt?: string; lastAutoRotateDate?: string; lastRotatedTitles?: string[]; }
interface NotificationData { id: string; targetUser: string; message: string; detail?: string; date: string; isRead: boolean; actionType: 'point_request' | 'point_approve' | 'point_reject' | 'admin_edit' | 'new_user' | 'new_upload' | 'ep_update'; readBy?: string[]; }
interface AdminLogData { id: string; adminName: string; targetUser: string; action: string; remark: string; date: string; }

// ------------------------------------------------------------------
// INITIAL CONSTANTS & DEFAULT DATA
// ------------------------------------------------------------------
const DEFAULT_CONFIG: SiteConfig = {
  marqueeEn: "We do not accept gambling advertisements.",
  marqueeMm: "လောင်းကစားနဲ့ပတ်သက်သော ကြော်ငြာများကိုထည့်သွင်းကြော်ငြာပေးမည်မဟုတ်ပါ",
  depositGuideEn: "Step 1: Scan the QR code.\nStep 2: Transfer the exact amount.\nStep 3: Enter your Transaction ID.",
  depositGuideMm: "ငွေသွင်းနည်း\n၁။ ပြသထားသော QR Code ကို Scan ဖတ်ပါ။\n၂။ မိမိဝယ်ယူလိုသော ပမာဏကို လွှဲပါ။\n၃။ ငွေလွှဲပြီးပါက လုပ်ငန်းစဉ်အမှတ် (Txn ID) ကို အောက်ပါအကွက်တွင် မှန်ကန်စွာ ထည့်သွင်းပါ။",
  paymentWarningEn: "Do not write anything in the transaction description/notes. Please transfer only between 1 AM - 6 AM and 12 PM - 9 PM.",
  paymentWarningMm: "ငွေလွှဲရာတွင် Description (မှတ်ချက်) နေရာ၌ ဘာမှမရေးပါနှင့်။ မနက် ၁ နာရီမှ ၆ နာရီအတွင်း၊ နေ့ခင်း ၁၂ နာရီမှ ည ၉ နာရီအတွင်းသာ သွင်းပေးပါ။",
  socialLinks: [
    { id: '1', platform: 'Facebook', url: '#', logo: '' },
    { id: '2', platform: 'Telegram', url: '#', logo: '' },
    { id: '3', platform: 'Viber', url: '#', logo: '' }
  ]
};

const INITIAL_PROVIDERS = {
  banks: [
    { id: 'aya-bank', name: 'AYA Bank', qrImage: 'https://via.placeholder.com/200?text=AYA+QR', color: 'bg-red-600', accountNo: '', logo: '' },
    { id: 'kbz-bank', name: 'KBZ Bank', qrImage: 'https://via.placeholder.com/200?text=KBZ+QR', color: 'bg-blue-600', accountNo: '', logo: '' }
  ],
  ewallets: [
    { id: 'aya-pay', name: 'AYA Pay', qrImage: 'https://via.placeholder.com/200?text=AYAPAY+QR', color: 'bg-red-500', accountNo: '', logo: '' },
    { id: 'kbz-pay', name: 'KBZ Pay', qrImage: 'https://via.placeholder.com/200?text=KBZPAY+QR', color: 'bg-blue-500', accountNo: '', logo: '' },
    { id: 'wave-pay', name: 'Wave Pay', qrImage: 'https://via.placeholder.com/200?text=WAVEPAY+QR', color: 'bg-yellow-400', accountNo: '', logo: '' }
  ]
};

const INITIAL_CATEGORIES = ['All']; 
const INITIAL_PLATFORMS = ['Facebook', 'Telegram', 'Viber', 'Drive', 'Other']; 
const LONG_SERIES_LOG_URL = "https://script.google.com/macros/s/AKfycbyTFutAK6IMVlVdQq4zQ04kCv6S6C7wczp-raia9JO1SUn8dO86hNRTAyFepQcFQngB-w/exec"; // ⚠️ 5-in-1 Web App URL (/exec)
const LONG_SERIES_LOG_SECRET = "long-series-log-2026"; // ⚠️ Code.gs မှ SECRET_KEY နှင့် တူညီရမည် 


const INITIAL_SHOWS: VideoCardData[] = [
  {
    id: 'cw-1', title_en: 'Unlucky Bae', title_mm: 'ကံမကောင်းတဲ့ချစ်သူ',
    image: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=700&auto=format&fit=crop&q=80',
    category: 'All', description: 'When two opposite college students end up as accidental roommates...',
    totalEpisodes: 2, pointsPerEp: 20, vipTelegramLink: 'https://t.me/sweetieworld_vip',
    episodes: [
      { epLabel: 'EP 1', links: [{platform: 'Telegram', url: 'https://t.me/example'}, {platform: 'Facebook', url: 'https://facebook.com'}], releaseDateRaw: '', releaseDate: '' },
      { epLabel: 'EP 2', links: [], releaseDateRaw: '2026-08-04T18:00', releaseDate: '4 Aug 2026 6:00 PM' }
    ]
  }
];

const INITIAL_USERS: UserData[] = [
  { username: 'admin', email: 'admin@gmail.com', password: '123', role: 'admin', points: 999999, vip: false, unlockedShows: [], createdAt: new Date().toISOString(), lastLoginAt: new Date().toISOString(), pointHistory: [] },
  { username: 'testuser', email: 'user@gmail.com', password: '123', role: 'user', points: 200, vip: false, unlockedShows: [], createdAt: new Date().toISOString(), lastLoginAt: new Date().toISOString(), pointHistory: [] }
];

const TRANSLATIONS = {
  en: {
    loginBtn: "LOGIN", signUpBtn: "REGISTER", adminPanel: "Admin Panel", logout: "Logout", pts: "PTS",
    latestReleases: "Latest Releases", categoriesTab: "Categories", collection: "Collection", episodes: "Episodes", searchPlaceholder: "Search drama, movie...",
    home: "Home", promotions: "Promotions", faq: "FAQ & Guide", email: "Email or Username", password: "Password", 
    forgotPwd: "Forgot password?", noAccount: "Don't have an account?", hasAccount: "Already have an account?", backTo: "Back to", 
    getpwd: "Get Password", buyPoints: "Buy Points", watchBtn: "Click to Watch", waitBtn: "Wait for Schedule", waitVipBtn: "Wait for Schedule (or) Join VIP",
    vipTitle: "VIP Member", vipDesc: "Join VIP to watch all episodes without waiting for the schedule.", joinVip: "Join VIP",
    vipUnlockedTitle: "VIP Unlocked", vipUnlockedDesc: "You have full VIP access to all episodes of this series.",
    vipNotRequired: "VIP Not Required", allEpsAvailable: "All episodes are available to watch.",
    unlockAll: "Unlock All Episodes", unlockDesc: "Points are required to unlock all episodes of this series.", required: "Required:",
    balance: "Your Balance:", unlockBtn: "Deduct Points & Unlock", adminSystem: "SUPPORT SYSTEM", adminRole: "Role: Admin",
    adminTabDashboard: "Dashboard", adminTabUsers: "User Dashboard", adminTabPoints: "Point Requests", adminTabHistory: "Transaction History",
    adminTabSettings: "System Settings", adminTabPromo: "Manage Promotions", adminTabFaq: "Manage FAQs", adminTabUpload: "Upload Movies / Series",
    adminTabLogs: "Action Logs",
    userMgmt: "User Management", searchUser: "Search Username or Email...", searchPoint: "Search Username or ID Code...",
    createUser: "Create User", pointReqs: "Point Requests", addCat: "Add Category",
    uploadVid: "Upload Movie / Series", genSlots: "Generate Slots", saveBtn: "Save Content", updateBtn: "Update Content",
    titleEnPlaceholder: "Title (English)", titleMmPlaceholder: "Title (Myanmar)", descPlaceholder: "Description / Body Content",
    imgPlaceholder: "Image URL", tgLinkPlaceholder: "VIP Telegram Link", qrLinkPlaceholder: "QR Image URL", totEps: "Total Episodes", newCatName: "New Category Name...",
    addBtn: "Add", approveBtn: "Approve", rejectBtn: "Reject", noReqs: "No pending requests.", cancelBtn: "Cancel", alertNotReleased: "Not released yet! Wait until",
    alertOrJoinVip: "Or join VIP.", msgExists: "This Username or Email already exists.", msgSuccess: "Registration successful.",
    msgLoginSucc: "Login successful.", msgWrong: "Invalid Username or Password.", msgPointSent: "Request submitted.",
    msgApproved: "Points added successfully.", msgContentAdded: "Content saved successfully.", msgUploaded: "Video saved successfully.",
    msgVipSuccess: "VIP unlocked successfully.", msgNotEnough: "Not enough points. Required: ", msgUserSaved: "Data saved successfully!",
    msgDeleted: "Item deleted.", msgCopied: "Copied to clipboard!", payMenuDeposit: "Deposit Points", payMenuHistory: "My History", paySelectMethod: "Select Payment Method",
    payBank: "Banks", payEwallet: "E-Wallets", payAccountNo: "Account Number", payTxnId: "Transaction ID", paySubmitBtn: "Submit", 
    payWarnTitle: "Important Notice", payWarnDesc: "Do not write anything in the transaction description/notes.",
    payWarnTime: "Please transfer only between 1:00 AM - 6:00 AM and 12:00 PM - 9:00 PM. Outside these hours, admin is offline and you will need to wait.",
    statusPending: "Pending", statusSuccess: "Success", statusRejected: "Rejected",
    changePwd: "Change Password", contactUs: "Contact Us", duplicateId: "This Transaction ID has already been used.", remarkLabel: "Reason: ",
    createUserTitle: "Create New User", editUserTitle: "Edit User Data Settings", pointsInput: "Points", role: "Role",
    confirmDelTitle: "Are you sure?", confirmDelDesc: "Do you want to delete this item? This action cannot be undone.",
    confirmRejectTitle: "Reject Request", rejectPlaceholder: "Reason for rejection...", 
    promptPwdTitle: "Change Password", promptPwdPlaceholder: "Enter new password...",
    oldPwd: "Old Password", newPwd: "New Password", confirmPwd: "Confirm Password", pwdMismatch: "Passwords do not match!", wrongOldPwd: "Old password is incorrect!",
    choosePlatform: "Choose Platform", watchOn: "Watch on",
    downloadQR: "Download QR Code",
    rememberMe: "Remember me for future logins",
    notifications: "Notifications", noNoti: "No notifications.", markAllRead: "Mark all as read", inbox: "Inbox / Messages"
  },
  mm: {
    loginBtn: "အကောင့်ဝင်ရန်", signUpBtn: "အကောင့်ဖွင့်ရန်", adminPanel: "Admin စာမျက်နှာ", logout: "အကောင့်မှထွက်ရန်", pts: "မှတ်",
    latestReleases: "နောက်ဆုံးတင်ထားသော ဇာတ်ကားများ", categoriesTab: "ဇာတ်ကားအမျိုးအစားများ", collection: "ဇာတ်ကားများ", episodes: "အပိုင်းများ", searchPlaceholder: "ဇာတ်ကားအမည် ရှာရန်...",
    home: "ပင်မစာမျက်နှာ", promotions: "ပရိုမိုးရှင်းများ", faq: "Point ဝယ်နည်း နှင့် အမေးအဖြေ", email: "အီးမေးလ် (သို့) Username", password: "စကားဝှက်", 
    forgotPwd: "စကားဝှက်မေ့နေပါသလား?", noAccount: "အကောင့်မရှိသေးဘူးလား?", hasAccount: "အကောင့်ရှိပြီးသားလား?", backTo: "နောက်သို့", 
    getpwd: "စကားဝှက်တောင်းမည်", buyPoints: "Point ဝယ်ယူရန်", watchBtn: "ဇာတ်ကားကြည့်ရန်နှိပ်ပါ", waitBtn: "အချိန်စောင့်ပါ", waitVipBtn: "အချိန်စောင့်ပါ (or) VIP ဝင်ရန်နှိပ်ပါ",
    vipTitle: "VIP အဖွဲ့ဝင်", vipDesc: "Schedule မစောင့်ချင်ပါက VIP Member ဝင်ပြီး အပိုင်းအားလုံး ကြည့်ရှုနိုင်ပါသည်။", joinVip: "VIP ဝင်မည်",
    vipUnlockedTitle: "VIP ဝင်ပြီးပါပြီ", vipUnlockedDesc: "ဒီဇာတ်ကားအတွက် VIP အပြည့်အစုံ ဝင်ရောက်ထားပြီး ဖြစ်ပါသည်။",
    vipNotRequired: "VIP ဝင်ရန်မလိုအပ်ပါ", allEpsAvailable: "အပိုင်းအားလုံးကို အခမဲ့ကြည့်ရှုနိုင်ပြီဖြစ်ပါသည်။",
    unlockAll: "အပိုင်းအားလုံး ဖွင့်ရန်", unlockDesc: "ဒီဇာတ်ကားရဲ့ အပိုင်းအားလုံးကို VIP အနေနဲ့ကြည့်ရန် Points လိုအပ်ပါသည်။", required: "လိုအပ်သော Point:",
    balance: "သင့်လက်ကျန်:", unlockBtn: "Point ပေးချေ၍ VIP ဝင်မည်", adminSystem: "SUPPORT SYSTEM", adminRole: "Role: Admin",
    adminTabDashboard: "အနှစ်ချုပ် (Dashboard)", adminTabUsers: "အကောင့်ဖွင့်ထားသော User များ", adminTabPoints: "Point တောင်းဆိုမှုများ", adminTabHistory: "ငွေသွင်းမှတ်တမ်းများ",
    adminTabSettings: "စနစ် အပြင်အဆင်များ", adminTabPromo: "ပရိုမိုးရှင်း စီမံရန်", adminTabFaq: "အမေးအဖြေ (FAQ) စီမံရန်", adminTabUpload: "ဇာတ်ကား / ဇာတ်လမ်းတွဲ တင်ရန်", 
    adminTabLogs: "အက်ဒမင် စီမံမှု မှတ်တမ်းများ",
    userMgmt: "အသုံးပြုသူများ စီမံရန်", searchUser: "Username (သို့) Email ရှာရန်...", searchPoint: "Username သို့မဟုတ် ID Code ဖြင့်ရှာပါ...", 
    createUser: "အကောင့်ဖွင့်ပေးရန်", pointReqs: "Point တောင်းဆိုမှုများ (Pending)", addCat: "အမျိုးအစား အသစ်ထည့်ရန်", 
    uploadVid: "ဇာတ်ကား / ဇာတ်လမ်းတွဲ တင်ရန်", genSlots: "အပိုင်းများ ဖန်တီးရန်", saveBtn: "သိမ်းမည်", updateBtn: "ပြင်ဆင်မည်", titleEnPlaceholder: "ခေါင်းစဉ် (English)",
    titleMmPlaceholder: "ခေါင်းစဉ် (Myanmar)", descPlaceholder: "အကြောင်းအရာ စာသား (Body)", imgPlaceholder: "ပုံ Link",
    tgLinkPlaceholder: "VIP Telegram Link", qrLinkPlaceholder: "QR ပုံ Link ထည့်ပါ...", totEps: "စုစုပေါင်း အပိုင်း", newCatName: "အမျိုးအစား အမည်သစ်...", addBtn: "ထည့်မည်",
    approveBtn: "ထည့်ပေးမည်", rejectBtn: "ပယ်ဖျက်မည်", noReqs: "တောင်းဆိုမှုများ မရှိပါ။", cancelBtn: "Cancel", alertNotReleased: "မထုတ်ပြန်ရသေးပါ!",
    alertOrJoinVip: "အထိ စောင့်ပါ သို့မဟုတ် VIP သို့ ဝင်ပါ။", msgExists: "ဒီ Username (သို့) Email ဖွင့်ပြီးသားရှိနေပါသည်။",
    msgSuccess: "အကောင့်ဖွင့်ခြင်း အောင်မြင်ပါသည်။", msgLoginSucc: "Login ဝင်ရောက်ခြင်း အောင်မြင်ပါသည်။", msgWrong: "Username သို့မဟုတ် Password မှားယွင်းနေပါသည်။ မမှတ်မိပါက Admin ထံသို့ ဆက်သွယ်စစ်ဆေးနိုင်ပါသည်။",
    msgPointSent: "ပေးပို့မှု အောင်မြင်ပါသည်။ Admin မှ စစ်ဆေးပေးပါမည်။", msgApproved: "Points ထည့်ပေးလိုက်ပါပြီ။", msgContentAdded: "အချက်အလက် သိမ်းဆည်းပြီးပါပြီ။",
    msgUploaded: "ဇာတ်ကားအချက်အလက် သိမ်းဆည်းပြီးပါပြီ။", msgVipSuccess: "VIP ဝင်ရောက်ခြင်း အောင်မြင်ပါသည်။",
    msgNotEnough: "Points မလုံလောက်ပါ။ လိုအပ်သည် - ", msgUserSaved: "အချက်အလက် ပြင်ဆင်/သိမ်းဆည်း ပြီးပါပြီ!", msgDeleted: "ဖျက်သိမ်းပြီးပါပြီ။",
    msgCopied: "ကူးယူပြီးပါပြီ!", payMenuDeposit: "ငွေသွင်းရန်", payMenuHistory: "မိမိမှတ်တမ်း", paySelectMethod: "ငွေသွင်းရန် ရွေးချယ်ပါ",
    payBank: "ဘဏ်", payEwallet: "E - ပိုက်ဆံအိတ်", payAccountNo: "အကောင့်နံပါတ် (Account No)", payTxnId: "ငွေလွှဲ ID", paySubmitBtn: "တင်သွင်းရန်", 
    payWarnTitle: "အရေးကြီးသတိပေးချက်", payWarnDesc: "ငွေလွှဲရာတွင် Description (မှတ်ချက်) နေရာ၌ ဘာမှမရေးပါနှင့်။",
    payWarnTime: "ငွေသွင်းထားသူများအနေဖြင့် မနက် ၁ နာရီမှ မနက် ၆ နာရီအတွင်း၊ နေ့ခင်း ၁၂ နာရီမှ ည ၉ နာရီအတွင်းသာ သွင်းပေးပါရန်။ ကျန်သောအချိန်များတွင် Admin မရှိပါသဖြင့် စောင့်ဆိုင်းပေးရပါမည်။",
    statusPending: "စောင့်ဆိုင်းဆဲ", statusSuccess: "အောင်မြင်ပါပြီ", statusRejected: "ငြင်းပယ်ခံရသည်",
    changePwd: "စကားဝှက်ပြောင်းလဲရန်", contactUs: "ဆက်သွယ်ရန်", duplicateId: "ဒီ ငွေလွှဲ ID ကို အသုံးပြုပြီးသားဖြစ်နေပါသည် (Already used).", remarkLabel: "အကြောင်းပြချက်: ",
    createUserTitle: "အကောင့်သစ်ဖန်တီးရန်", editUserTitle: "အကောင့် ပြင်ဆင်ရန်", pointsInput: "Points (မှတ်)", role: "အဆင့်သတ်မှတ်ချက် (Role)",
    confirmDelTitle: "သေချာပြီလား?", confirmDelDesc: "ဤအချက်အလက်ကို ဖျက်ပစ်မည်မှာ သေချာပါသလား? ဖျက်ပြီးပါက ပြန်ယူ၍မရပါ။",
    confirmRejectTitle: "ပယ်ချရသည့် အကြောင်းရင်း", rejectPlaceholder: "အကြောင်းပြချက်ကို ရေးပါ...", 
    oldPwd: "လက်ရှိ စကားဝှက်", newPwd: "စကားဝှက် အသစ်", confirmPwd: "စကားဝှက် အသစ် (အတည်ပြုရန်)", pwdMismatch: "စကားဝှက်များ မတူညီပါ!", wrongOldPwd: "လက်ရှိ စကားဝှက် မှားယွင်းနေပါသည်!",
    choosePlatform: "ကြည့်ရှုမည့် နေရာကို ရွေးချယ်ပါ", watchOn: "ကြည့်ရှုရန် -",
    downloadQR: "QR ကို ဒေါင်းလုဒ်လုပ်ရန်",
    rememberMe: "နောက်တစ်ခါ ဝင်စရာမလိုအောင် မှတ်သားထားမည်",
    notifications: "အသိပေးချက်များ", noNoti: "အသိပေးချက် အသစ်မရှိပါ။", markAllRead: "အားလုံးကို ဖတ်ပြီးအဖြစ်မှတ်မည်", inbox: "အသိပေးချက်များ (Inbox)"
  }
};

// ------------------------------------------------------------------
// GLOBAL HELPERS
// ------------------------------------------------------------------
const formatDateTime = (dateString: string) => {
  if (!dateString) return '';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return dateString;
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  let h = d.getHours(); const ampm = h >= 12 ? 'PM' : 'AM'; h = h % 12; h = h ? h : 12; 
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} ${h}:${m} ${ampm}`;
};

const getSocialIcon = (platform: string) => {
  const lower = platform.toLowerCase();
  if (lower.includes('facebook') || lower.includes('fb')) return <Globe className="w-4 h-4 text-[#1877F2]"/>;
  if (lower.includes('telegram') || lower.includes('tg')) return <Send className="w-4 h-4 text-[#0088cc]"/>;
  if (lower.includes('viber')) return <MessageCircle className="w-4 h-4 text-[#7360f2]"/>;
  if (lower.includes('phone') || lower.includes('call') || lower.includes('whatsapp')) return <Phone className="w-4 h-4 text-emerald-500"/>;
  return <Link2 className="w-4 h-4 text-[#0284c7]"/>;
};

const MessageSquareIcon = ({unreadCount}: {unreadCount: number}) => (
  <div className="relative">
    <MessageCircle className="w-4 h-4 text-[#0284c7]" />
    {unreadCount > 0 && <span className="absolute -top-1.5 -right-1.5 bg-red-600 w-2.5 h-2.5 rounded-full border border-black animate-pulse"></span>}
  </div>
);

// ------------------------------------------------------------------
// MAIN APP COMPONENT
// ------------------------------------------------------------------
export default function SweetieWorldApp() {
  const [isClient, setIsClient] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isDataFetched, setIsDataFetched] = useState(false); // NEW: Data အောင်မြင်စွာ ယူပြီးမှ Save ရန် လုံခြုံရေး
  const [lang, setLang] = useState<'mm' | 'en'>('mm');
  const t = TRANSLATIONS[lang];

  // DATA STATES
  const [users, setUsers] = useState<UserData[]>(INITIAL_USERS);
  const [totalUsersCount, setTotalUsersCount] = useState(0); // 🌟 Dashboard တွင် User အားလုံးအရေအတွက် ပြနိုင်ရန်
  const [shows, setShows] = useState<VideoCardData[]>([]);
  const [categories, setCategories] = useState<string[]>(INITIAL_CATEGORIES);
  const [platforms, setPlatforms] = useState<string[]>(INITIAL_PLATFORMS);
  const [promotions, setPromotions] = useState<PromoItem[]>([]);
  const [faqs, setFaqs] = useState<ContentItem[]>([]);
  const [pointRequests, setPointRequests] = useState<PointRequest[]>([]);
  const [approvedMethodStats, setApprovedMethodStats] = useState<Record<string, {count: number, amount: number}>>({});

  // Read 1 ခါတည်းဖြင့် Approved Transactions အနှစ်ချုပ်ကို ဆွဲယူရန်နှင့် Update လုပ်ရန်
  const fetchOrInitPointStats = async () => {
    try {
      const statRef = doc(db, "SiteData", "pointStats");
      const statSnap = await getDoc(statRef);
      if (statSnap.exists() && statSnap.data().data) {
        setApprovedMethodStats(statSnap.data().data);
      } else {
        const q = query(collection(db, "PointRequests"), where("status", "==", "approved"));
        const snap = await getDocs(q);
        const stats: Record<string, {count: number, amount: number}> = {};
        snap.forEach(d => {
          const r = d.data() as PointRequest;
          const prov = r.provider || 'Unknown';
          const amt = Number(r.amount) || 0;
          if (!stats[prov]) stats[prov] = { count: 0, amount: 0 };
          stats[prov].count += 1;
          stats[prov].amount += amt;
        });
        await setDoc(statRef, { data: stats });
        setApprovedMethodStats(stats);
      }
    } catch (e) {
      console.error("PointStats Error:", e);
    }
  };

  const updatePointStats = async (provider: string, countDelta: number, amountDelta: number) => {
    const prov = provider || 'Unknown';
    try {
      const statRef = doc(db, "SiteData", "pointStats");
      let updatedStats: Record<string, {count: number, amount: number}> = {};
      await runTransaction(db, async (transaction) => {
        const statSnap = await transaction.get(statRef);
        const currentData = (statSnap.exists() && statSnap.data().data) ? { ...statSnap.data().data } : { ...approvedMethodStats };
        const current = currentData[prov] || { count: 0, amount: 0 };
        const newCount = Math.max(0, (Number(current.count) || 0) + countDelta);
        const newAmount = Math.max(0, (Number(current.amount) || 0) + Number(amountDelta));
        if (newCount === 0 && newAmount === 0) {
          delete currentData[prov];
        } else {
          currentData[prov] = { count: newCount, amount: newAmount };
        }
        transaction.set(statRef, { data: currentData });
        updatedStats = currentData;
      });
      setApprovedMethodStats(updatedStats);
    } catch (e) {
      console.error("Update PointStats Error:", e);
    }
  };
  const [paymentProviders, setPaymentProviders] = useState(INITIAL_PROVIDERS);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_CONFIG);
  const [notifications, setNotifications] = useState<NotificationData[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminLogData[]>([]);
  const [lastVisible, setLastVisible] = useState<any>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [uiPage, setUiPage] = useState(1);
  const itemsPerPage = 10;
  // Category Cache (ဖုန်း Memory ထဲတွင် ၁၀ မိနစ်ကြာ သိမ်းထားပြီး အသွားအပြန် 0 Read ဖြစ်စေရန်)
  const categoryCacheRef = useRef<Record<string, { shows: VideoCardData[]; lastVisible: any; hasMore: boolean; timestamp: number }>>({});
  // ဇာတ်ကားအသေးစိတ် Cache (Lite Card မှ နှိပ်ကြည့်ပြီးသားကားကို ၁၀ မိနစ်အတွင်း 0 Read ဖြစ်စေရန်)
  const showDetailCacheRef = useRef<Record<string, { show: VideoCardData; timestamp: number }>>({});

  const toLiteShow = (s: VideoCardData): VideoCardData => ({
    id: s.id,
    title_en: s.title_en || '',
    title_mm: s.title_mm || '',
    image: s.image || '',
    category: s.category || 'All',
    description: '',
    totalEpisodes: s.totalEpisodes ?? 0,
    pointsPerEp: s.pointsPerEp ?? 20,
    episodes: [],
    updatedAt: s.updatedAt || '',
    isLite: true
  });

  const refreshLatestShowsDoc = async () => {
    try {
      const q = query(collection(db, "Shows"), orderBy("updatedAt", "desc"), limit(10));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const liteList = snap.docs.map(d => toLiteShow(d.data() as VideoCardData));
        await setDoc(doc(db, "SiteData", "latestShows"), { data: liteList });
        return liteList;
      }
    } catch (e) {
      console.error("Refresh latestShows error:", e);
    }
    return null;
  };

 const handleSelectShow = async (item: VideoCardData) => {
    if (!item.isLite) {
      setSelectedShow(item);
      return;
    }
    const cached = showDetailCacheRef.current[item.id];
    if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
      setSelectedShow(cached.show);
      return;
    }
    setSelectedShow(item);
    try {
      const snap = await getDoc(doc(db, "Shows", item.id));
      if (snap.exists()) {
        const fullShow = snap.data() as VideoCardData;
        showDetailCacheRef.current[item.id] = { show: fullShow, timestamp: Date.now() };
        setSelectedShow(prev => (prev && prev.id === item.id ? fullShow : prev));
      }
    } catch (error) {
      console.error("Fetch show detail error:", error);
    }
  };

  const handleEditShow = async (s: VideoCardData) => {
    let targetShow = s;
    if (s.isLite) {
      const cached = showDetailCacheRef.current[s.id];
      if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
        targetShow = cached.show;
      } else {
        try {
          const snap = await getDoc(doc(db, "Shows", s.id));
          if (snap.exists()) {
            targetShow = snap.data() as VideoCardData;
            showDetailCacheRef.current[s.id] = { show: targetShow, timestamp: Date.now() };
            setShows(prev => prev.map(x => (x.id === targetShow.id ? targetShow : x)));
          }
        } catch (error) {
          console.error("Fetch show for edit error:", error);
          showToast("ဇာတ်ကားအချက်အလက် ဆွဲယူရာတွင် အမှားအယွင်းရှိနေပါသည်။");
          return;
        }
      }
    }
    setAdminActiveTab('upload');
    setUploadWizardStep(1);
    setUploadShowAll(true);
    setEditingShowId(targetShow.id);
    setNewVideo(targetShow);
    setEpCount(targetShow.totalEpisodes ?? targetShow.episodes?.length ?? 0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // NEW: Admin Content Summary States (Upgraded for Edit)
  const [adminSummary, setAdminSummary] = useState<Record<string, {count: number, shows: VideoCardData[]}>>({});
  const [isLoadingSummary, setIsLoadingSummary] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  // 10-Day Cycle Auto-Rotate States (Admin-Only, 0% Extra User Read/Bandwidth)
  const [isRotatingShows, setIsRotatingShows] = useState(false);
  const isRotatingRef = useRef(false);
  const autoRotateCheckedRef = useRef(false);

  // NEW: Generate Summary Function (Upgraded for Edit)
  const handleGenerateSummary = async () => {
    setIsLoadingSummary(true);
    try {
      const allShowsSnap = await getDocs(collection(db, "Shows"));
      const summary: Record<string, {count: number, shows: VideoCardData[]}> = {};

      allShowsSnap.forEach(doc => {
         const data = doc.data() as VideoCardData;
         const cat = data.category || 'Uncategorized';

         if(!summary[cat]) {
            summary[cat] = { count: 0, shows: [] };
         }
         summary[cat].count += 1;
         summary[cat].shows.push(data); 
       });

       setAdminSummary(summary);
    } catch(error) {
       console.error(error);
       showToast("Error loading summary");
    } finally {
       setIsLoadingSummary(false);
    }
  };

  // 🌟 NEW: One-Click Optimize Keywords Function (Bandwidth လျှော့ချရန်)
  const handleOptimizeKeywords = async () => {
    if (!confirmModal) {
       setConfirmModal({
          message: "Database ပေါ်ရှိ ဇာတ်ကားဟောင်းများမှ Keyword အမှိုက်များကို ရှင်းလင်းမည်မှာ သေချာပါသလား? (ဤသို့လုပ်ဆောင်ခြင်းဖြင့် Bandwidth အလွန်သက်သာသွားမည်ဖြစ်ပြီး၊ Search လုပ်ရာတွင်လည်း ယခင်အတိုင်း ရှာတွေ့နေမည်ဖြစ်ပါသည်)",
          onConfirm: async () => {
             setIsOptimizing(true);
             isSyncing.current = true;
             let optimizedCount = 0;

             try {
                const generateKeywordsNew = (str1: string, str2: string) => {
                   const result = new Set<string>();
                   const addSubstrings = (s: string) => {
                       const clean = s.toLowerCase().replace(/\s+/g, '');
                       if (!clean) return;
                       result.add(clean);
                       const truncated = clean.substring(0, 35);
                       for (let i = 0; i < truncated.length; i++) {
                           const maxLen = Math.min(truncated.length, i + 15);
                           for (let j = i + 1; j <= maxLen; j++) {
                               result.add(truncated.substring(i, j));
                           }
                       }
                   };
                   if (str1) addSubstrings(str1);
                   if (str2) addSubstrings(str2);
                   return Array.from(result);
                };

                const allShowsSnap = await getDocs(collection(db, "Shows"));
                const updatePromises: Promise<void>[] = [];

                allShowsSnap.forEach(document => {
                   const data = document.data() as VideoCardData;
                   // ဇာတ်ကား၏ Keyword များကို Optimized ပုံစံသစ်ဖြင့် ပြန်လည်ထုတ်ယူမည်
                   const optimizedKeywords = generateKeywordsNew(data.title_en || '', data.title_mm || '');
                   
                   // အဟောင်းနှင့်မတူဘဲ ပြောင်းလဲသွားမှသာ Database ပေါ်သို့ ပြန်သိမ်းမည်
                   if (JSON.stringify(data.searchKeywords || []) !== JSON.stringify(optimizedKeywords)) {
                      updatePromises.push(setDoc(doc(db, "Shows", data.id), { searchKeywords: optimizedKeywords }, { merge: true }));
                      optimizedCount++;
                   }
                });

                await Promise.all(updatePromises);
                showToast(`Optimization ပြီးဆုံးပါပြီ။ ဇာတ်ကား (${optimizedCount}) ကားကို ရှင်းလင်းပေးလိုက်ပါပြီ။`);
                
                // လက်ရှိ မျက်နှာပြင်ပေါ်ရှိ ဇာတ်ကားစာရင်းကိုပါ ပြန်လည်လန်းဆန်းစေရန်
                fetchMovies(false, activeCategory, ''); 
             } catch (error) {
                console.error("Optimization error:", error);
                showToast("ရှင်းလင်းရာတွင် အမှားအယွင်းဖြစ်သွားပါသည်။");
             } finally {
                setIsOptimizing(false);
                isSyncing.current = false;
             }
          }
       });
    }
  };

  
  
  // USER / AUTH STATES
  const [currentUser, setCurrentUser] = useState<UserData | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [authForm, setAuthForm] = useState({ username: '', email: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [changePwdModalOpen, setChangePwdModalOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ old: '', new: '', confirm: '' });
  const [showPwdOld, setShowPwdOld] = useState(false);
  const [showPwdNew, setShowPwdNew] = useState(false);
  const [showPwdConfirm, setShowPwdConfirm] = useState(false);

  // UI STATES
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false); 
  const [isGeneratingTgLink, setIsGeneratingTgLink] = useState(false);
  const [userMenuTab, setUserMenuTab] = useState<'menu' | 'messages'>('menu');
  const [activeTab, setActiveTab] = useState<'home' | 'promo' | 'faq'>('home');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('Latest Releases');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [notiDropdownOpen, setNotiDropdownOpen] = useState(false);
  const [contactFabOpen, setContactFabOpen] = useState(false);
  // Floating App Download & TG Widget States (0% Firebase Read/Write)
  const [showAppFloat, setShowAppFloat] = useState(true);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [installGuideModalOpen, setInstallGuideModalOpen] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone;
    if (isStandalone) {
      setShowAppFloat(false);
    }
    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleInstallAppClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setShowAppFloat(false);
      }
      setDeferredPrompt(null);
    } else {
      setInstallGuideModalOpen(true);
    }
  };
  const [userDetailModal, setUserDetailModal] = useState<UserData | null>(null);
  
  // NEW: Dashboard Modal States
  const [showInactiveUsersModal, setShowInactiveUsersModal] = useState(false);
  const [showPointsSpentModal, setShowPointsSpentModal] = useState(false);
  const [showUserPointsModal, setShowUserPointsModal] = useState(false);
  const [inactiveUserSearch, setInactiveUserSearch] = useState('');
  const [pointsSpentSearch, setPointsSpentSearch] = useState('');
  const [userPointsSearch, setUserPointsSearch] = useState('');
  const [selectedMethodForDetail, setSelectedMethodForDetail] = useState<string | null>(null);
  
  // --- NEW: User Point Balances States & Fetch Logic ---
  const [userBalancesLogs, setUserBalancesLogs] = useState<UserData[]>([]);
  const [userBalancesLastVisible, setUserBalancesLastVisible] = useState<any>(null);
  const [userBalancesHasMore, setUserBalancesHasMore] = useState(true);
  const [userBalancesLoading, setUserBalancesLoading] = useState(false);
  const [userBalancesSearch, setUserBalancesSearch] = useState('');

  const fetchUserBalances = async (isLoadMore = false, searchTxt = userBalancesSearch) => {
      if (isLoadMore && (!userBalancesLastVisible || !userBalancesHasMore)) return;
      setUserBalancesLoading(true);
      try {
          let constraints: any[] = [];
          if (searchTxt.trim()) {
              constraints.push(where("username", "==", searchTxt.trim()));
          } else {
              constraints.push(orderBy("points", "desc"));
          }
          if (isLoadMore && userBalancesLastVisible) {
              constraints.push(startAfter(userBalancesLastVisible));
          }
          constraints.push(limit(10));

          const finalQuery = query(collection(db, "Users"), ...constraints);
          const snap = await getDocs(finalQuery);

          if (!snap.empty) {
              const logs = snap.docs.map(d => d.data() as UserData);
              setUserBalancesLogs(isLoadMore ? prev => [...prev, ...logs] : logs);
              setUserBalancesLastVisible(snap.docs[snap.docs.length - 1]);
              setUserBalancesHasMore(snap.docs.length === 10);
          } else {
              if (!isLoadMore) setUserBalancesLogs([]);
              setUserBalancesHasMore(false);
          }
      } catch (err) { console.error("Fetch Error:", err); } finally { setUserBalancesLoading(false); }
  };

  // --- NEW: PurchaseLogs States & Fetch Logic (Updated with Date Range & Sum) ---
  const [purchaseLogs, setPurchaseLogs] = useState<any[]>([]);
  const [purchaseLogsLastVisible, setPurchaseLogsLastVisible] = useState<any>(null);
  const [purchaseLogsHasMore, setPurchaseLogsHasMore] = useState(true);
  const [purchaseLogsLoading, setPurchaseLogsLoading] = useState(false);
  const [purchaseLogDateFrom, setPurchaseLogDateFrom] = useState('');
  const [purchaseLogDateTo, setPurchaseLogDateTo] = useState('');
  const [purchaseLogTitleFilter, setPurchaseLogTitleFilter] = useState('');
  const [purchaseLogTotalSum, setPurchaseLogTotalSum] = useState<number | null>(null);

  const fetchPurchaseLogs = async (isLoadMore = false, dateFrom = purchaseLogDateFrom, dateTo = purchaseLogDateTo, titleFilter = purchaseLogTitleFilter) => {
      if (isLoadMore && (!purchaseLogsLastVisible || !purchaseLogsHasMore)) return;
      setPurchaseLogsLoading(true);
      try {
          let constraints: any[] = [];
          
          if (titleFilter.trim()) {
              // Prefix search (Starts with) - ဇာတ်ကားနာမည်အစ ရိုက်ထည့်ရုံနဲ့ ရှာပေးမည်
              // Index Error မတက်စေရန် ဤနေရာတွင် orderBy("date") ကို ဖြုတ်ထားပါသည်
              constraints.push(where("title", ">=", titleFilter.trim()));
              constraints.push(where("title", "<=", titleFilter.trim() + '\uf8ff'));
          } else if (dateFrom && dateTo) {
              // Date Range search
              const fromD = new Date(dateFrom); fromD.setHours(0, 0, 0, 0);
              const toD = new Date(dateTo); toD.setHours(23, 59, 59, 999);
              constraints.push(where("date", ">=", fromD.toISOString()));
              constraints.push(where("date", "<=", toD.toISOString()));
              constraints.push(orderBy("date", "desc"));
          } else {
              constraints.push(orderBy("date", "desc"));
          }
          
          // Calculate Total SUM (Cost: 1 Read Only)
          if (!isLoadMore && (titleFilter.trim() || (dateFrom && dateTo))) {
              try {
                  const baseQuery = query(collection(db, "PurchaseLogs"), ...constraints);
                  const sumSnap = await getAggregateFromServer(baseQuery, { total: sum('amount') });
                  // Point ဖြတ်တာကို အပေါင်းကိန်းဂဏန်းဖြင့် ပြရန် Math.abs သုံးထားပါသည်
                  setPurchaseLogTotalSum(Math.abs(sumSnap.data().total || 0)); 
              } catch(e) { console.error("Aggregation Error", e); }
          } else if (!isLoadMore) {
              setPurchaseLogTotalSum(null); // Filter မလုပ်ထားရင် Sum ကို ဖျောက်ထားမည်
          }

          if (isLoadMore && purchaseLogsLastVisible) {
              constraints.push(startAfter(purchaseLogsLastVisible));
          }
          constraints.push(limit(10));

          const finalQuery = query(collection(db, "PurchaseLogs"), ...constraints);
          const snap = await getDocs(finalQuery);

          if (!snap.empty) {
              const logs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
              setPurchaseLogs(isLoadMore ? prev => [...prev, ...logs] : logs);
              setPurchaseLogsLastVisible(snap.docs[snap.docs.length - 1]);
              setPurchaseLogsHasMore(snap.docs.length === 10);
          } else {
              if (!isLoadMore) setPurchaseLogs([]);
              setPurchaseLogsHasMore(false);
          }
      } catch (err) { console.error("Fetch Error:", err); } finally { setPurchaseLogsLoading(false); }
  };


  // PAYMENT STATES
  const [pointModalOpen, setPointModalOpen] = useState(false);
  const [payStep, setPayStep] = useState<'menu' | 'providers' | 'form' | 'history'>('menu');
  const [selectedProvider, setSelectedProvider] = useState<any>(null);
  const [idCodeInput, setIdCodeInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [loadingMyHistory, setLoadingMyHistory] = useState(false);
  const lastMyHistoryFetchRef = useRef<{ username: string; time: number }>({ username: '', time: 0 });

  const fetchMyPointHistory = async (force = false) => {
    if (!currentUser || currentUser.role === 'admin') return;
    if (
      !force &&
      lastMyHistoryFetchRef.current.username === currentUser.username &&
      Date.now() - lastMyHistoryFetchRef.current.time < 60000
    ) {
      return;
    }
    setLoadingMyHistory(true);
    try {
      let userHistory: PointRequest[] = [];
      try {
        const indexedQ = query(
          collection(db, "PointRequests"),
          where("username", "==", currentUser.username),
          orderBy("date", "desc"),
          limit(30)
        );
        const snap = await getDocs(indexedQ);
        userHistory = snap.docs.map(d => d.data() as PointRequest);
      } catch {
        // Composite Index မဆောက်ရသေးပါက Error မတက်ဘဲ Fallback ဖြင့် အလုပ်လုပ်မည်
        const fallbackSnap = await getDocs(
          query(collection(db, "PointRequests"), where("username", "==", currentUser.username))
        );
        userHistory = fallbackSnap.docs
          .map(d => d.data() as PointRequest)
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .slice(0, 30);
      }
      setPointRequests(userHistory);
      lastMyHistoryFetchRef.current = { username: currentUser.username, time: Date.now() };
    } catch (error) {
      console.error("Point History Fetch Error:", error);
    } finally {
      setLoadingMyHistory(false);
    }
  };

  // CONTENT STATES
  const [selectedShow, setSelectedShow] = useState<VideoCardData | null>(null);
  const [miniVipModalShow, setMiniVipModalShow] = useState<{show: VideoCardData, ep: EpisodeData, epIndex: number} | null>(null);
  const [vipModalShow, setVipModalShow] = useState<VideoCardData | null>(null);
  const [scheduleAlert, setScheduleAlert] = useState<{isOpen: boolean, date: string, show: VideoCardData} | null>(null);
  const [platformSelectModal, setPlatformSelectModal] = useState<{ep: EpisodeData, show: VideoCardData} | null>(null);
  const [freePrivateModal, setFreePrivateModal] = useState<{epLabel: string, postUrl: string, inviteUrl: string, channelName: string} | null>(null);

  const extractPrivateChannelId = (raw: string) => {
    const s = (raw || '').trim();
    const m = s.match(/t\.me\/c\/(\d+)/i);
    if (m) return m[1];
    return s.replace(/^-100/, '').replace(/\D/g, '');
  };

  const longSeriesLogCooldownRef = useRef<Record<string, number>>({});

  const logLongSeriesWatch = (
    show: VideoCardData | null | undefined,
    epLabel: string,
    platform: string,
    watchType: string,
    points: number = 0
  ) => {
    try {
      if (!show || show.seriesType === 'mini') return;
      if (!LONG_SERIES_LOG_URL || LONG_SERIES_LOG_URL.includes('YOUR_NEW_DEPLOY_ID')) return;

      const uname = currentUser?.username || 'Guest';
      const safePts = Math.max(0, Number(points) || 0);
      const dedupKey = `${uname}_${show.id}_${epLabel}_${watchType}_${safePts}`;
      const now = Date.now();
      if (longSeriesLogCooldownRef.current[dedupKey] && now - longSeriesLogCooldownRef.current[dedupKey] < 5000) {
        return;
      }
      longSeriesLogCooldownRef.current[dedupKey] = now;

      fetch(LONG_SERIES_LOG_URL, {
        method: 'POST',
        mode: 'no-cors',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          secret: LONG_SERIES_LOG_SECRET,
          username: uname,
          show_id: show.id,
          show_title: show.title_mm || show.title_en || show.id,
          category: show.category || '-',
          ep_label: epLabel || '-',
          platform: platform || 'Telegram',
          watch_type: watchType || 'Free',
          points: safePts
        })
      }).catch(() => {});
    } catch {}
  };

  // 🌟 Website မှ ဇာတ်ကားအမည်နှင့် အပိုင်း Link များကို 5-in-1 Web App ဆီ ပို့ပေးခြင်း (0 Firebase Read/Write/Bandwidth)
  const syncShowEpisodeLinksToGas = (showObj: VideoCardData) => {
    try {
      if (!showObj || !showObj.id) return;
      if (!LONG_SERIES_LOG_URL || LONG_SERIES_LOG_URL.includes('YOUR_NEW_DEPLOY_ID')) return;
      const originBase = (typeof window !== 'undefined' && window.location)
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://jbsehunjae.com/';
      const cleanBase = originBase.endsWith('/') ? originBase : `${originBase}/`;

      fetch(LONG_SERIES_LOG_URL, {
        method: 'POST',
        mode: 'no-cors',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          secret: LONG_SERIES_LOG_SECRET,
          action: 'sync_show_links',
          show_id: showObj.id,
          title_en: showObj.title_en || '',
          title_mm: showObj.title_mm || '',
          category: showObj.category || 'All',
          series_type: showObj.seriesType || 'long',
          total_episodes: showObj.totalEpisodes ?? (showObj.episodes?.length || 0),
          website_url: `${cleanBase}?show=${showObj.id}`,
          updated_at: showObj.updatedAt || new Date().toISOString(),
          episodes: (showObj.episodes || []).map((ep, idx) => ({
            epLabel: ep.epLabel || `EP ${idx + 1}`,
            links: Array.isArray(ep.links) ? ep.links : []
          }))
        })
      }).catch(() => {});
    } catch {}
  };

  // 🌟 Website မှ ဇာတ်ကား Poster + ခေါင်းစဉ်/Description + Website Link ကို 5-in-1 Quick Poster ဆီ တန်းပို့ခြင်း (0 Extra Writes)
  const handleSendShowToQuickPoster = async (showObj: VideoCardData, preOpenedWin?: Window | null) => {
    try {
      if (!showObj || !showObj.id) return;
      if (!LONG_SERIES_LOG_URL || LONG_SERIES_LOG_URL.includes('YOUR_NEW_DEPLOY_ID')) {
        showToast(lang === 'en' ? '5-in-1 Web App URL is not configured.' : '5-in-1 Web App URL မချိတ်ရသေးပါ။');
        return;
      }

      // Popup Blocker မတားစေရန် ခလုတ်နှိပ်ချိန်ချက်ချင်း Tab ဖွင့်ထားမည်
      const quickWin = preOpenedWin || window.open('about:blank', '_blank');
      if (quickWin) {
        try {
          quickWin.document.title = 'Opening 5-in-1 Quick Poster...';
          quickWin.document.body.innerHTML =
            '<div style="font-family:sans-serif;padding:40px;text-align:center;color:#0f2942;"><h3>📢 5-in-1 Quick Poster ဆီ ပို့နေပါသည်...</h3><p>ခဏစောင့်ပေးပါ...</p></div>';
        } catch {}
      }

      // Lite Card ဖြစ်ပြီး Description မပါသေးမှသာ Cache (သို့) 1 Read ဖြင့် ယူမည် (Full Show ဆိုလျှင် 0 Reads!)
      let targetShow = showObj;
      if (showObj.isLite && !showObj.description && !showObj.description_en) {
        const cached = showDetailCacheRef.current[showObj.id];
        if (cached && Date.now() - cached.timestamp < 10 * 60 * 1000) {
          targetShow = cached.show;
        } else {
          try {
            const snap = await getDoc(doc(db, "Shows", showObj.id));
            if (snap.exists()) {
              targetShow = snap.data() as VideoCardData;
              showDetailCacheRef.current[showObj.id] = { show: targetShow, timestamp: Date.now() };
              setShows(prev => prev.map(x => (x.id === targetShow.id ? targetShow : x)));
            }
          } catch {}
        }
      }

      const originBase = (typeof window !== 'undefined' && window.location)
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://jbsehunjae.com/';
      const cleanBase = originBase.endsWith('/') ? originBase : `${originBase}/`;
      const websiteUrl = `${cleanBase}?show=${targetShow.id}`;

      const mmTitle = (targetShow.title_mm || '').trim();
      const enTitle = (targetShow.title_en || '').trim();
      const titleLine = (mmTitle && enTitle && mmTitle !== enTitle)
        ? `${mmTitle} (${enTitle})`
        : (mmTitle || enTitle);
      const descText = (targetShow.description || targetShow.description_en || '').trim();
      const captionText = [titleLine, descText].filter(Boolean).join('\n\n');
      const posterUrl = (targetShow.image || '').trim();
      const draftId = `qd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      await fetch(LONG_SERIES_LOG_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          secret: LONG_SERIES_LOG_SECRET,
          action: 'save_quick_draft',
          draft_id: draftId,
          mediaType: posterUrl ? 'photo' : 'text',
          fileId: posterUrl,
          caption: captionText,
          watchUrl: websiteUrl,
          watchLabel: '🎬 အစအဆုံး ကြည့်ရန်',
          showId: targetShow.id
        })
      });

      const qpLang = lang === 'mm' ? 'my' : 'en';
      const extraFileParam = (posterUrl && posterUrl.length < 300) ? `&fileId=${encodeURIComponent(posterUrl)}` : '';
      const targetUrl = `${LONG_SERIES_LOG_URL}?page=quick&lang=${qpLang}&draftId=${encodeURIComponent(draftId)}&watchUrl=${encodeURIComponent(websiteUrl)}${extraFileParam}&mediaType=${posterUrl ? 'photo' : 'text'}`;
      if (quickWin && !quickWin.closed) {
        quickWin.location.href = targetUrl;
      } else {
        window.open(targetUrl, '_blank');
      }
      showToast(lang === 'en' ? 'Sent to 5-in-1 Quick Poster ✓' : '5-in-1 Quick Poster ဆီ ပို့ဖွင့်ပြီးပါပြီ ✓');
    } catch (err) {
      console.error('Send to Quick Poster error:', err);
      showToast(lang === 'en' ? 'Failed to open Quick Poster.' : 'Quick Poster ဆီ ပို့ရာတွင် အမှားအယွင်းရှိနေပါသည်။');
    }
  };

  // Upload / Edit Form Save Helper (Save Only သို့မဟုတ် Save + Send to Quick Poster)
  const handleSaveUploadContent = async (sendToQuickAfterSave = false) => {
    if (!newVideo.title_en && !newVideo.title_mm) {
      showToast(lang === 'en' ? 'Please enter a title first.' : 'ခေါင်းစဉ် အရင်ထည့်ပေးပါ။');
      return;
    }

    const quickWin = sendToQuickAfterSave ? window.open('about:blank', '_blank') : null;
    if (quickWin) {
      try {
        quickWin.document.title = 'Saving & Opening 5-in-1 Quick Poster...';
        quickWin.document.body.innerHTML =
          '<div style="font-family:sans-serif;padding:40px;text-align:center;color:#0f2942;"><h3>💾 Website တွင် သိမ်းပြီး 5-in-1 Quick Poster ဆီ ပို့နေပါသည်...</h3><p>ခဏစောင့်ပေးပါ...</p></div>';
      } catch {}
    }

    const generateKeywords = (str1: string, str2: string) => {
      const result = new Set<string>();
      const addSubstrings = (s: string) => {
        const clean = s.toLowerCase().replace(/\s+/g, '');
        if (!clean) return;
        result.add(clean);
        const truncated = clean.substring(0, 35);
        for (let i = 0; i < truncated.length; i++) {
          const maxLen = Math.min(truncated.length, i + 15);
          for (let j = i + 1; j <= maxLen; j++) {
            result.add(truncated.substring(i, j));
          }
        }
      };
      if (str1) addSubstrings(str1);
      if (str2) addSubstrings(str2);
      return Array.from(result);
    };

    const cleanDescEn = (newVideo.description_en || '').trim();
    const itemToSave: VideoCardData = {
      id: editingShowId || `vid-${Date.now()}`,
      title_en: newVideo.title_en || '', title_mm: newVideo.title_mm || '',
      image: newVideo.image || 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=700',
      category: newVideo.category || categories[0], description: newVideo.description || '',
      ...(cleanDescEn ? { description_en: cleanDescEn } : {}),
      totalEpisodes: newVideo.totalEpisodes ?? 0, episodes: newVideo.episodes || [],
      vipTelegramLink: (newVideo.seriesType === 'mini') ? '' : (newVideo.vipTelegramLink || ''),
      seriesType: newVideo.seriesType || 'long', pointsPerEp: newVideo.pointsPerEp ?? 20,
      updatedAt: new Date().toISOString(),
      searchKeywords: generateKeywords(newVideo.title_en || '', newVideo.title_mm || '')
    };

    isSyncing.current = true;

    try {
      await setDoc(doc(db, "Shows", itemToSave.id), itemToSave);
      syncShowEpisodeLinksToGas(itemToSave as VideoCardData);
      categoryCacheRef.current = {};
      showDetailCacheRef.current = {};
      await refreshLatestShowsDoc();

      if (editingShowId) {
        const updatedShows = [itemToSave, ...shows.filter(s => s.id !== editingShowId)];
        setShows(updatedShows);
        setEditingShowId(null);
      } else {
        const updatedShows = [itemToSave, ...shows];
        setShows(updatedShows);
      }

      showToast(t.msgUploaded);
      setNewVideo({episodes:[], title_en: '', title_mm: '', vipTelegramLink: '', pointsPerEp: 20});
      setUploadWizardStep(1);
      setUploadShowAll(false);
      setAdminActiveTab('uploaded_content');
      window.scrollTo({top:0, behavior: 'smooth'});

      if (sendToQuickAfterSave) {
        await handleSendShowToQuickPoster(itemToSave as VideoCardData, quickWin);
      }
    } catch (error) {
      console.error("Error uploading content: ", error);
      if (quickWin && !quickWin.closed) {
        try { quickWin.close(); } catch {}
      }
    } finally {
      isSyncing.current = false;
    }
  };

  // Admin မှ ရှိပြီးသား ဇာတ်ကားဟောင်းများအားလုံးကို 5-in-1 Web App ဆီ တစ်ကြိမ်တည်း Sync ပို့ရန် (Manual 1-Click)
  const handleSyncAllShowsTo5in1 = () => {
    if (isSyncingAllLinks) return;
    setConfirmModal({
      message: lang === 'en'
        ? 'Sync all shows and their episode links from Database to the 5-in-1 Web App now?'
        : 'Database ထဲရှိ ဇာတ်ကားဟောင်းအားလုံး၏ အပိုင်း Link များကို 5-in-1 Web App ဆီ တစ်ခါတည်း ပို့သိမ်းမည်မှာ သေချာပါသလား?',
      onConfirm: async () => {
        setIsSyncingAllLinks(true);
        try {
          const allSnap = await getDocs(collection(db, "Shows"));
          const originBase = (typeof window !== 'undefined' && window.location)
            ? `${window.location.origin}${window.location.pathname}`
            : 'https://jbsehunjae.com/';
          const cleanBase = originBase.endsWith('/') ? originBase : `${originBase}/`;

          const payloadShows = allSnap.docs.map(d => {
            const s = d.data() as VideoCardData;
            return {
              show_id: s.id || d.id,
              title_en: s.title_en || '',
              title_mm: s.title_mm || '',
              category: s.category || 'All',
              series_type: s.seriesType || 'long',
              total_episodes: s.totalEpisodes ?? (s.episodes?.length || 0),
              website_url: `${cleanBase}?show=${s.id || d.id}`,
              updated_at: s.updatedAt || new Date().toISOString(),
              episodes: (s.episodes || []).map((ep, idx) => ({
                epLabel: ep.epLabel || `EP ${idx + 1}`,
                links: Array.isArray(ep.links) ? ep.links : []
              }))
            };
          });

          const chunkSize = 15;
          for (let i = 0; i < payloadShows.length; i += chunkSize) {
            const batch = payloadShows.slice(i, i + chunkSize);
            await fetch(LONG_SERIES_LOG_URL, {
              method: 'POST',
              mode: 'no-cors',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                secret: LONG_SERIES_LOG_SECRET,
                action: 'sync_show_links_batch',
                shows: batch
              })
            }).catch(() => {});
          }

          showToast(
            lang === 'en'
              ? `Synced ${payloadShows.length} show(s) to 5-in-1 Web App ✓`
              : `ဇာတ်ကား (${payloadShows.length}) ကား၏ Link များကို 5-in-1 Web App ဆီ ပို့ပြီးပါပြီ ✓`
          );
        } catch (err) {
          console.error("Batch sync shows to 5-in-1 error:", err);
          showToast(lang === 'en' ? 'Sync failed. Please try again.' : 'Sync ပို့ရာတွင် အမှားအယွင်းရှိနေပါသည်။');
        } finally {
          setIsSyncingAllLinks(false);
        }
      }
    });
  };

  // User Personal Notification Helpers (Stored inside Users/{username} -> 0 extra reads!)
  const handleUserPersonalNotiClick = async (noti: UserNotificationItem) => {
    setNotiDropdownOpen(false);
    setUserMenuOpen(false);
    setUserNotiDetailModal({ ...noti, isRead: true });

    if (!currentUser || noti.isRead) return;
    const updatedList = (currentUser.userNotifications || []).map(x =>
      x.id === noti.id ? { ...x, isRead: true } : x
    );
    const updatedUser = { ...currentUser, userNotifications: updatedList };
    setCurrentUser(updatedUser);
    setUsers(prev => prev.map(u => u.username === currentUser.username ? updatedUser : u));
    try {
      await setDoc(doc(db, "Users", currentUser.username), { userNotifications: updatedList }, { merge: true });
    } catch (e) {
      console.error("Mark user noti read error:", e);
    }
  };

  const handleMarkAllUserNotisRead = async () => {
    if (!currentUser) return;
    const list = currentUser.userNotifications || [];
    if (!list.some(x => !x.isRead)) return;
    const updatedList = list.map(x => ({ ...x, isRead: true }));
    const updatedUser = { ...currentUser, userNotifications: updatedList };
    setCurrentUser(updatedUser);
    setUsers(prev => prev.map(u => u.username === currentUser.username ? updatedUser : u));
    try {
      await setDoc(doc(db, "Users", currentUser.username), { userNotifications: updatedList }, { merge: true });
    } catch (e) {
      console.error("Mark all user notis read error:", e);
    }
  };

  const showLatestUnreadDepositModal = (user: UserData | null | undefined) => {
    if (!user || user.role === 'admin') return;
    const list = Array.isArray(user.userNotifications) ? user.userNotifications : [];
    const unreadDeposits = list
      .filter(n => !n.isRead && (n.type === 'point_approve' || n.type === 'point_reject'))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    if (unreadDeposits.length > 0) {
      setUserNotiDetailModal({ ...unreadDeposits[0], fromAutoPopup: true });
    }
  };

  const handleConfirmReadUserNoti = async () => {
    const activeNoti = userNotiDetailModal;
    setUserNotiDetailModal(null);
    if (!currentUser || !activeNoti) return;
    const list = Array.isArray(currentUser.userNotifications) ? currentUser.userNotifications : [];
    const markAll = Boolean(activeNoti.fromAutoPopup);
    const hasUnread = markAll
      ? list.some(x => !x.isRead)
      : list.some(x => x.id === activeNoti.id && !x.isRead);
    if (!hasUnread) return;
    const updatedList = list.map(x =>
      (markAll || x.id === activeNoti.id) ? { ...x, isRead: true } : x
    );
    const updatedUser = { ...currentUser, userNotifications: updatedList };
    setCurrentUser(updatedUser);
    setUsers(prev => prev.map(u => u.username === currentUser.username ? updatedUser : u));
    try {
      await setDoc(doc(db, "Users", currentUser.username), { userNotifications: updatedList }, { merge: true });
    } catch (e) {
      console.error("Confirm read user noti error:", e);
    }
  };

  const openPointReviewModal = (req: PointRequest) => {
    setReviewPointModal(req);
    setReviewPointForm({
      idCode: editIdCodes[req.id] !== undefined ? editIdCodes[req.id] : (req.idCode || ''),
      amount: String(approveAmounts[req.id] !== undefined && approveAmounts[req.id] > 0 ? approveAmounts[req.id] : (req.requestedAmount ?? '')),
      remark: approveRemarks[req.id] || ''
    });
  };

  const handleApprovePointFromModal = async () => {
    if (!reviewPointModal) return;
    const req = reviewPointModal;
    if (processingReqRef.current[req.id]) return;

    const amount = Number(reviewPointForm.amount);
    const finalIdCode = reviewPointForm.idCode.trim() || req.idCode;
    const finalRemark = reviewPointForm.remark.trim();
    if (!amount || amount <= 0) {
      return setAlertModal({ message: lang === 'en' ? 'Please enter a valid amount.' : 'Point ပမာဏ မှန်ကန်စွာ ထည့်ပေးပါ။' });
    }

    processingReqRef.current[req.id] = true;
    setProcessingReqIds(prev => ({ ...prev, [req.id]: true }));
    isSyncing.current = true;

    try {
      const targetUsername = req.username.trim();
      const userRef = doc(db, "Users", targetUsername);
      const reqRef = doc(db, "PointRequests", req.id);
      let updatedUserForUI: UserData | null = null;
      let updatedReqObj: PointRequest | null = null;

      await runTransaction(db, async (transaction) => {
        const [userSnap, reqSnap] = await Promise.all([
          transaction.get(userRef),
          transaction.get(reqRef)
        ]);
        if (!userSnap.exists()) {
          throw new Error("USER_NOT_FOUND");
        }
        if (reqSnap.exists() && reqSnap.data().status === 'approved') {
          throw new Error("ALREADY_APPROVED");
        }
        const userData = userSnap.data() as UserData;
        const newBalance = (Number(userData.points) || 0) + amount;
        const approveNoti: UserNotificationItem = {
          id: `un_${Date.now()}_${req.id}`,
          type: 'point_approve',
          title: '✅ ငွေသွင်းခြင်း အောင်မြင်ပါသည်',
          message: `+${amount} PTS ထည့်သွင်းပေးပြီးပါပြီ။ လက်ကျန်: ${newBalance} PTS`,
          remark: finalRemark || '',
          amount: amount,
          remainingBalance: newBalance,
          provider: req.provider,
          idCode: finalIdCode,
          date: new Date().toISOString(),
          isRead: false
        };
        const existingNotis = Array.isArray(userData.userNotifications) ? userData.userNotifications : [];
        const updatedUserNotis = [approveNoti, ...existingNotis].slice(0, 15);
        updatedUserForUI = { ...userData, points: newBalance, userNotifications: updatedUserNotis };
        updatedReqObj = {
          ...req,
          idCode: finalIdCode,
          status: 'approved',
          amount: amount,
          requestedAmount: req.requestedAmount || amount,
          remark: finalRemark,
          remainingBalance: newBalance
        };
        transaction.update(userRef, { points: newBalance, userNotifications: updatedUserNotis });
        transaction.set(reqRef, updatedReqObj);
      });

      if (updatedUserForUI && updatedReqObj) {
        const finalUser = updatedUserForUI as UserData;
        const finalReq = updatedReqObj as PointRequest;
        setUsers(prevUsers => prevUsers.some(u => u.username === finalUser.username) ? prevUsers.map(u => u.username === finalUser.username ? finalUser : u) : [finalUser, ...prevUsers]);
        if (currentUser?.username === finalUser.username) setCurrentUser(finalUser);
        if (userDetailModal?.username === finalUser.username) setUserDetailModal(finalUser);
        setPointRequests(prev => prev.map(p => p.id === req.id ? finalReq : p));
        setApproveAmounts(prev => { const next = { ...prev }; delete next[req.id]; return next; });
        setApproveRemarks(prev => { const next = { ...prev }; delete next[req.id]; return next; });
        setEditIdCodes(prev => { const next = { ...prev }; delete next[req.id]; return next; });
        setReviewPointModal(null);
        await updatePointStats(req.provider, 1, amount);
        showToast(`${amount} ${t.msgApproved}`);
      }
    } catch (error: any) {
      console.error("Error approving points: ", error);
      if (error?.message === "USER_NOT_FOUND") {
        setAlertModal({ message: `Error: "${req.username}" ကို Users Database တွင် ရှာမတွေ့ပါ။` });
      } else if (error?.message === "ALREADY_APPROVED") {
        setReviewPointModal(null);
        showToast("ဤ Request ကို အတည်ပြုပြီးသား ဖြစ်ပါသည်။");
      } else {
        setAlertModal({ message: "Point ထည့်ပေးရာတွင် အင်တာနက် သို့မဟုတ် Database အမှားဖြစ်ပေါ်နေပါသည်။ ပြန်လည်ကြိုးစားပါ။" });
      }
    } finally {
      processingReqRef.current[req.id] = false;
      setProcessingReqIds(prev => ({ ...prev, [req.id]: false }));
      isSyncing.current = false;
    }
  };

  const handleRejectPointFromModal = async () => {
    if (!reviewPointModal) return;
    const req = reviewPointModal;
    if (processingReqRef.current[req.id]) return;

    const cleanReason = reviewPointForm.remark.trim();
    if (!cleanReason) {
      return setAlertModal({
        message: lang === 'en'
          ? 'Please enter a rejection reason (Remark) before rejecting.'
          : 'ပယ်ဖျက်ရသည့် အကြောင်းရင်း (Remark) ကို မဖြစ်မနေ ရေးထည့်ပေးပါ။'
      });
    }

    const finalIdCode = reviewPointForm.idCode.trim() || req.idCode;
    processingReqRef.current[req.id] = true;
    setProcessingReqIds(prev => ({ ...prev, [req.id]: true }));

    try {
      const rejectedReq: PointRequest = {
        ...req,
        idCode: finalIdCode,
        status: 'rejected',
        remark: cleanReason
      };
      const userRef = doc(db, "Users", req.username.trim());
      let updatedUserForUI: UserData | null = null;
      await runTransaction(db, async (transaction) => {
        const userSnap = await transaction.get(userRef);
        transaction.set(doc(db, "PointRequests", req.id), rejectedReq);
        if (userSnap.exists()) {
          const userData = userSnap.data() as UserData;
          const rejectNoti: UserNotificationItem = {
            id: `un_${Date.now()}_${req.id}`,
            type: 'point_reject',
            title: '❌ ငွေသွင်းမှု ပယ်ဖျက်ခံရပါသည်',
            message: `${req.provider} (ID: ${finalIdCode}) ငွေသွင်းတောင်းဆိုမှုအား Admin မှ ပယ်ဖျက်လိုက်ပါသည်။`,
            remark: cleanReason,
            amount: Number(req.requestedAmount || 0) || undefined,
            provider: req.provider,
            idCode: finalIdCode,
            date: new Date().toISOString(),
            isRead: false
          };
          const existingNotis = Array.isArray(userData.userNotifications) ? userData.userNotifications : [];
          const updatedUserNotis = [rejectNoti, ...existingNotis].slice(0, 15);
          updatedUserForUI = { ...userData, userNotifications: updatedUserNotis };
          transaction.update(userRef, { userNotifications: updatedUserNotis });
        }
      });
      if (updatedUserForUI) {
        const finalUser = updatedUserForUI as UserData;
        setUsers(prevUsers => prevUsers.map(u => u.username === finalUser.username ? finalUser : u));
        if (currentUser?.username === finalUser.username) setCurrentUser(finalUser);
      }
      setPointRequests(prev => prev.map(p => p.id === req.id ? rejectedReq : p));
      setApproveAmounts(prev => { const next = { ...prev }; delete next[req.id]; return next; });
      setApproveRemarks(prev => { const next = { ...prev }; delete next[req.id]; return next; });
      setEditIdCodes(prev => { const next = { ...prev }; delete next[req.id]; return next; });
      setReviewPointModal(null);
      showToast("Request Rejected");
    } catch (err) {
      console.error("Reject error:", err);
      setAlertModal({ message: "Reject လုပ်ရာတွင် အမှားအယွင်းဖြစ်ပေါ်နေပါသည်။" });
    } finally {
      processingReqRef.current[req.id] = false;
      setProcessingReqIds(prev => ({ ...prev, [req.id]: false }));
    }
  };

  const handleOpenEpisodeLink = (
    url: string,
    epLabel: string,
    show?: VideoCardData | null,
    platform?: string,
    watchType?: string
  ) => {
    const cleanUrl = (url || '').trim();
    if (!cleanUrl) return;
    const match = cleanUrl.match(/t\.me\/c\/(\d+)\/\d+/i);
    if (match) {
      const chId = match[1];
      const list = siteConfig.freePrivateChannels || [];
      const freeCh = list.find(c => extractPrivateChannelId(c.channelId) === chId);
      if (freeCh && freeCh.inviteUrl) {
        logLongSeriesWatch(show, epLabel, platform || 'Telegram', `Free Private (${freeCh.name || chId})`);
        setFreePrivateModal({
          epLabel,
          postUrl: cleanUrl,
          inviteUrl: freeCh.inviteUrl.trim(),
          channelName: freeCh.name || 'Free Private Channel'
        });
        return;
      }
    }
    logLongSeriesWatch(show, epLabel, platform || 'Link', watchType || 'Free');
    window.open(cleanUrl, '_blank');
  };

  // USER DETAIL MODAL HISTORY STATES
  const [userDetailSearch, setUserDetailSearch] = useState('');
  const [userDetailDateFrom, setUserDetailDateFrom] = useState('');
  const [userDetailDateTo, setUserDetailDateTo] = useState('');
  const [userDetailTypeFilter, setUserDetailTypeFilter] = useState('All'); 
  const [userDetailHistoryPage, setUserDetailHistoryPage] = useState(1);
  const [userDetailHistoryPerPage, setUserDetailHistoryPerPage] = useState(10);

  // ADMIN STATES
  const [adminDashboardOpen, setAdminDashboardOpen] = useState(false);
  const [adminActiveTab, setAdminActiveTab] = useState<'dashboard' | 'users' | 'points' | 'history' | 'logs' | 'settings' | 'promo' | 'faq' | 'upload' | 'uploaded_content'>('dashboard');
  // Admin UI-only States (0% Firebase Read/Write)
  const [activeSettingsSection, setActiveSettingsSection] = useState<'menu' | 'payments' | 'contacts' | 'categories' | 'freeChannels' | 'platforms' | 'marquee' | 'depositGuide' | 'notice'>('menu');
  const [uploadWizardStep, setUploadWizardStep] = useState<number>(1);
  const [uploadShowAll, setUploadShowAll] = useState<boolean>(false);
  const [epAutoIntervalVal, setEpAutoIntervalVal] = useState<number>(1);
  const [epAutoIntervalUnit, setEpAutoIntervalUnit] = useState<'minutes' | 'hours' | 'days'>('days');

  const [dashDateFrom, setDashDateFrom] = useState('');
  const [dashDateTo, setDashDateTo] = useState('');
  const [dashFilteredReqs, setDashFilteredReqs] = useState<PointRequest[] | null>(null);
  const [isLoadingDashDate, setIsLoadingDashDate] = useState(false);

  useEffect(() => {
    if (!dashDateFrom && !dashDateTo) {
      setDashFilteredReqs(null);
      return;
    }
    const timer = setTimeout(async () => {
      setIsLoadingDashDate(true);
      try {
        const startStr = dashDateFrom || dashDateTo;
        const endStr = dashDateTo || dashDateFrom;
        const [sy, sm, sd] = startStr.split('-').map(Number);
        const [ey, em, ed] = endStr.split('-').map(Number);
        const fromD = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
        const toD = new Date(ey, em - 1, ed, 23, 59, 59, 999);

        const q = query(
          collection(db, "PointRequests"),
          where("date", ">=", fromD.toISOString()),
          where("date", "<=", toD.toISOString())
        );
        const snap = await getDocs(q);
        const results = snap.docs
          .map(d => d.data() as PointRequest)
          .filter(r => r.status === 'approved');
        setDashFilteredReqs(results);
      } catch (err) {
        console.error("Dashboard date filter error:", err);
      } finally {
        setIsLoadingDashDate(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [dashDateFrom, dashDateTo]);
  const [adminUserSearch, setAdminUserSearch] = useState('');
  const [adminPointSearch, setAdminPointSearch] = useState('');
  const [adminHistorySearch, setAdminHistorySearch] = useState('');
  const [adminLogSearch, setAdminLogSearch] = useState('');
  const [adminUploadedSearch, setAdminUploadedSearch] = useState('');
  const [adminPromoSearch, setAdminPromoSearch] = useState('');
  const [adminFaqSearch, setAdminFaqSearch] = useState('');
  const [approveAmounts, setApproveAmounts] = useState<Record<string, number>>({});
  const [approveRemarks, setApproveRemarks] = useState<Record<string, string>>({});
  const [userNotiDetailModal, setUserNotiDetailModal] = useState<(UserNotificationItem & { fromAutoPopup?: boolean }) | null>(null);
  const [isSyncingAllLinks, setIsSyncingAllLinks] = useState(false);
  const [reviewPointModal, setReviewPointModal] = useState<PointRequest | null>(null);
  const [reviewPointForm, setReviewPointForm] = useState<{ idCode: string; amount: string; remark: string }>({ idCode: '', amount: '', remark: '' });
  const [editIdCodes, setEditIdCodes] = useState<Record<string, string>>({});
  const [isSubmittingPoint, setIsSubmittingPoint] = useState(false);
  const isSubmittingPointRef = useRef(false);
  const [processingReqIds, setProcessingReqIds] = useState<Record<string, boolean>>({});
  const processingReqRef = useRef<Record<string, boolean>>({});
  const [isBuyingVip, setIsBuyingVip] = useState(false);
  const isBuyingVipRef = useRef(false);
  const [editUserModal, setEditUserModal] = useState<{isOpen: boolean, mode: 'create'|'edit', oldUsername?: string}>({isOpen: false, mode: 'create'});
  const [editUserForm, setEditUserForm] = useState<UserData>({username: '', email: '', password: '', role: 'user', points: 0, vip: false, unlockedShows: [], createdAt: '', lastLoginAt: '', pointHistory: []});
  const [editUserRemark, setEditUserRemark] = useState(''); 
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [editingFaqId, setEditingFaqId] = useState<string | null>(null);
  const [editingShowId, setEditingShowId] = useState<string | null>(null);
  const [newPromo, setNewPromo] = useState<Partial<PromoItem>>({ title_en: '', body_en: '', title_mm: '', body_mm: '', image: '' });
  const [newFaq, setNewFaq] = useState({ title_en: '', body_en: '', title_mm: '', body_mm: '' });
  const [newVideo, setNewVideo] = useState<Partial<VideoCardData>>({ episodes: [], title_en: '', title_mm: '', pointsPerEp: 20 });
  const [epCount, setEpCount] = useState(1);
  const [newCategory, setNewCategory] = useState('');
  const [newPlatform, setNewPlatform] = useState('');
  const [newProvider, setNewProvider] = useState({ name: '', type: 'banks', accountNo: '', logo: '' });
  const [newSocialLink, setNewSocialLink] = useState({ platform: '', url: '', logo: '' });
  const [newFreeChannel, setNewFreeChannel] = useState({ channelId: '', name: '', inviteUrl: '' });

  // REUSABLE MODALS
  const [alertModal, setAlertModal] = useState<{message: string, actionText?: string, onAction?: () => void} | null>(null);
  const [confirmModal, setConfirmModal] = useState<{message?: string, onConfirm: () => void} | null>(null);
  const [promptModal, setPromptModal] = useState<{title: string, placeholder: string, onSubmit: (val: string) => void} | null>(null);
  const [promptInputValue, setPromptInputValue] = useState('');

  // PAGINATION & FILTERS
  const [usersPage, setUsersPage] = useState(1);
  const [usersPerPage, setUsersPerPage] = useState(10);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPerPage, setHistoryPerPage] = useState(10);
  const [showsPage, setShowsPage] = useState(1);
  const [showsPerPage, setShowsPerPage] = useState(12);
  const [adminLogPage, setAdminLogPage] = useState(1);
  const [adminLogPerPage, setAdminLogPerPage] = useState(10);
  const [pointsSpentPage, setPointsSpentPage] = useState(1);
  const [pointsSpentPerPage, setPointsSpentPerPage] = useState(10);
  const [methodDetailPage, setMethodDetailPage] = useState(1);
  const [methodDetailPerPage, setMethodDetailPerPage] = useState(10);
  const [userPointsPage, setUserPointsPage] = useState(1);
  const [userPointsPerPage, setUserPointsPerPage] = useState(10);
  const [freeChannelsSearch, setFreeChannelsSearch] = useState('');
  const [freeChannelsPage, setFreeChannelsPage] = useState(1);
  const [freeChannelsPerPage, setFreeChannelsPerPage] = useState(10);
  
  const [bulkDeleteDateFrom, setBulkDeleteDateFrom] = useState('');
  const [bulkDeleteDateTo, setBulkDeleteDateTo] = useState('');
  const [bulkDeleteRecords, setBulkDeleteRecords] = useState<PointRequest[]>([]);
  const [isLoadingBulkDelete, setIsLoadingBulkDelete] = useState(false);
  const [isLoadingAllHistory, setIsLoadingAllHistory] = useState(false);

  const handleLoadAllHistory = async () => {
    setIsLoadingAllHistory(true);
    try {
      const snap = await getDocs(query(collection(db, "PointRequests"), orderBy("date", "desc")));
      setPointRequests(snap.docs.map(d => d.data() as PointRequest));
      setBulkDeleteDateFrom('');
      setBulkDeleteDateTo('');
      setHistoryPage(1);
      showToast(`ငွေသွင်းမှတ်တမ်း စုစုပေါင်း (${snap.docs.length}) ခု ဆွဲယူပြီးပါပြီ။`);
    } catch (error) {
      console.error("Load all history error:", error);
      showToast("မှတ်တမ်းအားလုံး ဆွဲယူရာတွင် အမှားအယွင်းရှိနေပါသည်။");
    } finally {
      setIsLoadingAllHistory(false);
    }
  };

  useEffect(() => {
    if (!bulkDeleteDateFrom || !bulkDeleteDateTo) {
      setBulkDeleteRecords([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsLoadingBulkDelete(true);
      try {
        const [sy, sm, sd] = bulkDeleteDateFrom.split('-').map(Number);
        const [ey, em, ed] = bulkDeleteDateTo.split('-').map(Number);
        const fromD = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
        const toD = new Date(ey, em - 1, ed, 23, 59, 59, 999);

        const q = query(
          collection(db, "PointRequests"),
          where("date", ">=", fromD.toISOString()),
          where("date", "<=", toD.toISOString())
        );
        const snap = await getDocs(q);
        const results = snap.docs
          .map(d => d.data() as PointRequest)
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setBulkDeleteRecords(results);
        setHistoryPage(1);
      } catch (err) {
        console.error("Bulk delete date fetch error:", err);
      } finally {
        setIsLoadingBulkDelete(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [bulkDeleteDateFrom, bulkDeleteDateTo]);
  
  const [adminLogBulkDateFrom, setAdminLogBulkDateFrom] = useState('');
  const [adminLogBulkDateTo, setAdminLogBulkDateTo] = useState('');

  const notiRef = useRef<HTMLDivElement>(null);
  const isSyncing = useRef(false); // NEW: Sync လုပ်နေစဉ် Auto-Save ခဏပိတ်ရန်
  const isReadyToSave = useRef(false); // NEW: Website ပွင့်ခါစ Refresh နှိပ်တိုင်း Auto-save ဖြစ်ခြင်းကို တားရန်

  // ==========================================
  // 2. HELPER FUNCTIONS
  // ==========================================
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const parseEpDateTime = (raw?: string): Date | null => {
    if (!raw) return null;
    const parts = raw.includes('|||') ? raw.split('|||') : raw.split('T');
    const datePart = (parts[0] || '').trim();
    const timePart = (parts[1] || '').trim();
    if (!datePart) return null;
    const dm = datePart.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!dm) return null;
    let hh = 0, mm = 0;
    if (timePart) {
      const tm = timePart.match(/^(\d{1,2}):(\d{1,2})(?:\s*(AM|PM))?$/i);
      if (tm) {
        hh = Number(tm[1]);
        mm = Number(tm[2]);
        const ap = tm[3] ? tm[3].toUpperCase() : '';
        if (ap === 'PM' && hh < 12) hh += 12;
        if (ap === 'AM' && hh === 12) hh = 0;
      }
    }
    const d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), hh, mm, 0);
    return isNaN(d.getTime()) ? null : d;
  };

  const formatEpScheduleObj = (d: Date, hasTime: boolean) => {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const dateISO = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const fd = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    if (!hasTime) {
      return { releaseDateRaw: `${dateISO}|||`, releaseDate: fd };
    }
    let h = d.getHours();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    const timeStr = `${h}:${pad2(d.getMinutes())} ${ampm}`;
    return { releaseDateRaw: `${dateISO}|||${timeStr}`, releaseDate: `${fd} ${timeStr}` };
  };

  const applyAutoScheduleEpisodes = (intervalVal: number, intervalUnit: 'minutes' | 'hours' | 'days', sourceEps?: EpisodeData[]) => {
    const eps = [...(sourceEps || newVideo.episodes || [])];
    if (eps.length < 2) {
      showToast(lang === 'en' ? 'Need at least 2 episodes to auto-fill schedule.' : 'Auto ဖြည့်ရန် အနည်းဆုံး ၂ ပိုင်း ဖန်တီးထားရပါမည်။');
      return;
    }
    const ep1Raw = eps[0]?.releaseDateRaw || '';
    const baseDate = parseEpDateTime(ep1Raw);
    if (!baseDate) {
      showToast(lang === 'en' ? 'Please set EP 1 Date & Time first (e.g. 2026-12-10 and 2:00 AM).' : 'EP 1 ရဲ့ Date နှင့် Time ကို အရင်ထည့်ပေးပါ (ဥပမာ - 10 Dec 2026 / 2:00 AM)။');
      return;
    }
    const rawTimePart = ep1Raw.includes('|||') ? ep1Raw.split('|||')[1].trim() : (ep1Raw.includes('T') ? ep1Raw.split('T')[1].trim() : '');
    const hasTime = Boolean(rawTimePart) || intervalUnit === 'minutes' || intervalUnit === 'hours';
    const stepMs = intervalUnit === 'minutes'
      ? intervalVal * 60 * 1000
      : intervalUnit === 'hours'
      ? intervalVal * 60 * 60 * 1000
      : intervalVal * 24 * 60 * 60 * 1000;

    for (let i = 1; i < eps.length; i++) {
      const nextDate = intervalUnit === 'days'
        ? new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + (i * intervalVal), baseDate.getHours(), baseDate.getMinutes(), 0)
        : new Date(baseDate.getTime() + (i * stepMs));
      const formatted = formatEpScheduleObj(nextDate, hasTime);
      eps[i] = { ...eps[i], releaseDateRaw: formatted.releaseDateRaw, releaseDate: formatted.releaseDate };
    }
    setNewVideo(prev => ({ ...prev, episodes: eps }));
    const unitMm = intervalUnit === 'days' ? 'ရက်' : intervalUnit === 'hours' ? 'နာရီ' : 'မိနစ်';
    showToast(
      lang === 'en'
        ? `Auto-filled schedule for EP 2 → EP ${eps.length} (+${intervalVal} ${intervalUnit}) ✓`
        : `EP 2 မှ EP ${eps.length} အထိ (+${intervalVal} ${unitMm}) Auto ဖြည့်ပြီးပါပြီ ✓`
    );
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    showToast(t.msgCopied);
  };

  const handleDownloadQR = async (url: string, providerName: string) => {
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${providerName}_QR.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
      showToast("QR Code Downloaded!");
    } catch (error) {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${providerName}_QR.png`;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const renderPagination = (currentPage: number, setPage: (p: number) => void, itemsPerPage: number, setItemsPerPage: (p: number) => void, totalItems: number) => {
    const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
    return (
      <div className="flex flex-wrap justify-between items-center mt-4 bg-[#f1f6fb] px-4 py-3 rounded-xl border border-[#c6d6e6] gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#334e68]">
          <span>{lang === 'en' ? 'Show' : 'ပြသရန်'}</span>
          <select value={itemsPerPage} onChange={e => {setItemsPerPage(Number(e.target.value)); setPage(1);}} className="admin-5d-input px-2.5 py-1 text-xs cursor-pointer">
            <option value={10}>10</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span>{lang === 'en' ? 'entries' : 'ခု'}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <button disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="a5d-btn a5d-slate px-3 py-1.5 text-xs">Prev</button>
          <span className="text-xs font-semibold text-[#1e3a5f] px-2">{lang === 'en' ? 'Page' : 'စာမျက်နှာ'} {currentPage} / {totalPages}</span>
          <button disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)} className="a5d-btn a5d-slate px-3 py-1.5 text-xs">Next</button>
        </div>
      </div>
    );
  };

  // ==========================================
  // 3. USE EFFECTS
  // ==========================================
  useEffect(() => {
    setIsClient(true);
    const loadData = async () => {
      try {
        const fetchConfig = async () => {
            const snapConfig = await getDoc(doc(db, "SiteData", "siteConfig"));
            if (snapConfig.exists() && snapConfig.data().data) {
                let loadedData = snapConfig.data().data;
                if (!loadedData.socialLinks) {
                   loadedData.socialLinks = [
                      { id: '1', platform: 'Facebook', url: loadedData.fbLink || '#', logo: '' },
                      { id: '2', platform: 'Telegram', url: loadedData.tgLink || '#', logo: '' },
                      { id: '3', platform: 'Viber', url: loadedData.viberLink || '#', logo: '' }
                   ];
                }
                setSiteConfig(loadedData);
            } else {
                setSiteConfig(DEFAULT_CONFIG);
            }
        };

        const fetchShows = async () => {
            const showsCol = collection(db, "Shows");
            const q = query(showsCol, orderBy("updatedAt", "desc"), limit(10));
            const showsSnap = await getDocs(q);

            if (!showsSnap.empty) {
               const loadedShows = showsSnap.docs.map(d => d.data() as VideoCardData);
               loadedShows.sort((a, b) => {
                  const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : parseInt(a.id.replace('vid-', '')) || 0;
                  const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : parseInt(b.id.replace('vid-', '')) || 0;
                  return timeB - timeA;
               });
               setShows(loadedShows);
               setLastVisible(showsSnap.docs[showsSnap.docs.length - 1]);
               setHasMore(showsSnap.docs.length === 10);
            } else {
               const oldSnap = await getDoc(doc(db, "SiteData", "shows"));
               if (oldSnap.exists() && oldSnap.data().data && oldSnap.data().data.length > 0) {
                  const oldShows = oldSnap.data().data;
                  oldShows.sort((a: any, b: any) => {
                     const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : parseInt(a.id.replace('vid-', '')) || 0;
                     const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : parseInt(b.id.replace('vid-', '')) || 0;
                     return timeB - timeA;
                  });
                  setShows(oldShows.slice(0, 30));
                  oldShows.forEach(async (showItem: VideoCardData) => {
                     await setDoc(doc(db, "Shows", showItem.id), showItem);
                  });
               } else {
                  setShows(INITIAL_SHOWS);
               }
            }
        };


        const fetchPaymentProviders = async () => {
            const providerSnap = await getDoc(doc(db, "SiteData", "paymentProviders"));
            if (providerSnap.exists() && providerSnap.data().data) { setPaymentProviders(providerSnap.data().data); } else { setPaymentProviders(INITIAL_PROVIDERS); }
        };

        const fetchDoc = async (colName: string, setFn: any, defaultVal: any) => {
           const snap = await getDoc(doc(db, "SiteData", colName));
           if (snap.exists() && snap.data().data && snap.data().data.length > 0) { 
               setFn(snap.data().data); return snap.data().data; 
           } else if (defaultVal) { 
               setFn(defaultVal); return defaultVal; 
           }
           return null;
        };

        const fetchLatestLite = async () => {
            const snap = await getDoc(doc(db, "SiteData", "latestShows"));
            if (snap.exists() && snap.data().data && snap.data().data.length > 0) {
                const liteList = snap.data().data as VideoCardData[];
                const cursor = liteList[liteList.length - 1]?.updatedAt || null;
                const hasMoreFlag = liteList.length === 10 && Boolean(cursor);
                setShows(liteList);
                setLastVisible(cursor);
                setHasMore(hasMoreFlag);
                categoryCacheRef.current['Latest Releases'] = {
                    shows: liteList,
                    lastVisible: cursor,
                    hasMore: hasMoreFlag,
                    timestamp: Date.now()
                };
                return true;
            }
            await fetchShows();
            return false;
        };

        const results = await Promise.allSettled([
            (async () => { 
               const savedUser = localStorage.getItem('jbsehunjaes_auth');
               if(savedUser) {
                  const uSnap = await getDoc(doc(db, "Users", savedUser));
                  if(uSnap.exists()) { const d = [uSnap.data() as UserData]; setUsers(d); return d; }
               }
               setUsers([]); return []; 
            })(),
            fetchLatestLite(),
            fetchConfig(),
            fetchDoc("categories", setCategories, INITIAL_CATEGORIES),
            fetchDoc("platforms", setPlatforms, INITIAL_PLATFORMS),
            fetchDoc("promotions", setPromotions, [{ id: '1', title_en: 'Welcome Bonus', body_en: 'New members get free VIP trial for 3 days!', title_mm: 'အကောင့်သစ် Bonus', body_mm: "Jbsehunjae's World မှာ ကြိုဆိုပါတယ်!" }]),
            fetchDoc("faqs", setFaqs, [{ id: '1', title_en: 'How to buy points?', body_en: 'Transfer via KPay or WavePay. Then submit your Transaction ID.', title_mm: 'Point ဘယ်လိုဝယ်ရမလဲ?', body_mm: 'KPay, WavePay မှ ငွေလွှဲပါ။ ပြီးလျှင် Transaction ID အား ထည့်ပေးပါ။' }]),
            fetchPaymentProviders()
        ]);

        const loadedUsers = results[0].status === 'fulfilled' ? results[0].value : [];
        const hasLatestLiteDoc = results[1].status === 'fulfilled' ? results[1].value : false;
        setLoadFailed(results[1].status === 'rejected');


	const savedUser = localStorage.getItem('jbsehunjaes_auth');
        const currentUserData = loadedUsers ? loadedUsers.find((u: any) => u.username === savedUser) : null;
        if (currentUserData && currentUserData.role === 'admin') {
            const pQ = query(collection(db, "PointRequests"), orderBy("date", "desc"), limit(50));
            const lQ = query(collection(db, "AdminLogs"), orderBy("date", "desc"), limit(30));
            const nQ = query(collection(db, "Notifications"), orderBy("date", "desc"), limit(30));
            const uQ = query(collection(db, "Users"), orderBy("lastLoginAt", "desc"), limit(10));
            
            const [pSnap, lSnap, nSnap, uSnap, countSnap] = await Promise.all([
               getDocs(pQ), getDocs(lQ), getDocs(nQ), getDocs(uQ),
               getCountFromServer(collection(db, "Users"))
            ]);
            
            setPointRequests(pSnap.docs.map(d => d.data() as PointRequest));
            setAdminLogs(lSnap.docs.map(d => d.data() as AdminLogData));
            const loadedNotis = nSnap.docs.map(d => d.data() as NotificationData).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            setNotifications(loadedNotis);
            if (!uSnap.empty) setUsers(uSnap.docs.map(d => d.data() as UserData));
            setTotalUsersCount(countSnap.data().count);
            if (!hasLatestLiteDoc) {
                await refreshLatestShowsDoc();
            }
            await fetchOrInitPointStats();
            lastSyncTime.current = Date.now();
        }
        
        setIsDataFetched(true); 
      } catch(e) { 
        console.error("Firebase fetch error", e); 
      } finally { 
          setIsInitialLoad(false); 
          setTimeout(() => { isReadyToSave.current = true; }, 1500); 
      }
    };
    
    loadData();

    const handleClickOutside = (event: any) => { if (notiRef.current && !notiRef.current.contains(event.target)) { setNotiDropdownOpen(false); } };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isInitialLoad || users.length === 0) return;
    const savedUser = localStorage.getItem('jbsehunjaes_auth');
    
    if (savedUser && !currentUser) {
      const found = users.find(u => u.username === savedUser);
      if (found) {
        setCurrentUser(found);
        showLatestUnreadDepositModal(found);
      } else {
        localStorage.removeItem('jbsehunjaes_auth');
      }
    } 
  }, [isInitialLoad]); 

  const lastSyncTime = useRef<number>(0);

  const syncLatestData = async (force = false) => {
    if (!force && Date.now() - lastSyncTime.current < 60000) {
      return;
    }

    isSyncing.current = true; 
    try {
      if (currentUser?.role === 'admin') {
         const [pSnap, lSnap, nSnap, uSnap] = await Promise.all([
            getDocs(query(collection(db, "PointRequests"), orderBy("date", "desc"), limit(50))),
            getDocs(query(collection(db, "AdminLogs"), orderBy("date", "desc"), limit(30))),
            getDocs(query(collection(db, "Notifications"), orderBy("date", "desc"), limit(30))),
            getDocs(query(collection(db, "Users"), orderBy("lastLoginAt", "desc"), limit(10)))
         ]);

         setPointRequests(pSnap.docs.map(d => d.data() as PointRequest));
         setAdminLogs(lSnap.docs.map(d => d.data() as AdminLogData));
         const loadedNotis = nSnap.docs.map(d => d.data() as NotificationData).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
         setNotifications(loadedNotis);
         await fetchOrInitPointStats();

         try {
             const countSnap = await getCountFromServer(collection(db, "Users"));
             setTotalUsersCount(countSnap.data().count);
         } catch (e) { console.error("Count Error", e); }

         if (!uSnap.empty) {
            const fetchedUsers = uSnap.docs.map(d => d.data() as UserData);
            setUsers(fetchedUsers);
            const updated = fetchedUsers.find(u => u.username === currentUser.username);
            if (updated) setCurrentUser(updated);
         }
         lastSyncTime.current = Date.now();
      } else if (currentUser) {
         const uSnap = await getDoc(doc(db, "Users", currentUser.username));
         if (uSnap.exists()) {
            const updatedUser = uSnap.data() as UserData;
            setUsers([updatedUser]);
            setCurrentUser(updatedUser);
         }
         lastSyncTime.current = Date.now();
      }
    } catch(e) {
      console.error("Sync error:", e);
    } finally {
      setTimeout(() => { isSyncing.current = false; }, 1000); 
    }
  };

   // NEW: Search စာသား၊ Lite Latest Releases (1 Read) နှင့် Category Cache (0 Read) တွဲဖက်စနစ်
  const fetchMovies = async (isLoadMore = false, cat = activeCategory, searchTxt = searchQuery) => {
    const safeSearch = searchTxt.toLowerCase().replace(/\s+/g, '');
    if (safeSearch.length === 0 && cat === 'Categories') return;

    const CACHE_TTL = 10 * 60 * 1000; // ၁၀ မိနစ်အတွင်း ပြန်ဝင်ပါက Cache မှ 0 Read ဖြင့် ချက်ချင်းပြမည်
    if (!isLoadMore && safeSearch.length === 0) {
        const cached = categoryCacheRef.current[cat];
        if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
            setShows(cached.shows);
            setLastVisible(cached.lastVisible);
            setHasMore(cached.hasMore);
            return;
        }
    }

    if (isLoadMore && (!lastVisible || !hasMore)) return;
    setLoadingMore(true);
    setLoadFailed(false);
    try {
        // Latest Releases ပထမစာမျက်နှာကို Lite Document (1 Read / ~2.5 KB) မှ ဆွဲပြမည်
        if (!isLoadMore && safeSearch.length === 0 && cat === 'Latest Releases') {
            const liteSnap = await getDoc(doc(db, "SiteData", "latestShows"));
            if (liteSnap.exists() && liteSnap.data().data && liteSnap.data().data.length > 0) {
                const liteList = liteSnap.data().data as VideoCardData[];
                const cursor = liteList[liteList.length - 1]?.updatedAt || null;
                const hasMoreFlag = liteList.length === 10 && Boolean(cursor);
                setShows(liteList);
                setLastVisible(cursor);
                setHasMore(hasMoreFlag);
                categoryCacheRef.current[cat] = { shows: liteList, lastVisible: cursor, hasMore: hasMoreFlag, timestamp: Date.now() };
                return;
            }
        }

        let baseQuery;

        if (safeSearch.length > 0) {
            // Search Box တွင် စာရိုက်ထားလျှင် (Database ထဲမှ array-contains ဖြင့် တိုက်ရိုက်ရှာမည်)
            baseQuery = query(collection(db, "Shows"), where("searchKeywords", "array-contains", safeSearch), orderBy("updatedAt", "desc"));
        } else {
            // Search မလုပ်ထားလျှင် ရိုးရိုး Category အတိုင်းပြမည်
            if (cat === 'All' || cat === 'Latest Releases') {
                baseQuery = query(collection(db, "Shows"), orderBy("updatedAt", "desc"));
            } else {
                baseQuery = query(collection(db, "Shows"), where("category", "==", cat), orderBy("updatedAt", "desc"));
            }
        }

        const finalQuery = isLoadMore 
            ? query(baseQuery, startAfter(lastVisible), limit(10))
            : query(baseQuery, limit(10));

        const showsSnap = await getDocs(finalQuery);

        if (!showsSnap.empty) {
            const newShows = showsSnap.docs.map(d => d.data() as VideoCardData);
            const lastDoc = showsSnap.docs[showsSnap.docs.length - 1];
            const hasMoreData = showsSnap.docs.length === 10;

            if (isLoadMore) {
                const baseList = (safeSearch.length === 0 && categoryCacheRef.current[cat]?.shows) ? categoryCacheRef.current[cat].shows : shows;
                const prevMap = new Map(baseList.map(s => [s.id, s]));
                newShows.forEach(s => prevMap.set(s.id, s));
                const combined = Array.from(prevMap.values()).sort((a, b) => {
                    const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : parseInt(a.id.replace('vid-', '')) || 0;
                    const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : parseInt(b.id.replace('vid-', '')) || 0;
                    return timeB - timeA;
                });
                setShows(combined);
                if (safeSearch.length === 0) {
                    categoryCacheRef.current[cat] = { shows: combined, lastVisible: lastDoc, hasMore: hasMoreData, timestamp: Date.now() };
                }
            } else {
                newShows.sort((a, b) => {
                    const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : parseInt(a.id.replace('vid-', '')) || 0;
                    const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : parseInt(b.id.replace('vid-', '')) || 0;
                    return timeB - timeA;
                });
                setShows(newShows);
                if (safeSearch.length === 0) {
                    categoryCacheRef.current[cat] = { shows: newShows, lastVisible: lastDoc, hasMore: hasMoreData, timestamp: Date.now() };
                }
            }
            setLastVisible(lastDoc);
            setHasMore(hasMoreData);
        } else {
            if (!isLoadMore) {
                setShows([]);
                if (safeSearch.length === 0) {
                    categoryCacheRef.current[cat] = { shows: [], lastVisible: null, hasMore: false, timestamp: Date.now() };
                }
            } else if (safeSearch.length === 0 && categoryCacheRef.current[cat]) {
                categoryCacheRef.current[cat].hasMore = false;
            }
            setHasMore(false);
        }
    } catch (error: any) {
        console.error("Fetch error:", error);
        setLoadFailed(true);
    } finally {
        setLoadingMore(false);
    }
  };

  // Category Tab ပြောင်းတိုင်း Cache ရှိလျှင် 0 Read ဖြင့်ပြပြီး မရှိမှသာ Data ၁၀ ခုဆွဲရန်
  useEffect(() => {
     if (isInitialLoad) return;
     setUiPage(1);
     if (activeCategory === 'Categories') return;
     const cached = categoryCacheRef.current[activeCategory];
     if (!cached || Date.now() - cached.timestamp >= 10 * 60 * 1000) {
         setShows([]);
     }
     fetchMovies(false, activeCategory, '');
  }, [activeCategory]);

  // NEW: Search Box တွင် စာရိုက်လိုက်ပါက (Read တွေ ထိုးမတက်အောင် 800ms စောင့်ပြီးမှ) Database သို့လှမ်းရှာမည်
  useEffect(() => {
     if (isInitialLoad) return;
     const timeoutId = setTimeout(() => {
         setUiPage(1);
         if (!searchQuery.trim() && activeCategory === 'Categories') return;
         fetchMovies(false, activeCategory, searchQuery);
     }, 800); 
     return () => clearTimeout(timeoutId);
  }, [searchQuery]);


  useEffect(() => { if (currentUser?.role === 'admin' && isReadyToSave.current && !isSyncing.current) { const t = setTimeout(() => setDoc(doc(db, "SiteData", "promotions"), { data: promotions }), 1500); return () => clearTimeout(t); } }, [promotions]);
  useEffect(() => { if (currentUser?.role === 'admin' && isReadyToSave.current && !isSyncing.current) { const t = setTimeout(() => setDoc(doc(db, "SiteData", "faqs"), { data: faqs }), 1500); return () => clearTimeout(t); } }, [faqs]);

  const handleSaveAllSettings = async () => {
    try {
      await Promise.all([
        setDoc(doc(db, "SiteData", "categories"), { data: categories }),
        setDoc(doc(db, "SiteData", "platforms"), { data: platforms }),
        setDoc(doc(db, "SiteData", "paymentProviders"), { data: paymentProviders }),
        setDoc(doc(db, "SiteData", "siteConfig"), { data: siteConfig })
      ]);
      showToast(t.msgUserSaved);
    } catch (error) {
      console.error("Save settings error:", error);
      showToast("Settings သိမ်းဆည်းရာတွင် အမှားအယွင်းရှိနေပါသည်။");
    }
  };

  // =========================================================================
  // 10-DAY CYCLE AUTO-ROTATE & ADMIN 1-CLICK ROTATE (ZERO EXTRA USER BANDWIDTH)
  // =========================================================================
  const getLocalDateKey = () => {
    const d = new Date();
    const pad2 = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };

  const handleSaveRotateConfig = async (override?: Partial<SiteConfig>, silent = false) => {
    const merged: SiteConfig = {
      ...siteConfig,
      autoRotateDays: Math.max(1, Number(override?.autoRotateDays ?? siteConfig.autoRotateDays ?? 10) || 10),
      autoRotateBatch: Math.min(10, Math.max(1, Number(override?.autoRotateBatch ?? siteConfig.autoRotateBatch ?? 5) || 5)),
      ...(override || {})
    };
    setSiteConfig(merged);
    try {
      await setDoc(doc(db, "SiteData", "siteConfig"), { data: merged });
      if (!silent) {
        showToast(lang === 'en' ? 'Auto-Rotate settings saved ✓' : 'Auto-Rotate အပြင်အဆင် သိမ်းဆည်းပြီးပါပြီ ✓');
      }
    } catch (error) {
      console.error("Save rotate config error:", error);
      if (!silent) showToast("Settings သိမ်းဆည်းရာတွင် အမှားအယွင်းရှိနေပါသည်။");
    }
  };

  const handleRotateOldShows = async (isAuto = false, customDays?: number, customBatch?: number) => {
    if (currentUser?.role !== 'admin') return;
    if (isRotatingRef.current) return;

    const cycleDays = Math.max(1, Number(customDays ?? siteConfig.autoRotateDays ?? 10) || 10);
    const batchSize = Math.min(10, Math.max(1, Number(customBatch ?? siteConfig.autoRotateBatch ?? 5) || 5));
    const todayKey = getLocalDateKey();

    isRotatingRef.current = true;
    setIsRotatingShows(true);
    isSyncing.current = true;

    try {
      const cutoffIso = new Date(Date.now() - cycleDays * 24 * 60 * 60 * 1000).toISOString();
      // Single-field query on updatedAt: ONLY reads `batchSize` oldest shows (NO full scan, NO composite index!)
      const rotateQ = query(
        collection(db, "Shows"),
        where("updatedAt", "<=", cutoffIso),
        orderBy("updatedAt", "asc"),
        limit(batchSize)
      );
      const snap = await getDocs(rotateQ);

      if (snap.empty) {
        if (isAuto) {
          const nextCfg: SiteConfig = { ...siteConfig, lastAutoRotateDate: todayKey };
          setSiteConfig(nextCfg);
          await setDoc(doc(db, "SiteData", "siteConfig"), { data: nextCfg });
        } else {
          showToast(
            lang === 'en'
              ? `No shows older than ${cycleDays} days found.`
              : `${cycleDays} ရက်ကျော်ပြီးသော ဇာတ်ကားဟောင်း မရှိသေးပါ။`
          );
        }
        return;
      }

      const nowMs = Date.now();
      const rotatedTitles: string[] = [];
      const rotatedUpdatedMap: Record<string, string> = {};

      await Promise.all(
        snap.docs.map((d, idx) => {
          const data = d.data() as VideoCardData;
          const newUpdatedAt = new Date(nowMs - idx * 1000).toISOString();
          rotatedUpdatedMap[d.id] = newUpdatedAt;
          rotatedTitles.push(data.title_mm || data.title_en || d.id);
          // Merge ONLY `updatedAt` — episodes, links, VIP, tags, keywords remain 100% untouched
          return setDoc(doc(db, "Shows", d.id), { updatedAt: newUpdatedAt }, { merge: true });
        })
      );

      categoryCacheRef.current = {};
      showDetailCacheRef.current = {};
      const freshLatest = await refreshLatestShowsDoc();

      const nextCfg: SiteConfig = {
        ...siteConfig,
        autoRotateDays: cycleDays,
        autoRotateBatch: batchSize,
        lastAutoRotateAt: new Date(nowMs).toISOString(),
        lastAutoRotateDate: todayKey,
        lastRotatedTitles: rotatedTitles
      };
      setSiteConfig(nextCfg);
      await setDoc(doc(db, "SiteData", "siteConfig"), { data: nextCfg });

      if (freshLatest && activeCategory === 'Latest Releases' && !searchQuery.trim() && !adminDashboardOpen) {
        setShows(freshLatest);
      } else {
        setShows(prev => {
          const updated = prev.map(s => (rotatedUpdatedMap[s.id] ? { ...s, updatedAt: rotatedUpdatedMap[s.id] } : s));
          return updated.sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
        });
      }

      showToast(
        lang === 'en'
          ? `${isAuto ? 'Auto-Rotated' : 'Rotated'} ${rotatedTitles.length} show(s) (${cycleDays}+ days old) to front ✓`
          : `${cycleDays} ရက်ကျော် ဇာတ်ကား (${rotatedTitles.length}) ကားကို ရှေ့ဆုံးပြန်တင်ပြီးပါပြီ ✓`
      );
    } catch (error) {
      console.error("Rotate old shows error:", error);
      if (!isAuto) {
        showToast(lang === 'en' ? 'Error rotating shows.' : 'ဇာတ်ကားလှည့်တင်ရာတွင် အမှားအယွင်းရှိနေပါသည်။');
      }
    } finally {
      isRotatingRef.current = false;
      setIsRotatingShows(false);
      isSyncing.current = false;
    }
  };

  // Daily Auto-Rotate Trigger: Runs ONLY when Admin opens/logs into the site (Max 1x per day, 0 cost for normal users)
  useEffect(() => {
    if (isInitialLoad || !isDataFetched) return;
    if (currentUser?.role !== 'admin') return;
    if (autoRotateCheckedRef.current) return;

    autoRotateCheckedRef.current = true;
    if (!siteConfig.autoRotateEnabled) return;

    const todayKey = getLocalDateKey();
    if (siteConfig.lastAutoRotateDate === todayKey) return;

    const timer = setTimeout(() => {
      handleRotateOldShows(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [isInitialLoad, isDataFetched, currentUser?.username, currentUser?.role]);

  // NEW: Direct Link ဖြင့် ဝင်လာပါက လက်ရှိ ၁၀ ကားထဲမပါလျှင် Database မှ အဟောင်းကားကို တိုက်ရိုက်လှမ်းဆွဲမည့် စနစ်
  useEffect(() => {
    const checkDirectLink = async () => {
      const urlParams = new URLSearchParams(window.location.search);
      const showIdFromUrl = urlParams.get('show');
      
      // Link လည်းပါလာတယ်၊ ဇာတ်ကား Box ကလည်း မပွင့်သေးဘူးဆိုရင်
      if (showIdFromUrl && !selectedShow && isDataFetched) {
        
        // ၁။ လက်ရှိ မျက်နှာပြင်မှာ ဆွဲထားတဲ့ ကားတွေထဲမှာ ပါ/မပါ အရင်ရှာမည်
        const localShow = shows.find(s => s.id === showIdFromUrl);
        
        if (localShow) {
          handleSelectShow(localShow);
        } else {
          // ၂။ မပါခဲ့ရင် (အဟောင်းကားဖြစ်နေရင်) Database ကနေ အဲ့ဒီ (၁) ကားတည်းကို သီးသန့် လှမ်းဆွဲမည်
          try {
            const docSnap = await getDoc(doc(db, "Shows", showIdFromUrl));
            if (docSnap.exists()) {
              setSelectedShow(docSnap.data() as VideoCardData);
            }
          } catch(error) {
            console.error("Direct link fetch error:", error);
          }
        }
      }
    };
    checkDirectLink();
  }, [shows, isDataFetched, selectedShow]);
  // ==========================================
  const handleGetTelegramLink = async (channelId: string) => {
    if (!channelId) return showToast("Channel ID မရှိပါ။ Admin သို့ဆက်သွယ်ပါ။");
    
    setIsGeneratingTgLink(true);
    try {
      // Backend API ကို လှမ်းခေါ်မည်
      const res = await fetch('/api/get-tg-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel_id: channelId })
      });
      const data = await res.json();
      
      if (data.success && data.link) {
        // အောင်မြင်ပါက ထွက်လာသော One-Time Link ကို Tab အသစ်ဖြင့် ဖွင့်ပေးမည်
        window.open(data.link, '_blank');
      } else {
         setAlertModal({ message: "Link ထုတ်ယူ၍ မရပါ။ (Admin မှ Bot ကို Channel တွင် Admin ခန့်ထားခြင်း ရှိမရှိ စစ်ဆေးပါ)" });
      }
    } catch (error) {
      setAlertModal({ message: "Internet Connection Error! Please try again." });
    } finally {
      setIsGeneratingTgLink(false);
    }
  };

  const handleExportCSV = () => {
    if (pointRequests.length === 0) return showToast("No data to export.");
    const headers = ["Date", "Username", "Provider", "Transaction ID", "Requested Amount", "Approved Amount", "Status", "Remark"];
    const csvContent = [
       headers.join(","),
       ...pointRequests.map(r => [
          `"${formatDateTime(r.date)}"`,
          `"${r.username}"`,
          `"${r.provider}"`,
          `"${r.idCode}"`,
          `"${r.requestedAmount || ''}"`,
          `"${r.amount || ''}"`,
          `"${r.status}"`,
          `"${r.remark || ''}"`
       ].join(","))
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `transaction_history_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // NEW: User Backup ဒေါင်းလုဒ်လုပ်မည့် Function
  const handleDownloadUsersBackup = () => {
    if (users.length === 0) return showToast("No users to backup.");
    const headers = ["Username", "Email", "Password", "Role", "Points", "Registered Date", "Last Login Date"];
    const csvContent = [
       headers.join(","),
       ...users.map(u => [
          `"${u.username}"`,
          `"${u.email}"`,
          `"${u.password || ''}"`,
          `"${u.role}"`,
          `"${u.points}"`,
          `"${formatDateTime(u.createdAt || '')}"`,
          `"${formatDateTime(u.lastLoginAt || '')}"`
       ].join(","))
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Users_Backup_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("User Backup Downloaded Successfully!");
  };

  // NEW: Shows (Movies/Series) Backup ဒေါင်းလုဒ်လုပ်မည့် Function
  const handleDownloadShowsBackup = () => {
    if (shows.length === 0) return showToast("No shows to backup.");
    const headers = ["ID", "Title (EN)", "Title (MM)", "Category", "Total Episodes", "Points Per Ep", "VIP Telegram Link", "Episodes Info"];
    const csvContent = [
       headers.join(","),
       ...shows.map(s => {
          // အပိုင်းတစ်ခုချင်းစီရဲ့ Link အစစ် (URL) တွေကိုပါ ထည့်သွင်းမည်
          const epsInfo = s.episodes.map(ep => {
              const linksStr = ep.links && ep.links.length > 0 
                  ? ep.links.map(l => `${l.platform}: ${l.url}`).join(" , ") 
                  : "No Link";
              return `${ep.epLabel} [${linksStr}]`;
          }).join(" | ");
          
          return [
            `"${s.id}"`,
            `"${s.title_en || ''}"`,
            `"${s.title_mm || ''}"`,
            `"${s.category || ''}"`,
            `"${s.totalEpisodes}"`,
            `"${s.pointsPerEp}"`,
            `"${s.vipTelegramLink || ''}"`,
            `"${epsInfo}"`
          ].join(",");
       })
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Movies_Backup_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Movies Backup Downloaded Successfully!");
  };


 const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    try {
      if (authMode === 'register') {
        const rawEmailInput = authForm.email.trim();
        const inputUsername = authForm.username.trim();
        const inputEmail = rawEmailInput.toLowerCase();

        if (authForm.password.length < 6) {
            return setAuthError("စကားဝှက် (Password) အနည်းဆုံး ဂဏန်း/စာသား (၆) လုံး ရှိရပါမည်။");
        }
        
        // ၁။ Username ကို Database (Users Collection) တွင် ရှိ/မရှိ အရင်စစ်မည်
        const [usernameSnap, lowerUsernameSnap] = await Promise.all([
            getDoc(doc(db, "Users", inputUsername)),
            inputUsername !== inputUsername.toLowerCase() 
              ? getDoc(doc(db, "Users", inputUsername.toLowerCase())) 
              : Promise.resolve(null)
        ]);
        if (usernameSnap.exists() || (lowerUsernameSnap && lowerUsernameSnap.exists())) {
            return setAuthError(t.msgExists);
        }

        // ၂။ Gmail (Email) ကို Database (Users Collection) တွင် ရှိ/မရှိ အတိအကျ စစ်မည်
        const emailVariants = Array.from(new Set([inputEmail, rawEmailInput]));
        const emailQuery = query(collection(db, "Users"), where("email", "in", emailVariants), limit(1));
        const emailSnap = await getDocs(emailQuery);
        if (!emailSnap.empty) {
            return setAuthError(t.msgExists);
        }
        
        try {
           // ၃။ Username ရော Email ပါ လုံးဝမရှိမှသာ Firebase Auth ဖြင့် အကောင့်သစ်ဖွင့်မည်
           await createUserWithEmailAndPassword(auth, inputEmail, authForm.password);
           
           const newUser: UserData = { 
             username: inputUsername, email: inputEmail, password: authForm.password, role: 'user', points: 0, vip: false, unlockedShows: [],
             createdAt: new Date().toISOString(), lastLoginAt: new Date().toISOString(), pointHistory: []
           }; 

           await setDoc(doc(db, "Users", newUser.username), newUser); 
           
           setCurrentUser(newUser);
           if (rememberMe) localStorage.setItem('jbsehunjaes_auth', newUser.username);
           else localStorage.removeItem('jbsehunjaes_auth');
           
           showToast(t.msgSuccess);
           setAuthModalOpen(false);
           setAuthForm({ username: '', email: '', password: '' });
           
        } catch (error: any) {
           console.error(error);
           if (error?.code === 'auth/email-already-in-use') {
               setAuthError(t.msgExists);
           } else {
               setAuthError("Email အသုံးပြုပြီးသားဖြစ်နေပါသည် (သို့) အင်တာနက် အားနည်းနေပါသည်။");
           }
        }

      } else if (authMode === 'login') {
        const rawInput = authForm.username.trim();
        const lowerInput = rawInput.toLowerCase();
        let userEmailForAuth = lowerInput;
        let preFetchedUser: UserData | null = null;

        if (!lowerInput.includes('@')) {
           const docSnap = await getDoc(doc(db, "Users", rawInput));
           if (docSnap.exists()) {
               preFetchedUser = docSnap.data() as UserData;
               userEmailForAuth = preFetchedUser.email;
           } else {
               return setAuthError(t.msgWrong);
           }
        } else {
           const emailVariants = Array.from(new Set([lowerInput, rawInput]));
           const emailQuery = query(collection(db, "Users"), where("email", "in", emailVariants), limit(1));
           const emailSnap = await getDocs(emailQuery);
           if (!emailSnap.empty) {
               preFetchedUser = emailSnap.docs[0].data() as UserData;
               userEmailForAuth = preFetchedUser.email;
           } else {
               return setAuthError(t.msgWrong);
           }
        }

        // Admin မှ Password အသစ်ပြောင်းပေးထားပါက Password အဟောင်းဖြင့် ဝင်၍မရအောင် စစ်ဆေးမည်
        if ((preFetchedUser as any)?.mustUseFirestorePwd && preFetchedUser?.password !== authForm.password) {
           return setAuthError(t.msgWrong);
        }

        try {
           await signInWithEmailAndPassword(auth, userEmailForAuth, authForm.password);
           
           if (preFetchedUser) {
               const nowIso = new Date().toISOString();
               const updatedUser: UserData = { ...preFetchedUser, password: authForm.password, points: Number(preFetchedUser.points) || 0, lastLoginAt: nowIso };
               await setDoc(doc(db, "Users", updatedUser.username), { lastLoginAt: nowIso, password: authForm.password, mustUseFirestorePwd: false }, { merge: true });
               setCurrentUser(updatedUser);
               setUsers(prev => prev.some(u => u.username === updatedUser.username) ? prev.map(u => u.username === updatedUser.username ? updatedUser : u) : [updatedUser, ...prev]);
               if (rememberMe) localStorage.setItem('jbsehunjaes_auth', updatedUser.username);
               showToast(t.msgLoginSucc);
               setAuthModalOpen(false);
               setAuthForm({ username: '', email: '', password: '' });
               showLatestUnreadDepositModal(updatedUser);
           } else {
               setAuthError(t.msgWrong);
           }
        } catch (error: any) {
            if (preFetchedUser && preFetchedUser.password && preFetchedUser.password === authForm.password) {
                try {
                    await createUserWithEmailAndPassword(auth, preFetchedUser.email, authForm.password).catch(() => {});
                    const nowIso = new Date().toISOString();
                    const updatedUser: UserData = { 
                        ...preFetchedUser, 
                        points: Number(preFetchedUser.points) || 0,
                        lastLoginAt: nowIso 
                    };
                    await setDoc(doc(db, "Users", updatedUser.username), { lastLoginAt: nowIso, password: authForm.password }, { merge: true });
                    setCurrentUser(updatedUser);
                    setUsers(prev => prev.some(u => u.username === updatedUser.username) ? prev.map(u => u.username === updatedUser.username ? updatedUser : u) : [updatedUser, ...prev]);
                    if (rememberMe) localStorage.setItem('jbsehunjaes_auth', updatedUser.username);
                    showToast(t.msgLoginSucc);
                    setAuthModalOpen(false);
                    setAuthForm({ username: '', email: '', password: '' });
                    showLatestUnreadDepositModal(updatedUser);
                } catch (e) {
                    setAuthError("အကောင့်လုံခြုံရေး အဆင့်မြှင့်တင်ရာတွင် အမှားအယွင်းရှိနေပါသည်။");
                }
            } else {
                setAuthError(t.msgWrong);
            }
        }
      } else if (authMode === 'forgot') {
          const inputEmail = authForm.email.trim().toLowerCase();
          if (!inputEmail) return setAuthError("ကျေးဇူးပြု၍ သင့် Email ကို ရိုက်ထည့်ပါ။");
          try {
              await sendPasswordResetEmail(auth, inputEmail);
              setAlertModal({ message: "Password အသစ်ချိန်းရန် Link အား သင့် Email သို့ ပို့ပေးလိုက်ပါသည်။ Inbox တွင် မတွေ့ပါက Spam ဖိုင်ဒါကိုပါ ဝင်ရောက်စစ်ဆေးပေးပါ။" });
              setAuthMode('login');
          } catch (error: any) {
              console.error(error);
              setAuthError("Email ရှာမတွေ့ပါ (သို့မဟုတ်) အင်တာနက် အားနည်းနေပါသည်။");
          }
      }
    } catch (error) {
      console.error("Auth Error: ", error);
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (pwdForm.new !== pwdForm.confirm) return setAlertModal({ message: t.pwdMismatch });
    if (pwdForm.new.length < 6) return setAlertModal({ message: "စကားဝှက် (Password) အနည်းဆုံး ၆ လုံး ရှိရပါမည်။" });

    if (currentUser.password && pwdForm.old !== currentUser.password) {
        return setAlertModal({ message: t.wrongOldPwd });
    }

    const user = auth.currentUser;
    let firebaseUpdated = false;
    if (user && user.email) {
        try {
            const credential = EmailAuthProvider.credential(user.email, pwdForm.old);
            await reauthenticateWithCredential(user, credential);
            await updatePassword(user, pwdForm.new);
            firebaseUpdated = true;
        } catch (error: any) {
            if (!currentUser.password) {
                return setAlertModal({ message: t.wrongOldPwd });
            }
        }
    } else if (!currentUser.password) {
        return setAlertModal({ message: "လုပ်ဆောင်မှု မအောင်မြင်ပါ။ Login ပြန်ဝင်ပြီးမှ ထပ်ကြိုးစားကြည့်ပါ။" });
    }

    try {
        await setDoc(doc(db, "Users", currentUser.username), { password: pwdForm.new, mustUseFirestorePwd: !firebaseUpdated }, { merge: true });
        const updated = { ...currentUser, password: pwdForm.new };
        setCurrentUser(updated);
        setUsers(prev => prev.map(u => u.username === currentUser.username ? updated : u));
        showToast("Password updated successfully!");
        setChangePwdModalOpen(false);
        setPwdForm({ old: '', new: '', confirm: '' });
        setShowPwdOld(false); setShowPwdNew(false); setShowPwdConfirm(false);
    } catch (err) {
        setAlertModal({ message: "Password ပြောင်းလဲရာတွင် အမှားအယွင်းရှိနေပါသည်။" });
    }
  };

  const handlePointSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIdCode = idCodeInput.trim().replace(/\s+/g, '');
    const cleanAmount = Number(amountInput);
    if (!currentUser || !selectedProvider || !cleanIdCode || !cleanAmount || cleanAmount <= 0) return;
    if (isSubmittingPointRef.current) return;

    isSubmittingPointRef.current = true;
    setIsSubmittingPoint(true);

    try {
      const checkQuery = query(collection(db, "PointRequests"), where("idCode", "==", cleanIdCode), limit(1));
      const checkSnap = await getDocs(checkQuery);
      
      if (!checkSnap.empty) {
         return setAlertModal({ message: t.duplicateId });
      }

      const reqId = `${Date.now()}_${currentUser.username}`;
      const newReq: PointRequest = {
        id: reqId, username: currentUser.username, provider: selectedProvider.name,
        idCode: cleanIdCode, requestedAmount: cleanAmount, date: new Date().toISOString(), status: 'pending'
      };

      const newNoti: NotificationData = {
        id: `${reqId}_noti`, targetUser: 'admin',
        message: `Point Request from ${currentUser.username} (ID: ${cleanIdCode}) - Amount: ${cleanAmount}`,
        date: new Date().toISOString(), isRead: false, actionType: 'point_request'
      };
      
      await Promise.all([
         setDoc(doc(db, "Notifications", newNoti.id), newNoti),
         setDoc(doc(db, "PointRequests", newReq.id), newReq)
      ]);

      setNotifications(prev => [newNoti, ...prev]);
      setPointRequests(prev => [newReq, ...prev.filter(r => r.id !== newReq.id)]);

      showToast(t.msgPointSent);
      setIdCodeInput('');
      setAmountInput('');
      setPayStep('history');
    } catch (error) {
      console.error("Error submitting point request: ", error);
      setAlertModal({ message: "Network Error. Please try again." });
    } finally {
      isSubmittingPointRef.current = false;
      setIsSubmittingPoint(false);
    }
  };


  const handleAdminSaveUser = async () => {
    if (!editUserRemark.trim() && editUserModal.mode === 'edit') return setAlertModal({ message: "လုပ်ဆောင်ရသည့် အကြောင်းရင်း (Remark) ကို ထည့်ပေးပါ။" });
    
    const adjustment = Number(editUserForm.pointAdjustment) || 0;
    const { pointAdjustment, ...cleanEditUserForm } = editUserForm;

    isSyncing.current = true;
    try {
      if (editUserModal.mode === 'create') {
        const targetUsername = editUserForm.username.trim();
        const rawTargetEmail = (editUserForm.email || '').trim();
        const targetEmail = rawTargetEmail.toLowerCase();
        const rawPwd = (editUserForm.password || '').trim();

        if (rawPwd.length < 6) {
          isSyncing.current = false;
          return setAlertModal({ message: "စကားဝှက် (Password) အနည်းဆုံး (၆) လုံး ရှိရပါမည်။" });
        }

        const [uSnap, lowerUSnap, eSnap] = await Promise.all([
          getDoc(doc(db, "Users", targetUsername)),
          targetUsername !== targetUsername.toLowerCase()
            ? getDoc(doc(db, "Users", targetUsername.toLowerCase()))
            : Promise.resolve(null),
          getDocs(query(collection(db, "Users"), where("email", "in", Array.from(new Set([targetEmail, rawTargetEmail]))), limit(1)))
        ]);

        if (uSnap.exists() || (lowerUSnap && lowerUSnap.exists()) || !eSnap.empty) {
          isSyncing.current = false;
          return setAlertModal({ message: t.msgExists });
        }

        try {
            await createUserWithEmailAndPassword(secondaryAuth, targetEmail, rawPwd);
            await secondaryAuth.signOut(); 
        } catch (error: any) {
            isSyncing.current = false;
            return setAlertModal({ message: t.msgExists });
        }

        const finalPoints = (Number(editUserForm.points) || 0) + adjustment;
        const newUser: UserData = {
           ...cleanEditUserForm, 
           password: rawPwd,
           points: finalPoints,
           username: targetUsername,
           email: targetEmail,
           createdAt: new Date().toISOString(),
           lastLoginAt: new Date().toISOString(),
           pointHistory: []
        };

        await setDoc(doc(db, "Users", newUser.username), newUser);
        setUsers(prev => [newUser, ...prev]);
	} else {
        const targetUsername = (editUserModal.oldUsername || editUserForm.username || '').trim();
        const rawLookupId = editUserModal.oldUsername || targetUsername;
        const rawNewPwd = (editUserForm.password || '').trim();

        if (!rawLookupId) {
          isSyncing.current = false;
          return setAlertModal({ message: "Username မရှိပါ။" });
        }

        if (rawNewPwd && rawNewPwd.length < 6) {
          isSyncing.current = false;
          return setAlertModal({ message: "စကားဝှက် (Password) အနည်းဆုံး (၆) လုံး ရှိရပါမည်။" });
        }

        const runUserEditTransaction = async (refToUse: any) => {
          let saved: UserData | null = null;
          let oldPwd = '';
          let oldEmail = '';
          let pwdChanged = false;

          await runTransaction(db, async (transaction) => {
            const userSnap = await transaction.get(refToUse);
            if (!userSnap.exists()) throw new Error("USER_DOC_NOT_FOUND");
            const dbUser = userSnap.data() as UserData;
            oldPwd = dbUser.password || '';
            oldEmail = dbUser.email || '';
            pwdChanged = Boolean(rawNewPwd && rawNewPwd !== oldPwd);

            const currentDbPoints = Number(dbUser.points) || 0;
            const finalPoints = currentDbPoints + adjustment;
            const existingHistory = Array.isArray(dbUser.pointHistory) ? dbUser.pointHistory : [];
            let newPointHistory = existingHistory;

            if (adjustment !== 0) {
              const newLog: UserHistoryLog = {
                id: Date.now().toString(),
                type: 'admin_bonus',
                title: adjustment > 0 ? `Admin Added Points (${editUserRemark || 'No remark'})` : `Admin Deducted Points (${editUserRemark || 'No remark'})`,
                amount: adjustment,
                date: new Date().toISOString(),
                remainingBalance: finalPoints
              };
              newPointHistory = [newLog, ...existingHistory].slice(0, 50);
            }

            const cleanEmail = (editUserForm.email ?? dbUser.email ?? '').trim();
            const cleanRole = (editUserForm.role || dbUser.role || 'user') as 'admin' | 'user';
            const finalPassword = rawNewPwd ? rawNewPwd : dbUser.password;

            const updatePayload: Record<string, any> = {
              role: cleanRole,
              email: cleanEmail,
              points: finalPoints
            };
            if (adjustment !== 0) {
              updatePayload.pointHistory = newPointHistory;
            }
            if (finalPassword !== undefined) {
              updatePayload.password = finalPassword;
            }
            if (pwdChanged) {
              updatePayload.mustUseFirestorePwd = true;
            }

            saved = {
              ...dbUser,
              ...updatePayload,
              pointHistory: newPointHistory
            } as UserData;

            transaction.update(refToUse, updatePayload);
          });

          return { saved, oldPwd, oldEmail, pwdChanged };
        };

        let userRef: any = doc(db, "Users", rawLookupId);
        let txResult: { saved: UserData | null; oldPwd: string; oldEmail: string; pwdChanged: boolean };

        try {
          txResult = await runUserEditTransaction(userRef);
        } catch (txErr: any) {
          if (txErr?.message === "USER_DOC_NOT_FOUND") {
            let foundRef: any = null;
            const byUsernameSnap = await getDocs(query(collection(db, "Users"), where("username", "==", rawLookupId), limit(1)));
            if (!byUsernameSnap.empty) {
              foundRef = byUsernameSnap.docs[0].ref;
            } else if ((editUserForm.email || '').trim()) {
              const byEmailSnap = await getDocs(query(collection(db, "Users"), where("email", "==", editUserForm.email.trim()), limit(1)));
              if (!byEmailSnap.empty) foundRef = byEmailSnap.docs[0].ref;
            }
            if (!foundRef) throw new Error(`User "${rawLookupId}" ကို Database တွင် ရှာမတွေ့ပါ။`);
            userRef = foundRef;
            txResult = await runUserEditTransaction(userRef);
          } else {
            throw txErr;
          }
        }

        const { saved: savedUserObj, oldPwd: oldDbPassword, oldEmail: oldDbEmail, pwdChanged: isPwdChanged } = txResult;

        // အကယ်၍ Password အဟောင်းရှိခဲ့ပါက Firebase Auth ထဲတွင်ပါ တစ်ပါတည်း ပြောင်းပေးမည်
        if (isPwdChanged && oldDbPassword && (oldDbEmail || editUserForm.email)) {
          try {
            const cred = await signInWithEmailAndPassword(secondaryAuth, (oldDbEmail || editUserForm.email || '').trim(), oldDbPassword);
            await updatePassword(cred.user, rawNewPwd);
            await secondaryAuth.signOut();
          } catch (e) {}
        }

        if (savedUserObj) {
          const finalUser = savedUserObj as UserData;
          setUsers(prev => prev.some(u => u.username === finalUser.username) ? prev.map(u => u.username === finalUser.username ? finalUser : u) : [finalUser, ...prev]);
          if (currentUser?.username === finalUser.username) setCurrentUser(finalUser);
          if (userDetailModal?.username === finalUser.username) setUserDetailModal(finalUser);
        }

        if (editUserRemark.trim() && currentUser) {
           const newLog: AdminLogData = { id: Date.now().toString()+'_log', adminName: currentUser.username, targetUser: targetUsername, action: isPwdChanged ? 'Edit User / Change Password' : 'Edit User Profile', remark: editUserRemark.trim(), date: new Date().toISOString() };
           setAdminLogs(prev => [newLog, ...prev]);
           await setDoc(doc(db, "AdminLogs", newLog.id), newLog);
        }
      }

      showToast(t.msgUserSaved);
      setEditUserModal({isOpen: false, mode: 'create'});
      setShowAuthPassword(false);
      setEditUserRemark('');
    } catch (error: any) {
      console.error("Error saving user: ", error);
      setAlertModal({ message: `User သိမ်းဆည်းရာတွင် အမှားအယွင်းဖြစ်ပေါ်နေပါသည်။ (${error?.message || 'Unknown Error'})` });
    } finally {
      isSyncing.current = false;
    }
  };


  const handleNotiClick = (n: NotificationData) => {
     const updatedNotis = notifications.map(x => {
       if (x.id === n.id) {
         if (x.targetUser === 'all' && currentUser) {
           const currentReadBy = x.readBy || [];
           if (!currentReadBy.includes(currentUser.username)) {
             return { ...x, readBy: [...currentReadBy, currentUser.username] };
           }
           return x;
         }
         return { ...x, isRead: true };
       }
       return x;
     });
     setNotifications(updatedNotis);
     
     const targetNoti = updatedNotis.find(x => x.id === n.id);
     if (targetNoti) {
         setDoc(doc(db, "Notifications", n.id), targetNoti, { merge: true });
     }

     setNotiDropdownOpen(false);
     if (n.actionType === 'point_request') { setAdminDashboardOpen(true); setAdminActiveTab('points'); } 
     else if (n.actionType === 'point_approve' || n.actionType === 'point_reject') { setPayStep('history'); setPointModalOpen(true); fetchMyPointHistory(true); }
     else if (n.actionType === 'admin_edit') { setUserMenuTab('messages'); setUserMenuOpen(true); }
     else if (n.actionType === 'new_user') {
       setAdminDashboardOpen(true);
       setAdminActiveTab('users');
       const username = n.message.replace('New User Registered: ', '');
       const user = users.find(u => u.username === username);
       if (user) setUserDetailModal(user);
     }
     else if (n.actionType === 'new_upload' || n.actionType === 'ep_update') {
       const match = n.message.match(/"([^"]+)"/);
       if (match) {
          const title = match[1];
          const foundShow = shows.find(s => s.title_mm === title || s.title_en === title);
          if (foundShow) {
             setAdminDashboardOpen(false);
             setActiveTab('home');
             setSelectedShow(foundShow);
             window.scrollTo({top:0, behavior: 'smooth'});
             return;
          }
       }
       setUserMenuTab('messages');
       setUserMenuOpen(true);
     }
  };

  const getEpPoints = (show: VideoCardData, ep: EpisodeData) => {
    if (ep.isVipOnly && ep.vipPoints !== undefined && ep.vipPoints !== null && String(ep.vipPoints) !== '') {
      return Math.max(0, Number(ep.vipPoints) || 0);
    }
    return show.pointsPerEp !== undefined && show.pointsPerEp !== null ? Number(show.pointsPerEp) : 20;
  };

  const getRequiredPoints = (show: VideoCardData) => {
    return show.episodes.reduce((total, ep) => {
      const isChargeable = !ep.links || ep.links.length === 0 || ep.isVipOnly;
      if (!isChargeable) return total;
      return total + getEpPoints(show, ep);
    }, 0);
  };

  // ==========================================
  // 5. COMPUTED VARIABLES
  // ==========================================
  const recordsToDelete = (bulkDeleteDateFrom && bulkDeleteDateTo) ? bulkDeleteRecords : [];

  const logsToDelete = (adminLogBulkDateFrom && adminLogBulkDateTo) ? adminLogs.filter(l => {
    const logD = new Date(l.date).getTime();
    const fromD = new Date(adminLogBulkDateFrom); fromD.setHours(0, 0, 0, 0);
    const toD = new Date(adminLogBulkDateTo); toD.setHours(23, 59, 59, 999);
    return logD >= fromD.getTime() && logD <= toD.getTime();
  }) : [];

  const filteredShows = shows;

// 🌟 SERVER-SIDE COST-EFFECTIVE SEARCH 🌟
  // ၃ ကောင့်ထွက်ရင် 3 Read သာ ကုန်မည့်နည်းလမ်း
  const handleSearchUser = async () => {
    if (!adminUserSearch.trim()) {
        const uQuery = query(collection(db, "Users"), orderBy("lastLoginAt", "desc"), limit(10));
        const uSnap = await getDocs(uQuery);
        setUsers(uSnap.docs.map(d => d.data() as UserData));
        return;
    }
    isSyncing.current = true;
    try {
        const searchKeyword = adminUserSearch.trim();

        let matchedUsers: UserData[] = [];

        // ၁။ Username ဖြင့် ရှာခြင်း (ရှာသည့်စာသားဖြင့် စတင်သော နာမည်များကိုသာ ဆွဲထုတ်မည်)
        const usernameQuery = query(
            collection(db, "Users"),
            where("username", ">=", searchKeyword),
            where("username", "<=", searchKeyword + '\uf8ff'),
            limit(10) // ထွက်လာမယ့် ရလဒ်ကိုလည်း အများဆုံး ၁၀ ခုပဲ ကန့်သတ်ထားလို့ Read လုံးဝမကုန်ပါ
        );
        const usernameSnap = await getDocs(usernameQuery);
        matchedUsers = [...matchedUsers, ...usernameSnap.docs.map(d => d.data() as UserData)];

        // ၂။ Email ဖြင့် ရှာခြင်း (Username တွင် မတွေ့ပါက Email ဖြင့် ထပ်ရှာမည်)
        if (matchedUsers.length === 0 && searchKeyword.includes('@')) {
            const emailQuery = query(
                collection(db, "Users"),
                where("email", ">=", searchKeyword),
                where("email", "<=", searchKeyword + '\uf8ff'),
                limit(10)
            );
            const emailSnap = await getDocs(emailQuery);
            matchedUsers = [...matchedUsers, ...emailSnap.docs.map(d => d.data() as UserData)];
        }

        // ၃။ ငွေသွင်း ID ဖြင့် ရှာခြင်း (PointRequests တွင် တိုက်ရိုက်ရှာမည်)
        if (matchedUsers.length === 0) {
            const pQuery = query(
                collection(db, "PointRequests"), 
                where("idCode", "==", searchKeyword)
            );
            const pSnap = await getDocs(pQuery);
            if (!pSnap.empty) {
                const targetUsername = pSnap.docs[0].data().username;
                const userDoc = await getDoc(doc(db, "Users", targetUsername));
                if (userDoc.exists()) matchedUsers.push(userDoc.data() as UserData);
            }
        }

        // ရလဒ်ကို UI သို့ ပို့ပေးခြင်း
        if (matchedUsers.length > 0) {
            // Duplicate ဖြစ်နေတာတွေရှိရင် ဖယ်ထုတ်ပေးမည်
            const uniqueUsers = Array.from(new Map(matchedUsers.map(item => [item.username, item])).values());
            setUsers(uniqueUsers);
        } else {
            setUsers([]); 
            showToast("ရှာမတွေ့ပါ။ (စာလုံးအကြီးအသေး မှန်ကန်စွာ ရိုက်ထည့်ရန် လိုအပ်နိုင်ပါသည်)"); 
        }
        
        setUsersPage(1);
    } catch (e) {
        console.error(e);
        showToast("ရှာဖွေရာတွင် အမှားအယွင်းဖြစ်နေပါသည်။");
    } finally {
        isSyncing.current = false;
    }
  };

  // Server-side search & limit သုံးထားသဖြင့် local filter အသစ်ထပ်မလုပ်တော့ပါ။ 
  const adminFilteredUsers = [...users].sort((a, b) => new Date(b.lastLoginAt || 0).getTime() - new Date(a.lastLoginAt || 0).getTime());
  const paginatedUsers = adminFilteredUsers.slice((usersPage - 1) * usersPerPage, usersPage * usersPerPage);

  const adminPendingPoints = pointRequests.filter(p => p.status === 'pending');
  const adminFilteredPoints = adminPendingPoints.filter(p => p.username.toLowerCase().includes(adminPointSearch.toLowerCase()) || p.idCode.toLowerCase().includes(adminPointSearch.toLowerCase()));

  const historySource = (bulkDeleteDateFrom && bulkDeleteDateTo) ? bulkDeleteRecords : pointRequests;
  const adminFilteredHistory = historySource.filter(r => r.username.toLowerCase().includes(adminHistorySearch.toLowerCase()) || r.idCode.toLowerCase().includes(adminHistorySearch.toLowerCase()));
  const paginatedHistory = adminFilteredHistory.slice((historyPage - 1) * historyPerPage, historyPage * historyPerPage);

  const adminFilteredLogs = adminLogs.filter(l => l.adminName.toLowerCase().includes(adminLogSearch.toLowerCase()) || l.targetUser.toLowerCase().includes(adminLogSearch.toLowerCase()) || l.action.toLowerCase().includes(adminLogSearch.toLowerCase()));
  const paginatedLogs = adminFilteredLogs.slice((adminLogPage - 1) * adminLogPerPage, adminLogPage * adminLogPerPage);

  const adminUploadSafe = adminUploadedSearch.toLowerCase().replace(/\s+/g, '');
  const adminUploadedShowsFiltered = shows.filter(s => {
    const en = (s.title_en || '').toLowerCase().replace(/\s+/g, '');
    const mm = (s.title_mm || '').toLowerCase().replace(/\s+/g, '');
    return en.includes(adminUploadSafe) || mm.includes(adminUploadSafe);
  });
  const paginatedShows = adminUploadedShowsFiltered.slice((showsPage - 1) * showsPerPage, showsPage * showsPerPage);

  const adminFilteredPromos = promotions.filter(p => (p.title_en?.toLowerCase().includes(adminPromoSearch.toLowerCase()) || p.title_mm?.toLowerCase().includes(adminPromoSearch.toLowerCase())));
  const adminFilteredFaqs = faqs.filter(f => (f.title_en?.toLowerCase().includes(adminFaqSearch.toLowerCase()) || f.title_mm?.toLowerCase().includes(adminFaqSearch.toLowerCase())));

  // NEW: Pre-calculated Paginated Data for Modals
  const pointsSpentLogs = users.flatMap(u => 
      (u.pointHistory || [])
      .filter(log => log.type === 'buy_vip')
      .map(log => {
          const matchedShow = shows.find(s => s.id === log.title || s.title_en === log.title || s.title_mm === log.title);
          const displayTitle = matchedShow 
            ? `${matchedShow.title_en || ''} ${matchedShow.title_en && matchedShow.title_mm ? ' / ' : ''} ${matchedShow.title_mm || ''}` 
            : log.title;
          return { username: u.username, title: displayTitle, amount: Math.abs(log.amount), date: log.date };
      })
  ).filter(log => log.username.toLowerCase().includes((pointsSpentSearch || '').toLowerCase()))
   .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const paginatedPointsSpentLogs = pointsSpentLogs.slice((pointsSpentPage - 1) * pointsSpentPerPage, pointsSpentPage * pointsSpentPerPage);

  const activeDashSource = (dashDateFrom || dashDateTo) ? (dashFilteredReqs || []) : pointRequests;
  const methodDetailLogs = activeDashSource.filter(req => {
      if (req.status !== 'approved' || req.provider !== selectedMethodForDetail) return false;
      return true;
  }).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const paginatedMethodDetailLogs = methodDetailLogs.slice((methodDetailPage - 1) * methodDetailPerPage, methodDetailPage * methodDetailPerPage);

  const myNotis = notifications.filter(n => n.targetUser === 'all' || n.targetUser === currentUser?.username || (currentUser?.role === 'admin' && n.targetUser === 'admin')).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const unreadNotiCount = myNotis.filter(n => {
    if (n.targetUser === 'all') return !(n.readBy && currentUser && n.readBy.includes(currentUser.username));
    return !n.isRead;
  }).length;

  const myPersonalNotis: UserNotificationItem[] = (currentUser && currentUser.role !== 'admin' && Array.isArray(currentUser.userNotifications))
    ? [...currentUser.userNotifications].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];
  const unreadPersonalNotiCount = myPersonalNotis.filter(n => !n.isRead).length;

  // DERIVED DATA FOR USER DETAIL HISTORY
  let combinedHistory: any[] = [];
  if (userDetailModal) {
      const userReqs = pointRequests.filter(p => p.username === userDetailModal.username).map(r => ({
          id: r.id, date: r.date, type: 'Deposit', paymentType: r.provider, txnId: r.idCode, amount: r.amount || r.requestedAmount, status: r.status, remark: r.remark, remainingBalance: r.remainingBalance
      }));
      const userBonus = (userDetailModal.pointHistory || []).map(b => {
          let displayTitle = b.title;
          if (b.type === 'buy_vip') {
              const matchedShow = shows.find(s => s.id === b.title || s.title_en === b.title || s.title_mm === b.title);
              if (matchedShow) displayTitle = matchedShow.title_mm || matchedShow.title_en || b.title;
          }
          return {
              id: b.id, date: b.date, 
              type: b.type === 'admin_bonus' ? 'Admin Adjustment' : b.type === 'buy_vip' ? 'Buy VIP' : 'Usage',
              paymentType: 'System', txnId: 'N/A', amount: b.amount, status: 'approved', remark: displayTitle, remainingBalance: b.remainingBalance
          };
      });
      combinedHistory = [...userReqs, ...userBonus].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      if (userDetailSearch) {
          combinedHistory = combinedHistory.filter(h =>
              (h.txnId && h.txnId.toLowerCase().includes(userDetailSearch.toLowerCase())) ||
              (h.paymentType && h.paymentType.toLowerCase().includes(userDetailSearch.toLowerCase())) ||
              (h.remark && h.remark.toLowerCase().includes(userDetailSearch.toLowerCase()))
          );
      }
      if (userDetailTypeFilter !== 'All') {
          combinedHistory = combinedHistory.filter(h => h.type === userDetailTypeFilter);
      }
      if (userDetailDateFrom && userDetailDateTo) {
          combinedHistory = combinedHistory.filter(h => {
              const hDate = new Date(h.date).getTime();
              const fDate = new Date(userDetailDateFrom).setHours(0,0,0,0);
              const tDate = new Date(userDetailDateTo).setHours(23,59,59,999);
              return hDate >= fDate && hDate <= tDate;
          });
      }
  }
  const paginatedUserHistory = combinedHistory.slice((userDetailHistoryPage - 1) * userDetailHistoryPerPage, userDetailHistoryPage * userDetailHistoryPerPage);


  if (!isClient) return null;

  if (isInitialLoad) {
    return (
      <div translate="no" className="notranslate min-h-screen bg-gradient-to-br from-[#dce6f0] to-[#cedbe8] flex flex-col items-center justify-center text-[#0f2942]" style={{ fontFamily: "'Cambria', 'Caladea', 'Times New Roman', 'Pyidaungsu', 'Noto Sans Myanmar', serif" }}>
        <div className="w-12 h-12 border-4 border-[#0284c7] border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="font-bold tracking-widest uppercase text-sm text-[#0f3d56]">Loading Jbsehunjae’s World...</p>
      </div>
    );
  }

  // ==========================================
  // 6. RENDER JSX
  // ==========================================
  return (
    <div translate="no" className="sw-unified-root notranslate min-h-screen bg-gradient-to-br from-[#dce6f0] to-[#cedbe8] text-[#132236] pb-20" style={{ fontFamily: "'Cambria', 'Caladea', 'Times New Roman', 'Pyidaungsu', 'Noto Sans Myanmar', serif" }}>
      
      {/* CSS For Right to Left Marquee & Calendar Icon Invert */}
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Caladea:wght@400;700&family=JetBrains+Mono:wght@400;600&family=Noto+Sans+Myanmar:wght@400;500;600;700&display=swap');
        @keyframes marqueeRTL {
          0% { transform: translateX(100vw); }
          100% { transform: translateX(-100%); }
        }
        .animate-marquee-rtl {
          display: inline-block;
          white-space: nowrap;
          animation: marqueeRTL 20s linear infinite;
          will-change: transform;
        }
        ::-webkit-calendar-picker-indicator {
          filter: none !important;
          opacity: 0.85;
          cursor: pointer;
        }

        /* =====================================================================
           UNIFIED EYE-CARE 5D THEME & TYPOGRAPHY (MAIN WEBSITE + ADMIN PANEL)
           ===================================================================== */
        .sw-unified-root,
        .sw-unified-root *,
        .admin-5d-scope,
        .admin-5d-scope *,
        .admin-modal-5d,
        .admin-modal-5d * {
          font-family: 'Cambria', 'Caladea', 'Times New Roman', 'Pyidaungsu', 'Noto Sans Myanmar', serif !important;
          font-variant-numeric: lining-nums tabular-nums;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
        }
        .sw-unified-root code,
        .sw-unified-root pre,
        .sw-unified-root .font-mono,
        .admin-5d-scope code,
        .admin-5d-scope pre,
        .admin-5d-scope .font-mono,
        .admin-modal-5d code,
        .admin-modal-5d pre,
        .admin-modal-5d .font-mono {
          font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Pyidaungsu', monospace !important;
          font-variant-numeric: lining-nums tabular-nums;
        }
        .admin-5d-scope ::-webkit-calendar-picker-indicator,
        .admin-modal-5d ::-webkit-calendar-picker-indicator {
          filter: none !important;
          opacity: 0.85;
          cursor: pointer;
        }
        .admin-5d-scope {
          background: linear-gradient(160deg, #dce6f0 0%, #cedbe8 100%);
          color: #132236;
        }
        .admin-5d-sidebar {
          background: linear-gradient(180deg, #1b2a3a 0%, #121d29 100%);
          border-right: 1px solid #2a3e54;
          box-shadow: 4px 0 18px rgba(15, 23, 42, 0.22);
        }
        .admin-5d-card {
          background: #ffffff;
          border: 1px solid #b7c9dc;
          border-radius: 14px;
          box-shadow: 0 6px 20px rgba(15, 23, 42, 0.07);
        }
        .admin-5d-panel {
          background: #f4f8fb;
          border: 1px solid #b6c8da;
          border-radius: 15px;
          box-shadow: 0 6px 22px rgba(15, 23, 42, 0.08);
        }
        .admin-5d-basin {
          background: #e4edf5;
          border: 1px solid #bfd0e2;
          border-radius: 12px;
        }
        .admin-5d-input {
          background: #ffffff;
          border: 1px solid #97afc8;
          color: #132236;
          border-radius: 9px;
          font-weight: 400 !important;
          outline: none;
          transition: border-color 0.14s ease, box-shadow 0.14s ease;
        }
        .admin-5d-input::placeholder {
          color: #7b91a7;
        }
        .admin-5d-input:focus {
          border-color: #0284c7;
          box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.14);
        }
        .admin-5d-input:disabled {
          background: #eef4fa;
          color: #64748b;
          cursor: not-allowed;
        }

        /* Static 5D Embossed Glossy Buttons (No Border-Shifting Hover, Clean Text Wrap) */
        .a5d-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          border-radius: 9px;
          font-weight: 600;
          cursor: pointer;
          color: #ffffff;
          white-space: normal;
          text-align: center;
          line-height: 1.35;
          max-width: 100%;
          box-sizing: border-box;
          overflow-wrap: break-word;
          word-break: break-word;
          user-select: none;
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.32);
          transition: filter 0.14s ease, box-shadow 0.14s ease;
        }
        .a5d-btn.whitespace-nowrap { white-space: nowrap; }
        .a5d-btn:hover:not(:disabled) { filter: brightness(1.07); }
        .a5d-btn:disabled { opacity: 0.48; cursor: not-allowed; filter: grayscale(0.35); }

        .a5d-teal {
          background: linear-gradient(180deg, #14b8a6 0%, #0d9488 52%, #0f766e 100%);
          border: 1px solid #5eead4;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.5), inset 0 -2px 3px rgba(6,56,52,0.4), 0 3px 0 #0b534d, 0 4px 10px rgba(15,118,110,0.22);
        }
        .a5d-teal:active:not(:disabled) { box-shadow: inset 0 2px 5px rgba(0,0,0,0.35), 0 1px 0 #0b534d; }

        .a5d-blue {
          background: linear-gradient(180deg, #38bdf8 0%, #0284c7 52%, #0369a1 100%);
          border: 1px solid #7dd3fc;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.55), inset 0 -2px 3px rgba(7,56,86,0.42), 0 3px 0 #074c74, 0 4px 10px rgba(2,132,199,0.22);
        }
        .a5d-blue:active:not(:disabled) { box-shadow: inset 0 2px 5px rgba(0,0,0,0.35), 0 1px 0 #074c74; }

        .a5d-green {
          background: linear-gradient(180deg, #34d399 0%, #10b981 52%, #059669 100%);
          border: 1px solid #86efac;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.52), inset 0 -2px 3px rgba(6,78,59,0.4), 0 3px 0 #065f46, 0 4px 10px rgba(5,150,105,0.22);
        }
        .a5d-green:active:not(:disabled) { box-shadow: inset 0 2px 5px rgba(0,0,0,0.35), 0 1px 0 #065f46; }

        .a5d-red {
          background: linear-gradient(180deg, #e0525e 0%, #c0323f 52%, #9b222d 100%);
          border: 1px solid #f4979f;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.45), inset 0 -2px 3px rgba(80,10,18,0.42), 0 3px 0 #6e151d, 0 4px 10px rgba(155,34,45,0.22);
        }
        .a5d-red:active:not(:disabled) { box-shadow: inset 0 2px 5px rgba(0,0,0,0.4), 0 1px 0 #6e151d; }

        .a5d-amber {
          background: linear-gradient(180deg, #f59e0b 0%, #d97706 52%, #b45309 100%);
          border: 1px solid #fde047;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.52), inset 0 -2px 3px rgba(113,63,18,0.4), 0 3px 0 #78350f, 0 4px 10px rgba(161,98,7,0.22);
        }
        .a5d-amber:active:not(:disabled) { box-shadow: inset 0 2px 5px rgba(0,0,0,0.35), 0 1px 0 #78350f; }

        .a5d-purple {
          background: linear-gradient(180deg, #a855f7 0%, #7e22ce 52%, #6b21a8 100%);
          border: 1px solid #d8b4fe;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.45), inset 0 -2px 3px rgba(59,7,100,0.42), 0 3px 0 #4c1d95, 0 4px 10px rgba(107,33,168,0.22);
        }
        .a5d-purple:active:not(:disabled) { box-shadow: inset 0 2px 5px rgba(0,0,0,0.38), 0 1px 0 #4c1d95; }

        .a5d-slate {
          background: linear-gradient(180deg, #64798f 0%, #4b6076 52%, #384b5e 100%);
          border: 1px solid #8ea4ba;
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.35), inset 0 -2px 3px rgba(15,23,42,0.4), 0 3px 0 #263544, 0 4px 9px rgba(15,23,42,0.18);
        }
        .a5d-slate:active:not(:disabled) { box-shadow: inset 0 2px 5px rgba(0,0,0,0.4), 0 1px 0 #263544; }

        .a5d-pill {
          background: linear-gradient(180deg, #ffffff 0%, #e6eff8 100%);
          border: 1px solid #a6bed6;
          color: #1f3b57;
          border-radius: 10px;
          font-weight: 600;
          cursor: pointer;
          box-shadow: inset 0 1px 0 #ffffff, 0 2.5px 0 #adc2d8;
          transition: filter 0.14s ease;
        }
        .a5d-pill:hover { filter: brightness(0.97); }
        .a5d-pill.active {
          background: linear-gradient(180deg, #0ea5e9 0%, #0284c7 55%, #0369a1 100%);
          border-color: #7dd3fc;
          color: #ffffff;
          text-shadow: 0 1px 1px rgba(0,0,0,0.25);
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.45), 0 2.5px 0 #074c74;
        }

        /* Colorful 5D Sidebar Menu (Light Pastel -> Rich Vivid on Active) */
        .admin-nav-btn {
          width: 100%;
          text-align: left;
          padding: 10px 12px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          font-size: 13.5px;
          line-height: 1.35;
          font-weight: 500;
          cursor: pointer;
          overflow-wrap: break-word;
          transition: filter 0.14s ease, box-shadow 0.14s ease;
        }
        .admin-nav-btn.is-active { font-weight: 700; }
        .admin-nav-btn:hover { filter: brightness(1.03); }
        .admin-nav-btn.is-active:hover { filter: brightness(1.05); }

        .admin-nav-c1 { background: linear-gradient(180deg, #f2fbff 0%, #cbeaff 100%); border: 1px solid #38bdf8; border-left: 4.5px solid #0284c7; color: #0c4a6e; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #0ea5e9, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c1.is-active { background: linear-gradient(180deg, #0ea5e9 0%, #0369a1 100%); border: 1px solid #7dd3fc; border-left: 4.5px solid #bae6fd; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #075985, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c2 { background: linear-gradient(180deg, #ecfdf5 0%, #b8f4d6 100%); border: 1px solid #34d399; border-left: 4.5px solid #059669; color: #065f46; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #10b981, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c2.is-active { background: linear-gradient(180deg, #10b981 0%, #047857 100%); border: 1px solid #6ee7b7; border-left: 4.5px solid #a7f3d0; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #064e3b, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c3 { background: linear-gradient(180deg, #fffbeb 0%, #fde293 100%); border: 1px solid #fbbf24; border-left: 4.5px solid #d97706; color: #78350f; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #f59e0b, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c3.is-active { background: linear-gradient(180deg, #f59e0b 0%, #b45309 100%); border: 1px solid #fde68a; border-left: 4.5px solid #fef3c7; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #78350f, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c4 { background: linear-gradient(180deg, #f5f3ff 0%, #dcd7fe 100%); border: 1px solid #818cf8; border-left: 4.5px solid #4f46e5; color: #312e81; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #6366f1, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c4.is-active { background: linear-gradient(180deg, #6366f1 0%, #4338ca 100%); border: 1px solid #c7d2fe; border-left: 4.5px solid #e0e7ff; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #312e81, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c5 { background: linear-gradient(180deg, #f0fdfa 0%, #a6f4ea 100%); border: 1px solid #2dd4bf; border-left: 4.5px solid #0d9488; color: #115e59; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #14b8a6, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c5.is-active { background: linear-gradient(180deg, #14b8a6 0%, #0f766e 100%); border: 1px solid #5eead4; border-left: 4.5px solid #ccfbf1; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #134e4a, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c6 { background: linear-gradient(180deg, #fff1f2 0%, #fecad2 100%); border: 1px solid #fb7185; border-left: 4.5px solid #e11d48; color: #881337; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #f43f5e, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c6.is-active { background: linear-gradient(180deg, #f43f5e 0%, #be123c 100%); border: 1px solid #fda4af; border-left: 4.5px solid #ffe4e6; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #881337, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c7 { background: linear-gradient(180deg, #faf5ff 0%, #e9d5ff 100%); border: 1px solid #c084fc; border-left: 4.5px solid #9333ea; color: #581c87; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #a855f7, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c7.is-active { background: linear-gradient(180deg, #a855f7 0%, #7e22ce 100%); border: 1px solid #d8b4fe; border-left: 4.5px solid #f3e8ff; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #581c87, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c8 { background: linear-gradient(180deg, #eff6ff 0%, #c2dcfe 100%); border: 1px solid #60a5fa; border-left: 4.5px solid #2563eb; color: #1e3a8a; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #3b82f6, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c8.is-active { background: linear-gradient(180deg, #3b82f6 0%, #1d4ed8 100%); border: 1px solid #93c5fd; border-left: 4.5px solid #dbeafe; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #1e3a8a, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c9 { background: linear-gradient(180deg, #f0fdf4 0%, #bbf7d0 100%); border: 1px solid #4ade80; border-left: 4.5px solid #16a34a; color: #14532d; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #22c55e, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c9.is-active { background: linear-gradient(180deg, #22c55e 0%, #15803d 100%); border: 1px solid #86efac; border-left: 4.5px solid #dcfce7; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #14532d, 0 5px 14px rgba(0,0,0,0.34); }

        .admin-nav-c10 { background: linear-gradient(180deg, #ecfeff 0%, #bae6fd 100%); border: 1px solid #38bdf8; border-left: 4.5px solid #0284c7; color: #0c4a6e; text-shadow: 0 1px 0 rgba(255,255,255,0.78); box-shadow: inset 0 2px 2px rgba(255,255,255,0.92), 0 3px 0 #0ea5e9, 0 4px 10px rgba(0,0,0,0.24); }
        .admin-nav-c10.is-active { background: linear-gradient(180deg, #0284c7 0%, #075985 100%); border: 1px solid #7dd3fc; border-left: 4.5px solid #e0f2fe; color: #ffffff; text-shadow: 0 1px 2px rgba(0,0,0,0.38); box-shadow: inset 0 2px 2px rgba(255,255,255,0.45), 0 3px 0 #0c4a6e, 0 5px 14px rgba(0,0,0,0.34); }

        /* Clean Web App Data Table Styling inside Admin & Admin Modals */
        .a5d-table-wrap {
          overflow-x: auto;
          background: #ffffff;
          border: 1px solid #b7c9dc;
          border-radius: 12px;
        }
        .a5d-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13.5px;
          color: #1e293b;
        }
        .a5d-table thead {
          background: #dce7f3;
          border-bottom: 2px solid #b5c9de;
        }
        .a5d-table thead th {
          padding: 11px 14px;
          font-size: 12px;
          font-weight: 700;
          color: #0f3d56;
          text-transform: uppercase;
          letter-spacing: 0.25px;
          white-space: nowrap;
        }
        .a5d-table tbody td {
          padding: 11px 14px;
          border-bottom: 1px solid #e2ebf4;
          color: #1e293b;
          font-weight: 400;
          line-height: 1.54;
          vertical-align: middle;
        }
        .a5d-table tbody tr:nth-child(even) { background: #f8fbfe; }
        .a5d-table tbody tr:hover { background: #eaf4ff; }

        /* Settings Box Launcher Cards */
        .a5d-set-box {
          border-radius: 14px;
          padding: 18px;
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 12px;
          min-width: 0;
          overflow-wrap: break-word;
          transition: filter 0.14s ease, box-shadow 0.14s ease;
        }
        .a5d-set-box:hover { filter: brightness(0.98); }

        /* Wizard Stepper */
        .a5d-wiz-btn {
          background: linear-gradient(180deg, #ffffff 0%, #ebf1f7 100%);
          border: 1px solid #b6c8dc;
          border-radius: 10px;
          padding: 8px 10px;
          color: #3a5068;
          display: flex;
          align-items: center;
          gap: 8px;
          text-align: left;
          cursor: pointer;
          box-shadow: inset 0 1px 0 #ffffff, 0 2.5px 0 #b7c8da;
          transition: filter 0.14s ease;
        }
        .a5d-wiz-btn:hover { filter: brightness(0.98); color: #0f2942; }
        .a5d-wiz-btn.active {
          background: linear-gradient(180deg, #0ea5e9 0%, #0284c7 100%);
          border-color: #7dd3fc;
          color: #ffffff;
          text-shadow: 0 1px 2px rgba(0,0,0,0.25);
          box-shadow: inset 0 1px 1px rgba(255,255,255,0.45), 0 2.5px 0 #074c74;
        }
        .a5d-wiz-btn.done {
          background: linear-gradient(180deg, #ecfdf5 0%, #d1fae5 100%);
          border-color: #34d399;
          color: #065f46;
          box-shadow: inset 0 1px 0 #ffffff, 0 2.5px 0 #6ee7b7;
        }

        /* Admin 5D Modal Shell */
        .admin-modal-shell {
          background: #f4f8fb;
          border: 1px solid #94aec9;
          border-radius: 16px;
          box-shadow: 0 24px 55px rgba(15, 23, 42, 0.42);
          color: #132236;
          overflow: hidden;
        }
        .admin-modal-hdr {
          background: linear-gradient(180deg, #1b2a3a 0%, #121d29 100%);
          border-bottom: 2px solid #0284c7;
          color: #ffffff;
        }

      `}} />

      {/* --- TOAST --- */}
      {toastMessage && (
        <div className="admin-modal-5d fixed top-24 right-6 z-[350] flex items-center gap-3 px-5 py-3 rounded-xl shadow-2xl animate-bounce bg-[#0f766e] text-white border border-[#5eead4]">
          <Sparkles className="w-5 h-5 text-[#99f6e4]" />
          <span className="font-semibold text-sm">{toastMessage}</span>
        </div>
      )}

      {/* --- MOBILE SIDEBAR MENU (HAMBURGER) --- */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-[100] flex lg:hidden">
          <div className="absolute inset-0 bg-[#0f172a]/65 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <div className="admin-5d-sidebar relative w-72 max-w-[82%] h-full shadow-2xl flex flex-col animate-slide-in">
             <div className="flex justify-between items-center p-4 border-b border-[#2a3e54] bg-[#14202e]">
                <h3 className="text-lg font-bold text-[#7dd3fc] tracking-wider">Menu</h3>
                <button onClick={() => setSidebarOpen(false)} className="text-slate-300 hover:text-white transition p-1"><X className="w-6 h-6"/></button>
             </div>
             
             {/* Unauthenticated User Quick Actions in Sidebar */}
             {!currentUser && (
                <div className="p-4 flex gap-2 border-b border-[#2a3e54]">
                  <button onClick={() => {setAuthMode('login'); setAuthModalOpen(true); setSidebarOpen(false);}} className="a5d-btn a5d-blue flex-1 text-xs py-2">{t.loginBtn}</button>
                  <button onClick={() => {setAuthMode('register'); setAuthModalOpen(true); setSidebarOpen(false);}} className="a5d-btn a5d-teal flex-1 text-xs py-2">{t.signUpBtn}</button>
                </div>
             )}

             <nav className="flex-1 overflow-y-auto p-4 flex flex-col">
                <div className="space-y-3">
                  <button onClick={() => {setActiveTab('home'); setAdminDashboardOpen(false); setSidebarOpen(false);}} className={`admin-nav-btn admin-nav-c1 ${activeTab === 'home' && !adminDashboardOpen ? 'is-active' : ''}`}><span className="flex items-center gap-2.5"><Home className="w-4 h-4"/> {t.home}</span></button>
                  <button onClick={() => {setActiveTab('promo'); setAdminDashboardOpen(false); setSidebarOpen(false);}} className={`admin-nav-btn admin-nav-c7 ${activeTab === 'promo' && !adminDashboardOpen ? 'is-active' : ''}`}><span className="flex items-center gap-2.5"><Gift className="w-4 h-4"/> {t.promotions}</span></button>
                  <button onClick={() => {setActiveTab('faq'); setAdminDashboardOpen(false); setSidebarOpen(false);}} className={`admin-nav-btn admin-nav-c8 ${activeTab === 'faq' && !adminDashboardOpen ? 'is-active' : ''}`}><span className="flex items-center gap-2.5"><HelpCircle className="w-4 h-4"/> {t.faq}</span></button>
                  
                  {currentUser?.role === 'admin' && (
                    <button onClick={() => {syncLatestData(); setAdminDashboardOpen(true); setSidebarOpen(false);}} className={`admin-nav-btn admin-nav-c6 mt-4 ${adminDashboardOpen ? 'is-active' : ''}`}>
                      <ShieldCheck className="w-5 h-5"/> {t.adminPanel}
                    </button>
                  )}
                </div>

                {/* Dynamic Contact Links inside Sidebar (Available anytime) */}
                <div className="mt-8 pt-5 border-t border-[#2a3e54]">
                   <h4 className="text-xs font-bold text-[#7dd3fc] mb-3 uppercase tracking-wider">{lang === 'en' ? 'Contact Us' : 'ဆက်သွယ်ရန်'}</h4>
                   <div className="space-y-2">
                      {siteConfig.socialLinks?.map(link => (
                         <a key={link.id} href={link.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-2.5 bg-[#162332] hover:bg-[#1e3247] border border-[#2a3e54] rounded-xl transition text-slate-200 hover:text-white font-semibold text-sm">
                           {link.logo ? <img src={link.logo} alt={link.platform} className="w-5 h-5 object-contain rounded-full" /> : getSocialIcon(link.platform)} 
                           {link.platform}
                         </a>
                      ))}
                   </div>
                </div>
             </nav>
          </div>
        </div>
      )}

      {/* --- DESKTOP & MOBILE NAVIGATION HEADER --- */}
      <header className="sticky top-0 z-40 bg-gradient-to-b from-[#1b2a3a] to-[#121d29] border-b border-[#2a3e54] px-4 py-3 flex flex-wrap gap-4 items-center justify-between shadow-lg">
        <div className="flex items-center gap-4 lg:gap-8">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-slate-200 hover:text-white"><Menu className="w-7 h-7" /></button>
          <a href="#" className="flex items-center gap-2 group" onClick={() => {setActiveTab('home'); setAdminDashboardOpen(false); setSelectedShow(null);}}>
            <div className="text-xl md:text-2xl font-bold tracking-wider bg-gradient-to-r from-[#7dd3fc] via-[#e0f2fe] to-[#5eead4] bg-clip-text text-transparent">Jbsehunjae’s World</div>
          </a>
          <nav className="hidden lg:flex items-center gap-1.5 bg-[#0f1822] p-1 rounded-xl border border-[#2b4057]">
            <button onClick={() => {setActiveTab('home'); setAdminDashboardOpen(false);}} className={`px-4 py-1.5 rounded-lg flex items-center gap-2 text-sm transition ${activeTab === 'home' && !adminDashboardOpen ? 'a5d-btn a5d-blue' : 'text-slate-300 hover:text-white font-semibold'}`}><Home className="w-4 h-4"/> {t.home}</button>
            <button onClick={() => {setActiveTab('promo'); setAdminDashboardOpen(false);}} className={`px-4 py-1.5 rounded-lg flex items-center gap-2 text-sm transition ${activeTab === 'promo' && !adminDashboardOpen ? 'a5d-btn a5d-purple' : 'text-slate-300 hover:text-white font-semibold'}`}><Gift className="w-4 h-4"/> {t.promotions}</button>
            <button onClick={() => {setActiveTab('faq'); setAdminDashboardOpen(false);}} className={`px-4 py-1.5 rounded-lg flex items-center gap-2 text-sm transition ${activeTab === 'faq' && !adminDashboardOpen ? 'a5d-btn a5d-teal' : 'text-slate-300 hover:text-white font-semibold'}`}><HelpCircle className="w-4 h-4"/> {t.faq}</button>
            
            {/* Desktop Contact Us Dropdown (Visible to everyone) */}
            <div className="relative group hidden lg:block">
               <button className="px-4 py-1.5 rounded-lg flex items-center gap-2 text-sm font-semibold transition text-slate-300 hover:text-white">
                  <Phone className="w-4 h-4"/> {t.contactUs}
               </button>
               <div className="absolute top-full left-0 mt-1.5 w-52 bg-white border border-[#b7c9dc] rounded-xl shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all flex flex-col overflow-hidden z-50">
                  {siteConfig.socialLinks?.map(link => (
                     <a key={link.id} href={link.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 hover:bg-[#eaf4ff] transition text-[#0f2942] font-semibold text-sm border-b border-[#e2ebf4] last:border-b-0">
                       {link.logo ? <img src={link.logo} alt={link.platform} className="w-5 h-5 object-contain rounded-full bg-white/10 p-0.5" /> : getSocialIcon(link.platform)} 
                       {link.platform}
                     </a>
                  ))}
               </div>
            </div>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 bg-[#162332] border border-[#354d66] hover:border-[#38bdf8] rounded-lg px-2.5 py-1.5 transition cursor-pointer shrink-0">
            <Globe className="w-4 h-4 text-[#38bdf8]" />
            <select value={lang} onChange={(e) => setLang(e.target.value as 'mm' | 'en')} className="bg-[#162332] text-white text-xs font-semibold focus:outline-none cursor-pointer">
              <option value="mm">မြန်မာ</option>
              <option value="en">English</option>
            </select>
          </div>
          <div className="relative hidden sm:block">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
            <input type="text" placeholder={t.searchPlaceholder} value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="admin-5d-input pl-9 pr-4 py-1.5 rounded-full text-xs w-52" />
          </div>

          {currentUser ? (
            <div className="flex items-center gap-2 sm:gap-4 font-sans relative">
              {currentUser.role === 'admin' && (
                <button onClick={() => {syncLatestData(); setAdminDashboardOpen(true);}} className="hidden sm:flex a5d-btn a5d-red text-xs px-3.5 py-1.5">
                  <ShieldCheck className="w-4 h-4" /> Admin
                </button>
              )}
              
              {/* NOTIFICATION BELL (Admin Only) */}
              {currentUser.role === 'admin' && (
                <div className="relative shrink-0" ref={notiRef}>
                   <button onClick={() => {setNotiDropdownOpen(!notiDropdownOpen);}} className="p-2 bg-[#162332] rounded-full border border-[#354d66] hover:border-[#38bdf8] transition relative flex items-center justify-center">
                      <Bell className={`w-5 h-5 ${unreadNotiCount > 0 ? 'text-[#38bdf8]' : 'text-slate-300'}`} />
                      {unreadNotiCount > 0 && <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[9px] font-bold w-4 h-4 flex items-center justify-center rounded-full border border-[#121d29] animate-pulse">{unreadNotiCount}</span>}
                   </button>
                   
                   {/* NOTIFICATION DROPDOWN */}
                   {notiDropdownOpen && (
                     <div className="admin-modal-shell fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-12 sm:mt-1 w-auto sm:w-[330px] max-h-[70vh] sm:max-h-[80vh] z-[200] flex flex-col animate-fade-in mx-auto">
                        <div className="admin-modal-hdr px-4 py-3 flex justify-between items-center">
                          <h4 className="font-bold text-white flex items-center gap-2 text-sm"><Bell className="w-4 h-4 text-[#38bdf8]"/> {t.notifications}</h4>
                          {myNotis.length > 0 && <button onClick={() => setNotifications(notifications.map(n => {
                            const isMine = n.targetUser === 'all' || n.targetUser === currentUser?.username || (currentUser?.role === 'admin' && n.targetUser === 'admin');
                            if (!isMine) return n;
                            if (n.targetUser === 'all' && currentUser) {
                              const currentReadBy = n.readBy || [];
                              return currentReadBy.includes(currentUser.username) ? n : { ...n, readBy: [...currentReadBy, currentUser.username] };
                            }
                            return { ...n, isRead: true };
                          }))} className="text-[11px] text-[#7dd3fc] hover:text-white transition font-semibold">{t.markAllRead}</button>}
                        </div>
                        <div className="flex-1 overflow-y-auto max-h-[300px] custom-scrollbar">
                           {myNotis.length === 0 ? <p className="text-xs text-[#64748b] text-center py-6 bg-white">{t.noNoti}</p> : myNotis.map(n => {
                             const isActuallyRead = n.targetUser === 'all' ? (n.readBy && currentUser && n.readBy.includes(currentUser.username)) : n.isRead;
                             return (
                             <div key={n.id} onClick={() => handleNotiClick(n)} className={`p-3.5 border-b border-[#e2ebf4] cursor-pointer hover:bg-[#eaf4ff] transition flex gap-3 ${isActuallyRead ? 'bg-white opacity-75' : 'bg-[#eef7ff] border-l-4 border-l-[#0284c7]'}`}>
                                <div className="shrink-0 mt-0.5">
                                  {n.actionType === 'point_request' ? <AlertCircle className="w-5 h-5 text-[#d97706]"/> : n.actionType === 'point_approve' ? <CheckCircle className="w-5 h-5 text-[#059669]"/> : n.actionType === 'point_reject' ? <XCircle className="w-5 h-5 text-[#dc2626]"/> : <Mail className="w-5 h-5 text-[#0284c7]"/>}
                                </div>
                                <div>
                                  <p className={`text-xs ${isActuallyRead ? 'text-[#334155]' : 'text-[#0f2942] font-bold'} mb-1`}>{n.message}</p>
                                  <span className="text-[10px] text-[#64748b]">{formatDateTime(n.date)}</span>
                                </div>
                             </div>
                             );
                           })}
                        </div>
                     </div>
                   )}
                </div>
              )}

              {/* PERSONAL NOTIFICATION BELL (Normal Users — Only Their Own Deposit Approve/Reject Alerts) */}
              {currentUser.role !== 'admin' && (
                <div className="relative shrink-0" ref={notiRef}>
                   <button onClick={() => {
                     const willOpen = !notiDropdownOpen;
                     setNotiDropdownOpen(willOpen);
                     if (willOpen) syncLatestData();
                   }} className="p-2 bg-[#162332] rounded-full border border-[#354d66] hover:border-[#38bdf8] transition relative flex items-center justify-center" title={t.notifications}>
                      <Bell className={`w-5 h-5 ${unreadPersonalNotiCount > 0 ? 'text-[#38bdf8]' : 'text-slate-300'}`} />
                      {unreadPersonalNotiCount > 0 && <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[9px] font-bold w-4 h-4 flex items-center justify-center rounded-full border border-[#121d29] animate-pulse">{unreadPersonalNotiCount}</span>}
                   </button>

                   {notiDropdownOpen && (
                     <div className="admin-modal-shell fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-12 sm:mt-1 w-auto sm:w-[340px] max-h-[70vh] sm:max-h-[80vh] z-[200] flex flex-col animate-fade-in mx-auto">
                        <div className="admin-modal-hdr px-4 py-3 flex justify-between items-center gap-2">
                          <h4 className="font-bold text-white flex items-center gap-2 text-sm"><Bell className="w-4 h-4 text-[#38bdf8]"/> {t.notifications}</h4>
                          <div className="flex items-center gap-2.5">
                            <button onClick={() => syncLatestData(true)} className="text-[11px] text-[#7dd3fc] hover:text-white transition font-semibold flex items-center gap-1" title="Refresh">
                              <RefreshCw className="w-3.5 h-3.5"/>
                            </button>
                            {unreadPersonalNotiCount > 0 && (
                              <button onClick={handleMarkAllUserNotisRead} className="text-[11px] text-[#7dd3fc] hover:text-white transition font-semibold">{t.markAllRead}</button>
                            )}
                          </div>
                        </div>
                        <div className="flex-1 overflow-y-auto max-h-[320px] custom-scrollbar bg-white">
                           {myPersonalNotis.length === 0 ? (
                             <p className="text-xs text-[#64748b] text-center py-6 bg-white">{t.noNoti}</p>
                           ) : myPersonalNotis.map(n => (
                             <div
                               key={n.id}
                               onClick={() => handleUserPersonalNotiClick(n)}
                               className={`p-3.5 border-b border-[#e2ebf4] cursor-pointer hover:bg-[#eaf4ff] transition flex gap-3 ${
                                 n.isRead
                                   ? 'bg-white opacity-80'
                                   : (n.type === 'point_reject' ? 'bg-[#fef2f2] border-l-4 border-l-[#dc2626]' : 'bg-[#ecfdf5] border-l-4 border-l-[#059669]')
                               }`}
                             >
                                <div className="shrink-0 mt-0.5">
                                  {n.type === 'point_approve'
                                    ? <CheckCircle className="w-5 h-5 text-[#059669]"/>
                                    : <XCircle className="w-5 h-5 text-[#dc2626]"/>}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2 mb-0.5">
                                    <p className={`text-xs truncate ${n.isRead ? 'text-[#334155] font-semibold' : 'text-[#0f2942] font-bold'}`}>{n.title}</p>
                                    {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#0284c7] shrink-0"></span>}
                                  </div>
                                  <p className="text-[11.5px] text-[#334155] line-clamp-2 mb-1">{n.message}</p>
                                  {n.remark && (
                                    <p className={`text-[11px] truncate mb-1 font-medium ${n.type === 'point_reject' ? 'text-[#b91c1c]' : 'text-[#0f766e]'}`}>
                                      {n.type === 'point_reject' ? '⚠️ ' : '💬 '}{n.remark}
                                    </p>
                                  )}
                                  <span className="text-[10px] text-[#64748b]">{formatDateTime(n.date)}</span>
                                </div>
                             </div>
                           ))}
                        </div>
                     </div>
                   )}
                </div>
              )}

        
		{/* BIGGER POINTS BUTTON */}
              <button onClick={async () => {
                try {
                  if (currentUser?.role === 'admin') {
                      await syncLatestData(true); 
                  } else if (currentUser) {
                      const uSnap = await getDoc(doc(db, "Users", currentUser.username));
                      if (uSnap.exists()) {
                          const freshUser = uSnap.data() as UserData;
                          setCurrentUser(freshUser);
                          setUsers([freshUser]);
                      }
                  }
                } catch (error) {
                  console.error("User Balance Fetch Error:", error);
                } finally {
                  setPayStep('menu'); 
                  setPointModalOpen(true);
                }
              }} className="a5d-btn a5d-amber rounded-full px-3.5 py-1.5 sm:px-4 text-xs sm:text-sm shrink-0">
                <Coins className="w-4 h-4 text-[#fef08a]" /> <span>{currentUser.points} {t.pts}</span>
              </button>
              
              {/* BIGGER USER PROFILE BUTTON */}
              <div onClick={() => {syncLatestData(); setUserMenuTab('menu'); setUserMenuOpen(true);}} className="a5d-btn a5d-teal rounded-full p-2 shrink-0">
                 <User className="w-5 h-5 text-white" />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 font-sans">
              <button onClick={() => {setAuthForm({username:'', email:'', password:''}); setAuthError(''); setAuthMode('login'); setAuthModalOpen(true);}} className="a5d-btn a5d-blue text-xs sm:text-sm px-4 sm:px-5 py-1.5">{t.loginBtn}</button>
              <button onClick={() => {setAuthForm({username:'', email:'', password:''}); setAuthError(''); setAuthMode('register'); setAuthModalOpen(true);}} className="hidden sm:inline-flex a5d-btn a5d-teal text-sm px-5 py-1.5">{t.signUpBtn}</button>
            </div>
          )}
        </div>
      </header>

      {/* --- MARQUEE BELOW HEADER (RIGHT TO LEFT) FOR EVERYONE --- */}
      {(siteConfig.marqueeEn || siteConfig.marqueeMm) && (
        <div className="bg-gradient-to-r from-[#162433] via-[#1e3a5f] to-[#162433] text-[#e0f2fe] py-2 overflow-hidden border-b border-[#38bdf8]/30 flex w-full">
          <div className="animate-marquee-rtl text-xs font-semibold w-full">
            {lang === 'en' ? siteConfig.marqueeEn : siteConfig.marqueeMm}
          </div>
        </div>
      )}

      {/* --- RE-SIZED USER PROFILE SLIDE MENU --- */}
      {userMenuOpen && currentUser && (
        <div className="fixed inset-0 z-[100] flex justify-end">
          <div className="absolute inset-0 bg-[#0f172a]/65 backdrop-blur-sm" onClick={() => setUserMenuOpen(false)} />
          <div className="relative w-76 max-w-[82%] bg-[#f4f8fb] h-full shadow-2xl flex flex-col animate-slide-in border-l border-[#94aec9] text-[#132236]">
             
             {userMenuTab === 'menu' ? (
               <>
                 <div className="admin-modal-hdr flex justify-between items-center p-4">
                    <div className="flex items-center gap-3">
                       <div className="w-9 h-9 rounded-full border border-[#7dd3fc] flex items-center justify-center bg-[#0284c7]/30">
                         <User className="w-4 h-4 text-[#7dd3fc]"/>
                       </div>
                       <h3 className="text-base font-bold text-white uppercase tracking-wider">{currentUser.username}</h3>
                    </div>
                    <button onClick={() => setUserMenuOpen(false)} className="text-slate-300 hover:text-white transition"><X className="w-5 h-5"/></button>
                 </div>
                 <div className="p-4 bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] border-b border-[#f59e0b]">
                    <p className="text-xs text-[#92400e] font-semibold mb-0.5">{t.balance}</p>
                    <p className="text-2xl font-bold text-[#b45309]">{currentUser.points} {t.pts}</p>
                 </div>
                 <div className="flex-1 overflow-y-auto p-4 space-y-2 flex flex-col">

		 {/* INBOX MENU (Admin & Normal User Personal Notifications) */}
                    <button onClick={() => setUserMenuTab('messages')} className="w-full flex items-center justify-between p-3 bg-white hover:bg-[#eaf4ff] border border-[#c5d6e8] rounded-xl transition text-[#0f2942] font-semibold text-sm shadow-sm">
                      <div className="flex items-center gap-3 relative"><MessageSquareIcon unreadCount={currentUser.role === 'admin' ? unreadNotiCount : unreadPersonalNotiCount}/> {t.inbox}</div>
                      <ChevronRight className="w-4 h-4 text-[#64748b]"/>
                    </button>

                    <button onClick={() => {setChangePwdModalOpen(true); setUserMenuOpen(false);}} className="w-full flex items-center justify-between p-3 bg-white hover:bg-[#eaf4ff] border border-[#c5d6e8] rounded-xl transition text-[#0f2942] font-semibold text-sm shadow-sm">
                      <div className="flex items-center gap-3"><Key className="w-4 h-4"/> {t.changePwd}</div>
                      <ChevronRight className="w-4 h-4 text-[#64748b]"/>
                    </button>
                    {/* NEW: Logout နှိပ်သည်နှင့် Background Sync များပြတ်တောက်သွားစေရန် window.location.reload() ကို အသုံးပြုထားသည် */}
                    <button onClick={async () => {
                  await auth.signOut(); // Firebase Auth မှ အပြည့်အဝ ထွက်မည်
                  localStorage.removeItem('jbsehunjaes_auth');
                  window.location.reload(); 
                }} className="w-full flex items-center justify-between p-3 bg-white hover:bg-[#eaf4ff] border border-[#c5d6e8] rounded-xl transition text-[#0f2942] font-semibold text-sm shadow-sm">
                      <div className="flex items-center gap-3"><LogOut className="w-4 h-4"/> {t.logout}</div>
                      <ChevronRight className="w-4 h-4 text-[#64748b]"/>
                    </button>

                    {/* Dynamic Contact Links inside Profile */}
                    <div className="mt-auto pt-5 border-t border-[#cbd5e1]">
                      <h4 className="text-xs font-bold text-[#0f3d56] uppercase tracking-wider mb-3">{t.contactUs}</h4>
                      <div className="space-y-2">
                        {siteConfig.socialLinks?.map(link => (
                           <a key={link.id} href={link.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-2.5 bg-white hover:bg-[#eaf4ff] border border-[#c5d6e8] rounded-xl transition text-[#0f2942] font-semibold text-sm shadow-sm">
                             {link.logo ? <img src={link.logo} alt={link.platform} className="w-5 h-5 object-contain rounded-full" /> : getSocialIcon(link.platform)} 
                             {link.platform}
                           </a>
                        ))}
                      </div>
                    </div>
                 </div>
               </>
             ) : (
               // INBOX TAB
               <div className="flex flex-col h-full bg-[#f4f8fb]">
                  <div className="admin-modal-hdr flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      <button onClick={() => setUserMenuTab('menu')} className="p-1.5 rounded-lg text-slate-200 hover:text-white transition bg-white/10"><ChevronLeft className="w-5 h-5"/></button>
                      <h3 className="font-bold text-white flex items-center gap-2 text-sm"><Mail className="w-4 h-4 text-[#38bdf8]"/> {t.inbox}</h3>
                    </div>
                    {currentUser.role === 'admin' ? (
                      myNotis.length > 0 && <button onClick={() => setNotifications(notifications.map(n => {
                        const isMine = n.targetUser === 'all' || n.targetUser === currentUser?.username || (currentUser?.role === 'admin' && n.targetUser === 'admin');
                        if (!isMine) return n;
                        if (n.targetUser === 'all' && currentUser) {
                          const currentReadBy = n.readBy || [];
                          return currentReadBy.includes(currentUser.username) ? n : { ...n, readBy: [...currentReadBy, currentUser.username] };
                        }
                        return { ...n, isRead: true };
                      }))} className="text-[11px] text-[#7dd3fc] hover:text-white transition font-semibold">{t.markAllRead}</button>
                    ) : (
                      unreadPersonalNotiCount > 0 && <button onClick={handleMarkAllUserNotisRead} className="text-[11px] text-[#7dd3fc] hover:text-white transition font-semibold">{t.markAllRead}</button>
                    )}
                  </div>
                  <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                     {currentUser.role === 'admin' ? (
                       myNotis.length === 0 ? <p className="text-[#64748b] text-xs text-center py-6">{t.noNoti}</p> : myNotis.map(n => {
                         const isActuallyRead = n.targetUser === 'all' ? (n.readBy && currentUser && n.readBy.includes(currentUser.username)) : n.isRead;
                         return (
                         <div key={n.id} className={`p-3.5 rounded-xl border flex flex-col gap-2 shadow-sm transition cursor-pointer ${isActuallyRead ? 'bg-white border-[#d5e1ee]' : 'bg-[#eef7ff] border-[#7dd3fc] border-l-4 border-l-[#0284c7]'}`} onClick={() => { if(!isActuallyRead) handleNotiClick(n) }}>
                            <div className="flex justify-between items-start gap-2">
                               <p className={`text-xs ${isActuallyRead ? 'text-[#334155]' : 'text-[#0f2942] font-bold'}`}>{n.message}</p>
                               {!isActuallyRead && <span className="w-2 h-2 rounded-full bg-[#0284c7] shrink-0 mt-1"></span>}
                            </div>
                            {n.detail && <p className="text-[11px] text-[#334e68] bg-[#f4f8fc] p-2 rounded-lg border border-[#d5e1ee] leading-relaxed">{n.detail}</p>}
                            <p className="text-[10px] text-[#64748b] mt-0.5">{formatDateTime(n.date)}</p>
                         </div>
                         );
                       })
                     ) : (
                       myPersonalNotis.length === 0 ? <p className="text-[#64748b] text-xs text-center py-6">{t.noNoti}</p> : myPersonalNotis.map(n => (
                         <div
                           key={n.id}
                           onClick={() => handleUserPersonalNotiClick(n)}
                           className={`p-3.5 rounded-xl border flex flex-col gap-1.5 shadow-sm transition cursor-pointer ${
                             n.isRead
                               ? 'bg-white border-[#d5e1ee]'
                               : (n.type === 'point_reject' ? 'bg-[#fef2f2] border-[#fca5a5] border-l-4 border-l-[#dc2626]' : 'bg-[#ecfdf5] border-[#6ee7b7] border-l-4 border-l-[#059669]')
                           }`}
                         >
                            <div className="flex justify-between items-start gap-2">
                               <p className={`text-xs ${n.isRead ? 'text-[#334155] font-semibold' : 'text-[#0f2942] font-bold'}`}>{n.title}</p>
                               {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#0284c7] shrink-0 mt-1"></span>}
                            </div>
                            <p className="text-[11.5px] text-[#334155]">{n.message}</p>
                            {n.remark && (
                              <p className={`text-[11px] p-2 rounded-lg border leading-relaxed ${n.type === 'point_reject' ? 'text-[#991b1b] bg-[#fef2f2] border-[#fecaca]' : 'text-[#065f46] bg-[#f0fdf4] border-[#bbf7d0]'}`}>
                                {n.remark}
                              </p>
                            )}
                            <p className="text-[10px] text-[#64748b] mt-0.5">{formatDateTime(n.date)}</p>
                         </div>
                       ))
                     )}
                  </div>
               </div>
             )}
          </div>
        </div>
      )}

      {/* --- MOBILE SEARCH BAR --- */}
      <div className="sm:hidden px-4 pt-4">
        <div className="relative w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
          <input type="text" placeholder={t.searchPlaceholder} value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="admin-5d-input w-full pl-9 pr-4 py-2.5 text-sm shadow-sm" />
        </div>
      </div>

      {/* --- MAIN CONTENT AREA --- */}
      {adminDashboardOpen && currentUser?.role === 'admin' ? (
        <div className="admin-5d-scope flex flex-col md:flex-row min-h-[88vh] border-t border-[#b6c8da]">
          <aside className="admin-5d-sidebar w-full md:w-[270px] md:min-w-[270px] md:min-h-full flex flex-col shrink-0">
             <div className="p-4 border-b border-[#2a3e54] bg-[#14202e]">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-bold tracking-widest uppercase text-[#7dd3fc]">ADMIN PANEL</span>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#0f766e]/40 border border-[#5eead4]/40 text-[#99f6e4]">{t.adminRole}</span>
                </div>
                <h2 className="text-white font-bold text-lg flex items-center gap-2 tracking-wide">
                  <LayoutDashboard className="w-5 h-5 text-[#38bdf8]"/> {t.adminSystem}
                </h2>
             </div>
             {/* Admin Sidebar Menu — Colorful Static 5D Pastel -> Vivid Active */}
             <nav className="flex-1 py-4 px-3.5 flex flex-col gap-2.5 overflow-y-auto custom-scrollbar">
                <button onClick={() => {syncLatestData(); setAdminActiveTab('dashboard')}} className={`admin-nav-btn admin-nav-c1 ${adminActiveTab === 'dashboard' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><LayoutDashboard className="w-4 h-4 shrink-0"/> {t.adminTabDashboard}</span>
                </button>
                <button onClick={() => {syncLatestData(); setAdminActiveTab('users')}} className={`admin-nav-btn admin-nav-c2 ${adminActiveTab === 'users' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><Users className="w-4 h-4 shrink-0"/> {t.adminTabUsers}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/15 font-semibold">{totalUsersCount || users.length}</span>
                </button>
                <button onClick={() => {syncLatestData(); setAdminActiveTab('points')}} className={`admin-nav-btn admin-nav-c3 ${adminActiveTab === 'points' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5">
                    <span className="relative"><Bell className="w-4 h-4 shrink-0"/>{adminPendingPoints.length > 0 && <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-600 rounded-full animate-ping"/>}</span>
                    {t.adminTabPoints}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/15 font-semibold">{adminPendingPoints.length}</span>
                </button>
                <button onClick={() => {syncLatestData(); setAdminActiveTab('history')}} className={`admin-nav-btn admin-nav-c4 ${adminActiveTab === 'history' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><Clock className="w-4 h-4 shrink-0"/> {t.adminTabHistory}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/15 font-semibold">{pointRequests.length}</span>
                </button>
                <button onClick={() => {syncLatestData(); setAdminActiveTab('logs')}} className={`admin-nav-btn admin-nav-c5 ${adminActiveTab === 'logs' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><Edit className="w-4 h-4 shrink-0"/> {t.adminTabLogs}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/15 font-semibold">{adminLogs.length}</span>
                </button>
                <button onClick={() => {setActiveSettingsSection('menu'); setAdminActiveTab('settings');}} className={`admin-nav-btn admin-nav-c6 ${adminActiveTab === 'settings' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><Settings className="w-4 h-4 shrink-0"/> {t.adminTabSettings}</span>
                </button>
                <button onClick={() => setAdminActiveTab('promo')} className={`admin-nav-btn admin-nav-c7 ${adminActiveTab === 'promo' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><Gift className="w-4 h-4 shrink-0"/> {t.adminTabPromo}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/15 font-semibold">{promotions.length}</span>
                </button>
                <button onClick={() => setAdminActiveTab('faq')} className={`admin-nav-btn admin-nav-c8 ${adminActiveTab === 'faq' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><HelpCircle className="w-4 h-4 shrink-0"/> {t.adminTabFaq}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/15 font-semibold">{faqs.length}</span>
                </button>
                <button onClick={() => {if (!editingShowId) { setUploadWizardStep(1); setUploadShowAll(false); } setAdminActiveTab('upload');}} className={`admin-nav-btn admin-nav-c9 ${adminActiveTab === 'upload' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><Upload className="w-4 h-4 shrink-0"/> {t.adminTabUpload}</span>
                </button>
                <button onClick={() => {syncLatestData(); setAdminActiveTab('uploaded_content'); if (shows.length === 0 || shows.some(s => s.isLite)) fetchMovies(false, 'All', '');}} className={`admin-nav-btn admin-nav-c10 ${adminActiveTab === 'uploaded_content' ? 'is-active' : ''}`}>
                  <span className="flex items-center gap-2.5"><ListVideo className="w-4 h-4 shrink-0"/> {lang === 'en' ? 'Uploaded Content' : 'တင်ထားသော ဇာတ်ကားများ'}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-black/15 font-semibold">{shows.length}</span>
                </button>
             </nav>
          </aside>

          <main className="flex-1 p-4 md:p-6 min-w-0">

            {/* ====== NEW DASHBOARD SECTION ====== */}
            {adminActiveTab === 'dashboard' && (
              <div className="animate-fade-in space-y-6 font-sans">
                <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#0284c7] pl-3">{t.adminTabDashboard}</h3>
                
               {/* Date Filters (From & To) */}
                <div className="admin-5d-card p-4 flex flex-wrap items-center gap-4">
                   <div className="flex items-center gap-2">
                     <label className="text-xs font-semibold text-[#334e68]">From Date:</label>
                     <input type="date" value={dashDateFrom} onChange={e => setDashDateFrom(e.target.value)} className="admin-5d-input px-3 py-2 text-xs" />
                   </div>
                   <div className="flex items-center gap-2">
                     <label className="text-xs font-semibold text-[#334e68]">To Date:</label>
                     <input type="date" value={dashDateTo} onChange={e => setDashDateTo(e.target.value)} className="admin-5d-input px-3 py-2 text-xs" />
                   </div>
                   <button onClick={() => {setDashDateFrom(''); setDashDateTo(''); setDashFilteredReqs(null);}} className="a5d-btn a5d-slate text-xs px-3.5 py-2">Clear Filter</button>
                   {isLoadingDashDate && <span className="text-xs text-[#0369a1] font-semibold flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5 animate-spin"/> Loading date records...</span>}
                </div>

                {(() => {
                   // Calculate Users Status (Last 1 Month = Active)
                   const thirtyDaysAgo = new Date();
                   thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                   
                   // 🌟 Admin အတွက် Server မှ ရေတွက်ထားသော Total Count ကို ပြမည်
                   const totalUsers = totalUsersCount || users.length;
                   const activeUsers = users.filter(u => u.lastLoginAt && new Date(u.lastLoginAt) >= thirtyDaysAgo).length;
                   const inactiveUsers = totalUsers - activeUsers;
                   const totalPoints = users.reduce((sum, u) => sum + (u.points || 0), 0);
                   
                   // NEW: User များ VIP ဝယ်ရန် သုံးလိုက်သော Point အားလုံးကို ပေါင်းခြင်း
                   const totalPointsSpent = users.reduce((sum, u) => {
                      const spent = (u.pointHistory || []).filter(log => log.type === 'buy_vip').reduce((s, log) => s + Math.abs(log.amount), 0);
                      return sum + spent;
                   }, 0);

                   // 1. Get ONLY Approved Point Requests and apply Date Filter
                   const isDateFiltered = Boolean(dashDateFrom || dashDateTo);
                   const filteredReqs = isDateFiltered
                     ? (dashFilteredReqs || [])
                     : pointRequests.filter(req => req.status === 'approved');

                   // 2. Group by Payment Provider 
                   const providerStats: Record<string, {count: number, amount: number}> = {};
                   let grandTotalCount = 0;
                   let grandTotalAmount = 0;

                   if (!isDateFiltered && Object.keys(approvedMethodStats).length > 0) {
                      Object.entries(approvedMethodStats).forEach(([prov, st]) => {
                         providerStats[prov] = { count: st.count, amount: st.amount };
                         grandTotalCount += st.count;
                         grandTotalAmount += st.amount;
                      });
                   } else {
                      filteredReqs.forEach(req => {
                         const prov = req.provider || 'Unknown';
                         const amt = Number(req.amount ?? req.requestedAmount) || 0;
                         if (!providerStats[prov]) providerStats[prov] = { count: 0, amount: 0 };
                         providerStats[prov].count += 1;
                         providerStats[prov].amount += amt;
                         grandTotalCount += 1;
                         grandTotalAmount += amt;
                      });
                   }

                   const maxAmount = Math.max(...Object.values(providerStats).map(p => p.amount), 1);

                   return (
                     <div className="space-y-6">
                        {/* Summary Cards */}
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                           <div className="bg-gradient-to-b from-[#ffffff] to-[#edf4fb] p-4 rounded-xl border border-[#b7c9dc] border-l-4 border-l-[#0284c7] shadow-sm">
                              <p className="text-xs text-[#486581] font-semibold mb-1">Total Users</p>
                              <p className="text-2xl font-bold text-[#0f2942]">{totalUsers}</p>
                           </div>
                           <div className="bg-gradient-to-b from-[#ecfdf5] to-[#d1fae5] p-4 rounded-xl border border-[#6ee7b7] border-l-4 border-l-[#059669] shadow-sm relative overflow-hidden">
                              <p className="text-xs text-[#065f46] font-semibold mb-1">Active Users (30d)</p>
                              <p className="text-2xl font-bold text-[#047857]">{activeUsers}</p>
                           </div>
                           <div onClick={() => setShowInactiveUsersModal(true)} className="bg-gradient-to-b from-[#fff1f2] to-[#ffe4e6] p-4 rounded-xl border border-[#fda4af] border-l-4 border-l-[#e11d48] shadow-sm relative overflow-hidden cursor-pointer hover:brightness-95 transition group">
                              <p className="text-xs text-[#9f1239] font-semibold mb-1">Inactive Users <span className="text-[10px] opacity-75">(View)</span></p>
                              <p className="text-2xl font-bold text-[#be123c]">{inactiveUsers}</p>
                           </div>
                           <div onClick={() => { setShowUserPointsModal(true); fetchUserBalances(false, ''); }} className="bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] p-4 rounded-xl border border-[#fcd34d] border-l-4 border-l-[#d97706] shadow-sm cursor-pointer hover:brightness-95 transition group">
                              <p className="text-xs text-[#92400e] font-semibold mb-1">Total Points (Remaining) <span className="text-[10px] opacity-75 ml-1">(View Detail)</span></p>
                              <p className="text-2xl font-bold text-[#b45309]">{totalPoints.toLocaleString()} <span className="text-xs">PTS</span></p>
                           </div>
                           {/* NEW: Total Points Spent Card */}
                           <div onClick={() => { setShowPointsSpentModal(true); setPurchaseLogDateFrom(''); setPurchaseLogDateTo(''); setPurchaseLogTitleFilter(''); setPurchaseLogTotalSum(null); fetchPurchaseLogs(false, '', '', ''); }} className="bg-gradient-to-b from-[#faf5ff] to-[#f3e8ff] p-4 rounded-xl border border-[#d8b4fe] border-l-4 border-l-[#7c3aed] shadow-sm cursor-pointer hover:brightness-95 transition group">
                              <p className="text-xs text-[#5b21b6] font-semibold mb-1">Total Points Spent <span className="text-[10px] opacity-75">(View)</span></p>
                              <p className="text-2xl font-bold text-[#6d28d9]">{totalPointsSpent.toLocaleString()} <span className="text-xs">PTS</span></p>
                           </div>
                        </div>

                        {/* Table and 3D Chart Grid */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                           
                           {/* Data Table */}
                           <div className="admin-5d-card p-5 overflow-x-auto">
                              <h4 className="text-sm font-bold text-[#0f2942] mb-4">Approved Transactions (By Method)</h4>
                              <div className="a5d-table-wrap">
                              <table className="a5d-table text-left">
                                 <thead>
                                    <tr>
                                       <th className="px-4 py-3">Payment Method</th>
                                       <th className="px-4 py-3 text-right">Transactions</th>
                                       <th className="px-4 py-3 text-right">Total Amount</th>
                                    </tr>
                                 </thead>
                                 <tbody>
                                    {Object.keys(providerStats).length === 0 ? (
                                       <tr><td colSpan={3} className="text-center py-6 text-[#64748b] text-xs">No records found for selected dates.</td></tr>
                                    ) : (
                                       Object.entries(providerStats).map(([prov, stats]) => (
                                         <tr key={prov}>
                                            <td className="px-4 py-3 font-semibold text-[#0284c7] cursor-pointer hover:underline" onClick={() => setSelectedMethodForDetail(prov)}>
                                                {prov} <span className="text-[11px] text-[#64748b] ml-1">(View Detail)</span>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-[#1e293b]">{stats.count}</td>
                                            <td className="px-4 py-3 text-right font-mono font-semibold text-[#047857]">{stats.amount.toLocaleString()}</td>
                                         </tr>
                                       ))
                                    )}
                                 </tbody>
                                 {Object.keys(providerStats).length > 0 && (
                                    <tfoot>
                                       <tr className="bg-[#eaf2fa] font-bold border-t-2 border-[#b5c9de]">
                                          <td className="px-4 py-3 text-[#0f2942]">Grand Total</td>
                                          <td className="px-4 py-3 text-right text-[#0369a1] font-mono">{grandTotalCount}</td>
                                          <td className="px-4 py-3 text-right text-[#047857] font-mono text-base">{grandTotalAmount.toLocaleString()}</td>
                                       </tr>
                                    </tfoot>
                                 )}
                              </table>
                              </div>
                           </div>

                           {/* 3D Bar Chart */}
                           <div className="admin-5d-card p-5 flex flex-col">
                              <h4 className="text-sm font-bold text-[#0f2942] mb-6">Payment Distribution Chart</h4>
                              <div className="flex-1 flex items-end justify-around gap-2 pt-10 pb-4 h-64 bg-[#f8fbfe] rounded-xl px-3 border border-[#d5e1ee] border-b-2 border-b-[#94aec9] relative">
                                 {Object.keys(providerStats).length === 0 ? (
                                    <div className="absolute inset-0 flex items-center justify-center text-[#64748b] text-sm">No data to display</div>
                                 ) : (
                                    Object.entries(providerStats).map(([prov, stats], idx) => {
                                       const heightPercent = (stats.amount / maxAmount) * 100;
                                       // Multiple Colors for different payment methods
                                       const colors = [
                                          'from-[#38bdf8] to-[#0369a1] border-[#bae6fd]',
                                          'from-[#34d399] to-[#047857] border-[#a7f3d0]',
                                          'from-[#fbbf24] to-[#b45309] border-[#fde68a]',
                                          'from-[#a855f7] to-[#6d28d9] border-[#e9d5ff]',
                                          'from-[#fb7185] to-[#be123c] border-[#fecdd3]'
                                       ];
                                       const colorClass = colors[idx % colors.length];

                                       return (
                                         <div key={prov} className="flex flex-col items-center justify-end w-full group">
                                            {/* Tooltip Value (Hover) */}
                                            <span className="text-xs font-mono text-white mb-2 opacity-0 group-hover:opacity-100 transition-opacity bg-[#0f2942] px-2.5 py-1 rounded-md shadow-md">
                                               {stats.amount.toLocaleString()}
                                            </span>
                                            
                                            {/* CSS 3D Pillar */}
                                            <div 
                                              className={`w-12 sm:w-16 rounded-t-sm bg-gradient-to-b ${colorClass} border-t-2 border-l border-r border-black shadow-[4px_4px_10px_rgba(15,23,42,0.22)] relative transition-all duration-500 group-hover:brightness-125`}
                                              style={{ height: `${Math.max(heightPercent, 5)}%` }}
                                            >
                                              {/* 3D side shadow effect */}
                                              <div className="absolute top-0 right-0 bottom-0 w-3 bg-black/15 rounded-tr-sm"></div>
                                            </div>
                                            
                                            {/* Label Name */}
                                            <span className="text-[11px] font-semibold text-[#334e68] mt-3 text-center truncate w-full px-1" title={prov}>{prov}</span>
                                         </div>
                                       )
                                    })
                                 )}
                              </div>
                           </div>

                        </div>
                     </div>
                   );
                })()}



		
              </div>
            )}
            
            {/* ====== END NEW DASHBOARD SECTION ====== */}

            {adminActiveTab === 'users' && (
              <div className="animate-fade-in space-y-6">
                 <div className="flex justify-between items-center">
                    <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#10b981] pl-3">{t.userMgmt}</h3>
                    <button onClick={handleDownloadUsersBackup} className="a5d-btn a5d-green text-xs px-3.5 py-2">
                        <Download className="w-4 h-4" /> Backup Data (Excel)
                    </button>
                 </div>
                 <div className="admin-5d-panel p-5 overflow-x-auto">
                   
                   {/* User Search & Add User Section */}
                   <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3 min-w-[600px]">
                      <div className="relative w-full sm:w-[400px] flex gap-2">
                        <div className="relative flex-1">
                           <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                           <input 
                             type="text" placeholder="Search Exact Username or Email..." value={adminUserSearch}
                             onChange={e => setAdminUserSearch(e.target.value)}
                             onKeyDown={e => e.key === 'Enter' && handleSearchUser()}
                             className="admin-5d-input w-full pl-9 pr-4 py-2.5 text-xs" 
                           />
                        </div>
                        <button onClick={handleSearchUser} className="a5d-btn a5d-blue px-4 py-2 text-xs">Search</button>
                      </div>
                      <button onClick={() => {
                        setEditUserForm({username: '', email: '', password: '', role: 'user', points: 0, vip: false, unlockedShows: [], createdAt: '', lastLoginAt: '', pointHistory: []});
                        setEditUserModal({isOpen: true, mode: 'create'});
                      }} className="a5d-btn a5d-teal px-4 py-2 text-sm whitespace-nowrap">
                        <UserPlus className="w-4 h-4" /> {t.createUser}
                      </button>
                   </div>

                   <div className="a5d-table-wrap">
                     <table className="a5d-table text-left min-w-[700px]">
                       <thead>
                          <tr>
                             <th className="px-4 py-3">User Info</th>
                             <th className="px-4 py-3">Role</th>
                             <th className="px-4 py-3">Points Balance</th>
                             <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                       </thead>
                       <tbody>
                         {paginatedUsers.length === 0 ? (
                           <tr><td colSpan={4} className="text-center py-8 text-[#64748b] text-sm">No users found.</td></tr>
                         ) : paginatedUsers.map(u => (
                           <tr key={u.username}>
                             <td className="px-4 py-3">
                                <p className="text-sm font-semibold text-[#0f766e]">{u.username}</p>
                                <p className="text-xs text-[#64748b] mt-0.5">{u.email}</p>
                             </td>
                             <td className="px-4 py-3">
                                <span className={`text-[11px] px-2.5 py-1 rounded-full font-semibold uppercase ${u.role==='admin' ? 'bg-[#fee2e2] text-[#b91c1c] border border-[#fca5a5]' : 'bg-[#e0f2fe] text-[#0369a1] border border-[#7dd3fc]'}`}>{u.role}</span>
                             </td>
                             <td className="px-4 py-3">
                                <span className="text-[#92400e] font-semibold text-xs bg-[#fef3c7] px-3 py-1 rounded-full border border-[#f59e0b]">{u.points} PTS</span>
                             </td>
                             <td className="px-4 py-3 text-right">
                               <div className="flex justify-end gap-2">
                                 
                                 {/* NEW: Direct Change Password ခလုတ် */}
                                 <button onClick={() => {
                                   setPromptModal({
                                      title: `${u.username} ၏ Password အသစ်ပြောင်းရန်`,
                                      placeholder: "Password အသစ် ရိုက်ထည့်ပါ (အနည်းဆုံး ၆ လုံး)...",
                                      onSubmit: async (newPassword) => {
                                         const cleanPwd = newPassword.trim();
                                         if (cleanPwd.length < 6) {
                                            return setAlertModal({ message: "စကားဝှက် (Password) အနည်းဆုံး (၆) လုံး ရှိရပါမည်။" });
                                         }
                                         try {
                                            if (u.password) {
                                               try {
                                                  const cred = await signInWithEmailAndPassword(secondaryAuth, u.email, u.password);
                                                  await updatePassword(cred.user, cleanPwd);
                                                  await secondaryAuth.signOut();
                                               } catch (e) {}
                                            }
                                            await setDoc(doc(db, "Users", u.username), { password: cleanPwd, mustUseFirestorePwd: true }, { merge: true });
                                            setUsers(prev => prev.map(user => user.username === u.username ? { ...user, password: cleanPwd } : user));
                                            if (userDetailModal?.username === u.username) setUserDetailModal({ ...userDetailModal, password: cleanPwd });
                                            showToast(`${u.username} ၏ Password ကို အောင်မြင်စွာ ပြောင်းလဲပေးလိုက်ပါပြီ။`);
                                         } catch (error) {
                                            showToast("Password ပြောင်းပေးရာတွင် အမှားအယွင်းရှိနေပါသည်။");
                                         }
                                      }
                                   });
                                 }} className="a5d-btn a5d-amber p-2" title="Change User Password"><Key className="w-4 h-4"/></button>
                                 
                                 <button onClick={() => setUserDetailModal(u)} className="a5d-btn a5d-teal p-2" title="View Details"><Eye className="w-4 h-4"/></button>
                                 <button onClick={() => {setEditUserForm({...u}); setEditUserRemark(''); setEditUserModal({isOpen: true, mode: 'edit', oldUsername: u.username});}} className="a5d-btn a5d-blue p-2" title="Edit User"><Edit className="w-4 h-4"/></button>
                                 
                                 {u.username !== currentUser.username && (
                                   <button onClick={() => setConfirmModal({
                                      message: t.confirmDelDesc,
                                      onConfirm: async () => { 
                                         // Users Collection ပေါ်မှ ဖျက်မည်
                                         await deleteDoc(doc(db, "Users", u.username));
                                         setUsers(users.filter(user => user.username !== u.username)); 
                                         showToast(t.msgDeleted); 
                                      }
                                   })} className="a5d-btn a5d-red p-2" title="Delete User"><Trash2 className="w-4 h-4"/></button>
                                 )}
                               </div>
                             </td>
                           </tr>
                         ))}
                       </tbody>
                     </table>
                   </div>
                   
                   {/* Pagination UI */}
                   {adminFilteredUsers.length > 0 && renderPagination(usersPage, setUsersPage, usersPerPage, setUsersPerPage, adminFilteredUsers.length)}

                 </div>
              </div>
            )}

	{adminActiveTab === 'points' && (
              <div className="animate-fade-in space-y-5">
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#f59e0b] pl-3">{t.pointReqs}</h3>
                  <button onClick={() => syncLatestData(true)} className="a5d-btn a5d-blue text-xs px-4 py-2">
                      <RefreshCw className="w-4 h-4 group-active:rotate-180 transition-transform duration-300" /> Sync
                  </button>
                </div>

                <div className="admin-5d-panel p-5 space-y-4">
                  <div className="admin-5d-basin p-3 flex flex-wrap justify-between items-center gap-3">
                    <div className="relative flex-1 min-w-[200px] max-w-md">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                      <input
                        type="text"
                        placeholder={t.searchPoint}
                        value={adminPointSearch}
                        onChange={e => setAdminPointSearch(e.target.value)}
                        className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs"
                      />
                    </div>
                    <span className="text-xs font-semibold text-[#92400e] bg-[#fffbeb] border border-[#fcd34d] px-3 py-1.5 rounded-lg">
                      ⏳ Pending: <strong>{adminFilteredPoints.length}</strong>
                    </span>
                  </div>

                  {adminFilteredPoints.length === 0 ? (
                    <p className="text-[#64748b] text-sm py-10 text-center bg-white rounded-xl border border-[#d5e1ee]">{t.noReqs}</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {adminFilteredPoints.map(req => (
                        <button
                          key={req.id}
                          type="button"
                          onClick={() => openPointReviewModal(req)}
                          className="text-left bg-white hover:bg-[#f4f9ff] rounded-2xl p-4 border border-[#bfd0e2] border-l-4 border-l-[#f59e0b] shadow-[0_3px_0_#c5d6e8,0_6px_16px_rgba(15,23,42,0.06)] transition flex flex-col justify-between gap-3 cursor-pointer"
                        >
                          <div className="space-y-2 w-full">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="text-[11px] font-semibold text-[#64748b] block">{lang === 'en' ? 'Username' : 'အကောင့်အမည်'}</span>
                                <p className="text-base font-bold text-[#0f766e] truncate">{req.username}</p>
                              </div>
                              <span className="shrink-0 text-[11px] font-bold bg-[#e0f2fe] text-[#0369a1] border border-[#7dd3fc] px-2.5 py-1 rounded-full">
                                {req.provider}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2 bg-[#f8fbfe] border border-[#dce6f0] rounded-xl px-3 py-2">
                              <span className="text-xs font-semibold text-[#486581]">{lang === 'en' ? 'Amount' : 'ပမာဏ'}</span>
                              <span className="text-base font-bold text-[#047857]">
                                {req.requestedAmount ? `${Number(req.requestedAmount).toLocaleString()} PTS` : '-'}
                              </span>
                            </div>

                            <div className="bg-[#fffbeb] border border-[#fde68a] rounded-xl px-3 py-2">
                              <span className="text-[10.5px] font-bold text-[#92400e] block mb-0.5">Transaction ID</span>
                              <p className="text-xs font-mono font-semibold text-[#78350f] break-all">{req.idCode}</p>
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-[#e2ebf4] flex items-center justify-between gap-2 w-full">
                            <span className="text-[11px] text-[#64748b] font-medium flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[#94a3b8]" /> {formatDateTime(req.date)}
                            </span>
                            <span className="text-xs font-bold text-[#0284c7] flex items-center gap-0.5 shrink-0">
                              {lang === 'en' ? 'Review' : 'စစ်ဆေးမည်'} <ChevronRight className="w-4 h-4" />
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {adminActiveTab === 'history' && (
              <div className="animate-fade-in space-y-6">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#6366f1] pl-3">{t.adminTabHistory}</h3>
                  <div className="flex items-center gap-2">
                    <button onClick={handleLoadAllHistory} disabled={isLoadingAllHistory} className="a5d-btn a5d-blue text-xs px-3.5 py-2">
                        <RefreshCw className={`w-4 h-4 ${isLoadingAllHistory ? 'animate-spin' : ''}`} /> {isLoadingAllHistory ? 'Loading...' : (lang === 'en' ? 'Load All History' : 'မှတ်တမ်းအားလုံးကြည့်မည်')}
                    </button>
                    <button onClick={handleExportCSV} className="a5d-btn a5d-green text-xs px-3.5 py-2">
                        <FileSpreadsheet className="w-4 h-4" /> {lang === 'en' ? 'Export CSV' : 'Excel ဆွဲချမည်'}
                    </button>
                  </div>
                </div>
                <div className="admin-5d-panel p-5">
                  
                  <div className="bg-[#fef2f2] border border-[#fca5a5] p-4 rounded-xl mb-5 flex flex-col sm:flex-row items-start sm:items-end gap-4">
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-[#991b1b] mb-2">🗑️ Delete Records (Date Range)</label>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative w-full sm:w-auto">
                          <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#b91c1c]" />
                          <input 
                            type="date" 
                            value={bulkDeleteDateFrom} 
                            onChange={e => setBulkDeleteDateFrom(e.target.value)} 
                            className="admin-5d-input w-full pl-9 pr-3 py-2 text-xs border-[#f87171]"
                          />
                        </div>
                        <span className="text-[#991b1b] font-bold text-xs px-1.5">{lang === 'en' ? 'TO' : 'အထိ'}</span>
                        <div className="relative w-full sm:w-auto">
                          <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#b91c1c]" />
                          <input 
                            type="date" 
                            value={bulkDeleteDateTo} 
                            onChange={e => setBulkDeleteDateTo(e.target.value)} 
                            className="admin-5d-input w-full pl-9 pr-3 py-2 text-xs border-[#f87171]"
                          />
                        </div>
                      </div>
                    </div>
                    {(bulkDeleteDateFrom && bulkDeleteDateTo) && (
                       <div className="flex items-center gap-3 mt-2 sm:mt-0 w-full sm:w-auto justify-end">
                         <span className="text-xs font-semibold text-[#991b1b] bg-white px-3 py-1.5 rounded-lg border border-[#fca5a5]">
                           {isLoadingBulkDelete ? 'Loading...' : `${recordsToDelete.length} records found`}
                         </span>
                         <button 
                           disabled={isLoadingBulkDelete || recordsToDelete.length === 0}
                           onClick={() => {
                             setConfirmModal({
                               message: `Are you sure you want to delete ${recordsToDelete.length} records? This action cannot be undone.`,
                               onConfirm: async () => {
                                 await Promise.all(recordsToDelete.map(r => deleteDoc(doc(db, "PointRequests", r.id))));
                                 const providerDeltas: Record<string, { count: number; amount: number }> = {};
                                 for (const r of recordsToDelete) {
                                   if (r.status === 'approved') {
                                     const prov = r.provider || 'Unknown';
                                     if (!providerDeltas[prov]) providerDeltas[prov] = { count: 0, amount: 0 };
                                     providerDeltas[prov].count += 1;
                                     providerDeltas[prov].amount += Number(r.amount) || 0;
                                   }
                                 }
                                 for (const [prov, delta] of Object.entries(providerDeltas)) {
                                   await updatePointStats(prov, -delta.count, -delta.amount);
                                 }
                                 const deletedIds = new Set(recordsToDelete.map(r => r.id));
                                 setPointRequests(prev => prev.filter(r => !deletedIds.has(r.id)));
                                 setBulkDeleteRecords([]);
                                 setBulkDeleteDateFrom('');
                                 setBulkDeleteDateTo('');
                                 showToast(`${recordsToDelete.length} records deleted.`);
                               }
                             })
                           }}
                           className="a5d-btn a5d-red px-4 py-2 text-xs"
                         >
                           <Trash2 className="w-4 h-4"/> Delete All Selected
                         </button>
                       </div>
                    )}
                  </div>

                  <div className="admin-5d-basin p-3 flex flex-wrap justify-between items-center mb-4 gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-md">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                      <input 
                        type="text" placeholder="Search User or Txn ID..." value={adminHistorySearch}
                        onChange={e => {setAdminHistorySearch(e.target.value); setHistoryPage(1);}}
                        className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs" 
                      />
                    </div>
                    <span className="text-xs font-semibold text-[#334e68] bg-white border border-[#b8cae0] px-3 py-1.5 rounded-lg">
                      {lang === 'en' ? 'Showing:' : 'ပြသနေသည်:'} <strong className="text-[#0369a1]">{adminFilteredHistory.length}</strong>
                    </span>
                  </div>
                  <div className="a5d-table-wrap">
                     <table className="a5d-table text-left min-w-[820px]">
                       <thead>
                          <tr>
                             <th className="px-4 py-3">Date</th>
                             <th className="px-4 py-3">User</th>
                             <th className="px-4 py-3">Provider / Txn ID</th>
                             <th className="px-4 py-3 text-right">Amount</th>
                             <th className="px-4 py-3 text-center">Status</th>
                             <th className="px-4 py-3 text-right">Action</th>
                          </tr>
                       </thead>
                       <tbody>
                         {paginatedHistory.length === 0 ? (
                           <tr><td colSpan={6} className="text-center py-10 text-[#64748b] text-sm">No records found.</td></tr>
                         ) : paginatedHistory.map((req) => (
                           <tr key={req.id}>
                             <td className="px-4 py-3 text-xs text-[#334155] whitespace-nowrap">{formatDateTime(req.date)}</td>
                             <td className="px-4 py-3 font-semibold text-[#0f766e]">{req.username}</td>
                             <td className="px-4 py-3">
                                <p className="text-xs font-semibold text-[#1e3a5f]">{req.provider}</p>
                                {req.status === 'rejected' ? (
                                   <input 
                                     type="text" 
                                     value={editIdCodes[req.id] !== undefined ? editIdCodes[req.id] : req.idCode}
                                     onChange={(e) => setEditIdCodes({...editIdCodes, [req.id]: e.target.value})}
                                     className="admin-5d-input mt-1 w-40 px-2 py-1 text-xs font-mono"
                                   />
                                ) : (
                                   <span className="inline-block text-[11.5px] text-[#334155] bg-[#f1f5f9] border border-[#cbd5e1] px-2 py-0.5 rounded font-mono mt-1">{req.idCode}</span>
                                )}
                             </td>
                             <td className="px-4 py-3 text-right font-semibold text-[#047857]">
                                {req.status === 'rejected' ? (
                                   <input 
                                     type="number" min="1"
                                     value={approveAmounts[req.id] !== undefined ? approveAmounts[req.id] : (req.amount || req.requestedAmount || '')}
                                     onChange={(e) => setApproveAmounts({...approveAmounts, [req.id]: e.target.value === '' ? 0 : Number(e.target.value)})}
                                     className="admin-5d-input w-24 px-2 py-1 text-xs text-right"
                                   />
                                ) : (
                                   <span className="inline-block bg-[#fef3c7] text-[#92400e] border border-[#f59e0b] px-2.5 py-0.5 rounded-full text-xs font-semibold">{Number(req.amount ?? req.requestedAmount ?? 0).toLocaleString()} PTS</span>
                                )}
                             </td>
                             <td className="px-4 py-3 text-center">
                               {req.status === 'pending' && <span className="inline-block text-[11px] bg-[#fef3c7] text-[#b45309] border border-[#fde68a] px-2.5 py-1 rounded-full font-semibold">{t.statusPending}</span>}
                               {req.status === 'approved' && <div className="flex flex-col items-center gap-1"><span className="inline-block text-[11px] bg-[#dcfce7] text-[#15803d] border border-[#86efac] px-2.5 py-1 rounded-full font-semibold">{t.statusSuccess} (+{req.amount ?? req.requestedAmount})</span>{req.remark && <span className="text-[11px] text-[#0f766e] italic max-w-[150px] truncate" title={req.remark}>{req.remark}</span>}</div>}
                               {req.status === 'rejected' && <div className="flex flex-col items-center gap-1"><span className="inline-block text-[11px] bg-[#fee2e2] text-[#b91c1c] border border-[#fca5a5] px-2.5 py-1 rounded-full font-semibold">{t.statusRejected}</span>{req.remark && <span className="text-[11px] text-[#991b1b] italic max-w-[140px] truncate" title={req.remark}>{req.remark}</span>}</div>}
                             </td>
                             <td className="px-4 py-3 text-right">
                               <div className="flex items-center justify-end gap-2">
                                 {req.status === 'rejected' && (
                                   <>
                                   <input
                                     type="text"
                                     placeholder={lang === 'en' ? 'Remark (Optional)' : 'မှတ်ချက် (Optional)'}
                                     value={approveRemarks[req.id] || ''}
                                     onChange={(e) => setApproveRemarks({...approveRemarks, [req.id]: e.target.value})}
                                     className="admin-5d-input w-32 px-2 py-1 text-xs"
                                   />
                                   <button 
                                     disabled={!!processingReqIds[req.id]}
                                     onClick={async () => {
                                       if (processingReqRef.current[req.id]) return;
                                       const rawAmt = approveAmounts[req.id] !== undefined && approveAmounts[req.id] > 0 ? approveAmounts[req.id] : Number(req.amount || req.requestedAmount || 0);
                                       const amount = Number(rawAmt);
                                       const finalIdCode = (editIdCodes[req.id] !== undefined ? editIdCodes[req.id] : req.idCode).trim() || req.idCode;
                                       const finalRemark = (approveRemarks[req.id] || '').trim();
                                       if (!amount || amount <= 0) return setAlertModal({ message: "Please enter a valid amount." });

                                       processingReqRef.current[req.id] = true;
                                       setProcessingReqIds(prev => ({ ...prev, [req.id]: true }));
                                       isSyncing.current = true;

                                       try {
                                         const targetUsername = req.username.trim();
                                         const userRef = doc(db, "Users", targetUsername);
                                         const reqRef = doc(db, "PointRequests", req.id);
                                         let updatedUserForUI: UserData | null = null;
                                         let updatedReqObj: PointRequest | null = null;

                                         await runTransaction(db, async (transaction) => {
                                           const [userSnap, reqSnap] = await Promise.all([
                                             transaction.get(userRef),
                                             transaction.get(reqRef)
                                           ]);
                                           if (!userSnap.exists()) {
                                             throw new Error("USER_NOT_FOUND");
                                           }
                                           if (reqSnap.exists() && reqSnap.data().status === 'approved') {
                                             throw new Error("ALREADY_APPROVED");
                                           }
                                           const userData = userSnap.data() as UserData;
                                           const newBalance = (Number(userData.points) || 0) + amount;
                                           const approveNoti: UserNotificationItem = {
                                             id: `un_${Date.now()}_${req.id}`,
                                             type: 'point_approve',
                                             title: '✅ ငွေသွင်းခြင်း အောင်မြင်ပါသည်',
                                             message: `+${amount} PTS ထည့်သွင်းပေးပြီးပါပြီ။ လက်ကျန်: ${newBalance} PTS`,
                                             remark: finalRemark || '',
                                             amount: amount,
                                             remainingBalance: newBalance,
                                             provider: req.provider,
                                             idCode: finalIdCode,
                                             date: new Date().toISOString(),
                                             isRead: false
                                           };
                                           const existingNotis = Array.isArray(userData.userNotifications) ? userData.userNotifications : [];
                                           const updatedUserNotis = [approveNoti, ...existingNotis].slice(0, 15);
                                           updatedUserForUI = { ...userData, points: newBalance, userNotifications: updatedUserNotis };
                                           updatedReqObj = {
                                             ...req,
                                             idCode: finalIdCode,
                                             status: 'approved',
                                             amount: amount,
                                             requestedAmount: amount,
                                             remark: finalRemark,
                                             remainingBalance: newBalance
                                           };
                                           transaction.update(userRef, { points: newBalance, userNotifications: updatedUserNotis });
                                           transaction.set(reqRef, updatedReqObj);
                                         });

                                         if (updatedUserForUI && updatedReqObj) {
                                           const finalUser = updatedUserForUI as UserData;
                                           const finalReq = updatedReqObj as PointRequest;
                                           setUsers(prevUsers => prevUsers.some(u => u.username === finalUser.username) ? prevUsers.map(u => u.username === finalUser.username ? finalUser : u) : [finalUser, ...prevUsers]);
                                           if (currentUser?.username === finalUser.username) setCurrentUser(finalUser);
                                           if (userDetailModal?.username === finalUser.username) setUserDetailModal(finalUser);
                                           setPointRequests(prev => prev.map(p => p.id === req.id ? finalReq : p));
                                           setApproveRemarks(prev => { const next = { ...prev }; delete next[req.id]; return next; });
                                           await updatePointStats(req.provider, 1, amount);
                                           showToast(`${amount} ${t.msgApproved}`);
                                         }
                                       } catch (error: any) {
                                         console.error("Error re-approving points: ", error);
                                         if (error?.message === "USER_NOT_FOUND") {
                                           setAlertModal({ message: `Error: "${req.username}" ကို Users Database တွင် ရှာမတွေ့ပါ။` });
                                         } else if (error?.message === "ALREADY_APPROVED") {
                                           showToast("ဤ Request ကို အတည်ပြုပြီးသား ဖြစ်ပါသည်။");
                                         } else {
                                           setAlertModal({ message: "ပြန်လည် Approve လုပ်ရာတွင် အမှားအယွင်းဖြစ်ပေါ်နေပါသည်။" });
                                         }
                                       } finally {
                                         processingReqRef.current[req.id] = false;
                                         setProcessingReqIds(prev => ({ ...prev, [req.id]: false }));
                                         isSyncing.current = false;
                                       }
                                     }} 
                                     className="a5d-btn a5d-green text-xs px-3 py-1.5">
                                     {processingReqIds[req.id] ? '...' : t.approveBtn}
                                   </button>
                                   </>
                                 )}
                                 <button onClick={() => {
                                   setConfirmModal({
                                     message: t.confirmDelDesc,
                                     onConfirm: () => {
                                       deleteDoc(doc(db, "PointRequests", req.id)).then(() => {
                                           setPointRequests(prev => prev.filter(p => p.id !== req.id));
                                           setBulkDeleteRecords(prev => prev.filter(p => p.id !== req.id));
                                           if (req.status === 'approved') {
                                              updatePointStats(req.provider, -1, -(Number(req.amount) || 0));
                                           }
                                        });
                                        showToast(t.msgDeleted);
                                     }
                                   });
                                 }} className="a5d-btn a5d-red p-2"><Trash2 className="w-4 h-4"/></button>
                               </div>
                             </td>
                           </tr>
                         ))}
                       </tbody>
                     </table>
                  </div>
                  {adminFilteredHistory.length > 0 && renderPagination(historyPage, setHistoryPage, historyPerPage, setHistoryPerPage, adminFilteredHistory.length)}
                </div>
              </div>
            )}

            {/* NEW ADMIN LOGS TAB */}
            {adminActiveTab === 'logs' && (
              <div className="animate-fade-in space-y-6">
                <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#14b8a6] pl-3">{lang === 'en' ? 'Admin Action Logs' : 'အက်ဒမင် စီမံမှု မှတ်တမ်းများ'}</h3>
                <div className="admin-5d-panel p-5">
                  
                  {/* Bulk Delete Section WITH CALENDAR FIX */}
                  <div className="bg-[#fef2f2] border border-[#fca5a5] p-4 rounded-xl mb-5 flex flex-col sm:flex-row items-start sm:items-end gap-4">
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-[#991b1b] mb-2">🗑️ Clear Old Logs (Date Range)</label>
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative w-full sm:w-auto">
                          <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#b91c1c]" />
                          <input 
                            type="date" 
                            value={adminLogBulkDateFrom} 
                            onChange={e => setAdminLogBulkDateFrom(e.target.value)} 
                            className="admin-5d-input w-full pl-9 pr-3 py-2 text-xs border-[#f87171]"
                          />
                        </div>
                        <span className="text-[#991b1b] font-bold text-xs px-1.5">{lang === 'en' ? 'TO' : 'အထိ'}</span>
                        <div className="relative w-full sm:w-auto">
                          <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#b91c1c]" />
                          <input 
                            type="date" 
                            value={adminLogBulkDateTo} 
                            onChange={e => setAdminLogBulkDateTo(e.target.value)} 
                            className="admin-5d-input w-full pl-9 pr-3 py-2 text-xs border-[#f87171]"
                          />
                        </div>
                      </div>
                    </div>
                    {(adminLogBulkDateFrom && adminLogBulkDateTo) && (
                       <div className="flex items-center gap-3 mt-2 sm:mt-0 w-full sm:w-auto justify-end">
                         <span className="text-xs font-semibold text-[#991b1b] bg-white px-3 py-1.5 rounded-lg border border-[#fca5a5]">
                           {logsToDelete.length} logs found
                         </span>
                         <button 
                           disabled={logsToDelete.length === 0}
                           onClick={() => {
                             setConfirmModal({
                               message: `Are you sure you want to delete ${logsToDelete.length} logs? This action cannot be undone.`,
                               onConfirm: () => {
                                 // Collection အသစ် (AdminLogs) ထဲမှ Document လေးများကို ဖျက်မည်
                                 const deletePromises = logsToDelete.map(r => deleteDoc(doc(db, "AdminLogs", r.id)));
                                 Promise.all(deletePromises).then(() => {
                                    setAdminLogs(adminLogs.filter(r => !logsToDelete.includes(r)));
                                 });
                                 setAdminLogBulkDateFrom('');
                                 setAdminLogBulkDateTo('');
                                 showToast(`${logsToDelete.length} logs deleted.`);
                               }
                             })
                           }}
                           className="a5d-btn a5d-red px-4 py-2 text-xs"
                         >
                           <Trash2 className="w-4 h-4"/> Delete All Selected
                         </button>
                       </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3">
                    <div className="relative w-full sm:w-72">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                      <input 
                        type="text" placeholder="Search Admin, User or Action..." value={adminLogSearch}
                        onChange={e => {setAdminLogSearch(e.target.value); setAdminLogPage(1);}}
                        className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs" 
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    {paginatedLogs.length === 0 ? (
                       <p className="text-[#64748b] text-sm py-8 text-center bg-white rounded-xl border border-[#d5e1ee]">No action logs found.</p>
                    ) : (
                      paginatedLogs.map((log, i) => (
                        <div key={i} className="bg-white p-4 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center border border-[#c5d6e8] border-l-4 border-l-[#14b8a6] gap-4 shadow-sm">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                               <span className="text-[11px] bg-[#fee2e2] text-[#b91c1c] border border-[#fca5a5] px-2.5 py-0.5 rounded-full font-semibold uppercase">{log.action}</span>
                               <span className="text-xs text-[#64748b] font-mono">{formatDateTime(log.date)}</span>
                            </div>
                            <p className="text-sm text-[#1e293b] mb-1"><span className="text-[#64748b]">By Admin:</span> <span className="font-semibold text-[#0284c7]">{log.adminName}</span> <span className="text-[#94a3b8] mx-1">➜</span> <span className="text-[#64748b]">To User:</span> <span className="font-semibold text-[#0f766e]">{log.targetUser}</span></p>
                            <p className="text-xs text-[#334155] bg-[#f4f8fc] border border-[#d5e1ee] px-3 py-2 rounded-lg mt-2"><span className="text-[#64748b] font-semibold mr-1">Remark:</span> {log.remark}</p>
                          </div>
                          <button onClick={() => {
                            setConfirmModal({
                              message: t.confirmDelDesc,
                              onConfirm: () => { 
                                 // Collection အသစ် (AdminLogs) ထဲမှ Document ကို ဖျက်မည်
                                  deleteDoc(doc(db, "AdminLogs", log.id)).then(() => {
                                     setAdminLogs(adminLogs.filter(p => p.id !== log.id));
                                  });
                                  showToast(t.msgDeleted);
                              }
                            });
                          }} className="a5d-btn a5d-red p-2"><Trash2 className="w-4 h-4"/></button>
                        </div>
                      ))
                    )}
                  </div>
                  {/* Pagination UI */}
                  {adminFilteredLogs.length > 0 && renderPagination(adminLogPage, setAdminLogPage, adminLogPerPage, setAdminLogPerPage, adminFilteredLogs.length)}
                </div>
              </div>
            )}

            {/* SYSTEM SETTINGS TAB — CLEAN 5D BOX LAUNCHER */}
            {adminActiveTab === 'settings' && (
              <div className="animate-fade-in space-y-5">
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <div className="flex items-center gap-3">
                    {activeSettingsSection !== 'menu' && (
                      <button onClick={() => setActiveSettingsSection('menu')} className="a5d-btn a5d-slate text-xs px-3.5 py-2">
                        <ChevronLeft className="w-4 h-4"/> {lang === 'en' ? 'All Settings' : 'Setting အားလုံး'}
                      </button>
                    )}
                    <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#f43f5e] pl-3">{t.adminTabSettings}</h3>
                  </div>
                  <button onClick={handleSaveAllSettings} className="a5d-btn a5d-teal px-6 py-2.5 text-sm">
                    💾 SAVE ALL SETTINGS
                  </button>
                </div>

                {activeSettingsSection === 'menu' ? (
                  <div className="admin-5d-panel p-5">
                    <p className="text-xs font-semibold text-[#486581] mb-4">
                      {lang === 'en'
                        ? 'Select any setting card below to view, edit, or add items cleanly.'
                        : 'ပြင်ဆင်လိုသော သို့မဟုတ် အသစ်ထပ်ထည့်လိုသော အကွက်ကို နှိပ်၍ ဝင်ရောက်စီမံနိုင်ပါသည်။'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <button type="button" onClick={() => setActiveSettingsSection('payments')} className="a5d-set-box bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] border border-[#f59e0b] border-l-4 border-l-[#d97706] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#d97706]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#f59e0b] to-[#b45309] text-white flex items-center justify-center shadow"><CreditCard className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#92400e] border border-[#fcd34d]">
                            {paymentProviders.banks.length + paymentProviders.ewallets.length} {lang === 'en' ? 'items' : 'ခု'}
                          </span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#78350f]">Payment Methods</h4>
                          <p className="text-xs text-[#92400e]/80 mt-1">
                            {lang === 'en' ? 'Banks, E-Wallets, QR Codes & Account Nos' : 'ဘဏ်၊ E-Wallet၊ QR Code နှင့် အကောင့်နံပါတ်များ'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#b45309] flex items-center gap-1 pt-1 border-t border-[#fcd34d]/60">
                          {lang === 'en' ? 'Manage Payments' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>

                      <button type="button" onClick={() => setActiveSettingsSection('contacts')} className="a5d-set-box bg-gradient-to-b from-[#f0f9ff] to-[#dbeafe] border border-[#38bdf8] border-l-4 border-l-[#0284c7] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#0284c7]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#38bdf8] to-[#0369a1] text-white flex items-center justify-center shadow"><Phone className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#0c4a6e] border border-[#7dd3fc]">
                            {(siteConfig.socialLinks || []).length} {lang === 'en' ? 'links' : 'ခု'}
                          </span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#0c4a6e]">Contact Links</h4>
                          <p className="text-xs text-[#0369a1]/80 mt-1">
                            {lang === 'en' ? 'Facebook, Telegram, Viber & Custom Links' : 'Facebook၊ Telegram၊ Viber ဆက်သွယ်ရန် Link များ'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#0369a1] flex items-center gap-1 pt-1 border-t border-[#7dd3fc]/60">
                          {lang === 'en' ? 'Manage Contacts' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>

                      <button type="button" onClick={() => setActiveSettingsSection('categories')} className="a5d-set-box bg-gradient-to-b from-[#ecfdf5] to-[#d1fae5] border border-[#34d399] border-l-4 border-l-[#059669] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#059669]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#34d399] to-[#047857] text-white flex items-center justify-center shadow"><ListVideo className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#065f46] border border-[#6ee7b7]">
                            {categories.length} {lang === 'en' ? 'cats' : 'ခု'}
                          </span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#065f46]">Manage Categories</h4>
                          <p className="text-xs text-[#047857]/80 mt-1">
                            {lang === 'en' ? 'Add, reorder (▲▼) & set Category Cover Images' : 'အမျိုးအစား အသစ်ထည့်၊ အစဉ်စီ နှင့် Cover ပုံထည့်ရန်'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#047857] flex items-center gap-1 pt-1 border-t border-[#6ee7b7]/60">
                          {lang === 'en' ? 'Manage Categories' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>

                      <button type="button" onClick={() => setActiveSettingsSection('freeChannels')} className="a5d-set-box bg-gradient-to-b from-[#faf5ff] to-[#ede9fe] border border-[#c084fc] border-l-4 border-l-[#7c3aed] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#7c3aed]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#a855f7] to-[#6d28d9] text-white flex items-center justify-center shadow"><Send className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#581c87] border border-[#d8b4fe]">
                            {(siteConfig.freePrivateChannels || []).length} {lang === 'en' ? 'ch' : 'ခု'}
                          </span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#581c87]">Free Private Channels (Long Series)</h4>
                          <p className="text-xs text-[#6d28d9]/80 mt-1">
                            {lang === 'en' ? 'Free Private Channel IDs & Invite Links' : 'Free တင်သည့် Private Channel ID နှင့် Invite Link များ'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#6d28d9] flex items-center gap-1 pt-1 border-t border-[#d8b4fe]/60">
                          {lang === 'en' ? 'Manage Channels' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>

                      <button type="button" onClick={() => setActiveSettingsSection('platforms')} className="a5d-set-box bg-gradient-to-b from-[#f0fdfa] to-[#ccfbf1] border border-[#2dd4bf] border-l-4 border-l-[#0d9488] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#0d9488]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#14b8a6] to-[#0f766e] text-white flex items-center justify-center shadow"><Link2 className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#115e59] border border-[#5eead4]">
                            {platforms.length} {lang === 'en' ? 'types' : 'ခု'}
                          </span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#115e59]">Manage Platforms</h4>
                          <p className="text-xs text-[#0f766e]/80 mt-1">
                            {lang === 'en' ? 'Episode Watch Link Types (Telegram, FB, Drive...)' : 'အပိုင်းကြည့်ရန် Link အမျိုးအစားများ'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#0f766e] flex items-center gap-1 pt-1 border-t border-[#5eead4]/60">
                          {lang === 'en' ? 'Manage Platforms' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>

                      <button type="button" onClick={() => setActiveSettingsSection('marquee')} className="a5d-set-box bg-gradient-to-b from-[#eff6ff] to-[#dbeafe] border border-[#60a5fa] border-l-4 border-l-[#2563eb] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#2563eb]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#3b82f6] to-[#1d4ed8] text-white flex items-center justify-center shadow"><Bell className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#1e3a8a] border border-[#93c5fd]">EN / MM</span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#1e3a8a]">Marquee Announcement</h4>
                          <p className="text-xs text-[#1d4ed8]/80 mt-1 line-clamp-2">
                            {siteConfig.marqueeMm || siteConfig.marqueeEn || 'Header scrolling announcement text'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#1d4ed8] flex items-center gap-1 pt-1 border-t border-[#93c5fd]/60">
                          {lang === 'en' ? 'Edit Marquee' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>

                      <button type="button" onClick={() => setActiveSettingsSection('depositGuide')} className="a5d-set-box bg-gradient-to-b from-[#f5f3ff] to-[#e0e7ff] border border-[#818cf8] border-l-4 border-l-[#4f46e5] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#4f46e5]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#6366f1] to-[#4338ca] text-white flex items-center justify-center shadow"><Info className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#312e81] border border-[#c7d2fe]">EN / MM</span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#312e81]">Deposit Guide</h4>
                          <p className="text-xs text-[#4338ca]/80 mt-1 line-clamp-2">
                            {lang === 'en' ? 'Step-by-step deposit instructions for users' : 'ငွေသွင်းနည်း လမ်းညွှန်စာသားများ ပြင်ဆင်ရန်'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#4338ca] flex items-center gap-1 pt-1 border-t border-[#c7d2fe]/60">
                          {lang === 'en' ? 'Edit Guide' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>

                      <button type="button" onClick={() => setActiveSettingsSection('notice')} className="a5d-set-box bg-gradient-to-b from-[#fff1f2] to-[#ffe4e6] border border-[#fb7185] border-l-4 border-l-[#e11d48] shadow-[inset_0_2px_2px_rgba(255,255,255,0.9),0_3px_0_#e11d48]">
                        <div className="flex items-center justify-between w-full">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#f43f5e] to-[#be123c] text-white flex items-center justify-center shadow"><AlertCircle className="w-5 h-5"/></span>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white/80 text-[#881337] border border-[#fda4af]">EN / MM</span>
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-[#881337]">Important Notice</h4>
                          <p className="text-xs text-[#be123c]/80 mt-1 line-clamp-2">
                            {lang === 'en' ? 'Payment warning notice displayed on deposit form' : 'ငွေလွှဲဖောင်ပေါ်မှ အရေးကြီးသတိပေးချက် စာသားများ'}
                          </p>
                        </div>
                        <div className="text-xs font-bold text-[#be123c] flex items-center gap-1 pt-1 border-t border-[#fda4af]/60">
                          {lang === 'en' ? 'Edit Notice' : 'ဝင်ရောက်ပြင်ဆင်ရန်'} <ChevronRight className="w-4 h-4"/>
                        </div>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="admin-5d-basin p-2.5 flex flex-wrap gap-2">
                      {[
                        { key: 'payments', label: '💳 Payment Methods' },
                        { key: 'contacts', label: '📞 Contact Links' },
                        { key: 'categories', label: '📂 Categories' },
                        { key: 'freeChannels', label: '🔒 Free Private Channels' },
                        { key: 'platforms', label: '🔗 Platforms' },
                        { key: 'marquee', label: '📢 Marquee' },
                        { key: 'depositGuide', label: '📖 Deposit Guide' },
                        { key: 'notice', label: '⚠️ Notice' },
                      ].map(tab => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setActiveSettingsSection(tab.key as any)}
                          className={`a5d-pill px-3 py-1.5 text-xs ${activeSettingsSection === tab.key ? 'active' : ''}`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {activeSettingsSection === 'marquee' && (
                      <div className="admin-5d-card p-6 space-y-4">
                        <h4 className="text-base font-bold text-[#0f3d56] pb-2 border-b border-[#dce6f0]">📢 Marquee / Announcement Text</h4>
                        <div>
                          <label className="block text-xs font-semibold text-[#334e68] mb-1.5">English Version</label>
                          <input type="text" placeholder="English Version" value={siteConfig.marqueeEn || ''} onChange={e => setSiteConfig({...siteConfig, marqueeEn: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#334e68] mb-1.5">Myanmar Version (မြန်မာ)</label>
                          <input type="text" placeholder="Myanmar Version" value={siteConfig.marqueeMm || ''} onChange={e => setSiteConfig({...siteConfig, marqueeMm: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                        </div>
                      </div>
                    )}

                    {activeSettingsSection === 'depositGuide' && (
                      <div className="admin-5d-card p-6 space-y-4">
                        <h4 className="text-base font-bold text-[#0f3d56] pb-2 border-b border-[#dce6f0]">📖 Deposit Guide (Side Panel)</h4>
                        <div>
                          <label className="block text-xs font-semibold text-[#334e68] mb-1.5">English Version</label>
                          <textarea placeholder="English Version" rows={4} value={siteConfig.depositGuideEn || ''} onChange={e => setSiteConfig({...siteConfig, depositGuideEn: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#334e68] mb-1.5">Myanmar Version (မြန်မာ)</label>
                          <textarea placeholder="Myanmar Version" rows={4} value={siteConfig.depositGuideMm || ''} onChange={e => setSiteConfig({...siteConfig, depositGuideMm: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                        </div>
                      </div>
                    )}

                    {activeSettingsSection === 'notice' && (
                      <div className="admin-5d-card p-6 space-y-4">
                        <h4 className="text-base font-bold text-[#9f1239] pb-2 border-b border-[#fecdd3]">⚠️ Important Notice (Payment Form)</h4>
                        <div>
                          <label className="block text-xs font-semibold text-[#334e68] mb-1.5">English Version</label>
                          <textarea placeholder="English Version" rows={3} value={siteConfig.paymentWarningEn || ''} onChange={e => setSiteConfig({...siteConfig, paymentWarningEn: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#334e68] mb-1.5">Myanmar Version (မြန်မာ)</label>
                          <textarea placeholder="Myanmar Version" rows={3} value={siteConfig.paymentWarningMm || ''} onChange={e => setSiteConfig({...siteConfig, paymentWarningMm: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                        </div>
                      </div>
                    )}

                    {activeSettingsSection === 'contacts' && (
                      <div className="admin-5d-card p-6">
                        <h4 className="text-base font-bold text-[#0f3d56] mb-4 pb-2 border-b border-[#dce6f0]">📞 Contact Links (Dynamic)</h4>
                        <div className="space-y-3">
                          {siteConfig.socialLinks?.map((link, idx) => (
                             <div key={link.id} className="flex flex-col gap-2 p-3.5 bg-[#f4f8fc] rounded-xl border border-[#c5d6e8]">
                                <div className="flex flex-col sm:flex-row items-center gap-2">
                                  <div className="bg-white border border-[#97afc8] p-2 rounded-lg text-sm text-[#0f2942] font-semibold w-full sm:w-40 flex items-center gap-2 shrink-0">
                                     {link.logo ? <img src={link.logo} alt="" className="w-4 h-4 object-contain" /> : getSocialIcon(link.platform)}
                                     <span className="truncate">{link.platform}</span>
                                  </div>
                                  <input type="text" placeholder="URL Link..." value={link.url} onChange={e => {
                                      const updated = [...siteConfig.socialLinks];
                                      updated[idx].url = e.target.value;
                                      setSiteConfig({...siteConfig, socialLinks: updated});
                                  }} className="admin-5d-input w-full sm:flex-1 p-2 text-sm" />
                                  <button onClick={() => {
                                      const updated = siteConfig.socialLinks.filter(l => l.id !== link.id);
                                      setSiteConfig({...siteConfig, socialLinks: updated});
                                  }} className="a5d-btn a5d-red w-full sm:w-auto p-2"><Trash2 className="w-4 h-4"/></button>
                                </div>
                                <input type="text" placeholder="Logo URL (Optional)..." value={link.logo || ''} onChange={e => {
                                    const updated = [...siteConfig.socialLinks];
                                    updated[idx].logo = e.target.value;
                                    setSiteConfig({...siteConfig, socialLinks: updated});
                                }} className="admin-5d-input w-full p-2 text-xs" />
                             </div>
                          ))}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2 mt-5 pt-4 border-t border-[#dce6f0]">
                           <input type="text" placeholder="Name (e.g. WhatsApp)" value={newSocialLink.platform} onChange={e => setNewSocialLink({...newSocialLink, platform: e.target.value})} className="admin-5d-input p-2.5 text-sm w-full sm:w-1/4" />
                           <input type="text" placeholder="URL Link..." value={newSocialLink.url} onChange={e => setNewSocialLink({...newSocialLink, url: e.target.value})} className="admin-5d-input p-2.5 text-sm w-full sm:w-1/3" />
                           <input type="text" placeholder="Logo Image URL..." value={newSocialLink.logo} onChange={e => setNewSocialLink({...newSocialLink, logo: e.target.value})} className="admin-5d-input p-2.5 text-sm w-full sm:w-1/3" />
                           <button onClick={() => {
                               if (newSocialLink.platform.trim() && newSocialLink.url.trim()) {
                                   setSiteConfig({
                                      ...siteConfig,
                                      socialLinks: [...(siteConfig.socialLinks || []), { id: Date.now().toString(), platform: newSocialLink.platform, url: newSocialLink.url, logo: newSocialLink.logo }]
                                   });
                                   setNewSocialLink({ platform: '', url: '', logo: '' });
                                   showToast('Link added successfully');
                               }
                           }} className="a5d-btn a5d-blue px-5 py-2.5 text-sm w-full sm:w-auto">{t.addBtn}</button>
                        </div>
                      </div>
                    )}

                    {activeSettingsSection === 'freeChannels' && (() => {
                      const allFreeChannels = siteConfig.freePrivateChannels || [];
                      const freeQ = freeChannelsSearch.trim().toLowerCase();
                      const filteredFreeChannels = freeQ
                        ? allFreeChannels.filter(ch =>
                            (ch.name || '').toLowerCase().includes(freeQ) ||
                            (ch.channelId || '').toLowerCase().includes(freeQ) ||
                            (ch.inviteUrl || '').toLowerCase().includes(freeQ)
                          )
                        : allFreeChannels;
                      const totalFreePages = Math.ceil(filteredFreeChannels.length / freeChannelsPerPage) || 1;
                      const safeFreePage = Math.min(freeChannelsPage, totalFreePages);
                      const paginatedFreeChannels = filteredFreeChannels.slice(
                        (safeFreePage - 1) * freeChannelsPerPage,
                        safeFreePage * freeChannelsPerPage
                      );
                      return (
                      <div className="admin-5d-card p-6">
                        <h4 className="text-base font-bold text-[#581c87] mb-1 pb-2 border-b border-[#e9d5ff]">🔒 Free Private Channels (Long Series)</h4>
                        <p className="text-xs text-[#486581] bg-[#f5f3ff] border border-[#ddd6fe] rounded-lg px-3 py-2 mt-3 mb-4">
                          Free တင်သည့် Private Channel များကို ဒီမှာထည့်ပြီး SAVE ALL SETTINGS နှိပ်ပါ။ (VIP Channel များကို မထည့်ရပါ)
                        </p>
                        <div className="admin-5d-basin p-3 flex flex-wrap justify-between items-center mb-4 gap-3">
                          <div className="relative flex-1 min-w-[220px] max-w-md">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                            <input
                              type="text"
                              placeholder={lang === 'en' ? 'Search Channel Name, ID or Invite Link...' : 'Channel နာမည်၊ ID သို့မဟုတ် Invite Link ရှာရန်...'}
                              value={freeChannelsSearch}
                              onChange={e => { setFreeChannelsSearch(e.target.value); setFreeChannelsPage(1); }}
                              className="admin-5d-input w-full pl-9 pr-8 py-2 text-xs"
                            />
                            {freeChannelsSearch && (
                              <button
                                type="button"
                                onClick={() => { setFreeChannelsSearch(''); setFreeChannelsPage(1); }}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f172a]"
                                title="Clear"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <span className="text-xs font-semibold text-[#334e68] bg-white border border-[#b8cae0] px-3 py-1.5 rounded-lg">
                            {lang === 'en' ? 'Showing:' : 'ပြသနေသည်:'} <strong className="text-[#6d28d9]">{filteredFreeChannels.length}</strong> / {allFreeChannels.length}
                          </span>
                        </div>
                        <div className="space-y-3">
                          {allFreeChannels.length === 0 && (
                            <p className="text-xs text-[#64748b] text-center py-4 bg-[#f8fbfe] rounded-xl border border-dashed border-[#cbd5e1]">
                              {lang === 'en' ? 'No Free Private Channels added yet.' : 'Free Private Channel မထည့်ရသေးပါ။'}
                            </p>
                          )}
                          {allFreeChannels.length > 0 && filteredFreeChannels.length === 0 && (
                            <p className="text-xs text-[#64748b] text-center py-4 bg-[#f8fbfe] rounded-xl border border-dashed border-[#cbd5e1]">
                              {lang === 'en' ? 'No matching channels found.' : 'ရှာဖွေထားသော Channel မတွေ့ပါ။'}
                            </p>
                          )}
                          {paginatedFreeChannels.map((ch) => (
                            <div key={ch.id} className="flex flex-col gap-2 p-3.5 bg-[#f8f5ff] rounded-xl border border-[#d8b4fe]">
                              <div className="flex flex-col sm:flex-row items-center gap-2">
                                <input
                                  type="text"
                                  placeholder="Channel Name"
                                  value={ch.name}
                                  onChange={e => {
                                    const val = e.target.value;
                                    const updated = (siteConfig.freePrivateChannels || []).map(c => c.id === ch.id ? { ...c, name: val } : c);
                                    setSiteConfig({ ...siteConfig, freePrivateChannels: updated });
                                  }}
                                  className="admin-5d-input w-full sm:flex-1 p-2 text-xs font-semibold"
                                />
                                <input
                                  type="text"
                                  placeholder="Channel ID"
                                  value={ch.channelId}
                                  onChange={e => {
                                    const val = e.target.value;
                                    const updated = (siteConfig.freePrivateChannels || []).map(c => c.id === ch.id ? { ...c, channelId: val } : c);
                                    setSiteConfig({ ...siteConfig, freePrivateChannels: updated });
                                  }}
                                  className="admin-5d-input w-full sm:w-44 p-2 text-xs font-mono"
                                />
                                <button
                                  onClick={() => {
                                    const updated = (siteConfig.freePrivateChannels || []).filter(c => c.id !== ch.id);
                                    setSiteConfig({ ...siteConfig, freePrivateChannels: updated });
                                  }}
                                  className="a5d-btn a5d-red w-full sm:w-auto p-2"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                              <input
                                type="text"
                                placeholder="Invite Link (https://t.me/+...)"
                                value={ch.inviteUrl}
                                onChange={e => {
                                  const val = e.target.value;
                                  const updated = (siteConfig.freePrivateChannels || []).map(c => c.id === ch.id ? { ...c, inviteUrl: val } : c);
                                  setSiteConfig({ ...siteConfig, freePrivateChannels: updated });
                                }}
                                className="admin-5d-input w-full p-2 text-xs"
                              />
                            </div>
                          ))}
                        </div>
                        {filteredFreeChannels.length > 0 && renderPagination(safeFreePage, setFreeChannelsPage, freeChannelsPerPage, setFreeChannelsPerPage, filteredFreeChannels.length)}
                        <div className="flex flex-col gap-2.5 mt-5 pt-4 border-t border-[#e2ebf4]">
                          <p className="text-xs font-bold text-[#0f3d56]">➕ {lang === 'en' ? 'Add New Free Private Channel' : 'Free Private Channel အသစ်ထပ်ထည့်ရန်'}</p>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              placeholder="Channel Name (e.g. BL Free 1)"
                              value={newFreeChannel.name}
                              onChange={e => setNewFreeChannel({ ...newFreeChannel, name: e.target.value })}
                              className="admin-5d-input p-2.5 text-sm w-full sm:w-1/2"
                            />
                            <input
                              type="text"
                              placeholder="Post Link (t.me/c/...) သို့ Channel ID"
                              value={newFreeChannel.channelId}
                              onChange={e => setNewFreeChannel({ ...newFreeChannel, channelId: e.target.value })}
                              className="admin-5d-input p-2.5 text-sm w-full sm:w-1/2"
                            />
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              placeholder="Channel Invite Link (https://t.me/+...)"
                              value={newFreeChannel.inviteUrl}
                              onChange={e => setNewFreeChannel({ ...newFreeChannel, inviteUrl: e.target.value })}
                              className="admin-5d-input p-2.5 text-sm w-full sm:flex-1"
                            />
                            <button
                              onClick={() => {
                                const cleanId = extractPrivateChannelId(newFreeChannel.channelId);
                                const cleanInvite = newFreeChannel.inviteUrl.trim();
                                if (!cleanId || !cleanInvite) {
                                  return showToast('Post Link / Channel ID နှင့် Invite Link ၂ ခုလုံး ထည့်ပေးပါ။');
                                }
                                const existing = siteConfig.freePrivateChannels || [];
                                if (existing.some(c => extractPrivateChannelId(c.channelId) === cleanId)) {
                                  return showToast('ဤ Private Channel ID သည် ထည့်ပြီးသား ဖြစ်နေပါသည်။');
                                }
                                setSiteConfig({
                                  ...siteConfig,
                                  freePrivateChannels: [
                                    ...existing,
                                    {
                                      id: Date.now().toString(),
                                      channelId: cleanId,
                                      name: newFreeChannel.name.trim() || `Free Channel (${cleanId})`,
                                      inviteUrl: cleanInvite
                                    }
                                  ]
                                });
                                setNewFreeChannel({ channelId: '', name: '', inviteUrl: '' });
                                setFreeChannelsSearch('');
                                setFreeChannelsPage(Math.ceil((existing.length + 1) / freeChannelsPerPage) || 1);
                                showToast('Channel ထည့်ပြီးပါပြီ။ SAVE ALL SETTINGS နှိပ်သိမ်းပေးပါ။');
                              }}
                              className="a5d-btn a5d-purple px-5 py-2.5 text-sm w-full sm:w-auto"
                            >
                              {t.addBtn}
                            </button>
                          </div>
                        </div>
                      </div>
                      );
                    })()}

                    {activeSettingsSection === 'payments' && (
                      <div className="admin-5d-card p-6">
                        <h4 className="text-base font-bold text-[#78350f] mb-4 pb-2 border-b border-[#fde68a]">💳 Payment Methods (QR Codes)</h4>

                        {paymentProviders.banks.length > 0 && <p className="text-xs text-[#334e68] mb-2 mt-2 font-bold uppercase tracking-wider">{t.payBank}</p>}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                          {paymentProviders.banks.map((p, idx) => (
                            <div key={p.id} className="bg-[#f4f8fc] p-3.5 rounded-xl border border-[#c5d6e8] space-y-2">
                               <div className="flex items-center justify-between">
                                 <div className="flex items-center gap-3">
                                   {p.logo ? (
                                      <img src={p.logo} alt={p.name} className="w-8 h-8 object-contain rounded-full bg-white p-0.5 border border-[#cbd5e1]" />
                                   ) : (
                                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow ${p.color}`}>{p.name[0]}</div>
                                   )}
                                   <span className="text-[#0f2942] font-bold text-sm">{p.name}</span>
                                 </div>
                                 <button onClick={() => setConfirmModal({
                                    message: "Delete this bank provider?",
                                    onConfirm: () => setPaymentProviders({...paymentProviders, banks: paymentProviders.banks.filter((b:any) => b.id !== p.id)})
                                 })} className="a5d-btn a5d-red p-1.5"><Trash2 className="w-4 h-4"/></button>
                               </div>
                               <div className="flex flex-col gap-2 mt-2">
                                 <input type="text" placeholder={t.qrLinkPlaceholder} value={p.qrImage || ''} onChange={e => {
                                     const newBanks = [...paymentProviders.banks]; newBanks[idx].qrImage = e.target.value;
                                     setPaymentProviders({...paymentProviders, banks: newBanks});
                                   }} className="admin-5d-input w-full p-2 text-xs" />
                                 <input type="text" placeholder="Account Number..." value={p.accountNo || ''} onChange={e => {
                                     const newBanks = [...paymentProviders.banks]; newBanks[idx].accountNo = e.target.value;
                                     setPaymentProviders({...paymentProviders, banks: newBanks});
                                   }} className="admin-5d-input w-full p-2 text-xs" />
                                 <input type="text" placeholder="Logo Image URL (Optional)..." value={p.logo || ''} onChange={e => {
                                     const newBanks = [...paymentProviders.banks]; newBanks[idx].logo = e.target.value;
                                     setPaymentProviders({...paymentProviders, banks: newBanks});
                                   }} className="admin-5d-input w-full p-2 text-xs" />
                               </div>
                            </div>
                          ))}
                        </div>

                        {paymentProviders.ewallets.length > 0 && <p className="text-xs text-[#334e68] mb-2 mt-6 font-bold uppercase tracking-wider">{t.payEwallet}</p>}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                          {paymentProviders.ewallets.map((p, idx) => (
                            <div key={p.id} className="bg-[#f4f8fc] p-3.5 rounded-xl border border-[#c5d6e8] space-y-2">
                               <div className="flex items-center justify-between">
                                 <div className="flex items-center gap-3">
                                   {p.logo ? (
                                      <img src={p.logo} alt={p.name} className="w-8 h-8 object-contain rounded-full bg-white p-0.5 border border-[#cbd5e1]" />
                                   ) : (
                                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow ${p.color}`}>{p.name[0]}</div>
                                   )}
                                   <span className="text-[#0f2942] font-bold text-sm">{p.name}</span>
                                 </div>
                                 <button onClick={() => setConfirmModal({
                                    message: "Delete this E-Wallet provider?",
                                    onConfirm: () => setPaymentProviders({...paymentProviders, ewallets: paymentProviders.ewallets.filter((e:any) => e.id !== p.id)})
                                 })} className="a5d-btn a5d-red p-1.5"><Trash2 className="w-4 h-4"/></button>
                               </div>
                               <div className="flex flex-col gap-2 mt-2">
                                 <input type="text" placeholder={t.qrLinkPlaceholder} value={p.qrImage || ''} onChange={e => {
                                     const newEwallets = [...paymentProviders.ewallets]; newEwallets[idx].qrImage = e.target.value;
                                     setPaymentProviders({...paymentProviders, ewallets: newEwallets});
                                   }} className="admin-5d-input w-full p-2 text-xs" />
                                 <input type="text" placeholder="Account Number (Phone)..." value={p.accountNo || ''} onChange={e => {
                                     const newEwallets = [...paymentProviders.ewallets]; newEwallets[idx].accountNo = e.target.value;
                                     setPaymentProviders({...paymentProviders, ewallets: newEwallets});
                                   }} className="admin-5d-input w-full p-2 text-xs" />
                                 <input type="text" placeholder="Logo Image URL (Optional)..." value={p.logo || ''} onChange={e => {
                                     const newEwallets = [...paymentProviders.ewallets]; newEwallets[idx].logo = e.target.value;
                                     setPaymentProviders({...paymentProviders, ewallets: newEwallets});
                                   }} className="admin-5d-input w-full p-2 text-xs" />
                               </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-6 pt-4 border-t border-[#dce6f0] flex flex-col sm:flex-row gap-2">
                          <input type="text" placeholder="Name (e.g. KBZ Pay)" value={newProvider.name || ''} onChange={e => setNewProvider({...newProvider, name: e.target.value})} className="admin-5d-input p-2.5 flex-1 text-sm" />
                          <input type="text" placeholder="Account No" value={newProvider.accountNo || ''} onChange={e => setNewProvider({...newProvider, accountNo: e.target.value})} className="admin-5d-input p-2.5 flex-1 text-sm" />
                          <select value={newProvider.type || ''} onChange={e => setNewProvider({...newProvider, type: e.target.value})} className="admin-5d-input p-2.5 text-sm w-full sm:w-auto">
                            <option value="banks">Bank</option>
                            <option value="ewallets">E-Wallet</option>
                          </select>
                          <button onClick={() => {
                            if(newProvider.name.trim()) {
                              const newProv = { id: 'prov-'+Date.now(), name: newProvider.name, qrImage: '', color: 'bg-zinc-600', accountNo: newProvider.accountNo, logo: newProvider.logo };
                              if (newProvider.type === 'banks') {
                                setPaymentProviders({...paymentProviders, banks: [...paymentProviders.banks, newProv]});
                              } else {
                                setPaymentProviders({...paymentProviders, ewallets: [...paymentProviders.ewallets, newProv]});
                              }
                              setNewProvider({ name: '', type: 'banks', accountNo: '', logo: '' });
                              showToast("Payment method added.");
                            }
                          }} className="a5d-btn a5d-amber px-5 py-2.5 text-sm w-full sm:w-auto">{t.addBtn}</button>
                        </div>
                      </div>
                    )}

                    {activeSettingsSection === 'categories' && (
                      <div className="admin-5d-card p-6">
                        <h4 className="text-base font-bold text-[#065f46] mb-4 pb-2 border-b border-[#bbf7d0]">📂 Manage Categories</h4>
                        <div className="flex gap-2 mb-4">
                           <input type="text" value={newCategory || ''} onChange={(e) => setNewCategory(e.target.value)} placeholder={t.newCatName} className="admin-5d-input p-2.5 flex-1 text-sm" />
                           <button onClick={() => {if(newCategory && !categories.includes(newCategory)){ setCategories([...categories, newCategory]); setNewCategory(''); showToast('Category Added');}}} className="a5d-btn a5d-green px-5 py-2.5 text-sm">{t.addBtn}</button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {categories.map((c, idx) => (
                            <div key={c} className="flex flex-col gap-2 bg-[#f4f8fc] p-3.5 rounded-xl border border-[#c5d6e8]">
                               <div className="flex justify-between items-center">
                                 <div className="flex items-center gap-2.5">
                                   {c !== 'All' && siteConfig.categoryImages?.[c] && (
                                     <img src={siteConfig.categoryImages[c]} alt={c} className="w-9 h-12 object-cover rounded border border-[#b7c9dc] shrink-0" />
                                   )}
                                   <span className="text-sm text-[#0f2942] font-bold">{c}</span>
                                 </div>
                                 {c !== 'All' && (
                                   <div className="flex items-center gap-1.5">
                                     {idx > 1 && (
                                       <button onClick={() => {
                                         const newCats = [...categories];
                                         const temp = newCats[idx - 1];
                                         newCats[idx - 1] = newCats[idx];
                                         newCats[idx] = temp;
                                         setCategories(newCats);
                                       }} className="a5d-btn a5d-blue px-2 py-1 text-xs" title="Move Up">▲</button>
                                     )}
                                     {idx < categories.length - 1 && (
                                       <button onClick={() => {
                                         const newCats = [...categories];
                                         const temp = newCats[idx + 1];
                                         newCats[idx + 1] = newCats[idx];
                                         newCats[idx] = temp;
                                         setCategories(newCats);
                                       }} className="a5d-btn a5d-blue px-2 py-1 text-xs" title="Move Down">▼</button>
                                     )}
                                     <button onClick={() => setConfirmModal({
                                        message: t.confirmDelDesc,
                                        onConfirm: () => setCategories(categories.filter(cat => cat !== c))
                                     })} className="a5d-btn a5d-red p-1.5 ml-1"><Trash2 className="w-4 h-4"/></button>
                                   </div>
                                 )}
                               </div>
                               {c !== 'All' && (
                                 <input
                                   type="text"
                                   placeholder="Category Cover Image URL..."
                                   value={siteConfig.categoryImages?.[c] || ''}
                                   onChange={e => setSiteConfig({
                                     ...siteConfig,
                                     categoryImages: {
                                       ...(siteConfig.categoryImages || {}),
                                       [c]: e.target.value
                                     }
                                   })}
                                   className="admin-5d-input w-full p-2 text-xs"
                                 />
                               )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeSettingsSection === 'platforms' && (
                      <div className="admin-5d-card p-6">
                        <h4 className="text-base font-bold text-[#115e59] mb-4 pb-2 border-b border-[#99f6e4]">🔗 Manage Platforms (Link Types)</h4>
                        <div className="flex gap-2 mb-4">
                           <input type="text" value={newPlatform || ''} onChange={(e) => setNewPlatform(e.target.value)} placeholder="New Platform Name..." className="admin-5d-input p-2.5 flex-1 text-sm" />
                           <button onClick={() => {if(newPlatform && !platforms.includes(newPlatform)){ setPlatforms([...platforms, newPlatform]); setNewPlatform(''); showToast('Platform Added');}}} className="a5d-btn a5d-teal px-5 py-2.5 text-sm">{t.addBtn}</button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                          {platforms.map(p => (
                            <div key={p} className="flex justify-between items-center bg-[#f4f8fc] p-3 rounded-xl border border-[#c5d6e8]">
                               <span className="text-sm text-[#0f2942] font-semibold">{p}</span>
                               <button onClick={() => setConfirmModal({
                                  message: t.confirmDelDesc,
                                  onConfirm: () => setPlatforms(platforms.filter(plat => plat !== p))
                               })} className="a5d-btn a5d-red p-1.5"><Trash2 className="w-4 h-4"/></button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between items-center pt-2">
                      <button onClick={() => setActiveSettingsSection('menu')} className="a5d-btn a5d-slate px-5 py-2.5 text-sm">
                        ← {lang === 'en' ? 'Back to Settings Menu' : 'Setting အားလုံးသို့ ပြန်သွားရန်'}
                      </button>
                      <button onClick={handleSaveAllSettings} className="a5d-btn a5d-teal px-8 py-2.5 text-sm">
                        💾 SAVE ALL SETTINGS
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SEPARATED PROMOTIONS TAB */}
            {adminActiveTab === 'promo' && (
              <div className="animate-fade-in space-y-6">
                <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#a855f7] pl-3">{t.adminTabPromo}</h3>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 font-sans">
                  {/* PROMO EDIT SECTION */}
                  <div>
                    <div className="admin-5d-card p-5 mb-4">
                      <h4 className="text-sm font-bold text-[#0f3d56] mb-4 pb-2 border-b border-[#dce6f0] flex items-center gap-2"><Gift className="w-4 h-4"/> {editingPromoId ? "Edit Promotion" : "Add Promotion"}</h4>
                      
                      {/* ADDED IMAGE SUPPORT FOR PROMOTIONS */}
                      <div className="mb-4">
                        <label className="text-xs text-[#334e68] mb-2 block font-semibold uppercase tracking-wider">Promotion Image URL (Optional)</label>
                        <input type="text" placeholder="https://..." value={newPromo.image || ''} onChange={e => setNewPromo({...newPromo, image: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" />
                      </div>

                      <div className="mb-4 p-3.5 bg-[#f4f8fc] rounded-xl border border-[#c5d6e8]">
                        <label className="text-xs text-[#334e68] mb-2 block font-semibold uppercase tracking-wider">English</label>
                        <input type="text" placeholder="Title (EN)" value={newPromo.title_en || ''} onChange={e => setNewPromo({...newPromo, title_en: e.target.value})} className="admin-5d-input w-full mb-3 p-2.5 text-sm" />
                        <textarea placeholder="Description (EN)" value={newPromo.body_en || ''} onChange={e => setNewPromo({...newPromo, body_en: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" rows={2}/>
                      </div>
                      <div className="mb-4 p-3.5 bg-[#f4f8fc] rounded-xl border border-[#c5d6e8]">
                        <label className="text-xs text-[#334e68] mb-2 block font-semibold uppercase tracking-wider">Myanmar (မြန်မာ)</label>
                        <input type="text" placeholder="Title (MM)" value={newPromo.title_mm || ''} onChange={e => setNewPromo({...newPromo, title_mm: e.target.value})} className="admin-5d-input w-full mb-3 p-2.5 text-sm" />
                        <textarea placeholder="Description (MM)" value={newPromo.body_mm || ''} onChange={e => setNewPromo({...newPromo, body_mm: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" rows={2}/>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => {
                          if (editingPromoId) {
                            setPromotions(promotions.map(p => p.id === editingPromoId ? { ...newPromo, id: editingPromoId } as PromoItem : p));
                            setEditingPromoId(null);
                          } else {
                            setPromotions([...promotions, {id: Date.now().toString(), ...newPromo} as PromoItem]); 
                          }
                          setNewPromo({title_en:'', body_en:'', title_mm:'', body_mm:'', image: ''}); 
                          showToast(t.msgContentAdded);
                        }} className="a5d-btn a5d-teal flex-1 py-2.5 text-sm">{editingPromoId ? t.updateBtn : t.addBtn}</button>
                        {editingPromoId && <button onClick={() => {setEditingPromoId(null); setNewPromo({title_en:'', body_en:'', title_mm:'', body_mm:'', image: ''});}} className="a5d-btn a5d-slate px-4 py-2.5 text-sm">{t.cancelBtn}</button>}
                      </div>
                    </div>
                  </div>
                  
                  {/* PROMO LIST SECTION */}
                  <div>
                    <div className="space-y-3">
                      <div className="relative w-full">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                        <input 
                          type="text" placeholder="Search Promotions..." value={adminPromoSearch || ''}
                          onChange={e => setAdminPromoSearch(e.target.value)}
                          className="admin-5d-input w-full pl-9 pr-4 py-2.5 text-xs" 
                        />
                      </div>
                      {adminFilteredPromos.map(p => (
                        <div key={p.id} className="bg-white border border-[#c5d6e8] p-3.5 rounded-xl flex justify-between items-center shadow-sm">
                           <div className="flex items-center gap-3 overflow-hidden">
                             {p.image && <img src={p.image} alt="Promo" className="w-10 h-10 object-cover rounded shadow" />}
                             <div className="truncate pr-4 text-sm text-[#0f2942] font-semibold">{p.title_en || p.title_mm}</div>
                           </div>
                           <div className="flex gap-2">
                             <button onClick={() => {setEditingPromoId(p.id); setNewPromo(p); window.scrollTo(0,0);}} className="a5d-btn a5d-blue p-2"><Edit className="w-4 h-4"/></button>
                             <button onClick={() => setConfirmModal({
                               message: t.confirmDelDesc,
                               onConfirm: () => { setPromotions(promotions.filter(x => x.id !== p.id)); showToast(t.msgDeleted); }
                             })} className="a5d-btn a5d-red p-2"><Trash2 className="w-4 h-4"/></button>
                           </div>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* SEPARATED FAQ TAB */}
            {adminActiveTab === 'faq' && (
              <div className="animate-fade-in space-y-6">
                <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#3b82f6] pl-3">{t.adminTabFaq}</h3>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 font-sans">
                  
                  {/* FAQ EDIT SECTION */}
                  <div>
                    <div className="admin-5d-card p-5 mb-4">
                      <h4 className="text-sm font-bold text-[#0f3d56] mb-4 pb-2 border-b border-[#dce6f0] flex items-center gap-2"><HelpCircle className="w-4 h-4"/> {editingFaqId ? "Edit FAQ" : "Add FAQ"}</h4>
                      <div className="mb-4 p-3.5 bg-[#f4f8fc] rounded-xl border border-[#c5d6e8]">
                        <label className="text-xs text-[#334e68] mb-2 block font-semibold uppercase tracking-wider">English</label>
                        <input type="text" placeholder="Question (EN)" value={newFaq.title_en || ''} onChange={e => setNewFaq({...newFaq, title_en: e.target.value})} className="admin-5d-input w-full mb-3 p-2.5 text-sm" />
                        <textarea placeholder="Answer (EN)" value={newFaq.body_en || ''} onChange={e => setNewFaq({...newFaq, body_en: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" rows={2}/>
                      </div>
                      <div className="mb-4 p-3.5 bg-[#f4f8fc] rounded-xl border border-[#c5d6e8]">
                        <label className="text-xs text-[#334e68] mb-2 block font-semibold uppercase tracking-wider">Myanmar (မြန်မာ)</label>
                        <input type="text" placeholder="Question (MM)" value={newFaq.title_mm || ''} onChange={e => setNewFaq({...newFaq, title_mm: e.target.value})} className="admin-5d-input w-full mb-3 p-2.5 text-sm" />
                        <textarea placeholder="Answer (MM)" value={newFaq.body_mm || ''} onChange={e => setNewFaq({...newFaq, body_mm: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" rows={2}/>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => {
                          if (editingFaqId) {
                            setFaqs(faqs.map(f => f.id === editingFaqId ? { ...newFaq, id: editingFaqId } : f));
                            setEditingFaqId(null);
                          } else {
                            setFaqs([...faqs, {id: Date.now().toString(), ...newFaq}]); 
                          }
                          setNewFaq({title_en:'', body_en:'', title_mm:'', body_mm:''}); 
                          showToast(t.msgContentAdded);
                        }} className="a5d-btn a5d-teal flex-1 py-2.5 text-sm">{editingFaqId ? t.updateBtn : t.addBtn}</button>
                        {editingFaqId && <button onClick={() => {setEditingFaqId(null); setNewFaq({title_en:'', body_en:'', title_mm:'', body_mm:''});}} className="a5d-btn a5d-slate px-4 py-2.5 text-sm">{t.cancelBtn}</button>}
                      </div>
                    </div>
                  </div>

                  {/* FAQ LIST SECTION */}
                  <div>
                    <div className="space-y-3">
                      <div className="relative w-full">
                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                        <input 
                          type="text" placeholder="Search FAQs..." value={adminFaqSearch || ''}
                          onChange={e => setAdminFaqSearch(e.target.value)}
                          className="admin-5d-input w-full pl-9 pr-4 py-2.5 text-xs" 
                        />
                      </div>
                      {adminFilteredFaqs.map(f => (
                        <div key={f.id} className="bg-white border border-[#c5d6e8] p-3.5 rounded-xl flex justify-between items-center shadow-sm">
                           <div className="truncate pr-4 text-sm text-[#0f2942] font-semibold">{f.title_en || f.title_mm}</div>
                           <div className="flex gap-2">
                             <button onClick={() => {setEditingFaqId(f.id); setNewFaq(f); window.scrollTo(0,0);}} className="a5d-btn a5d-blue p-2"><Edit className="w-4 h-4"/></button>
                             <button onClick={() => setConfirmModal({
                               message: t.confirmDelDesc,
                               onConfirm: () => { setFaqs(faqs.filter(x => x.id !== f.id)); showToast(t.msgDeleted); }
                             })} className="a5d-btn a5d-red p-2"><Trash2 className="w-4 h-4"/></button>
                           </div>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              </div>
            )}

            {adminActiveTab === 'upload' && (
              <div className="animate-fade-in space-y-5">
                <div className="flex flex-wrap justify-between items-center gap-3">
                  <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#22c55e] pl-3">
                     {editingShowId ? (lang === 'en' ? 'Edit Movie / Series' : 'ဇာတ်ကား ပြင်ဆင်ရန်') : t.uploadVid}
                  </h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setUploadShowAll(prev => !prev)}
                      className="a5d-btn a5d-slate text-xs px-3.5 py-2"
                    >
                      {uploadShowAll
                        ? (lang === 'en' ? '✨ Step-by-Step' : '✨ တစ်ဆင့်ချင်းပြ')
                        : (lang === 'en' ? '📋 Show All Steps' : '📋 အားလုံးတစ်ခါတည်းပြ')}
                    </button>
                    {editingShowId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingShowId(null);
                          setNewVideo({episodes:[], title_en: '', title_mm: '', vipTelegramLink: '', pointsPerEp: 20, seriesType: 'long'});
                          setEpCount(1);
                          setUploadWizardStep(1);
                          setUploadShowAll(false);
                        }}
                        className="a5d-btn a5d-amber text-xs px-3.5 py-2"
                      >
                        ＋ {lang === 'en' ? 'New Upload' : 'အသစ်တင်မည်'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="admin-5d-panel p-5 space-y-4">
                  {/* 7-Step Guided Progress Bar */}
                  {!uploadShowAll && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                      {[
                        { num: 1, label: lang === 'en' ? 'Title' : 'ခေါင်းစဉ်', done: Boolean(newVideo.title_en?.trim() || newVideo.title_mm?.trim()) },
                        { num: 2, label: lang === 'en' ? 'Image URL' : 'ပုံ Link', done: Boolean(newVideo.image?.trim()) },
                        { num: 3, label: lang === 'en' ? 'Category' : 'အမျိုးအစား', done: Boolean(newVideo.category || categories[0]) },
                        { num: 4, label: lang === 'en' ? 'Series Type' : 'Series ပုံစံ', done: Boolean(newVideo.seriesType || 'long') },
                        { num: 5, label: lang === 'en' ? 'Point Price' : 'Point ဈေး', done: newVideo.pointsPerEp !== undefined },
                        { num: 6, label: lang === 'en' ? 'Description' : 'အညွှန်း', done: Boolean(newVideo.description?.trim() || newVideo.description_en?.trim()) },
                        { num: 7, label: lang === 'en' ? 'Episodes' : 'အပိုင်းများ', done: Boolean(newVideo.episodes && newVideo.episodes.length > 0) },
                      ].map(step => {
                        const isActive = uploadWizardStep === step.num;
                        const isDone = !isActive && step.done && uploadWizardStep > step.num;
                        return (
                          <button
                            key={step.num}
                            type="button"
                            onClick={() => setUploadWizardStep(step.num)}
                            className={`a5d-wiz-btn ${isActive ? 'active' : isDone ? 'done' : ''}`}
                          >
                            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              isActive ? 'bg-[#fef08a] text-[#0c4a6e]' : isDone ? 'bg-[#059669] text-white' : 'bg-[#dce7f3] text-[#1e3a5f]'
                            }`}>
                              {isDone ? '✓' : step.num}
                            </span>
                            <span className="text-xs font-semibold truncate">{step.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Live Summary Ribbon */}
                  <div className="admin-5d-basin px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className={`px-2.5 py-1 rounded-full font-semibold border ${
                      (newVideo.title_en || newVideo.title_mm)
                        ? 'bg-[#ecfdf5] border-[#34d399] text-[#065f46]'
                        : 'bg-[#fffbeb] border-[#f59e0b] text-[#92400e]'
                    }`}>
                      🎬 {(newVideo.title_mm || newVideo.title_en) ? (newVideo.title_mm || newVideo.title_en) : (lang === 'en' ? 'No title yet' : 'ခေါင်းစဉ်မထည့်ရသေး')}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-[#b8cae0] text-[#1e3a5f] font-semibold">
                      📂 {newVideo.category || categories[0]}
                    </span>
                    <span className={`px-2.5 py-1 rounded-full font-semibold border ${
                      (newVideo.seriesType || 'long') === 'mini'
                        ? 'bg-[#faf5ff] border-[#c084fc] text-[#581c87]'
                        : 'bg-[#e0f2fe] border-[#7dd3fc] text-[#0369a1]'
                    }`}>
                      {(newVideo.seriesType || 'long') === 'mini' ? '🤖 Mini Series' : '📺 Long Series'}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#fef3c7] border border-[#f59e0b] text-[#92400e] font-semibold">
                      🪙 {newVideo.pointsPerEp ?? 20} PTS/Ep
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-[#b8cae0] text-[#334e68] font-semibold">
                      🎞️ {(newVideo.episodes || []).length} EP
                    </span>
                  </div>

                  {/* Inner Basin holding White Step Cards */}
                  <div className="admin-5d-basin p-4 md:p-5 space-y-4">

                    {/* STEP 1: TITLE (EN & MM) */}
                    {(uploadShowAll || uploadWizardStep === 1) && (
                      <div className="admin-5d-card p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#dce6f0] pb-2.5">
                          <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1]">Step 1</span>
                            {lang === 'en' ? 'Enter Movie / Series Title' : 'ဇာတ်ကား ခေါင်းစဉ်ထည့်ရန်'}
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                          <div>
                            <label className="block text-xs font-semibold text-[#1e354d] mb-1.5">{t.titleEnPlaceholder}</label>
                            <input type="text" placeholder="e.g. Secret Love" value={newVideo.title_en || ''} onChange={e => setNewVideo({...newVideo, title_en: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#1e354d] mb-1.5">{t.titleMmPlaceholder}</label>
                            <input type="text" placeholder="ဥပမာ - လျှို့ဝှက်အချစ်" value={newVideo.title_mm || ''} onChange={e => setNewVideo({...newVideo, title_mm: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 2: IMAGE URL (+ LIVE 3:4 PREVIEW) */}
                    {(uploadShowAll || uploadWizardStep === 2) && (
                      <div className="admin-5d-card p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#dce6f0] pb-2.5">
                          <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1]">Step 2</span>
                            {lang === 'en' ? 'Cover Image URL (3:4 Poster Preview)' : 'ပုံ URL ထည့်ရန် (3:4 အစမ်းကြည့်)'}
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
                          <div className="md:col-span-2 space-y-2">
                            <label className="block text-xs font-semibold text-[#1e354d]">{t.imgPlaceholder}</label>
                            <input type="text" placeholder="https://..." value={newVideo.image || ''} onChange={e => setNewVideo({...newVideo, image: e.target.value})} className="admin-5d-input w-full p-3 text-sm" />
                            <p className="text-xs text-[#5d738a]">
                              {lang === 'en' ? 'Paste a direct poster image URL. Recommended ratio is 3:4.' : 'Direct Image URL ကို Paste ချထည့်ပါ။ 3:4 Poster Size ဆိုရင် အလှဆုံးဖြစ်ပါမယ်။'}
                            </p>
                          </div>
                          <div className="flex justify-center">
                            <div className="w-36 aspect-[3/4] rounded-xl overflow-hidden bg-[#edf4fa] border border-[#b7c9dc] shadow-sm flex items-center justify-center">
                              {newVideo.image ? (
                                <img src={newVideo.image} alt="Poster Preview" className="w-full h-full object-cover object-top" />
                              ) : (
                                <span className="text-xs text-[#64748b] text-center px-3">3:4 Poster Preview</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 3: CATEGORY */}
                    {(uploadShowAll || uploadWizardStep === 3) && (
                      <div className="admin-5d-card p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#dce6f0] pb-2.5">
                          <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1]">Step 3</span>
                            {lang === 'en' ? 'Select Category' : 'Category (အမျိုးအစား) သတ်မှတ်ရန်'}
                          </h4>
                        </div>
                        <div className="space-y-3">
                          <select value={newVideo.category || categories[0]} onChange={e => setNewVideo({...newVideo, category: e.target.value})} className="admin-5d-input w-full md:max-w-md p-3 text-sm">
                            {categories.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <div className="flex flex-wrap gap-2">
                            {categories.map(c => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setNewVideo({...newVideo, category: c})}
                                className={`a5d-pill px-3.5 py-1.5 text-xs ${(newVideo.category || categories[0]) === c ? 'active' : ''}`}
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 4: SERIES TYPE -> CONDITIONAL VIP TELEGRAM LINK (LONG ONLY!) */}
                    {(uploadShowAll || uploadWizardStep === 4) && (
                      <div className="admin-5d-card p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#dce6f0] pb-2.5">
                          <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1]">Step 4</span>
                            {lang === 'en' ? 'Series Type (Long / Mini)' : 'Series Type (ကားအမျိုးအစား) သတ်မှတ်ရန်'}
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => setNewVideo({...newVideo, seriesType: 'long'})}
                            className={`p-4 rounded-xl border text-left transition ${
                              (newVideo.seriesType || 'long') === 'long'
                                ? 'bg-gradient-to-b from-[#0ea5e9] to-[#0369a1] text-white border-[#7dd3fc] shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_3px_0_#074c74]'
                                : 'bg-[#f4f8fc] text-[#1e3a5f] border-[#b7c9dc] hover:bg-[#e8f2fc]'
                            }`}
                          >
                            <div className="font-bold text-sm flex items-center gap-2">📺 Long Series (Channel ထဲ ထည့်မည်)</div>
                            <p className={`text-xs mt-1 ${(newVideo.seriesType || 'long') === 'long' ? 'text-[#e0f2fe]' : 'text-[#5d738a]'}`}>
                              {lang === 'en' ? 'Includes VIP Telegram Channel Link for full series access.' : 'VIP Telegram Channel Link ထည့်သွင်းပြီး Channel ထဲတိုက်ရိုက်ကြည့်စနစ်'}
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setNewVideo({...newVideo, seriesType: 'mini'})}
                            className={`p-4 rounded-xl border text-left transition ${
                              newVideo.seriesType === 'mini'
                                ? 'bg-gradient-to-b from-[#a855f7] to-[#7e22ce] text-white border-[#d8b4fe] shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_3px_0_#581c87]'
                                : 'bg-[#f4f8fc] text-[#1e3a5f] border-[#b7c9dc] hover:bg-[#f3ecff]'
                            }`}
                          >
                            <div className="font-bold text-sm flex items-center gap-2">🤖 Mini Series (တစ်ပိုင်းချင်း Bot ဖြင့်ပို့မည်)</div>
                            <p className={`text-xs mt-1 ${newVideo.seriesType === 'mini' ? 'text-[#f3e8ff]' : 'text-[#5d738a]'}`}>
                              {lang === 'en' ? 'Bot sends each episode individually (VIP Telegram Link not needed).' : 'တစ်ပိုင်းချင်းစီ Bot မှ ပို့ပေးမည့်စနစ် (VIP Telegram Link ထည့်စရာမလိုပါ)'}
                            </p>
                          </button>
                        </div>

                        {/* ONLY SHOW VIP TELEGRAM LINK WHEN LONG SERIES IS SELECTED */}
                        {(newVideo.seriesType || 'long') === 'long' && (
                          <div className="p-4 rounded-xl bg-[#fffbeb] border border-[#fcd34d] border-l-4 border-l-[#d97706] space-y-2 animate-fade-in">
                            <label className="text-xs text-[#92400e] font-bold flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5"/> {t.tgLinkPlaceholder} (Long Series VIP Channel)
                            </label>
                            <input
                              type="text"
                              placeholder="https://t.me/... or -100..."
                              value={newVideo.vipTelegramLink || ''}
                              onChange={e => setNewVideo({...newVideo, vipTelegramLink: e.target.value})}
                              className="admin-5d-input w-full p-3 text-sm"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {/* STEP 5: POINT PRICE */}
                    {(uploadShowAll || uploadWizardStep === 5) && (
                      <div className="admin-5d-card p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#dce6f0] pb-2.5">
                          <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1]">Step 5</span>
                            {lang === 'en' ? 'Point Price (Per Unreleased Ep)' : 'Point Price (တစ်ပိုင်းလျှင် ကျသင့်မည့် Point)'}
                          </h4>
                        </div>
                        <div className="space-y-3">
                          <input type="number" min="0" value={newVideo.pointsPerEp ?? 20} onChange={e => setNewVideo({...newVideo, pointsPerEp: e.target.value === '' ? 0 : Number(e.target.value)})} className="admin-5d-input w-full md:max-w-xs p-3 text-sm font-semibold" />
                          <div className="flex flex-wrap gap-2">
                            {[0, 10, 20, 30, 50, 100].map(pt => (
                              <button
                                key={pt}
                                type="button"
                                onClick={() => setNewVideo({...newVideo, pointsPerEp: pt})}
                                className={`a5d-pill px-3.5 py-1.5 text-xs ${(newVideo.pointsPerEp ?? 20) === pt ? 'active' : ''}`}
                              >
                                {pt} PTS
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 6: DESCRIPTION (MYANMAR & OPTIONAL ENGLISH) */}
                    {(uploadShowAll || uploadWizardStep === 6) && (
                      <div className="admin-5d-card p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#dce6f0] pb-2.5">
                          <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1]">Step 6</span>
                            {t.descPlaceholder}
                          </h4>
                        </div>
                        <div className="space-y-4">
                          <div>
                            <label className="block text-xs font-semibold text-[#1e354d] mb-1.5">
                              {lang === 'en' ? 'Description (Myanmar)' : 'အညွှန်း (မြန်မာ)'}
                            </label>
                            <textarea
                              value={newVideo.description || ''}
                              onChange={e => setNewVideo({...newVideo, description: e.target.value})}
                              placeholder={lang === 'en' ? 'Write drama synopsis in Myanmar...' : 'ဇာတ်လမ်းအကျဉ်း (မြန်မာလို) ရေးထည့်ပါ...'}
                              className="admin-5d-input w-full p-3 text-sm"
                              rows={4}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#1e354d] mb-1.5">
                              {lang === 'en' ? 'Description (English — Optional)' : 'အညွှန်း (English — Optional / English ပြောင်းကြည့်ချိန် ပြသမည်)'}
                            </label>
                            <textarea
                              value={newVideo.description_en || ''}
                              onChange={e => setNewVideo({...newVideo, description_en: e.target.value})}
                              placeholder={lang === 'en' ? 'Write drama synopsis in English (optional)...' : 'Write drama synopsis in English (မထည့်ပါက မြန်မာအညွှန်းကို ပြန်ပြပေးမည်)...'}
                              className="admin-5d-input w-full p-3 text-sm"
                              rows={4}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 7: TOTAL EPISODES + AUTO-SCHEDULE INTERVAL + EPISODE LINKS */}
                    {(uploadShowAll || uploadWizardStep === 7) && (
                      <div className="admin-5d-card p-5 space-y-5">
                        <div className="flex items-center justify-between border-b border-[#dce6f0] pb-2.5">
                          <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] border border-[#7dd3fc] text-[#0369a1]">Step 7</span>
                            {lang === 'en' ? 'Total Episodes, Auto Schedule & Links' : 'အပိုင်းအရေအတွက်၊ Auto Schedule နှင့် Link များ'}
                          </h4>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#1e354d] mb-1.5">{t.totEps}</label>
                          <div className="flex flex-wrap gap-2">
                            <input type="number" min="0" value={epCount ?? 0} onChange={e => setEpCount(e.target.value === '' ? 0 : Number(e.target.value))} className="admin-5d-input p-2.5 text-sm flex-1 min-w-[140px] max-w-xs" />
                            <button type="button" onClick={() => {
                              const existingEps = newVideo.episodes || [];
                              const newEps = [...existingEps];

                              if (epCount > newEps.length) {
                                 for(let i = newEps.length + 1; i <= epCount; i++) {
                                    newEps.push({epLabel: `EP ${i}`, links: [], releaseDateRaw: '', releaseDate: ''});
                                 }
                              } else if (epCount < newEps.length) {
                                 newEps.length = epCount;
                              }

                              setNewVideo({...newVideo, totalEpisodes: epCount, episodes: newEps, pointsPerEp: newVideo.pointsPerEp ?? 20});
                            }} className="a5d-btn a5d-blue px-5 py-2.5 text-sm">{t.genSlots}</button>
                          </div>
                        </div>

                        {/* ⚡ AUTO-SCHEDULE INTERVAL BAR (Requirement #6) */}
                        {newVideo.episodes && newVideo.episodes.length > 1 && (
                          <div className="p-4 rounded-xl bg-[#eef7ff] border border-[#93c5fd] border-l-4 border-l-[#0284c7] space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#0c4a6e] flex items-center gap-1.5">
                                <Clock className="w-4 h-4 text-[#0284c7]"/>
                                {lang === 'en'
                                  ? '⚡ Auto-Fill Remaining Episodes from EP 1 Schedule'
                                  : '⚡ EP 1 ရက်စွဲ/အချိန်မှ ကျန်အပိုင်းအားလုံး Auto Schedule ဖြည့်ရန်'}
                              </span>
                              <span className="text-[11px] font-semibold text-[#0369a1] bg-white px-2.5 py-0.5 rounded-full border border-[#bae6fd]">
                                EP 1: {newVideo.episodes[0]?.releaseDate || (lang === 'en' ? 'Set Date & Time below first' : 'အောက်က EP 1 မှာ Date/Time အရင်ထည့်ပါ')}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {[
                                { val: 5, unit: 'minutes' as const, label: '+5 min' },
                                { val: 10, unit: 'minutes' as const, label: '+10 min' },
                                { val: 30, unit: 'minutes' as const, label: '+30 min' },
                                { val: 1, unit: 'hours' as const, label: '+1 hour' },
                                { val: 1, unit: 'days' as const, label: '+1 day' },
                                { val: 2, unit: 'days' as const, label: '+2 days' },
                              ].map(preset => {
                                const isSel = epAutoIntervalVal === preset.val && epAutoIntervalUnit === preset.unit;
                                return (
                                  <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => {
                                      setEpAutoIntervalVal(preset.val);
                                      setEpAutoIntervalUnit(preset.unit);
                                      applyAutoScheduleEpisodes(preset.val, preset.unit);
                                    }}
                                    className={`a5d-pill px-3 py-1.5 text-xs ${isSel ? 'active' : ''}`}
                                  >
                                    {preset.label}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <input
                                type="number"
                                min="1"
                                value={epAutoIntervalVal}
                                onChange={e => setEpAutoIntervalVal(Math.max(1, Number(e.target.value) || 1))}
                                className="admin-5d-input w-20 px-2.5 py-1.5 text-xs font-semibold"
                              />
                              <select
                                value={epAutoIntervalUnit}
                                onChange={e => setEpAutoIntervalUnit(e.target.value as 'minutes' | 'hours' | 'days')}
                                className="admin-5d-input px-3 py-1.5 text-xs"
                              >
                                <option value="minutes">{lang === 'en' ? 'Minutes' : 'မိနစ်စီ (Minutes)'}</option>
                                <option value="hours">{lang === 'en' ? 'Hours' : 'နာရီစီ (Hours)'}</option>
                                <option value="days">{lang === 'en' ? 'Days' : 'ရက်စီ (Days)'}</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => applyAutoScheduleEpisodes(epAutoIntervalVal, epAutoIntervalUnit)}
                                className="a5d-btn a5d-amber px-4 py-1.5 text-xs"
                              >
                                ⚡ {lang === 'en' ? `Auto-Fill EP 2 → EP ${newVideo.episodes.length}` : `EP 2 → EP ${newVideo.episodes.length} Auto ဖြည့်မည်`}
                              </button>
                            </div>
                          </div>
                        )}

                        {newVideo.episodes && (
                          <div className="space-y-3.5">
                            {newVideo.episodes.length > 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                                <h4 className="text-sm font-bold text-[#0f3d56] flex items-center gap-2">
                                  <span>Episode Links / Schedule Data</span>
                                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#e0f2fe] text-[#0369a1] border border-[#7dd3fc] font-bold">
                                    {newVideo.episodes.length}
                                  </span>
                                </h4>
                                <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#047857] border border-[#86efac]">
                                    ✓ {newVideo.episodes.filter(e => e.links && e.links.length > 0).length} {lang === 'en' ? 'Linked' : 'Link ပါ'}
                                  </span>
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#fffbeb] text-[#b45309] border border-[#fde68a]">
                                    ⏳ {newVideo.episodes.filter(e => !e.links || e.links.length === 0).length} {lang === 'en' ? 'Scheduled' : 'စောင့်ဆိုင်း'}
                                  </span>
                                </div>
                              </div>
                            )}

                            {newVideo.episodes.map((ep, idx) => {
                              const hasLinks = Boolean(ep.links && ep.links.length > 0);
                              const isVip = Boolean(ep.isVipOnly);
                              const autoTag = editingShowId ? `#${editingShowId}-ep${idx + 1}` : '';
                              const cardAccent = isVip
                                ? 'border-l-[#7c3aed] border-[#d8b4fe]'
                                : hasLinks
                                ? 'border-l-[#10b981] border-[#b7c9dc]'
                                : 'border-l-[#0284c7] border-[#b7c9dc]';

                              return (
                                <div key={idx} className={`w-full bg-white rounded-2xl border border-l-4 overflow-hidden shadow-[0_3px_0_#d5e1ee,0_5px_14px_rgba(15,23,42,0.05)] ${cardAccent}`}>
                                  {/* Row 1: Clean Card Top Bar (Badge + Auto-Link Tag + VIP Toggle + Add Link) */}
                                  <div className="bg-gradient-to-r from-[#f1f6fb] to-[#f8fbfe] border-b border-[#dce6f0] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                                      <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-lg text-xs font-bold tracking-wide shadow-xs ${
                                        isVip
                                          ? 'bg-[#7c3aed] text-white'
                                          : hasLinks
                                          ? 'bg-[#059669] text-white'
                                          : 'bg-[#0284c7] text-white'
                                      }`}>
                                        #{idx + 1}
                                      </span>

                                      {hasLinks ? (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#047857] border border-[#86efac]">
                                          <CheckCircle className="w-3 h-3" /> {ep.links.length} {ep.links.length > 1 ? 'Links' : 'Link'}
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#fffbeb] text-[#b45309] border border-[#fde68a]">
                                          <Clock className="w-3 h-3" /> {ep.releaseDate || (lang === 'en' ? 'No Link' : 'Link မထည့်ရသေး')}
                                        </span>
                                      )}

                                      {/* Compact Inline Auto-Link Tag with 1-Click Copy */}
                                      <div className="inline-flex items-center gap-1.5 bg-white border border-[#bae6fd] rounded-lg px-2.5 py-1 max-w-full">
                                        <span className="text-[10.5px] text-[#486581] font-semibold shrink-0">TG Tag:</span>
                                        {editingShowId ? (
                                          <>
                                            <code className="text-[11px] text-[#0369a1] font-mono select-all truncate">
                                              {autoTag}
                                            </code>
                                            <button
                                              type="button"
                                              onClick={() => handleCopy(autoTag)}
                                              className="text-[#0284c7] hover:text-[#0369a1] p-0.5 rounded transition cursor-pointer shrink-0"
                                              title="Copy Auto-Link Tag"
                                            >
                                              <Copy className="w-3.5 h-3.5" />
                                            </button>
                                          </>
                                        ) : (
                                          <span className="text-[11px] text-[#b45309] italic font-semibold">
                                            {lang === 'en' ? 'Save movie first' : 'အရင် Save ပါ'}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                      <label className={`flex items-center gap-1.5 cursor-pointer px-3 py-1.5 rounded-lg border transition select-none ${
                                        isVip
                                          ? 'bg-[#ede9fe] border-[#8b5cf6] text-[#5b21b6]'
                                          : 'bg-white border-[#cbd5e1] text-[#475569] hover:bg-[#f5f3ff]'
                                      }`}>
                                        <input
                                          type="checkbox"
                                          checked={isVip}
                                          onChange={e => {
                                            const eps = [...newVideo.episodes!];
                                            eps[idx].isVipOnly = e.target.checked;
                                            if (!e.target.checked) {
                                              delete eps[idx].vipLabel;
                                              delete eps[idx].vipPoints;
                                            }
                                            setNewVideo({...newVideo, episodes: eps});
                                          }}
                                          className="accent-[#7c3aed] w-3.5 h-3.5 cursor-pointer"
                                        />
                                        <Lock className="w-3 h-3" />
                                        <span className="text-[11px] font-bold uppercase tracking-wide">VIP Only</span>
                                      </label>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          const eps = [...newVideo.episodes!];
                                          if(!eps[idx].links) eps[idx].links = [];
                                          eps[idx].links.push({platform: platforms.length > 0 ? platforms[0] : 'Other', url: ''});
                                          setNewVideo({...newVideo, episodes: eps});
                                        }}
                                        className="a5d-btn a5d-green text-[11px] px-3 py-1.5 uppercase"
                                      >
                                        <Plus className="w-3.5 h-3.5" /> Add Link
                                      </button>
                                    </div>
                                  </div>

                                  {/* Row 2: Clean Structured Form Grid (EP Name + Date + Time) */}
                                  <div className="p-4 space-y-3.5">
                                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                                      <div className="md:col-span-6">
                                        <label className="block text-[11px] font-bold text-[#334e68] mb-1">
                                          {lang === 'en' ? 'Episode Name / Label' : 'အပိုင်းအမည် (EP Name / Label)'}
                                        </label>
                                        <input
                                          type="text"
                                          placeholder="EP 1 / အပိုင်းအမည်..."
                                          value={ep.epLabel || ''}
                                          onChange={e => {
                                            const eps = [...newVideo.episodes!];
                                            eps[idx].epLabel = e.target.value;
                                            setNewVideo({...newVideo, episodes: eps});
                                          }}
                                          className="admin-5d-input w-full px-3.5 py-2 text-sm text-[#0f2942] bg-[#f8fbfe] focus:bg-white"
                                        />
                                      </div>

                                      <div className="md:col-span-3">
                                        <label className="block text-[11px] font-bold text-[#334e68] mb-1">
                                          {lang === 'en' ? 'Release Date' : 'ပြသမည့်ရက်စွဲ (Date)'}
                                        </label>
                                        <div className="relative">
                                          <Calendar className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#486581] pointer-events-none" />
                                          <input
                                            type="date"
                                            value={(ep.releaseDateRaw || '').includes('|||') ? ep.releaseDateRaw!.split('|||')[0] : (ep.releaseDateRaw || '').split('T')[0]}
                                            onChange={e => {
                                              const eps = [...newVideo.episodes!];
                                              const newDate = e.target.value;
                                              const oldRaw = eps[idx].releaseDateRaw || '';
                                              const currentTime = oldRaw.includes('|||') ? oldRaw.split('|||')[1] : '';
                                              eps[idx].releaseDateRaw = `${newDate}|||${currentTime}`;

                                              const d = new Date(newDate);
                                              const fd = !isNaN(d.getTime()) ? `${d.getDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]} ${d.getFullYear()}` : newDate;
                                              eps[idx].releaseDate = currentTime ? `${fd} ${currentTime}` : fd;
                                              setNewVideo({...newVideo, episodes: eps});
                                            }}
                                            className="admin-5d-input pl-8 pr-2.5 py-2 text-xs w-full"
                                          />
                                        </div>
                                      </div>

                                      <div className="md:col-span-3">
                                        <label className="block text-[11px] font-bold text-[#334e68] mb-1">
                                          {lang === 'en' ? 'Release Time' : 'ပြသမည့်အချိန် (Time)'}
                                        </label>
                                        <div className="relative">
                                          <Clock className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#486581] pointer-events-none" />
                                          <input
                                            type="text"
                                            placeholder="e.g. 2:00 AM"
                                            value={(ep.releaseDateRaw || '').includes('|||') ? ep.releaseDateRaw!.split('|||')[1] : ''}
                                            onChange={e => {
                                              const eps = [...newVideo.episodes!];
                                              const oldRaw = eps[idx].releaseDateRaw || '';
                                              const currentDate = oldRaw.includes('|||') ? oldRaw.split('|||')[0] : oldRaw.split('T')[0];
                                              const newTime = e.target.value;
                                              eps[idx].releaseDateRaw = `${currentDate}|||${newTime}`;

                                              const d = new Date(currentDate);
                                              const fd = currentDate && !isNaN(d.getTime()) ? `${d.getDate()} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]} ${d.getFullYear()}` : currentDate;
                                              eps[idx].releaseDate = newTime ? `${fd} ${newTime}` : fd;
                                              setNewVideo({...newVideo, episodes: eps});
                                            }}
                                            className="admin-5d-input pl-8 pr-2.5 py-2 text-xs w-full"
                                          />
                                        </div>
                                      </div>
                                    </div>

                                    {/* Row 3: VIP Custom Settings (Only shown when VIP Only is checked) */}
                                    {isVip && (
                                      <div className="bg-[#faf5ff] border border-[#d8b4fe] rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                                        <div className="sm:col-span-8">
                                          <label className="block text-[11px] font-bold text-[#5b21b6] mb-1">
                                            {lang === 'en' ? 'Custom VIP Button Text (Optional)' : 'VIP ခလုတ်စာသား ပြောင်းရန် (Optional)'}
                                          </label>
                                          <input
                                            type="text"
                                            placeholder="VIP Only (စာသားပြောင်းရန်...)"
                                            value={ep.vipLabel || ''}
                                            onChange={e => {
                                              const eps = [...newVideo.episodes!];
                                              const val = e.target.value;
                                              if (val) eps[idx].vipLabel = val;
                                              else delete eps[idx].vipLabel;
                                              setNewVideo({...newVideo, episodes: eps});
                                            }}
                                            className={`w-full px-3 py-2 rounded-lg text-xs outline-none border ${
                                              ep.vipLabel && ep.vipLabel.trim() !== '' && ep.vipLabel.trim().toLowerCase() !== 'vip only'
                                                ? 'bg-[#ecfdf5] border-[#34d399] text-[#065f46]'
                                                : 'bg-white border-[#c4b5fd] text-[#132236]'
                                            }`}
                                          />
                                        </div>
                                        <div className="sm:col-span-4">
                                          <label className="block text-[11px] font-bold text-[#5b21b6] mb-1">
                                            {lang === 'en' ? 'Custom VIP Points' : 'အပိုင်းအတွက် Point'}
                                          </label>
                                          <input
                                            type="number"
                                            min="0"
                                            placeholder={`PTS (${newVideo.pointsPerEp ?? 20})`}
                                            value={ep.vipPoints ?? ''}
                                            onChange={e => {
                                              const eps = [...newVideo.episodes!];
                                              const val = e.target.value;
                                              if (val === '') delete eps[idx].vipPoints;
                                              else eps[idx].vipPoints = Math.max(0, Number(val));
                                              setNewVideo({...newVideo, episodes: eps});
                                            }}
                                            className={`w-full px-3 py-2 rounded-lg text-xs outline-none border ${
                                              ep.vipPoints !== undefined
                                                ? 'bg-[#ecfdf5] border-[#34d399] text-[#065f46]'
                                                : 'bg-white border-[#c4b5fd] text-[#132236]'
                                            }`}
                                          />
                                        </div>
                                      </div>
                                    )}

                                    {/* Row 4: Clean Watch Links Section */}
                                    {hasLinks && (
                                      <div className="bg-[#f4f8fc] border border-[#dce6f0] rounded-xl p-3 space-y-2">
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#334e68]">
                                          <Link2 className="w-3.5 h-3.5 text-[#0284c7]" />
                                          <span>{lang === 'en' ? 'Watch Links' : 'ကြည့်ရှုရန် Link များ'}</span>
                                        </div>
                                        {ep.links.map((lnk, lIdx) => (
                                          <div key={lIdx} className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                                            <select
                                              value={lnk.platform || ''}
                                              onChange={e => {
                                                const eps = [...newVideo.episodes!];
                                                eps[idx].links[lIdx].platform = e.target.value;
                                                setNewVideo({...newVideo, episodes: eps});
                                              }}
                                              className="admin-5d-input text-xs px-2.5 py-2 sm:w-32 shrink-0"
                                            >
                                              {platforms.map(p => <option key={p} value={p}>{p}</option>)}
                                            </select>
                                            <input
                                              type="text"
                                              placeholder="https://t.me/..."
                                              value={lnk.url || ''}
                                              onChange={e => {
                                                const eps = [...newVideo.episodes!];
                                                eps[idx].links[lIdx].url = e.target.value;
                                                setNewVideo({...newVideo, episodes: eps});
                                              }}
                                              className="admin-5d-input px-3 py-2 text-xs font-mono flex-1"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const eps = [...newVideo.episodes!];
                                                eps[idx].links.splice(lIdx, 1);
                                                setNewVideo({...newVideo, episodes: eps});
                                              }}
                                              className="a5d-btn a5d-red p-2 shrink-0"
                                              title="Delete Link"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-3 pt-4 border-t border-[#dce6f0]">
                          <button type="button" onClick={() => handleSaveUploadContent(false)} className="a5d-btn a5d-teal flex-1 py-3 text-sm">
                            💾 {editingShowId ? t.updateBtn : t.saveBtn}
                          </button>
                          <button type="button" onClick={() => handleSaveUploadContent(true)} className="a5d-btn a5d-amber flex-1 py-3 text-sm" title={lang === 'en' ? 'Save content & open 5-in-1 Quick Poster pre-filled' : 'သိမ်းဆည်းပြီး 5-in-1 Quick Poster ဆီ တန်းပို့မည်'}>
                            <Send className="w-4 h-4"/> {editingShowId ? (lang === 'en' ? 'Update & Send to Quick' : 'ပြင်ဆင်ပြီး Quick ဆီပို့မည်') : (lang === 'en' ? 'Save & Send to Quick' : 'သိမ်းပြီး Quick ဆီပို့မည်')}
                          </button>
                          {editingShowId && (
                            <button type="button" onClick={() => {setEditingShowId(null); setNewVideo({episodes:[], title_en: '', title_mm: '', vipTelegramLink: '', pointsPerEp: 20}); setUploadWizardStep(1); setUploadShowAll(false);}} className="a5d-btn a5d-slate px-6 py-3 text-sm">
                              {t.cancelBtn}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Wizard Step-by-Step Navigation Footer */}
                    {!uploadShowAll && (
                      <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
                        <div>
                          {uploadWizardStep > 1 && (
                            <button
                              type="button"
                              onClick={() => setUploadWizardStep(prev => Math.max(1, prev - 1))}
                              className="a5d-btn a5d-slate px-5 py-2.5 text-sm"
                            >
                              ← {lang === 'en' ? 'Previous' : 'နောက်ပြန်'}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-bold text-[#334e68] bg-white border border-[#b6c8dc] px-3 py-1.5 rounded-lg">
                            {lang === 'en' ? `Step ${uploadWizardStep} / 7` : `အဆင့် ${uploadWizardStep} / 7`}
                          </span>
                          {uploadWizardStep < 7 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (uploadWizardStep === 1 && !newVideo.title_en?.trim() && !newVideo.title_mm?.trim()) {
                                  showToast(lang === 'en' ? 'Please enter English or Myanmar Title first.' : 'အင်္ဂလိပ် သို့မဟုတ် မြန်မာ ခေါင်းစဉ် အရင်ထည့်ပေးပါ။');
                                  return;
                                }
                                setUploadWizardStep(prev => Math.min(7, prev + 1));
                              }}
                              className="a5d-btn a5d-blue px-6 py-2.5 text-sm"
                            >
                              {lang === 'en' ? 'Next Step →' : 'ရှေ့ဆက်မည် →'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* --- NEW SEPARATED TAB: UPLOADED CONTENT (3:4 POSTER CARDS) --- */}
            {adminActiveTab === 'uploaded_content' && (
              <div className="animate-fade-in space-y-5">
                <div className="flex flex-wrap justify-between items-center gap-3">
                   <h3 className="text-xl font-bold text-[#0f2942] border-l-4 border-[#0284c7] pl-3">{lang === 'en' ? 'Uploaded Content' : 'တင်ထားသော ဇာတ်ကားများ'}</h3>
                   <div className="flex flex-wrap items-center gap-2">
                     <button onClick={handleSyncAllShowsTo5in1} disabled={isSyncingAllLinks} className="a5d-btn a5d-blue text-xs px-4 py-2">
                         <RefreshCw className={`w-4 h-4 ${isSyncingAllLinks ? 'animate-spin' : ''}`} />
                         {isSyncingAllLinks ? (lang === 'en' ? 'Syncing...' : 'ပို့နေသည်...') : (lang === 'en' ? 'Sync Links → 5-in-1' : 'Link များ 5-in-1 သို့ပို့မည်')}
                     </button>
                     <button onClick={handleDownloadShowsBackup} className="a5d-btn a5d-green text-xs px-4 py-2">
                         <Download className="w-4 h-4" /> Backup Movies (Excel)
                     </button>
                   </div>
                </div>

                {/* Database Content Summary Card */}
                <div className="admin-5d-card p-5">
                   <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                      <div>
                         <h4 className="text-base font-bold text-[#0f3d56]">📊 Database Content Summary (ဇာတ်ကားစာရင်းချုပ်)</h4>
                         <p className="text-xs text-[#5d738a] mt-1">Category အလိုက် တင်ထားသော ဇာတ်ကားအရေအတွက်နှင့် ခေါင်းစဉ်များကို ကြည့်ရန် အောက်ပါခလုတ်ကို နှိပ်ပါ။</p>
                      </div>
                      <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                        <button onClick={handleGenerateSummary} disabled={isLoadingSummary} className="a5d-btn a5d-blue px-4 py-2 text-xs flex-1 sm:flex-none">
                           {isLoadingSummary ? <RefreshCw className="w-4 h-4 animate-spin"/> : <ListVideo className="w-4 h-4"/>}
                           {isLoadingSummary ? 'Loading Report...' : 'Generate Full Report'}
                        </button>
                        <button onClick={handleOptimizeKeywords} disabled={isOptimizing} className="a5d-btn a5d-teal px-4 py-2 text-xs flex-1 sm:flex-none">
                           {isOptimizing ? <RefreshCw className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4"/>}
                           {isOptimizing ? 'Optimizing...' : 'Optimize Keywords'}
                        </button>
                      </div>
                   </div>

                   {Object.keys(adminSummary).length > 0 && (
                      <div className="space-y-2.5 mt-5">
                         {Object.entries(adminSummary)
                            .sort((a, b) => b[1].count - a[1].count)
                            .map(([cat, data]) => (
                            <details key={cat} className="bg-[#f4f8fc] border border-[#c5d6e8] rounded-xl p-1 group">
                               <summary className="font-bold text-[#0f2942] cursor-pointer flex justify-between items-center p-2.5 outline-none hover:bg-[#eaf3fc] transition rounded-lg text-sm">
                                  <span className="flex items-center gap-2">
                                     <span className="text-[#0284c7] text-[10px] group-open:rotate-90 transition-transform">▶</span>
                                     {cat}
                                  </span>
                                  <span className="bg-[#e0f2fe] text-[#0369a1] px-3 py-0.5 rounded-full text-xs border border-[#7dd3fc] font-semibold">
                                     Total: {data.count}
                                  </span>
                               </summary>
                               <div className="p-3 border-t border-[#d5e1ee] flex flex-col gap-2 mt-1">
                                  {data.shows.map((s, i) => (
                                     <div key={i} className="bg-white px-4 py-2.5 rounded-lg border border-[#d5e1ee] flex justify-between items-center gap-3 hover:border-[#7dd3fc] transition">
                                        <span className="text-sm font-medium text-[#1e293b]">{s.title_mm || s.title_en || s.id}</span>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <button type="button" onClick={() => handleSendShowToQuickPoster(s)} className="a5d-btn a5d-amber px-3 py-1.5 text-xs shrink-0" title={lang === 'en' ? 'Send to 5-in-1 Quick Poster' : '5-in-1 Quick Poster ဆီ ပို့မည်'}>
                                             <Send className="w-3.5 h-3.5"/> Quick
                                          </button>
                                          <button onClick={() => {
                                             setAdminActiveTab('upload');
                                             setUploadWizardStep(1);
                                             setUploadShowAll(true);
                                             setEditingShowId(s.id);
                                             setNewVideo(s);
                                             setEpCount(s.totalEpisodes || 0);
                                             window.scrollTo({top:0, behavior: 'smooth'});
                                          }} className="a5d-btn a5d-blue px-3 py-1.5 text-xs shrink-0">
                                             <Edit className="w-3.5 h-3.5"/> Edit
                                          </button>
                                        </div>
                                     </div>
                                  ))}
                               </div>
                            </details>
                         ))}
                      </div>
                   )}
                </div>

                {/* 10-Day Cycle Auto-Rotate & 1-Click Rotate Control Card */}
                <div className="admin-5d-card p-5 border-l-4 border-l-[#d97706] space-y-4">
                   <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
                      <div>
                         <h4 className="text-base font-bold text-[#0f3d56] flex items-center gap-2">
                           <RefreshCw className="w-4 h-4 text-[#d97706]" />
                           {lang === 'en'
                             ? '10-Day Cycle Auto-Rotate (Bump Old Shows to Front)'
                             : '10-Day Cycle Auto-Rotate (ဇာတ်ကားဟောင်းများ ရှေ့ပြန်တင်စနစ်)'}
                         </h4>
                         <p className="text-xs text-[#5d738a] mt-1 leading-relaxed">
                           {lang === 'en'
                             ? '0% extra user bandwidth/reads. Only fetches & bumps the oldest shows past the cycle days to the top of Latest Releases.'
                             : 'User ဘက် Bandwidth / Read 0% အပိုမကုန်ပါ။ သတ်မှတ်ရက်ကျော်သွားသော အဟောင်းဆုံးကားများကိုသာ ရှေ့ဆုံး (Latest Releases) သို့ ပြန်တင်ပေးမည်။'}
                         </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
                        <button
                          type="button"
                          onClick={() => handleSaveRotateConfig({ autoRotateEnabled: !siteConfig.autoRotateEnabled })}
                          className={`a5d-btn px-4 py-2 text-xs flex-1 sm:flex-none ${siteConfig.autoRotateEnabled ? 'a5d-green' : 'a5d-slate'}`}
                        >
                          {siteConfig.autoRotateEnabled
                            ? (lang === 'en' ? '✓ Daily Auto-Rotate: ON' : '✓ နေ့စဉ် Auto-Rotate: ဖွင့်ထားသည်')
                            : (lang === 'en' ? 'Daily Auto-Rotate: OFF' : 'နေ့စဉ် Auto-Rotate: ပိတ်ထားသည်')}
                        </button>
                        <button
                          type="button"
                          disabled={isRotatingShows}
                          onClick={() => handleRotateOldShows(false)}
                          className="a5d-btn a5d-amber px-4 py-2 text-xs flex-1 sm:flex-none"
                        >
                          <RefreshCw className={`w-4 h-4 ${isRotatingShows ? 'animate-spin' : ''}`} />
                          {isRotatingShows
                            ? (lang === 'en' ? 'Rotating...' : 'တင်နေသည်...')
                            : (lang === 'en' ? 'Rotate Now (1-Click)' : 'အခုချက်ချင်း ရှေ့ပြန်တင်မည်')}
                        </button>
                      </div>
                   </div>

                   <div className="admin-5d-basin p-3.5 grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Cycle Days Setting */}
                      <div className="space-y-2">
                         <label className="block text-xs font-bold text-[#0f3d56]">
                           {lang === 'en' ? 'Cycle Days (Shows older than X days)' : 'သတ်မှတ်ရက် (ဘယ်နှရက်ကျော်ကားများကို ပြန်တင်မလဲ)'}
                         </label>
                         <div className="flex flex-wrap items-center gap-2">
                           <input
                             type="number"
                             min="1"
                             max="365"
                             value={siteConfig.autoRotateDays ?? 10}
                             onChange={e => setSiteConfig({ ...siteConfig, autoRotateDays: Math.max(1, Number(e.target.value) || 1) })}
                             className="admin-5d-input w-20 px-2.5 py-1.5 text-xs font-semibold"
                           />
                           {[7, 10, 14, 30].map(d => (
                             <button
                               key={d}
                               type="button"
                               onClick={() => setSiteConfig({ ...siteConfig, autoRotateDays: d })}
                               className={`a5d-pill px-2.5 py-1 text-xs ${(siteConfig.autoRotateDays ?? 10) === d ? 'active' : ''}`}
                             >
                               {d} {lang === 'en' ? 'days' : 'ရက်'}
                             </button>
                           ))}
                         </div>
                      </div>

                      {/* Batch Size Setting */}
                      <div className="space-y-2">
                         <label className="block text-xs font-bold text-[#0f3d56]">
                           {lang === 'en' ? 'Shows per Rotate (Max 10)' : 'တစ်ကြိမ်လှည့်လျှင် တင်မည့်ကားအရေအတွက် (အများဆုံး ၁၀)'}
                         </label>
                         <div className="flex flex-wrap items-center gap-2">
                           <input
                             type="number"
                             min="1"
                             max="10"
                             value={siteConfig.autoRotateBatch ?? 5}
                             onChange={e => setSiteConfig({ ...siteConfig, autoRotateBatch: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })}
                             className="admin-5d-input w-20 px-2.5 py-1.5 text-xs font-semibold"
                           />
                           {[3, 5, 8, 10].map(b => (
                             <button
                               key={b}
                               type="button"
                               onClick={() => setSiteConfig({ ...siteConfig, autoRotateBatch: b })}
                               className={`a5d-pill px-2.5 py-1 text-xs ${(siteConfig.autoRotateBatch ?? 5) === b ? 'active' : ''}`}
                             >
                               {b} {lang === 'en' ? 'shows' : 'ကား'}
                             </button>
                           ))}
                           <button
                             type="button"
                             onClick={() => handleSaveRotateConfig()}
                             className="a5d-btn a5d-teal px-3.5 py-1.5 text-xs ml-auto"
                           >
                             💾 {lang === 'en' ? 'Save' : 'သိမ်းမည်'}
                           </button>
                         </div>
                      </div>
                   </div>

                   {/* Status & Last Rotated Titles */}
                   <div className="flex flex-col gap-2 text-xs text-[#334e68] bg-[#f8fbfe] border border-[#d5e1ee] rounded-xl p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>{lang === 'en' ? 'Last Rotated:' : 'နောက်ဆုံးလှည့်တင်ခဲ့ချိန်:'}</strong>{' '}
                          <span className="font-mono text-[#0369a1]">
                            {siteConfig.lastAutoRotateAt ? formatDateTime(siteConfig.lastAutoRotateAt) : (lang === 'en' ? 'Never' : 'မလုပ်ရသေးပါ')}
                          </span>
                        </span>
                        <span className="text-[11px] font-semibold bg-[#ecfdf5] text-[#065f46] border border-[#6ee7b7] px-2.5 py-0.5 rounded-full">
                          {lang === 'en'
                            ? `Est. Cost: ~${(siteConfig.autoRotateBatch ?? 5) + 10} Reads + ${(siteConfig.autoRotateBatch ?? 5) + 2} Writes / run`
                            : `ကုန်ကျမှု: ~${(siteConfig.autoRotateBatch ?? 5) + 10} Reads + ${(siteConfig.autoRotateBatch ?? 5) + 2} Writes / ၁ ကြိမ်`}
                        </span>
                      </div>
                      {siteConfig.lastRotatedTitles && siteConfig.lastRotatedTitles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#e2ebf4]">
                          <span className="text-[11px] font-semibold text-[#64748b] mr-1">
                            {lang === 'en' ? 'Recently Bumped:' : 'နောက်ဆုံးတင်ခဲ့သော ကားများ:'}
                          </span>
                          {siteConfig.lastRotatedTitles.map((title, idx) => (
                            <span key={idx} className="text-[11px] bg-white border border-[#cbd5e1] text-[#0f2942] px-2 py-0.5 rounded-md font-medium">
                              {title}
                            </span>
                          ))}
                        </div>
                      )}
                   </div>
                </div>

                {/* Uploaded Movies / Series 3:4 Poster Cards Panel */}
                <div className="admin-5d-panel p-5">
                  <div className="admin-5d-basin p-3 flex flex-wrap justify-between items-center mb-5 gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-md">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                      <input
                        type="text" placeholder="Search by Title..." value={adminUploadedSearch || ''}
                        onChange={e => {setAdminUploadedSearch(e.target.value); setShowsPage(1);}}
                        className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs"
                      />
                    </div>
                    <span className="text-xs font-semibold text-[#334e68] bg-white border border-[#b8cae0] px-3 py-1.5 rounded-lg">
                      {lang === 'en' ? 'Showing:' : 'ပြသနေသည်:'} <strong className="text-[#0369a1]">{adminUploadedShowsFiltered.length}</strong>
                    </span>
                  </div>

                  {/* Large Crisp 3:4 Poster Cards Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    {paginatedShows.length > 0 ? paginatedShows.map(s => (
                      <div key={s.id} className="bg-white border border-[#b7c9dc] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_6px_18px_rgba(15,23,42,0.08)]">
                         <div>
                            <div className="relative w-full aspect-[3/4] bg-[#dce7f3] overflow-hidden border-b border-[#dce6f0]">
                              <img src={s.image} alt={s.title_en || s.title_mm || 'Poster'} className="w-full h-full object-cover object-top" />
                              <span className="absolute top-2.5 left-2.5 bg-[#0f2942]/90 text-white text-xs font-semibold px-2.5 py-1 rounded-lg border border-white/25 shadow">
                                {s.totalEpisodes} EP
                              </span>
                              <span className={`absolute top-2.5 right-2.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg shadow border ${
                                s.seriesType === 'mini'
                                  ? 'bg-[#7c3aed]/90 text-white border-[#d8b4fe]/60'
                                  : 'bg-[#0284c7]/90 text-white border-[#bae6fd]/60'
                              }`}>
                                {s.seriesType === 'mini' ? 'Mini' : 'Long'}
                              </span>
                            </div>

                            <div className="p-4 space-y-2">
                              <h4 className="font-bold text-[#0f2942] text-[15px] leading-snug line-clamp-2 min-h-[42px]" title={s.title_mm || s.title_en}>
                                {s.title_mm || s.title_en}
                              </h4>
                              {s.title_en && s.title_mm && s.title_en !== s.title_mm && (
                                <p className="text-xs text-[#5d738a] line-clamp-1">{s.title_en}</p>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span className="text-[11px] bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd] px-2.5 py-0.5 rounded-full font-semibold">
                                  {s.category}
                                </span>
                                <span className="text-[11px] bg-[#fef3c7] text-[#92400e] border border-[#fcd34d] px-2.5 py-0.5 rounded-full font-semibold">
                                  {s.pointsPerEp ?? 20} PTS/Ep
                                </span>
                              </div>
                            </div>
                         </div>

                         <div className="px-4 pb-4 pt-2.5 border-t border-[#e5edf5] bg-[#f8fbfe] flex gap-2">
                           <button onClick={() => handleEditShow(s)} className="a5d-btn a5d-blue flex-1 py-2 text-xs">
                             <Edit className="w-3.5 h-3.5"/> Edit
                           </button>
                           <button type="button" onClick={() => handleSendShowToQuickPoster(s)} className="a5d-btn a5d-amber flex-1 py-2 text-xs" title={lang === 'en' ? 'Send to 5-in-1 Quick Poster' : '5-in-1 Quick Poster ဆီ ပို့မည်'}>
                             <Send className="w-3.5 h-3.5"/> Quick
                           </button>
                           <button onClick={() => setConfirmModal({
                             message: t.confirmDelDesc,
                             onConfirm: () => {
                               deleteDoc(doc(db, "Shows", s.id)).then(async () => {
                                 setShows(shows.filter(x => x.id !== s.id));
                                 categoryCacheRef.current = {};
                                 showDetailCacheRef.current = {};
                                 await refreshLatestShowsDoc();
                               });
                               showToast(t.msgDeleted);
                             }
                           })} className="a5d-btn a5d-red flex-1 py-2 text-xs">
                             <Trash2 className="w-3.5 h-3.5"/> Delete
                           </button>
                         </div>
                      </div>
                    )) : (
                      <p className="text-[#64748b] text-sm py-10 col-span-full text-center bg-white rounded-xl border border-[#d5e1ee]">No uploaded shows found.</p>
                    )}
                  </div>

                  {adminUploadedShowsFiltered.length > 0 && renderPagination(showsPage, setShowsPage, showsPerPage, setShowsPerPage, adminUploadedShowsFiltered.length)}
                </div>
              </div>
            )}

          </main>
        </div>

      ) : activeTab === 'promo' ? (
        <main className="max-w-4xl mx-auto px-4 mt-8 animate-fade-in pb-10">
          <h2 className="text-2xl font-bold text-[#0f2942] border-l-4 border-[#a855f7] pl-3 mb-6 flex items-center gap-2"><Gift className="w-6 h-6 text-[#9333ea]"/> {t.promotions}</h2>
          <div className="space-y-4">
            {promotions.map(p => (
              <div key={p.id} className="admin-5d-card p-6 border-l-4 border-l-[#a855f7] overflow-hidden">
                {p.image && <img src={p.image} alt="Promotion" className="w-full h-auto max-h-72 object-cover rounded-xl mb-4 border border-[#c5d6e8]" />}
                <h3 className="text-lg font-bold text-[#0f2942] mb-2">{lang === 'en' ? (p.title_en || p.title_mm) : (p.title_mm || p.title_en)}</h3>
                <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap">{lang === 'en' ? (p.body_en || p.body_mm) : (p.body_mm || p.body_en)}</p>
              </div>
            ))}
          </div>
        </main>
      ) : activeTab === 'faq' ? (
        <main className="max-w-4xl mx-auto px-4 mt-8 animate-fade-in pb-10">
          <h2 className="text-2xl font-bold text-[#0f2942] border-l-4 border-[#0284c7] pl-3 mb-6 flex items-center gap-2"><HelpCircle className="w-6 h-6 text-[#0284c7]"/> {t.faq}</h2>
          <div className="space-y-4">
            {faqs.map(f => (
              <div key={f.id} className="admin-5d-card p-5 border-l-4 border-l-[#0284c7]">
                <h3 className="text-base font-bold text-[#0f3d56] mb-2">Q: {lang === 'en' ? (f.title_en || f.title_mm) : (f.title_mm || f.title_en)}</h3>
                <p className="text-sm text-[#334155] leading-relaxed whitespace-pre-wrap">A: {lang === 'en' ? (f.body_en || f.body_mm) : (f.body_mm || f.body_en)}</p>
              </div>
            ))}
          </div>
        </main>
      ) : (
        /* HOME VIEW */
        <>
         
	<div className="w-full px-4 mt-5 font-sans">
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-3">
              
              {/* 1. Latest Releases ခလုတ် (ပထမဆုံး နေရာ) */}
              <button onClick={() => { setActiveCategory('Latest Releases'); setSearchQuery(''); setUiPage(1); }}
                className={`a5d-pill whitespace-nowrap px-4 py-2 text-xs tracking-wide ${activeCategory === 'Latest Releases' ? 'active' : ''}`}>
                {t.latestReleases}
              </button>

              {/* 2. Categories 5D ပုံကတ်များ ခလုတ် (ဒုတိယ နေရာ) */}
              <button onClick={() => { setActiveCategory('Categories'); setSearchQuery(''); setUiPage(1); }}
                className={`a5d-pill whitespace-nowrap px-4 py-2 text-xs tracking-wide ${activeCategory === 'Categories' ? 'active' : ''}`}>
                {t.categoriesTab}
              </button>

              {/* ကျန်တဲ့ Category အခြားခလုတ်များ */}
              {categories.filter(c => c !== 'All').map((cat) => (
                <button key={cat} onClick={() => { setActiveCategory(cat); setUiPage(1); }}
                  className={`a5d-pill whitespace-nowrap px-4 py-2 text-xs tracking-wide ${activeCategory === cat ? 'active' : ''}`}>
                  {cat}
                </button>
              ))}
              
            </div>
          </div>

	<main className="w-full px-4 mt-6 pb-12 font-sans">
            {activeCategory === 'Categories' && !searchQuery.trim() ? (
              /* 5D CATEGORY CARDS GRID (0 Firebase Reads) */
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 lg:gap-5">
                {categories.filter(c => c !== 'All').length === 0 ? (
                  <div className="col-span-full py-16 text-center text-[#64748b] text-sm font-semibold admin-5d-card">
                    No categories available.
                  </div>
                ) : (
                  categories.filter(c => c !== 'All').map(cat => {
                    const catImg = siteConfig.categoryImages?.[cat];
                    return (
                      <div
                        key={cat}
                        onClick={() => {
                          setActiveCategory(cat);
                          setUiPage(1);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="bg-white border border-[#b7c9dc] rounded-2xl overflow-hidden cursor-pointer group hover:border-[#0284c7] shadow-[0_5px_0_#b2c6da,0_10px_22px_rgba(15,23,42,0.1)] transition-all duration-200 flex flex-col"
                      >
                        <div className="m-2 aspect-[3/4] relative overflow-hidden bg-gradient-to-br from-[#e0f2fe] via-[#edf4fb] to-[#dbeafe] rounded-xl border border-[#c5d6e8] flex items-center justify-center">
                          {catImg ? (
                            <img src={catImg} alt={cat} className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300" />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                              <ListVideo className="w-10 h-10 text-[#0284c7]" />
                              <span className="text-xs font-bold text-[#0f3d56] uppercase tracking-wider">{cat}</span>
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a]/55 via-transparent to-transparent pointer-events-none"></div>
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                            <div className="w-12 h-12 rounded-full a5d-blue flex items-center justify-center">
                              <ChevronRight className="w-6 h-6 text-white" />
                            </div>
                          </div>
                        </div>
                        <div className="px-3 pb-3.5 pt-1 flex-1 flex flex-col items-center justify-center text-center">
                          <h3 className="text-sm font-bold text-[#0f2942] line-clamp-1 group-hover:text-[#0284c7] transition-colors">
                            {cat}
                          </h3>
                          <p className="text-[11px] text-[#0369a1] mt-1 font-semibold">
                            {lang === 'en' ? 'Tap to explore' : 'ဝင်ရောက်ကြည့်ရှုရန်'}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <>
                {/* Movies Grid (10 Items per page) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 lg:gap-5">
                  {(() => {
                    const paginatedGridShows = filteredShows.slice((uiPage - 1) * itemsPerPage, uiPage * itemsPerPage);
                    
                    if (loadingMore && paginatedGridShows.length === 0) {
                      return (
                        <div className="col-span-full py-16 flex flex-col items-center justify-center text-[#0284c7] admin-5d-card gap-3">
                          <RefreshCw className="w-6 h-6 animate-spin" />
                          <span className="text-xs font-bold tracking-wider">Loading...</span>
                        </div>
                      );
                    }

                    if (paginatedGridShows.length === 0) {
                      return (
                        <div className="col-span-full py-12 px-4 text-center admin-5d-card space-y-3">
                          <p className="text-[#334e68] text-sm font-semibold">
                            {loadFailed
                              ? (lang === 'en'
                                  ? 'Connection failed. Please check your internet or tap Reload.'
                                  : 'အင်တာနက် ချိတ်ဆက်မှု အားနည်းနေပါသည်။ VPN ဖွင့်၍ သို့မဟုတ် အောက်ပါခလုတ်ကိုနှိပ်ပြီး ပြန်လည်ကြိုးစားပါ။')
                              : 'No shows found in this category.'}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (categories.length <= 1) {
                                window.location.reload();
                                return;
                              }
                              setLoadFailed(false);
                              delete categoryCacheRef.current[activeCategory];
                              fetchMovies(false, activeCategory, searchQuery);
                            }}
                            className="a5d-btn a5d-blue px-5 py-2 text-xs"
                          >
                            <RefreshCw className="w-4 h-4" />
                            {lang === 'en' ? 'Reload' : 'ပြန်လည်ဖွင့်ကြည့်ရန် (Reload)'}
                          </button>
                        </div>
                      );
                    }

                    return paginatedGridShows.map(item => (
                      <div key={item.id} onClick={() => handleSelectShow(item)} className="bg-white border border-[#b7c9dc] rounded-2xl overflow-hidden cursor-pointer group hover:border-[#0284c7] shadow-[0_5px_0_#b2c6da,0_10px_22px_rgba(15,23,42,0.1)] transition-all duration-200 flex flex-col">
                        <div className="m-2 aspect-[3/4] relative overflow-hidden bg-[#dce7f3] rounded-xl border border-[#c5d6e8]">
                          <img src={item.image} alt={item.title_en} className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300" />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a]/55 via-transparent to-transparent opacity-80 sm:opacity-50 sm:group-hover:opacity-80 transition-opacity pointer-events-none"></div>
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                            <div className="w-12 h-12 rounded-full a5d-blue flex items-center justify-center"><Play className="w-5 h-5 text-white ml-0.5 fill-white" /></div>
                          </div>
                          <div className="absolute top-2 left-2 bg-[#0f2942]/90 border border-white/30 text-white text-[10px] sm:text-xs font-semibold px-2.5 py-0.5 rounded-lg shadow">{item.totalEpisodes} EP</div>
                        </div>
                        <div className="px-3 pb-3.5 pt-1 flex-1 flex flex-col justify-between">
                          <h3 className="text-sm font-bold text-[#0f2942] line-clamp-2 leading-snug group-hover:text-[#0284c7] transition-colors">{lang === 'en' ? (item.title_en || item.title_mm) : (item.title_mm || item.title_en)}</h3>
                          <div className="mt-2">
                            <span className="inline-block text-[10.5px] bg-[#e0f2fe] text-[#0369a1] border border-[#bae6fd] px-2 py-0.5 rounded-full font-semibold">{item.category}</span>
                          </div>
                        </div>
                      </div>
                    ));
                  })()}
                </div>

                {/* Numbered Pagination Buttons */}
                {!searchQuery && (
                  <div className="flex flex-wrap justify-center items-center gap-2.5 mt-12 font-black text-xs sm:text-sm">
                    <button 
                      onClick={() => setUiPage(prev => Math.max(1, prev - 1))}
                      disabled={uiPage === 1}
                      className="a5d-btn a5d-slate px-4 py-2 text-xs sm:text-sm"
                    >
                      {lang === 'en' ? 'Previous' : 'ယခင်'}
                    </button>

                    {Array.from({ length: Math.ceil(filteredShows.length / itemsPerPage) }, (_, i) => i + 1).map(num => (
                      <button 
                        key={num} 
                        onClick={() => setUiPage(num)}
                        className={`a5d-pill min-w-[38px] h-9 sm:min-w-[42px] sm:h-10 flex items-center justify-center text-xs sm:text-sm ${uiPage === num ? 'active' : ''}`}
                      >
                        {num}
                      </button>
                    ))}

                    <button 
                      onClick={async () => {
                         const totalPages = Math.ceil(filteredShows.length / itemsPerPage);
                         if (uiPage < totalPages) {
                             setUiPage(uiPage + 1);
                         } else if (hasMore) {
                             await fetchMovies(true, activeCategory);
                             setUiPage(uiPage + 1);
                         }
                      }}
                      disabled={loadingMore || filteredShows.length === 0 || (uiPage >= Math.ceil(filteredShows.length / itemsPerPage) && !hasMore)}
                      className="a5d-btn a5d-blue px-4 py-2 text-xs sm:text-sm"
                    >
                      {loadingMore ? <RefreshCw className="w-4 h-4 animate-spin text-white" /> : (lang === 'en' ? 'Next page' : 'နောက်သို့')}
                    </button>
                  </div>
                )}
              </>
            )}
          </main>
        </>
      )}
	
	{/* --- FLOATING APP DOWNLOAD & TG CHANNEL WIDGET --- */}
      {!adminDashboardOpen && (
        <div className="fixed bottom-24 right-4 z-[140] font-sans flex flex-col items-center gap-3">
          {/* 1. Download App Card */}
          {showAppFloat && (
            <div className="relative group">
              <button
                onClick={() => setShowAppFloat(false)}
                title="Close"
                className="absolute -top-2 -right-2 z-10 w-5 h-5 rounded-full bg-[#1b2a3a] border border-white/40 text-white hover:bg-[#0f2942] flex items-center justify-center shadow-md transition"
              >
                <X className="w-3 h-3" />
              </button>

              <button
                onClick={handleInstallAppClick}
                className="w-[84px] py-2.5 px-2 rounded-2xl bg-white/95 backdrop-blur-md border border-[#93c5fd] shadow-[0_8px_22px_rgba(15,23,42,0.22)] hover:border-[#0284c7] transition-all flex flex-col items-center justify-center gap-1.5"
              >
                <div className="w-10 h-10 rounded-xl a5d-blue flex items-center justify-center">
                  <Download className="w-5 h-5 text-white" />
                </div>
                <span className="w-full text-center text-[10px] font-bold text-white py-1 px-1.5 rounded-full bg-gradient-to-r from-[#0284c7] to-[#0d9488] leading-none">
                  {lang === 'en' ? 'Get App' : 'App ယူရန်'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* --- APP INSTALL GUIDE MODAL (For iPhone Safari / In-App Browsers) --- */}
      {installGuideModalOpen && (
        <div className="admin-modal-5d fixed inset-0 z-[250] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-sm relative">
            <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Download className="w-5 h-5 text-[#38bdf8]" />
                {lang === 'en' ? 'Install App on Phone' : 'ဖုန်းတွင် App အဖြစ်ထည့်သွင်းနည်း'}
              </h3>
              <button onClick={() => setInstallGuideModalOpen(false)} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 bg-white space-y-3 text-xs text-[#334155] leading-relaxed">
              <div className="bg-[#f4f8fc] p-3.5 rounded-xl border border-[#c5d6e8]">
                <p className="font-bold text-[#0f2942] mb-1">Android (Chrome):</p>
                <p>
                  {lang === 'en'
                    ? 'Tap the (⋮) menu at top-right → Tap "Install app" or "Add to Home screen".'
                    : 'Chrome ညာဘက်အပေါ်ထောင့် (⋮) ကိုနှိပ်ပြီး "Install app" သို့မဟုတ် "Add to Home screen" ကိုနှိပ်ပါ။'}
                </p>
              </div>
              <div className="bg-[#f4f8fc] p-3.5 rounded-xl border border-[#c5d6e8]">
                <p className="font-bold text-[#0f2942] mb-1">iPhone / iPad (Safari):</p>
                <p>
                  {lang === 'en'
                    ? 'Open in Safari → Tap the Share icon at the bottom → Tap "Add to Home Screen".'
                    : 'Safari ဖြင့်ဖွင့်ပါ → အောက်ခြေအလယ်မှ Share ခလုတ်ကိုနှိပ်ပြီး "Add to Home Screen" ကိုနှိပ်ပါ။'}
                </p>
              </div>
            </div>
            <div className="px-5 py-3 bg-[#eef4fa] border-t border-[#cddbe8]">
              <button onClick={() => setInstallGuideModalOpen(false)} className="a5d-btn a5d-blue w-full py-2.5 text-sm">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* --- FLOATING CONTACT BUTTON (FAB) --- */}
      <div className="fixed bottom-6 right-6 z-[150] font-sans flex flex-col items-end">
         {/* Popup Menu */}
         {contactFabOpen && (
            <div className="admin-modal-shell mb-4 flex flex-col w-60 animate-fade-in origin-bottom-right">
               <div className="admin-modal-hdr px-4 py-3 flex justify-between items-center">
                 <h4 className="text-white text-sm font-bold tracking-wider">{t.contactUs}</h4>
                 <button onClick={() => setContactFabOpen(false)} className="text-slate-300 hover:text-white"><X className="w-4 h-4"/></button>
               </div>
               <div className="p-2.5 space-y-1.5 bg-white">
                 {siteConfig.socialLinks?.length === 0 ? <p className="text-xs text-[#64748b] p-2 text-center">No links available</p> : siteConfig.socialLinks?.map(link => (
                    <a key={link.id} href={link.url} target="_blank" rel="noreferrer" onClick={() => setContactFabOpen(false)} className="flex items-center gap-3 p-2.5 bg-[#f4f8fc] hover:bg-[#e0f2fe] border border-[#c5d6e8] rounded-xl transition text-[#0f2942] font-semibold text-sm">
                      {link.logo ? <img src={link.logo} alt={link.platform} className="w-6 h-6 object-contain rounded-full bg-white p-0.5 border border-[#cbd5e1]" /> : getSocialIcon(link.platform)} 
                      {link.platform}
                    </a>
                 ))}
               </div>
            </div>
         )}
         {/* Main Button */}
         <button 
           onClick={() => setContactFabOpen(!contactFabOpen)}
           className={`w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 ${contactFabOpen ? 'a5d-btn a5d-slate' : 'a5d-btn a5d-teal'}`}
         >
           {contactFabOpen ? <X className="w-6 h-6" /> : <MessageCircle className="w-7 h-7" />}
         </button>
      </div>

      {/* --- ALL ROOT LEVEL MODALS --- */}

      {/* Video Player Modal (Fixed for Viewing Uploaded Video & VIP Implementation) */}
      {selectedShow && (
        <div className="admin-modal-5d fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#0f172a]/75 backdrop-blur-md">
           <div className="admin-modal-shell w-full max-w-3xl max-h-[90vh] flex flex-col relative">
              
              
              {/* Copy Link & Close Buttons (z-[100] အတိုင်းထားမည်၊ အမြဲနှိပ်၍ရမည်) */}
              <div className="absolute top-4 right-4 z-[100] flex items-center gap-2">
                 <button onClick={() => {
                    const directLink = `${window.location.origin}${window.location.pathname}?show=${selectedShow.id}`;
                    handleCopy(directLink);
                 }} className="a5d-btn a5d-blue p-2 rounded-full" title="Copy Direct Link">
                    <Link2 className="w-5 h-5"/>
                 </button>
                 <button onClick={() => {
                    setSelectedShow(null);
                    window.history.replaceState({}, document.title, window.location.pathname);
                 }} className="a5d-btn a5d-slate p-2 rounded-full"><X className="w-5 h-5"/></button>
              </div>

              {/* ပုံအပြည့် / ဘောင်အပြည့်ပြမည့် နေရာ (Full Bleed Poster Style) */}
              <div className="h-[350px] sm:h-[450px] relative shrink-0 bg-[#121d29] rounded-t-2xl overflow-hidden">
                 <img src={selectedShow.image} alt="cover" className="absolute inset-0 w-full h-full object-cover object-top" />
                 <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a] via-[#0f172a]/55 to-transparent z-10"></div>
                 <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6 z-20">
                   <h2 className="text-2xl sm:text-3xl font-bold text-white drop-shadow-xl line-clamp-2 leading-tight">
                     {lang === 'en' ? (selectedShow.title_en || selectedShow.title_mm) : (selectedShow.title_mm || selectedShow.title_en)}
                   </h2>
                   <p className="text-sm text-[#7dd3fc] font-semibold mt-2 drop-shadow-md">
                     {selectedShow.category} • {selectedShow.totalEpisodes} {t.episodes}
                   </p>
                 </div>
              </div>
              
              <div className="p-5 flex-1 overflow-y-auto custom-scrollbar flex flex-col bg-[#f4f8fb]">
                 {(() => {
                   const displayDesc = lang === 'en'
                     ? (selectedShow.description_en?.trim() || selectedShow.description?.trim() || '')
                     : (selectedShow.description?.trim() || selectedShow.description_en?.trim() || '');
                   return displayDesc ? (
                     <p className="text-sm text-[#334155] mb-4 leading-relaxed whitespace-pre-line">{displayDesc}</p>
                   ) : null;
                 })()}
                 <h3 className="text-lg font-bold text-[#0f2942] mb-4 border-l-4 border-[#0284c7] pl-3 leading-normal">{t.episodes}</h3>
                 {selectedShow.isLite && (
                   <div className="py-10 flex flex-col items-center justify-center text-[#0284c7] gap-2">
                     <RefreshCw className="w-6 h-6 animate-spin" />
                     <span className="text-xs font-bold tracking-wider">Loading...</span>
                   </div>
                 )}
                 
                 {/* RECREATED EXACT EPISODE GRID FROM SCREENSHOT */}
			<div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 items-stretch">
			{selectedShow.episodes.map((ep, idx) => {
                      const isReleased = ep.links && ep.links.length > 0;
                      const isVipOnly = ep.isVipOnly;
                      const isLongSeries = selectedShow.seriesType !== 'mini';
                      const customVipText = (ep.vipLabel || '').trim();
                      const isCustomVipLabel = Boolean(isVipOnly && customVipText && customVipText.toLowerCase() !== 'vip only');
                      const vipDisplayText = customVipText || 'VIP Only';
                      const epCost = getEpPoints(selectedShow, ep);
                      
                      const isVipUnlocked = isLongSeries 
                          ? currentUser?.unlockedShows?.includes(selectedShow.id)
                          : currentUser?.unlockedEpisodes?.includes(`${selectedShow.id}_${idx}`);
                          
                      const showAsAvailable = (isReleased && (!isVipOnly || isVipUnlocked)) || (isVipOnly && !isLongSeries && isVipUnlocked);

                      return (
                        <div key={idx} className="flex flex-col gap-1.5 h-full min-w-0">
                          <button onClick={async () => {
                             if (!currentUser) { setAuthMode('login'); setAuthModalOpen(true); return; }

                             if (isVipOnly && !isVipUnlocked) {
                                if (isLongSeries) {
                                  setVipModalShow(selectedShow);
                                } else if (epCost === 0) {
                                  const epKey = `${selectedShow.id}_${idx}`;
                                  const token = Math.random().toString(36).substring(2, 12);
                                  await setDoc(doc(db, "Users", currentUser.username), {
                                    unlockedEpisodes: arrayUnion(epKey),
                                    tgToken: token,
                                    tgShow: selectedShow.id,
                                    tgEp: idx,
                                    tgPaidPoints: 0,
                                    tgIsRewatch: false
                                  }, { merge: true });
                                  const updatedEps = Array.from(new Set([...(currentUser.unlockedEpisodes || []), epKey]));
                                  const updatedUser = { ...currentUser, unlockedEpisodes: updatedEps };
                                  setCurrentUser(updatedUser);
                                  setUsers(prev => prev.map(u => u.username === updatedUser.username ? updatedUser : u));
                                  const botUsername = "Jbsehunjae_vip_bot";
                                  window.location.href = `https://t.me/${botUsername}?start=${token}`;
                                } else {
                                  setMiniVipModalShow({show: selectedShow, ep, epIndex: idx});
                                }
                                return;
                             }

                             if (isVipOnly && !isLongSeries && isVipUnlocked) {
                                const token = Math.random().toString(36).substring(2, 12);
                                await setDoc(doc(db, "Users", currentUser.username), { 
                                  tgToken: token, 
                                  tgShow: selectedShow.id, 
                                  tgEp: idx,
                                  tgPaidPoints: 0,
                                  tgIsRewatch: true
                                }, { merge: true });
                                const botUsername = "Jbsehunjae_vip_bot";
                                window.location.href = `https://t.me/${botUsername}?start=${token}`;
                                return;
                             }

                             if (isReleased) {
                                if (ep.links && ep.links.length === 1) {
                                  handleOpenEpisodeLink(
                                    ep.links[0].url,
                                    ep.epLabel,
                                    selectedShow,
                                    ep.links[0].platform,
                                    isVipOnly ? 'VIP' : 'Free'
                                  );
                                } else {
                                  setPlatformSelectModal({ep, show: selectedShow});
                                }
                             } else {
                                if (isLongSeries && isVipUnlocked) {
                                   if (selectedShow.vipTelegramLink) {
                                     logLongSeriesWatch(selectedShow, ep.epLabel, 'Telegram', 'VIP Channel');
                                     handleGetTelegramLink(selectedShow.vipTelegramLink);
                                   } else {
                                     showToast("VIP Link not provided yet.");
                                   }
                                } else {
                                   setScheduleAlert({isOpen: true, date: ep.releaseDate, show: selectedShow});
                                }
                             }
                          }} className={`group w-full flex-1 p-3 rounded-2xl border flex flex-col items-center justify-between gap-2.5 overflow-hidden transition-all duration-150 ${
                            showAsAvailable
                              ? 'bg-white border-[#7dd3fc] shadow-[0_4px_0_#bae6fd,0_6px_14px_rgba(2,132,199,0.12)] hover:border-[#0284c7]'
                              : isVipUnlocked
                              ? 'bg-[#fffbeb] border-[#f59e0b] shadow-[0_4px_0_#fde68a,0_6px_14px_rgba(217,119,6,0.12)]'
                              : isCustomVipLabel
                              ? 'bg-[#ecfdf5] border-[#34d399] shadow-[0_4px_0_#a7f3d0,0_6px_14px_rgba(5,150,105,0.12)]'
                              : isVipOnly
                              ? 'bg-[#faf5ff] border-[#c084fc] shadow-[0_4px_0_#e9d5ff,0_6px_14px_rgba(124,58,237,0.12)]'
                              : 'bg-white border-[#cbd5e1] shadow-[0_4px_0_#cbd5e1]'
                          }`}>
                             <span className="font-bold text-sm text-[#0f2942] tracking-wide text-center leading-tight break-words w-full">{ep.epLabel}</span>
                             <div className={`w-full min-h-[44px] px-2.5 py-2 rounded-xl text-[11px] sm:text-xs font-semibold leading-snug text-center transition-all duration-150 ${
                               showAsAvailable
                                 ? 'a5d-btn a5d-blue'
                                 : isVipUnlocked
                                 ? 'a5d-btn a5d-amber'
                                 : isCustomVipLabel
                                 ? 'a5d-btn a5d-green'
                                 : isVipOnly
                                 ? 'a5d-btn a5d-purple'
                                 : 'a5d-btn a5d-slate'
                             }`}>
                                {showAsAvailable ? t.watchBtn : isVipUnlocked ? (lang === 'en' ? 'Watch VIP' : 'VIP ကြည့်ရန်') : (isVipOnly ? (!isLongSeries && epCost > 0 ? `${vipDisplayText} (${epCost} PTS)` : vipDisplayText) : (isLongSeries && Boolean(selectedShow.vipTelegramLink?.trim()) ? t.waitVipBtn : t.waitBtn))}
                             </div>
                          </button>
                          {!isReleased && ep.releaseDate && !isVipOnly && (
                            <div className="w-full rounded-xl bg-[#fffbeb] border border-[#f59e0b] px-2 py-1.5 text-center shadow-[0_2px_0_#fde68a]">
                              <div className="flex items-center justify-center gap-1 text-[10.5px] sm:text-[11px] font-bold text-[#92400e] leading-tight">
                                <Clock className="w-3 h-3 shrink-0 text-[#d97706]" />
                                <span>{lang === 'en' ? 'Release Schedule' : 'ယခုအပိုင်းပြသမည့်အချိန်'}</span>
                              </div>
                              <div className="text-[11.5px] sm:text-xs font-extrabold text-[#b45309] leading-snug mt-0.5 tracking-tight">
                                {ep.releaseDate}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                   })}
                 </div>

                 {/* VIP BANNER SECTION FROM SCREENSHOT */}
                 {selectedShow.seriesType !== 'mini' && !selectedShow.isLite && (
                 <div className="mt-7 pt-5 border-t border-[#cbd5e1]">
                    {selectedShow.totalEpisodes === 0 ? (
                       <div className="p-4 rounded-xl border border-[#b7c9dc] bg-white text-center">
                          <p className="text-[#0369a1] text-sm font-bold flex items-center justify-center gap-2">
                             <Clock className="w-5 h-5"/> {lang === 'en' ? 'Coming Soon...' : 'မကြာမီ လာမည်...'}
                          </p>
                       </div>
                    ) : currentUser?.unlockedShows?.includes(selectedShow.id) ? (
                       <div className="p-4 rounded-xl border border-[#6ee7b7] bg-gradient-to-r from-[#ecfdf5] to-[#d1fae5] flex flex-col sm:flex-row items-center justify-between gap-4">
                          <div>
                            <h4 className="text-[#065f46] font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-[#059669]"/> {t.vipUnlockedTitle}</h4>
                            <p className="text-[#047857] text-xs sm:text-sm mt-1">{t.vipUnlockedDesc}</p>
                          </div>
                          {selectedShow.vipTelegramLink && (
                             <button onClick={() => { logLongSeriesWatch(selectedShow, 'VIP Channel', 'Telegram', 'VIP Re-watch', 0); handleGetTelegramLink(selectedShow.vipTelegramLink || ''); }} disabled={isGeneratingTgLink} className="a5d-btn a5d-teal shrink-0 px-6 py-2.5 text-sm">
                                {isGeneratingTgLink ? ( <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span> Loading...</> ) : ( "Watch on Telegram" )}
                             </button>
                          )}
                       </div>
                    ) : getRequiredPoints(selectedShow) > 0 ? (
                       <div className="p-4 rounded-xl border border-[#f59e0b] bg-gradient-to-r from-[#fffbeb] to-[#fef3c7] flex flex-col sm:flex-row items-center justify-between gap-4">
                          <div>
                             <h4 className="text-[#92400e] font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-[#d97706]"/> {t.vipTitle}</h4>
                             <p className="text-[#78350f] text-xs sm:text-sm mt-1">{t.vipDesc}</p>
                          </div>
                          <button onClick={() => setVipModalShow(selectedShow)} className="a5d-btn a5d-amber shrink-0 px-6 py-2.5 text-sm">
                             {t.joinVip}
                          </button>
                       </div>
                    ) : (
                       <div className="p-4 rounded-xl border border-[#b7c9dc] bg-white text-center">
                          <p className="text-[#047857] text-sm font-semibold">{t.allEpsAvailable}</p>
                       </div>
                    )}
                 </div>
                 )}

              </div>
           </div>
        </div>
      )}

      {/* 3D User Detail Info Modal (Combined Table with Enhanced Filters) */}
      {userDetailModal && (
        <div className="admin-modal-5d fixed inset-0 z-[300] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-5xl max-h-[90vh] flex flex-col relative">
             
             {/* Header */}
             <div className="admin-modal-hdr px-5 py-4 flex justify-between items-center">
               <h2 className="text-lg font-bold text-white flex items-center gap-2"><User className="w-5 h-5 text-[#38bdf8]"/> User Detail: {userDetailModal.username}</h2>
               <div className="flex items-center gap-4">
                 {/* NEW: Edit User Button */}
                 <button onClick={() => {
                    setEditUserForm({...userDetailModal});
                    setEditUserRemark('');
                    setEditUserModal({isOpen: true, mode: 'edit', oldUsername: userDetailModal.username});
                    setUserDetailModal(null); // Detail Box ကို ခဏပိတ်ပြီး Edit Box ကို ဖွင့်ပေးမည်
                 }} className="a5d-btn a5d-blue px-3.5 py-1.5 text-xs">
                    <Edit className="w-4 h-4"/> Edit User
                 </button>
                 
                 <button onClick={() => setUserDetailModal(null)} className="text-slate-300 hover:text-white transition"><X className="w-6 h-6"/></button>
               </div>
             </div>

             {/* Body - Scrollable */}
             <div className="p-5 overflow-y-auto custom-scrollbar flex-1 flex flex-col">
               
               {/* Basic Info Grid (Updated with Last Login) */}
               <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
                  <div className="bg-white p-3.5 rounded-xl border border-[#b7c9dc] shadow-sm">
                    <p className="text-xs text-[#64748b] font-semibold mb-1">Email</p>
                    <p className="text-sm font-semibold text-[#0f2942] truncate">{userDetailModal.email}</p>
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-[#b7c9dc] shadow-sm">
                    <p className="text-xs text-[#64748b] font-semibold mb-1">Password</p>
                    <p className="text-sm font-semibold text-[#b91c1c] font-mono">{userDetailModal.password}</p>
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-[#b7c9dc] shadow-sm">
                    <p className="text-xs text-[#64748b] font-semibold mb-1">Registration Date</p>
                    <p className="text-xs font-semibold text-[#1e293b]">{formatDateTime(userDetailModal.createdAt || '') || 'N/A'}</p>
                  </div>
                  <div className="bg-white p-3.5 rounded-xl border border-[#b7c9dc] shadow-sm">
                    <p className="text-xs text-[#64748b] font-semibold mb-1">Last Login Date/Time</p>
                    <p className="text-xs font-semibold text-[#047857]">{formatDateTime(userDetailModal.lastLoginAt || '') || 'N/A'}</p>
                  </div>
                  <div className="bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] p-3.5 rounded-xl border border-[#f59e0b] shadow-sm">
                    <p className="text-xs text-[#92400e] font-semibold mb-1">Total Balance</p>
                    <p className="text-lg font-bold text-[#b45309]">{userDetailModal.points} PTS</p>
                  </div>
               </div>

               {/* Combined Table Section */}
               <div className="admin-5d-card flex flex-col flex-1">
                  {/* Table Filters */}
                  <div className="p-4 border-b border-[#d5e1ee] flex flex-col sm:flex-row gap-3 items-start sm:items-center bg-[#edf4fb] rounded-t-xl">
                     <h3 className="text-sm font-bold text-[#0f3d56] flex items-center gap-2 w-full sm:w-auto"><ListVideo className="w-4 h-4 text-[#0284c7]"/> Transactions History</h3>
                     <div className="flex-1 w-full flex flex-wrap gap-2 justify-end items-center">
                       
                       {/* TYPE DROPDOWN FILTER */}
                       <div className="relative flex items-center bg-white border border-[#97afc8] rounded-lg px-2">
                         <Filter className="w-4 h-4 text-[#64748b]" />
                         <select value={userDetailTypeFilter} onChange={e => {setUserDetailTypeFilter(e.target.value); setUserDetailHistoryPage(1);}} className="bg-transparent pl-2 pr-4 py-2 text-xs text-[#132236] focus:outline-none cursor-pointer">
                            <option value="All">All Types</option>
                            <option value="Deposit">Deposit (Cash In)</option>
                            <option value="Buy VIP">Buy VIP</option>
                            <option value="Admin Adjustment">Admin Adjustment</option>
                         </select>
                       </div>

                       <div className="relative flex-1 min-w-[200px]">
                         <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                         <input type="text" placeholder="Search by Method, Txn ID, Remark..." value={userDetailSearch} onChange={e => {setUserDetailSearch(e.target.value); setUserDetailHistoryPage(1);}} className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs" />
                       </div>
                       <div className="flex flex-wrap items-center gap-2">
                         <input type="date" value={userDetailDateFrom} onChange={e => {setUserDetailDateFrom(e.target.value); setUserDetailHistoryPage(1);}} className="admin-5d-input px-3 py-2 text-xs" />
                         <span className="text-[#486581] text-xs font-semibold">To</span>
                         <input type="date" value={userDetailDateTo} onChange={e => {setUserDetailDateTo(e.target.value); setUserDetailHistoryPage(1);}} className="admin-5d-input px-3 py-2 text-xs" />
                         
                         {/* Bulk Delete Button for User History */}
                         {(userDetailDateFrom && userDetailDateTo && combinedHistory.length > 0) && (
                            <button onClick={() => {
                               setConfirmModal({
                                 message: `ရက်စွဲရွေးချယ်ထားသော မှတ်တမ်းပေါင်း (${combinedHistory.length}) ခု ကို ဖျက်ပစ်မည်မှာ သေချာပါသလား?`,
                                 onConfirm: async () => {
                                    const depositIdsToDelete = combinedHistory.filter(h => h.type === 'Deposit').map(h => h.id);
                                    const otherIdsToDelete = combinedHistory.filter(h => h.type !== 'Deposit').map(h => h.id);

                                    isSyncing.current = true; // Auto-sync ခဏပိတ်ထားမည်
                                    try {
                                        // ၁။ ငွေသွင်းမှတ်တမ်းများ (Deposit) ကို PointRequests Collection မှ တိုက်ရိုက်ဖျက်ရန်
                                        if (depositIdsToDelete.length > 0) {
                                           await Promise.all(depositIdsToDelete.map(id => deleteDoc(doc(db, "PointRequests", id))));
                                           const updatedReqs = pointRequests.filter(pr => !depositIdsToDelete.includes(pr.id));
                                           setPointRequests(updatedReqs);
                                        }

                                        // ၂။ ဇာတ်ကားဝယ်ယူမှုနှင့် အခြားမှတ်တမ်းများ ဖျက်ရန်
                                        if (otherIdsToDelete.length > 0 && userDetailModal) {
                                           const updatedUserHistory = (userDetailModal.pointHistory || []).filter(ph => !otherIdsToDelete.includes(ph.id));
                                           const updatedUser = { ...userDetailModal, pointHistory: updatedUserHistory };
                                           setUserDetailModal(updatedUser);
                                           setUsers(users.map(u => u.username === updatedUser.username ? updatedUser : u));
                                           await setDoc(doc(db, "Users", updatedUser.username), updatedUser);
                                        }

                                        setUserDetailDateFrom('');
                                        setUserDetailDateTo('');
                                        showToast(`မှတ်တမ်း (${combinedHistory.length}) ခု ဖျက်သိမ်းပြီးပါပြီ`);
                                    } catch (error) {
                                        console.error("Delete Error:", error);
                                        showToast("ဖျက်သိမ်းရာတွင် အမှားအယွင်းဖြစ်သွားပါသည်။");
                                    } finally {
                                        isSyncing.current = false;
                                    }
                                 }
                               });
                            }} className="a5d-btn a5d-red px-3 py-2 text-xs sm:ml-2">
                               <Trash2 className="w-3 h-3"/> Delete {combinedHistory.length}
                            </button>
                         )}
                       </div>
                     </div>
                  </div>
                  {/* Table */}
                  <div className="overflow-x-auto">
                    <table className="a5d-table text-left text-xs">
                       <thead>
                          <tr>
                             <th className="px-4 py-3">Date/Time</th>
                             <th className="px-4 py-3">Type</th>
                             <th className="px-4 py-3">Method</th>
                             <th className="px-4 py-3">Txn ID</th>
                             <th className="px-4 py-3 text-right">Amount</th>
                             <th className="px-4 py-3 text-right">Balance</th>
                             <th className="px-4 py-3 text-center">Status</th>
                             <th className="px-4 py-3">Remark</th>
                          </tr>
                       </thead>
                       <tbody>
                         {paginatedUserHistory.length === 0 ? (
                           <tr><td colSpan={8} className="text-center py-8 text-[#64748b]">No records found.</td></tr>
                         ) : paginatedUserHistory.map((h, i) => (
                           <tr key={i}>
                             <td className="px-4 py-3 whitespace-nowrap text-[#334155]">{formatDateTime(h.date)}</td>
                             <td className="px-4 py-3 font-semibold">
                               <span className={`px-2.5 py-0.5 rounded-full text-[11px] border ${h.type === 'Deposit' ? 'bg-[#dcfce7] text-[#15803d] border-[#86efac]' : h.type === 'Buy VIP' ? 'bg-[#fef3c7] text-[#92400e] border-[#fcd34d]' : 'bg-[#f3e8ff] text-[#6d28d9] border-[#d8b4fe]'}`}>
                                  {h.type}
                               </span>
                             </td>
                             <td className="px-4 py-3 text-[#0284c7] font-semibold">{h.paymentType}</td>
                             <td className="px-4 py-3 font-mono text-[#475569]">{h.txnId}</td>
                             <td className={`px-4 py-3 text-right font-semibold ${h.amount > 0 ? 'text-[#047857]' : 'text-[#b91c1c]'}`}>{h.amount > 0 ? '+' : ''}{h.amount}</td>
                             <td className="px-4 py-3 text-right font-bold text-[#92400e]">{h.remainingBalance !== undefined ? h.remainingBalance : '-'}</td>
                             <td className="px-4 py-3 text-center">
                               <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${h.status === 'approved' ? 'bg-[#dcfce7] text-[#15803d] border-[#86efac]' : h.status === 'rejected' ? 'bg-[#fee2e2] text-[#b91c1c] border-[#fca5a5]' : 'bg-[#fef3c7] text-[#b45309] border-[#fde68a]'}`}>{h.status}</span>
                             </td>
                             <td className="px-4 py-3 min-w-[250px] whitespace-pre-wrap break-words leading-relaxed" title={h.remark || '-'}>{h.remark || '-'}</td>
                           </tr>
                         ))}
                       </tbody>
                    </table>
                  </div>
                  {/* Pagination */}
                  <div className="p-4 border-t border-[#d5e1ee]">
                     {combinedHistory.length > 0 && renderPagination(userDetailHistoryPage, setUserDetailHistoryPage, userDetailHistoryPerPage, setUserDetailHistoryPerPage, combinedHistory.length)}
                  </div>
               </div>
             </div>
          </div>
        </div>
      )}

      {/* Point / Payment Modal (3D Gradient Style) */}
      {pointModalOpen && (
        <div className="admin-modal-5d fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-lg p-0 relative flex flex-col max-h-[90vh]">
             <div className="admin-modal-hdr px-5 py-4 flex justify-between items-center">
               <div className="flex items-center gap-3">
                 {payStep !== 'menu' && (
                   <button onClick={() => setPayStep(payStep === 'form' ? 'providers' : 'menu')} className="p-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-[#7dd3fc] hover:text-white transition">
                     <ChevronLeft className="w-5 h-5"/>
                   </button>
                 )}
                 <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                   <Coins className="w-5 h-5 text-[#fcd34d]" />
                   {payStep === 'menu' ? 'Points Center' : payStep === 'providers' ? t.paySelectMethod : payStep === 'form' ? t.payMenuDeposit : t.payMenuHistory}
                 </h3>
               </div>
               <button onClick={() => {setPointModalOpen(false); setPayStep('menu');}} className="text-slate-300 hover:text-white transition"><X className="w-6 h-6"/></button>
             </div>

             {/* Body */}
             <div className="p-5 overflow-y-auto custom-scrollbar flex-1">
               
               {payStep === 'menu' && (
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                   <button onClick={() => setPayStep('providers')} className="bg-gradient-to-b from-[#fffbeb] to-[#fef3c7] border border-[#f59e0b] p-6 rounded-xl flex flex-col items-center justify-center gap-3 shadow-[0_3px_0_#d97706] hover:brightness-95 transition group">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-b from-[#f59e0b] to-[#b45309] flex items-center justify-center shadow">
                        <CreditCard className="w-6 h-6 text-white" />
                      </div>
                      <span className="font-bold text-[#78350f]">{t.payMenuDeposit}</span>
                   </button>
                   <button onClick={() => { setPayStep('history'); fetchMyPointHistory(); }} className="bg-gradient-to-b from-[#f0f9ff] to-[#dbeafe] border border-[#38bdf8] p-6 rounded-xl flex flex-col items-center justify-center gap-3 shadow-[0_3px_0_#0284c7] hover:brightness-95 transition group">
                      <div className="w-12 h-12 rounded-full bg-gradient-to-b from-[#38bdf8] to-[#0369a1] flex items-center justify-center shadow">
                        <Clock className="w-6 h-6 text-white" />
                      </div>
                      <span className="font-bold text-[#0c4a6e]">{t.payMenuHistory}</span>
                   </button>
                 </div>
               )}

               {payStep === 'providers' && (
                 <div className="space-y-6">
                   {paymentProviders.banks.length > 0 && (
                     <div>
                       <p className="text-xs text-[#334e68] font-bold mb-3 uppercase tracking-wider">{t.payBank}</p>
                       <div className="grid grid-cols-2 gap-3">
                         {paymentProviders.banks.map(p => (
                           <button key={p.id} onClick={() => {setSelectedProvider(p); setPayStep('form');}} className="bg-white border border-[#b7c9dc] hover:border-[#0284c7] p-4 rounded-xl flex flex-col items-center gap-2 shadow-sm transition">
                             {p.logo ? <img src={p.logo} alt={p.name} className="w-10 h-10 object-contain rounded-full bg-white p-1" /> : <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm ${p.color}`}>{p.name[0]}</div>}
                             <span className="text-xs font-bold text-[#0f2942]">{p.name}</span>
                           </button>
                         ))}
                       </div>
                     </div>
                   )}
                   {paymentProviders.ewallets.length > 0 && (
                     <div>
                       <p className="text-xs text-[#334e68] font-bold mb-3 uppercase tracking-wider">{t.payEwallet}</p>
                       <div className="grid grid-cols-2 gap-3">
                         {paymentProviders.ewallets.map(p => (
                           <button key={p.id} onClick={() => {setSelectedProvider(p); setPayStep('form');}} className="bg-white border border-[#b7c9dc] hover:border-[#0284c7] p-4 rounded-xl flex flex-col items-center gap-2 shadow-sm transition">
                             {p.logo ? <img src={p.logo} alt={p.name} className="w-10 h-10 object-contain rounded-full bg-white p-1" /> : <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm ${p.color}`}>{p.name[0]}</div>}
                             <span className="text-xs font-bold text-[#0f2942]">{p.name}</span>
                           </button>
                         ))}
                       </div>
                     </div>
                   )}
                 </div>
               )}

               {payStep === 'form' && selectedProvider && (
                 <div className="space-y-5">
                    {/* Warning Note */}
                    <div className="bg-[#fef2f2] border border-[#fca5a5] p-3.5 rounded-xl flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-[#dc2626] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-[#991b1b] leading-relaxed">{lang === 'en' ? siteConfig.paymentWarningEn : siteConfig.paymentWarningMm}</p>
                      </div>
                    </div>

                    <div className="bg-white border border-[#b7c9dc] p-4 rounded-xl flex flex-col items-center text-center shadow-sm">
                      {selectedProvider.logo ? <img src={selectedProvider.logo} alt={selectedProvider.name} className="w-12 h-12 object-contain rounded-full bg-white p-1 mb-2 border border-[#cbd5e1]" /> : <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg mb-2 ${selectedProvider.color}`}>{selectedProvider.name[0]}</div>}
                      <h4 className="text-[#0f2942] font-bold mb-1">{selectedProvider.name}</h4>
                      {selectedProvider.accountNo && (
                        <div className="flex items-center gap-2 bg-[#f4f8fc] px-3 py-1.5 rounded-lg border border-[#c5d6e8] mt-2">
                          <span className="text-xs text-[#486581]">{t.payAccountNo}:</span>
                          <span className="font-mono text-[#0f2942] font-bold text-sm">{selectedProvider.accountNo}</span>
                          <button onClick={() => handleCopy(selectedProvider.accountNo)} className="text-[#0284c7] hover:text-[#0369a1] ml-1"><Copy className="w-4 h-4"/></button>
                        </div>
                      )}
                      {selectedProvider.qrImage && (
                        <div className="mt-4 flex flex-col items-center">
                          <div className="bg-white p-2 rounded-xl border-2 border-[#7dd3fc] shadow-md">
                             <img src={selectedProvider.qrImage} alt="QR Code" className="w-40 h-40 object-cover rounded-lg" />
                          </div>
                          <button onClick={() => handleDownloadQR(selectedProvider.qrImage, selectedProvider.name)} className="a5d-btn a5d-blue mt-3 text-xs px-4 py-2">
                            <Download className="w-4 h-4"/> {t.downloadQR}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="bg-white p-4 rounded-xl border border-[#b7c9dc] space-y-4 shadow-sm">
                       <p className="text-xs text-[#334e68] bg-[#f4f8fc] p-3 rounded-lg border border-[#d5e1ee] whitespace-pre-wrap leading-relaxed">{lang === 'en' ? siteConfig.depositGuideEn : siteConfig.depositGuideMm}</p>
                       <form onSubmit={handlePointSubmit} className="space-y-4 pt-1">
                          <div>
                            <label className="block text-xs font-semibold text-[#1e354d] mb-1">{t.payTxnId} နံပါတ်အကုန်ရိုက်ထည့်ပေးပါ</label>
                            <input type="text" required placeholder="e.g. 123456789" value={idCodeInput} onChange={e => setIdCodeInput(e.target.value)} className="admin-5d-input w-full p-2.5 text-sm" />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#1e354d] mb-1">Amount</label>
                            <input type="number" min="1" required placeholder="e.g. 1000" value={amountInput} onChange={e => setAmountInput(e.target.value)} className="admin-5d-input w-full p-2.5 text-sm" />
                          </div>
                          <button type="submit" disabled={isSubmittingPoint} className="a5d-btn a5d-teal w-full py-2.5 text-sm">{isSubmittingPoint ? 'Submitting...' : t.paySubmitBtn}</button>
                       </form>
                    </div>
                 </div>
               )}

               {payStep === 'history' && (
                 <div className="space-y-3">
                   {loadingMyHistory && pointRequests.filter(r => r.username === currentUser?.username).length === 0 ? (
                     <div className="flex items-center justify-center gap-2 py-8 text-[#0284c7] text-xs font-semibold">
                       <RefreshCw className="w-4 h-4 animate-spin" /> Loading history...
                     </div>
                   ) : pointRequests.filter(r => r.username === currentUser?.username).length === 0 ? (
                     <p className="text-[#64748b] text-sm text-center py-6 bg-white rounded-xl border border-[#d5e1ee]">No transaction history.</p>
                   ) : pointRequests.filter(r => r.username === currentUser?.username).map(req => (
                     <div key={req.id} className="bg-white border border-[#c5d6e8] p-4 rounded-xl flex justify-between items-center gap-4 shadow-sm">
                       <div>
                         <p className="text-xs text-[#0369a1] font-semibold mb-1">{req.provider}</p>
                         <p className="text-sm font-semibold text-[#0f2942] mb-0.5">ID: <span className="font-mono text-[#334155] bg-[#f1f5f9] border border-[#cbd5e1] px-2 py-0.5 rounded text-xs">{req.idCode}</span></p>
                         {(req.amount || req.requestedAmount) && <p className="text-xs text-[#334155] font-semibold my-1">Amount: {req.status === 'approved' ? (req.amount ?? req.requestedAmount) : (req.requestedAmount ?? req.amount)} PTS</p>}
                         {req.remark && <p className={`text-[11px] italic mb-1 ${req.status === 'approved' ? 'text-[#0f766e]' : 'text-[#991b1b]'}`}>{req.status === 'approved' ? (lang === 'en' ? 'Admin Note: ' : 'Admin မှတ်ချက်: ') : t.remarkLabel}{req.remark}</p>}
                         <p className="text-[11px] text-[#64748b]">{formatDateTime(req.date)}</p>
                       </div>
                       <div className="shrink-0 text-right">
                         {req.status === 'pending' && <span className="text-[11px] bg-[#fef3c7] text-[#b45309] px-3 py-1 rounded-full font-semibold border border-[#fde68a]">{t.statusPending}</span>}
                         {req.status === 'approved' && <div className="flex flex-col items-end gap-1"><span className="text-[11px] bg-[#dcfce7] text-[#15803d] px-3 py-1 rounded-full font-semibold border border-[#86efac]">{t.statusSuccess}</span><span className="text-xs font-bold text-[#047857]">+{req.amount ?? req.requestedAmount}</span></div>}
                         {req.status === 'rejected' && <span className="text-[11px] bg-[#fee2e2] text-[#b91c1c] px-3 py-1 rounded-full font-semibold border border-[#fca5a5]">{t.statusRejected}</span>}
                       </div>
                     </div>
                   ))}
                 </div>
               )}
               
             </div>
          </div>
        </div>
      )}

      {/* 3D Edit/Create User Modal (Admin Panel) */}
      {editUserModal.isOpen && (
        <div className="admin-modal-5d fixed inset-0 z-[310] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-md relative">
             <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between">
               <h3 className="text-base font-bold text-white flex items-center gap-2"><UserPlus className="w-5 h-5 text-[#38bdf8]"/> {editUserModal.mode === 'create' ? t.createUserTitle : t.editUserTitle}</h3>
               <button onClick={() => {setEditUserModal({isOpen: false, mode: 'create'}); setShowAuthPassword(false); setEditUserRemark('');}} className="text-slate-300 hover:text-white"><X className="w-5 h-5"/></button>
             </div>
             <div className="p-5 space-y-4 bg-white">
                {editUserModal.mode === 'edit' && (
                  <div>
                    <label className="block text-xs font-bold text-[#92400e] mb-1">{lang === 'en' ? 'Remark / Action Detail (Required)' : 'အက်ဒမင် မှတ်ချက် (User သို့ အသိပေးမည်) *မဖြစ်မနေထည့်ပါ'}</label>
                    <input type="text" placeholder="..." required value={editUserRemark} onChange={e => setEditUserRemark(e.target.value)} className="admin-5d-input w-full p-2.5 text-sm bg-[#fffbeb] border-[#f59e0b]" />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-[#334e68] mb-1">Username</label>
                  <input type="text" value={editUserForm.username} onChange={e => setEditUserForm({...editUserForm, username: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334e68] mb-1">Email</label>
                  <input type="email" value={editUserForm.email} onChange={e => setEditUserForm({...editUserForm, email: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334e68] mb-1">{t.password}</label>
                  <div className="relative w-full">
                     <input type={showAuthPassword ? "text" : "password"} value={editUserForm.password || ''} onChange={e => setEditUserForm({...editUserForm, password: e.target.value})} className="admin-5d-input w-full p-2.5 pr-10 text-sm" />
                     <button type="button" onClick={() => setShowAuthPassword(!showAuthPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f2942]">
                        {showAuthPassword ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                     </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#64748b] mb-1">Current Points</label>
                    <input type="number" disabled value={editUserForm.points} className="admin-5d-input w-full p-2.5 text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#b45309] mb-1">Edit Points (+ / -)</label>
                    <input type="number" placeholder="e.g. 200 or -50" value={editUserForm.pointAdjustment ?? ''} onChange={e => setEditUserForm({...editUserForm, pointAdjustment: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm font-semibold border-[#f59e0b] bg-[#fffbeb]" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-[#334e68] mb-1">{t.role}</label>
                    <select value={editUserForm.role} onChange={e => setEditUserForm({...editUserForm, role: e.target.value as 'admin'|'user'})} className="admin-5d-input w-full p-2.5 text-sm">
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                </div>
             </div>
             <div className="flex gap-3 px-5 py-3.5 bg-[#eef4fa] border-t border-[#cddbe8]">
               <button onClick={() => {setEditUserModal({isOpen: false, mode: 'create'}); setShowAuthPassword(false); setEditUserRemark('');}} className="a5d-btn a5d-slate px-5 py-2.5 text-sm">{t.cancelBtn}</button>
               <button onClick={handleAdminSaveUser} className="a5d-btn a5d-teal flex-1 py-2.5 text-sm">💾 Save</button>
             </div>
          </div>
        </div>
      )}

      {/* Platform Select 3D Modal */}
      {platformSelectModal && (
        <div className="admin-modal-5d fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-md">
          <div className="admin-modal-shell w-full max-w-sm relative text-center">
            <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2"><MonitorPlay className="w-5 h-5 text-[#38bdf8]"/> {t.choosePlatform}</h3>
              <button onClick={() => setPlatformSelectModal(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 bg-white">
              <p className="text-sm font-bold text-[#0369a1] bg-[#e0f2fe] border border-[#bae6fd] inline-block px-3 py-1 rounded-full mb-4">{platformSelectModal.ep.epLabel}</p>
              <div className="space-y-2.5">
                 {platformSelectModal.ep.links.map((lnk, idx) => (
                    <button key={idx} onClick={() => {
                        const epLabel = platformSelectModal.ep.epLabel;
                        const showObj = platformSelectModal.show;
                        const epIsVip = Boolean(platformSelectModal.ep.isVipOnly);
                        setPlatformSelectModal(null);
                        handleOpenEpisodeLink(lnk.url, epLabel, showObj, lnk.platform, epIsVip ? 'VIP' : 'Free');
                    }} className="a5d-btn a5d-blue w-full py-2.5 text-sm">
                       {lnk.platform === 'Facebook' ? <Globe className="w-4 h-4 text-white" /> : lnk.platform === 'Telegram' ? <Send className="w-4 h-4 text-white" /> : lnk.platform === 'Viber' ? <MessageCircle className="w-4 h-4 text-white"/> : <Play className="w-4 h-4 text-white" />}
                       {t.watchOn} {lnk.platform}
                    </button>
                 ))}
              </div>
            </div>
          </div>
        </div>
      )}

	{/* Free Private Channel 2-Step Modal (0 Firebase Read/Write) */}
      {freePrivateModal && (
        <div className="admin-modal-5d fixed inset-0 z-[210] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-md">
          <div className="admin-modal-shell w-full max-w-sm relative text-center">
            <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2"><Send className="w-5 h-5 text-[#38bdf8]"/> {freePrivateModal.epLabel}</h3>
              <button onClick={() => setFreePrivateModal(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 bg-white">
              <p className="text-xs font-bold text-[#0369a1] bg-[#e0f2fe] border border-[#bae6fd] inline-block px-3 py-1 rounded-full mb-3">{freePrivateModal.channelName}</p>
              <p className="text-xs text-[#334155] bg-[#f4f8fc] border border-[#c5d6e8] rounded-xl p-3.5 mb-5 leading-relaxed">
                {lang === 'en'
                  ? 'If you have not joined this channel yet, tap Step 1 to join first. Once joined, tap Step 2 to jump directly to the episode.'
                  : 'Channel မဝင်ရသေးပါက အဆင့် (၁) ကို အရင်နှိပ်၍ Join ပါ။ Join ပြီးပါက (သို့) ဝင်ပြီးသားဖြစ်ပါက အဆင့် (၂) ကိုနှိပ်၍ ဇာတ်ကားတင်ထားသည့်နေရာသို့ တိုက်ရိုက်သွားနိုင်ပါသည်။'}
              </p>
              <div className="space-y-3">
                <button
                  onClick={() => window.open(freePrivateModal.inviteUrl, '_blank')}
                  className="a5d-btn a5d-blue w-full py-2.5 text-sm"
                >
                  <Send className="w-4 h-4" />
                  {lang === 'en' ? '1. Join Free Channel First' : '၁။ Free Channel အရင်ဝင်ရန် (Join)'}
                </button>
                <button
                  onClick={() => {
                    window.open(freePrivateModal.postUrl, '_blank');
                    setFreePrivateModal(null);
                  }}
                  className="a5d-btn a5d-teal w-full py-2.5 text-sm"
                >
                  <Play className="w-4 h-4 fill-white" />
                  {lang === 'en' ? '2. Go to Episode Post' : '၂။ ဇာတ်ကားတင်ထားသည့်နေရာသို့ သွားမည်'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reusable 5D Alert Modal */}
      {alertModal && (
        <div className="admin-modal-5d fixed inset-0 z-[350] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-sm">
            <div className="admin-modal-hdr px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2"><Info className="w-5 h-5 text-[#38bdf8]"/> Notice</h3>
              <button onClick={() => setAlertModal(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-5 bg-white">
              <p className="text-center text-[#0f2942] font-semibold text-sm leading-relaxed">{alertModal.message}</p>
            </div>
            <div className="px-5 py-3 bg-[#eef4fa] border-t border-[#cddbe8] flex justify-end">
              <button onClick={() => { if (alertModal.onAction) { alertModal.onAction(); } else { setAlertModal(null); } }} className="a5d-btn a5d-blue w-full py-2.5 text-sm">
                {alertModal.actionText || 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reusable 5D Confirm Modal */}
      {confirmModal && (
        <div className="admin-modal-5d fixed inset-0 z-[350] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-sm">
            <div className="admin-modal-hdr px-5 py-3.5 flex items-center justify-between" style={{ borderBottomColor: '#dc2626' }}>
              <h3 className="text-base font-bold text-white flex items-center gap-2"><HelpCircle className="w-5 h-5 text-[#fca5a5]"/> {t.confirmDelTitle}</h3>
              <button onClick={() => setConfirmModal(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-5 bg-white">
              <p className="text-center text-[#0f2942] font-semibold text-sm leading-relaxed">{confirmModal.message || t.confirmDelTitle}</p>
            </div>
            <div className="px-5 py-3 bg-[#eef4fa] border-t border-[#cddbe8] flex gap-3">
              <button onClick={() => setConfirmModal(null)} className="a5d-btn a5d-slate px-5 py-2.5 text-sm">{t.cancelBtn}</button>
              <button onClick={() => { confirmModal.onConfirm(); setConfirmModal(null); }} className="a5d-btn a5d-red flex-1 py-2.5 text-sm">Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* 5D Admin Point Request Review / Approve / Reject Modal */}
      {reviewPointModal && (
        <div
          className="admin-modal-5d fixed inset-0 z-[340] flex items-center justify-center p-4 bg-[#0f172a]/72 backdrop-blur-sm"
          onClick={() => { if (!processingReqIds[reviewPointModal.id]) setReviewPointModal(null); }}
        >
          <div className="admin-modal-shell w-full max-w-md animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between border-b-2 border-b-[#f59e0b]">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Coins className="w-5 h-5 text-[#fcd34d]" />
                {lang === 'en' ? 'Review Point Request' : 'ငွေသွင်းတောင်းဆိုမှု စစ်ဆေးရန်'}
              </h3>
              <button
                type="button"
                disabled={!!processingReqIds[reviewPointModal.id]}
                onClick={() => setReviewPointModal(null)}
                className="text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 bg-white space-y-4">
              {/* Summary Detail Card */}
              <div className="bg-[#f4f8fc] border border-[#bfd0e2] border-l-4 border-l-[#0284c7] rounded-xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5d738a] font-semibold">{lang === 'en' ? 'Username:' : 'အကောင့်အမည်:'}</span>
                  <span className="text-sm font-bold text-[#0f766e]">{reviewPointModal.username}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5d738a] font-semibold">{lang === 'en' ? 'Payment Method:' : 'ငွေလွှဲနည်းလမ်း:'}</span>
                  <span className="font-bold text-[#0369a1] bg-[#e0f2fe] border border-[#7dd3fc] px-2.5 py-0.5 rounded-full">{reviewPointModal.provider}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5d738a] font-semibold">{lang === 'en' ? 'Requested Amount:' : 'တောင်းဆိုသော ပမာဏ:'}</span>
                  <span className="font-bold text-[#047857]">{reviewPointModal.requestedAmount ? `${Number(reviewPointModal.requestedAmount).toLocaleString()} PTS` : '-'}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#5d738a] font-semibold">{lang === 'en' ? 'Submitted Time:' : 'တင်သွင်းချိန်:'}</span>
                  <span className="text-[#334155] font-medium">{formatDateTime(reviewPointModal.date)}</span>
                </div>
              </div>

              {/* Editable Txn ID + Copy */}
              <div>
                <label className="block text-xs font-bold text-[#1e354d] mb-1.5">
                  {lang === 'en' ? 'Transaction ID (Editable)' : 'ငွေလွှဲ ID (Txn ID)'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={reviewPointForm.idCode}
                    onChange={e => setReviewPointForm(prev => ({ ...prev, idCode: e.target.value }))}
                    className="admin-5d-input flex-1 p-2.5 text-xs font-mono font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy(reviewPointForm.idCode || reviewPointModal.idCode)}
                    className="a5d-btn a5d-blue px-3 py-2.5 text-xs shrink-0"
                    title="Copy Txn ID"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Editable Amount */}
              <div>
                <label className="block text-xs font-bold text-[#1e354d] mb-1.5">
                  {lang === 'en' ? 'Points to Approve (PTS)' : 'ထည့်ပေးမည့် Point ပမာဏ (PTS)'}
                </label>
                <input
                  type="number"
                  min="1"
                  placeholder="Amount"
                  value={reviewPointForm.amount}
                  onChange={e => setReviewPointForm(prev => ({ ...prev, amount: e.target.value }))}
                  className="admin-5d-input w-full p-2.5 text-sm font-bold text-[#047857]"
                />
              </div>

              {/* Remark (Optional for Approve, Required for Reject) */}
              <div>
                <label className="block text-xs font-bold text-[#1e354d] mb-1">
                  {lang === 'en' ? 'Remark / Reason' : 'မှတ်ချက် / အကြောင်းပြချက် (Remark)'}
                </label>
                <p className="text-[11px] text-[#5d738a] mb-1.5">
                  {lang === 'en'
                    ? 'Optional when Approving • Required when Rejecting (shown to user in notification pop-up).'
                    : 'Approve ပေးလျှင် ရေးလိုကရေးနိုင်သည် (ဗလာထားလည်းရ) • Reject လုပ်လျှင် မဖြစ်မနေရေးရမည်။'}
                </p>
                <textarea
                  rows={2}
                  placeholder={lang === 'en' ? 'Enter note for user or rejection reason...' : 'User ထံပို့မည့် မှတ်ချက် (သို့) ပယ်ဖျက်ရသည့် အကြောင်းရင်း ရေးထည့်ပါ...'}
                  value={reviewPointForm.remark}
                  onChange={e => setReviewPointForm(prev => ({ ...prev, remark: e.target.value }))}
                  className="admin-5d-input w-full p-2.5 text-xs"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#eef4fa] border-t border-[#cddbe8] flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                disabled={!!processingReqIds[reviewPointModal.id]}
                onClick={() => setReviewPointModal(null)}
                className="a5d-btn a5d-slate px-4 py-2 text-xs"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={!!processingReqIds[reviewPointModal.id]}
                onClick={handleRejectPointFromModal}
                className="a5d-btn a5d-red px-4 py-2 text-xs"
              >
                <XCircle className="w-4 h-4" />
                {processingReqIds[reviewPointModal.id] ? '...' : t.rejectBtn}
              </button>
              <button
                type="button"
                disabled={!!processingReqIds[reviewPointModal.id]}
                onClick={handleApprovePointFromModal}
                className="a5d-btn a5d-green px-5 py-2 text-xs"
              >
                <CheckCircle className="w-4 h-4" />
                {processingReqIds[reviewPointModal.id] ? 'Processing...' : t.approveBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5D Personal Deposit Notification Detail Modal (User) */}
      {userNotiDetailModal && (
        <div className="admin-modal-5d fixed inset-0 z-[360] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm" onClick={() => setUserNotiDetailModal(null)}>
          <div className="admin-modal-shell w-full max-w-md animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className={`px-5 py-4 flex items-center justify-between border-b-2 ${
              userNotiDetailModal.type === 'point_approve'
                ? 'bg-gradient-to-b from-[#064e3b] to-[#121d29] border-b-[#10b981]'
                : 'bg-gradient-to-b from-[#450a0a] to-[#121d29] border-b-[#ef4444]'
            }`}>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                {userNotiDetailModal.type === 'point_approve'
                  ? <CheckCircle className="w-5 h-5 text-[#34d399]"/>
                  : <XCircle className="w-5 h-5 text-[#f87171]"/>}
                {userNotiDetailModal.type === 'point_approve'
                  ? (lang === 'en' ? 'Deposit Approved' : 'ငွေသွင်းခြင်း အောင်မြင်ပါသည်')
                  : (lang === 'en' ? 'Deposit Rejected' : 'ငွေသွင်းမှု ပယ်ဖျက်ခံရပါသည်')}
              </h3>
              <button onClick={() => setUserNotiDetailModal(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5"/></button>
            </div>

            <div className="p-5 bg-white space-y-3.5 text-sm">
              <div className={`p-3.5 rounded-xl border ${
                userNotiDetailModal.type === 'point_approve'
                  ? 'bg-[#ecfdf5] border-[#6ee7b7] text-[#065f46]'
                  : 'bg-[#fef2f2] border-[#fca5a5] text-[#991b1b]'
              }`}>
                <p className="font-bold text-sm">{userNotiDetailModal.title}</p>
                <p className="text-xs mt-1 leading-relaxed">{userNotiDetailModal.message}</p>
              </div>

              <div className="bg-[#f4f8fc] border border-[#c5d6e8] rounded-xl p-3.5 space-y-2 text-xs">
                {userNotiDetailModal.provider && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#5d738a] font-semibold">{lang === 'en' ? 'Payment Method:' : 'ငွေလွှဲနည်းလမ်း:'}</span>
                    <span className="font-bold text-[#0f2942]">{userNotiDetailModal.provider}</span>
                  </div>
                )}
                {userNotiDetailModal.idCode && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#5d738a] font-semibold">{t.payTxnId}:</span>
                    <span className="font-mono font-bold text-[#0369a1]">{userNotiDetailModal.idCode}</span>
                  </div>
                )}
                {userNotiDetailModal.type === 'point_approve' && userNotiDetailModal.amount !== undefined && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#5d738a] font-semibold">{lang === 'en' ? 'Points Added:' : 'ထည့်ပေးသော Point:'}</span>
                    <span className="font-bold text-[#047857]">+{Number(userNotiDetailModal.amount).toLocaleString()} PTS</span>
                  </div>
                )}
                {userNotiDetailModal.type === 'point_approve' && userNotiDetailModal.remainingBalance !== undefined && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#5d738a] font-semibold">{t.balance}</span>
                    <span className="font-bold text-[#b45309]">{Number(userNotiDetailModal.remainingBalance).toLocaleString()} PTS</span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[#5d738a] font-semibold">{lang === 'en' ? 'Date & Time:' : 'ရက်စွဲနှင့် အချိန်:'}</span>
                  <span className="text-[#334155] font-medium">{formatDateTime(userNotiDetailModal.date)}</span>
                </div>
              </div>

              {userNotiDetailModal.type === 'point_reject' && (
                <div className="bg-[#fef2f2] border border-[#fca5a5] border-l-4 border-l-[#dc2626] rounded-xl p-3.5">
                  <p className="text-xs font-bold text-[#991b1b] mb-1">
                    {lang === 'en' ? '⚠️ Rejection Reason from Admin:' : '⚠️ Admin ပယ်ဖျက်ရသည့် အကြောင်းရင်း:'}
                  </p>
                  <p className="text-sm font-semibold text-[#7f1d1d] whitespace-pre-wrap leading-relaxed">
                    {userNotiDetailModal.remark || (lang === 'en' ? 'No reason specified.' : 'အကြောင်းပြချက် မရေးထားပါ။')}
                  </p>
                </div>
              )}

              {userNotiDetailModal.type === 'point_approve' && userNotiDetailModal.remark && (
                <div className="bg-[#f0fdfa] border border-[#5eead4] border-l-4 border-l-[#0d9488] rounded-xl p-3.5">
                  <p className="text-xs font-bold text-[#115e59] mb-1">
                    {lang === 'en' ? '💬 Admin Note:' : '💬 Admin မှတ်ချက်:'}
                  </p>
                  <p className="text-sm font-medium text-[#0f3d56] whitespace-pre-wrap leading-relaxed">
                    {userNotiDetailModal.remark}
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3 bg-[#eef4fa] border-t border-[#cddbe8] flex justify-end gap-2.5">
              <button
                onClick={() => {
                  handleConfirmReadUserNoti();
                  setPayStep('history');
                  setPointModalOpen(true);
                  fetchMyPointHistory(true);
                }}
                className="a5d-btn a5d-blue px-4 py-2 text-xs"
              >
                {t.payMenuHistory}
              </button>
              <button onClick={handleConfirmReadUserNoti} className="a5d-btn a5d-slate px-5 py-2 text-xs">
                {lang === 'en' ? 'Read' : 'ဖတ်ပြီး'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reusable 5D Prompt Modal */}
      {promptModal && (
        <div className="admin-modal-5d fixed inset-0 z-[350] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-sm">
            <div className="admin-modal-hdr px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">{promptModal.title}</h3>
              <button onClick={() => {setPromptModal(null); setPromptInputValue('');}} className="text-slate-300 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-5 bg-white">
              <input
                type="text" autoFocus placeholder={promptModal.placeholder}
                value={promptInputValue} onChange={e => setPromptInputValue(e.target.value)}
                className="admin-5d-input w-full p-3 text-sm"
              />
            </div>
            <div className="px-5 py-3 bg-[#eef4fa] border-t border-[#cddbe8] flex gap-3">
              <button onClick={() => {setPromptModal(null); setPromptInputValue('');}} className="a5d-btn a5d-slate px-5 py-2.5 text-sm">{t.cancelBtn}</button>
              <button onClick={() => {
                if(promptInputValue.trim() !== '') {
                  promptModal.onSubmit(promptInputValue); setPromptModal(null); setPromptInputValue('');
                } else { setAlertModal({ message: "Input cannot be empty!" }); }
              }} className="a5d-btn a5d-teal flex-1 py-2.5 text-sm">Submit</button>
            </div>
          </div>
        </div>
      )}

      {/* 3D Password Change Modal (With Eye Icon) */}
      {changePwdModalOpen && (
        <div className="admin-modal-5d fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-sm relative">
             <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between">
               <h3 className="text-base font-bold text-white flex items-center gap-2"><Key className="w-5 h-5 text-[#fcd34d]" /> {t.changePwd}</h3>
               <button onClick={() => {setChangePwdModalOpen(false); setPwdForm({old:'', new:'', confirm:''}); setShowPwdOld(false); setShowPwdNew(false); setShowPwdConfirm(false);}} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
             </div>
             <form onSubmit={handlePasswordUpdate} className="p-5 bg-white space-y-4">
               <div>
                  <label className="block text-xs font-semibold text-[#334e68] mb-1">{t.oldPwd}</label>
                  <div className="relative w-full">
                     <input type={showPwdOld ? "text" : "password"} required value={pwdForm.old} onChange={e => setPwdForm({...pwdForm, old: e.target.value})} className="admin-5d-input w-full p-2.5 pr-10 text-sm" />
                     <button type="button" onClick={() => setShowPwdOld(!showPwdOld)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f2942]">{showPwdOld ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}</button>
                  </div>
               </div>
               <div>
                  <label className="block text-xs font-semibold text-[#334e68] mb-1">{t.newPwd}</label>
                  <div className="relative w-full">
                     <input type={showPwdNew ? "text" : "password"} required value={pwdForm.new} onChange={e => setPwdForm({...pwdForm, new: e.target.value})} className="admin-5d-input w-full p-2.5 pr-10 text-sm" />
                     <button type="button" onClick={() => setShowPwdNew(!showPwdNew)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f2942]">{showPwdNew ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}</button>
                  </div>
               </div>
               <div>
                  <label className="block text-xs font-semibold text-[#334e68] mb-1">{t.confirmPwd}</label>
                  <div className="relative w-full">
                     <input type={showPwdConfirm ? "text" : "password"} required value={pwdForm.confirm} onChange={e => setPwdForm({...pwdForm, confirm: e.target.value})} className="admin-5d-input w-full p-2.5 pr-10 text-sm" />
                     <button type="button" onClick={() => setShowPwdConfirm(!showPwdConfirm)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f2942]">{showPwdConfirm ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}</button>
                  </div>
               </div>
               <button type="submit" className="a5d-btn a5d-teal w-full py-2.5 text-sm">Submit</button>
             </form>
          </div>
        </div>
      )}

      {/* Auth Modal (With Eye Icon and Remember Me) */}
      {authModalOpen && (
        <div className="admin-modal-5d fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-sm relative">
            <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white tracking-wide flex items-center gap-2">
                <User className="w-5 h-5 text-[#38bdf8]"/>
                {authMode === 'login' ? t.loginBtn : authMode === 'register' ? t.signUpBtn : t.getpwd}
              </h3>
              <button onClick={() => {setAuthModalOpen(false); setShowAuthPassword(false);}} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 bg-white">
              {authError && <div className="bg-[#fef2f2] border border-[#fca5a5] text-[#991b1b] text-xs font-semibold p-2.5 rounded-lg mb-4 text-center">{authError}</div>}
              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <input type="text" required placeholder={authMode === 'login' ? t.email : "Username"} value={authForm.username} onChange={e => setAuthForm({...authForm, username: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" />
                {(authMode === 'register' || authMode === 'forgot') && (
                  <input type="email" required placeholder="Email (Gmail)" value={authForm.email} onChange={e => setAuthForm({...authForm, email: e.target.value})} className="admin-5d-input w-full p-2.5 text-sm" />
                )}
                {(authMode === 'login' || authMode === 'register') && (
                  <div className="relative w-full">
                    <input type={showAuthPassword ? "text" : "password"} maxLength={30} required placeholder={t.password} value={authForm.password} onChange={e => setAuthForm({...authForm, password: e.target.value})} className="admin-5d-input w-full p-2.5 pr-10 text-sm" />
                    <button type="button" onClick={() => setShowAuthPassword(!showAuthPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f2942]">
                      {showAuthPassword ? <EyeOff className="w-4 h-4"/> : <Eye className="w-4 h-4"/>}
                    </button>
                  </div>
                )}

                {(authMode === 'login' || authMode === 'register') && (
                  <div className="flex items-center gap-2 mb-1">
                    <input type="checkbox" id="rememberMe" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} className="w-4 h-4 cursor-pointer accent-[#0284c7] rounded" />
                    <label htmlFor="rememberMe" className="text-xs text-[#334e68] cursor-pointer select-none">{t.rememberMe}</label>
                  </div>
                )}

                <button type="submit" className={`a5d-btn w-full py-2.5 text-sm ${authMode === 'register' ? 'a5d-teal' : 'a5d-blue'}`}>
                  {authMode === 'login' ? t.loginBtn : authMode === 'register' ? t.signUpBtn : t.getpwd}
                </button>
              </form>
              <div className="mt-5 pt-4 border-t border-[#e2ebf4] text-center text-xs space-y-2 text-[#486581]">
                {authMode === 'login' ? (
                  <>
                    <p className="hover:text-[#0284c7] cursor-pointer font-semibold" onClick={() => {setAuthError(''); setAuthMode('forgot'); setShowAuthPassword(false);}}>{t.forgotPwd}</p>
                    <p>{t.noAccount} <span className="text-[#0284c7] font-bold cursor-pointer underline" onClick={() => {setAuthError(''); setAuthMode('register'); setShowAuthPassword(false);}}>{t.signUpBtn}</span></p>
                  </>
                ) : (
                  <p>{t.backTo} <span className="text-[#0284c7] font-bold cursor-pointer underline" onClick={() => {setAuthError(''); setAuthMode('login'); setShowAuthPassword(false);}}>{t.loginBtn}</span></p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Alert Modal */}
      {scheduleAlert && (
        <div className="admin-modal-5d fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-md">
          <div className="admin-modal-shell w-full max-w-sm relative">
            <div className="admin-modal-hdr px-5 py-3.5 flex items-center justify-between" style={{ borderBottomColor: '#d97706' }}>
              <h3 className="text-base font-bold text-white flex items-center gap-2"><Clock className="w-5 h-5 text-[#fcd34d]"/> Release Schedule</h3>
              <button onClick={() => setScheduleAlert(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 bg-white text-center space-y-3">
               {scheduleAlert.show.vipTelegramLink ? (
                  <>
                     <p className="text-[#0f2942] font-semibold leading-relaxed text-sm">{TRANSLATIONS.en.alertNotReleased} <span className="text-[#b45309] font-bold">{scheduleAlert.date}</span>. {TRANSLATIONS.en.alertOrJoinVip}</p>
                     <p className="text-[#334155] font-semibold leading-relaxed text-sm border-t border-[#e2ebf4] pt-3">{TRANSLATIONS.mm.alertNotReleased} <span className="text-[#b45309] font-bold">{scheduleAlert.date}</span> {TRANSLATIONS.mm.alertOrJoinVip}</p>
                  </>
               ) : (
                  <>
                     <p className="text-[#0f2942] font-semibold leading-relaxed text-sm">Not released yet! Please wait for the update.</p>
                     <p className="text-[#334155] font-semibold leading-relaxed text-sm border-t border-[#e2ebf4] pt-3">မကြာမီ တင်ပေးသွားမည်ဖြစ်ပါသဖြင့် {scheduleAlert.date && <><span className="text-[#b45309] font-bold">{scheduleAlert.date}</span> အထိ</>} ခေတ္တစောင့်မျှော်ပေးပါ။</p>
                  </>
               )}
            </div>
            <div className="px-5 py-3 bg-[#eef4fa] border-t border-[#cddbe8] flex gap-3">
              <button onClick={() => setScheduleAlert(null)} className="a5d-btn a5d-slate flex-1 py-2.5 text-sm">OK</button>
              {scheduleAlert.show.vipTelegramLink && (
                 <button onClick={() => {setScheduleAlert(null); setVipModalShow(scheduleAlert.show);}} className="a5d-btn a5d-amber flex-1 py-2.5 text-sm">{t.joinVip}</button>
              )}
            </div>
          </div>
        </div>
      )}


{/* NEW VIP PAYMENT MODAL */}
      {vipModalShow && (
        <div className="admin-modal-5d fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-md">
          <div className="admin-modal-shell w-full max-w-sm relative">
            <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between" style={{ borderBottomColor: '#d97706' }}>
              <h3 className="text-base font-bold text-white flex items-center gap-2"><Sparkles className="w-5 h-5 text-[#fcd34d]"/> {t.unlockAll}</h3>
              <button onClick={() => setVipModalShow(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-5 bg-white">
            <p className="text-sm text-[#486581] mb-4 text-center">{t.unlockDesc}</p>
            
            <div className="bg-[#f4f8fc] border border-[#c5d6e8] rounded-xl p-4 mb-5">
               <div className="flex justify-between items-center mb-2">
                  <span className="text-[#486581] text-sm font-semibold">{t.required}</span>
                  <span className="text-[#b45309] font-bold">{getRequiredPoints(vipModalShow)} {t.pts}</span>
               </div>
               <div className="flex justify-between items-center border-t border-[#d5e1ee] pt-2">
                  <span className="text-[#486581] text-sm font-semibold">{t.balance}</span>
                  <span className={`${(currentUser?.points || 0) >= getRequiredPoints(vipModalShow) ? 'text-[#047857]' : 'text-[#b91c1c]'} font-bold`}>
                     {currentUser?.points || 0} {t.pts}
                  </span>
               </div>
            </div>

            {currentUser ? (
              <div className="flex gap-3">
                <button onClick={() => setVipModalShow(null)} className="a5d-btn a5d-slate px-5 py-2.5 text-sm">{t.cancelBtn}</button>
                <button 
                  disabled={isBuyingVip}
                  onClick={async () => {
                    if (isBuyingVipRef.current) return;
                    const cost = getRequiredPoints(vipModalShow);
                    isBuyingVipRef.current = true;
                    setIsBuyingVip(true);
		    let updatedUserForUI: UserData | null = null;
                    let wasAlreadyUnlocked = false;

                    try {
                      const userRef = doc(db, "Users", currentUser.username);

                      await runTransaction(db, async (transaction) => {
                        const userSnap = await transaction.get(userRef);
                        if (!userSnap.exists()) throw new Error("USER_NOT_FOUND");
                        const freshUser = userSnap.data() as UserData;
                        const currentPts = Number(freshUser.points) || 0;

                        if (freshUser.unlockedShows?.includes(vipModalShow.id)) {
                          wasAlreadyUnlocked = true;
                          updatedUserForUI = freshUser;
                          return;
                        }
                        if (currentPts < cost) {
                          updatedUserForUI = freshUser;
                          throw new Error("NOT_ENOUGH_POINTS");
                        }

                        const newBalance = currentPts - cost;
                        const newLog: UserHistoryLog = {
                          id: Date.now().toString(),
                          type: 'buy_vip',
                          title: vipModalShow.title_mm || vipModalShow.title_en || 'VIP Unlock',
                          amount: -cost,
                          date: new Date().toISOString(),
                          remainingBalance: newBalance
                        };
                        const newUnlockedShows = Array.from(new Set([...(freshUser.unlockedShows || []), vipModalShow.id]));
                        const newHistory = [newLog, ...(freshUser.pointHistory || [])].slice(0, 50);

                        updatedUserForUI = {
                          ...freshUser,
                          points: newBalance,
                          unlockedShows: newUnlockedShows,
                          pointHistory: newHistory
                        };

                        transaction.update(userRef, {
                          points: newBalance,
                          unlockedShows: newUnlockedShows,
                          pointHistory: newHistory
                        });
                      });

                      if (updatedUserForUI) {
                        const finalUser = updatedUserForUI as UserData;
                        setCurrentUser(finalUser);
                        setUsers(prev => prev.map(u => u.username === finalUser.username ? finalUser : u));

                        if (!wasAlreadyUnlocked) {
                          const logId = Date.now().toString();
                          await setDoc(doc(db, "PurchaseLogs", logId), {
                            id: logId,
                            username: currentUser.username,
                            type: 'buy_vip',
                            title: vipModalShow.title_mm || vipModalShow.title_en || 'VIP Unlock',
                            amount: cost,
                            date: new Date().toISOString()
                          });

                          logLongSeriesWatch(
                            vipModalShow,
                            'Full Series (VIP)',
                            'Telegram',
                            'VIP Purchase',
                            cost
                          );
                        }

                        setVipModalShow(null);
                        showToast(t.msgVipSuccess);

                        if (vipModalShow.vipTelegramLink) {
                          handleGetTelegramLink(vipModalShow.vipTelegramLink);
                        } else {
                          showToast("VIP Link မထည့်ရသေးပါ။ Admin သို့ဆက်သွယ်ပါ။");
                        }
                      }
                    } catch (err: any) {
                      if (updatedUserForUI) setCurrentUser(updatedUserForUI);
                      if (err?.message === "NOT_ENOUGH_POINTS") {
                        setVipModalShow(null);
                        setAlertModal({ 
                          message: `${t.msgNotEnough}${cost} PTS`,
                          actionText: lang === 'en' ? 'Click to Buy Points' : 'Point ဝယ်ရန်နှိပ်ပါ',
                          onAction: () => {
                             setAlertModal(null);
                             setPayStep('providers');
                             setPointModalOpen(true);
                          }
                        });
                      } else {
                        setAlertModal({ message: "VIP ဝယ်ယူရာတွင် အမှားအယွင်းဖြစ်ပေါ်နေပါသည်။" });
                      }
                    } finally {
                      isBuyingVipRef.current = false;
                      setIsBuyingVip(false);
                    }
                  }} 
                  className="a5d-btn a5d-amber flex-1 py-2.5 text-sm">
                   <Unlock className="w-4 h-4"/> {isBuyingVip ? 'Processing...' : t.unlockBtn}
                </button>
              </div>
            ) : (
              <button onClick={() => {setVipModalShow(null); setAuthMode('login'); setAuthModalOpen(true);}} className="a5d-btn a5d-blue w-full py-2.5 text-sm">
                 {t.loginBtn}
              </button>
            )}
            </div>
          </div>
        </div>
      )}
	
      {/* NEW MINI SERIES PAYMENT MODAL (Pay-Per-Ep) */}
      {miniVipModalShow && (
        <div className="admin-modal-5d fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-md">
          <div className="admin-modal-shell w-full max-w-sm relative">
            <div className="admin-modal-hdr px-5 py-4 flex items-center justify-between" style={{ borderBottomColor: '#7c3aed' }}>
              <h3 className="text-base font-bold text-white flex items-center gap-2"><Lock className="w-5 h-5 text-[#d8b4fe]"/> {miniVipModalShow.ep.epLabel} ကို ဝယ်ယူမည်</h3>
              <button onClick={() => setMiniVipModalShow(null)} className="text-slate-300 hover:text-white"><X className="w-5 h-5"/></button>
            </div>
            <div className="p-5 bg-white">
            <p className="text-sm text-[#486581] mb-4 text-center">ဤအပိုင်းအား Telegram Bot မှတစ်ဆင့် တိုက်ရိုက်ပေးပို့သွားမည်ဖြစ်သည်။ (Download ခွင့်မပြုပါ)</p>
            
            <div className="bg-[#f4f8fc] border border-[#c5d6e8] rounded-xl p-4 mb-5">
               <div className="flex justify-between items-center mb-2">
                  <span className="text-[#486581] text-sm font-semibold">{t.required}</span>
                  <span className="text-[#6d28d9] font-bold">{getEpPoints(miniVipModalShow.show, miniVipModalShow.ep)} {t.pts}</span>
               </div>
               <div className="flex justify-between items-center border-t border-[#d5e1ee] pt-2">
                  <span className="text-[#486581] text-sm font-semibold">{t.balance}</span>
                  <span className={`${(currentUser?.points || 0) >= getEpPoints(miniVipModalShow.show, miniVipModalShow.ep) ? 'text-[#047857]' : 'text-[#b91c1c]'} font-bold`}>
                     {currentUser?.points || 0} {t.pts}
                  </span>
               </div>
            </div>

            {currentUser ? (
              <div className="flex gap-3">
                <button onClick={() => setMiniVipModalShow(null)} className="a5d-btn a5d-slate px-5 py-2.5 text-sm">{t.cancelBtn}</button>
                <button 
                  disabled={isBuyingVip}
                  onClick={async () => {
                    if (isBuyingVipRef.current) return;
                    const cost = getEpPoints(miniVipModalShow.show, miniVipModalShow.ep);
                    const epKey = `${miniVipModalShow.show.id}_${miniVipModalShow.epIndex}`;
                    const token = Math.random().toString(36).substring(2, 12);
                    isBuyingVipRef.current = true;
                    setIsBuyingVip(true);
		    let updatedUserForUI: UserData | null = null;
                    let wasAlreadyUnlocked = false;

                    try {
                      const userRef = doc(db, "Users", currentUser.username);

                      await runTransaction(db, async (transaction) => {
                        const userSnap = await transaction.get(userRef);
                        if (!userSnap.exists()) throw new Error("USER_NOT_FOUND");
                        const freshUser = userSnap.data() as UserData;
                        const currentPts = Number(freshUser.points) || 0;

                        if (freshUser.unlockedEpisodes?.includes(epKey)) {
                          wasAlreadyUnlocked = true;
                          updatedUserForUI = freshUser;
                          transaction.update(userRef, {
                            tgToken: token,
                            tgShow: miniVipModalShow.show.id,
                            tgEp: miniVipModalShow.epIndex,
                            tgPaidPoints: 0,
                            tgIsRewatch: true
                          });
                          return;
                        }
                        if (currentPts < cost) {
                          updatedUserForUI = freshUser;
                          throw new Error("NOT_ENOUGH_POINTS");
                        }

                        const newBalance = currentPts - cost;
                        const newLog: UserHistoryLog = {
                          id: Date.now().toString(),
                          type: 'buy_ep',
                          title: `${miniVipModalShow.show.title_mm || miniVipModalShow.show.title_en} - ${miniVipModalShow.ep.epLabel}`,
                          amount: -cost,
                          date: new Date().toISOString(),
                          remainingBalance: newBalance
                        };
                        const newUnlockedEps = Array.from(new Set([...(freshUser.unlockedEpisodes || []), epKey]));
                        const newHistory = [newLog, ...(freshUser.pointHistory || [])].slice(0, 50);

                        updatedUserForUI = {
                          ...freshUser,
                          points: newBalance,
                          unlockedEpisodes: newUnlockedEps,
                          pointHistory: newHistory
                        };

                        transaction.update(userRef, {
                          points: newBalance,
                          unlockedEpisodes: newUnlockedEps,
                          pointHistory: newHistory,
                          tgToken: token,
                          tgShow: miniVipModalShow.show.id,
                          tgEp: miniVipModalShow.epIndex,
                          tgPaidPoints: cost,
                          tgIsRewatch: false
                        });
                      });

                      if (updatedUserForUI) {
                        const finalUser = updatedUserForUI as UserData;
                        setCurrentUser(finalUser);
                        setUsers(prev => prev.map(u => u.username === finalUser.username ? finalUser : u));

                        if (!wasAlreadyUnlocked) {
                          const logId = Date.now().toString();
                          await setDoc(doc(db, "PurchaseLogs", logId), {
                            id: logId,
                            username: currentUser.username,
                            type: 'buy_ep',
                            title: `${miniVipModalShow.show.title_mm || miniVipModalShow.show.title_en} - ${miniVipModalShow.ep.epLabel}`,
                            amount: cost,
                            date: new Date().toISOString()
                          });
                        }

                        setMiniVipModalShow(null);
                        showToast(
                          wasAlreadyUnlocked
                            ? "ဝယ်ယူပြီးသားအပိုင်းကို Telegram သို့ ပို့ပေးနေပါသည်။"
                            : "အပိုင်းကို အောင်မြင်စွာ ဝယ်ယူပြီးပါပြီ။"
                        );
                        const botUsername = "Jbsehunjae_vip_bot";
                        window.location.href = `https://t.me/${botUsername}?start=${token}`;
                      }
                    } catch (err: any) {
                      if (updatedUserForUI) setCurrentUser(updatedUserForUI);
                      if (err?.message === "NOT_ENOUGH_POINTS") {
                        setMiniVipModalShow(null);
                        setAlertModal({ 
                          message: `${t.msgNotEnough}${cost} PTS`, 
                          actionText: lang === 'en' ? 'Click to Buy Points' : 'Point ဝယ်ရန်နှိပ်ပါ', 
                          onAction: () => { setAlertModal(null); setPayStep('providers'); setPointModalOpen(true); } 
                        });
                      } else {
                        setAlertModal({ message: "အပိုင်းဝယ်ယူရာတွင် အမှားအယွင်းဖြစ်ပေါ်နေပါသည်။" });
                      }
                    } finally {
                      isBuyingVipRef.current = false;
                      setIsBuyingVip(false);
                    }
                  }} 
                  className="a5d-btn a5d-purple flex-1 py-2.5 text-sm">
                   <Unlock className="w-4 h-4"/> {isBuyingVip ? 'Processing...' : 'ဝယ်ယူမည်'}
                </button>
              </div>
            ) : null}
            </div>
          </div>
        </div>
      )}

	{/* --- NEW: USERS POINT BALANCES MODAL (Updated Limit 10) --- */}
      {showUserPointsModal && (
           <div className="admin-modal-5d fixed inset-0 z-[300] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm animate-fade-in">
             <div className="admin-modal-shell w-full max-w-4xl max-h-[90vh] flex flex-col relative">
                <div className="admin-modal-hdr px-5 py-4 flex justify-between items-center" style={{ borderBottomColor: "#d97706" }}>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2"><Coins className="w-5 h-5 text-[#fcd34d]"/> Users Point Balances</h2>
                  <button onClick={() => {setShowUserPointsModal(false); setUserBalancesSearch('');}} className="text-slate-300 hover:text-white transition"><X className="w-6 h-6"/></button>
                </div>
                <div className="p-4 border-b border-[#d5e1ee] bg-[#edf4fb] flex flex-wrap gap-2">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                    <input type="text" placeholder="Search by Exact Username..." value={userBalancesSearch} onChange={e => setUserBalancesSearch(e.target.value)} className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs" />
                  </div>
                  <button onClick={() => fetchUserBalances(false, userBalancesSearch)} className="a5d-btn a5d-blue px-4 py-2 text-xs">Search</button>
                  {userBalancesSearch && <button onClick={() => {setUserBalancesSearch(''); fetchUserBalances(false, '');}} className="a5d-btn a5d-red px-4 py-2 text-xs">Clear</button>}
                </div>

                <div className="p-5 overflow-y-auto custom-scrollbar flex-1 flex flex-col">
                   <div className="a5d-table-wrap">
                      <table className="a5d-table text-left min-w-[600px]">
                        <thead>
                           <tr>
                              <th className="px-4 py-3">Username</th>
                              <th className="px-4 py-3">Email</th>
                              <th className="px-4 py-3 text-right">Points Balance</th>
                           </tr>
                        </thead>
                        <tbody>
                          {userBalancesLoading && userBalancesLogs.length === 0 ? (
                             <tr><td colSpan={3} className="text-center py-10"><RefreshCw className="w-5 h-5 animate-spin mx-auto text-[#0284c7]" /></td></tr>
                          ) : userBalancesLogs.length === 0 ? (
                             <tr><td colSpan={3} className="text-center py-8 text-[#64748b] text-sm">No users found.</td></tr>
                          ) : userBalancesLogs.map((u, idx) => (
                            <tr key={idx}>
                              <td className="px-4 py-3 font-semibold text-[#0f766e] cursor-pointer hover:underline" onClick={() => {
                                  setShowUserPointsModal(false); setUserBalancesSearch(''); setUserDetailModal(u);
                              }}>{u.username}</td>
                              <td className="px-4 py-3 text-xs text-[#475569]">{u.email}</td>
                              <td className="px-4 py-3 text-right font-semibold text-[#92400e]"><span className="bg-[#fef3c7] border border-[#f59e0b] px-2.5 py-0.5 rounded-full text-xs">{u.points} PTS</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                   </div>
                   {/* Custom Load More Pagination */}
                   <div className="mt-4 flex items-center justify-between bg-[#edf4fb] p-3 rounded-xl border border-[#c5d6e8]">
                      <p className="text-xs text-[#486581] font-semibold">Showing Latest Top Users</p>
                      <button disabled={!userBalancesHasMore || userBalancesLoading} onClick={() => fetchUserBalances(true, userBalancesSearch)} className="a5d-btn a5d-amber px-4 py-2 text-xs">
                        {userBalancesLoading ? <RefreshCw className="w-3 h-3 animate-spin"/> : 'Load Next 10'}
                      </button>
                   </div>
                </div>
             </div>
           </div>
      )}

      {/* --- NEW: INACTIVE USERS MODAL --- */}
      {showInactiveUsersModal && (
        <div className="admin-modal-5d fixed inset-0 z-[300] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-4xl max-h-[90vh] flex flex-col relative">
             <div className="admin-modal-hdr px-5 py-4 flex justify-between items-center" style={{ borderBottomColor: "#e11d48" }}>
               <h2 className="text-lg font-bold text-white flex items-center gap-2"><Users className="w-5 h-5 text-[#fda4af]"/> Inactive Users (30+ Days)</h2>
               <button onClick={() => {setShowInactiveUsersModal(false); setInactiveUserSearch('');}} className="text-slate-300 hover:text-white transition"><X className="w-6 h-6"/></button>
             </div>
             <div className="p-4 border-b border-[#d5e1ee] bg-[#edf4fb]">
               <div className="relative w-full max-w-md">
                 <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                 <input type="text" placeholder="Search by Username..." value={inactiveUserSearch} onChange={e => setInactiveUserSearch(e.target.value)} className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs" />
               </div>
             </div>

             <div className="p-5 overflow-y-auto custom-scrollbar flex-1">
                <div className="a5d-table-wrap">
                   <table className="a5d-table text-left min-w-[600px]">
                     <thead>
                        <tr>
                           <th className="px-4 py-3">Username</th>
                           <th className="px-4 py-3">Email</th>
                           <th className="px-4 py-3 text-right">Points Remaining</th>
                           <th className="px-4 py-3 text-right">Last Login</th>
                        </tr>
                     </thead>
                     <tbody>
                       {users.filter(u => {
                          const thirtyDaysAgo = new Date(); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                          const isInactive = !(u.lastLoginAt && new Date(u.lastLoginAt) >= thirtyDaysAgo);
                          const matchSearch = u.username.toLowerCase().includes(inactiveUserSearch.toLowerCase());
                          return isInactive && matchSearch;
                       }).sort((a, b) => new Date(a.lastLoginAt || 0).getTime() - new Date(b.lastLoginAt || 0).getTime()).map(u => (
                         <tr key={u.username}>
                           <td className="px-4 py-3 font-semibold text-[#0f766e] cursor-pointer hover:underline" onClick={() => {
                               setShowInactiveUsersModal(false);
                               setInactiveUserSearch('');
                               setUserDetailModal(u);
                           }}>{u.username}</td>
                           <td className="px-4 py-3 text-xs text-[#475569]">{u.email}</td>
                           <td className="px-4 py-3 text-right font-semibold text-[#92400e]">{u.points} PTS</td>
                           <td className="px-4 py-3 text-right text-[#b91c1c] text-xs font-semibold">{formatDateTime(u.lastLoginAt || '') || 'Never'}</td>
                         </tr>
                       ))}
                     </tbody>
                   </table>
                </div>
             </div>
          </div>
        </div>
      )}

	{/* --- NEW: POINTS SPENT HISTORY MODAL (Updated Date Range & Total Sum) --- */}
      {showPointsSpentModal && (
        <div className="admin-modal-5d fixed inset-0 z-[300] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
          <div className="admin-modal-shell w-full max-w-5xl max-h-[90vh] flex flex-col relative">
             <div className="admin-modal-hdr px-5 py-4 flex justify-between items-center" style={{ borderBottomColor: "#7c3aed" }}>
               <h2 className="text-lg font-bold text-white flex items-center gap-2"><ListVideo className="w-5 h-5 text-[#d8b4fe]"/> VIP Purchase Logs</h2>
               <button onClick={() => setShowPointsSpentModal(false)} className="text-slate-300 hover:text-white transition"><X className="w-6 h-6"/></button>
             </div>
             <div className="p-4 border-b border-[#d5e1ee] bg-[#edf4fb] flex flex-col gap-3">
               
               <div className="flex flex-wrap gap-4 items-center justify-between">
                 <div className="flex items-center gap-2 flex-wrap flex-1">
                   <div className="relative w-full sm:w-64">
                     <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b]" />
                     <input type="text" placeholder="Exact Movie Title..." value={purchaseLogTitleFilter} onChange={e => setPurchaseLogTitleFilter(e.target.value)} className="admin-5d-input w-full pl-9 pr-4 py-2 text-xs" />
                   </div>
                   <div className="flex items-center gap-2">
                     <input type="date" value={purchaseLogDateFrom} onChange={e => setPurchaseLogDateFrom(e.target.value)} className="admin-5d-input px-3 py-2 text-xs cursor-pointer" />
                     <span className="text-[#486581] text-xs font-semibold">To</span>
                     <input type="date" value={purchaseLogDateTo} onChange={e => setPurchaseLogDateTo(e.target.value)} className="admin-5d-input px-3 py-2 text-xs cursor-pointer" />
                     
                     <button onClick={() => { fetchPurchaseLogs(false, purchaseLogDateFrom, purchaseLogDateTo, purchaseLogTitleFilter); }} className="a5d-btn a5d-purple px-4 py-2 text-xs">Search</button>
                     <button onClick={() => { setPurchaseLogDateFrom(''); setPurchaseLogDateTo(''); setPurchaseLogTitleFilter(''); setPurchaseLogTotalSum(null); fetchPurchaseLogs(false, '', '', ''); }} className="a5d-btn a5d-slate px-3.5 py-2 text-xs">Clear</button>
                   </div>
                 </div>
               </div>
               
               {/* Summary & Delete Bar */}
               <div className="flex flex-wrap justify-between items-center gap-2 bg-white p-3 rounded-xl border border-[#d8b4fe]">
                  <div>
                    {purchaseLogTotalSum !== null ? (
                        <p className="text-sm text-[#334e68] font-semibold">Total Points Spent for Result: <span className="text-lg font-bold text-[#6d28d9] ml-2">{purchaseLogTotalSum.toLocaleString()} PTS</span></p>
                    ) : (
                        <p className="text-xs text-[#64748b]">Search to see Total Sum.</p>
                    )}
                  </div>
                  
                  {/* Delete by Date Button */}
                  {(purchaseLogDateFrom && purchaseLogDateTo) && (
                    <button onClick={() => {
                        setConfirmModal({
                          message: `${purchaseLogDateFrom} မှ ${purchaseLogDateTo} အတွင်းရှိ ဝယ်ယူမှုမှတ်တမ်းများကိုသာ ဖျက်ပစ်မည်မှာ သေချာပါသလား? (User များ၏ VIP ကြည့်ခွင့် လုံးဝ မပျက်သွားပါ)`,
                          onConfirm: async () => {
                              isSyncing.current = true;
                              try {
                                  const fromD = new Date(purchaseLogDateFrom); fromD.setHours(0, 0, 0, 0);
                                  const toD = new Date(purchaseLogDateTo); toD.setHours(23, 59, 59, 999);
                                  const delQuery = query(collection(db, "PurchaseLogs"), where("date", ">=", fromD.toISOString()), where("date", "<=", toD.toISOString()));
                                  const snap = await getDocs(delQuery);
                                  
                                  const deletePromises = snap.docs.map(d => deleteDoc(doc(db, "PurchaseLogs", d.id)));
                                  await Promise.all(deletePromises);
                                  
                                  showToast(`မှတ်တမ်း ${snap.docs.length} ခု အောင်မြင်စွာ ဖျက်သိမ်းပြီးပါပြီ။`);
                                  fetchPurchaseLogs(false, purchaseLogDateFrom, purchaseLogDateTo, purchaseLogTitleFilter);
                              } catch (error) { console.error(error); showToast("ဖျက်သိမ်းရာတွင် အမှားအယွင်းရှိနေပါသည်။"); } finally { isSyncing.current = false; }
                          }
                        });
                    }} className="a5d-btn a5d-red px-4 py-2 text-xs">
                       <Trash2 className="w-4 h-4"/> Delete Filtered Data
                    </button>
                  )}
               </div>
             </div>

             {/* Table Section */}
             <div className="p-5 overflow-y-auto custom-scrollbar flex-1 flex flex-col">
                <div className="a5d-table-wrap">
                   <table className="a5d-table text-left min-w-[700px]">
                     <thead>
                        <tr>
                           <th className="px-4 py-3">Date / Time</th>
                           <th className="px-4 py-3">User</th>
                           <th className="px-4 py-3">Movie / Series (VIP)</th>
                           <th className="px-4 py-3 text-right">Points Spent</th>
                        </tr>
                     </thead>
                     <tbody>
                       {purchaseLogsLoading && purchaseLogs.length === 0 ? (
                          <tr><td colSpan={4} className="text-center py-10"><RefreshCw className="w-5 h-5 animate-spin mx-auto text-purple-500" /></td></tr>
                       ) : purchaseLogs.length === 0 ? (
                          <tr><td colSpan={4} className="text-center py-8 text-[#64748b] text-sm">No records found.</td></tr>
                       ) : purchaseLogs.map((log, idx) => (
                         <tr key={idx}>
                           <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{formatDateTime(log.date)}</td>
                           <td className="px-4 py-3 font-semibold text-[#0f766e] cursor-pointer hover:underline" onClick={() => {
                               setShowPointsSpentModal(false);
                               const user = users.find(u => u.username === log.username);
                               if(user) setUserDetailModal(user);
                           }}>{log.username}</td>
                           <td className="px-4 py-3 font-medium text-[#0f2942]">{log.title}</td>
                           <td className="px-4 py-3 text-right font-semibold text-[#6d28d9]">-{log.amount} PTS</td>
                         </tr>
                       ))}
                     </tbody>
                   </table>
                </div>
                
                {/* Custom Load More Pagination for Limit(10) */}
                <div className="mt-4 flex items-center justify-between bg-[#edf4fb] p-3 rounded-xl border border-[#c5d6e8]">
                   <p className="text-xs text-[#486581] font-semibold">Showing Latest Logs</p>
                   <button 
                     disabled={!purchaseLogsHasMore || purchaseLogsLoading}
                     onClick={() => fetchPurchaseLogs(true, purchaseLogDateFrom, purchaseLogDateTo, purchaseLogTitleFilter)}
                     className="a5d-btn a5d-purple px-4 py-2 text-xs"
                   >
                     {purchaseLogsLoading ? <RefreshCw className="w-3 h-3 animate-spin"/> : 'Load Next 10'}
                   </button>
                </div>
             </div>
          </div>
        </div>
      )}

      {/* --- NEW: PAYMENT METHOD DETAIL MODAL --- */}
      {selectedMethodForDetail && (
         <div className="admin-modal-5d fixed inset-0 z-[300] flex items-center justify-center p-4 bg-[#0f172a]/70 backdrop-blur-sm">
            <div className="admin-modal-shell w-full max-w-4xl max-h-[90vh] flex flex-col relative">
               <div className="admin-modal-hdr px-5 py-4 flex justify-between items-center">
                 <h2 className="text-lg font-bold text-white flex items-center gap-2"><CreditCard className="w-5 h-5 text-[#38bdf8]"/> Transactions: {selectedMethodForDetail}</h2>
                 <button onClick={() => setSelectedMethodForDetail(null)} className="text-slate-300 hover:text-white transition"><X className="w-6 h-6"/></button>
               </div>
               <div className="p-5 overflow-y-auto custom-scrollbar flex-1 flex flex-col">
                  <div className="a5d-table-wrap">
                     <table className="a5d-table text-left min-w-[600px]">
                       <thead>
                          <tr>
                             <th className="px-4 py-3">Date</th>
                             <th className="px-4 py-3">User</th>
                             <th className="px-4 py-3">Txn ID</th>
                             <th className="px-4 py-3 text-right">Amount</th>
                          </tr>
                       </thead>
                       <tbody>
                         {paginatedMethodDetailLogs.length === 0 ? (
                           <tr><td colSpan={4} className="text-center py-8 text-[#64748b] text-sm">No records found.</td></tr>
                         ) : paginatedMethodDetailLogs.map(req => (
                           <tr key={req.id}>
                             <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{formatDateTime(req.date)}</td>
                             <td className="px-4 py-3 font-semibold text-[#0f766e] cursor-pointer hover:underline" onClick={() => {
                                setSelectedMethodForDetail(null);
                                const user = users.find(u => u.username === req.username);
                                if (user) setUserDetailModal(user);
                             }}>{req.username}</td>
                             <td className="px-4 py-3 font-mono text-[#334155]"><span className="bg-[#f1f5f9] border border-[#cbd5e1] px-2 py-0.5 rounded text-xs">{req.idCode}</span></td>
                             <td className="px-4 py-3 text-right text-[#047857] font-semibold">+{req.amount}</td>
                           </tr>
                         ))}
                       </tbody>
                     </table>
                  </div>
                  {/* Pagination For Payment Detail */}
                  <div className="mt-4">
                     {methodDetailLogs.length > 0 && renderPagination(methodDetailPage, setMethodDetailPage, methodDetailPerPage, setMethodDetailPerPage, methodDetailLogs.length)}
                  </div>
               </div>
            </div>
         </div>
      )}


    </div>
  );
}