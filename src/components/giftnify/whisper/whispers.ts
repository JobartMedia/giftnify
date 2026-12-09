/**
 * Whisper types: wording, templates, hint ideas, answers and photos.
 * Shared by the website and the app; keep both copies identical:
 *   resources/js/Components/whisper/whispers.ts
 *   src/components/giftnify/whisper/whispers.ts
 * The server's list of types and answers is app/Support/WhisperTypes.php.
 *
 * Pictures: Giftnify's own artwork in /images/whisper (website public/ and
 * app public-app/). Admins can replace pictures and wording in
 * Admin → Site content; pages pass those in with applyWhisperContent().
 */

export type WhisperType = 'crush' | 'sorry' | 'birthday' | 'missyou' | 'thanks' | 'prayer' | 'kudos' | 'encourage' | 'confess';
export type WhisperAnswer = 'mutual' | 'friends' | 'forgiven' | 'time' | 'love' | 'stop';

/** Picture for a type ('hero' for the landing page), with any admin upload. */
let imageOverrides: Record<string, string> = {};
export const whisperImage = (t: string) => imageOverrides[t] || `/images/whisper/${t}.webp`;
export const HERO_PHOTO = 'hero';

export interface WhisperContent { images?: Record<string, string | null>; types?: Record<string, { tagline?: string | null; heading?: string | null }> }
/** Admin-edited pictures and wording (Admin → Site content). Safe to call repeatedly. */
export function applyWhisperContent(c?: WhisperContent | null) {
  if (!c) return;
  imageOverrides = Object.fromEntries(Object.entries(c.images ?? {}).filter(([, v]) => !!v)) as Record<string, string>;
  for (const w of WHISPERS) {
    const t = c.types?.[w.id];
    if (t?.tagline) w.tagline = t.tagline;
    if (t?.heading) w.heading = t.heading;
  }
}

export interface WhisperDef {
  id: WhisperType;
  label: string;
  tagline: string;
  /** What the receiver reads first. {n} = their first name. */
  heading: string;
  photo: string;
  photoAlt: string;
  templates: string[];
  /** The "yes" answer that can show the sender's name. */
  yes: string;
  /** Wording for "Show my name if they …" */
  yesIf: string;
  gift: 'normal' | 'sorry';
}

export const WHISPERS: WhisperDef[] = [
  {
    id: 'crush', label: 'Crush', tagline: "Tell them how you feel, without the fear.",
    heading: '{n}, someone has a crush on you.', photo: 'crush', photoAlt: 'Giftnify crush whisper: a heart with an arrow and an anonymous message',
    templates: [
      "{n}, I've wanted to tell you this for a while. You're amazing, and I can't stop thinking about you.",
      'Your smile makes my whole day, {n}. I just had to say it.',
      "I like you, {n}. Like, really like you. Can you guess who I am?",
    ],
    yes: "The feeling's mutual", yesIf: "they say the feeling's mutual", gift: 'normal',
  },
  {
    id: 'sorry', label: 'Apology', tagline: 'Too shy to apologise face-to-face? Whisper it.',
    heading: '{n}, someone is sorry.', photo: 'sorry', photoAlt: 'Giftnify sorry whisper: a mended heart and an anonymous apology',
    templates: [
      "{n}, I'm sorry. I hate that I hurt you. Please forgive me.",
      "I was wrong and you were right. No excuses. I miss us, {n}.",
      "I've been thinking about what I said. I'm truly sorry. Can we talk?",
    ],
    yes: 'I forgive you', yesIf: 'they forgive you', gift: 'sorry',
  },
  {
    id: 'birthday', label: 'Birthday', tagline: 'A secret birthday wish they have to guess.',
    heading: '{n}, someone remembered your birthday.', photo: 'birthday', photoAlt: 'Giftnify birthday whisper: a cake and a secret birthday wish',
    templates: [
      'Happy birthday, {n}!  May this year bring you everything you have been praying for.',
      "Happy birthday to one of my favourite people. You don't know how much you mean to me, {n}.",
      'Cheers to you, {n}! Enjoy your day. Guess who remembered?',
    ],
    yes: 'This made my day', yesIf: 'they send a heart back', gift: 'normal',
  },
  {
    id: 'missyou', label: 'Miss You', tagline: 'Break the silence. Tell them you miss them.',
    heading: '{n}, someone misses you.', photo: 'missyou', photoAlt: 'Giftnify miss-you whisper: a love letter and an anonymous message',
    templates: [
      "{n}, I miss you. I miss our gist and our laughter. Let's talk soon.",
      "It's been too long. I think about you often, {n}. I miss us.",
      'Life has been busy, but you have been on my mind, {n}. Miss you!',
    ],
    yes: 'Miss you too', yesIf: 'they say they miss you too', gift: 'normal',
  },
  {
    id: 'thanks', label: 'Thank You', tagline: 'Thank someone who never knew they helped.',
    heading: '{n}, someone is grateful for you.', photo: 'thanks', photoAlt: 'Giftnify thank-you whisper: a flower and an anonymous thank-you',
    templates: [
      "{n}, thank you. What you did meant more to me than you'll ever know.",
      "I never said it properly, so here it is: thank you, {n}. You're a blessing.",
      'You helped me when I needed it most, {n}. I will never forget it.',
    ],
    yes: "You're welcome", yesIf: 'they send a heart back', gift: 'normal',
  },
  {
    id: 'prayer', label: 'Prayer', tagline: "Let them know someone is praying for them.",
    heading: '{n}, someone is praying for you.', photo: 'prayer', photoAlt: 'Giftnify prayer whisper: praying hands and an anonymous prayer',
    templates: [
      '{n}, I am praying for you. God has not forgotten you. Your season is coming.',
      'May God strengthen you and give you peace, {n}. You are not alone.',
      'I lifted your name in prayer today, {n}. Everything will be alright.',
    ],
    yes: 'Amen', yesIf: 'they say Amen', gift: 'normal',
  },
  {
    id: 'kudos', label: 'Kudos', tagline: 'Praise a colleague. Let the work speak.',
    heading: '{n}, someone at work noticed you.', photo: 'kudos', photoAlt: 'Giftnify kudos whisper: a trophy and anonymous praise',
    templates: [
      '{n}, your work on this project was outstanding. The team noticed. Well done!',
      "You make this place better, {n}. Thank you for always going the extra mile.",
      'Kudos, {n}! The way you handled that was impressive.',
    ],
    yes: 'Thank you', yesIf: 'they send a heart back', gift: 'normal',
  },
  {
    id: 'encourage', label: 'You Got This', tagline: 'Lift someone who is going through it.',
    heading: '{n}, someone believes in you.', photo: 'encourage', photoAlt: 'Giftnify encouragement whisper: a rocket and an anonymous "you got this"',
    templates: [
      "{n}, I know things are hard right now, but you are stronger than you think. You've got this!",
      "Don't give up, {n}. Better days are coming, and I'm rooting for you.",
      'I believe in you, {n}. Keep going. You are closer than you think.',
    ],
    yes: 'Thank you', yesIf: 'they send a heart back', gift: 'normal',
  },
];

/** Sent through someone's personal whisper link (/w/name). Not in the WHISPERS menu. */
export const CONFESS: WhisperDef = {
  id: 'confess', label: 'Anonymous', tagline: 'Messages from your whisper link.',
  heading: '{n}, someone sent you an anonymous message.', photo: 'hero', photoAlt: 'Giftnify anonymous message',
  templates: [], yes: 'Loved it', yesIf: 'they send a heart back', gift: 'normal',
};

export const whisperDef = (t?: string | null) => (t === 'confess' ? CONFESS : WHISPERS.find((w) => w.id === t) ?? WHISPERS[0]);

/** Personal whisper link (like NGL): ideas behind the dice button. */
export const LINK_IDEAS: string[] = [
  "I've had a crush on you for a while now.",
  'Honestly, you are one of the nicest people I know.',
  'Your smile always makes my day better.',
  "I wish we talked more. You seem really cool.",
  "I owe you an apology and I never said it. I'm sorry.",
  'You inspire me more than you know.',
  'I think about that conversation we had all the time.',
  '10/10. No further questions.',
  'Your vibe is unmatched.',
  'If you knew who this was, you would be surprised.',
  "You're stronger than you think. Keep going.",
  'I see how hard you work. It will pay off.',
];
export const LINK_HINT_IDEAS: string[] = [
  'We met in school.', 'We are in the same WhatsApp group.', 'You saw me this week.', "I'm in your contacts.",
  "We've never really talked.", 'We go to the same church.', 'We go to the same mosque.', 'We work together.',
];

/** Hint ideas: the receiver sees hint 1 first, then one more after each wrong guess. */
export const HINT_IDEAS: { group: string; items: string[] }[] = [
  { group: 'Who', items: ['This person is a guy.', 'This person is a lady.', 'They are older than you.', 'They are younger than you.'] },
  { group: 'Where you know them from', items: ['They live close to your street.', 'They are your classmate.', 'You work together.', 'You attend the same church.', 'You attend the same mosque.', "They're in your WhatsApp contacts."] },
  { group: 'When', items: ['You talked to them this week.', "You've known them for years.", 'You met them recently.', 'They saw you today.'] },
];

/** Receiver's answers, per type (first one is the "yes"). */
export const ANSWERS: Record<WhisperType, { id: WhisperAnswer; label: string; icon?: 'heart' | 'crush' | 'friends' | 'hourglass' | 'prayer' }[]> = {
  crush: [{ id: 'mutual', label: "The feeling's mutual", icon: 'crush' }, { id: 'friends', label: "Let's be friends", icon: 'friends' }],
  sorry: [{ id: 'forgiven', label: 'I forgive you', icon: 'heart' }, { id: 'time', label: 'I need some time', icon: 'hourglass' }],
  birthday: [{ id: 'love', label: 'This made my day', icon: 'heart' }],
  missyou: [{ id: 'love', label: 'Miss you too', icon: 'heart' }],
  thanks: [{ id: 'love', label: "You're welcome", icon: 'heart' }],
  prayer: [{ id: 'love', label: 'Amen', icon: 'prayer' }],
  kudos: [{ id: 'love', label: 'Thank you', icon: 'heart' }],
  encourage: [{ id: 'love', label: 'Thank you, I needed this', icon: 'heart' }],
  confess: [{ id: 'love', label: 'Loved it', icon: 'heart' }],
};

export const ANSWER_DONE: Record<WhisperAnswer, string> = {
  forgiven: 'Forgiven',
  mutual: "It's mutual",
  friends: 'Friends it is',
  love: 'Heart sent',
  time: 'Take your time',
  stop: 'Stopped',
};

/** Suggested gift amounts per currency (a gift is optional). */
const SUGGEST: Record<string, [number, number, number]> = {
  NGN: [1000, 5000, 10000], USD: [3, 10, 25], GBP: [3, 8, 20], EUR: [3, 10, 25],
  CAD: [5, 12, 30], GHS: [20, 60, 150], KES: [300, 1000, 3000], ZAR: [50, 150, 400],
};
export const suggestedGifts = (currency: string, kind: 'normal' | 'sorry', perUsd?: number) => {
  const nice = (n: number) => { const m = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.max(1, Math.round(n / m) * m); };
  const base: [number, number, number] = SUGGEST[currency] ?? (perUsd && currency !== 'USD' ? SUGGEST.USD.map((u) => nice(u * perUsd)) as [number, number, number] : SUGGEST.USD);
  return kind === 'sorry' ? base.map((a) => a * 2) as [number, number, number] : base;
};

export const fillName = (t: string, name: string) => t.split('{n}').join(name.trim().split(/\s+/)[0] || 'friend');
