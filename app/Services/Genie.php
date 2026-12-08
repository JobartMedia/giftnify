<?php

namespace App\Services;

use App\Models\CmsSetting;
use App\Support\WhisperTypes;
use Illuminate\Support\Facades\DB;

/**
 * GiftGenie: a real AI assistant (provider set in Admin → AI Genie).
 *  - chat(): talks with the sender, can look up the person's PUBLIC profile
 *    (only what helps pick a gift), and suggests gifts that Giftnify can send.
 *  - whisper(): helps write a Whisper: better wording, pickup/apology lines, hints.
 * Nothing here is stored.
 */
class Genie
{
    private static function platform(string $currency): string
    {
        $items = [];
        try {
            $items = DB::table('cms_catalog_items')->where('available', true)->orderBy('category')->limit(60)
                ->get(['name', 'category', 'price_usd'])->map(fn ($i) => "{$i->name} ({$i->category}, about \${$i->price_usd})")->all();
        } catch (\Throwable) {
        }
        $rate = 1.0;
        try { $rate = (float)(DB::table('cms_currencies')->where('code', $currency)->value('per_usd') ?: 1); } catch (\Throwable) {}

        return implode("\n", [
            'WHAT GIFTNIFY CAN SEND (only suggest these):',
            "- Mystery cash gift in {$currency} (1 USD ≈ {$rate} {$currency}). The receiver sees the value only after the message plays. Optional teaser like \"It's a 5-figure gift\".",
            '- Catalogue gifts: ' . ($items ? implode('; ', $items) : 'perfume, flowers, spa day, dinner box, earbuds, gift card') . '.',
            '- A personal message with the gift: a selfie video, a voice note or a letter (GiftGenie can draft it).',
            '- Reveal styles: "classic" (they see who sent it), "guess" (a Guess-Who game: up to 3 hints, they get 3 guesses), "anonymous" (never revealed).',
            '- Scheduled reveal: the gift stays locked until a date and time, e.g. exactly 12:00am on their birthday.',
            '- Whisper (free): an anonymous message (crush, sorry, birthday, miss you, thank you, prayer, kudos, you got this); they guess who sent it. A gift can be added.',
            '- Delivery by WhatsApp link, SMS or email.',
        ]);
    }

    private const PRIVACY = 'PRIVACY RULES: You may use web search only when the sender gives a public profile link or handle (Instagram, X, TikTok, LinkedIn, a blog) or the person is a public figure. Use it only to understand tastes, hobbies, style, favourite things and public milestones that help choose a gift. Never look for or repeat home or work addresses, phone numbers, emails, family members, relationships, health, religion, politics, finances, or anything private or sensitive, and never build a profile beyond gift taste. If a profile is private or you find nothing, say so plainly and ask the sender instead. Never invent facts about the person; if you are guessing, say "might".';

    /**
     * @param array<int, array{role: string, content: string}> $messages
     * @return array{reply: string, quick_replies: array, ideas: array, learned: array, sources: array}
     */
    public static function chat(array $messages, string $currency = 'NGN', ?string $senderName = null): array
    {
        $system = implode("\n\n", [
            'You are GiftGenie, the warm, witty gift expert inside Giftnify (a Nigerian mystery-gifting app). You help the sender find the perfect gift AND the most creative way to give it on Giftnify.',
            'HOW TO TALK: short, friendly, confident; a little Nigerian warmth is fine (no heavy slang). Ask at most two questions at a time. You need: who they are to the sender, the occasion, a budget, and what the person loves (or a public profile link to look at). Once you have enough (or the sender asks), give ideas right away.',
            self::platform($currency),
            'IDEAS: give 3 to 5. Each idea combines WHAT to give (cash amount or a catalogue item) with HOW to give it on Giftnify in a memorable way (e.g. a guess-who game with clever hints, unlocking at midnight, a video of friends, a voice note with their favourite song mood). Tie every idea to something specific the sender told you or you found. Amounts must fit the budget, in ' . $currency . '.',
            self::PRIVACY,
            'OUTPUT: reply with ONLY a JSON object, no other text:',
            '{"reply": "what you say to the sender (max 90 words, plain text)", "quick_replies": ["up to 4 short tap-to-answer options"], "learned": ["up to 4 short gift-relevant things you found online or were told, empty if none"], "ideas": [{"title": "short name", "why": "one sentence tied to them", "kind": "money|item|whisper", "item": "exact catalogue item name when kind is item", "amount": number in ' . $currency . ' (0 for a free whisper), "mode": "classic|guess|anonymous", "how": "the creative way to give it on Giftnify, one or two sentences", "message": "a short ready-to-send message in the sender\'s voice", "occasion": "Birthday|Anniversary|Thank You|Romantic|Congratulations|Just Because|Sorry|Other"}]}',
            'Use an empty "ideas" array while you are still asking questions.',
            $senderName ? "The sender's first name is {$senderName}." : '',
        ]);
        $c = AiSettings::current();
        $canSearch = $c['web_search'] && $c['search_supported'];
        if (!$canSearch) $system .= "\n\nYou cannot browse the web right now. If the sender shares a profile link, say you can't open links yet and ask them to describe what the person posts about and loves.";
        $search = $canSearch && (bool)preg_match('~(https?://|www\.|@[A-Za-z0-9_.]{2,}|instagram|tiktok|linkedin|twitter|x\.com)~i', collect($messages)->where('role', 'user')->pluck('content')->implode(' '));
        $r = Llm::complete($system, array_slice($messages, -14), ['search' => $search, 'max_tokens' => 1800, 'temperature' => 0.85]);
        $d = Llm::json($r['text']) ?? ['reply' => $r['text']];

        $ideas = [];
        foreach (array_slice((array)($d['ideas'] ?? []), 0, 5) as $i) {
            if (!is_array($i) || empty($i['title'])) continue;
            $kind = in_array($i['kind'] ?? '', ['money', 'item', 'whisper'], true) ? $i['kind'] : 'money';
            $ideas[] = [
                'title' => self::clip($i['title'], 70),
                'why' => self::clip($i['why'] ?? '', 220),
                'kind' => $kind,
                'item' => $kind === 'item' ? self::clip($i['item'] ?? '', 80) : null,
                'amount' => max(0, min(10000000, (float)($i['amount'] ?? 0))),
                'mode' => in_array($i['mode'] ?? '', ['classic', 'guess', 'anonymous'], true) ? $i['mode'] : 'classic',
                'how' => self::clip($i['how'] ?? '', 260),
                'message' => self::clip($i['message'] ?? '', 500),
                'occasion' => self::clip($i['occasion'] ?? 'Other', 30),
            ];
        }
        return [
            'reply' => self::clip($d['reply'] ?? '', 900) ?: 'Tell me a little about them and I\'ll get creative.',
            'quick_replies' => array_values(array_slice(array_filter(array_map(fn ($q) => self::clip($q, 40), (array)($d['quick_replies'] ?? []))), 0, 4)),
            'learned' => array_values(array_slice(array_filter(array_map(fn ($q) => self::clip($q, 140), (array)($d['learned'] ?? []))), 0, 4)),
            'ideas' => $ideas,
            'sources' => $search ? array_slice($r['sources'], 0, 5) : [],
        ];
    }

    /**
     * Whisper helper.
     * $mode: improve (rewrite their draft), lines (pickup/apology/opening lines), hints (guess-who hints)
     * @return array{options: array<int, array{text: string, note: string}>, tip: string}
     */
    public static function whisper(string $type, string $mode, array $in): array
    {
        $label = WhisperTypes::exists($type) ? WhisperTypes::label($type) : 'Whisper';
        $lines = match ($type) {
            'crush' => 'pickup lines and confession openers: charming, clever, respectful, never crude or pushy',
            'sorry' => 'apology lines: sincere, owning the mistake, no excuses, no pressure to forgive',
            'birthday' => 'birthday wishes with a playful mystery twist',
            'missyou' => 'gentle "I miss you" openers',
            'thanks' => 'heartfelt thank-you lines',
            'prayer' => 'short prayers and blessings',
            'kudos' => 'specific praise lines for someone\'s work',
            default => 'uplifting encouragement lines',
        };
        $task = match ($mode) {
            'lines' => "Write 5 different {$lines} for this {$label} Whisper. Each 1-2 sentences.",
            'hints' => 'Write 5 Guess-Who hints the receiver will see one at a time. Each hint narrows it down a little (e.g. "We see each other most weekdays", "I laughed the loudest at your joke last Friday") but must NOT contain the sender\'s name, initials, phone, handle or anything that gives it away instantly. Each under 15 words.',
            default => "Rewrite the sender's draft into 3 better versions of this {$label} Whisper: more personal to the receiver, more likely to be received well, still sounding like a real person. If there is no draft, write 3 from the details given. Each under 70 words.",
        };
        $facts = collect([
            'Receiver' => $in['to'] ?? null,
            'About them / what happened' => $in['about'] ?? null,
            'Sender\'s draft' => $in['draft'] ?? null,
            'Tone' => $in['tone'] ?? null,
            'Language' => $in['language'] ?? null,
        ])->filter(fn ($v) => is_string($v) && trim($v) !== '')->map(fn ($v, $k) => "{$k}: " . mb_substr(trim($v), 0, 800))->implode("\n");

        $system = implode("\n", [
            'You are GiftGenie, helping someone send an anonymous Whisper on Giftnify (Nigeria). The receiver reads it, then guesses who sent it.',
            'Make it personal to the receiver using the details given; kind, respectful and safe. Never manipulative, sexual, threatening or guilt-tripping. Never pressure for a reply.',
            'Write in the language asked (English, Nigerian Pidgin, Yoruba, Igbo or Hausa); default English. No hashtags. At most one emoji per option.',
            'Return ONLY JSON: {"options": [{"text": "...", "note": "4-8 word label of the angle, e.g. Sweet and shy"}], "tip": "one short tip to make it land better"}',
        ]);
        $r = Llm::complete($system, [['role' => 'user', 'content' => $task . "\n\n" . ($facts ?: 'No details given.')]], ['max_tokens' => 1200, 'temperature' => 0.95, 'timeout' => 35]);
        $d = Llm::json($r['text']) ?? [];
        $opts = [];
        foreach ((array)($d['options'] ?? []) as $o) {
            $text = self::clip(is_array($o) ? ($o['text'] ?? '') : $o, $mode === 'hints' ? 120 : 600);
            if ($text !== '') $opts[] = ['text' => $text, 'note' => self::clip(is_array($o) ? ($o['note'] ?? '') : '', 40)];
        }
        if (!$opts) throw new \RuntimeException('GiftGenie couldn\'t think of anything this time. Try again.');
        return ['options' => array_slice($opts, 0, 5), 'tip' => self::clip($d['tip'] ?? '', 200)];
    }

    private static function clip($v, int $n): string
    {
        return mb_substr(trim(strip_tags(is_scalar($v) ? (string)$v : '')), 0, $n);
    }
}
