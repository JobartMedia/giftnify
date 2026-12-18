import React from 'react';

/** The Giftnify logo. Its own file so full-screen pages don't load the whole site layout.
 *  On light surfaces it swaps to the white logo in dark mode. */
export function Wordmark({ light = false }: { light?: boolean }) {
  const cls = 'block h-[38px] w-auto';
  if (light) return <img src="/images/brand/logo-light.webp" alt="Giftnify" width={120} height={42} className={cls} draggable={false} />;
  return (
    <>
      <img src="/images/brand/logo.webp" alt="Giftnify" width={120} height={42} className={`logo-on-light ${cls}`} draggable={false} />
      <img src="/images/brand/logo-light.webp" alt="Giftnify" width={120} height={42} className={`logo-on-dark ${cls}`} draggable={false} />
    </>
  );
}
