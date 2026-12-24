import { PRINT } from '../../config/print.ts';
import { fontById, FONTS } from '../../core/fonts/catalog.ts';
import { MAX_FONT_BYTES } from '../../core/fonts/own.ts';
import type { Words } from './en.ts';

const { bed, bothNozzles, name: printer, amsSlots } = PRINT.printer;
const rules = new Intl.PluralRules('ar');

/** Arabic counts one, two, three to ten, and eleven or more in four different ways. */
function count(n: number, one: string, two: string, few: string, many: string): string {
  switch (rules.select(n)) {
    case 'one':
      return one;
    case 'two':
      return two;
    case 'few':
      return `${n} ${few}`;
    default:
      return `${n} ${many}`;
  }
}

export const ar: Words = {
  app: 'صانع الأسماء',
  mm: 'مم',
  dismiss: 'إخفاء',
  close: 'إغلاق',
  toHome: 'صانع الأسماء، الصفحة الرئيسية',

  home: {
    title: 'صانع الأسماء: أسماء للطباعة ثلاثية الأبعاد',
    headline: 'من اسم مكتوب إلى قطعة ملموسة',
    intro: 'كتابة الاسم بالعربية أو الإنجليزية، ثم اختيار شكله، ثم تنزيل ملف للطابعة ثلاثية الأبعاد.',
    sample: 'ليلى',
    tryIt: 'تجربة اسم',
    start: 'بدء التصميم',
    goOn: 'متابعة',
    products: 'اسم واحد ومنتجات كثيرة',
    productsHint: 'اختيار أي منتج يبدأ التصميم به، ويمكن تغييره في أي وقت.',
    how: 'طريقة العمل',
    steps: [
      { title: 'كتابة الاسم', text: 'اسم واحد أو أكثر، بالعربية أو الإنجليزية أو باللغتين معًا.' },
      { title: 'اختيار الشكل', text: `المنتج والألوان والمقاس، مع ${count(FONTS.length, 'خط واحد', 'خطين', 'خطوط', 'خطًا')} للاختيار منها. كل تغيير يظهر بالأبعاد الثلاثة.` },
      { title: 'التنزيل والطباعة', text: 'ملف 3MF يُفتح في Bambu Studio وألوانه في مكانها، وملف STL للبرامج الأخرى.' },
    ],
    private: 'لا حاجة إلى حساب، ولا يخرج أي اسم أو تصميم من هذا المتصفح إلا عند إرساله.',
  },

  header: {
    designName: 'اسم التصميم',
    nameIt: 'اسم هذا التصميم',
    save: 'حفظ',
    saved: 'محفوظ',
    designs: 'تصاميمي',
    more: 'المزيد',
    fresh: 'تصميم جديد',
    openFile: 'فتح ملف تصميم',
    copyLink: 'نسخ الرابط',
    undo: 'تراجع',
    redo: 'إعادة',
  },

  steps: 'الخطوات',
  tabs: { name: 'الاسم', product: 'المنتج', font: 'الخط', color: 'الألوان', backing: 'الخلفية', download: 'التنزيل' },

  stage: {
    title: 'معاينة ثلاثية الأبعاد',
    loading: 'جارٍ تحميل الخطوط ومحرك العرض',
    empty: 'اكتب اسمًا للبدء',
    unsupported: 'هذا المتصفح لا يعرض النماذج ثلاثية الأبعاد. التصميم وتنزيل الملفات ما زالا ممكنين.',
    views: { standing: 'واقف', angle: 'مائل', top: 'من أعلى' },
    problems: (n) => count(n, 'مشكلة واحدة', 'مشكلتان', 'مشكلات', 'مشكلة'),
  },

  name: {
    one: 'الاسم',
    numbered: (n) => `الاسم ${n}`,
    initial: 'الحرف الكبير',
    add: 'إضافة اسم',
    remove: (name) => `إزالة ${name}`,
    empty: 'فارغ',
    editing: 'التعديل على',
    order: 'ترتيب الكلمات',
    layout: 'توزيع الأسماء',
    layoutHint: 'اختر توزيعًا، ثم اسحب أي اسم على النموذج أو أدره أو غيّر حجمه.',
    position: 'الموضع بدقة',
    across: 'أفقيًا',
    up: 'عموديًا',
    turn: 'الدوران',
  },
  layouts: {
    across: 'فوق الحرف',
    overlap: 'متداخلة',
    cross: 'متقاطعة',
    stack: 'اسم فوق اسم',
    row: 'جنبًا إلى جنب',
  },

  products: {
    stand: 'اسم على قاعدة',
    'two-names': 'اسم بلغتين',
    initial: 'حرف كبير واسم',
    keychain: 'ميدالية مفاتيح',
    plain: 'اسم فقط',
  },
  ring: {
    title: 'الحلقة',
    from: 'مكان التعليق',
    left: 'يسار',
    top: 'أعلى',
    right: 'يمين',
    hole: 'قطر الفتحة',
    wall: 'سماكة الحلقة',
    hint: 'موضع الحلقة محسوب ليبقى الاسم مستويًا عند التعليق.',
  },
  stand: {
    title: 'القاعدة',
    on: 'يقف على',
    plate: 'قاعدة عريضة',
    feet: 'أقدام صغيرة',
    flat: 'حافته نفسها',
    under: 'أقدام تحت',
    underHint: 'الضغط على حرف يضيف قدمًا تحته أو يزيلها. الحرف الذي تحته شيء آخر لا يقبل قدمًا.',
    auto: 'اختيار تلقائي',
    flatHint: 'تُقص أسفل الحروف بشكل مستوٍ دون إضافة شيء. الاسم الذي ينزل منه حرف واحد فقط يحتاج إلى أقدام.',
    depth: 'عمق القاعدة',
    height: 'سماكة القاعدة',
    feetDepth: 'عمق الأقدام',
    feetHeight: 'سماكة الأقدام',
    hint: 'يُطبع مستلقيًا على ظهره، ثم يوقَف بعد الطباعة.',
  },

  font: {
    title: 'الخط',
    size: 'حجم الخط',
    height: 'بروز الحروف',
    begins: 'يبدأ عند',
    beginsHint: 'الصفر هو الخلف. كلما زاد الرقم بدأ الاسم أبعد إلى الأمام، حتى يستقر فوق الاسم الآخر.',
    inAir: 'جزء منه يبدأ في الهواء، فيُطبع على دعامات. ملف 3MF يشغّلها تلقائيًا.',
    spacing: 'المسافات والاتجاه',
    letterSpacing: 'تباعد الحروف',
    joined: 'الحروف العربية المتصلة تبقى متصلة.',
    lineSpacing: 'تباعد الأسطر',
    thicken: 'تسميك الحروف',
    align: 'المحاذاة',
    start: 'البداية',
    center: 'الوسط',
    end: 'النهاية',
    direction: 'الاتجاه',
    auto: 'تلقائي',
    rtl: 'من اليمين إلى اليسار',
    ltr: 'من اليسار إلى اليمين',
    style: 'نوع الخط',
    all: 'الكل',
    uploaded: 'خطوطي',
    missing: 'بعض الحروف غير متوفرة',
    upload: 'رفع خط',
    uploadFile: 'رفع ملف خط',
    licence: 'ملف TTF أو OTF. يجب أن يسمح ترخيص الخط ببيع ما يُصنع به.',
    styles: { naskh: 'نسخ', ruqaa: 'رقعة', kufi: 'كوفي', sans: 'بسيط', serif: 'كلاسيكي', script: 'يدوي', display: 'زخرفي' },
  },

  color: {
    filaments: (n) => count(n, 'لون واحد من الفيلامنت', 'لونان من الفيلامنت', 'ألوان من الفيلامنت', 'لونًا من الفيلامنت'),
    tooMany: `أكثر من ${amsSlots} ألوان، وهو ما تتسع له وحدة AMS واحدة.`,
    rim: 'الإطار',
    backing: 'الخلفية',
    other: (part) => `لون آخر: ${part}`,
    otherTitle: 'لون آخر',
    names: ['أبيض', 'عاجي', 'ذهبي', 'برتقالي', 'أحمر', 'وردي', 'بنفسجي', 'بترولي', 'أزرق', 'أخضر', 'رمادي', 'أسود'],
  },

  backing: {
    title: 'تثبيت الحروف معًا',
    backing: 'خلفية',
    bridges: 'جسور',
    none: 'بدون',
    behind: 'الخلفية وراء',
    behindHint: 'الضغط على اسم يزيل خلفيته أو يعيدها. الحروف المنفصلة من دون خلفية تُوصل بجسور صغيرة.',
    margin: 'عرض الحافة',
    thickness: 'السماكة',
    bridgeWidth: 'عرض الجسر',
    bridgeHeight: 'ارتفاع الجسر',
    rim: 'إطار حول الحروف',
    on: 'مع إطار',
    off: 'بدون إطار',
    rimWidth: 'عرض الإطار',
    rimHeight: 'ارتفاع الإطار',
  },

  download: {
    checks: 'الفحص',
    nothingYet: 'ستظهر المشكلات هنا.',
    allGood: 'لا توجد مشكلات. لم يُجرَّب بعد في طباعة حقيقية.',
    blocked: 'يصبح التنزيل متاحًا بعد إصلاح ما هو محدد بالأحمر.',
    threeMf: 'تنزيل 3MF',
    threeMfHint: 'يُفتح في Bambu Studio وكل ألوانه جاهزة.',
    others: 'ملفات أخرى',
    stl: 'STL',
    stlHint: 'شكل واحد بدون ألوان',
    picture: 'صورة',
    pictureHint: 'PNG على خلفية بيضاء',
    design: 'ملف التصميم',
    designHint: 'يُفتح هنا مرة أخرى على أي جهاز',
    summary: 'ملخص الطباعة',
    size: 'المقاس',
    volume: 'الحجم',
    cm3: (n) => `${n} سم³`,
    colors: 'الألوان',
    layers: 'الطبقات',
    layersValue: (layer, nozzle) => `${layer} مم مع فوهة ${nozzle} مم`,
    walls: 'الجدران والحشوة',
    wallsValue: (walls, infill) => `${count(walls, 'جدار واحد', 'جداران', 'جدران', 'جدارًا')}، حشوة ${infill}%`,
    supports: 'الدعامات',
    noSupports: 'لا حاجة لها',
    needsSupports: 'مطلوبة، وملف 3MF يشغّلها.',
    nozzles: `أعرض من المساحة التي تصلها الفوهتان معًا: الفوهة الثانية لا تصل إلى أول ${bothNozzles.fromX} مم من يسار السرير. يجب التأكد في Bambu Studio من الفوهة التي تطبع كل لون.`,
    noTower: 'لا مكان بجانبه لبرج تنظيف الفوهة بين الألوان. الحل في Bambu Studio: نقل البرج أو إيقاف خيار Prime tower.',
    changeAt: (height) => `تغيير الفيلامنت مرة واحدة عند ارتفاع ${height} مم يعطي اللونين.`,
    starting: `إعدادات مقترحة للبدء مع طابعة ${printer}، وتحتاج إلى تجربة على الطابعة.`,
  },

  warning: ({ warning: w, font, text }) => {
    const { minStroke, minGap } = PRINT.limits;
    switch (w.kind) {
      case 'loose':
        return { title: count(w.count, 'قطعة منفصلة واحدة', 'قطعتان منفصلتان', 'قطع منفصلة', 'قطعة منفصلة'), detail: w.itemId ? `${text ? `«${text}»` : 'أحد الأسماء'} لا يلامس شيئًا حيث يبدأ. يجب أن يبدأ أقرب إلى الخلف.` : 'يجب وصلها قبل التنزيل، وإلا طُبعت قطعًا متفرقة.' };
      case 'missing':
        return { title: `${font ? `الخط ${font}` : 'هذا الخط'} لا يحتوي على ${w.chars.join(' ')}`, detail: 'لن يظهر ذلك في النموذج.' };
      case 'thin':
        return { title: count(w.count, 'خط رفيع واحد', 'خطان رفيعان', 'خطوط رفيعة', 'خطًا رفيعًا'), detail: `أقل من ${minStroke} مم، وقد لا يُطبع بوضوح.` };
      case 'gap':
        return { title: count(w.count, 'فراغ ضيق واحد', 'فراغان ضيقان', 'فراغات ضيقة', 'فراغًا ضيقًا'), detail: `أقل من ${minGap} مم، وقد ينسد عند الطباعة.` };
      case 'same-height':
        return { title: 'الأسماء المتقاطعة لها البروز نفسه', detail: 'تختلط ببعضها عند التقاطع.' };
      case 'covered':
        return { title: 'صعب القراءة', detail: `الأسماء الأعلى تغطي ${w.count}% من ${text ? `«${text}»` : 'هذا الاسم'} أو إحدى نقاطه.` };
      case 'tips':
        return { title: 'قد يسقط', detail: `حسابيًا يسقط عند ميلانه ${w.count}°. هذا تقدير وليس نتيجة تجربة.` };
      case 'too-big':
        return { title: 'أكبر من سرير الطباعة', detail: `مقاس السرير ${bed.x} × ${bed.y} مم.` };
    }
  },
  fix: (fix) => {
    switch (fix.type) {
      case 'hold':
        return fix.hold === 'backing' ? 'إضافة خلفية' : 'إضافة جسور';
      case 'fallback':
        return `استخدام خط ${fontById(fix.fontId)?.name ?? fix.fontId} لهذه الكلمات`;
      case 'remove-chars':
        return `حذف ${fix.chars.join(' ')}`;
      case 'thicken':
        return `تسميك بمقدار ${fix.by} مم`;
      case 'fill-gaps':
        return 'سد الفراغات';
      case 'raise':
        return `رفع أحدها إلى ${fix.height} مم`;
      case 'place':
        return 'إبعاد الأسماء عن بعضها';
      case 'start':
        return fix.start === 0 ? 'البدء من الخلف' : `البدء عند ${fix.start} مم`;
      case 'foot':
        if (fix.choose) return 'اختيار الحروف تلقائيًا';
        return fix.style === 'feet' ? `استخدام أقدام صغيرة بعمق ${fix.depth} مم` : `استخدام قاعدة عريضة بعمق ${fix.depth} مم`;
      case 'scale':
        return 'تصغير ليناسب السرير';
    }
  },

  designs: {
    empty: 'لا توجد تصاميم محفوظة. زر الحفظ يحفظ التصميم الظاهر على الشاشة.',
    open: (name) => `فتح ${name}`,
    remove: (name) => `حذف ${name}`,
    delete: 'حذف',
    deleted: 'تم حذف',
    bringBack: 'استرجاع',
    where: 'التصاميم محفوظة في هذا المتصفح فقط، ومسح بياناته يحذفها. لضمان بقاء أي تصميم يُنصح بتنزيل ملفه.',
    unsaved: (name) => `${name} (تعديلات غير محفوظة)`,
  },

  notice: {
    notKeeping: 'هذا المتصفح لا يحتفظ بالعمل. لحفظه يلزم تنزيل ملف التصميم.',
    notSaved: 'تعذر حفظ التصميم في هذا المتصفح. البديل هو تنزيل ملف التصميم.',
    notDeleted: 'تعذر حذف التصميم.',
    opened: 'تم فتح التصميم.',
    goBack: 'الرجوع إلى تصميمي السابق',
    kept: 'التصميم السابق محفوظ في «تصاميمي».',
    noPicture: 'تعذر إنشاء الصورة في هذا المتصفح.',
    linkFont: 'الرابط لا يحمل الخط المرفوع. البديل هو إرسال التصميم كملف.',
    downloadIt: 'تنزيل الملف',
    linkCopied: 'تم نسخ الرابط. كل من يفتحه يرى هذا التصميم.',
    linkInBar: 'الرابط جاهز للنسخ من شريط العنوان.',
    offline: 'تعذر تحميل جزء من صانع الأسماء. قد يكون السبب الاتصال بالإنترنت، أو تحتاج الصفحة إلى إعادة تحميل.',
    crashed: 'حدث خطأ هنا. إعادة تحميل الصفحة تحل المشكلة عادةً، والتصاميم المحفوظة باقية.',
    notBuilt: 'تعذر بناء هذا التصميم. قد يفيد تغيير النص أو الخط، أو المحاولة مرة أخرى.',
    tryAgain: 'المحاولة مرة أخرى',
    noFile: 'تعذر إنشاء الملف.',
    noFileOffline: 'تعذر إنشاء الملف. يجب التحقق من الاتصال بالإنترنت.',
  },
  uploadError: (code) => {
    switch (code) {
      case 'network':
        return 'تعذر فحص الخط. يجب التحقق من الاتصال بالإنترنت.';
      case 'web-font':
        return 'ملف الخط هذا مخصص لصفحات الويب. المطلوب ملف TTF أو OTF.';
      case 'collection':
        return 'هذا الملف يحتوي على عدة خطوط. المطلوب ملف TTF أو OTF بخط واحد.';
      case 'too-big':
        return `حجم هذا الخط أكبر من ${MAX_FONT_BYTES / 1024 / 1024} MB، وهذا يجعل التصاميم ثقيلة على الحفظ.`;
      case 'not-a-font':
        return 'هذا ليس ملف خط TTF أو OTF صالحًا.';
      case null:
        return 'تعذرت قراءة ملف الخط. قد ينجح اختياره مرة أخرى.';
    }
  },
  openError: {
    damaged: {
      file: 'هذا الملف تالف ولا يمكن فتحه. التصميم الحالي لم يتغير.',
      link: 'هذا الرابط غير مكتمل. يجب نسخ الرابط كاملًا أو طلب إرساله مرة أخرى. التصميم الحالي لم يتغير.',
    },
    'not-a-design': {
      file: 'هذا ليس ملف تصميم من صانع الأسماء. التصميم الحالي لم يتغير.',
      link: 'هذا الرابط لا يحتوي على تصميم. التصميم الحالي لم يتغير.',
    },
    'newer-version': {
      file: 'هذا التصميم من إصدار أحدث. يجب إعادة تحميل الصفحة للتحديث ثم فتحه مرة أخرى.',
      link: 'هذا التصميم من إصدار أحدث. يجب إعادة تحميل الصفحة للتحديث ثم فتح الرابط مرة أخرى.',
    },
  },
};
