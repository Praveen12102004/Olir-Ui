import { useEffect } from 'react';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath?: string;
  jsonLdToolName?: string;
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Dynamically updates document title, meta description, OpenGraph tags, canonical link,
 * and Schema.org SoftwareApplication JSON-LD cleanly per route for SEO indexing.
 */
export function usePageSeo(meta: RouteSeoMeta): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = meta.title;
    upsertMetaTag('name', 'description', meta.description);
    upsertMetaTag('property', 'og:title', meta.title);
    upsertMetaTag('property', 'og:description', meta.description);
    upsertMetaTag('name', 'twitter:title', meta.title);
    upsertMetaTag('name', 'twitter:description', meta.description);

    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://pdfolir.app';
    const path =
      meta.canonicalPath ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
    const canonicalUrl = `${origin}${path}`;

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', canonicalUrl);

    if (meta.jsonLdToolName) {
      let script = document.head.querySelector<HTMLScriptElement>('script#pdfolir-route-jsonld');
      if (!script) {
        script = document.createElement('script');
        script.id = 'pdfolir-route-jsonld';
        script.type = 'application/ld+json';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: `${meta.jsonLdToolName} — PDFOLIR`,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Web, Windows, macOS, Linux, iOS, Android',
        url: canonicalUrl,
        description: meta.description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      });
    }
  }, [meta.title, meta.description, meta.canonicalPath, meta.jsonLdToolName]);
}
