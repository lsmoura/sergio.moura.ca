const fs = require('fs');
const path = require('path');
const pug = require('pug');
const matter = require('gray-matter');
const builder = require('xmlbuilder');
const hljs = require('highlight.js/lib/common');
const { Marked } = require('marked');

const profile = require('../profile.json');

const root = path.join(__dirname, '..');
const templates = path.join(root, 'template');
const content = path.join(root, 'content');
const output = path.join(root, 'public');
const withDrafts = process.argv.includes('--drafts');

const marked = new Marked({
  renderer: {
    code({ text, lang }) {
      const html = lang && hljs.getLanguage(lang)
        ? hljs.highlight(text, { language: lang }).value
        : hljs.highlightAuto(text, []).value;
      return `<pre tabindex="0"><code class="hljs">${html}</code></pre>\n`;
    },
  },
});

const url = (pagePath) => profile.siteRoot + pagePath;

const write = (file, data) => {
  const target = path.join(output, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
  console.log(`wrote public/${file}`);
};

const readMarkdown = (file) => {
  const { data, content: body } = matter(fs.readFileSync(file, 'utf-8'));
  if (!data.title || !data.description) {
    throw new Error(`${file} needs a title and a description`);
  }
  return { ...data, html: marked.parse(body) };
};

const render = (template, file, locals) => {
  const html = pug.renderFile(path.join(templates, `${template}.pug`), {
    basedir: templates,
    profile,
    url,
    ...locals,
  });
  write(file, html);
};

// Posts: content/blog/<slug>.markdown becomes /blog/<slug>/
const posts = fs.readdirSync(path.join(content, 'blog'))
  .filter((name) => name.endsWith('.markdown'))
  .map((name) => {
    const slug = path.basename(name, '.markdown');
    const post = readMarkdown(path.join(content, 'blog', name));
    const date = new Date(post.date);
    if (Number.isNaN(date.getTime())) throw new Error(`${name} needs a date`);
    return {
      ...post,
      slug,
      path: `/blog/${slug}/`,
      isoDate: date.toISOString().slice(0, 10),
      displayDate: date.toLocaleDateString('en-CA', { dateStyle: 'long', timeZone: 'UTC' }),
    };
  })
  .filter((post) => withDrafts || !post.draft)
  .sort((a, b) => b.isoDate.localeCompare(a.isoDate));

// The font files that public/css/fonts.css refers to.
['lato-latin-300-normal', 'lato-latin-300-italic', 'lato-latin-400-normal', 'lato-latin-700-normal',
  'playfair-display-latin-400-normal', 'playfair-display-latin-700-normal'].forEach((name) => {
  const family = name.slice(0, name.indexOf('-latin-'));
  write(`webfonts/${name}.woff2`, fs.readFileSync(require.resolve(`@fontsource/${family}/files/${name}.woff2`)));
});

// Start clean, so renamed posts and drafts don't stay online.
fs.rmSync(path.join(output, 'blog'), { recursive: true, force: true });

render('home', 'index.html', {
  posts: posts.slice(0, 3), title: profile.author, description: profile.tagline, pagePath: '/',
});
render('blog', 'blog/index.html', {
  posts, title: 'Blog', description: 'Posts about authentication, permissions and backend engineering.', pagePath: '/blog/',
});
posts.forEach((post) => {
  render('post', `blog/${post.slug}/index.html`, { ...post, post, pagePath: post.path });
});

// Pages: content/<name>.markdown becomes /<name>/
const pages = fs.readdirSync(content).filter((name) => name.endsWith('.markdown')).map((name) => {
  const slug = path.basename(name, '.markdown');
  const page = { ...readMarkdown(path.join(content, name)), pagePath: `/${slug}/` };
  render('page', `${slug}/index.html`, page);
  return page;
});

// Projects with their own template and static files in public/projects/<slug>/.
const paperGenerator = {
  title: 'Paper generator',
  description: 'Make printable lined or dot grid paper as a PDF, right in your browser.',
  pagePath: '/projects/paper-generator/',
};
render('paper-generator', 'projects/paper-generator/index.html', paperGenerator);
// Served from this site so the generator doesn't depend on a CDN.
write('projects/paper-generator/jspdf.umd.min.js', fs.readFileSync(require.resolve('jspdf/dist/jspdf.umd.min.js')));
render('404', '404.html', { title: 'Page not found', description: 'Page not found.', pagePath: null });

const feed = builder.create({
  feed: {
    '@xmlns': 'http://www.w3.org/2005/Atom',
    title: profile.author,
    id: url('/'),
    link: [{ '@href': url('/') }, { '@rel': 'self', '@href': url('/feed.xml') }],
    updated: `${posts.length ? posts[0].isoDate : '2026-01-01'}T00:00:00Z`,
    author: { name: profile.author },
    entry: posts.map((post) => ({
      title: post.title,
      id: url(post.path),
      link: { '@href': url(post.path) },
      updated: `${post.isoDate}T00:00:00Z`,
      summary: post.description,
      content: { '@type': 'html', '#text': post.html },
    })),
  },
});
write('feed.xml', feed.end({ pretty: true }));

const sitemap = builder.create({
  urlset: {
    '@xmlns': 'http://www.sitemaps.org/schemas/sitemap/0.9',
    '@xmlns:xhtml': 'http://www.w3.org/1999/xhtml',
    url: [
      { loc: url('/') },
      { loc: url('/blog/') },
      ...posts.map((post) => ({ loc: url(post.path), lastmod: post.isoDate })),
      ...pages.map((page) => ({ loc: url(page.pagePath) })),
      { loc: url(paperGenerator.pagePath) },
      { loc: url('/nfl') },
      { loc: url('/public_key.txt') },
    ],
  },
});
write('sitemap.xml', sitemap.end({ pretty: true }));
