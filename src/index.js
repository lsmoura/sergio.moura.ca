const fs = require('fs');
const path = require('path');
const pug = require('pug');
const builder = require('xmlbuilder');

const profile = require('../profile.json');

const templateRoot = path.join(__dirname, '..', 'template');
const layout = path.join(templateRoot, 'layout.pug');
const output = path.join(__dirname, '..', 'public', 'index.html');
const sitemap_fn = path.join(__dirname, '..', 'public', 'sitemap.xml');

fs.readFile(layout, 'utf-8', (err, data) => {
  if (err) throw err;

  const compiler = pug.compile(data, { filename: layout, basedir: templateRoot, pretty: true });
  const content = compiler(profile);

  fs.writeFile(output, content, (err) => {
    if (err) throw err;

    console.log('done');
  });
});

const sitemap = {
  urlset: {
    '@xmlns': 'http://www.sitemaps.org/schemas/sitemap/0.9',
    '@xmlns:xhtml': 'http://www.w3.org/1999/xhtml',
    url: [
      {
        loc: profile.siteRoot,
        lastmod: '2026-08-20',
        changefreq: 'weekly',
        priority: 0.5,
      },
      {
        loc: `${profile.siteRoot}/public_key.txt`,
        lastmod: '2018-02-14',
        changefreq: 'monthly',
        priority: 0.5,
      },
      {
        loc: `${profile.siteRoot}/nfl`,
        lastmod: '2026-08-20',
        changefreq: 'weekly',
        priority: 0.8,
      },
      {
        loc: `${profile.siteRoot}/sitemap.xml`,
        lastmod: '2026-08-20',
        changefreq: 'weekly',
        priority: 0.5,
      },
    ],
  },
};

const xml_sitemap = builder.create(sitemap).end({ pretty: true });
fs.writeFile(sitemap_fn, xml_sitemap, (err) => {
  if (err) throw err;

  console.log('done writing sitemap');
});
