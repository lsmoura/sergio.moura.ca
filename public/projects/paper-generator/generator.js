// Draws lined and dot grid paper and saves it as a PDF, all in the browser.
// Every measurement is in PostScript points (72 per inch).
(function () {
  'use strict';

  const PAPER = {
    letter: { width: 612, height: 792, label: 'Letter' },
    a4: { width: 595.28, height: 841.89, label: 'A4' },
    legal: { width: 612, height: 1008, label: 'Legal' },
  };

  const TYPES = {
    lined: {
      name: 'lined-paper',
      spacingLabel: 'Rule spacing',
      shadeLabel: 'Line shade',
      defaultSpacing: 'college',
      spacing: {
        wide: { points: 24.7, label: 'Wide ruled · 8.7 mm' },
        college: { points: 20.1, label: 'College ruled · 7.1 mm' },
        narrow: { points: 18, label: 'Narrow ruled · 6.35 mm' },
      },
      shades: { light: [214, 210, 202], medium: [170, 164, 154], dark: [102, 96, 88] },
    },
    dot: {
      name: 'dot-grid-paper',
      spacingLabel: 'Dot spacing',
      shadeLabel: 'Dot shade',
      defaultSpacing: '5mm',
      spacing: {
        'quarter-inch': { points: 18, label: '¼ inch · 6.35 mm' },
        '5mm': { points: 14.17, label: '5 mm · 0.197 in' },
        '1cm': { points: 28.35, label: '1 cm · 0.394 in' },
      },
      // Dots cover much less area than lines, so they need darker greys.
      shades: { light: [150, 145, 136], medium: [120, 114, 106], dark: [80, 74, 68] },
    },
  };

  const LINE_WIDTH = 0.5;
  const DOT_RADIUS = 0.75;
  const RED = [200, 120, 110];
  const RED_WIDTH = 0.9;
  const RED_OFFSET = 0.6 * 72;

  const form = document.getElementById('paper-form');
  const fields = form.elements;
  const preview = document.getElementById('paper-preview');
  const caption = document.getElementById('paper-caption');
  const status = document.getElementById('paper-status');

  // Positions from start to end inclusive, without accumulating rounding errors.
  const steps = (start, end, gap) => {
    const count = Math.floor((end - start + 0.01) / gap) + 1;
    return Array.from({ length: Math.max(0, count) }, (_, i) => start + i * gap);
  };

  // The page as plain shapes, shared by the preview and the PDF.
  function buildPage() {
    const kind = fields.type.value;
    const type = TYPES[kind];
    const paper = PAPER[fields.paper.value];
    const spacing = type.spacing[fields.spacing.value];
    const landscape = kind === 'lined' && fields.orientation.value === 'landscape';
    const width = landscape ? paper.height : paper.width;
    const height = landscape ? paper.width : paper.height;
    const margin = Number(fields.margin.value) * 72;
    const right = width - margin;
    const bottom = height - margin;
    const color = type.shades[fields.shade.value];
    const lines = [];
    const dots = [];

    if (kind === 'lined') {
      steps(margin + spacing.points, bottom, spacing.points).forEach((y) => {
        lines.push({ x1: margin, y1: y, x2: right, y2: y, color, width: LINE_WIDTH });
      });
      if (fields.redline.checked) {
        const x = margin + RED_OFFSET;
        lines.push({ x1: x, y1: margin, x2: x, y2: bottom, color: RED, width: RED_WIDTH });
      }
    } else {
      const rows = steps(margin, bottom, spacing.points);
      steps(margin, right, spacing.points).forEach((x) => {
        rows.forEach((y) => dots.push({ x, y }));
      });
    }

    const orientationLabel = kind === 'lined' ? (landscape ? 'Landscape' : 'Portrait') : null;
    const description = [paper.label, orientationLabel, spacing.label].filter(Boolean).join(' · ');
    const filename = [type.name, fields.spacing.value, fields.paper.value, landscape ? 'landscape' : null, fields.shade.value]
      .filter(Boolean).join('-') + '.pdf';

    return { width, height, color, lines, dots, description, filename };
  }

  const round = (value) => Math.round(value * 100) / 100;
  const rgb = (color) => `rgb(${color.join(',')})`;

  function draw() {
    const page = buildPage();
    const shapes = page.lines.map((l) => (
      `<line x1="${round(l.x1)}" y1="${round(l.y1)}" x2="${round(l.x2)}" y2="${round(l.y2)}" stroke="${rgb(l.color)}" stroke-width="${l.width}"/>`
    )).concat(page.dots.map((d) => (
      `<circle cx="${round(d.x)}" cy="${round(d.y)}" r="${DOT_RADIUS}" fill="${rgb(page.color)}"/>`
    )));

    preview.setAttribute('viewBox', `0 0 ${page.width} ${page.height}`);
    preview.setAttribute('aria-label', `Preview: ${page.description}`);
    preview.innerHTML = `<rect width="${page.width}" height="${page.height}" fill="#fff"/>${shapes.join('')}`;
    caption.textContent = page.description;
  }

  function download() {
    const page = buildPage();
    const doc = new window.jspdf.jsPDF({
      unit: 'pt',
      format: [page.width, page.height],
      // jsPDF swaps the two sizes if this doesn't match them.
      orientation: page.width > page.height ? 'landscape' : 'portrait',
      compress: true,
    });

    page.lines.forEach((l) => {
      doc.setDrawColor(...l.color);
      doc.setLineWidth(l.width);
      doc.line(l.x1, l.y1, l.x2, l.y2);
    });
    doc.setFillColor(...page.color);
    page.dots.forEach((d) => doc.circle(d.x, d.y, DOT_RADIUS, 'F'));

    doc.save(page.filename);
  }

  // Swap the options that differ between the two paper types.
  function applyType() {
    const kind = fields.type.value;
    const type = TYPES[kind];
    fields.spacing.replaceChildren(...Object.entries(type.spacing).map(([value, option]) => (
      new Option(option.label, value, value === type.defaultSpacing, value === type.defaultSpacing)
    )));
    document.getElementById('spacing-label').textContent = type.spacingLabel;
    document.getElementById('shade-label').textContent = type.shadeLabel;
    form.querySelectorAll('[data-only]').forEach((row) => {
      row.hidden = row.dataset.only !== kind;
    });
  }

  // The options are kept after the # so that links and reloads carry them, e.g.
  //   #lined-letter-landscape-wide-0.25-medium (plus -noredline without the red rule)
  //   #dot-a4-5mm-0.5-dark
  // A spacing can contain a hyphen, so the other parts are matched by position.
  function writeHash() {
    const kind = fields.type.value;
    const parts = [
      kind,
      fields.paper.value,
      kind === 'lined' ? fields.orientation.value : null,
      fields.spacing.value,
      fields.margin.value,
      fields.shade.value,
      kind === 'lined' && !fields.redline.checked ? 'noredline' : null,
    ];
    // replaceState, so that changing options adds nothing to the history.
    history.replaceState(history.state, '', `#${parts.filter(Boolean).join('-')}`);
  }

  // Sets the form from the #, leaving the defaults for anything it doesn't recognise.
  function readHash() {
    form.reset();
    const parts = window.location.hash.slice(1).split('-');
    const set = (field, value) => {
      if (Array.from(field.options).some((option) => option.value === value)) field.value = value;
    };

    set(fields.type, parts.shift());
    applyType();
    const lined = fields.type.value === 'lined';
    if (lined && parts[parts.length - 1] === 'noredline') {
      parts.pop();
      fields.redline.checked = false;
    }
    set(fields.paper, parts.shift());
    if (lined) set(fields.orientation, parts.shift());
    set(fields.shade, parts.pop());
    set(fields.margin, parts.pop());
    set(fields.spacing, parts.join('-'));
  }

  function load() {
    readHash();
    status.textContent = '';
    draw();
  }

  // Only fires when the address is edited or a link is followed, not on replaceState.
  window.addEventListener('hashchange', load);

  form.addEventListener('change', (event) => {
    if (event.target === fields.type) applyType();
    status.textContent = '';
    draw();
    writeHash();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      download();
      status.textContent = 'Saved. Print at 100% (actual size) to keep the spacing exact.';
    } catch (error) {
      console.error(error);
      status.textContent = 'This browser could not build the PDF.';
    }
  });

  load();
  form.hidden = false;
})();
