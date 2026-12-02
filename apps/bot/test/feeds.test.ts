import { describe, expect, it } from 'vitest';
import { parseRss, applyTemplate, redditFeedUrl } from '../src/feeds/autofeed';

const RSS_SAMPLE = `<?xml version="1.0"?>
<rss version="2.0">
  <channel>
    <title>Mi blog</title>
    <item>
      <title>Primer artículo</title>
      <link>https://ejemplo.com/1</link>
      <guid>post-1</guid>
      <pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate>
    </item>
    <item>
      <title><![CDATA[Segundo &amp; último]]></title>
      <link>https://ejemplo.com/2</link>
      <guid>post-2</guid>
    </item>
  </channel>
</rss>`;

const ATOM_SAMPLE = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Entrada Atom</title>
    <link href="https://ejemplo.com/atom-1" />
    <id>atom-1</id>
    <updated>2026-12-01T10:00:00Z</updated>
  </entry>
</feed>`;

describe('parseRss', () => {
  it('extrae los elementos de un feed RSS', () => {
    const items = parseRss(RSS_SAMPLE);
    expect(items).toHaveLength(2);
    expect(items[0]?.title).toBe('Primer artículo');
    expect(items[0]?.link).toBe('https://ejemplo.com/1');
  });

  it('conserva el identificador para detectar novedades', () => {
    const items = parseRss(RSS_SAMPLE);
    expect(items[0]?.id).toBe('post-1');
    expect(items[1]?.id).toBe('post-2');
  });

  it('decodifica entidades y CDATA', () => {
    const items = parseRss(RSS_SAMPLE);
    expect(items[1]?.title).toBe('Segundo & último');
  });

  it('admite feeds Atom', () => {
    const items = parseRss(ATOM_SAMPLE);
    expect(items).toHaveLength(1);
    expect(items[0]?.link).toBe('https://ejemplo.com/atom-1');
  });

  it('devuelve vacío para contenido que no es un feed', () => {
    expect(parseRss('<html><body>hola</body></html>')).toEqual([]);
  });

  it('lee la fecha de publicación', () => {
    const items = parseRss(RSS_SAMPLE);
    expect(items[0]?.published).toContain('2026');
  });
});

describe('applyTemplate', () => {
  const item = {
    id: '1',
    title: 'Nuevo vídeo',
    link: 'https://ejemplo.com/v',
    published: '2026-12-01',
  };

  it('sustituye título y enlace', () => {
    expect(applyTemplate('{title} — {link}', item, 'feed')).toBe(
      'Nuevo vídeo — https://ejemplo.com/v',
    );
  });

  it('sustituye la fuente', () => {
    expect(applyTemplate('Desde {source}', item, 'mi-blog')).toBe('Desde mi-blog');
  });

  it('conserva el texto sin marcadores', () => {
    expect(applyTemplate('Sin marcadores', item, 'x')).toBe('Sin marcadores');
  });

  it('recorta textos muy largos', () => {
    const long = { ...item, title: 'a'.repeat(3000) };
    expect(applyTemplate('{title}', long, 'x').length).toBeLessThanOrEqual(1900);
  });
});

describe('redditFeedUrl', () => {
  it('construye la URL de un subreddit', () => {
    expect(redditFeedUrl('programming')).toBe('https://www.reddit.com/r/programming/.rss');
  });

  it('acepta el prefijo r/', () => {
    expect(redditFeedUrl('r/programming')).toBe('https://www.reddit.com/r/programming/.rss');
  });

  it('acepta una URL completa', () => {
    expect(redditFeedUrl('https://reddit.com/r/x')).toBe('https://reddit.com/r/x/.rss');
  });

  it('no duplica la extensión si ya la tiene', () => {
    expect(redditFeedUrl('https://reddit.com/r/x/.rss')).toBe('https://reddit.com/r/x/.rss');
  });

  it('rechaza entradas que no son un subreddit', () => {
    expect(redditFeedUrl('no vale!')).toBeNull();
  });
});
