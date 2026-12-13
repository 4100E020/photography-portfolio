export const platforms = {
  instagram: [
    'Instagram',
    ['instagram.com'],
    '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1"/>',
  ],
  threads: ['Threads', ['threads.com', 'threads.net'], '<text x="2" y="20" font-size="24">@</text>'],
  behance: ['Behance', ['behance.net'], '<text x="1" y="18" font-size="16">Bē</text>'],
  line: [
    'LINE',
    ['line.me', 'lin.ee'],
    '<path d="M21 10c0 5-5 8-11 11l1-4C1 16 0 6 8 4c7-3 13 0 13 6z"/><path d="M7 10h10"/>',
  ],
  email: ['Email', [], '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>'],
};
export function external(value, hosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      hosts.includes(url.hostname.replace(/^www\./, ''))
      ? url.href
      : '';
  } catch {
    return '';
  }
}
export const driveURL = (value) => external(value, ['drive.google.com']);
export function socialKeys(site) {
  return [
    ...new Set([
      ...(Array.isArray(site.socialOrder) ? site.socialOrder : []),
      ...Object.keys(platforms),
    ]),
  ].filter((k) => Object.hasOwn(platforms, k));
}
export function chosenAlbum(site, albums) {
  const visible = albums.filter((a) => a.published);
  if (site.featuredSlug === undefined)
    return (
      visible.find((a) => a.cover === site.hero && !a.cover.includes('assets/sample-')) ||
      visible.find((a) => a.cover.startsWith('uploads/'))
    );
  return visible.find((a) => a.slug === site.featuredSlug);
}
