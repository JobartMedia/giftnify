@php
    $p = '/' . ltrim(request()->path(), '/');
    if (preg_match('#^/w/#', $p)) {
        $title = "This whisper link isn't here";
        $lead = 'Nobody on Giftnify has this whisper link right now.';
        $reasons = ['The person changed their username, so their link changed too', 'There is a typo in the link (check letters and underscores)', 'The account was closed'];
    } elseif (preg_match('#^/@#', $p)) {
        $title = "This gift link isn't here";
        $lead = 'We could not find anyone with this gift link.';
        $reasons = ['The person changed their username', 'They switched their gift link off', 'There is a typo in the link'];
    } elseif (preg_match('#^/gift/#', $p)) {
        $title = "We couldn't find this gift";
        $lead = 'This gift link does not open a gift. Gift links are long and private, so a missing character breaks them.';
        $reasons = ['The link was cut off when it was copied or forwarded', 'The sender cancelled the gift before it was paid', 'It was a preview link that has expired'];
    } else {
        $title = 'This page wandered off';
        $lead = "The page you're looking for doesn't exist or has moved.";
        $reasons = ['The link has a typo', 'The page was moved or renamed', 'You followed an old bookmark or link'];
    }
@endphp
@include('errors.layout', ['code' => '404', 'title' => $title, 'lead' => $lead, 'reasons' => $reasons, 'redirect' => true])
