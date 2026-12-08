import React from 'react';
import { Head } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { WhisperHub } from '../../Components/whisper/WhisperHub';
import { whisperImage } from '../../Components/whisper/whispers';

export default function WhisperIndex() {
  return (
    <AppLayout>
      <Head title="Whisper — say it anonymously · Giftnify">
        <meta name="description" content="Send an anonymous crush, sorry, birthday or thank-you whisper. They get hints and 2 guesses to find out it's you. Free, with an optional gift." />
        <meta property="og:title" content="Whisper on Giftnify: say it anonymously, let them guess" />
        <meta property="og:image" content={whisperImage('hero')} />
      </Head>
      <WhisperHub hrefFor={(t) => `/whisper/${t}`} demoHref="/gift/demo-whisper" linkHref="/inbox" />
    </AppLayout>
  );
}
