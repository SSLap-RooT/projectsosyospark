export const LOCATION_SEED_VERSION = 'turkiyeapi-v1-2025-2026-05-21';
export const LOCATION_SEED_SOURCE = 'https://api.turkiyeapi.dev/v1/provinces';

export interface DistrictSeed {
  readonly code: number;
  readonly name: string;
  readonly slug: string;
}

export interface ProvinceSeed {
  readonly code: number;
  readonly name: string;
  readonly slug: string;
  readonly districts: readonly DistrictSeed[];
}

export const TURKIYE_LOCATION_SEED = [
  {
    code: 1,
    name: 'Adana',
    slug: 'adana',
    districts: [
      {
        code: 1757,
        name: 'Aladağ',
        slug: 'aladag',
      },
      {
        code: 1219,
        name: 'Ceyhan',
        slug: 'ceyhan',
      },
      {
        code: 2033,
        name: 'Çukurova',
        slug: 'cukurova',
      },
      {
        code: 1329,
        name: 'Feke',
        slug: 'feke',
      },
      {
        code: 1806,
        name: 'İmamoğlu',
        slug: 'imamoglu',
      },
      {
        code: 1437,
        name: 'Karaisalı',
        slug: 'karaisali',
      },
      {
        code: 1443,
        name: 'Karataş',
        slug: 'karatas',
      },
      {
        code: 1486,
        name: 'Kozan',
        slug: 'kozan',
      },
      {
        code: 1580,
        name: 'Pozantı',
        slug: 'pozanti',
      },
      {
        code: 1588,
        name: 'Saimbeyli',
        slug: 'saimbeyli',
      },
      {
        code: 2032,
        name: 'Sarıçam',
        slug: 'saricam',
      },
      {
        code: 1104,
        name: 'Seyhan',
        slug: 'seyhan',
      },
      {
        code: 1687,
        name: 'Tufanbeyli',
        slug: 'tufanbeyli',
      },
      {
        code: 1734,
        name: 'Yumurtalık',
        slug: 'yumurtalik',
      },
      {
        code: 1748,
        name: 'Yüreğir',
        slug: 'yuregir',
      },
    ],
  },
  {
    code: 2,
    name: 'Adıyaman',
    slug: 'adiyaman',
    districts: [
      {
        code: 1182,
        name: 'Besni',
        slug: 'besni',
      },
      {
        code: 1246,
        name: 'Çelikhan',
        slug: 'celikhan',
      },
      {
        code: 1347,
        name: 'Gerger',
        slug: 'gerger',
      },
      {
        code: 1354,
        name: 'Gölbaşı',
        slug: 'golbasi',
      },
      {
        code: 1425,
        name: 'Kahta',
        slug: 'kahta',
      },
      {
        code: 1105,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1592,
        name: 'Samsat',
        slug: 'samsat',
      },
      {
        code: 1985,
        name: 'Sincik',
        slug: 'sincik',
      },
      {
        code: 1989,
        name: 'Tut',
        slug: 'tut',
      },
    ],
  },
  {
    code: 3,
    name: 'Afyonkarahisar',
    slug: 'afyonkarahisar',
    districts: [
      {
        code: 1771,
        name: 'Başmakçı',
        slug: 'basmakci',
      },
      {
        code: 1773,
        name: 'Bayat',
        slug: 'bayat',
      },
      {
        code: 1200,
        name: 'Bolvadin',
        slug: 'bolvadin',
      },
      {
        code: 1239,
        name: 'Çay',
        slug: 'cay',
      },
      {
        code: 1906,
        name: 'Çobanlar',
        slug: 'cobanlar',
      },
      {
        code: 1267,
        name: 'Dazkırı',
        slug: 'dazkiri',
      },
      {
        code: 1281,
        name: 'Dinar',
        slug: 'dinar',
      },
      {
        code: 1306,
        name: 'Emirdağ',
        slug: 'emirdag',
      },
      {
        code: 1923,
        name: 'Evciler',
        slug: 'evciler',
      },
      {
        code: 1944,
        name: 'Hocalar',
        slug: 'hocalar',
      },
      {
        code: 1404,
        name: 'İhsaniye',
        slug: 'ihsaniye',
      },
      {
        code: 1809,
        name: 'İscehisar',
        slug: 'iscehisar',
      },
      {
        code: 1961,
        name: 'Kızılören',
        slug: 'kiziloren',
      },
      {
        code: 1108,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1594,
        name: 'Sandıklı',
        slug: 'sandikli',
      },
      {
        code: 1626,
        name: 'Sinanpaşa',
        slug: 'sinanpasa',
      },
      {
        code: 1639,
        name: 'Sultandağı',
        slug: 'sultandagi',
      },
      {
        code: 1664,
        name: 'Şuhut',
        slug: 'suhut',
      },
    ],
  },
  {
    code: 4,
    name: 'Ağrı',
    slug: 'agri',
    districts: [
      {
        code: 1283,
        name: 'Diyadin',
        slug: 'diyadin',
      },
      {
        code: 1287,
        name: 'Doğubayazıt',
        slug: 'dogubayazit',
      },
      {
        code: 1301,
        name: 'Eleşkirt',
        slug: 'eleskirt',
      },
      {
        code: 1379,
        name: 'Hamur',
        slug: 'hamur',
      },
      {
        code: 1111,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1568,
        name: 'Patnos',
        slug: 'patnos',
      },
      {
        code: 1667,
        name: 'Taşlıçay',
        slug: 'taslicay',
      },
      {
        code: 1691,
        name: 'Tutak',
        slug: 'tutak',
      },
    ],
  },
  {
    code: 5,
    name: 'Amasya',
    slug: 'amasya',
    districts: [
      {
        code: 1363,
        name: 'Göynücek',
        slug: 'goynucek',
      },
      {
        code: 1368,
        name: 'Gümüşhacıköy',
        slug: 'gumushacikoy',
      },
      {
        code: 1938,
        name: 'Hamamözü',
        slug: 'hamamozu',
      },
      {
        code: 1134,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1524,
        name: 'Merzifon',
        slug: 'merzifon',
      },
      {
        code: 1641,
        name: 'Suluova',
        slug: 'suluova',
      },
      {
        code: 1668,
        name: 'Taşova',
        slug: 'tasova',
      },
    ],
  },
  {
    code: 6,
    name: 'Ankara',
    slug: 'ankara',
    districts: [
      {
        code: 1872,
        name: 'Akyurt',
        slug: 'akyurt',
      },
      {
        code: 1130,
        name: 'Altındağ',
        slug: 'altindag',
      },
      {
        code: 1157,
        name: 'Ayaş',
        slug: 'ayas',
      },
      {
        code: 1167,
        name: 'Bala',
        slug: 'bala',
      },
      {
        code: 1187,
        name: 'Beypazarı',
        slug: 'beypazari',
      },
      {
        code: 1227,
        name: 'Çamlıdere',
        slug: 'camlidere',
      },
      {
        code: 1231,
        name: 'Çankaya',
        slug: 'cankaya',
      },
      {
        code: 1260,
        name: 'Çubuk',
        slug: 'cubuk',
      },
      {
        code: 1302,
        name: 'Elmadağ',
        slug: 'elmadag',
      },
      {
        code: 1922,
        name: 'Etimesgut',
        slug: 'etimesgut',
      },
      {
        code: 1924,
        name: 'Evren',
        slug: 'evren',
      },
      {
        code: 1744,
        name: 'Gölbaşı',
        slug: 'golbasi',
      },
      {
        code: 1365,
        name: 'Güdül',
        slug: 'gudul',
      },
      {
        code: 1387,
        name: 'Haymana',
        slug: 'haymana',
      },
      {
        code: 1815,
        name: 'Kahramankazan',
        slug: 'kahramankazan',
      },
      {
        code: 1427,
        name: 'Kalecik',
        slug: 'kalecik',
      },
      {
        code: 1745,
        name: 'Keçiören',
        slug: 'kecioren',
      },
      {
        code: 1473,
        name: 'Kızılcahamam',
        slug: 'kizilcahamam',
      },
      {
        code: 1746,
        name: 'Mamak',
        slug: 'mamak',
      },
      {
        code: 1539,
        name: 'Nallıhan',
        slug: 'nallihan',
      },
      {
        code: 1578,
        name: 'Polatlı',
        slug: 'polatli',
      },
      {
        code: 2034,
        name: 'Pursaklar',
        slug: 'pursaklar',
      },
      {
        code: 1747,
        name: 'Sincan',
        slug: 'sincan',
      },
      {
        code: 1658,
        name: 'Şereflikoçhisar',
        slug: 'sereflikochisar',
      },
      {
        code: 1723,
        name: 'Yenimahalle',
        slug: 'yenimahalle',
      },
    ],
  },
  {
    code: 7,
    name: 'Antalya',
    slug: 'antalya',
    districts: [
      {
        code: 1121,
        name: 'Akseki',
        slug: 'akseki',
      },
      {
        code: 2035,
        name: 'Aksu',
        slug: 'aksu',
      },
      {
        code: 1126,
        name: 'Alanya',
        slug: 'alanya',
      },
      {
        code: 1811,
        name: 'Demre',
        slug: 'demre',
      },
      {
        code: 2036,
        name: 'Döşemealtı',
        slug: 'dosemealti',
      },
      {
        code: 1303,
        name: 'Elmalı',
        slug: 'elmali',
      },
      {
        code: 1333,
        name: 'Finike',
        slug: 'finike',
      },
      {
        code: 1337,
        name: 'Gazipaşa',
        slug: 'gazipasa',
      },
      {
        code: 1370,
        name: 'Gündoğmuş',
        slug: 'gundogmus',
      },
      {
        code: 1946,
        name: 'İbradı',
        slug: 'ibradi',
      },
      {
        code: 1451,
        name: 'Kaş',
        slug: 'kas',
      },
      {
        code: 1959,
        name: 'Kemer',
        slug: 'kemer',
      },
      {
        code: 2037,
        name: 'Kepez',
        slug: 'kepez',
      },
      {
        code: 2038,
        name: 'Konyaaltı',
        slug: 'konyaalti',
      },
      {
        code: 1483,
        name: 'Korkuteli',
        slug: 'korkuteli',
      },
      {
        code: 1492,
        name: 'Kumluca',
        slug: 'kumluca',
      },
      {
        code: 1512,
        name: 'Manavgat',
        slug: 'manavgat',
      },
      {
        code: 2039,
        name: 'Muratpaşa',
        slug: 'muratpasa',
      },
      {
        code: 1616,
        name: 'Serik',
        slug: 'serik',
      },
    ],
  },
  {
    code: 8,
    name: 'Artvin',
    slug: 'artvin',
    districts: [
      {
        code: 1145,
        name: 'Ardanuç',
        slug: 'ardanuc',
      },
      {
        code: 1147,
        name: 'Arhavi',
        slug: 'arhavi',
      },
      {
        code: 1202,
        name: 'Borçka',
        slug: 'borcka',
      },
      {
        code: 1395,
        name: 'Hopa',
        slug: 'hopa',
      },
      {
        code: 2105,
        name: 'Kemalpaşa',
        slug: 'kemalpasa',
      },
      {
        code: 1152,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1828,
        name: 'Murgul',
        slug: 'murgul',
      },
      {
        code: 1653,
        name: 'Şavşat',
        slug: 'savsat',
      },
      {
        code: 1736,
        name: 'Yusufeli',
        slug: 'yusufeli',
      },
    ],
  },
  {
    code: 9,
    name: 'Aydın',
    slug: 'aydin',
    districts: [
      {
        code: 1206,
        name: 'Bozdoğan',
        slug: 'bozdogan',
      },
      {
        code: 1781,
        name: 'Buharkent',
        slug: 'buharkent',
      },
      {
        code: 1256,
        name: 'Çine',
        slug: 'cine',
      },
      {
        code: 2000,
        name: 'Didim',
        slug: 'didim',
      },
      {
        code: 2076,
        name: 'Efeler',
        slug: 'efeler',
      },
      {
        code: 1348,
        name: 'Germencik',
        slug: 'germencik',
      },
      {
        code: 1807,
        name: 'İncirliova',
        slug: 'incirliova',
      },
      {
        code: 1435,
        name: 'Karacasu',
        slug: 'karacasu',
      },
      {
        code: 1957,
        name: 'Karpuzlu',
        slug: 'karpuzlu',
      },
      {
        code: 1479,
        name: 'Koçarlı',
        slug: 'kocarli',
      },
      {
        code: 1968,
        name: 'Köşk',
        slug: 'kosk',
      },
      {
        code: 1497,
        name: 'Kuşadası',
        slug: 'kusadasi',
      },
      {
        code: 1498,
        name: 'Kuyucak',
        slug: 'kuyucak',
      },
      {
        code: 1542,
        name: 'Nazilli',
        slug: 'nazilli',
      },
      {
        code: 1637,
        name: 'Söke',
        slug: 'soke',
      },
      {
        code: 1640,
        name: 'Sultanhisar',
        slug: 'sultanhisar',
      },
      {
        code: 1724,
        name: 'Yenipazar',
        slug: 'yenipazar',
      },
    ],
  },
  {
    code: 10,
    name: 'Balıkesir',
    slug: 'balikesir',
    districts: [
      {
        code: 2077,
        name: 'Altıeylül',
        slug: 'altieylul',
      },
      {
        code: 1161,
        name: 'Ayvalık',
        slug: 'ayvalik',
      },
      {
        code: 1169,
        name: 'Balya',
        slug: 'balya',
      },
      {
        code: 1171,
        name: 'Bandırma',
        slug: 'bandirma',
      },
      {
        code: 1191,
        name: 'Bigadiç',
        slug: 'bigadic',
      },
      {
        code: 1216,
        name: 'Burhaniye',
        slug: 'burhaniye',
      },
      {
        code: 1291,
        name: 'Dursunbey',
        slug: 'dursunbey',
      },
      {
        code: 1294,
        name: 'Edremit',
        slug: 'edremit',
      },
      {
        code: 1310,
        name: 'Erdek',
        slug: 'erdek',
      },
      {
        code: 1928,
        name: 'Gömeç',
        slug: 'gomec',
      },
      {
        code: 1360,
        name: 'Gönen',
        slug: 'gonen',
      },
      {
        code: 1384,
        name: 'Havran',
        slug: 'havran',
      },
      {
        code: 1418,
        name: 'İvrindi',
        slug: 'ivrindi',
      },
      {
        code: 2078,
        name: 'Karesi',
        slug: 'karesi',
      },
      {
        code: 1462,
        name: 'Kepsut',
        slug: 'kepsut',
      },
      {
        code: 1514,
        name: 'Manyas',
        slug: 'manyas',
      },
      {
        code: 1824,
        name: 'Marmara',
        slug: 'marmara',
      },
      {
        code: 1608,
        name: 'Savaştepe',
        slug: 'savastepe',
      },
      {
        code: 1619,
        name: 'Sındırgı',
        slug: 'sindirgi',
      },
      {
        code: 1644,
        name: 'Susurluk',
        slug: 'susurluk',
      },
    ],
  },
  {
    code: 11,
    name: 'Bilecik',
    slug: 'bilecik',
    districts: [
      {
        code: 1210,
        name: 'Bozüyük',
        slug: 'bozuyuk',
      },
      {
        code: 1359,
        name: 'Gölpazarı',
        slug: 'golpazari',
      },
      {
        code: 1948,
        name: 'İnhisar',
        slug: 'inhisar',
      },
      {
        code: 1192,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1559,
        name: 'Osmaneli',
        slug: 'osmaneli',
      },
      {
        code: 1571,
        name: 'Pazaryeri',
        slug: 'pazaryeri',
      },
      {
        code: 1636,
        name: 'Söğüt',
        slug: 'sogut',
      },
      {
        code: 1857,
        name: 'Yenipazar',
        slug: 'yenipazar',
      },
    ],
  },
  {
    code: 12,
    name: 'Bingöl',
    slug: 'bingol',
    districts: [
      {
        code: 1750,
        name: 'Adaklı',
        slug: 'adakli',
      },
      {
        code: 1344,
        name: 'Genç',
        slug: 'genc',
      },
      {
        code: 1446,
        name: 'Karlıova',
        slug: 'karliova',
      },
      {
        code: 1475,
        name: 'Kiğı',
        slug: 'kigi',
      },
      {
        code: 1193,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1633,
        name: 'Solhan',
        slug: 'solhan',
      },
      {
        code: 1855,
        name: 'Yayladere',
        slug: 'yayladere',
      },
      {
        code: 1996,
        name: 'Yedisu',
        slug: 'yedisu',
      },
    ],
  },
  {
    code: 13,
    name: 'Bitlis',
    slug: 'bitlis',
    districts: [
      {
        code: 1106,
        name: 'Adilcevaz',
        slug: 'adilcevaz',
      },
      {
        code: 1112,
        name: 'Ahlat',
        slug: 'ahlat',
      },
      {
        code: 1798,
        name: 'Güroymak',
        slug: 'guroymak',
      },
      {
        code: 1394,
        name: 'Hizan',
        slug: 'hizan',
      },
      {
        code: 1196,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1537,
        name: 'Mutki',
        slug: 'mutki',
      },
      {
        code: 1669,
        name: 'Tatvan',
        slug: 'tatvan',
      },
    ],
  },
  {
    code: 14,
    name: 'Bolu',
    slug: 'bolu',
    districts: [
      {
        code: 1916,
        name: 'Dörtdivan',
        slug: 'dortdivan',
      },
      {
        code: 1346,
        name: 'Gerede',
        slug: 'gerede',
      },
      {
        code: 1364,
        name: 'Göynük',
        slug: 'goynuk',
      },
      {
        code: 1466,
        name: 'Kıbrıscık',
        slug: 'kibriscik',
      },
      {
        code: 1522,
        name: 'Mengen',
        slug: 'mengen',
      },
      {
        code: 1199,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1531,
        name: 'Mudurnu',
        slug: 'mudurnu',
      },
      {
        code: 1610,
        name: 'Seben',
        slug: 'seben',
      },
      {
        code: 1997,
        name: 'Yeniçağa',
        slug: 'yenicaga',
      },
    ],
  },
  {
    code: 15,
    name: 'Burdur',
    slug: 'burdur',
    districts: [
      {
        code: 1109,
        name: 'Ağlasun',
        slug: 'aglasun',
      },
      {
        code: 1874,
        name: 'Altınyayla',
        slug: 'altinyayla',
      },
      {
        code: 1211,
        name: 'Bucak',
        slug: 'bucak',
      },
      {
        code: 1899,
        name: 'Çavdır',
        slug: 'cavdir',
      },
      {
        code: 1903,
        name: 'Çeltikçi',
        slug: 'celtikci',
      },
      {
        code: 1357,
        name: 'Gölhisar',
        slug: 'golhisar',
      },
      {
        code: 1813,
        name: 'Karamanlı',
        slug: 'karamanli',
      },
      {
        code: 1816,
        name: 'Kemer',
        slug: 'kemer',
      },
      {
        code: 1215,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1672,
        name: 'Tefenni',
        slug: 'tefenni',
      },
      {
        code: 1728,
        name: 'Yeşilova',
        slug: 'yesilova',
      },
    ],
  },
  {
    code: 16,
    name: 'Bursa',
    slug: 'bursa',
    districts: [
      {
        code: 1783,
        name: 'Büyükorhan',
        slug: 'buyukorhan',
      },
      {
        code: 1343,
        name: 'Gemlik',
        slug: 'gemlik',
      },
      {
        code: 1935,
        name: 'Gürsu',
        slug: 'gursu',
      },
      {
        code: 1799,
        name: 'Harmancık',
        slug: 'harmancik',
      },
      {
        code: 1411,
        name: 'İnegöl',
        slug: 'inegol',
      },
      {
        code: 1420,
        name: 'İznik',
        slug: 'iznik',
      },
      {
        code: 1434,
        name: 'Karacabey',
        slug: 'karacabey',
      },
      {
        code: 1457,
        name: 'Keles',
        slug: 'keles',
      },
      {
        code: 1960,
        name: 'Kestel',
        slug: 'kestel',
      },
      {
        code: 1530,
        name: 'Mudanya',
        slug: 'mudanya',
      },
      {
        code: 1535,
        name: 'Mustafakemalpaşa',
        slug: 'mustafakemalpasa',
      },
      {
        code: 1829,
        name: 'Nilüfer',
        slug: 'nilufer',
      },
      {
        code: 1553,
        name: 'Orhaneli',
        slug: 'orhaneli',
      },
      {
        code: 1554,
        name: 'Orhangazi',
        slug: 'orhangazi',
      },
      {
        code: 1832,
        name: 'Osmangazi',
        slug: 'osmangazi',
      },
      {
        code: 1725,
        name: 'Yenişehir',
        slug: 'yenisehir',
      },
      {
        code: 1859,
        name: 'Yıldırım',
        slug: 'yildirim',
      },
    ],
  },
  {
    code: 17,
    name: 'Çanakkale',
    slug: 'canakkale',
    districts: [
      {
        code: 1160,
        name: 'Ayvacık',
        slug: 'ayvacik',
      },
      {
        code: 1180,
        name: 'Bayramiç',
        slug: 'bayramic',
      },
      {
        code: 1190,
        name: 'Biga',
        slug: 'biga',
      },
      {
        code: 1205,
        name: 'Bozcaada',
        slug: 'bozcaada',
      },
      {
        code: 1229,
        name: 'Çan',
        slug: 'can',
      },
      {
        code: 1293,
        name: 'Eceabat',
        slug: 'eceabat',
      },
      {
        code: 1326,
        name: 'Ezine',
        slug: 'ezine',
      },
      {
        code: 1340,
        name: 'Gelibolu',
        slug: 'gelibolu',
      },
      {
        code: 1408,
        name: 'Gökçeada',
        slug: 'gokceada',
      },
      {
        code: 1503,
        name: 'Lapseki',
        slug: 'lapseki',
      },
      {
        code: 1230,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1722,
        name: 'Yenice',
        slug: 'yenice',
      },
    ],
  },
  {
    code: 18,
    name: 'Çankırı',
    slug: 'cankiri',
    districts: [
      {
        code: 1765,
        name: 'Atkaracalar',
        slug: 'atkaracalar',
      },
      {
        code: 1885,
        name: 'Bayramören',
        slug: 'bayramoren',
      },
      {
        code: 1248,
        name: 'Çerkeş',
        slug: 'cerkes',
      },
      {
        code: 1300,
        name: 'Eldivan',
        slug: 'eldivan',
      },
      {
        code: 1399,
        name: 'Ilgaz',
        slug: 'ilgaz',
      },
      {
        code: 1817,
        name: 'Kızılırmak',
        slug: 'kizilirmak',
      },
      {
        code: 1963,
        name: 'Korgun',
        slug: 'korgun',
      },
      {
        code: 1494,
        name: 'Kurşunlu',
        slug: 'kursunlu',
      },
      {
        code: 1232,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1555,
        name: 'Orta',
        slug: 'orta',
      },
      {
        code: 1649,
        name: 'Şabanözü',
        slug: 'sabanozu',
      },
      {
        code: 1718,
        name: 'Yapraklı',
        slug: 'yaprakli',
      },
    ],
  },
  {
    code: 19,
    name: 'Çorum',
    slug: 'corum',
    districts: [
      {
        code: 1124,
        name: 'Alaca',
        slug: 'alaca',
      },
      {
        code: 1177,
        name: 'Bayat',
        slug: 'bayat',
      },
      {
        code: 1778,
        name: 'Boğazkale',
        slug: 'bogazkale',
      },
      {
        code: 1911,
        name: 'Dodurga',
        slug: 'dodurga',
      },
      {
        code: 1414,
        name: 'İskilip',
        slug: 'iskilip',
      },
      {
        code: 1445,
        name: 'Kargı',
        slug: 'kargi',
      },
      {
        code: 1972,
        name: 'Laçin',
        slug: 'lacin',
      },
      {
        code: 1520,
        name: 'Mecitözü',
        slug: 'mecitozu',
      },
      {
        code: 1259,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1976,
        name: 'Oğuzlar',
        slug: 'oguzlar',
      },
      {
        code: 1556,
        name: 'Ortaköy',
        slug: 'ortakoy',
      },
      {
        code: 1558,
        name: 'Osmancık',
        slug: 'osmancik',
      },
      {
        code: 1642,
        name: 'Sungurlu',
        slug: 'sungurlu',
      },
      {
        code: 1850,
        name: 'Uğurludağ',
        slug: 'ugurludag',
      },
    ],
  },
  {
    code: 20,
    name: 'Denizli',
    slug: 'denizli',
    districts: [
      {
        code: 1102,
        name: 'Acıpayam',
        slug: 'acipayam',
      },
      {
        code: 1769,
        name: 'Babadağ',
        slug: 'babadag',
      },
      {
        code: 1881,
        name: 'Baklan',
        slug: 'baklan',
      },
      {
        code: 1774,
        name: 'Bekilli',
        slug: 'bekilli',
      },
      {
        code: 1888,
        name: 'Beyağaç',
        slug: 'beyagac',
      },
      {
        code: 1889,
        name: 'Bozkurt',
        slug: 'bozkurt',
      },
      {
        code: 1214,
        name: 'Buldan',
        slug: 'buldan',
      },
      {
        code: 1224,
        name: 'Çal',
        slug: 'cal',
      },
      {
        code: 1226,
        name: 'Çameli',
        slug: 'cameli',
      },
      {
        code: 1233,
        name: 'Çardak',
        slug: 'cardak',
      },
      {
        code: 1257,
        name: 'Çivril',
        slug: 'civril',
      },
      {
        code: 1371,
        name: 'Güney',
        slug: 'guney',
      },
      {
        code: 1803,
        name: 'Honaz',
        slug: 'honaz',
      },
      {
        code: 1426,
        name: 'Kale',
        slug: 'kale',
      },
      {
        code: 2079,
        name: 'Merkezefendi',
        slug: 'merkezefendi',
      },
      {
        code: 1871,
        name: 'Pamukkale',
        slug: 'pamukkale',
      },
      {
        code: 1597,
        name: 'Sarayköy',
        slug: 'saraykoy',
      },
      {
        code: 1840,
        name: 'Serinhisar',
        slug: 'serinhisar',
      },
      {
        code: 1670,
        name: 'Tavas',
        slug: 'tavas',
      },
    ],
  },
  {
    code: 21,
    name: 'Diyarbakır',
    slug: 'diyarbakir',
    districts: [
      {
        code: 2040,
        name: 'Bağlar',
        slug: 'baglar',
      },
      {
        code: 1195,
        name: 'Bismil',
        slug: 'bismil',
      },
      {
        code: 1249,
        name: 'Çermik',
        slug: 'cermik',
      },
      {
        code: 1253,
        name: 'Çınar',
        slug: 'cinar',
      },
      {
        code: 1263,
        name: 'Çüngüş',
        slug: 'cungus',
      },
      {
        code: 1278,
        name: 'Dicle',
        slug: 'dicle',
      },
      {
        code: 1791,
        name: 'Eğil',
        slug: 'egil',
      },
      {
        code: 1315,
        name: 'Ergani',
        slug: 'ergani',
      },
      {
        code: 1381,
        name: 'Hani',
        slug: 'hani',
      },
      {
        code: 1389,
        name: 'Hazro',
        slug: 'hazro',
      },
      {
        code: 2041,
        name: 'Kayapınar',
        slug: 'kayapinar',
      },
      {
        code: 1962,
        name: 'Kocaköy',
        slug: 'kocakoy',
      },
      {
        code: 1490,
        name: 'Kulp',
        slug: 'kulp',
      },
      {
        code: 1504,
        name: 'Lice',
        slug: 'lice',
      },
      {
        code: 1624,
        name: 'Silvan',
        slug: 'silvan',
      },
      {
        code: 2042,
        name: 'Sur',
        slug: 'sur',
      },
      {
        code: 2043,
        name: 'Yenişehir',
        slug: 'yenisehir',
      },
    ],
  },
  {
    code: 22,
    name: 'Edirne',
    slug: 'edirne',
    districts: [
      {
        code: 1307,
        name: 'Enez',
        slug: 'enez',
      },
      {
        code: 1385,
        name: 'Havsa',
        slug: 'havsa',
      },
      {
        code: 1412,
        name: 'İpsala',
        slug: 'ipsala',
      },
      {
        code: 1464,
        name: 'Keşan',
        slug: 'kesan',
      },
      {
        code: 1502,
        name: 'Lalapaşa',
        slug: 'lalapasa',
      },
      {
        code: 1523,
        name: 'Meriç',
        slug: 'meric',
      },
      {
        code: 1295,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1988,
        name: 'Süloğlu',
        slug: 'suloglu',
      },
      {
        code: 1705,
        name: 'Uzunköprü',
        slug: 'uzunkopru',
      },
    ],
  },
  {
    code: 23,
    name: 'Elazığ',
    slug: 'elazig',
    districts: [
      {
        code: 1110,
        name: 'Ağın',
        slug: 'agin',
      },
      {
        code: 1873,
        name: 'Alacakaya',
        slug: 'alacakaya',
      },
      {
        code: 1762,
        name: 'Arıcak',
        slug: 'aricak',
      },
      {
        code: 1173,
        name: 'Baskil',
        slug: 'baskil',
      },
      {
        code: 1438,
        name: 'Karakoçan',
        slug: 'karakocan',
      },
      {
        code: 1455,
        name: 'Keban',
        slug: 'keban',
      },
      {
        code: 1820,
        name: 'Kovancılar',
        slug: 'kovancilar',
      },
      {
        code: 1506,
        name: 'Maden',
        slug: 'maden',
      },
      {
        code: 1298,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1566,
        name: 'Palu',
        slug: 'palu',
      },
      {
        code: 1631,
        name: 'Sivrice',
        slug: 'sivrice',
      },
    ],
  },
  {
    code: 24,
    name: 'Erzincan',
    slug: 'erzincan',
    districts: [
      {
        code: 1243,
        name: 'Çayırlı',
        slug: 'cayirli',
      },
      {
        code: 1406,
        name: 'İliç',
        slug: 'ilic',
      },
      {
        code: 1459,
        name: 'Kemah',
        slug: 'kemah',
      },
      {
        code: 1460,
        name: 'Kemaliye',
        slug: 'kemaliye',
      },
      {
        code: 1318,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1977,
        name: 'Otlukbeli',
        slug: 'otlukbeli',
      },
      {
        code: 1583,
        name: 'Refahiye',
        slug: 'refahiye',
      },
      {
        code: 1675,
        name: 'Tercan',
        slug: 'tercan',
      },
      {
        code: 1853,
        name: 'Üzümlü',
        slug: 'uzumlu',
      },
    ],
  },
  {
    code: 25,
    name: 'Erzurum',
    slug: 'erzurum',
    districts: [
      {
        code: 1153,
        name: 'Aşkale',
        slug: 'askale',
      },
      {
        code: 1945,
        name: 'Aziziye',
        slug: 'aziziye',
      },
      {
        code: 1235,
        name: 'Çat',
        slug: 'cat',
      },
      {
        code: 1392,
        name: 'Hınıs',
        slug: 'hinis',
      },
      {
        code: 1396,
        name: 'Horasan',
        slug: 'horasan',
      },
      {
        code: 1416,
        name: 'İspir',
        slug: 'ispir',
      },
      {
        code: 1812,
        name: 'Karaçoban',
        slug: 'karacoban',
      },
      {
        code: 1444,
        name: 'Karayazı',
        slug: 'karayazi',
      },
      {
        code: 1967,
        name: 'Köprüköy',
        slug: 'koprukoy',
      },
      {
        code: 1540,
        name: 'Narman',
        slug: 'narman',
      },
      {
        code: 1550,
        name: 'Oltu',
        slug: 'oltu',
      },
      {
        code: 1551,
        name: 'Olur',
        slug: 'olur',
      },
      {
        code: 2044,
        name: 'Palandöken',
        slug: 'palandoken',
      },
      {
        code: 1567,
        name: 'Pasinler',
        slug: 'pasinler',
      },
      {
        code: 1865,
        name: 'Pazaryolu',
        slug: 'pazaryolu',
      },
      {
        code: 1657,
        name: 'Şenkaya',
        slug: 'senkaya',
      },
      {
        code: 1674,
        name: 'Tekman',
        slug: 'tekman',
      },
      {
        code: 1683,
        name: 'Tortum',
        slug: 'tortum',
      },
      {
        code: 1851,
        name: 'Uzundere',
        slug: 'uzundere',
      },
      {
        code: 2045,
        name: 'Yakutiye',
        slug: 'yakutiye',
      },
    ],
  },
  {
    code: 26,
    name: 'Eskişehir',
    slug: 'eskisehir',
    districts: [
      {
        code: 1759,
        name: 'Alpu',
        slug: 'alpu',
      },
      {
        code: 1777,
        name: 'Beylikova',
        slug: 'beylikova',
      },
      {
        code: 1255,
        name: 'Çifteler',
        slug: 'cifteler',
      },
      {
        code: 1934,
        name: 'Günyüzü',
        slug: 'gunyuzu',
      },
      {
        code: 1939,
        name: 'Han',
        slug: 'han',
      },
      {
        code: 1808,
        name: 'İnönü',
        slug: 'inonu',
      },
      {
        code: 1508,
        name: 'Mahmudiye',
        slug: 'mahmudiye',
      },
      {
        code: 1973,
        name: 'Mihalgazi',
        slug: 'mihalgazi',
      },
      {
        code: 1527,
        name: 'Mihalıççık',
        slug: 'mihaliccik',
      },
      {
        code: 2046,
        name: 'Odunpazarı',
        slug: 'odunpazari',
      },
      {
        code: 1599,
        name: 'Sarıcakaya',
        slug: 'saricakaya',
      },
      {
        code: 1618,
        name: 'Seyitgazi',
        slug: 'seyitgazi',
      },
      {
        code: 1632,
        name: 'Sivrihisar',
        slug: 'sivrihisar',
      },
      {
        code: 2047,
        name: 'Tepebaşı',
        slug: 'tepebasi',
      },
    ],
  },
  {
    code: 27,
    name: 'Gaziantep',
    slug: 'gaziantep',
    districts: [
      {
        code: 1139,
        name: 'Araban',
        slug: 'araban',
      },
      {
        code: 1415,
        name: 'İslahiye',
        slug: 'islahiye',
      },
      {
        code: 1956,
        name: 'Karkamış',
        slug: 'karkamis',
      },
      {
        code: 1546,
        name: 'Nizip',
        slug: 'nizip',
      },
      {
        code: 1974,
        name: 'Nurdağı',
        slug: 'nurdagi',
      },
      {
        code: 1549,
        name: 'Oğuzeli',
        slug: 'oguzeli',
      },
      {
        code: 1841,
        name: 'Şahinbey',
        slug: 'sahinbey',
      },
      {
        code: 1844,
        name: 'Şehitkamil',
        slug: 'sehitkamil',
      },
      {
        code: 1720,
        name: 'Yavuzeli',
        slug: 'yavuzeli',
      },
    ],
  },
  {
    code: 28,
    name: 'Giresun',
    slug: 'giresun',
    districts: [
      {
        code: 1133,
        name: 'Alucra',
        slug: 'alucra',
      },
      {
        code: 1212,
        name: 'Bulancak',
        slug: 'bulancak',
      },
      {
        code: 1893,
        name: 'Çamoluk',
        slug: 'camoluk',
      },
      {
        code: 1894,
        name: 'Çanakçı',
        slug: 'canakci',
      },
      {
        code: 1272,
        name: 'Dereli',
        slug: 'dereli',
      },
      {
        code: 1912,
        name: 'Doğankent',
        slug: 'dogankent',
      },
      {
        code: 1320,
        name: 'Espiye',
        slug: 'espiye',
      },
      {
        code: 1324,
        name: 'Eynesil',
        slug: 'eynesil',
      },
      {
        code: 1361,
        name: 'Görele',
        slug: 'gorele',
      },
      {
        code: 1930,
        name: 'Güce',
        slug: 'guce',
      },
      {
        code: 1465,
        name: 'Keşap',
        slug: 'kesap',
      },
      {
        code: 1352,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1837,
        name: 'Piraziz',
        slug: 'piraziz',
      },
      {
        code: 1654,
        name: 'Şebinkarahisar',
        slug: 'sebinkarahisar',
      },
      {
        code: 1678,
        name: 'Tirebolu',
        slug: 'tirebolu',
      },
      {
        code: 1854,
        name: 'Yağlıdere',
        slug: 'yaglidere',
      },
    ],
  },
  {
    code: 29,
    name: 'Gümüşhane',
    slug: 'gumushane',
    districts: [
      {
        code: 1458,
        name: 'Kelkit',
        slug: 'kelkit',
      },
      {
        code: 1822,
        name: 'Köse',
        slug: 'kose',
      },
      {
        code: 1971,
        name: 'Kürtün',
        slug: 'kurtun',
      },
      {
        code: 1369,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1660,
        name: 'Şiran',
        slug: 'siran',
      },
      {
        code: 1684,
        name: 'Torul',
        slug: 'torul',
      },
    ],
  },
  {
    code: 30,
    name: 'Hakkari',
    slug: 'hakkari',
    districts: [
      {
        code: 1261,
        name: 'Çukurca',
        slug: 'cukurca',
      },
      {
        code: 2107,
        name: 'Derecik',
        slug: 'derecik',
      },
      {
        code: 1377,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1656,
        name: 'Şemdinli',
        slug: 'semdinli',
      },
      {
        code: 1737,
        name: 'Yüksekova',
        slug: 'yuksekova',
      },
    ],
  },
  {
    code: 31,
    name: 'Hatay',
    slug: 'hatay',
    districts: [
      {
        code: 1131,
        name: 'Altınözü',
        slug: 'altinozu',
      },
      {
        code: 2080,
        name: 'Antakya',
        slug: 'antakya',
      },
      {
        code: 2081,
        name: 'Arsuz',
        slug: 'arsuz',
      },
      {
        code: 1887,
        name: 'Belen',
        slug: 'belen',
      },
      {
        code: 2082,
        name: 'Defne',
        slug: 'defne',
      },
      {
        code: 1289,
        name: 'Dörtyol',
        slug: 'dortyol',
      },
      {
        code: 1792,
        name: 'Erzin',
        slug: 'erzin',
      },
      {
        code: 1382,
        name: 'Hassa',
        slug: 'hassa',
      },
      {
        code: 1413,
        name: 'İskenderun',
        slug: 'iskenderun',
      },
      {
        code: 1468,
        name: 'Kırıkhan',
        slug: 'kirikhan',
      },
      {
        code: 1970,
        name: 'Kumlu',
        slug: 'kumlu',
      },
      {
        code: 2083,
        name: 'Payas',
        slug: 'payas',
      },
      {
        code: 1585,
        name: 'Reyhanlı',
        slug: 'reyhanli',
      },
      {
        code: 1591,
        name: 'Samandağ',
        slug: 'samandag',
      },
      {
        code: 1721,
        name: 'Yayladağı',
        slug: 'yayladagi',
      },
    ],
  },
  {
    code: 32,
    name: 'Isparta',
    slug: 'isparta',
    districts: [
      {
        code: 1755,
        name: 'Aksu',
        slug: 'aksu',
      },
      {
        code: 1154,
        name: 'Atabey',
        slug: 'atabey',
      },
      {
        code: 1297,
        name: 'Eğirdir',
        slug: 'egirdir',
      },
      {
        code: 1341,
        name: 'Gelendost',
        slug: 'gelendost',
      },
      {
        code: 1929,
        name: 'Gönen',
        slug: 'gonen',
      },
      {
        code: 1456,
        name: 'Keçiborlu',
        slug: 'keciborlu',
      },
      {
        code: 1401,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1615,
        name: 'Senirkent',
        slug: 'senirkent',
      },
      {
        code: 1648,
        name: 'Sütçüler',
        slug: 'sutculer',
      },
      {
        code: 1651,
        name: 'Şarkikaraağaç',
        slug: 'sarkikaraagac',
      },
      {
        code: 1699,
        name: 'Uluborlu',
        slug: 'uluborlu',
      },
      {
        code: 1717,
        name: 'Yalvaç',
        slug: 'yalvac',
      },
      {
        code: 2001,
        name: 'Yenişarbademli',
        slug: 'yenisarbademli',
      },
    ],
  },
  {
    code: 33,
    name: 'Mersin',
    slug: 'mersin',
    districts: [
      {
        code: 2064,
        name: 'Akdeniz',
        slug: 'akdeniz',
      },
      {
        code: 1135,
        name: 'Anamur',
        slug: 'anamur',
      },
      {
        code: 1766,
        name: 'Aydıncık',
        slug: 'aydincik',
      },
      {
        code: 1779,
        name: 'Bozyazı',
        slug: 'bozyazi',
      },
      {
        code: 1892,
        name: 'Çamlıyayla',
        slug: 'camliyayla',
      },
      {
        code: 1311,
        name: 'Erdemli',
        slug: 'erdemli',
      },
      {
        code: 1366,
        name: 'Gülnar',
        slug: 'gulnar',
      },
      {
        code: 2065,
        name: 'Mezitli',
        slug: 'mezitli',
      },
      {
        code: 1536,
        name: 'Mut',
        slug: 'mut',
      },
      {
        code: 1621,
        name: 'Silifke',
        slug: 'silifke',
      },
      {
        code: 1665,
        name: 'Tarsus',
        slug: 'tarsus',
      },
      {
        code: 2066,
        name: 'Toroslar',
        slug: 'toroslar',
      },
      {
        code: 2067,
        name: 'Yenişehir',
        slug: 'yenisehir',
      },
    ],
  },
  {
    code: 34,
    name: 'İstanbul',
    slug: 'istanbul',
    districts: [
      {
        code: 1103,
        name: 'Adalar',
        slug: 'adalar',
      },
      {
        code: 2048,
        name: 'Arnavutköy',
        slug: 'arnavutkoy',
      },
      {
        code: 2049,
        name: 'Ataşehir',
        slug: 'atasehir',
      },
      {
        code: 2003,
        name: 'Avcılar',
        slug: 'avcilar',
      },
      {
        code: 2004,
        name: 'Bağcılar',
        slug: 'bagcilar',
      },
      {
        code: 2005,
        name: 'Bahçelievler',
        slug: 'bahcelievler',
      },
      {
        code: 1166,
        name: 'Bakırköy',
        slug: 'bakirkoy',
      },
      {
        code: 2050,
        name: 'Başakşehir',
        slug: 'basaksehir',
      },
      {
        code: 1886,
        name: 'Bayrampaşa',
        slug: 'bayrampasa',
      },
      {
        code: 1183,
        name: 'Beşiktaş',
        slug: 'besiktas',
      },
      {
        code: 1185,
        name: 'Beykoz',
        slug: 'beykoz',
      },
      {
        code: 2051,
        name: 'Beylikdüzü',
        slug: 'beylikduzu',
      },
      {
        code: 1186,
        name: 'Beyoğlu',
        slug: 'beyoglu',
      },
      {
        code: 1782,
        name: 'Büyükçekmece',
        slug: 'buyukcekmece',
      },
      {
        code: 1237,
        name: 'Çatalca',
        slug: 'catalca',
      },
      {
        code: 2052,
        name: 'Çekmeköy',
        slug: 'cekmekoy',
      },
      {
        code: 2016,
        name: 'Esenler',
        slug: 'esenler',
      },
      {
        code: 2053,
        name: 'Esenyurt',
        slug: 'esenyurt',
      },
      {
        code: 1325,
        name: 'Eyüpsultan',
        slug: 'eyupsultan',
      },
      {
        code: 1327,
        name: 'Fatih',
        slug: 'fatih',
      },
      {
        code: 1336,
        name: 'Gaziosmanpaşa',
        slug: 'gaziosmanpasa',
      },
      {
        code: 2010,
        name: 'Güngören',
        slug: 'gungoren',
      },
      {
        code: 1421,
        name: 'Kadıköy',
        slug: 'kadikoy',
      },
      {
        code: 1810,
        name: 'Kağıthane',
        slug: 'kagithane',
      },
      {
        code: 1449,
        name: 'Kartal',
        slug: 'kartal',
      },
      {
        code: 1823,
        name: 'Küçükçekmece',
        slug: 'kucukcekmece',
      },
      {
        code: 2012,
        name: 'Maltepe',
        slug: 'maltepe',
      },
      {
        code: 1835,
        name: 'Pendik',
        slug: 'pendik',
      },
      {
        code: 2054,
        name: 'Sancaktepe',
        slug: 'sancaktepe',
      },
      {
        code: 1604,
        name: 'Sarıyer',
        slug: 'sariyer',
      },
      {
        code: 1622,
        name: 'Silivri',
        slug: 'silivri',
      },
      {
        code: 2014,
        name: 'Sultanbeyli',
        slug: 'sultanbeyli',
      },
      {
        code: 2055,
        name: 'Sultangazi',
        slug: 'sultangazi',
      },
      {
        code: 1659,
        name: 'Şile',
        slug: 'sile',
      },
      {
        code: 1663,
        name: 'Şişli',
        slug: 'sisli',
      },
      {
        code: 2015,
        name: 'Tuzla',
        slug: 'tuzla',
      },
      {
        code: 1852,
        name: 'Ümraniye',
        slug: 'umraniye',
      },
      {
        code: 1708,
        name: 'Üsküdar',
        slug: 'uskudar',
      },
      {
        code: 1739,
        name: 'Zeytinburnu',
        slug: 'zeytinburnu',
      },
    ],
  },
  {
    code: 35,
    name: 'İzmir',
    slug: 'izmir',
    districts: [
      {
        code: 1128,
        name: 'Aliağa',
        slug: 'aliaga',
      },
      {
        code: 2006,
        name: 'Balçova',
        slug: 'balcova',
      },
      {
        code: 1178,
        name: 'Bayındır',
        slug: 'bayindir',
      },
      {
        code: 2056,
        name: 'Bayraklı',
        slug: 'bayrakli',
      },
      {
        code: 1181,
        name: 'Bergama',
        slug: 'bergama',
      },
      {
        code: 1776,
        name: 'Beydağ',
        slug: 'beydag',
      },
      {
        code: 1203,
        name: 'Bornova',
        slug: 'bornova',
      },
      {
        code: 1780,
        name: 'Buca',
        slug: 'buca',
      },
      {
        code: 1251,
        name: 'Çeşme',
        slug: 'cesme',
      },
      {
        code: 2007,
        name: 'Çiğli',
        slug: 'cigli',
      },
      {
        code: 1280,
        name: 'Dikili',
        slug: 'dikili',
      },
      {
        code: 1334,
        name: 'Foça',
        slug: 'foca',
      },
      {
        code: 2009,
        name: 'Gaziemir',
        slug: 'gaziemir',
      },
      {
        code: 2018,
        name: 'Güzelbahçe',
        slug: 'guzelbahce',
      },
      {
        code: 2057,
        name: 'Karabağlar',
        slug: 'karabaglar',
      },
      {
        code: 1432,
        name: 'Karaburun',
        slug: 'karaburun',
      },
      {
        code: 1448,
        name: 'Karşıyaka',
        slug: 'karsiyaka',
      },
      {
        code: 1461,
        name: 'Kemalpaşa',
        slug: 'kemalpasa',
      },
      {
        code: 1467,
        name: 'Kınık',
        slug: 'kinik',
      },
      {
        code: 1477,
        name: 'Kiraz',
        slug: 'kiraz',
      },
      {
        code: 1819,
        name: 'Konak',
        slug: 'konak',
      },
      {
        code: 1826,
        name: 'Menderes',
        slug: 'menderes',
      },
      {
        code: 1521,
        name: 'Menemen',
        slug: 'menemen',
      },
      {
        code: 2013,
        name: 'Narlıdere',
        slug: 'narlidere',
      },
      {
        code: 1563,
        name: 'Ödemiş',
        slug: 'odemis',
      },
      {
        code: 1611,
        name: 'Seferihisar',
        slug: 'seferihisar',
      },
      {
        code: 1612,
        name: 'Selçuk',
        slug: 'selcuk',
      },
      {
        code: 1677,
        name: 'Tire',
        slug: 'tire',
      },
      {
        code: 1682,
        name: 'Torbalı',
        slug: 'torbali',
      },
      {
        code: 1703,
        name: 'Urla',
        slug: 'urla',
      },
    ],
  },
  {
    code: 36,
    name: 'Kars',
    slug: 'kars',
    districts: [
      {
        code: 1756,
        name: 'Akyaka',
        slug: 'akyaka',
      },
      {
        code: 1149,
        name: 'Arpaçay',
        slug: 'arpacay',
      },
      {
        code: 1279,
        name: 'Digor',
        slug: 'digor',
      },
      {
        code: 1424,
        name: 'Kağızman',
        slug: 'kagizman',
      },
      {
        code: 1447,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1601,
        name: 'Sarıkamış',
        slug: 'sarikamis',
      },
      {
        code: 1614,
        name: 'Selim',
        slug: 'selim',
      },
      {
        code: 1645,
        name: 'Susuz',
        slug: 'susuz',
      },
    ],
  },
  {
    code: 37,
    name: 'Kastamonu',
    slug: 'kastamonu',
    districts: [
      {
        code: 1101,
        name: 'Abana',
        slug: 'abana',
      },
      {
        code: 1867,
        name: 'Ağlı',
        slug: 'agli',
      },
      {
        code: 1140,
        name: 'Araç',
        slug: 'arac',
      },
      {
        code: 1162,
        name: 'Azdavay',
        slug: 'azdavay',
      },
      {
        code: 1208,
        name: 'Bozkurt',
        slug: 'bozkurt',
      },
      {
        code: 1221,
        name: 'Cide',
        slug: 'cide',
      },
      {
        code: 1238,
        name: 'Çatalzeytin',
        slug: 'catalzeytin',
      },
      {
        code: 1264,
        name: 'Daday',
        slug: 'daday',
      },
      {
        code: 1277,
        name: 'Devrekani',
        slug: 'devrekani',
      },
      {
        code: 1915,
        name: 'Doğanyurt',
        slug: 'doganyurt',
      },
      {
        code: 1940,
        name: 'Hanönü',
        slug: 'hanonu',
      },
      {
        code: 1805,
        name: 'İhsangazi',
        slug: 'ihsangazi',
      },
      {
        code: 1410,
        name: 'İnebolu',
        slug: 'inebolu',
      },
      {
        code: 1499,
        name: 'Küre',
        slug: 'kure',
      },
      {
        code: 1450,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1836,
        name: 'Pınarbaşı',
        slug: 'pinarbasi',
      },
      {
        code: 1984,
        name: 'Seydiler',
        slug: 'seydiler',
      },
      {
        code: 1845,
        name: 'Şenpazar',
        slug: 'senpazar',
      },
      {
        code: 1666,
        name: 'Taşköprü',
        slug: 'taskopru',
      },
      {
        code: 1685,
        name: 'Tosya',
        slug: 'tosya',
      },
    ],
  },
  {
    code: 38,
    name: 'Kayseri',
    slug: 'kayseri',
    districts: [
      {
        code: 1752,
        name: 'Akkışla',
        slug: 'akkisla',
      },
      {
        code: 1218,
        name: 'Bünyan',
        slug: 'bunyan',
      },
      {
        code: 1275,
        name: 'Develi',
        slug: 'develi',
      },
      {
        code: 1330,
        name: 'Felahiye',
        slug: 'felahiye',
      },
      {
        code: 1936,
        name: 'Hacılar',
        slug: 'hacilar',
      },
      {
        code: 1409,
        name: 'İncesu',
        slug: 'incesu',
      },
      {
        code: 1863,
        name: 'Kocasinan',
        slug: 'kocasinan',
      },
      {
        code: 1864,
        name: 'Melikgazi',
        slug: 'melikgazi',
      },
      {
        code: 1978,
        name: 'Özvatan',
        slug: 'ozvatan',
      },
      {
        code: 1576,
        name: 'Pınarbaşı',
        slug: 'pinarbasi',
      },
      {
        code: 1603,
        name: 'Sarıoğlan',
        slug: 'sarioglan',
      },
      {
        code: 1605,
        name: 'Sarız',
        slug: 'sariz',
      },
      {
        code: 1846,
        name: 'Talas',
        slug: 'talas',
      },
      {
        code: 1680,
        name: 'Tomarza',
        slug: 'tomarza',
      },
      {
        code: 1715,
        name: 'Yahyalı',
        slug: 'yahyali',
      },
      {
        code: 1727,
        name: 'Yeşilhisar',
        slug: 'yesilhisar',
      },
    ],
  },
  {
    code: 39,
    name: 'Kırklareli',
    slug: 'kirklareli',
    districts: [
      {
        code: 1163,
        name: 'Babaeski',
        slug: 'babaeski',
      },
      {
        code: 1270,
        name: 'Demirköy',
        slug: 'demirkoy',
      },
      {
        code: 1480,
        name: 'Kofçaz',
        slug: 'kofcaz',
      },
      {
        code: 1505,
        name: 'Lüleburgaz',
        slug: 'luleburgaz',
      },
      {
        code: 1471,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1572,
        name: 'Pehlivanköy',
        slug: 'pehlivankoy',
      },
      {
        code: 1577,
        name: 'Pınarhisar',
        slug: 'pinarhisar',
      },
      {
        code: 1714,
        name: 'Vize',
        slug: 'vize',
      },
    ],
  },
  {
    code: 40,
    name: 'Kırşehir',
    slug: 'kirsehir',
    districts: [
      {
        code: 1869,
        name: 'Akçakent',
        slug: 'akcakent',
      },
      {
        code: 1754,
        name: 'Akpınar',
        slug: 'akpinar',
      },
      {
        code: 1890,
        name: 'Boztepe',
        slug: 'boztepe',
      },
      {
        code: 1254,
        name: 'Çiçekdağı',
        slug: 'cicekdagi',
      },
      {
        code: 1429,
        name: 'Kaman',
        slug: 'kaman',
      },
      {
        code: 1472,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1529,
        name: 'Mucur',
        slug: 'mucur',
      },
    ],
  },
  {
    code: 41,
    name: 'Kocaeli',
    slug: 'kocaeli',
    districts: [
      {
        code: 2058,
        name: 'Başiskele',
        slug: 'basiskele',
      },
      {
        code: 2059,
        name: 'Çayırova',
        slug: 'cayirova',
      },
      {
        code: 2060,
        name: 'Darıca',
        slug: 'darica',
      },
      {
        code: 2030,
        name: 'Derince',
        slug: 'derince',
      },
      {
        code: 2061,
        name: 'Dilovası',
        slug: 'dilovasi',
      },
      {
        code: 1338,
        name: 'Gebze',
        slug: 'gebze',
      },
      {
        code: 1355,
        name: 'Gölcük',
        slug: 'golcuk',
      },
      {
        code: 2062,
        name: 'İzmit',
        slug: 'izmit',
      },
      {
        code: 1430,
        name: 'Kandıra',
        slug: 'kandira',
      },
      {
        code: 1440,
        name: 'Karamürsel',
        slug: 'karamursel',
      },
      {
        code: 2063,
        name: 'Kartepe',
        slug: 'kartepe',
      },
      {
        code: 1821,
        name: 'Körfez',
        slug: 'korfez',
      },
    ],
  },
  {
    code: 42,
    name: 'Konya',
    slug: 'konya',
    districts: [
      {
        code: 1868,
        name: 'Ahırlı',
        slug: 'ahirli',
      },
      {
        code: 1753,
        name: 'Akören',
        slug: 'akoren',
      },
      {
        code: 1122,
        name: 'Akşehir',
        slug: 'aksehir',
      },
      {
        code: 1760,
        name: 'Altınekin',
        slug: 'altinekin',
      },
      {
        code: 1188,
        name: 'Beyşehir',
        slug: 'beysehir',
      },
      {
        code: 1207,
        name: 'Bozkır',
        slug: 'bozkir',
      },
      {
        code: 1222,
        name: 'Cihanbeyli',
        slug: 'cihanbeyli',
      },
      {
        code: 1902,
        name: 'Çeltik',
        slug: 'celtik',
      },
      {
        code: 1262,
        name: 'Çumra',
        slug: 'cumra',
      },
      {
        code: 1907,
        name: 'Derbent',
        slug: 'derbent',
      },
      {
        code: 1789,
        name: 'Derebucak',
        slug: 'derebucak',
      },
      {
        code: 1285,
        name: 'Doğanhisar',
        slug: 'doganhisar',
      },
      {
        code: 1920,
        name: 'Emirgazi',
        slug: 'emirgazi',
      },
      {
        code: 1312,
        name: 'Ereğli',
        slug: 'eregli',
      },
      {
        code: 1933,
        name: 'Güneysınır',
        slug: 'guneysinir',
      },
      {
        code: 1375,
        name: 'Hadim',
        slug: 'hadim',
      },
      {
        code: 1937,
        name: 'Halkapınar',
        slug: 'halkapinar',
      },
      {
        code: 1804,
        name: 'Hüyük',
        slug: 'huyuk',
      },
      {
        code: 1400,
        name: 'Ilgın',
        slug: 'ilgin',
      },
      {
        code: 1422,
        name: 'Kadınhanı',
        slug: 'kadinhani',
      },
      {
        code: 1441,
        name: 'Karapınar',
        slug: 'karapinar',
      },
      {
        code: 1814,
        name: 'Karatay',
        slug: 'karatay',
      },
      {
        code: 1491,
        name: 'Kulu',
        slug: 'kulu',
      },
      {
        code: 1827,
        name: 'Meram',
        slug: 'meram',
      },
      {
        code: 1598,
        name: 'Sarayönü',
        slug: 'sarayonu',
      },
      {
        code: 1839,
        name: 'Selçuklu',
        slug: 'selcuklu',
      },
      {
        code: 1617,
        name: 'Seydişehir',
        slug: 'seydisehir',
      },
      {
        code: 1848,
        name: 'Taşkent',
        slug: 'taskent',
      },
      {
        code: 1990,
        name: 'Tuzlukçu',
        slug: 'tuzlukcu',
      },
      {
        code: 1994,
        name: 'Yalıhüyük',
        slug: 'yalihuyuk',
      },
      {
        code: 1735,
        name: 'Yunak',
        slug: 'yunak',
      },
    ],
  },
  {
    code: 43,
    name: 'Kütahya',
    slug: 'kutahya',
    districts: [
      {
        code: 1132,
        name: 'Altıntaş',
        slug: 'altintas',
      },
      {
        code: 1764,
        name: 'Aslanapa',
        slug: 'aslanapa',
      },
      {
        code: 1898,
        name: 'Çavdarhisar',
        slug: 'cavdarhisar',
      },
      {
        code: 1288,
        name: 'Domaniç',
        slug: 'domanic',
      },
      {
        code: 1790,
        name: 'Dumlupınar',
        slug: 'dumlupinar',
      },
      {
        code: 1304,
        name: 'Emet',
        slug: 'emet',
      },
      {
        code: 1339,
        name: 'Gediz',
        slug: 'gediz',
      },
      {
        code: 1802,
        name: 'Hisarcık',
        slug: 'hisarcik',
      },
      {
        code: 1500,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1979,
        name: 'Pazarlar',
        slug: 'pazarlar',
      },
      {
        code: 1625,
        name: 'Simav',
        slug: 'simav',
      },
      {
        code: 1843,
        name: 'Şaphane',
        slug: 'saphane',
      },
      {
        code: 1671,
        name: 'Tavşanlı',
        slug: 'tavsanli',
      },
    ],
  },
  {
    code: 44,
    name: 'Malatya',
    slug: 'malatya',
    districts: [
      {
        code: 1114,
        name: 'Akçadağ',
        slug: 'akcadag',
      },
      {
        code: 1143,
        name: 'Arapgir',
        slug: 'arapgir',
      },
      {
        code: 1148,
        name: 'Arguvan',
        slug: 'arguvan',
      },
      {
        code: 1772,
        name: 'Battalgazi',
        slug: 'battalgazi',
      },
      {
        code: 1265,
        name: 'Darende',
        slug: 'darende',
      },
      {
        code: 1286,
        name: 'Doğanşehir',
        slug: 'dogansehir',
      },
      {
        code: 1914,
        name: 'Doğanyol',
        slug: 'doganyol',
      },
      {
        code: 1390,
        name: 'Hekimhan',
        slug: 'hekimhan',
      },
      {
        code: 1953,
        name: 'Kale',
        slug: 'kale',
      },
      {
        code: 1969,
        name: 'Kuluncak',
        slug: 'kuluncak',
      },
      {
        code: 1582,
        name: 'Pütürge',
        slug: 'puturge',
      },
      {
        code: 1995,
        name: 'Yazıhan',
        slug: 'yazihan',
      },
      {
        code: 1729,
        name: 'Yeşilyurt',
        slug: 'yesilyurt',
      },
    ],
  },
  {
    code: 45,
    name: 'Manisa',
    slug: 'manisa',
    districts: [
      {
        code: 1751,
        name: 'Ahmetli',
        slug: 'ahmetli',
      },
      {
        code: 1118,
        name: 'Akhisar',
        slug: 'akhisar',
      },
      {
        code: 1127,
        name: 'Alaşehir',
        slug: 'alasehir',
      },
      {
        code: 1269,
        name: 'Demirci',
        slug: 'demirci',
      },
      {
        code: 1793,
        name: 'Gölmarmara',
        slug: 'golmarmara',
      },
      {
        code: 1362,
        name: 'Gördes',
        slug: 'gordes',
      },
      {
        code: 1470,
        name: 'Kırkağaç',
        slug: 'kirkagac',
      },
      {
        code: 1965,
        name: 'Köprübaşı',
        slug: 'koprubasi',
      },
      {
        code: 1489,
        name: 'Kula',
        slug: 'kula',
      },
      {
        code: 1590,
        name: 'Salihli',
        slug: 'salihli',
      },
      {
        code: 1600,
        name: 'Sarıgöl',
        slug: 'sarigol',
      },
      {
        code: 1606,
        name: 'Saruhanlı',
        slug: 'saruhanli',
      },
      {
        code: 1613,
        name: 'Selendi',
        slug: 'selendi',
      },
      {
        code: 1634,
        name: 'Soma',
        slug: 'soma',
      },
      {
        code: 2086,
        name: 'Şehzadeler',
        slug: 'sehzadeler',
      },
      {
        code: 1689,
        name: 'Turgutlu',
        slug: 'turgutlu',
      },
      {
        code: 2087,
        name: 'Yunusemre',
        slug: 'yunusemre',
      },
    ],
  },
  {
    code: 46,
    name: 'Kahramanmaraş',
    slug: 'kahramanmaras',
    districts: [
      {
        code: 1107,
        name: 'Afşin',
        slug: 'afsin',
      },
      {
        code: 1136,
        name: 'Andırın',
        slug: 'andirin',
      },
      {
        code: 1785,
        name: 'Çağlayancerit',
        slug: 'caglayancerit',
      },
      {
        code: 2084,
        name: 'Dulkadiroğlu',
        slug: 'dulkadiroglu',
      },
      {
        code: 1919,
        name: 'Ekinözü',
        slug: 'ekinozu',
      },
      {
        code: 1299,
        name: 'Elbistan',
        slug: 'elbistan',
      },
      {
        code: 1353,
        name: 'Göksun',
        slug: 'goksun',
      },
      {
        code: 1975,
        name: 'Nurhak',
        slug: 'nurhak',
      },
      {
        code: 2085,
        name: 'Onikişubat',
        slug: 'onikisubat',
      },
      {
        code: 1570,
        name: 'Pazarcık',
        slug: 'pazarcik',
      },
      {
        code: 1694,
        name: 'Türkoğlu',
        slug: 'turkoglu',
      },
    ],
  },
  {
    code: 47,
    name: 'Mardin',
    slug: 'mardin',
    districts: [
      {
        code: 2088,
        name: 'Artuklu',
        slug: 'artuklu',
      },
      {
        code: 1787,
        name: 'Dargeçit',
        slug: 'dargecit',
      },
      {
        code: 1273,
        name: 'Derik',
        slug: 'derik',
      },
      {
        code: 1474,
        name: 'Kızıltepe',
        slug: 'kiziltepe',
      },
      {
        code: 1519,
        name: 'Mazıdağı',
        slug: 'mazidagi',
      },
      {
        code: 1526,
        name: 'Midyat',
        slug: 'midyat',
      },
      {
        code: 1547,
        name: 'Nusaybin',
        slug: 'nusaybin',
      },
      {
        code: 1564,
        name: 'Ömerli',
        slug: 'omerli',
      },
      {
        code: 1609,
        name: 'Savur',
        slug: 'savur',
      },
      {
        code: 2002,
        name: 'Yeşilli',
        slug: 'yesilli',
      },
    ],
  },
  {
    code: 48,
    name: 'Muğla',
    slug: 'mugla',
    districts: [
      {
        code: 1197,
        name: 'Bodrum',
        slug: 'bodrum',
      },
      {
        code: 1742,
        name: 'Dalaman',
        slug: 'dalaman',
      },
      {
        code: 1266,
        name: 'Datça',
        slug: 'datca',
      },
      {
        code: 1331,
        name: 'Fethiye',
        slug: 'fethiye',
      },
      {
        code: 1958,
        name: 'Kavaklıdere',
        slug: 'kavaklidere',
      },
      {
        code: 1488,
        name: 'Köyceğiz',
        slug: 'koycegiz',
      },
      {
        code: 1517,
        name: 'Marmaris',
        slug: 'marmaris',
      },
      {
        code: 2089,
        name: 'Menteşe',
        slug: 'mentese',
      },
      {
        code: 1528,
        name: 'Milas',
        slug: 'milas',
      },
      {
        code: 1831,
        name: 'Ortaca',
        slug: 'ortaca',
      },
      {
        code: 2090,
        name: 'Seydikemer',
        slug: 'seydikemer',
      },
      {
        code: 1695,
        name: 'Ula',
        slug: 'ula',
      },
      {
        code: 1719,
        name: 'Yatağan',
        slug: 'yatagan',
      },
    ],
  },
  {
    code: 49,
    name: 'Muş',
    slug: 'mus',
    districts: [
      {
        code: 1213,
        name: 'Bulanık',
        slug: 'bulanik',
      },
      {
        code: 1801,
        name: 'Hasköy',
        slug: 'haskoy',
      },
      {
        code: 1964,
        name: 'Korkut',
        slug: 'korkut',
      },
      {
        code: 1510,
        name: 'Malazgirt',
        slug: 'malazgirt',
      },
      {
        code: 1534,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1711,
        name: 'Varto',
        slug: 'varto',
      },
    ],
  },
  {
    code: 50,
    name: 'Nevşehir',
    slug: 'nevsehir',
    districts: [
      {
        code: 1749,
        name: 'Acıgöl',
        slug: 'acigol',
      },
      {
        code: 1155,
        name: 'Avanos',
        slug: 'avanos',
      },
      {
        code: 1274,
        name: 'Derinkuyu',
        slug: 'derinkuyu',
      },
      {
        code: 1367,
        name: 'Gülşehir',
        slug: 'gulsehir',
      },
      {
        code: 1374,
        name: 'Hacıbektaş',
        slug: 'hacibektas',
      },
      {
        code: 1485,
        name: 'Kozaklı',
        slug: 'kozakli',
      },
      {
        code: 1543,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1707,
        name: 'Ürgüp',
        slug: 'urgup',
      },
    ],
  },
  {
    code: 51,
    name: 'Niğde',
    slug: 'nigde',
    districts: [
      {
        code: 1876,
        name: 'Altunhisar',
        slug: 'altunhisar',
      },
      {
        code: 1201,
        name: 'Bor',
        slug: 'bor',
      },
      {
        code: 1225,
        name: 'Çamardı',
        slug: 'camardi',
      },
      {
        code: 1904,
        name: 'Çiftlik',
        slug: 'ciftlik',
      },
      {
        code: 1544,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1700,
        name: 'Ulukışla',
        slug: 'ulukisla',
      },
    ],
  },
  {
    code: 52,
    name: 'Ordu',
    slug: 'ordu',
    districts: [
      {
        code: 1119,
        name: 'Akkuş',
        slug: 'akkus',
      },
      {
        code: 2103,
        name: 'Altınordu',
        slug: 'altinordu',
      },
      {
        code: 1158,
        name: 'Aybastı',
        slug: 'aybasti',
      },
      {
        code: 1891,
        name: 'Çamaş',
        slug: 'camas',
      },
      {
        code: 1897,
        name: 'Çatalpınar',
        slug: 'catalpinar',
      },
      {
        code: 1900,
        name: 'Çaybaşı',
        slug: 'caybasi',
      },
      {
        code: 1328,
        name: 'Fatsa',
        slug: 'fatsa',
      },
      {
        code: 1358,
        name: 'Gölköy',
        slug: 'golkoy',
      },
      {
        code: 1795,
        name: 'Gülyalı',
        slug: 'gulyali',
      },
      {
        code: 1797,
        name: 'Gürgentepe',
        slug: 'gurgentepe',
      },
      {
        code: 1947,
        name: 'İkizce',
        slug: 'ikizce',
      },
      {
        code: 1950,
        name: 'Kabadüz',
        slug: 'kabaduz',
      },
      {
        code: 1951,
        name: 'Kabataş',
        slug: 'kabatas',
      },
      {
        code: 1482,
        name: 'Korgan',
        slug: 'korgan',
      },
      {
        code: 1493,
        name: 'Kumru',
        slug: 'kumru',
      },
      {
        code: 1525,
        name: 'Mesudiye',
        slug: 'mesudiye',
      },
      {
        code: 1573,
        name: 'Perşembe',
        slug: 'persembe',
      },
      {
        code: 1696,
        name: 'Ulubey',
        slug: 'ulubey',
      },
      {
        code: 1706,
        name: 'Ünye',
        slug: 'unye',
      },
    ],
  },
  {
    code: 53,
    name: 'Rize',
    slug: 'rize',
    districts: [
      {
        code: 1146,
        name: 'Ardeşen',
        slug: 'ardesen',
      },
      {
        code: 1228,
        name: 'Çamlıhemşin',
        slug: 'camlihemsin',
      },
      {
        code: 1241,
        name: 'Çayeli',
        slug: 'cayeli',
      },
      {
        code: 1908,
        name: 'Derepazarı',
        slug: 'derepazari',
      },
      {
        code: 1332,
        name: 'Fındıklı',
        slug: 'findikli',
      },
      {
        code: 1796,
        name: 'Güneysu',
        slug: 'guneysu',
      },
      {
        code: 1943,
        name: 'Hemşin',
        slug: 'hemsin',
      },
      {
        code: 1405,
        name: 'İkizdere',
        slug: 'ikizdere',
      },
      {
        code: 1949,
        name: 'İyidere',
        slug: 'iyidere',
      },
      {
        code: 1428,
        name: 'Kalkandere',
        slug: 'kalkandere',
      },
      {
        code: 1586,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1569,
        name: 'Pazar',
        slug: 'pazar',
      },
    ],
  },
  {
    code: 54,
    name: 'Sakarya',
    slug: 'sakarya',
    districts: [
      {
        code: 2068,
        name: 'Adapazarı',
        slug: 'adapazari',
      },
      {
        code: 1123,
        name: 'Akyazı',
        slug: 'akyazi',
      },
      {
        code: 2069,
        name: 'Arifiye',
        slug: 'arifiye',
      },
      {
        code: 2070,
        name: 'Erenler',
        slug: 'erenler',
      },
      {
        code: 1925,
        name: 'Ferizli',
        slug: 'ferizli',
      },
      {
        code: 1351,
        name: 'Geyve',
        slug: 'geyve',
      },
      {
        code: 1391,
        name: 'Hendek',
        slug: 'hendek',
      },
      {
        code: 1955,
        name: 'Karapürçek',
        slug: 'karapurcek',
      },
      {
        code: 1442,
        name: 'Karasu',
        slug: 'karasu',
      },
      {
        code: 1453,
        name: 'Kaynarca',
        slug: 'kaynarca',
      },
      {
        code: 1818,
        name: 'Kocaali',
        slug: 'kocaali',
      },
      {
        code: 1833,
        name: 'Pamukova',
        slug: 'pamukova',
      },
      {
        code: 1595,
        name: 'Sapanca',
        slug: 'sapanca',
      },
      {
        code: 2071,
        name: 'Serdivan',
        slug: 'serdivan',
      },
      {
        code: 1986,
        name: 'Söğütlü',
        slug: 'sogutlu',
      },
      {
        code: 1847,
        name: 'Taraklı',
        slug: 'tarakli',
      },
    ],
  },
  {
    code: 55,
    name: 'Samsun',
    slug: 'samsun',
    districts: [
      {
        code: 1830,
        name: '19 Mayıs',
        slug: '19-mayis',
      },
      {
        code: 1125,
        name: 'Alaçam',
        slug: 'alacam',
      },
      {
        code: 1763,
        name: 'Asarcık',
        slug: 'asarcik',
      },
      {
        code: 2072,
        name: 'Atakum',
        slug: 'atakum',
      },
      {
        code: 1879,
        name: 'Ayvacık',
        slug: 'ayvacik',
      },
      {
        code: 1164,
        name: 'Bafra',
        slug: 'bafra',
      },
      {
        code: 2073,
        name: 'Canik',
        slug: 'canik',
      },
      {
        code: 1234,
        name: 'Çarşamba',
        slug: 'carsamba',
      },
      {
        code: 1386,
        name: 'Havza',
        slug: 'havza',
      },
      {
        code: 2074,
        name: 'İlkadım',
        slug: 'ilkadim',
      },
      {
        code: 1452,
        name: 'Kavak',
        slug: 'kavak',
      },
      {
        code: 1501,
        name: 'Ladik',
        slug: 'ladik',
      },
      {
        code: 1838,
        name: 'Salıpazarı',
        slug: 'salipazari',
      },
      {
        code: 1849,
        name: 'Tekkeköy',
        slug: 'tekkekoy',
      },
      {
        code: 1676,
        name: 'Terme',
        slug: 'terme',
      },
      {
        code: 1712,
        name: 'Vezirköprü',
        slug: 'vezirkopru',
      },
      {
        code: 1993,
        name: 'Yakakent',
        slug: 'yakakent',
      },
    ],
  },
  {
    code: 56,
    name: 'Siirt',
    slug: 'siirt',
    districts: [
      {
        code: 1179,
        name: 'Baykan',
        slug: 'baykan',
      },
      {
        code: 1317,
        name: 'Eruh',
        slug: 'eruh',
      },
      {
        code: 1495,
        name: 'Kurtalan',
        slug: 'kurtalan',
      },
      {
        code: 1620,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1575,
        name: 'Pervari',
        slug: 'pervari',
      },
      {
        code: 1662,
        name: 'Şirvan',
        slug: 'sirvan',
      },
      {
        code: 1878,
        name: 'Tillo',
        slug: 'tillo',
      },
    ],
  },
  {
    code: 57,
    name: 'Sinop',
    slug: 'sinop',
    districts: [
      {
        code: 1156,
        name: 'Ayancık',
        slug: 'ayancik',
      },
      {
        code: 1204,
        name: 'Boyabat',
        slug: 'boyabat',
      },
      {
        code: 1910,
        name: 'Dikmen',
        slug: 'dikmen',
      },
      {
        code: 1290,
        name: 'Durağan',
        slug: 'duragan',
      },
      {
        code: 1314,
        name: 'Erfelek',
        slug: 'erfelek',
      },
      {
        code: 1349,
        name: 'Gerze',
        slug: 'gerze',
      },
      {
        code: 1627,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1981,
        name: 'Saraydüzü',
        slug: 'sarayduzu',
      },
      {
        code: 1693,
        name: 'Türkeli',
        slug: 'turkeli',
      },
    ],
  },
  {
    code: 58,
    name: 'Sivas',
    slug: 'sivas',
    districts: [
      {
        code: 1870,
        name: 'Akıncılar',
        slug: 'akincilar',
      },
      {
        code: 1875,
        name: 'Altınyayla',
        slug: 'altinyayla',
      },
      {
        code: 1282,
        name: 'Divriği',
        slug: 'divrigi',
      },
      {
        code: 1913,
        name: 'Doğanşar',
        slug: 'dogansar',
      },
      {
        code: 1342,
        name: 'Gemerek',
        slug: 'gemerek',
      },
      {
        code: 1927,
        name: 'Gölova',
        slug: 'golova',
      },
      {
        code: 1373,
        name: 'Gürün',
        slug: 'gurun',
      },
      {
        code: 1376,
        name: 'Hafik',
        slug: 'hafik',
      },
      {
        code: 1407,
        name: 'İmranlı',
        slug: 'imranli',
      },
      {
        code: 1431,
        name: 'Kangal',
        slug: 'kangal',
      },
      {
        code: 1484,
        name: 'Koyulhisar',
        slug: 'koyulhisar',
      },
      {
        code: 1628,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1646,
        name: 'Suşehri',
        slug: 'susehri',
      },
      {
        code: 1650,
        name: 'Şarkışla',
        slug: 'sarkisla',
      },
      {
        code: 1991,
        name: 'Ulaş',
        slug: 'ulas',
      },
      {
        code: 1731,
        name: 'Yıldızeli',
        slug: 'yildizeli',
      },
      {
        code: 1738,
        name: 'Zara',
        slug: 'zara',
      },
    ],
  },
  {
    code: 59,
    name: 'Tekirdağ',
    slug: 'tekirdag',
    districts: [
      {
        code: 1250,
        name: 'Çerkezköy',
        slug: 'cerkezkoy',
      },
      {
        code: 1258,
        name: 'Çorlu',
        slug: 'corlu',
      },
      {
        code: 2094,
        name: 'Ergene',
        slug: 'ergene',
      },
      {
        code: 1388,
        name: 'Hayrabolu',
        slug: 'hayrabolu',
      },
      {
        code: 2095,
        name: 'Kapaklı',
        slug: 'kapakli',
      },
      {
        code: 1511,
        name: 'Malkara',
        slug: 'malkara',
      },
      {
        code: 1825,
        name: 'Marmaraereğlisi',
        slug: 'marmaraereglisi',
      },
      {
        code: 1538,
        name: 'Muratlı',
        slug: 'muratli',
      },
      {
        code: 1596,
        name: 'Saray',
        slug: 'saray',
      },
      {
        code: 2096,
        name: 'Süleymanpaşa',
        slug: 'suleymanpasa',
      },
      {
        code: 1652,
        name: 'Şarköy',
        slug: 'sarkoy',
      },
    ],
  },
  {
    code: 60,
    name: 'Tokat',
    slug: 'tokat',
    districts: [
      {
        code: 1129,
        name: 'Almus',
        slug: 'almus',
      },
      {
        code: 1151,
        name: 'Artova',
        slug: 'artova',
      },
      {
        code: 1883,
        name: 'Başçiftlik',
        slug: 'basciftlik',
      },
      {
        code: 1308,
        name: 'Erbaa',
        slug: 'erbaa',
      },
      {
        code: 1679,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1545,
        name: 'Niksar',
        slug: 'niksar',
      },
      {
        code: 1834,
        name: 'Pazar',
        slug: 'pazar',
      },
      {
        code: 1584,
        name: 'Reşadiye',
        slug: 'resadiye',
      },
      {
        code: 1987,
        name: 'Sulusaray',
        slug: 'sulusaray',
      },
      {
        code: 1690,
        name: 'Turhal',
        slug: 'turhal',
      },
      {
        code: 1858,
        name: 'Yeşilyurt',
        slug: 'yesilyurt',
      },
      {
        code: 1740,
        name: 'Zile',
        slug: 'zile',
      },
    ],
  },
  {
    code: 61,
    name: 'Trabzon',
    slug: 'trabzon',
    districts: [
      {
        code: 1113,
        name: 'Akçaabat',
        slug: 'akcaabat',
      },
      {
        code: 1141,
        name: 'Araklı',
        slug: 'arakli',
      },
      {
        code: 1150,
        name: 'Arsin',
        slug: 'arsin',
      },
      {
        code: 1775,
        name: 'Beşikdüzü',
        slug: 'besikduzu',
      },
      {
        code: 1896,
        name: 'Çarşıbaşı',
        slug: 'carsibasi',
      },
      {
        code: 1244,
        name: 'Çaykara',
        slug: 'caykara',
      },
      {
        code: 1909,
        name: 'Dernekpazarı',
        slug: 'dernekpazari',
      },
      {
        code: 1917,
        name: 'Düzköy',
        slug: 'duzkoy',
      },
      {
        code: 1942,
        name: 'Hayrat',
        slug: 'hayrat',
      },
      {
        code: 1966,
        name: 'Köprübaşı',
        slug: 'koprubasi',
      },
      {
        code: 1507,
        name: 'Maçka',
        slug: 'macka',
      },
      {
        code: 1548,
        name: 'Of',
        slug: 'of',
      },
      {
        code: 2097,
        name: 'Ortahisar',
        slug: 'ortahisar',
      },
      {
        code: 1647,
        name: 'Sürmene',
        slug: 'surmene',
      },
      {
        code: 1842,
        name: 'Şalpazarı',
        slug: 'salpazari',
      },
      {
        code: 1681,
        name: 'Tonya',
        slug: 'tonya',
      },
      {
        code: 1709,
        name: 'Vakfıkebir',
        slug: 'vakfikebir',
      },
      {
        code: 1732,
        name: 'Yomra',
        slug: 'yomra',
      },
    ],
  },
  {
    code: 62,
    name: 'Tunceli',
    slug: 'tunceli',
    districts: [
      {
        code: 1247,
        name: 'Çemişgezek',
        slug: 'cemisgezek',
      },
      {
        code: 1397,
        name: 'Hozat',
        slug: 'hozat',
      },
      {
        code: 1518,
        name: 'Mazgirt',
        slug: 'mazgirt',
      },
      {
        code: 1688,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1541,
        name: 'Nazımiye',
        slug: 'nazimiye',
      },
      {
        code: 1562,
        name: 'Ovacık',
        slug: 'ovacik',
      },
      {
        code: 1574,
        name: 'Pertek',
        slug: 'pertek',
      },
      {
        code: 1581,
        name: 'Pülümür',
        slug: 'pulumur',
      },
    ],
  },
  {
    code: 63,
    name: 'Şanlıurfa',
    slug: 'sanliurfa',
    districts: [
      {
        code: 1115,
        name: 'Akçakale',
        slug: 'akcakale',
      },
      {
        code: 1194,
        name: 'Birecik',
        slug: 'birecik',
      },
      {
        code: 1209,
        name: 'Bozova',
        slug: 'bozova',
      },
      {
        code: 1220,
        name: 'Ceylanpınar',
        slug: 'ceylanpinar',
      },
      {
        code: 2091,
        name: 'Eyyübiye',
        slug: 'eyyubiye',
      },
      {
        code: 1378,
        name: 'Halfeti',
        slug: 'halfeti',
      },
      {
        code: 2092,
        name: 'Haliliye',
        slug: 'haliliye',
      },
      {
        code: 1800,
        name: 'Harran',
        slug: 'harran',
      },
      {
        code: 1393,
        name: 'Hilvan',
        slug: 'hilvan',
      },
      {
        code: 2093,
        name: 'Karaköprü',
        slug: 'karakopru',
      },
      {
        code: 1630,
        name: 'Siverek',
        slug: 'siverek',
      },
      {
        code: 1643,
        name: 'Suruç',
        slug: 'suruc',
      },
      {
        code: 1713,
        name: 'Viranşehir',
        slug: 'viransehir',
      },
    ],
  },
  {
    code: 64,
    name: 'Uşak',
    slug: 'usak',
    districts: [
      {
        code: 1170,
        name: 'Banaz',
        slug: 'banaz',
      },
      {
        code: 1323,
        name: 'Eşme',
        slug: 'esme',
      },
      {
        code: 1436,
        name: 'Karahallı',
        slug: 'karahalli',
      },
      {
        code: 1704,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1629,
        name: 'Sivaslı',
        slug: 'sivasli',
      },
      {
        code: 1697,
        name: 'Ulubey',
        slug: 'ulubey',
      },
    ],
  },
  {
    code: 65,
    name: 'Van',
    slug: 'van',
    districts: [
      {
        code: 1770,
        name: 'Bahçesaray',
        slug: 'bahcesaray',
      },
      {
        code: 1175,
        name: 'Başkale',
        slug: 'baskale',
      },
      {
        code: 1786,
        name: 'Çaldıran',
        slug: 'caldiran',
      },
      {
        code: 1236,
        name: 'Çatak',
        slug: 'catak',
      },
      {
        code: 1918,
        name: 'Edremit',
        slug: 'edremit',
      },
      {
        code: 1309,
        name: 'Erciş',
        slug: 'ercis',
      },
      {
        code: 1350,
        name: 'Gevaş',
        slug: 'gevas',
      },
      {
        code: 1372,
        name: 'Gürpınar',
        slug: 'gurpinar',
      },
      {
        code: 2098,
        name: 'İpekyolu',
        slug: 'ipekyolu',
      },
      {
        code: 1533,
        name: 'Muradiye',
        slug: 'muradiye',
      },
      {
        code: 1565,
        name: 'Özalp',
        slug: 'ozalp',
      },
      {
        code: 1980,
        name: 'Saray',
        slug: 'saray',
      },
      {
        code: 2099,
        name: 'Tuşba',
        slug: 'tusba',
      },
    ],
  },
  {
    code: 66,
    name: 'Yozgat',
    slug: 'yozgat',
    districts: [
      {
        code: 1117,
        name: 'Akdağmadeni',
        slug: 'akdagmadeni',
      },
      {
        code: 1877,
        name: 'Aydıncık',
        slug: 'aydincik',
      },
      {
        code: 1198,
        name: 'Boğazlıyan',
        slug: 'bogazliyan',
      },
      {
        code: 1895,
        name: 'Çandır',
        slug: 'candir',
      },
      {
        code: 1242,
        name: 'Çayıralan',
        slug: 'cayiralan',
      },
      {
        code: 1245,
        name: 'Çekerek',
        slug: 'cekerek',
      },
      {
        code: 1952,
        name: 'Kadışehri',
        slug: 'kadisehri',
      },
      {
        code: 1733,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1982,
        name: 'Saraykent',
        slug: 'saraykent',
      },
      {
        code: 1602,
        name: 'Sarıkaya',
        slug: 'sarikaya',
      },
      {
        code: 1635,
        name: 'Sorgun',
        slug: 'sorgun',
      },
      {
        code: 1655,
        name: 'Şefaatli',
        slug: 'sefaatli',
      },
      {
        code: 1998,
        name: 'Yenifakılı',
        slug: 'yenifakili',
      },
      {
        code: 1726,
        name: 'Yerköy',
        slug: 'yerkoy',
      },
    ],
  },
  {
    code: 67,
    name: 'Zonguldak',
    slug: 'zonguldak',
    districts: [
      {
        code: 1758,
        name: 'Alaplı',
        slug: 'alapli',
      },
      {
        code: 1240,
        name: 'Çaycuma',
        slug: 'caycuma',
      },
      {
        code: 1276,
        name: 'Devrek',
        slug: 'devrek',
      },
      {
        code: 1313,
        name: 'Ereğli',
        slug: 'eregli',
      },
      {
        code: 1926,
        name: 'Gökçebey',
        slug: 'gokcebey',
      },
      {
        code: 2100,
        name: 'Kilimli',
        slug: 'kilimli',
      },
      {
        code: 2101,
        name: 'Kozlu',
        slug: 'kozlu',
      },
      {
        code: 1741,
        name: 'Merkez',
        slug: 'merkez',
      },
    ],
  },
  {
    code: 68,
    name: 'Aksaray',
    slug: 'aksaray',
    districts: [
      {
        code: 1860,
        name: 'Ağaçören',
        slug: 'agacoren',
      },
      {
        code: 1921,
        name: 'Eskil',
        slug: 'eskil',
      },
      {
        code: 1932,
        name: 'Gülağaç',
        slug: 'gulagac',
      },
      {
        code: 1861,
        name: 'Güzelyurt',
        slug: 'guzelyurt',
      },
      {
        code: 1120,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1557,
        name: 'Ortaköy',
        slug: 'ortakoy',
      },
      {
        code: 1866,
        name: 'Sarıyahşi',
        slug: 'sariyahsi',
      },
      {
        code: 2106,
        name: 'Sultanhanı',
        slug: 'sultanhani',
      },
    ],
  },
  {
    code: 69,
    name: 'Bayburt',
    slug: 'bayburt',
    districts: [
      {
        code: 1767,
        name: 'Aydıntepe',
        slug: 'aydintepe',
      },
      {
        code: 1788,
        name: 'Demirözü',
        slug: 'demirozu',
      },
      {
        code: 1176,
        name: 'Merkez',
        slug: 'merkez',
      },
    ],
  },
  {
    code: 70,
    name: 'Karaman',
    slug: 'karaman',
    districts: [
      {
        code: 1768,
        name: 'Ayrancı',
        slug: 'ayranci',
      },
      {
        code: 1884,
        name: 'Başyayla',
        slug: 'basyayla',
      },
      {
        code: 1316,
        name: 'Ermenek',
        slug: 'ermenek',
      },
      {
        code: 1862,
        name: 'Kazımkarabekir',
        slug: 'kazimkarabekir',
      },
      {
        code: 1439,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1983,
        name: 'Sarıveliler',
        slug: 'sariveliler',
      },
    ],
  },
  {
    code: 71,
    name: 'Kırıkkale',
    slug: 'kirikkale',
    districts: [
      {
        code: 1880,
        name: 'Bahşılı',
        slug: 'bahsili',
      },
      {
        code: 1882,
        name: 'Balışeyh',
        slug: 'baliseyh',
      },
      {
        code: 1901,
        name: 'Çelebi',
        slug: 'celebi',
      },
      {
        code: 1268,
        name: 'Delice',
        slug: 'delice',
      },
      {
        code: 1954,
        name: 'Karakeçili',
        slug: 'karakecili',
      },
      {
        code: 1463,
        name: 'Keskin',
        slug: 'keskin',
      },
      {
        code: 1469,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1638,
        name: 'Sulakyurt',
        slug: 'sulakyurt',
      },
      {
        code: 1992,
        name: 'Yahşihan',
        slug: 'yahsihan',
      },
    ],
  },
  {
    code: 72,
    name: 'Batman',
    slug: 'batman',
    districts: [
      {
        code: 1184,
        name: 'Beşiri',
        slug: 'besiri',
      },
      {
        code: 1345,
        name: 'Gercüş',
        slug: 'gercus',
      },
      {
        code: 1941,
        name: 'Hasankeyf',
        slug: 'hasankeyf',
      },
      {
        code: 1487,
        name: 'Kozluk',
        slug: 'kozluk',
      },
      {
        code: 1174,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1607,
        name: 'Sason',
        slug: 'sason',
      },
    ],
  },
  {
    code: 73,
    name: 'Şırnak',
    slug: 'sirnak',
    districts: [
      {
        code: 1189,
        name: 'Beytüşşebap',
        slug: 'beytussebap',
      },
      {
        code: 1223,
        name: 'Cizre',
        slug: 'cizre',
      },
      {
        code: 1931,
        name: 'Güçlükonak',
        slug: 'guclukonak',
      },
      {
        code: 1403,
        name: 'İdil',
        slug: 'idil',
      },
      {
        code: 1661,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1623,
        name: 'Silopi',
        slug: 'silopi',
      },
      {
        code: 1698,
        name: 'Uludere',
        slug: 'uludere',
      },
    ],
  },
  {
    code: 74,
    name: 'Bartın',
    slug: 'bartin',
    districts: [
      {
        code: 1761,
        name: 'Amasra',
        slug: 'amasra',
      },
      {
        code: 1496,
        name: 'Kurucaşile',
        slug: 'kurucasile',
      },
      {
        code: 1172,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1701,
        name: 'Ulus',
        slug: 'ulus',
      },
    ],
  },
  {
    code: 75,
    name: 'Ardahan',
    slug: 'ardahan',
    districts: [
      {
        code: 1252,
        name: 'Çıldır',
        slug: 'cildir',
      },
      {
        code: 2008,
        name: 'Damal',
        slug: 'damal',
      },
      {
        code: 1356,
        name: 'Göle',
        slug: 'gole',
      },
      {
        code: 1380,
        name: 'Hanak',
        slug: 'hanak',
      },
      {
        code: 1144,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1579,
        name: 'Posof',
        slug: 'posof',
      },
    ],
  },
  {
    code: 76,
    name: 'Iğdır',
    slug: 'igdir',
    districts: [
      {
        code: 1142,
        name: 'Aralık',
        slug: 'aralik',
      },
      {
        code: 2011,
        name: 'Karakoyunlu',
        slug: 'karakoyunlu',
      },
      {
        code: 1398,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1692,
        name: 'Tuzluca',
        slug: 'tuzluca',
      },
    ],
  },
  {
    code: 77,
    name: 'Yalova',
    slug: 'yalova',
    districts: [
      {
        code: 2019,
        name: 'Altınova',
        slug: 'altinova',
      },
      {
        code: 2020,
        name: 'Armutlu',
        slug: 'armutlu',
      },
      {
        code: 2021,
        name: 'Çınarcık',
        slug: 'cinarcik',
      },
      {
        code: 2022,
        name: 'Çiftlikköy',
        slug: 'ciftlikkoy',
      },
      {
        code: 1716,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 2026,
        name: 'Termal',
        slug: 'termal',
      },
    ],
  },
  {
    code: 78,
    name: 'Karabük',
    slug: 'karabuk',
    districts: [
      {
        code: 1296,
        name: 'Eflani',
        slug: 'eflani',
      },
      {
        code: 1321,
        name: 'Eskipazar',
        slug: 'eskipazar',
      },
      {
        code: 1433,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1561,
        name: 'Ovacık',
        slug: 'ovacik',
      },
      {
        code: 1587,
        name: 'Safranbolu',
        slug: 'safranbolu',
      },
      {
        code: 1856,
        name: 'Yenice',
        slug: 'yenice',
      },
    ],
  },
  {
    code: 79,
    name: 'Kilis',
    slug: 'kilis',
    districts: [
      {
        code: 2023,
        name: 'Elbeyli',
        slug: 'elbeyli',
      },
      {
        code: 1476,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 2024,
        name: 'Musabeyli',
        slug: 'musabeyli',
      },
      {
        code: 2025,
        name: 'Polateli',
        slug: 'polateli',
      },
    ],
  },
  {
    code: 80,
    name: 'Osmaniye',
    slug: 'osmaniye',
    districts: [
      {
        code: 1165,
        name: 'Bahçe',
        slug: 'bahce',
      },
      {
        code: 1743,
        name: 'Düziçi',
        slug: 'duzici',
      },
      {
        code: 2027,
        name: 'Hasanbeyli',
        slug: 'hasanbeyli',
      },
      {
        code: 1423,
        name: 'Kadirli',
        slug: 'kadirli',
      },
      {
        code: 1560,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 2028,
        name: 'Sumbas',
        slug: 'sumbas',
      },
      {
        code: 2029,
        name: 'Toprakkale',
        slug: 'toprakkale',
      },
    ],
  },
  {
    code: 81,
    name: 'Düzce',
    slug: 'duzce',
    districts: [
      {
        code: 1116,
        name: 'Akçakoca',
        slug: 'akcakoca',
      },
      {
        code: 1784,
        name: 'Cumayeri',
        slug: 'cumayeri',
      },
      {
        code: 1905,
        name: 'Çilimli',
        slug: 'cilimli',
      },
      {
        code: 1794,
        name: 'Gölyaka',
        slug: 'golyaka',
      },
      {
        code: 2017,
        name: 'Gümüşova',
        slug: 'gumusova',
      },
      {
        code: 2031,
        name: 'Kaynaşlı',
        slug: 'kaynasli',
      },
      {
        code: 1292,
        name: 'Merkez',
        slug: 'merkez',
      },
      {
        code: 1730,
        name: 'Yığılca',
        slug: 'yigilca',
      },
    ],
  },
] as const satisfies readonly ProvinceSeed[];
