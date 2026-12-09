import React from 'react';

/** The Giftnify logo. Its own file so full-screen pages don't load the whole site layout. */
export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <img
      src={light ? '/images/brand/logo-light.webp' : '/images/brand/logo.webp'}
      alt="Giftnify"
      width={120}
      height={42}
      className="block h-[38px] w-auto"
      draggable={false}
    />
  );
}
