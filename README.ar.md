<div dir="rtl">

# RetroVM

[English](README.md) · [Türkçe](README.tr.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Nederlands](README.nl.md) · [Azərbaycanca](README.az.md) · **العربية**

**مدير أجهزة افتراضية مبني على QEMU بمظهر كلاسيكي (Platinum)** — *by KAE Labs*

![RetroVM](screens/tanitim.gif)

RetroVM مدير أجهزة افتراضية لنظام Windows على غرار VirtualBox. يستخدم [QEMU](https://www.qemu.org/) لمحاكاة حقيقية، وواجهته مستوحاة من أسطح المكتب الكلاسيكية في أواخر التسعينيات، بخط بكسلي ونوافذ على طراز Mac. يشغّل Windows وLinux وBSD وDOS وMac OS الكلاسيكي وmacOS وأنظمة التشغيل الخاصة بك.

## الميزات

- **مدير على شكل سطح مكتب:** تظهر الأجهزة الافتراضية كأيقونات مع صورة مصغّرة حية للشاشة؛ نظّمها بالمجلدات والتسميات الملونة، وابحث فيها (Ctrl+F)، واختر أيقونات صغيرة / متوسطة / كبيرة، وحدّد عدة أجهزة معًا.
- **مساعد خطوة بخطوة** بقيم مناسبة لكل نظام (تفعيل TPM 2.0 وSecure Boot تلقائيًا لـWindows 11) ومنزلق ذاكرة بمناطق ملونة.
- **تنزيل أنظمة مجانية:** أحدث إصدارات Ubuntu وDebian وFedora وAlpine وFreeBSD وTiny Core وFreeDOS من خوادمها الرسمية.
- **بنى متعددة:** x86_64 / i386 وARM64 وRISC-V وPowerPC (Mac OS 9 / OS X 10.4) وMacintosh 68k (بملف ROM الخاص بك)؛ وضيوف macOS مع OpenCore.
- **عتاد كلاسيكي:** Sound Blaster 16 + AdLib وVGA من Cirrus Logic ومشغّل أقراص مرنة ومعالجات Pentium / 486.
- **لنظامك الخاص:** إقلاع مباشر للنواة، وصور إقلاع خام، ووحدة تحكم تسلسلية، وخادم GDB.
- **نافذة الجهاز:** حركة إقلاع، وتحجيم (ملاءمة / 1x / 2x / تلقائي)، وتأثير CRT، وملء الشاشة، ونافذة صغيرة تبقى دائمًا في المقدمة، وأضواء حالة قابلة للنقر، ومدة التشغيل في شريط العنوان، وقائمة المفاتيح (Ctrl+Alt+Del، مفتاح Windows…).
- **ثلاث طرق للإغلاق:** حفظ الحالة، أو إرسال إشارة إيقاف التشغيل، أو فصل القابس. وإذا تعطّل QEMU تعرض شاشة خطأ كلاسيكية إعادة التشغيل.
- **اللقطات:** شجرة لقطات للعودة أو الحذف، مع لقطات تلقائية مجدولة. استنساخ الأجهزة، وتكبير الأقراص، واستخدام أقراص VDI / VMDK / VHD / VHDX / IMG مباشرة.
- **المشاركة:** مجلدات مشتركة، وإرسال الملفات بالسحب والإفلات، وحافظة مشتركة؛ وإضافات الضيف مع برامج إعداد بعشر لغات.
- **قابلية النقل:** حزم `.retrovm` (تُفتح بنقرة مزدوجة)، واستيراد/تصدير **OVA** لـVirtualBox وVMware، واستيراد تلقائي لأجهزة VirtualBox لديك.
- **الأمان:** تشفير القرص (qcow2 + LUKS) مع طلب كلمة المرور عند التشغيل، وقفل اختياري للتطبيق.
- **الجدولة:** تشغيل الأجهزة أو إيقافها أو حفظها أو التقاط لقطات لها في أوقات محددة؛ ويمكن أن يبدأ RetroVM عند تسجيل الدخول ويستمر في علبة النظام.
- **اختصارات على سطح المكتب** تفتح الجهاز مباشرة.
- **التسجيل:** صور الشاشة (PNG) والفيديو (WebM) وGIF بنقرة واحدة.
- **مراقب النشاط** برسوم بيانية حية للمعالج والذاكرة والقرص لكل جهاز.
- **السمات:** Platinum وPlatinum الداكن والفسفور الأخضر والتباين العالي، مع لون تمييز مخصص؛ تُختار عند أول تشغيل.
- **10 لغات** مع تخطيط معكوس بالكامل للعربية؛ والمثبّت وسطر الأوامر وإضافات الضيف مترجمة أيضًا، ويمكن إضافة لغات أخرى عبر الإضافات. خيار العبرية في القائمة ليس لغة بل موقف: **Free Palestine** 🇵🇸
- **الإضافات والمتجر:** سمات وملفات تعريف لأنظمة التشغيل وحزم لغات وأدوات وإصلاحات للواجهة، تُدرج تلقائيًا من مستودعات GitHub ذات الموضوع `retrovm-eklenti`. الإضافات التي تشغّل شيفرة تعمل في بيئة معزولة وتطلب الإذن.
- **إمكانية الوصول:** استخدام كامل بلوحة المفاتيح (قوائم F10)، وتسميات لقارئات الشاشة، وحجم النص، وتلميحات البالون.
- **سطر الأوامر:** يتحكم `retrovm` في الأجهزة، بما فيها المفتوحة في التطبيق.
- **تحديثات تلقائية** عبر GitHub Releases.

## لقطات الشاشة

| | |
|---|---|
| ![45-ilk-acilis-tema](screens/45-ilk-acilis-tema.png) | ![05-canli-simge](screens/05-canli-simge.png) |
| ![04-vm-alpine](screens/04-vm-alpine.png) | ![08-kapat-diyalog](screens/08-kapat-diyalog.png) |
| ![10a-os-katalog](screens/10a-os-katalog.png) | ![20-etkinlik-monitoru](screens/20-etkinlik-monitoru.png) |
| ![54-anlik-goruntu-agaci](screens/54-anlik-goruntu-agaci.png) | ![29-zamanlama](screens/29-zamanlama.png) |
| ![33-magaza](screens/33-magaza.png) | ![57-arama-kucuk-simge](screens/57-arama-kucuk-simge.png) |
| ![21-tema-karanlik](screens/21-tema-karanlik.png) | ![22-tema-fosfor](screens/22-tema-fosfor.png) |
| ![43-dil-ar](screens/43-dil-ar.png) | ![41-ibranice-free-palestine](screens/41-ibranice-free-palestine.png) |

## التنزيل

الحزم الجاهزة لـWindows موجودة في صفحة [Releases](https://github.com/KAEGameLab/kae-retrovm/releases):

- `RetroVM-Kurulum-<الإصدار>.exe` — معالج التثبيت (اختصار على سطح المكتب، تحديثات تلقائية)
- `RetroVM-Tasinabilir-<الإصدار>.exe` — دون تثبيت، ويعمل أيضًا من ذاكرة USB

تتضمن الحزمتان QEMU؛ لا حاجة لتثبيت أي شيء آخر.

## البدء

1. افتح RetroVM واختر سمة.
2. انقر نقرًا مزدوجًا على **جهاز جديد** على سطح المكتب (أو Ctrl+N).
3. اختر نظامًا أو نزّل نظامًا مجانيًا عبر **تنزيل نظام تشغيل مجاني**.
4. أكمل المساعد وانقر نقرًا مزدوجًا على أيقونة الجهاز لتشغيله.
5. انقر داخل الشاشة لاستخدام الجهاز؛ واضغط **Ctrl الأيمن** لتحرير لوحة المفاتيح والفأرة.

## سطر الأوامر

يُثبَّت من **المساعدة ← تثبيت أداة سطر الأوامر**. تعمل أسماء الأوامر بالتركية والإنجليزية (`list` و`start` و`shutdown`…).

```bash
retrovm liste
```

```bash
retrovm baslat "Windows 11"
```

```bash
retrovm kapat "Windows 11" --bekle
```

## التطوير

المتطلبات: Node.js 20+ وQEMU على النظام (للتطوير فقط؛ حزم الإصدار تتضمن QEMU).

```bash
npm install
```

```bash
npm start
```

```bash
npm test
```

لنشر إصدار جديد، ارفع رقم الإصدار وادفع الوسم؛ يبني GitHub Actions حزم Windows ويضعها في Releases:

```bash
npm version major
```

```bash
git push --follow-tags
```

دليل الإضافات: [docs/EKLENTI.md](docs/EKLENTI.md) · جميع قرارات التصميم: [KARARLAR.md](KARARLAR.md)

## ملاحظات

- **التسريع العتادي:** على Windows يجب تفعيل «Windows Hypervisor Platform» (WHPX)؛ وإن كان معطّلًا يوضح RetroVM طريقة تفعيله. يستخدم Linux ‏KVM ويستخدم macOS ‏Hypervisor.framework.
- **ضيوف macOS:** توفّر أنت محمّل الإقلاع OpenCore ومفتاح SMC. ترخيص Apple يسمح بالأجهزة الافتراضية لنظام macOS على عتاد Apple فقط.
- **Macintosh 68k:** توفّر أنت ملف ROM الخاص بـQuadra 800.

## الترخيص

GPL-2.0 — راجع [LICENSE](LICENSE). تُوزَّع QEMU وnoVNC ‏(MPL-2.0) وPixelify Sans ‏(OFL-1.1) بتراخيصها الخاصة.


</div>
