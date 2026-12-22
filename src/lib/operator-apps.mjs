const TR_FOLD = {
  ı: 'i',
  ş: 's',
  ğ: 'g',
  ü: 'u',
  ö: 'o',
  ç: 'c',
};

const SUFFIX_TOKENS = new Set([
  'as',
  'a',
  's',
  'anonim',
  'sirketi',
  'ticaret',
  'sanayi',
  'limited',
  'ltd',
  'sti',
  've',
  'co',
  'inc',
]);

/** Demo verideki sık operatörler. Yalnızca curl ile doğrulanmış bağlantılar. */
export const OPERATOR_APPS = [
  {
    id: 'zes',
    label: 'ZES',
    aliases: ['zes', 'zes digital', 'zes dijital'],
    appStore: 'https://apps.apple.com/tr/app/zes-ev-station-network/id1401503272',
    googlePlay: 'https://play.google.com/store/apps/details?id=com.solidict.zorluenerji&hl=tr',
    web: 'https://zes.net/',
  },
  {
    id: 'esarj',
    label: 'Eşarj',
    aliases: ['esarj', 'e sarj', 'esarj elektrikli araclar'],
    appStore: 'https://apps.apple.com/tr/app/esarj-mobile/id982709995',
    googlePlay: 'https://play.google.com/store/apps/details?id=com.esarj.mobile&hl=tr',
    web: 'https://esarj.com/',
  },
  {
    id: 'trugo',
    label: 'Trugo',
    aliases: ['trugo'],
    appStore: 'https://apps.apple.com/tr/app/trugo/id6443913003',
    googlePlay: 'https://play.google.com/store/apps/details?id=com.togg.trugoapp&hl=tr',
    web: 'https://www.trugo.com.tr/',
  },
  {
    id: 'voltrun',
    label: 'Voltrun',
    aliases: ['voltrun'],
    appStore: 'https://apps.apple.com/tr/app/voltrun/id1242236792',
    googlePlay: 'https://play.google.com/store/apps/details?id=com.voltrun&hl=tr',
  },
  {
    id: 'wat',
    label: 'WAT Mobilite',
    aliases: ['wat', 'wat mobilite', 'wat mobility'],
    appStore: 'https://apps.apple.com/tr/app/wat-mobilite-sarj/id6754679342',
    googlePlay: 'https://play.google.com/store/apps/details?id=com.watmobilite.watchtower&hl=tr',
    web: 'https://www.watmobilite.com/',
  },
  {
    id: 'neva',
    label: 'Neva Şarj',
    aliases: ['neva', 'neva sarj'],
    appStore: 'https://apps.apple.com/tr/app/neva-sarj/id1666078045',
    googlePlay: 'https://play.google.com/store/apps/details?id=io.electroop.nevasarj&hl=tr',
    web: 'https://www.nevasarj.com/',
  },
];

function foldOperatorText(value) {
  return String(value || '')
    .trim()
    .toLocaleLowerCase('tr')
    .replace(/[ışğüöç]/g, (char) => TR_FOLD[char] || char);
}

export function normalizeOperatorName(value) {
  const folded = foldOperatorText(value)
    .replace(/a\s*\.\s*s\s*\.?/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!folded) return '';
  const tokens = folded.split(/\s+/).filter((token) => token && !SUFFIX_TOKENS.has(token));
  return tokens.join(' ');
}

function compactName(value) {
  return normalizeOperatorName(value).replace(/\s+/g, '');
}

function aliasTokens(alias) {
  return normalizeOperatorName(alias).split(/\s+/).filter(Boolean);
}

function tokensStartWith(tokens, prefix) {
  if (!prefix.length || tokens.length < prefix.length) return false;
  return prefix.every((token, index) => tokens[index] === token);
}

export function findOperatorApp(operatorName) {
  const normalized = normalizeOperatorName(operatorName);
  if (!normalized) return null;
  const tokens = normalized.split(/\s+/);
  const compact = compactName(operatorName);

  let best = null;
  let bestLen = 0;
  for (const operator of OPERATOR_APPS) {
    for (const alias of operator.aliases) {
      const prefix = aliasTokens(alias);
      const aliasCompact = prefix.join('');
      const matched = tokensStartWith(tokens, prefix) || compact === aliasCompact;
      if (matched && aliasCompact.length > bestLen) {
        best = operator;
        bestLen = aliasCompact.length;
      }
    }
  }
  return best;
}

export function detectPlatform(nav = globalThis.navigator) {
  const ua = String(nav?.userAgent || '');
  const platform = String(nav?.platform || '');
  const touchPoints = Number(nav?.maxTouchPoints || 0);
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (platform === 'MacIntel' && touchPoints > 1) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua) || /Win|Mac|Linux/i.test(platform)) return 'desktop';
  return 'unknown';
}

export function resolveOperatorAppLink(operatorName, platform = detectPlatform()) {
  const operator = findOperatorApp(operatorName);
  if (!operator) return null;

  let href = '';
  if (platform === 'ios') href = operator.appStore || operator.web || '';
  else if (platform === 'android') href = operator.googlePlay || operator.web || '';
  else href = operator.web || '';

  if (!href) return null;
  return {
    href,
    label: `${operator.label} uygulamasında aç`,
    operatorId: operator.id,
    platform,
  };
}
