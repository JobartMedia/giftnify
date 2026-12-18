<?php

namespace App\Support;

/** Western zodiac sign from a birthday (day + month only; no year is ever stored). */
class Zodiac
{
    /** [name, symbol, element, from (m,d), to (m,d)] in calendar order from Capricorn's January part. */
    private const SIGNS = [
        ['Capricorn', '♑', 'Earth', [12, 22], [1, 19]],
        ['Aquarius', '♒', 'Air', [1, 20], [2, 18]],
        ['Pisces', '♓', 'Water', [2, 19], [3, 20]],
        ['Aries', '♈', 'Fire', [3, 21], [4, 19]],
        ['Taurus', '♉', 'Earth', [4, 20], [5, 20]],
        ['Gemini', '♊', 'Air', [5, 21], [6, 20]],
        ['Cancer', '♋', 'Water', [6, 21], [7, 22]],
        ['Leo', '♌', 'Fire', [7, 23], [8, 22]],
        ['Virgo', '♍', 'Earth', [8, 23], [9, 22]],
        ['Libra', '♎', 'Air', [9, 23], [10, 22]],
        ['Scorpio', '♏', 'Water', [10, 23], [11, 21]],
        ['Sagittarius', '♐', 'Fire', [11, 22], [12, 21]],
    ];
    private const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    /** @return array{sign:string,symbol:string,element:string,range:string}|null */
    public static function for(?int $day, ?int $month): ?array
    {
        if (!$day || !$month || !checkdate($month, $day, 2000)) return null;
        $md = $month * 100 + $day;
        foreach (self::SIGNS as [$name, $symbol, $element, $from, $to]) {
            $a = $from[0] * 100 + $from[1];
            $b = $to[0] * 100 + $to[1];
            $in = $a <= $b ? ($md >= $a && $md <= $b) : ($md >= $a || $md <= $b);
            if ($in) {
                return [
                    'sign' => $name,
                    // U+FE0E asks for the plain text symbol, not a coloured emoji.
                    'symbol' => $symbol . "\u{FE0E}",
                    'element' => $element,
                    'range' => self::MONTHS[$from[0]] . ' ' . $from[1] . ' – ' . self::MONTHS[$to[0]] . ' ' . $to[1],
                ];
            }
        }
        return null;
    }
}
