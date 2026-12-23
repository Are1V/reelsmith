/**
 * Post kit: a title, caption and hashtags for TikTok, Instagram Reels and YouTube Shorts,
 * written from the clip's own words.
 *
 * Like Hook Radar, this needs no language model: it runs instantly, on the device, in any
 * language, and never invents anything the speaker didn't say.
 *   - the title is the clip's opening line (the hook), or the headline you typed
 *   - hashtags are the clip's most distinctive words and two-word phrases: frequent in this
 *     clip, rare in the rest of the video (TF-IDF over sentences), with names boosted
 *   - the caption adds the sentence that carries most of those keywords
 */
import { isFiller } from './cuts';
import type { Word } from './types';

export type PlatformId = 'tiktok' | 'reels' | 'shorts';

export type Post = {
  platform: PlatformId;
  name: string;
  /** YouTube Shorts has a separate title (max 100 characters). */
  title?: string;
  caption: string;
};

export type PostKit = { hook: string; hashtags: string[]; posts: Post[] };

export const SHORTS_TITLE_MAX = 100;

// Function words in the languages Reelsmith's users speak most. Hashtags are about content.
const STOP = new Set(
  [
    // English, including spoken filler
    "a about above after again against all almost also although always am an and another any anyone anything are aren't around as at back be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't done down during each else enough even ever every everyone everything few for from further get gets getting go goes going gone gonna got gotta had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's however i i'd i'll i'm i've if in into is isn't it it's its itself just kind know let let's like lot lots made make makes many may maybe me mean might more most much must my myself need never no nor not nothing now of off often oh ok okay on once one ones only or other others our ours ourselves out over own pretty probably put quite rather really right said same say says see seem she she'd she'll she's should shouldn't so some someone something sometimes sort still stuff such sure take than that that's the their theirs them themselves then there there's these they they'd they'll they're they've thing things think this those though through thus to too took toward under until up upon us use used very via want wanna was wasn't way we we'd we'll we're we've well went were weren't what what's whatever when where which while who who's whom whose why will with within without won't would wouldn't yeah yes yet you you'd you'll you're you've your yours yourself yourselves actually basically literally honestly totally gonna kinda guys hey hi hello today",
    // Everyday verbs, adjectives and nouns that say nothing about the topic
    'nobody everybody somebody anybody everyone someone anyone tell tells told telling give gives gave given take takes taking keep keeps kept start started stop stopped try tried trying call called feel felt find found show showed talk talked talking ask asked seem seemed become became leave left bring brought begin began run move live happen happened work works worked working come comes came look looks looked looking getting makes making thinking knew known believe means meant real big small little long great good bad better new old high low first last next single simple whole able different important true false here there today tomorrow yesterday tonight day days time times year years week weeks month people person guy part place point fact case bit end word words way ways',
    // Hook and attention words: they make a clip work, but they aren't what it's about
    'secret secrets never always mistake mistakes truth stop imagine crazy insane best worst biggest wrong hack hacks trick tricks easy fast free warning shocking surprising honestly remember listen wait finally only seriously absolutely definitely',
    // Creator small talk
    'video videos channel subscribe subscribed comment comments watching watch link description bell notification welcome thanks thank bye goodbye please episode',
    // Spanish
    'al algo como con cual cuando del desde donde el ella ellas ellos en entre era eres es esa ese eso esta este esto estoy fue fueron ha hay la las le les lo los mas me mi mis muy nada ni no nos nuestra nuestro para pero poco por porque que quien se ser si sin sobre son su sus también tambien tan te tiene todo tu tus un una uno unos usted ya yo',
    // French
    'au aux avec ce ces cette comme dans de des du elle elles en est et etre être il ils je la le les leur lui ma mais me mes moi mon ne nos notre nous on ou où par pas plus pour qu que qui sa se ses son sont sur ta te tes toi ton tu un une vos votre vous très tres ça ca',
    // German
    'aber alle als also am an auch auf aus bei bin bis bist da das dass dem den der des die dies diese dieser doch du ein eine einem einen einer es für fur hat hatte ich ihr im in ist ja kann mein mich mir mit nach nicht noch nur oder schon sehr sich sie sind so und uns von vor war was weil wenn wie wir wird zu zum zur',
    // Portuguese & Italian
    'ao aos as com da das de do dos ela ele eles em entre essa esse está esta estou eu foi isso isto já mais mas meu minha muito na nas no nos não nao o os ou para pela pelo por porque quando que se sem ser seu sua também tem um uma você voce che chi ci come con cosa della delle di gli ha hanno il io lei lo loro ma mi nel nella non per perché perche più piu questa questo se sei si sono su sua suo tu una uno',
    // Dutch, Turkish, Indonesian & Malay
    'de het een en van ik je dat die niet is zijn op te met voor er maar ook als bij nog wel dan wat ve bir bu da de için icin ile ama çok cok gibi daha ne ben sen o biz siz onlar var yok mi şey sey yang dan di ke dari ini itu dengan untuk tidak ada saya kamu kita mereka akan juga sudah bisa atau karena',
    // Persian/Dari, Pashto, Urdu & Arabic
    'دهد دهند کند کنند کنیم کنم کنی کنه بکنید کرده شده باشد بودن داشت دادن میشه میکنه گفتم رفت رفتن برود بروند فکر گوش مردم بسیاری ممکن روز چیزی کار همین آنها اینها واقعا و در به از که این را با است برای آن یک خود تا کرد بر هم نیز می شود ما شما من او ها های شد بود هر اما یا اگر چه چون باید هست نیست کنم کنید کند همه دیگر وقتی خیلی ولی پس دارد داریم دارم الان اینکه هیچ چیز چی دی دا په چې او هم یې ده سره کې نه ته زه ته موږ تاسو کے کی کا ہے ہیں اور میں سے پر کو نے یہ وہ تھا تھی بھی ہم آپ في من على إلى الى عن مع هذا هذه ذلك التي الذي كان كانت هو هي أن ان لا ما لم لن قد كل بعد قبل عند أو او ثم إذا اذا لكن نحن انا أنا انت أنت هم',
  ]
    .join(' ')
    .split(/\s+/),
);

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const SENTENCE_END = /[.!?。؟！？]$/;

/** Lower-case token without surrounding punctuation or an English possessive. */
export const normalize = (text: string) =>
  text
    .toLocaleLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/['’]s$/u, '');

const keyword = (token: string) => {
  if (!token || STOP.has(token) || isFiller(token) || /^\p{N}+$/u.test(token)) return false;
  return [...token].length >= (CJK.test(token) ? 2 : 3);
};

/** "machine learning" → #MachineLearning; caseless scripts join words with "_": #هوش_مصنوعی */
export function toHashtag(phrase: string): string {
  const parts = phrase
    .split(/\s+/)
    .map((p) => p.replace(/[^\p{L}\p{M}\p{N}_]/gu, ''))
    .filter(Boolean);
  if (!parts.length) return '';
  const cased = parts.some((p) => p.toLocaleLowerCase() !== p.toLocaleUpperCase());
  if (!cased) return '#' + parts.join('_');
  // Keep deliberate capitals (AI, iPhone, TikTok); capitalise the rest.
  return '#' + parts.map((p) => (p === p.toLocaleLowerCase() ? p.charAt(0).toLocaleUpperCase() + p.slice(1) : p)).join('');
}

function sentences(words: Word[]): Word[][] {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    if (cur.length && w.start - cur[cur.length - 1].end > 1.0) {
      out.push(cur);
      cur = [];
    }
    cur.push(w);
    if (SENTENCE_END.test(w.text)) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

const joinWords = (ws: Word[]) => ws.map((w) => w.text).join(' ').replace(/\s+([,.!?;:…؟،])/g, '$1').trim();

/** Trim to `max` characters at a word boundary, with an ellipsis. */
export function truncate(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  // The cut already ends a word when the next character is a space; otherwise back up to the last space.
  const space = /\s/.test(t[max - 1]) ? cut.length : cut.lastIndexOf(' ');
  return (space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:–—-]+$/u, '') + '…';
}

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

type Candidate = { tag: string; score: number; first: number; parts: string[] };

/** The clip's most distinctive words and phrases, as hashtags, best first. */
export function hashtags(clipWords: Word[], allWords: Word[], count = 5): string[] {
  const all = sentences(allWords);
  const df = new Map<string, number>();
  for (const s of all) for (const t of new Set(s.map((w) => normalize(w.text)))) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t: string) => Math.log(1 + all.length / (df.get(t) ?? 1));

  const single = new Map<string, Candidate>();
  const pairs = new Map<string, Candidate & { count: number }>();
  let i = 0;
  for (const s of sentences(clipWords)) {
    let prev: { token: string; text: string } | null = null;
    s.forEach((w, j) => {
      const token = normalize(w.text);
      const surface = w.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/['’]s$/u, '');
      if (!keyword(token)) {
        prev = null;
        i++;
        return;
      }
      // A capital letter mid-sentence marks a name (Whisper capitalises them): names make good tags.
      const name = j > 0 && /^\p{Lu}/u.test(surface);
      const c = single.get(token) ?? { tag: surface, score: 0, first: i, parts: [token] };
      c.score += idf(token) * (name ? 1.4 : 1);
      if (name || (c.tag === c.tag.toLocaleLowerCase() && surface !== surface.toLocaleLowerCase() && j > 0)) c.tag = surface;
      single.set(token, c);
      if (prev) {
        const key = `${prev.token} ${token}`;
        const p = pairs.get(key) ?? { tag: `${prev.text} ${surface}`, score: 0, first: i, parts: [prev.token, token], count: 0 };
        p.count++;
        p.score += (idf(prev.token) + idf(token)) * 0.6;
        pairs.set(key, p);
      }
      // A comma or colon ends a phrase: "growing online, post daily" is two ideas.
      prev = /[,;:–—]$/.test(w.text) ? null : { token, text: surface };
      i++;
    });
  }

  // Two content words side by side ("index funds", "growing online") make the best tags, so
  // a phrase scores a little more than its words. Best first; a phrase and its own words
  // never both make the list.
  const ranked = [...pairs.values(), ...single.values()].sort((a, b) => b.score - a.score || a.first - b.first);
  const out: string[] = [];
  const taken = new Set<string>();
  for (const c of ranked) {
    if (c.parts.some((t) => taken.has(t))) continue;
    const tag = toHashtag(c.tag);
    if (tag.length < 3 || out.some((t) => t.toLocaleLowerCase() === tag.toLocaleLowerCase())) continue;
    c.parts.forEach((t) => taken.add(t));
    out.push(tag);
    if (out.length >= count) break;
  }
  return out;
}

/**
 * Build the kit for a clip.
 * @param clipWords the words heard in the clip (after cuts)
 * @param allWords  the whole transcript, to tell what's special about this clip
 * @param headline  the on-screen headline, if the user wrote one: it becomes the title
 */
export function buildPostKit(clipWords: Word[], allWords: Word[], headline = ''): PostKit {
  const spoken = clipWords.filter((w) => !isFiller(w.text));
  const parts = sentences(spoken);
  const tags = hashtags(spoken, allWords.length ? allWords : spoken);

  const opening = parts[0] ? joinWords(parts[0]) : '';
  const hook = capitalize(truncate(headline.trim() || opening, 150));

  // The supporting line: the later sentence with the most hashtag words in it.
  const tagWords = new Set(tags.flatMap((t) => t.slice(1).split('_')).map((t) => t.toLocaleLowerCase()));
  let support = '';
  let best = 0;
  for (const s of parts.slice(1)) {
    const text = joinWords(s);
    if (text.length < 20 || text.length > 220) continue;
    const hits = s.filter((w) => {
      const t = normalize(w.text);
      return keyword(t) && [...tagWords].some((x) => x.includes(t));
    }).length;
    if (hits > best) {
      best = hits;
      support = text;
    }
  }
  if (!support && parts[1]) support = truncate(joinWords(parts[1]), 220);
  support = support ? capitalize(support) : '';

  const lines = (...xs: string[]) => xs.filter(Boolean).join('\n\n');
  const posts: Post[] = [
    { platform: 'tiktok', name: 'TikTok', caption: lines(hook, tags.slice(0, 4).join(' ')) },
    { platform: 'reels', name: 'Reels', caption: lines(hook, support, tags.join(' ')) },
    {
      platform: 'shorts',
      name: 'Shorts',
      title: truncate(hook, SHORTS_TITLE_MAX),
      caption: lines(support, [...tags.slice(0, 3), '#Shorts'].join(' ')),
    },
  ];
  return { hook, hashtags: tags, posts };
}

/** Plain-text kit for one clip, as saved next to batch exports. */
export function kitToText(kit: PostKit, heading: string): string {
  const body = kit.posts
    .map((p) => [`── ${p.name} ──`, p.title ? `Title: ${p.title}` : '', p.caption].filter(Boolean).join('\n'))
    .join('\n\n');
  return `${heading}\n\n${body}\n`;
}
