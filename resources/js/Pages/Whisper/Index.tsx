import React from 'react';
import { Head } from '@inertiajs/react';
import { AppLayout } from '../../Layouts/AppLayout';
import { WhisperHub } from '../../Components/whisper/WhisperHub';
import { pexels, HERO_PHOTO } from '../../Components/whisper/whispers';

export default function WhisperIndex() {
  return (
    <AppLayout>
      <Head title="Whisper — say it anonymously · Giftnify">
        <meta name="description" content="Send an anonymous crush, sorry, birthday or thank-you whisper. They get hints and 3 guesses to find out it's you. Free, with an optional gift." />
        <meta property="og:title" content="🤫 Whisper on Giftnify: say it anonymously, let them guess" />
        <meta property="og:image" content={pexels(HERO_PHOTO, 1200)} />
      </Head>
      <WhisperHub hrefFor={(t) => `/whisper/${t}`} demoHref="/gift/demo-whisper" />
    </AppLayout>
  );
}
