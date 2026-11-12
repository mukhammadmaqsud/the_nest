import { BRAND_NAME } from './branding.ts';

export const PUBLIC_SEO = {
  url: 'https://anordesk.uz/',
  title: 'AnorDesk — mustaqil o‘rganish platformasi',
  description: 'AnorDesk — mustaqil o‘rganish platformasi. NorPad’da konspekt yozing, Timer’da o‘qish vaqtini boshqaring, RuddyAI’dan yordam oling va Messenger’da suhbatlashing.',
  image: 'https://anordesk.uz/app-icon-512.png?v=anordesk-mark-1',
  // Public ownership proof supplied by the site owner; not an OAuth secret.
  googleSiteVerification: 'FkB0L08IlUB0QX8bQEiGAzJHY0Y-q8t5S99aLm4tDmg',
};

// Only verifiable product facts. No invented ratings, prices or search actions.
export const PUBLIC_STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': `${PUBLIC_SEO.url}#organization`, name: 'AnorDesk', url: PUBLIC_SEO.url, logo: PUBLIC_SEO.image },
    { '@type': 'WebSite', '@id': `${PUBLIC_SEO.url}#website`, name: BRAND_NAME, alternateName: ['AnorDesk.uz', 'Anor Desk'], url: PUBLIC_SEO.url, inLanguage: 'uz', publisher: { '@id': `${PUBLIC_SEO.url}#organization` } },
    { '@type': 'WebPage', '@id': PUBLIC_SEO.url, url: PUBLIC_SEO.url, name: PUBLIC_SEO.title, description: PUBLIC_SEO.description, inLanguage: 'uz', isPartOf: { '@id': `${PUBLIC_SEO.url}#website` }, mainEntity: { '@id': `${PUBLIC_SEO.url}#application` } },
    { '@type': 'SoftwareApplication', '@id': `${PUBLIC_SEO.url}#application`, name: 'AnorDesk', url: PUBLIC_SEO.url, applicationCategory: 'EducationalApplication', operatingSystem: 'Web browser', description: PUBLIC_SEO.description, publisher: { '@id': `${PUBLIC_SEO.url}#organization` } },
  ],
};

export function updatePublicSeo(publicHome: boolean, indexable = publicHome) {
  const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]') ?? document.head.appendChild(document.createElement('meta'));
  robots.name = 'robots';
  robots.content = indexable ? 'index, follow' : 'noindex, follow';
  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  let data = document.getElementById('anordesk-structured-data');
  if (!publicHome) { canonical?.remove(); data?.remove(); document.querySelector('meta[property="og:url"]')?.remove(); return; }
  document.title = PUBLIC_SEO.title;
  for (const [property, content] of Object.entries({ 'og:title': PUBLIC_SEO.title, 'og:description': PUBLIC_SEO.description, 'og:url': PUBLIC_SEO.url })) {
    const tag = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`) ?? document.head.appendChild(document.createElement('meta'));
    tag.setAttribute('property', property); tag.content = content;
  }
  if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.appendChild(canonical); }
  canonical.href = PUBLIC_SEO.url;
  if (!data) { data = document.createElement('script'); data.id = 'anordesk-structured-data'; data.setAttribute('type', 'application/ld+json'); document.head.appendChild(data); }
  data.textContent = JSON.stringify(PUBLIC_STRUCTURED_DATA);
  const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (description) description.content = PUBLIC_SEO.description;
}
