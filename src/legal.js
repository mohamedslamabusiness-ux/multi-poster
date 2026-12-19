// صفحتي سياسة الخصوصية والشروط — مفتوحين من غير دخول، عشان تيك توك وMeta وجوجل بيطلبوا لينكاتهم.
// الصفحة بالإنجليزي الأول (اللي المراجعين بيقروه) وبعدها العربي.
import { config } from './config.js';

const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function contactLine(lang) {
  const email = config.contactEmail;
  if (!email) return '';
  const a = `<a href="mailto:${esc(email)}">${esc(email)}</a>`;
  return lang === 'en' ? `<p>Contact: ${a}</p>` : `<p>للتواصل: ${a}</p>`;
}

const PAGES = {
  privacy: {
    title: 'Privacy Policy — Octopus',
    en: () => `
      <h1>Privacy Policy</h1>
      <p class="muted">Octopus is a private publishing tool. It uploads a video once and posts it to Facebook, Instagram, TikTok and YouTube on behalf of the accounts its owner connects.</p>
      <h2>What we store</h2>
      <ul>
        <li><b>Connected accounts:</b> the account or page name, its ID, and the access tokens the platform returns when you connect it.</li>
        <li><b>Posts:</b> the caption, the settings you chose, the scheduled time, and the result on each platform (status and link).</li>
        <li><b>Videos:</b> kept on the server only until they are posted. A video is deleted after it is posted successfully to every platform you chose.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to publish the videos you ask the tool to publish, to the accounts you chose, and to show you the result. We read your basic profile (name and ID) to show which account is connected.</p>
      <h2>Sharing</h2>
      <p>We do not sell or share your data. Videos and captions are sent only to the platform you publish to (Meta, TikTok or Google). We do not use your data for advertising or analytics.</p>
      <h2>Where it is kept</h2>
      <p>On the tool's own server. Access to the tool is protected by a password.</p>
      <h2>Deleting your data</h2>
      <ul>
        <li>Remove an account from the Accounts page in the tool: its tokens are deleted right away.</li>
        <li>You can also revoke access at any time from the platform: Facebook (Settings → Business integrations), TikTok (Settings → Security → Manage app permissions) or Google (myaccount.google.com/permissions).</li>
        <li>Delete a post from the Posts page to remove its record. This does not remove it from the platforms.</li>
      </ul>
      <h2>Google user data</h2>
      <p>Octopus's use of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements. It only uploads videos to the YouTube channel you choose and reads that channel's name.</p>
      ${contactLine('en')}`,
    ar: () => `
      <h1>سياسة الخصوصية</h1>
      <p class="muted">Octopus أداة نشر خاصة: بترفع الفيديو مرة واحدة وبتنشره على فيسبوك وإنستجرام وتيك توك ويوتيوب، على الحسابات اللي صاحب الأداة بيربطها.</p>
      <h2>بنحفظ إيه</h2>
      <ul>
        <li><b>الحسابات المربوطة:</b> اسم الحساب أو الصفحة، والـ ID بتاعه، وتوكنات الدخول اللي المنصة بتديها لما تربطه.</li>
        <li><b>البوستات:</b> الكابشن، والإعدادات اللي اخترتها، ومعاد النشر، ونتيجة النشر على كل منصة (الحالة واللينك).</li>
        <li><b>الفيديوهات:</b> بتفضل على السيرفر لحد ما تتنشر بس، وبتتمسح لما تتنشر بنجاح على كل المنصات اللي اخترتها.</li>
      </ul>
      <h2>بنستخدمها في إيه</h2>
      <p>عشان ننشر الفيديوهات اللي بتطلب نشرها، على الحسابات اللي اخترتها، ونوريك النتيجة بس. وبنقرا الاسم والـ ID عشان نعرض أنهي حساب مربوط.</p>
      <h2>المشاركة</h2>
      <p>مش بنبيع ولا بنشارك بياناتك. الفيديو والكابشن بيتبعتوا بس للمنصة اللي بتنشر عليها (Meta أو TikTok أو Google). ومش بنستخدم بياناتك في إعلانات أو إحصائيات.</p>
      <h2>بتتحفظ فين</h2>
      <p>على سيرفر الأداة نفسها، والدخول عليها بكلمة سر.</p>
      <h2>مسح بياناتك</h2>
      <ul>
        <li>شيل الحساب من صفحة الحسابات في الأداة، وتوكناته بتتمسح علطول.</li>
        <li>وتقدر كمان تلغي الصلاحية في أي وقت من المنصة نفسها: فيسبوك (Settings ← Business integrations)، أو تيك توك (Settings ← Security ← Manage app permissions)، أو جوجل (myaccount.google.com/permissions).</li>
        <li>امسح البوست من صفحة البوستات عشان سجله يتمسح. ده مش بيمسحه من المنصات.</li>
      </ul>
      ${contactLine('ar')}`,
  },
  terms: {
    title: 'Terms of Service — Octopus',
    en: () => `
      <h1>Terms of Service</h1>
      <p class="muted">Octopus is a private tool for its owner and the people they authorize. By using it you agree to these terms.</p>
      <h2>Use</h2>
      <ul>
        <li>Connect only accounts and pages you own or are authorized to manage.</li>
        <li>You are responsible for the videos and captions you publish, and for following the terms and community guidelines of Facebook, Instagram, TikTok and YouTube.</li>
        <li>Do not use the tool to post spam, illegal content or content you do not have the rights to.</li>
      </ul>
      <h2>Platforms</h2>
      <p>Publishing depends on each platform's API, limits and approval. A platform may reject, delay or limit a post. Octopus is not affiliated with or endorsed by Meta, TikTok or Google.</p>
      <h2>No warranty</h2>
      <p>The tool is provided as is, without warranty. We are not liable for lost posts, missed schedules or actions taken by the platforms.</p>
      <h2>Changes</h2>
      <p>These terms may change. The current version is always on this page.</p>
      ${contactLine('en')}`,
    ar: () => `
      <h1>شروط الاستخدام</h1>
      <p class="muted">Octopus أداة خاصة لصاحبها وللناس اللي هو بيسمحلهم. استخدامك ليها معناه إنك موافق على الشروط دي.</p>
      <h2>الاستخدام</h2>
      <ul>
        <li>اربط بس الحسابات والصفحات اللي بتاعتك أو اللي مسموحلك تديرها.</li>
        <li>أنت مسؤول عن الفيديوهات والكابشنات اللي بتنشرها، وعن إنك تلتزم بشروط وقواعد فيسبوك وإنستجرام وتيك توك ويوتيوب.</li>
        <li>متستخدمش الأداة في سبام أو محتوى مخالف للقانون أو محتوى مش من حقك.</li>
      </ul>
      <h2>المنصات</h2>
      <p>النشر بيعتمد على الـ API بتاع كل منصة وحدودها وموافقتها. المنصة ممكن ترفض بوست أو تأخره أو تحدده. وOctopus ملهاش علاقة رسمية بـ Meta أو TikTok أو Google.</p>
      <h2>من غير ضمان</h2>
      <p>الأداة متاحة زي ما هي من غير ضمان. ومش مسؤولين عن بوستات ضاعت أو مواعيد اتأخرت أو قرارات المنصات.</p>
      <h2>التعديلات</h2>
      <p>الشروط دي ممكن تتغير، وآخر نسخة دايمًا على الصفحة دي.</p>
      ${contactLine('ar')}`,
  },
};

export function legalPage(name) {
  const p = PAGES[name];
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${p.title}</title>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600&family=Inter:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="/style.css">
</head>
<body class="legal">
  <main class="legal-wrap">
    <nav class="legal-nav"><b>Octopus</b><span><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></span></nav>
    <article class="card" lang="en" dir="ltr">${p.en()}</article>
    <article class="card" lang="ar" dir="rtl">${p.ar()}</article>
  </main>
</body>
</html>`;
}
