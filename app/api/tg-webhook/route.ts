export const runtime = 'edge';
import { NextResponse } from 'next/server';
import { initializeApp, getApps, getApp } from "firebase/app";
// ✅ ဒီနေရာမှာ import က (၁) ကြောင်းတည်းပဲ ရှိရပါမယ်
import { getFirestore, doc, getDoc, setDoc, collection, query, where, getDocs } from "firebase/firestore/lite";

// --- FIREBASE CONFIG ---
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
const db = getFirestore(app);

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const BOT_TOKEN = "8962875521:AAEjDxFZ0d7RZO7CQqHVgrS_X0KvSXbWBo8"; // ⚠️ အစ်ကို့ Bot Token အစစ်ပြန်ထည့်ပါ
    const ADMIN_GROUP_ID = "-1003824552410"; // ⚠️ အစ်ကို့ Admin Group ID အစစ်ပြန်ထည့်ပါ
    const GAS_AUTO_DELETE_URL = "https://script.google.com/macros/s/AKfycbyTFutAK6IMVlVdQq4zQ04kCv6S6C7wczp-raia9JO1SUn8dO86hNRTAyFepQcFQngB-w/exec"; // ⚠️ အပိုင်း (၁) မှ ရသော Web App URL ထည့်ပါ
    const AUTO_DELETE_SECRET = "my-secret-delete-2026"; // ⚠️ Apps Script မှ SECRET_KEY နှင့် တူညီရမည်

    // 🌟 BOT DM (Start Command) ဖြင့် ဝင်လာသော User များအား Protect Content ဖြင့် ဗီဒီယိုပို့ပေးခြင်း
    if (body.message && body.message.chat && body.message.chat.type === 'private' && body.message.text) {
       const text = body.message.text;

       if (text === '/start') {
           await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
               method: 'POST', headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify({ chat_id: body.message.chat.id, text: "🎬 ဇာတ်ကားကြည့်ရန်အတွက် Website ပေါ်ရှိ 'Get via Bot' သို့မဟုတ် 'ဝယ်ယူမည်' ခလုတ်ကို နှိပ်ပြီးမှသာ ဝင်ရောက်ပေးပါ။\n(ရိုးရိုး /start နှိပ်လျှင် ဇာတ်ကားပို့ပေးမည် မဟုတ်ပါ။)" })
           });
           return NextResponse.json({ success: true });
       }

       if (text.startsWith('/start ')) {
           const payload = text.split(' ')[1];
           if (payload) {
              try {
                 // 🌟 User Data ထဲမှာ တွဲမှတ်ထားတဲ့ Token မှန်/မမှန် သွားစစ်မယ်
                 const q = query(collection(db, "Users"), where("tgToken", "==", payload));
                 const snap = await getDocs(q);
                 
                 if (snap.empty) {
                     await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                         method: 'POST', headers: { 'Content-Type': 'application/json' },
                         body: JSON.stringify({ chat_id: body.message.chat.id, text: "❌ လင့်ခ် သက်တမ်းကုန်သွားပါပြီ (သို့) မှားယွင်းနေပါသည်။ Website မှနေ၍ ဇာတ်ကားကို ပြန်လည်နှိပ်ပေးပါ။" })
                     });
                     return NextResponse.json({ success: true });
                 }

                 // Data တွေ့ရင် User ရဲ့ အချက်အလက်တွေကို ဆွဲထုတ်မယ်
                 const user = snap.docs[0].data();
                 const username = snap.docs[0].id;
                 const showId = user.tgShow;
                 const epIndex = parseInt(user.tgEp, 10);
                 
                 // အပိုင်း ဝယ်ထားခြင်း ရှိ/မရှိ စစ်ဆေးပြီး Telegram ကနေ ဇာတ်ကားပို့မယ်
                 if (user.unlockedEpisodes && user.unlockedEpisodes.includes(`${showId}_${epIndex}`)) {
                     const showSnap = await getDoc(doc(db, "Shows", showId));
                     const show = showSnap.exists() ? (showSnap.data() as any) : null;

                     if (show && show.episodes && show.episodes[epIndex] && show.episodes[epIndex].links && show.episodes[epIndex].links.length > 0) {
                         const tgLinkObj = show.episodes[epIndex].links.find((l: any) => 
                             (l.platform && l.platform.toLowerCase() === 'telegram') || 
                             (l.url && l.url.includes('t.me'))
                         );
                         
                         if (!tgLinkObj || !tgLinkObj.url) {
                             await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                                 method: 'POST', headers: { 'Content-Type': 'application/json' },
                                 body: JSON.stringify({ chat_id: body.message.chat.id, text: "❌ ဤအပိုင်းအတွက် Telegram Link မရှိပါ။ Admin သို့ဆက်သွယ်ပါ။" })
                             });
                             return NextResponse.json({ success: true });
                         }

                         let tgUrl = tgLinkObj.url; 
                         if (!tgUrl.startsWith('http')) { tgUrl = 'https://' + tgUrl; }

                         let fromChatId = '';
                         let messageId: number = 0;

                         try {
                             const urlObj = new URL(tgUrl);
                             const pathParts = urlObj.pathname.split('/').filter(Boolean);
                             
                             if (pathParts[0] === 'c') {
                                 fromChatId = '-100' + pathParts[1];
                             } else {
                                 fromChatId = '@' + pathParts[0];
                             }
                             messageId = parseInt(pathParts[pathParts.length - 1], 10);
                             if (isNaN(messageId)) throw new Error("Invalid Message ID");
                             
                         } catch (err) {
                             await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                                 method: 'POST', headers: { 'Content-Type': 'application/json' },
                                 body: JSON.stringify({ chat_id: body.message.chat.id, text: `❌ လင့်ခ် ပုံစံမှားယွင်းနေပါသည်။\n(URL: ${tgUrl})` })
                             });
                             return NextResponse.json({ success: true });
                         }

                         const copyRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/copyMessage`, {
                             method: 'POST',
                             headers: { 'Content-Type': 'application/json' },
                             body: JSON.stringify({
                                 chat_id: body.message.chat.id,
                                 from_chat_id: fromChatId,
                                 message_id: messageId,
                                 protect_content: true 
                             })
                         });

                         const copyData = await copyRes.json();
                         if (copyData.ok) {
                             const sentMessageId = copyData.result?.message_id;
                             const epObj = show.episodes[epIndex];
                             const showTitle = show.title_mm || show.title_en || showId;
                             const epLabel = epObj.epLabel || `EP ${epIndex + 1}`;

                             const fallbackEpPoints = (epObj.isVipOnly && epObj.vipPoints !== undefined && epObj.vipPoints !== null && String(epObj.vipPoints) !== '')
                                 ? Math.max(0, Number(epObj.vipPoints) || 0)
                                 : (show.pointsPerEp !== undefined && show.pointsPerEp !== null ? Number(show.pointsPerEp) : 20);
                             const paidPoints = user.tgPaidPoints !== undefined && user.tgPaidPoints !== null
                                 ? Math.max(0, Number(user.tgPaidPoints) || 0)
                                 : fallbackEpPoints;
                             const payType = user.tgIsRewatch ? "Re-watch" : (paidPoints > 0 ? "Paid" : "Free");

                             const tasks: Promise<any>[] = [
                                 // ၁။ Admin Group သို့ အကြောင်းကြားစာပို့ခြင်း
                                 fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                                     method: 'POST', headers: { 'Content-Type': 'application/json' },
                                     body: JSON.stringify({ chat_id: ADMIN_GROUP_ID, text: `✅ Delivered: [${username}] ထံသို့ [${showTitle} - ${epLabel}] (${paidPoints} PTS - ${payType}) အား အောင်မြင်စွာ ပို့ဆောင်ပြီးပါပြီ။ (Protected)` })
                                 }),
                                 // ၂။ User ထံသို့ ၁၀ နာရီ Auto-Delete သတိပေးစာ တွဲပို့ခြင်း
                                 fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                                     method: 'POST', headers: { 'Content-Type': 'application/json' },
                                     body: JSON.stringify({
                                         chat_id: body.message.chat.id,
                                         text: "⏳ ဤဗီဒီယိုအား ၁၀ နာရီအကြာတွင် အလိုအလျောက် ဖျက်သိမ်းပါမည်။\n(အချိန်ပြည့်၍ ပျက်သွားပါက Website မှ ထပ်မံဝယ်ယူစရာမလိုဘဲ ပြန်လည်နှိပ်၍ ကြည့်ရှုနိုင်ပါသည်။)"
                                     })
                                 })
                             ];

                             // ၃။ Apps Script ထံ Auto-Delete + Point မှတ်တမ်း လှမ်းသွင်းခြင်း
                             if (sentMessageId && GAS_AUTO_DELETE_URL) {
                                 tasks.push(
                                     fetch(GAS_AUTO_DELETE_URL, {
                                         method: 'POST',
                                         headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                                         body: JSON.stringify({
                                             secret: AUTO_DELETE_SECRET,
                                             username: username,
                                             show_title: showTitle,
                                             ep_label: epLabel,
                                             chat_id: body.message.chat.id,
                                             message_id: sentMessageId,
                                             delete_after_hours: 10,
                                             points: paidPoints,
                                             pay_type: payType,
                                             tg_token: payload
                                         })
                                     }).catch((err) => console.error("Auto-delete schedule error:", err))
                                 );
                             }

                             await Promise.allSettled(tasks);
                         } else {
                             await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                                 method: 'POST', headers: { 'Content-Type': 'application/json' },
                                 body: JSON.stringify({ chat_id: body.message.chat.id, text: `❌ ချန်နယ် ချိတ်ဆက်မှု မှားယွင်းနေပါသည်။ (Bot ကို Channel တွင် Admin ပေးထားခြင်း ရှိမရှိ စစ်ဆေးပါ)\nError: ${copyData.description}` })
                             });
                         }
                     } else {
                         await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                             method: 'POST', headers: { 'Content-Type': 'application/json' },
                             body: JSON.stringify({ chat_id: body.message.chat.id, text: "❌ ဇာတ်ကားအချက်အလက် မပြည့်စုံပါ။ (Link မရှိပါ)" })
                         });
                     }
                 } else {
                     await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                         method: 'POST', headers: { 'Content-Type': 'application/json' },
                         body: JSON.stringify({ chat_id: body.message.chat.id, text: "❌ သင်သည် ဤအပိုင်းအား ဝယ်ယူထားခြင်း မရှိသေးပါ။" })
                     });
                 }
              } catch (e: any) {
                 await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                     method: 'POST', headers: { 'Content-Type': 'application/json' },
                     body: JSON.stringify({ chat_id: body.message.chat.id, text: "❌ စနစ်ချို့ယွင်းမှုဖြစ်ပွားနေပါသည်။ (Database Error)" })
                 });
              }
           }
           return NextResponse.json({ success: true });
       }
    }

    // 🌟 CHANNEL AUTO-LINK POST 🌟
    const post = body.channel_post || body.edited_channel_post || body.message || body.edited_message;
    if (!post) return NextResponse.json({ success: true, msg: 'Not a valid post' });

    const content = post.text || post.caption || '';
    const match = content.match(/(?:#([a-zA-Z0-9_-]+)|\b(vid-[a-zA-Z0-9_-]+))-ep(\d+)/i);
    if (!match) return NextResponse.json({ success: true, msg: 'No auto-link tag found' });

    const movieId = match[1] || match[2];
    const epNumber = parseInt(match[3], 10);

    let tgLink = '';
    if (post.chat.username) {
      tgLink = `https://t.me/${post.chat.username}/${post.message_id}`;
    } else {
      const chatIdStr = String(post.chat.id).replace('-100', '');
      tgLink = `https://t.me/c/${chatIdStr}/${post.message_id}`;
    }

    const showRef = doc(db, "Shows", movieId);
    const showSnap = await getDoc(showRef);
    
    if (!showSnap.exists()) {
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: ADMIN_GROUP_ID, text: `⚠️ Auto-Link မဝင်ပါ: ဇာတ်ကား ID [${movieId}] ကို Database တွင် ရှာမတွေ့ပါ။` })
      });
      return NextResponse.json({ success: true });
    }

    let show = showSnap.data() as any;

    if (!show.episodes || !show.episodes[epNumber - 1]) {
      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: ADMIN_GROUP_ID, text: `⚠️ Auto-Link မဝင်ပါ: [${show.title_mm || show.title_en || movieId}] တွင် EP ${epNumber} အကွက် မဖန်တီးရသေးပါ။ (လက်ရှိ အပိုင်း: ${show.episodes?.length || 0})` })
      });
      return NextResponse.json({ success: true });
    }

    const ep = show.episodes[epNumber - 1];
    if (!ep.links) ep.links = [];
    
    const alreadyExists = ep.links.some((l: any) => l.url === tgLink);
    if (!alreadyExists) {
      ep.links.push({ platform: 'Telegram', url: tgLink });
      show.updatedAt = new Date().toISOString();
      await setDoc(showRef, show);

      // SiteData/latestShows ၏ အပေါ်ဆုံးသို့ ဤဇာတ်ကားကို Auto ရွှေ့သိမ်းပေးမည်
      try {
        const latestRef = doc(db, "SiteData", "latestShows");
        const latestSnap = await getDoc(latestRef);
        if (latestSnap.exists() && Array.isArray(latestSnap.data().data) && latestSnap.data().data.length > 0) {
          const currentLatest = latestSnap.data().data as any[];
          const liteShow = {
            id: show.id || movieId,
            title_en: show.title_en || '',
            title_mm: show.title_mm || '',
            image: show.image || '',
            category: show.category || 'All',
            description: '',
            totalEpisodes: show.totalEpisodes ?? show.episodes.length,
            pointsPerEp: show.pointsPerEp ?? 20,
            episodes: [],
            updatedAt: show.updatedAt,
            isLite: true
          };
          const updatedLatest = [liteShow, ...currentLatest.filter((s: any) => s.id !== liteShow.id)].slice(0, 10);
          await setDoc(latestRef, { data: updatedLatest });
        }
      } catch (latestErr) {
        console.error("Update latestShows error:", latestErr);
      }

      // 🌟 5-in-1 Web App ဆီသို့ ဇာတ်ကားအမည်နှင့် အပိုင်း Link များကို Auto ပို့ပေးခြင်း (0 Firebase Read/Write/Bandwidth)
      if (GAS_AUTO_DELETE_URL) {
        try {
          await fetch(GAS_AUTO_DELETE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
              secret: AUTO_DELETE_SECRET,
              action: 'sync_show_links',
              show_id: show.id || movieId,
              title_en: show.title_en || '',
              title_mm: show.title_mm || '',
              category: show.category || 'All',
              series_type: show.seriesType || 'long',
              total_episodes: show.totalEpisodes ?? (show.episodes ? show.episodes.length : 0),
              website_url: `https://jbsehunjae.com/?show=${show.id || movieId}`,
              updated_at: show.updatedAt,
              episodes: (show.episodes || []).map((epItem: any, idx: number) => ({
                epLabel: epItem?.epLabel || `EP ${idx + 1}`,
                links: Array.isArray(epItem?.links) ? epItem.links : []
              }))
            })
          });
        } catch (syncErr) {
          console.error("5-in-1 Episode Link Sync error:", syncErr);
        }
      }

      await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: ADMIN_GROUP_ID, text: `✅ Auto-Link ဝင်ပြီး: [${show.title_mm || show.title_en || movieId}] - EP ${epNumber}` })
      });

      console.log(`Auto-linked ${movieId} Episode ${epNumber} successfully`);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, error: 'Server Error' }, { status: 500 });
  }
}