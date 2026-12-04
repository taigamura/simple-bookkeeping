/**
 * Category suggestion from the Entry note (C-C, PRD suito-1.2). Pure and
 * synchronous so it runs on every device, model or not:
 *
 * 1. an on-device parse (Apple Intelligence) that named an existing category
 *    overrides everything;
 * 2. history: past entries of the same type whose note matches (exact after
 *    normalising, else one contains the other) vote for their category;
 * 3. a small EN + JA keyword table for the default categories.
 *
 * Only ever returns a category that exists in `categories`; never invents one.
 */
import type { TxType } from '../domain';
import type { ParsedEntry } from './contract';

export interface SuggestHistoryItem {
  note: string;
  category: string;
  type: TxType;
}

export interface SuggestInput {
  note: string;
  type: TxType;
  /** The current type's category list (the only legal answers). */
  categories: string[];
  history: readonly SuggestHistoryItem[];
  /** The latest on-device parse, if any. */
  parsed?: Pick<ParsedEntry, 'category'> | null;
}

/** Keywords per default category. ASCII words match whole words; JA matches as a substring. */
const KEYWORDS: Record<string, string[]> = {
  Food: [
    'food', 'lunch', 'dinner', 'breakfast', 'brunch', 'coffee', 'cafe', 'café', 'restaurant',
    'grocery', 'groceries', 'snack', 'snacks', 'meal', 'sushi', 'ramen', 'bento', 'starbucks',
    'pizza', 'burger', 'bakery',
    'ランチ', '昼食', '昼ご飯', '昼飯', '夕食', '晩ご飯', '夜ご飯', '朝食', '朝ご飯', 'ご飯', '食費',
    'コーヒー', 'カフェ', 'スーパー', '弁当', 'ラーメン', '寿司', 'コンビニ', 'パン', '外食', '食材',
  ],
  Transport: [
    'train', 'bus', 'taxi', 'uber', 'subway', 'metro', 'suica', 'pasmo', 'gasoline', 'fuel',
    'parking', 'flight', 'shinkansen', 'toll',
    '電車', 'バス', 'タクシー', '地下鉄', '交通', '定期', 'ガソリン', '駐車', '新幹線', '飛行機', '高速',
  ],
  Shopping: [
    'amazon', 'clothes', 'shoes', 'shopping', 'uniqlo', 'book', 'books', 'ikea',
    '買い物', '服', '靴', 'アマゾン', 'ユニクロ', '本', '雑貨', '日用品',
  ],
  Bills: [
    'rent', 'electric', 'electricity', 'water', 'phone', 'internet', 'wifi', 'utility', 'utilities',
    'insurance', 'subscription', 'bill', 'bills',
    '家賃', '電気', '水道', 'ガス代', '携帯', 'スマホ', 'ネット', '保険', 'サブスク', '光熱', '通信',
  ],
  Health: [
    'doctor', 'clinic', 'hospital', 'pharmacy', 'medicine', 'dentist', 'gym', 'drugstore',
    '病院', '薬', '歯医者', '医者', 'クリニック', 'ジム', '整体', '診察', 'ドラッグストア',
  ],
  Entertainment: [
    'movie', 'movies', 'cinema', 'game', 'games', 'concert', 'karaoke', 'netflix', 'spotify',
    'drinks', 'bar', 'museum',
    '映画', 'ゲーム', 'カラオケ', 'ライブ', '飲み会', '居酒屋', '美術館', '趣味',
  ],
  Salary: ['salary', 'paycheck', 'payroll', 'wage', 'wages', '給料', '給与', '月給'],
  Bonus: ['bonus', 'ボーナス', '賞与'],
  Gift: ['gift', 'present', 'プレゼント', 'お祝い', 'お年玉', '贈り物', 'ご祝儀'],
};

const normalise = (s: string): string => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');

const isAscii = (s: string): boolean => /^[\x20-\x7e]+$/.test(s);

function keywordHit(note: string, keyword: string): boolean {
  if (!isAscii(keyword)) return note.includes(keyword);
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(note);
}

/** Most frequent category among the matches (first-seen wins a tie). */
function vote(items: readonly SuggestHistoryItem[]): string | null {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  let best: string | null = null;
  let bestCount = 0;
  for (const [category, count] of counts) {
    if (count > bestCount) {
      best = category;
      bestCount = count;
    }
  }
  return best;
}

function fromHistory(note: string, input: SuggestInput): string | null {
  const pool = input.history.filter(
    (item) => item.type === input.type && input.categories.includes(item.category) && item.note.trim(),
  );
  const exact = pool.filter((item) => normalise(item.note) === note);
  if (exact.length) return vote(exact);
  // Fuzzy: one note contains the other. Two characters minimum so a stray
  // letter does not match half the ledger.
  if (note.length < 2) return null;
  const fuzzy = pool.filter((item) => {
    const past = normalise(item.note);
    return past.length >= 2 && (past.includes(note) || note.includes(past));
  });
  return fuzzy.length ? vote(fuzzy) : null;
}

function fromKeywords(note: string, categories: string[]): string | null {
  let best: string | null = null;
  let bestLength = 0;
  for (const category of categories) {
    for (const keyword of KEYWORDS[category] ?? []) {
      // Longest keyword wins: 「飲み会」 (Entertainment) beats a shorter Food hit.
      if (keyword.length > bestLength && keywordHit(note, keyword.toLowerCase())) {
        best = category;
        bestLength = keyword.length;
      }
    }
  }
  return best;
}

export function suggestCategory(input: SuggestInput): string | null {
  const parsedCategory = input.parsed?.category;
  if (parsedCategory && input.categories.includes(parsedCategory)) return parsedCategory;
  const note = normalise(input.note);
  if (!note) return null;
  return fromHistory(note, input) ?? fromKeywords(note, input.categories);
}
