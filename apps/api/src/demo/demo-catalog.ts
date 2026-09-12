import {
  DEMO_BUSINESS_EMAIL,
  DEMO_BUSINESS_PASSWORD,
  DEMO_INSTITUTION_EMAIL,
  DEMO_INSTITUTION_PASSWORD,
  DEMO_MEMBER_EMAIL,
  DEMO_PASSWORD,
  DEMO_SEED_OPERATOR_EMAIL,
  demoCharacterEmail,
  demoUsername,
} from './demo-namespace.js';

export type DemoLocationKey = 'amasya-merkez' | 'amasya-suluova' | 'tokat-merkez';

export type DemoSurveyProfile =
  | 'photo-nature'
  | 'tech-games'
  | 'books-culture'
  | 'events-social'
  | 'student-tech'
  | 'bike-outdoors'
  | 'music-culture'
  | 'sports-local';

export interface DemoUserDef {
  key: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  birthDate: string;
  bio: string;
  location: DemoLocationKey;
  survey: DemoSurveyProfile;
  loginAccount?: boolean;
  seedOperator?: boolean;
}

export interface DemoGroupDef {
  key: string;
  name: string;
  description: string;
  categorySlug: string;
  owner: string;
  members: string[];
  admin?: string;
  moderator?: string;
  chat?: boolean;
}

export interface DemoEventDef {
  key: string;
  title: string;
  description: string;
  categorySlug: string;
  organizer: string;
  group?: string;
  location: DemoLocationKey;
  timing: 'upcoming' | 'past';
  offsetDays: number;
  venueName: string;
  addressText: string;
  participants: string[];
  selfPresent: string[];
  verified: string[];
}

export interface DemoPostDef {
  key: string;
  author: string;
  body: string;
  kind: 'text' | 'long' | 'photo' | 'poll' | 'repost' | 'group';
  group?: string;
  visibility?: 'same_city' | 'friends';
  scope?: 'district' | 'province';
  poll?: { question: string; options: string[] };
  likes: string[];
  comments: Array<{ author: string; body: string }>;
  votes?: Array<{ author: string; optionIndex: number }>;
  repostOf?: string;
}

export interface DemoBusinessDef {
  key: string;
  owner: string;
  displayName: string;
  legalName: string;
  description: string;
  campaign: {
    title: string;
    description: string;
    benefitText: string;
    termsText: string;
    category: 'beverage' | 'retail' | 'services';
  };
  ad?: {
    title: string;
    body: string;
  };
}

export const DEMO_USERS: DemoUserDef[] = [
  {
    key: 'elif',
    email: DEMO_MEMBER_EMAIL,
    username: demoUsername('elif'),
    firstName: 'Elif Nur',
    lastName: 'Yıldırımoğlu',
    birthDate: '1998-04-12',
    bio: 'Amasya’da yaşıyorum. Fotoğraf ve doğa yürüyüşleri günümü güzelleştiriyor. Yeşilırmak kenarında altın saatleri kaçırmamaya çalışıyorum.',
    location: 'amasya-merkez',
    survey: 'photo-nature',
    loginAccount: true,
  },
  {
    key: 'mert',
    email: demoCharacterEmail('mert'),
    username: demoUsername('mert'),
    firstName: 'Mert',
    lastName: 'Kaya',
    birthDate: '1994-09-03',
    bio: 'Yazılımcıyım. Hafta sonları küçük React çalışma grupları ve kahve eşliğinde kod sohbetleri ayarlamayı seviyorum.',
    location: 'amasya-merkez',
    survey: 'tech-games',
  },
  {
    key: 'zeynep',
    email: demoCharacterEmail('zeynep'),
    username: demoUsername('zeynep'),
    firstName: 'Zeynep',
    lastName: 'Aydın',
    birthDate: '1996-01-22',
    bio: 'Kitap kulübü düzenliyorum. Amasya’nın sakin kafelerinde uzun sohbetler ve iyi romanlar arıyorum.',
    location: 'amasya-merkez',
    survey: 'books-culture',
  },
  {
    key: 'can',
    email: demoCharacterEmail('can'),
    username: demoUsername('can'),
    firstName: 'Can',
    lastName: 'Demir',
    birthDate: '1993-07-18',
    bio: 'Şehirdeki etkinliklerin peşini bırakmam. Bir yürüyüş, bir söyleşi ya da açık hava filmi varsa büyük ihtimalle oradayım.',
    location: 'amasya-merkez',
    survey: 'events-social',
  },
  {
    key: 'ayse',
    email: demoCharacterEmail('ayse'),
    username: demoUsername('ayse'),
    firstName: 'Ayşe',
    lastName: 'Koç',
    birthDate: '2002-11-08',
    bio: 'Üniversitede okuyorum. Yeni başlayanlar için çalışma grupları ve sakin kütüphane molaları arıyorum.',
    location: 'amasya-merkez',
    survey: 'student-tech',
  },
  {
    key: 'burak',
    email: demoCharacterEmail('burak'),
    username: demoUsername('burak'),
    firstName: 'Burak',
    lastName: 'Şahin',
    birthDate: '1991-05-27',
    bio: 'Bisikletle şehri turluyorum. Akşam serinliğinde kısa turlar, hafta sonu daha uzun parkurlar.',
    location: 'amasya-merkez',
    survey: 'bike-outdoors',
  },
  {
    key: 'selin',
    email: demoCharacterEmail('selin'),
    username: demoUsername('selin'),
    firstName: 'Selin',
    lastName: 'Yılmaz',
    birthDate: '1997-03-14',
    bio: 'Suluova’da yaşıyorum. Müzik dinlemek, küçük sahneleri takip etmek ve şehirler arası kısa kaçışlar iyi geliyor.',
    location: 'amasya-suluova',
    survey: 'music-culture',
  },
  {
    key: 'emre',
    email: demoCharacterEmail('emre'),
    username: demoUsername('emre'),
    firstName: 'Emre',
    lastName: 'Arslan',
    birthDate: '1990-12-02',
    bio: 'Tokat’tan yazıyorum. Hafta içi antrenman, hafta sonu açık hava. Amasya’ya geldiğimde mutlaka bir tur atıyorum.',
    location: 'tokat-merkez',
    survey: 'sports-local',
  },
  {
    key: 'seedop',
    email: DEMO_SEED_OPERATOR_EMAIL,
    username: demoUsername('seedop'),
    firstName: 'Demo',
    lastName: 'Operatör',
    birthDate: '1988-06-01',
    bio: 'Yalnız development seed onayları için kullanılır.',
    location: 'amasya-merkez',
    survey: 'events-social',
    seedOperator: true,
  },
];

export const DEMO_FRIENDSHIPS: Array<[string, string]> = [
  ['elif', 'mert'],
  ['elif', 'zeynep'],
  ['elif', 'can'],
  ['elif', 'selin'],
  ['mert', 'can'],
  ['mert', 'emre'],
  ['zeynep', 'ayse'],
  ['zeynep', 'selin'],
  ['can', 'burak'],
  ['can', 'selin'],
  ['ayse', 'emre'],
  ['burak', 'selin'],
];

export const DEMO_GROUPS: DemoGroupDef[] = [
  {
    key: 'yazilim',
    name: 'Amasya Yazılım, Teknoloji ve Açık Kaynak Topluluğu',
    description:
      'Amasya’da yazılım öğrenmek, deneyim paylaşmak ve küçük yan projeler üretmek isteyenler için sakin bir buluşma alanı. Haftalık sohbetler, kod inceleme ve yeni başlayanlara yer açıyoruz.',
    categorySlug: 'hobbies',
    owner: 'mert',
    members: ['elif', 'can', 'ayse', 'zeynep', 'burak'],
    admin: 'can',
    moderator: 'ayse',
    chat: true,
  },
  {
    key: 'doga',
    name: 'Amasya Doğa Yürüyüşleri',
    description:
      'Boraboy, Yeşilırmak kıyısı ve şehir çevresindeki kısa parkurlar için toplanıyoruz. Tempo herkese uygun, kahve molası şart.',
    categorySlug: 'sports',
    owner: 'elif',
    members: ['can', 'burak', 'mert'],
    chat: true,
  },
  {
    key: 'fotograf',
    name: 'Fotoğraf Tutkunları Amasya',
    description:
      'Şehrin taş evleri, kalesi ve akşam ışığı için gezi planlayan küçük bir fotoğraf grubu. Yeni başlayanlar da çok rahat katılabilir.',
    categorySlug: 'hobbies',
    owner: 'elif',
    members: ['zeynep', 'can'],
  },
  {
    key: 'kitap',
    name: 'Amasya Kitap Kulübü',
    description:
      'Ayda bir roman seçip sakin bir kafede konuşuyoruz. Spoiler’sız başlangıç, sonra keyifli dağılma.',
    categorySlug: 'culture',
    owner: 'zeynep',
    members: ['elif', 'ayse'],
  },
  {
    key: 'bisiklet',
    name: 'Bisiklet Amasya',
    description:
      'Akşam turları, lastik tamiri sohbetleri ve hafta sonu daha uzun parkurlar. Işık ve kask unutulmaz.',
    categorySlug: 'sports',
    owner: 'burak',
    members: ['can', 'elif', 'mert'],
  },
];

export const DEMO_EVENTS: DemoEventDef[] = [
  {
    key: 'boraboy',
    title: 'Boraboy Doğa Yürüyüşü',
    description:
      'Göl çevresinde tempolu olmayan bir yürüyüş yaptık. Kahvaltılıkları paylaştık, dönüşte kısa bir fotoğraf molası verdik.',
    categorySlug: 'sports',
    organizer: 'elif',
    group: 'doga',
    location: 'amasya-merkez',
    timing: 'past',
    offsetDays: -12,
    venueName: 'Boraboy Gölü giriş',
    addressText: 'Boraboy, Taşova yolu üzeri',
    participants: ['elif', 'can', 'burak', 'mert'],
    selfPresent: ['mert'],
    verified: ['elif', 'can', 'burak'],
  },
  {
    key: 'yazilim-sohbet',
    title: 'Yazılım Sohbetleri',
    description:
      'Küçük bir kafede React, günlük işler ve yan projeler konuştuk. Yeni başlayanlar için de yer vardı.',
    categorySlug: 'education',
    organizer: 'mert',
    group: 'yazilim',
    location: 'amasya-merkez',
    timing: 'past',
    offsetDays: -5,
    venueName: 'Çarşı içi çalışma kafe',
    addressText: 'Amasya Merkez, Bedesten yakınları',
    participants: ['mert', 'elif', 'ayse', 'can', 'zeynep'],
    selfPresent: ['elif', 'ayse', 'zeynep'],
    verified: ['mert', 'can'],
  },
  {
    key: 'teknoloji',
    title: 'Amasya Teknoloji Buluşması',
    description:
      'Şehirdeki geliştiriciler ve meraklılar için akşam buluşması. Kısa sunumlar, soru-cevap ve tanışma.',
    categorySlug: 'education',
    organizer: 'mert',
    group: 'yazilim',
    location: 'amasya-merkez',
    timing: 'upcoming',
    offsetDays: 4,
    venueName: 'Gençlik Merkezi salon',
    addressText: 'Amasya Merkez, İstasyon caddesi',
    participants: ['mert', 'elif', 'ayse', 'can'],
    selfPresent: [],
    verified: [],
  },
  {
    key: 'sosyal-bulusma',
    title: 'Amasya Sosyal Buluşma Organizasyonu',
    description:
      'SosyoSpark üyeleri için düzenlenecek şehir buluşmasının mekan, ikram ve organizasyon hizmetlerinin karşılanması için açılmış demo ihaledir.\n\nİhale sadece DEVELOPMENT amaçlıdır.',
    categorySlug: 'community',
    organizer: 'can',
    location: 'amasya-merkez',
    timing: 'upcoming',
    offsetDays: 14,
    venueName: 'Amasya Merkez',
    addressText: 'Amasya / Merkez',
    participants: ['can', 'elif', 'mert'],
    selfPresent: [],
    verified: [],
  },
  {
    key: 'fotograf-gezi',
    title: 'Şehir Fotoğraf Gezisi',
    description:
      'Kale yamacı, Yalıboyu evleri ve köprü etrafında altın saat turu. Tripod şart değil, meraklı olmak yeterli.',
    categorySlug: 'culture',
    organizer: 'elif',
    group: 'fotograf',
    location: 'amasya-merkez',
    timing: 'upcoming',
    offsetDays: 8,
    venueName: 'Ferhat heykeli önü',
    addressText: 'Amasya Merkez, Yalıboyu',
    participants: ['elif', 'zeynep', 'can'],
    selfPresent: [],
    verified: [],
  },
  {
    key: 'kitap-agustos',
    title: 'Kitap Kulübü Ağustos Buluşması',
    description:
      'Ağustos kitabı üzerine sakin bir sohbet. Spoiler’sız ilk yarım saat, sonra serbest konuşma.',
    categorySlug: 'culture',
    organizer: 'zeynep',
    group: 'kitap',
    location: 'amasya-merkez',
    timing: 'upcoming',
    offsetDays: 11,
    venueName: 'Kütüphane bahçesi',
    addressText: 'Amasya Merkez, İl Halk Kütüphanesi',
    participants: ['zeynep', 'elif', 'ayse'],
    selfPresent: [],
    verified: [],
  },
  {
    key: 'bisiklet-turu',
    title: 'Amasya Merkez Yeşilırmak Kıyısı Akşam Bisiklet ve Fotoğraf Turu',
    description:
      'Nehir kenarında tempolu olmayan bir akşam turu. Işıklar açık, kask takılı, sonunda kısa bir çay molası.',
    categorySlug: 'sports',
    organizer: 'burak',
    group: 'bisiklet',
    location: 'amasya-merkez',
    timing: 'upcoming',
    offsetDays: 16,
    venueName: 'Yeşilırmak bisiklet yolu',
    addressText: 'Amasya Merkez, nehir kenarı',
    participants: ['burak', 'can', 'elif'],
    selfPresent: [],
    verified: [],
  },
  {
    key: 'film-suluova',
    title: 'Açık Hava Film Akşamı',
    description:
      'Suluova’da battaniye ve sıcak çay eşliğinde bir yaz filmi. Merkez’den gelenler için kısa bir yol var.',
    categorySlug: 'community',
    organizer: 'selin',
    location: 'amasya-suluova',
    timing: 'upcoming',
    offsetDays: 9,
    venueName: 'Suluova park alanı',
    addressText: 'Suluova, park içi açık alan',
    participants: ['selin'],
    selfPresent: [],
    verified: [],
  },
];

export const DEMO_POSTS: DemoPostDef[] = [
  {
    key: 'p1',
    author: 'elif',
    body: 'Bugün Yeşilırmak kenarında yürüyüş güzeldi. Su yüksek, hava serin, kalabalık yoktu.',
    kind: 'text',
    likes: ['can', 'mert'],
    comments: [{ author: 'can', body: 'Keşke haber verseydin, ben de çıkardım.' }],
  },
  {
    key: 'p2',
    author: 'elif',
    body: 'Hafta sonu fotoğraf gezisine katılan var mı? Kale yamacından şehir çok temiz duruyor bu saatlerde.',
    kind: 'text',
    likes: ['zeynep', 'can'],
    comments: [
      { author: 'zeynep', body: 'Ben varım, sabah erken olursa daha iyi.' },
      { author: 'can', body: 'Akşam ışığı da güzel oluyor aslında.' },
    ],
  },
  {
    key: 'p3',
    author: 'mert',
    body: 'Yeni başlayanlar için React çalışma grubu oluşturalım mı? Haftada bir, tempo yavaş, soru sormak serbest.',
    kind: 'text',
    likes: ['ayse', 'elif', 'can'],
    comments: [{ author: 'ayse', body: 'Tam da aradığım şeydi, ben varım.' }],
  },
  {
    key: 'p4',
    author: 'mert',
    kind: 'poll',
    body: 'Bu ayki yazılım sohbetinde ne konuşalım?',
    poll: {
      question: 'Bu ayki yazılım sohbetinde ne konuşalım?',
      options: ['React temelleri', 'Günlük iş hikayeleri', 'Küçük yan proje'],
    },
    likes: ['can'],
    comments: [],
    votes: [
      { author: 'elif', optionIndex: 0 },
      { author: 'ayse', optionIndex: 0 },
      { author: 'can', optionIndex: 2 },
    ],
  },
  {
    key: 'p5',
    author: 'zeynep',
    body: 'Ağustos kitabı için sakin bir önerim var: kısa, şehirli ve fazla iddialı olmayan bir roman. Kütüphanede üç kopya gördüm.',
    kind: 'text',
    likes: ['elif', 'ayse'],
    comments: [{ author: 'elif', body: 'Adını yazarsan bakacağım, tempo önemli.' }],
  },
  {
    key: 'p6',
    author: 'zeynep',
    body: 'Kütüphane bahçesi bu saatte çok sakin. Çay alıp bir bölüm okumak için birebir.',
    kind: 'text',
    likes: [],
    comments: [],
  },
  {
    key: 'p7',
    author: 'can',
    body: 'Bu hafta şehirde üç ayrı etkinlik var gibi duruyor. Hangisine yetişeceğimi şimdiden kestiremiyorum.',
    kind: 'text',
    likes: ['elif', 'burak', 'mert', 'zeynep'],
    comments: [
      { author: 'burak', body: 'Bisiklet turunu kaçırma, kısa tutacağız.' },
      { author: 'elif', body: 'Fotoğraf gezisi daha sakin, onu öneririm.' },
    ],
  },
  {
    key: 'p8',
    author: 'can',
    body: 'Boraboy dönüşü ayakkabı çamur, kafa berrak. Bir sonraki yürüyüşe termos fazladan gelsin.',
    kind: 'long',
    likes: ['elif', 'burak'],
    comments: [{ author: 'elif', body: 'Haklısın, çay bitince herkes susuz kaldı.' }],
  },
  {
    key: 'p9',
    author: 'ayse',
    body: 'Dönem yeni başladı. Kampüste sakin çalışan birileri varsa kütüphanenin üst katını önerebilirim.',
    kind: 'text',
    likes: ['mert'],
    comments: [],
  },
  {
    key: 'p10',
    author: 'ayse',
    body: 'İlk kez bir yazılım sohbetine katıldım. Kimse kimseyi ezmedi, notlarımı toparlayınca paylaşırım.',
    kind: 'text',
    likes: ['mert', 'elif', 'can'],
    comments: [{ author: 'mert', body: 'Güzel olmuş, bir sonrakinde de yerin hazır.' }],
  },
  {
    key: 'p11',
    author: 'burak',
    body: 'Akşam turunda lastik indirmemek büyük başarı. Yolu biraz tozlu ama rüzgar iyiydi.',
    kind: 'text',
    likes: ['can'],
    comments: [{ author: 'can', body: 'Işıklar açık mıydı, ben geç çıktım.' }],
  },
  {
    key: 'p12',
    author: 'burak',
    body: 'Hafta sonu daha uzun bir parkur denemek isteyen var mı? Tempo yarış değil, çay molalı.',
    kind: 'text',
    likes: ['can', 'elif'],
    comments: [],
  },
  {
    key: 'p13',
    author: 'elif',
    kind: 'photo',
    body: 'Yalıboyu evleri bugün toz pembe duruyordu. Telefonla çektim, yine de ışık tuttu.',
    likes: ['zeynep', 'can', 'mert'],
    comments: [{ author: 'zeynep', body: 'Bu ışık gerçekten evlere yakışıyor.' }],
  },
  {
    key: 'p14',
    author: 'mert',
    kind: 'long',
    body: 'Küçük şehirde yazılım öğrenmek sandığımdan daha mümkün. Birkaç kişi düzenli toplanınca hem soru sormak kolaylaşıyor hem de yalnız çalışmanın yorgunluğu azalıyor. Amasya’da bunu büyütmek istiyorum; iddialı bir akademi değil, düzenli bir masa yeterli.',
    likes: ['ayse', 'elif'],
    comments: [{ author: 'ayse', body: 'Bu tempo bana uyuyor, abartmadan gidelim.' }],
  },
  {
    key: 'p15',
    author: 'zeynep',
    kind: 'photo',
    body: 'Kitap kulübü masası hazır. Üç sandalye boş, çaylar yolda.',
    likes: ['elif'],
    comments: [],
  },
  {
    key: 'p16',
    author: 'can',
    body: 'Açık hava film akşamını Suluova’da duydum. Merkez’den giden olursa dönüş için yer ayırabilirim.',
    kind: 'text',
    likes: ['elif'],
    comments: [{ author: 'elif', body: 'Dönüşte haberleşelim.' }],
  },
  {
    key: 'p17',
    author: 'elif',
    kind: 'repost',
    repostOf: 'p3',
    body: 'Bunu kaçırmayın, tempo gerçekten yeni başlayanlara uygun.',
    likes: ['ayse'],
    comments: [],
  },
  {
    key: 'p18',
    author: 'mert',
    body: 'Pixel’de öğrenci aksesuarlarına bakıyorsanız bu hafta uğrayın, stok kısa sürüyor.',
    kind: 'text',
    likes: ['ayse', 'can'],
    comments: [],
  },
  {
    key: 'p19',
    author: 'burak',
    body: 'Bisiklet bakımını ertelemeyin. Zincir sesi başladıysa bir tur sonra yolda bırakır.',
    kind: 'text',
    likes: [],
    comments: [],
  },
  {
    key: 'p20',
    author: 'can',
    visibility: 'friends',
    body: 'Bu akşam erken yatacağım, yarın hem yürüyüş hem sohbet var. Kendime not.',
    kind: 'text',
    likes: ['elif'],
    comments: [],
  },
  {
    key: 'g1',
    author: 'mert',
    group: 'yazilim',
    kind: 'group',
    body: 'Cumartesi kısa bir kod bakma seansı düşünüyorum. Yanına dizüstü getiren gelsin.',
    likes: ['ayse', 'elif'],
    comments: [{ author: 'ayse', body: 'Ben gelirim, temel sorularım var.' }],
  },
  {
    key: 'g2',
    author: 'elif',
    group: 'doga',
    kind: 'group',
    body: 'Boraboy parkurunu tekrar etmek isteyenler çarşambaya kadar yazsın, araç ayarlayalım.',
    likes: ['can', 'burak'],
    comments: [{ author: 'burak', body: 'Ben varım, bisikleti evde bırakırım.' }],
  },
  {
    key: 'g3',
    author: 'zeynep',
    group: 'kitap',
    kind: 'group',
    body: 'Ağustos kitabı netleşti. Spoiler’sız konuşacağız, not alan kazançlı çıkar.',
    likes: ['elif'],
    comments: [],
  },
];

export const DEMO_CHAT: Array<{
  group: string;
  channel: 'genel' | 'etkinlik';
  sender: string;
  body: string;
}> = [
  { group: 'doga', channel: 'genel', sender: 'elif', body: 'Cumartesi yürüyüşüne gelen var mı?' },
  { group: 'doga', channel: 'genel', sender: 'can', body: 'Ben geliyorum' },
  { group: 'doga', channel: 'genel', sender: 'burak', body: 'Saat kaçta buluşuyoruz?' },
  {
    group: 'doga',
    channel: 'genel',
    sender: 'elif',
    body: 'Dokuz gibi girişte olalım, tempo yavaş.',
  },
  {
    group: 'doga',
    channel: 'etkinlik',
    sender: 'can',
    body: 'Termos bende, yağmura karşı ince bir mont yeter.',
  },
  {
    group: 'doga',
    channel: 'etkinlik',
    sender: 'mert',
    body: 'Ben geç çıkacağım, göl kenarında yetişirim.',
  },
  {
    group: 'yazilim',
    channel: 'genel',
    sender: 'mert',
    body: 'Bu hafta sohbeti perşembeye alalım mı?',
  },
  { group: 'yazilim', channel: 'genel', sender: 'ayse', body: 'Bana uyar, dersten sonra rahatım.' },
  {
    group: 'yazilim',
    channel: 'genel',
    sender: 'elif',
    body: 'Ben de bakabilirim, çok teknik olmasa iyi olur.',
  },
  {
    group: 'yazilim',
    channel: 'etkinlik',
    sender: 'can',
    body: 'Salon tarafı boş, projeksiyon da çalışıyor.',
  },
  {
    group: 'yazilim',
    channel: 'etkinlik',
    sender: 'mert',
    body: 'O zaman orada kalalım, çayları ben ayarlarım.',
  },
  {
    group: 'yazilim',
    channel: 'etkinlik',
    sender: 'ayse',
    body: 'Notlarımı derleyip getireceğim.',
  },
  {
    group: 'fotograf',
    channel: 'genel',
    sender: 'elif',
    body: 'Fotoğraf gezisi için rota belli oldu mu?',
  },
  {
    group: 'fotograf',
    channel: 'genel',
    sender: 'zeynep',
    body: 'Yalıboyu ve köprü yeterli bence, kalabalık olmasın.',
  },
  {
    group: 'bisiklet',
    channel: 'genel',
    sender: 'burak',
    body: 'Akşam turunda ışık unutan olursa yedek var bende.',
  },
  {
    group: 'kitap',
    channel: 'genel',
    sender: 'zeynep',
    body: 'Buluşmadan önce ilk üç bölümü bitirmek yetiyor.',
  },
];

export const DEMO_STORIES: Array<{ author: string; text: string }> = [
  { author: 'elif', text: 'Yeşilırmak bu akşam çok sakin.' },
  { author: 'mert', text: 'Çalışma masası kuruldu.' },
  { author: 'can', text: 'Şehirde yine bir şeyler oluyor.' },
  { author: 'burak', text: 'Kısa bir tur, kafa açıldı.' },
];

export const DEMO_BUSINESSES: DemoBusinessDef[] = [
  {
    key: 'kahve',
    owner: 'can',
    displayName: 'Kahve Durağı Amasya',
    legalName: 'Kahve Durağı Amasya İşletmesi',
    description:
      'Çarşı içinde sakin bir kahve dükkanı. Filtre kahve, küçük tatlılar ve çalışma masaları var. Öğleden sonra ışık güzel.',
    campaign: {
      title: 'İkinci kahvede yüzde 30 indirim',
      description: 'Aynı gün içinde ikinci kahvede geçerli sakin bir avantaj.',
      benefitText: 'İkinci kahvede %30 indirim',
      termsText:
        'Aynı gün ve aynı fişte geçerlidir. Personel kodu görür. Başka kampanyayla birleşmez.',
      category: 'beverage',
    },
    ad: {
      title: 'Çarşıda sakin bir kahve molası',
      body: 'İkinci kahvede yüzde 30. Çalışma masası olan, kalabalık olmayan bir köşe.',
    },
  },
  {
    key: 'pixel',
    owner: 'mert',
    displayName: 'Pixel Teknoloji',
    legalName: 'Pixel Teknoloji Amasya',
    description:
      'Kulaklık, kılıf ve küçük bilgisayar aksesuarları. Öğrenciler için sade bir vitrin, abartısız tavsiye.',
    campaign: {
      title: 'Öğrencilere aksesuar indirimi',
      description: 'Öğrenci belgesi ile seçili aksesuarlarda geçerli kısa bir kampanya.',
      benefitText: 'Öğrencilere aksesuar indirimi',
      termsText: 'Öğrenci belgesi gösterilir. Stokla sınırlıdır. Personel kodu kontrol eder.',
      category: 'retail',
    },
    ad: {
      title: 'Öğrenci aksesuarları Pixel’de',
      body: 'Kılıf, kulaklık ve kablo. Kampüs yolunda kısa bir uğrama yeter.',
    },
  },
  {
    key: 'bisiklet-dukkan',
    owner: 'burak',
    displayName: 'Yeşilırmak Bisiklet',
    legalName: 'Yeşilırmak Bisiklet Atölyesi',
    description:
      'Lastik, Fren ve temel bakım. Akşam turundan önce kısa bir kontrol için uğranabilir.',
    campaign: {
      title: 'Bakım paketinde yüzde 20 indirim',
      description: 'Zincir, fren ve vites ayarını kapsayan bakım paketinde geçerli.',
      benefitText: 'Bakım paketinde %20 indirim',
      termsText: 'Randevulu bakım için geçerlidir. Parça ücreti hariçtir. Kod tek kullanımlıktır.',
      category: 'services',
    },
  },
];

export const DEMO_SAVES: Array<{ user: string; entity: 'post' | 'event' | 'group'; ref: string }> =
  [
    { user: 'elif', entity: 'post', ref: 'p3' },
    { user: 'elif', entity: 'event', ref: 'teknoloji' },
    { user: 'elif', entity: 'group', ref: 'yazilim' },
    { user: 'mert', entity: 'event', ref: 'fotograf-gezi' },
    { user: 'zeynep', entity: 'group', ref: 'fotograf' },
  ];

export const SURVEY_PROFILE_LABELS: Record<DemoSurveyProfile, Record<string, string[]>> = {
  'photo-nature': {
    leisure: ['Doğa', 'Sanat'],
    weekend: ['Açık havada vakit', 'Yerel etkinlik'],
    attractions: ['Doğa yürüyüşü'],
    meeting: ['Açık hava aktiviteleri'],
    local: ['Yerel etkinlikler', 'Topluluk grupları'],
  },
  'tech-games': {
    leisure: ['Teknoloji', 'Oyun'],
    weekend: ['Evde oyun / film', 'Yerel etkinlik'],
    attractions: ['Teknoloji buluşmaları'],
    meeting: ['Grup etkinlikleri'],
    local: ['Topluluk grupları'],
  },
  'books-culture': {
    leisure: ['Sinema', 'Sanat'],
    weekend: ['Şehirde gezinmek'],
    attractions: ['Kahve sohbetleri'],
    meeting: ['İşletme / kafe ortamı'],
    local: ['Yemek ve kahve'],
  },
  'events-social': {
    leisure: ['Yemek', 'Konser'],
    weekend: ['Yerel etkinlik', 'Şehirde gezinmek'],
    attractions: ['Kahve sohbetleri'],
    meeting: ['Grup etkinlikleri'],
    local: ['Yerel etkinlikler', 'Topluluk grupları'],
  },
  'student-tech': {
    leisure: ['Teknoloji', 'Sinema'],
    weekend: ['Yerel etkinlik'],
    attractions: ['Teknoloji buluşmaları'],
    meeting: ['Grup etkinlikleri'],
    local: ['Topluluk grupları'],
  },
  'bike-outdoors': {
    leisure: ['Spor', 'Doğa'],
    weekend: ['Açık havada vakit'],
    attractions: ['Doğa yürüyüşü'],
    meeting: ['Açık hava aktiviteleri'],
    local: ['Yerel etkinlikler'],
  },
  'music-culture': {
    leisure: ['Konser', 'Sanat'],
    weekend: ['Canlı müzik'],
    attractions: ['Konser ve sahne'],
    meeting: ['Konser ve festivaller'],
    local: ['Yerel etkinlikler'],
  },
  'sports-local': {
    leisure: ['Spor'],
    weekend: ['Açık havada vakit', 'Yerel etkinlik'],
    attractions: ['Futbol'],
    meeting: ['Açık hava aktiviteleri'],
    local: ['Yerel etkinlikler'],
  },
};

export interface DemoOperatorAccountDef {
  key: string;
  accountKind: 'business' | 'institution';
  email: string;
  password: string;
  legalName: string;
  displayName: string;
  description: string;
  addressText: string;
  phone: string;
  location: DemoLocationKey;
  documentType: 'tax_certificate' | 'official_authorization';
  amenities: string[];
  facilities?: {
    maxCapacity: number;
    hasInternet: boolean;
    serviceType: 'SELF_SERVICE' | 'WAITER_SERVICE';
    smokingAllowed: boolean;
    hasKidsArea: boolean;
    hasAlcoholService: boolean;
    hasAirConditioning: boolean;
    hasMusic: boolean;
  };
  openingHours: Array<{
    weekday: number;
    closed: boolean;
    open: string | null;
    close: string | null;
  }>;
  posts: string[];
  announcements: Array<{ title: string; body: string }>;
  campaign?: {
    title: string;
    description: string;
    benefitText: string;
    termsText: string;
    category: 'beverage' | 'retail' | 'services' | 'events';
  };
  menu?: {
    category: string;
    items: Array<{ name: string; description: string; priceKurus: number }>;
  };
  event?: {
    title: string;
    description: string;
    categorySlug: string;
    venueName: string;
    addressText: string;
    offsetDays: number;
  };
}

export const DEMO_OPERATOR_ACCOUNTS: DemoOperatorAccountDef[] = [
  {
    key: 'yesilirmak-coffee',
    accountKind: 'business',
    email: DEMO_BUSINESS_EMAIL,
    password: DEMO_BUSINESS_PASSWORD,
    legalName: 'Yeşilırmak Coffee',
    displayName: 'Yeşilırmak Coffee',
    description:
      "Amasya'da kahve, tatlı ve sosyal buluşmalar için sıcak bir şehir mekanı. Yeşilırmak kenarına yakın, sakin masalar ve gün boyu taze demleme.",
    addressText: 'Mustafa Kemal Paşa Caddesi, Amasya Merkez',
    phone: '0358 000 10 10',
    location: 'amasya-merkez',
    documentType: 'tax_certificate',
    amenities: ['wifi', 'outdoor_seating', 'takeaway', 'parking', 'reservation'],
    facilities: {
      maxCapacity: 120,
      hasInternet: true,
      serviceType: 'WAITER_SERVICE',
      smokingAllowed: false,
      hasKidsArea: false,
      hasAlcoholService: false,
      hasAirConditioning: true,
      hasMusic: true,
    },
    openingHours: [
      { weekday: 1, closed: false, open: '08:00', close: '22:00' },
      { weekday: 2, closed: false, open: '08:00', close: '22:00' },
      { weekday: 3, closed: false, open: '08:00', close: '22:00' },
      { weekday: 4, closed: false, open: '08:00', close: '22:00' },
      { weekday: 5, closed: false, open: '08:00', close: '23:00' },
      { weekday: 6, closed: false, open: '09:00', close: '23:00' },
      { weekday: 7, closed: false, open: '09:00', close: '21:00' },
    ],
    posts: [
      'Yeşilırmak kenarında kahve molası için masalarımız hazır. Öğleden sonra ışık özellikle güzel.',
      'Bugün cheesecake taze çıktı. Bitmeden uğrayın, yanında filtre kahve yakışıyor.',
      'Hafta sonu çalışma masası arayanlara: prize yakın köşe boş, müzik düşük.',
    ],
    announcements: [
      {
        title: 'Hafta sonu akustik akşamı',
        body: 'Cumartesi akşamı kısa bir akustik set çalacağız. Rezervasyon şart değil, erken gelen oturur.',
      },
    ],
    campaign: {
      title: 'Öğleden sonra ikinci kahvede yüzde 25',
      description: 'Aynı gün 14:00–17:00 arasında ikinci kahvede geçerli sakin bir avantaj.',
      benefitText: 'İkinci kahvede %25 indirim',
      termsText:
        'Aynı gün ve aynı fişte geçerlidir. Personel kodu görür. Başka kampanyayla birleşmez.',
      category: 'beverage',
    },
    menu: {
      category: 'Kahve ve tatlı',
      items: [
        {
          name: 'Filtre kahve',
          description: 'Günlük demleme, orta kavrum.',
          priceKurus: 9000,
        },
        {
          name: 'Latte',
          description: 'Sütlü, sakin içimli.',
          priceKurus: 11000,
        },
        {
          name: 'Cheesecake',
          description: 'Günün dilimi, fazla tatlı değil.',
          priceKurus: 14000,
        },
      ],
    },
  },
  {
    key: 'amasya-kultur',
    accountKind: 'institution',
    email: DEMO_INSTITUTION_EMAIL,
    password: DEMO_INSTITUTION_PASSWORD,
    legalName: 'Amasya Kültür ve Sosyal Etkinlik Merkezi',
    displayName: 'Amasya Kültür ve Sosyal Etkinlik Merkezi',
    description:
      "Amasya'daki kültürel, sosyal ve topluluk etkinliklerini destekleyen demo kurum profili. Söyleşi, sergi ve açık çağrılar bu sayfada toplanır.",
    addressText: 'Amasya Merkez',
    phone: '0358 000 20 20',
    location: 'amasya-merkez',
    documentType: 'official_authorization',
    amenities: ['wheelchair_access', 'parking', 'indoor_space', 'projector'],
    openingHours: [
      { weekday: 1, closed: false, open: '09:00', close: '18:00' },
      { weekday: 2, closed: false, open: '09:00', close: '18:00' },
      { weekday: 3, closed: false, open: '09:00', close: '18:00' },
      { weekday: 4, closed: false, open: '09:00', close: '18:00' },
      { weekday: 5, closed: false, open: '09:00', close: '18:00' },
      { weekday: 6, closed: false, open: '10:00', close: '16:00' },
      { weekday: 7, closed: true, open: null, close: null },
    ],
    posts: [],
    announcements: [
      {
        title: 'Ağustos kültür takvimi yayında',
        body: 'Bu ayki söyleşi, sergi ve açık çağrı tarihleri kurum profilinde güncellendi. Katılım ücretsizdir.',
      },
      {
        title: 'Topluluk etkinlikleri için açık çağrı',
        body: 'Yerel gruplar salon ve açık alan kullanımı için kısa bir başvuru bırakabilir. Öncelik Amasya Merkez etkinliklerinedir.',
      },
    ],
    event: {
      title: 'Amasya Kültür Sohbetleri',
      description:
        'Şehirdeki kültürel üretim, yerel tarih ve topluluk etkinlikleri üzerine sakin bir akşam sohbeti. Kayıt ücretsizdir.',
      categorySlug: 'culture',
      venueName: 'Amasya Kültür ve Sosyal Etkinlik Merkezi salon',
      addressText: 'Amasya Merkez',
      offsetDays: 10,
    },
  },
];

export interface DemoShowcaseItemDef {
  key: string;
  seller: string;
  title: string;
  description: string;
  itemType: 'second_hand' | 'handmade' | 'new_unused';
  priceKurus: string;
  deliveryMethod: 'in_person' | 'shipping' | 'negotiable';
  status: 'active' | 'reserved' | 'sold' | 'draft' | 'archived';
  location: DemoLocationKey;
}

export interface DemoShowcaseConversationDef {
  key: string;
  itemKey: string;
  buyer: string;
  messages: Array<{ sender: string; body: string }>;
}

export const DEMO_SHOWCASE_ITEMS: DemoShowcaseItemDef[] = [
  {
    key: 'item-ceramics',
    seller: 'elif',
    title: 'El Yapımı Seramik Kupa Seti (2 Adet)',
    description:
      'Kendi atölyemde çamurdan şekillendirip yüksek derecede sırladığım el yapımı seramik kupa seti. Gıda temasına uygundur, bulaşık makinesinde yıkanabilir. Yeşilırmak esintisiyle tasarlandı.',
    itemType: 'handmade',
    priceKurus: '45000',
    deliveryMethod: 'in_person',
    status: 'active',
    location: 'amasya-merkez',
  },
  {
    key: 'item-camera',
    seller: 'elif',
    title: 'Fujifilm Analog Fotoğraf Makinesi (Temiz)',
    description:
      'Koleksiyonumdan çıkardığım analog makine. Kozmetik olarak 9/10, tüm mekanik aksamı ve deklanşörü kusursuz çalışıyor. Yeni başlayanlar veya analog tutkunları için harika bir parça.',
    itemType: 'second_hand',
    priceKurus: '250000',
    deliveryMethod: 'negotiable',
    status: 'active',
    location: 'amasya-merkez',
  },
  {
    key: 'item-macrame',
    seller: 'elif',
    title: 'Doğa Temalı Makrome Duvar Süsü',
    description:
      'Doğal pamuk ipler ve ormandan toplanmış budanmış dal kullanılarak elde örülmüştür. Evinize sıcak bir hava katar.',
    itemType: 'handmade',
    priceKurus: '32000',
    deliveryMethod: 'in_person',
    status: 'reserved',
    location: 'amasya-merkez',
  },
  {
    key: 'item-keyboard',
    seller: 'mert',
    title: 'Mekanik Klavye (Gateron Brown Switch)',
    description:
      'Yazılım geliştirirken 6 ay kadar kullandım. Sessiz ve dokunsal tuş hissiyatı vardır. RGB aydınlatmalı, kutusu ve yedek tuşları mevcuttur.',
    itemType: 'second_hand',
    priceKurus: '120000',
    deliveryMethod: 'shipping',
    status: 'active',
    location: 'amasya-merkez',
  },
  {
    key: 'item-scarf',
    seller: 'zeynep',
    title: 'El Örgüsü Yün Bere & Atkı Takımı',
    description:
      'Yüzde 100 doğal kuzu yününden elde örülmüştür. Kış günleri için yumuşacık ve sıcacık tutar. İstenen renkte sipariş de alınabilir.',
    itemType: 'handmade',
    priceKurus: '35000',
    deliveryMethod: 'in_person',
    status: 'active',
    location: 'amasya-merkez',
  },
];

export const DEMO_SHOWCASE_CONVERSATIONS: DemoShowcaseConversationDef[] = [
  {
    key: 'conv-camera',
    itemKey: 'item-camera',
    buyer: 'mert',
    messages: [
      {
        sender: 'mert',
        body: 'Merhaba Elif Hanım, analog makinenin lensinde herhangi bir çizik veya mantar var mı acaba?',
      },
      {
        sender: 'elif',
        body: 'Merhaba Mert Bey, lens tertemiz ve bakımlı. Yeşilırmak kenarında elden teslim edebilirim, dilerseniz inceleyebilirsiniz.',
      },
      {
        sender: 'mert',
        body: 'Harika! Yarın saat 15:00 gibi merkezde buluşabiliriz.',
      },
    ],
  },
];

export const DEMO_ORIGIN = 'http://127.0.0.1:3000';
export const DEMO_AUCTION_TITLE = 'Amasya Sosyal Buluşma Organizasyonu';
export const DEMO_AUCTION_BID_KURUS = '150000';
export { DEMO_PASSWORD };
