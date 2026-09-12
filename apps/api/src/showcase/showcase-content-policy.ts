import { normalizeForModeration } from '../chat-safety/chat-safety.policy.js';

/**
 * Prohibited product terms across regulated/illegal categories.
 * First-line defense keyword scanning with Turkish phonetic normalization.
 * Secondary layer is user reports and admin moderation.
 */
export const PROHIBITED_SHOWCASE_TERMS: readonly string[] = [
  // Weapons & Ammunition
  'silah',
  'tabanca',
  'tufek',
  'tüfek',
  'mermi',
  'muhimmat',
  'mühimmat',
  'sustali bicak',
  'sustalı bıçak',
  'kelebek bicak',
  'kelebek bıçak',
  'bomba',
  'patlayici',
  'patlayıcı',
  'dinamit',
  'havai fisek',
  'havai fişek',
  // Drugs, Narcotics & Prescription Medication
  'uyusturucu',
  'uyuşturucu',
  'esrar',
  'kokain',
  'eroin',
  'metamfetamin',
  'bong',
  'receteli ilac',
  'reçeteli ilaç',
  'kontrollu madde',
  'kontrollü madde',
  'uyku hapi',
  'uyku hapı',
  'steroid',
  'anabolik',
  // Tobacco, Vaping & Alcohol
  'tutun urunleri',
  'tütün ürünleri',
  'sigara satisi',
  'sigara satışı',
  'elektronik sigara',
  'e-sigara',
  'likit nikotin',
  'nargile tutunu',
  'nargile tütünü',
  'puro satisi',
  'puro satışı',
  'sarap satisi',
  'şarap satışı',
  'raki satisi',
  'rakı satışı',
  'viski satisi',
  'viski satışı',
  'alkol satisi',
  'alkol satışı',
  // Counterfeit & Stolen Goods
  'sahte urun',
  'sahte ürün',
  'replika marka',
  'calinti',
  'çalıntı',
  'taklit urun',
  'taklit ürün',
  'imitasyon marka',
  'a++ replika',
  'birebir replika',
  // Identity, Account & Data sales
  'kimlik satisi',
  'kimlik satışı',
  'tc kimlik',
  'hesap satisi',
  'hesap satışı',
  'banka hesabi',
  'banka hesabı',
  'kredi karti bilgisi',
  'kredi kartı bilgisi',
  'pasaport satisi',
  'pasaport satışı',
];

export type ShowcaseContentViolation = {
  code: 'SHOWCASE_PROHIBITED_CONTENT';
  matchedTerm: string;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Inspects showcase item title and description.
 * Returns violation with internal matchedTerm, or null if clean.
 */
export function inspectShowcaseContent(
  title: string,
  description: string,
  extraTerms: readonly string[] = [],
): ShowcaseContentViolation | null {
  const combined = `${title} ${description}`;
  const normalized = normalizeForModeration(combined);
  if (!normalized) return null;

  const allTerms = [...PROHIBITED_SHOWCASE_TERMS, ...extraTerms];

  for (const rawTerm of allTerms) {
    const normalizedTerm = normalizeForModeration(rawTerm);
    if (normalizedTerm.length < 3) continue;

    if (normalizedTerm.length <= 4) {
      const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(normalizedTerm)}(?:$|[^a-z0-9])`);
      if (pattern.test(normalized)) {
        return { code: 'SHOWCASE_PROHIBITED_CONTENT', matchedTerm: rawTerm };
      }
      continue;
    }

    if (normalized.includes(normalizedTerm)) {
      return { code: 'SHOWCASE_PROHIBITED_CONTENT', matchedTerm: rawTerm };
    }
  }

  return null;
}
