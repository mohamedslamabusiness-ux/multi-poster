// الوضع الفاتح/الداكن واللغة (عربي/إنجليزي).
// الصفحات مكتوبة بالعربي، ولما تختار English بنترجم النصوص اللي بتظهر على الشاشة من القاموس ده.
(function () {
  const root = document.documentElement;
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  };

  /* ---------- القاموس ---------- */
  const EN = {
    // عام
    'Octopus': 'Octopus',
    'فيسبوك': 'Facebook', 'إنستجرام': 'Instagram', 'تيك توك': 'TikTok', 'يوتيوب شورتس': 'YouTube Shorts', 'يوتيوب': 'YouTube',
    'فيسبوك + إنستجرام': 'Facebook + Instagram', 'فيسبوك وإنستجرام': 'Facebook & Instagram',
    'المنصات': 'Platforms', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    'الوضع الفاتح أو الداكن': 'Light or dark mode', 'غيّر اللغة': 'Change language',
    // الصفحة الرئيسية
    'بوست جديد': 'New post',
    'ارفع الفيديو مرة واحدة، وسيب Octopus يمد أذرعه وينشره على كل المنصات.': 'Upload your video once, and let Octopus reach out and post it everywhere.',
    'الفيديو': 'Video', 'اسحب الفيديو هنا أو دوس للاختيار': 'Drag your video here or click to choose', 'MP4 أو MOV · رأسي 9:16': 'MP4 or MOV · vertical 9:16',
    'الكابشن': 'Caption', 'اكتب الكابشن والهاشتاجات…': 'Write your caption and hashtags…',
    'الكابشن ده بيتنشر على كل المنصات. لكابشن مختلف لكل منصة، اختار "مخصص لكل منصة" تحت.': 'This caption goes to every platform. For a different caption per platform, choose "Custom per platform" below.',
    'هتنشر فين؟': 'Where to post?', 'اختار الكلاينت…': 'Choose a client…', 'دوّر على كلاينت…': 'Search clients…', 'دوّر على كلاينت': 'Search clients',
    'حساباتي': 'My accounts', 'مفيش كلاينت بالاسم ده.': 'No client with that name.', 'اربط حساباتك الأول من "الحسابات"': 'Connect your accounts first under "Accounts"',
    'حساب': 'account', 'حسابات': 'accounts', 'هتنشر على': 'Posting to', 'هتنشر على:': 'Posting to:', 'صفحة': 'Page', 'مش مربوط بيها إنستجرام': 'has no Instagram linked',
    'اختار منصة واحدة على الأقل.': 'Pick at least one platform.', 'اختار منصة واحدة على الأقل': 'Pick at least one platform',
    'الإعدادات': 'Settings', 'نوع الإعدادات': 'Settings type', 'سريع': 'Quick', 'مخصص لكل منصة': 'Custom per platform', 'ناقص حاجة': 'Something is missing',
    // السريع
    'نفس الكابشن ونفس الإعدادات على كل المنصات. لو عايز كابشن أو إعداد مختلف لمنصة، اختار "مخصص لكل منصة".': 'Same caption and settings on every platform. For a different caption or setting on one platform, choose "Custom per platform".',
    'مين يشوف الفيديو؟': 'Who can watch?', 'عام': 'Public', 'أنا بس': 'Only me',
    'على تيك توك ويوتيوب. فيسبوك وإنستجرام بيتنشروا عام دايمًا.': 'Applies to TikTok and YouTube. Facebook and Instagram always post publicly.',
    'الفيديو معمول للأطفال': 'Made for kids', 'يوتيوب لازم يعرف. سيبها مقفولة لو المحتوى للكبار أو للكل.': 'YouTube requires this. Leave it off if the video is for adults or everyone.',
    'ريل بيتنشر علطول': 'Reel, posted right away', 'ريل ويظهر في الفيد': 'Reel, also shown in the feed', 'نشر مباشر، والتعليقات مفتوحة': 'Direct post, comments on',
    'العنوان:': 'Title:', 'العنوان هيتاخد من أول سطر في الكابشن': 'The title comes from the first line of the caption',
    'الحساب ده مش بيسمح بالنشر العام. اختار "أنا بس" أو الإعدادات المخصصة': 'This account can\'t post publicly. Choose "Only me" or custom settings',
    'الحساب ده مش بيسمح بـ "أنا بس". اختار "عام" أو الإعدادات المخصصة': 'This account can\'t post as "Only me". Choose "Public" or custom settings',
    // المخصص
    'الكابشن والإعدادات': 'Caption & settings', 'كابشن واحد بيتنشر على كل المنصات.': 'One caption, posted to every platform.',
    'اختار المنصات الأول، وبعدين اكتب الكابشن والإعدادات لكل منصة.': 'Pick the platforms first, then write the caption and settings for each one.',
    'الوصف': 'Description', 'وصف الشورت والهاشتاجات…': 'Short description and hashtags…',
    'كابشن خاص بالمنصة دي': 'Caption for this platform', '(اختياري — لو فاضي هيستخدم الكابشن الأساسي)': '(optional — leave empty to use the main caption)',
    'الكابشن الأساسي': 'Main caption', '(اختياري)': '(optional)',
    'نوع النشر:': 'Post type:', 'انشر ريل': 'Post a Reel', 'احفظه مسودة': 'Save as draft', 'عنوان الريل': 'Reel title', 'عنوان يظهر مع الريل': 'A title shown with the Reel',
    'الريل هيتحفظ مسودة على الصفحة، وتقدر تراجعه وتنشره من Meta Business Suite.': 'The Reel is saved as a draft on the Page. Review and publish it from Meta Business Suite.',
    '⚠️ ريلز فيسبوك أقصاها 90 ثانية': '⚠️ Facebook Reels are 90 seconds max', 'ريلز فيسبوك أقصاها 90 ثانية': 'Facebook Reels are 90 seconds max',
    'انشره كـ Trial Reel': 'Post as a Trial Reel', 'بيظهر الأول للناس اللي مش متابعينك، عشان تجرّب المحتوى من غير ما يبان لمتابعينك': 'Shown to non-followers first, so you can test content without your followers seeing it',
    'أنا هقرر من التطبيق أنشره للمتابعين ولا لأ': 'I\'ll decide in the app whether to share it with followers', 'انشره للمتابعين لوحده لو أداؤه كويس': 'Share it with followers automatically if it performs well',
    'لازم الحساب يكون Professional وإنستجرام فاتحله خاصية Trial Reels.': 'The account must be Professional and have Trial Reels enabled by Instagram.',
    'اعرضه في الفيد كمان': 'Also show in the feed', 'الريل يظهر في البروفايل والفيد مش في تاب الريلز بس': 'The Reel shows on the profile grid and feed, not only the Reels tab',
    '(اختياري — لحد 3 حسابات، افصل بينهم بمسافة)': '(optional — up to 3 accounts, separated by spaces)',
    'صورة الغلاف من الثانية:': 'Cover frame at second:', 'سيبها فاضية عشان إنستجرام يختار': 'Leave empty to let Instagram choose',
    'إنستجرام بيسمح بـ 3 Collaborators بس': 'Instagram allows only 3 collaborators',
    'بيجيب بيانات الحساب': 'Loading account info', 'بيجيب بيانات الحساب من تيك توك…': 'Loading account info from TikTok…',
    'طريقة النشر:': 'Posting method:', 'انشر مباشرة': 'Post directly', 'ابعته مسودة لتطبيق تيك توك': 'Send as a draft to the TikTok app',
    'الفيديو هيوصلك إشعار في تطبيق تيك توك، تكمّل منه وتدوس نشر. دي الطريقة اللي بتنشر عام لحد ما تيك توك يوافق على التطبيق.': 'You\'ll get a notification in the TikTok app to finish and post. This is how to post publicly until TikTok approves the app.',
    'اختار…': 'Choose…', 'الكل': 'Everyone', 'الأصدقاء': 'Friends', 'المتابعين': 'Followers', 'أنا بس (Private)': 'Only me (Private)',
    'السماح بـ:': 'Allow:', 'التعليقات': 'Comments', 'صاحب الحساب قافل الخاصية دي من إعدادات تيك توك': 'The account owner turned this off in TikTok settings',
    'الفيديو ده بيروّج لبراند أو منتج أو خدمة': 'This video promotes a brand, product or service',
    'براندك أنت — هيظهر عليه "Promotional content"': 'Your own brand — labeled "Promotional content"',
    'محتوى مدفوع لبراند تاني — هيظهر عليه "Paid partnership"': 'Paid content for another brand — labeled "Paid partnership"',
    'اختار واحد على الأقل': 'Choose at least one', 'اختار مين يشوف الفيديو': 'Choose who can watch', 'اختار نوع الإعلان': 'Choose the ad type',
    'ممكن ياخد كام دقيقة لحد ما الفيديو يظهر على الحساب.': 'It can take a few minutes for the video to appear on the account.',
    'الفيديو أطول من المسموح للحساب ده': 'The video is longer than this account allows',
    'عنوان الشورت': 'Short title', '(أقصاه 100 حرف)': '(100 characters max)', 'عنوان الفيديو على يوتيوب': 'Video title on YouTube',
    'مين يشوفه؟': 'Visibility:', 'عام (Public)': 'Public', 'باللينك بس (Unlisted)': 'Unlisted', 'خاص (Private)': 'Private',
    'الفيديو معمول للأطفال؟': 'Made for kids?', 'لا': 'No', 'أيوه': 'Yes', 'ضيف #Shorts للوصف': 'Add #Shorts to the description', 'وصف خاص بيوتيوب': 'YouTube description',
    'اكتب عنوان للشورت': 'Write a title for the Short', 'حدد هل الفيديو معمول للأطفال': 'Say whether the video is made for kids',
    'بالنشر على تيك توك، أنت موافق على': 'By posting to TikTok, you agree to TikTok\'s', 'الخاصة بتيك توك.': '.', 'و': 'and',
    // إمتى
    'إمتى؟': 'When?', 'انشر دلوقتي': 'Post now', 'حدد معاد': 'Schedule', 'معاد النشر': 'Post time', 'انشر': 'Post',
    // الحسابات والبوستات
    'الحسابات': 'Accounts', '+ فيسبوك وإنستجرام': '+ Facebook & Instagram', '+ تيك توك': '+ TikTok', '+ يوتيوب': '+ YouTube', '+ إنستجرام': '+ Instagram',
    'اربط حساباتك وحسابات الكلاينتس. كل حساب بيتربط مرة واحدة بس، وبعدين تكتب اسم الكلاينت جنبه.': 'Connect your accounts and your clients\'. Each account connects once; then type the client\'s name next to it.',
    'اسم الكلاينت': 'Client name', 'اكتب اسم الكلاينت عشان الحسابات تتجمّع تحته': 'Type the client name to group accounts under it', 'شيل الحساب': 'Remove account',
    'تشيل الحساب ده من التول؟': 'Remove this account from the tool?',
    'البوستات': 'Posts', 'لسه منزلتش حاجة.': 'Nothing posted yet.', 'Octopus مستني أول فيديو.': 'Octopus is waiting for your first video.',
    'مستني': 'Waiting', 'في الطابور': 'Queued', 'شغال': 'Running', 'اتنشر': 'Published', 'فشل': 'Failed',
    'افتح': 'Open', 'جرّب تاني على اللي فشل': 'Retry failed', 'مسح': 'Delete', 'تمسح البوست ده من القائمة؟ (مش هيتمسح من المنصات)': 'Delete this post from the list? (It stays on the platforms)',
    'حساب اتشال': 'Removed account', 'قناة اتشالت': 'Removed channel',
    'ارفع الفيديو الأول': 'Upload the video first', 'حدد معاد النشر': 'Pick a post time', 'Octopus بيرفع…': 'Octopus is uploading…',
    'تمام، البوست اتجدول': 'Done, the post is scheduled', 'Octopus بدأ ينشر، وتقدر تتابع كل منصة هنا': 'Octopus started posting. Follow each platform here.',
    'حصل خطأ في الرفع': 'Upload failed', 'محتاج تسجل دخول': 'You need to log in', 'خطأ': 'Error',
    '⚠️ الفيديو مش رأسي 9:16': '⚠️ The video isn\'t vertical 9:16', 'الفيديو مش رأسي 9:16': 'The video isn\'t vertical 9:16', 'ميجا': 'MB', 'ثانية': 'sec',
    'اتربط حساب تيك توك': 'TikTok account connected', 'اتربطت قناة يوتيوب': 'YouTube channel connected', 'اتربط': 'Connected',
    'في الإعدادات — الخطوات في README.': 'in the settings — steps in the README.', 'لسه محتاج تحط بيانات': 'You still need to add the details for',
    // الشريط الجانبي وصفحة البوستات والحسابات
    'التنقل': 'Navigation', 'ربط حساب': 'Connect an account', 'اربط أول حساب': 'Connect your first account', '+ ربط': '+ Connect',
    'كل اللي نزل وكل اللي متجدول، وحالة كل منصة لوحدها.': 'Everything posted and scheduled, with the status of each platform.',
    'اربط حساباتك وحسابات الكلاينتس، واكتب اسم الكلاينت جنب كل حساب عشان يتجمعوا تحته.': 'Connect your accounts and your clients\', then type the client name next to each account to group them.',
    'الصفحات وحسابات إنستجرام المربوطة بيها، في مرة واحدة.': 'Pages and their linked Instagram accounts, in one go.', 'كل حساب بيتربط لوحده.': 'Each account connects separately.', 'اختار حساب جوجل والقناة.': 'Pick the Google account and channel.',
    'فلتر البوستات': 'Filter posts', 'متجدول': 'Scheduled', 'فيه مشكلة': 'Needs attention', 'بينشر دلوقتي': 'Posting now', 'بينشر': 'Posting', 'اتنشر جزئيًا': 'Partly published',
    'مفيش بوستات هنا.': 'No posts here.',
    // الدخول
    'دخول — Octopus': 'Log in — Octopus', 'أهلًا بيك في Octopus': 'Welcome to Octopus', 'اكتب كلمة السر عشان تدخل على التول.': 'Enter your password to continue.',
    'كلمة السر': 'Password', 'دخول': 'Log in', 'كلمة السر غلط، جرّب تاني.': 'Wrong password, try again.', 'محاولات كتير غلط. استنى ربع ساعة وجرّب تاني.': 'Too many wrong attempts. Wait 15 minutes and try again.',
    // رسايل السيرفر وحالات النشر
    'بيبدأ': 'Starting', 'بيبدأ الرفع': 'Starting upload', 'بيرفع الفيديو': 'Uploading video', 'بيحفظ المسودة': 'Saving draft', 'بينشر': 'Publishing',
    'فيسبوك بيعالج الفيديو': 'Facebook is processing the video', 'فيسبوك رفض الفيديو': 'Facebook rejected the video',
    'اتحفظ مسودة — تقدر تنشره من Meta Business Suite': 'Saved as a draft — publish it from Meta Business Suite',
    'الصفحة دي مش مربوط بيها حساب إنستجرام Business/Creator': 'This Page has no linked Instagram Business/Creator account',
    'بيجهز الريل': 'Preparing the Reel', 'إنستجرام بيعالج الفيديو': 'Instagram is processing the video', 'إنستجرام اتأخر جدًا في معالجة الفيديو': 'Instagram took too long to process the video',
    'اتنشر كـ Trial Reel (بيظهر لغير المتابعين الأول)': 'Posted as a Trial Reel (shown to non-followers first)',
    'حساب تيك توك اتشال من التول': 'The TikTok account was removed', 'قناة اليوتيوب اتشالت من التول': 'The YouTube channel was removed', 'الصفحة اتشالت من التول': 'The Page was removed',
    'ملف الفيديو مش موجود': 'The video file is missing', 'التول اتقفلت أثناء النشر — جرّب تاني': 'The tool stopped while posting — try again',
    'لازم تحط META_APP_ID و META_APP_SECRET في ملف .env الأول (شوف README).': 'Set META_APP_ID and META_APP_SECRET first (see README).',
    'لازم تحط TIKTOK_CLIENT_KEY و TIKTOK_CLIENT_SECRET في ملف .env الأول (شوف README).': 'Set TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET first (see README).',
    'لازم تحط GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في الإعدادات الأول (شوف README).': 'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first (see README).',
    'طلب الدخول انتهى، جرّب تاني': 'The login request expired, try again', 'إلغيت ربط يوتيوب': 'You cancelled connecting YouTube',
    'مش موجودة': 'not found', 'مش موجود': 'not found', 'ارفع فيديو (MP4 أو MOV)': 'Upload a video (MP4 or MOV)',
    'حساب تيك توك مش موجود': 'TikTok account not found', 'قناة اليوتيوب مش موجودة': 'YouTube channel not found', 'حساب مش موجود': 'Account not found', 'منصة مش مدعومة': 'Unsupported platform',
    'معاد النشر مش صحيح': 'Invalid post time', 'معاد النشر فات': 'That post time has passed', 'وصف يوتيوب': 'YouTube description',
    'البوست شغال دلوقتي': 'The post is running now', 'البوست مش متجدول': 'The post isn\'t scheduled', 'استنى لحد ما النشر يخلص': 'Wait until posting finishes', 'الفيديو أكبر من 1 جيجا': 'The video is larger than 1 GB',
    'التطبيق لسه ما عدّاش مراجعة تيك توك: النشر المباشر بيشتغل بس لو حساب تيك توك نفسه Private. استخدم "ابعته مسودة" لحد ما المراجعة تخلص.': 'The app hasn\'t passed TikTok review yet: direct posting only works if the TikTok account itself is private. Use "Send as a draft" until review is done.',
    'الحساب ده وصل لأقصى عدد بوستات النهارده على تيك توك، جرّب بكرة.': 'This account hit today\'s TikTok post limit. Try tomorrow.',
    'تيك توك موقف النشر على الحساب ده.': 'TikTok has blocked posting on this account.',
    'التطبيق وصل لأقصى عدد مستخدمين في اليوم (قبل المراجعة: 5 مستخدمين في اليوم).': 'The app hit its daily user limit (5 users a day before review).',
    'اختيار "مين يشوف الفيديو" مش متاح للحساب ده.': 'That visibility option isn\'t available for this account.',
    'لازم تربط حساب تيك توك تاني (الدخول انتهى).': 'Reconnect the TikTok account (login expired).', 'لازم تربط حساب تيك توك ده تاني (الدخول انتهى).': 'Reconnect this TikTok account (login expired).',
    'الحساب ما وافقش على صلاحية النشر. اربطه تاني ووافق على كل الصلاحيات.': 'The account didn\'t grant posting permission. Reconnect and accept all permissions.',
    'صيغة الفيديو مش مقبولة على تيك توك (استخدم MP4 أو MOV).': 'TikTok doesn\'t accept this video format (use MP4 or MOV).',
    'مدة الفيديو مش مقبولة على تيك توك.': 'TikTok doesn\'t accept this video length.', 'الـ frame rate بتاع الفيديو مش مقبول على تيك توك.': 'TikTok doesn\'t accept this frame rate.',
    'أبعاد الفيديو مش مقبولة على تيك توك.': 'TikTok doesn\'t accept these video dimensions.',
    'لازم توافق على صلاحية رفع ونشر الفيديوهات عشان التول تشتغل': 'You must allow uploading and posting videos for the tool to work',
    'اختار طريقة النشر على تيك توك': 'Choose how to post on TikTok', 'لازم تختار مين يشوف الفيديو على تيك توك': 'Choose who can watch on TikTok',
    'لو الفيديو إعلان، اختار "براندك" أو "محتوى مدفوع" أو الاتنين': 'If the video is an ad, choose "Your brand", "Paid content" or both',
    'المحتوى المدفوع (Branded content) مينفعش يبقى "أنا بس"': 'Branded content can\'t be "Only me"',
    'بيجهز المسودة': 'Preparing the draft', 'بيتأكد من إعدادات الحساب': 'Checking account settings', 'بيجهز البوست': 'Preparing the post', 'تيك توك بيعالج الفيديو': 'TikTok is processing the video',
    'اتبعت لتطبيق تيك توك — افتح الإشعارات وكمّل النشر': 'Sent to the TikTok app — open your notifications to finish posting',
    'اتنشر Private (أنا بس)': 'Posted as private (only me)', 'تيك توك اتأخر جدًا في معالجة الفيديو، شيّك على التطبيق': 'TikTok took too long to process the video, check the app',
    'وصلت للحد اليومي بتاع يوتيوب API، جرّب بكرة (الحد بيتجدد كل يوم).': 'You hit the daily YouTube API limit. Try tomorrow (it resets daily).',
    'القناة دي وصلت لأقصى عدد فيديوهات مسموح ترفعه النهارده.': 'This channel hit today\'s upload limit.',
    'حساب جوجل ده مالوش قناة يوتيوب. اعمل قناة الأول من youtube.com.': 'This Google account has no YouTube channel. Create one at youtube.com first.',
    'يوتيوب رفض الطلب. اتأكد إن الحساب ليه صلاحية رفع على القناة.': 'YouTube refused the request. Make sure the account can upload to the channel.',
    'عنوان الفيديو مش مقبول على يوتيوب.': 'YouTube doesn\'t accept this title.', 'الوصف مش مقبول على يوتيوب (أقصاه 5000 حرف).': 'YouTube doesn\'t accept this description (5000 characters max).',
    'لازم تربط قناة اليوتيوب دي تاني (الدخول انتهى).': 'Reconnect this YouTube channel (login expired).', 'لازم تربط قناة اليوتيوب دي تاني (الدخول انتهى أو اتلغى).': 'Reconnect this YouTube channel (login expired or revoked).',
    'لازم توافق على صلاحية رفع الفيديوهات عشان التول تشتغل': 'You must allow uploading videos for the tool to work',
    'جوجل ما بعتش صلاحية دائمة. شيل التول من myaccount.google.com/permissions واربط تاني.': 'Google didn\'t grant lasting access. Remove the tool at myaccount.google.com/permissions and reconnect.',
    'عنوان يوتيوب أقصاه 100 حرف': 'YouTube titles are 100 characters max', 'عنوان يوتيوب مينفعش يكون فيه < أو >': 'YouTube titles can\'t contain < or >',
    'اختار مين يشوف الفيديو على يوتيوب': 'Choose who can watch on YouTube', 'حدد هل الفيديو معمول للأطفال ولا لأ': 'Say whether the video is made for kids',
    'بيجهز الرفع': 'Preparing upload', 'يوتيوب ما رجّعش لينك الرفع': 'YouTube didn\'t return an upload link',
    'ممكن ياخد دقايق لحد ما يوتيوب يخلص المعالجة': 'YouTube may take a few minutes to finish processing', 'اتنشر باللينك بس': 'Posted as unlisted', 'اتنشر Private': 'Posted as private',
    'نسخة تجريبية: الحسابات والنشر هنا وهميين، ومفيش أي حاجة بتتنشر فعلًا. جرّب ترفع فيديو وتنشر.': 'Demo: the accounts and posting here are fake, and nothing is actually posted. Try uploading a video and posting.',
  };

  // نصوص فيها أرقام أو أسماء
  const RULES = [
    [/^(\d+) حسابات?$/, '$1 accounts'],
    [/^بيرفع الفيديو \((\d+)\/(\d+)\)$/, 'Uploading video ($1/$2)'],
    [/^كابشن (.+) أقصاه (\d+) حرف$/, (m, n, l) => `${t(n)} caption is ${l} characters max`],
    [/^صفحة (.+) مش مربوط بيها إنستجرام$/, 'Page $1 has no Instagram linked'],
    [/^اسم المستخدم "(.+)" مش صحيح في إنستجرام$/, 'Username "$1" isn\'t valid on Instagram'],
    [/^(إنستجرام|تيك توك|يوتيوب|فيسبوك) رفض الفيديو: ?(.*)$/, (m, p, r) => `${t(p)} rejected the video${r ? ': ' + r : ''}`],
    [/^منصة مش مدعومة: (.+)$/, 'Unsupported platform: $1'],
    [/^رفع الفيديو على تيك توك فشل \(HTTP (\d+)\)$/, 'Uploading to TikTok failed (HTTP $1)'],
    [/^يوتيوب \((.+)\): (.+)$/, (m, n, e) => `YouTube (${n}): ${t(e)}`],
    [/^(.+): (.+)$/, (m, a, b) => (EN[b] || matchRule(b)) ? `${t(a)}: ${t(b)}` : null],
    [/^الفيديو أطول من المسموح للحساب ده \((\d+) ثانية\)$/, 'The video is longer than this account allows ($1 sec)'],
  ];

  const AR = /[\u0600-\u06FF]/;
  const EDGE = /^([\s·—:،,()⚠️✓✕+•…\-]*)([\s\S]*?)([\s·—:،,()✓✕•…\-]*)$/u;
  let phraseRe = null;
  function matchRule(s) {
    for (const [re, to] of RULES) {
      const m = s.match(re);
      if (!m) continue;
      const out = typeof to === 'function' ? to(...m) : s.replace(re, to);
      if (out != null) return out;
    }
    return null;
  }
  function t(s) {
    if (lang !== 'en' || !s || !AR.test(s)) return s;
    if (EN[s] != null) return EN[s];
    const trimmed = s.trim();
    if (EN[trimmed] != null) return s.replace(trimmed, EN[trimmed]);
    const [, pre, core, post] = trimmed.match(EDGE);
    if (EN[core] != null) return s.replace(trimmed, pre + EN[core] + post);
    const r = matchRule(core);
    if (r != null) return s.replace(trimmed, pre + r + post);
    // آخر حل: نترجم العبارات المعروفة جوه النص
    if (!phraseRe) {
      const keys = Object.keys(EN).filter(k => AR.test(k) && k.length > 2).sort((a, b) => b.length - a.length);
      phraseRe = new RegExp(`(?<![\\u0600-\\u06FF])(${keys.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\u0600-\\u06FF])`, 'g');
    }
    return s.replace(phraseRe, k => EN[k]);
  }

  /* ---------- تطبيق الترجمة على الصفحة ---------- */
  const SKIP = 'script,style,textarea,bdi,[translate="no"]';
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const origText = new Map(); // node -> النص العربي الأصلي
  const origAttr = new Map(); // el -> {attr: value}
  let lang = store.get('lang') === 'en' ? 'en' : 'ar';
  let busy = false;

  function translateNode(n) {
    if (n.nodeType === 3) {
      if (!AR.test(n.nodeValue) || n.parentElement?.closest(SKIP)) return;
      let out = t(n.nodeValue);
      if (/^\s+[.,]/.test(out)) out = out.trimStart();
      if (out !== n.nodeValue) { origText.set(n, n.nodeValue); n.nodeValue = out; }
      return;
    }
    if (n.nodeType !== 1 || n.closest('script,style,bdi,[translate="no"]')) return;
    for (const a of ATTRS) {
      const v = n.getAttribute(a);
      if (!v || !AR.test(v)) continue;
      const out = t(v);
      if (out === v) continue;
      const o = origAttr.get(n) || {}; o[a] = v; origAttr.set(n, o); n.setAttribute(a, out);
    }
    if (n.tagName !== 'TEXTAREA') for (const c of n.childNodes) translateNode(c);
  }
  function translateAll() {
    busy = true;
    translateNode(document.body);
    document.title = t(document.title);
    busy = false;
  }
  function restoreAll() {
    busy = true;
    for (const [n, v] of origText) if (n.isConnected) n.nodeValue = v;
    for (const [el, o] of origAttr) if (el.isConnected) for (const [a, v] of Object.entries(o)) el.setAttribute(a, v);
    origText.clear(); origAttr.clear();
    busy = false;
  }
  const obs = new MutationObserver((muts) => {
    if (lang !== 'en' || busy) return;
    busy = true;
    for (const m of muts) {
      if (m.type === 'characterData') translateNode(m.target);
      else if (m.type === 'attributes') translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
    busy = false;
  });

  function applyLang(next, fire) {
    const titleAr = root.dataset.titleAr || document.title;
    root.dataset.titleAr = titleAr;
    lang = next;
    root.lang = next; root.dir = next === 'en' ? 'ltr' : 'rtl';
    if (next === 'en') translateAll(); else { restoreAll(); document.title = titleAr; }
    document.querySelectorAll('[data-lang-btn]').forEach(b => { b.textContent = next === 'en' ? 'ع' : 'EN'; b.setAttribute('aria-label', next === 'en' ? 'عربي' : 'English'); });
    if (fire) window.dispatchEvent(new Event('langchange'));
  }

  /* ---------- الوضع الفاتح/الداكن ---------- */
  const dark = () => (root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  function syncThemeBtn() {
    document.querySelectorAll('[data-theme-btn]').forEach(b => { b.dataset.mode = dark() ? 'dark' : 'light'; });
  }

  window.i18n = { t: (s) => t(s), get lang() { return lang; } };

  function init() {
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    applyLang(lang, false);
    syncThemeBtn();
    document.querySelectorAll('[data-lang-btn]').forEach(el => el.addEventListener('click', () => {
      const next = lang === 'en' ? 'ar' : 'en';
      store.set('lang', next); applyLang(next, true);
    }));
    document.querySelectorAll('[data-theme-btn]').forEach(el => el.addEventListener('click', () => {
      const next = dark() ? 'light' : 'dark';
      root.dataset.theme = next; store.set('theme', next); syncThemeBtn();
    }));
    matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', syncThemeBtn);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
