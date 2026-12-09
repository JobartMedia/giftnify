<?php

namespace App\Support;

/**
 * Whisper: an anonymous message, with or without a gift. The receiver reads
 * it, guesses who sent it from the sender's hints, then answers. Each type
 * has its own answers; the first is the "yes" that can reveal the sender.
 * (Wording and photos live in the shared front-end file whispers.ts.)
 */
class WhisperTypes
{
    public const TYPES = [
        'crush' => ['label' => 'Crush', 'emoji' => '💘', 'answers' => ['mutual', 'friends', 'stop']],
        'sorry' => ['label' => 'Apology', 'emoji' => '🤍', 'answers' => ['forgiven', 'time', 'stop']],
        'birthday' => ['label' => 'Birthday', 'emoji' => '🎂', 'answers' => ['love', 'stop']],
        'missyou' => ['label' => 'Miss You', 'emoji' => '🥺', 'answers' => ['love', 'stop']],
        'thanks' => ['label' => 'Thank You', 'emoji' => '🙌🏾', 'answers' => ['love', 'stop']],
        'prayer' => ['label' => 'Prayer', 'emoji' => '🙏🏾', 'answers' => ['love', 'stop']],
        'kudos' => ['label' => 'Kudos', 'emoji' => '🏆', 'answers' => ['love', 'stop']],
        'encourage' => ['label' => 'You Got This', 'emoji' => '💪🏾', 'answers' => ['love', 'stop']],
        // Sent through someone's personal whisper link (/w/{username}), like NGL.
        'confess' => ['label' => 'Anonymous', 'emoji' => '🤫', 'answers' => ['love', 'stop']],
    ];

    public static function exists(?string $type): bool
    {
        return $type !== null && isset(self::TYPES[$type]);
    }

    public static function label(string $type): string
    {
        return self::TYPES[$type]['label'] ?? 'Whisper';
    }

    /** @return string[] */
    public static function answers(?string $type): array
    {
        return self::TYPES[$type]['answers'] ?? ['love', 'stop'];
    }

    public static function positive(?string $type): string
    {
        return self::answers($type)[0];
    }

    public static function public(string $type): array
    {
        return ['type' => $type, 'label' => self::label($type), 'emoji' => self::TYPES[$type]['emoji'] ?? '🤫', 'answers' => self::answers($type)];
    }
}
