/*
 * Cards Label Tile
 * Row per tile. Cells are merged; inside the tile:
 *  - a text-only paragraph placed before the picture/heading is the label (red badge),
 *  - a picture becomes the tile media (label sits over its top-left corner),
 *  - the first heading is the tile title,
 *  - a link-only paragraph after a titled image tile becomes the image's hover "Read more" overlay,
 *  - a date-only paragraph ("01 February 2024") is the red date line,
 *  - other paragraphs are the description.
 * Empty rows are dropped; a row with only a label renders as a plain badge.
 */
const DATE_RE = /^\d{1,2}\s+[a-z]{3,9}\.?,?\s+\d{4}$/i;

export default function decorate(block) {
  const ul = document.createElement('ul');
  ul.className = 'cards-label-tile-list';
  [...block.children].forEach((row) => {
    if (!row.textContent.trim() && !row.querySelector('picture, img')) return;
    const li = document.createElement('li');
    li.className = 'cards-label-tile-item';

    const nodes = [];
    [...row.children].forEach((cell) => {
      [...cell.childNodes].forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          if (!node.textContent.trim()) return;
          const p = document.createElement('p');
          p.append(node);
          nodes.push(p);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          nodes.push(node);
        }
      });
    });

    let label = null;
    let title = null;
    let seenContent = false;
    const media = document.createElement('div');
    media.className = 'cards-label-tile-media';
    const body = document.createElement('div');
    body.className = 'cards-label-tile-body';

    nodes.forEach((node) => {
      const hasImage = node.matches('picture, img') || node.querySelector('picture, img');
      if (hasImage) {
        media.append(node.matches('picture, img') ? node : (node.querySelector('picture') || node.querySelector('img')));
        seenContent = true;
      } else if (!label && !seenContent && node.tagName === 'P' && node.textContent.trim()) {
        label = node;
        label.classList.add('cards-label-tile-label');
      } else {
        if (!title && /^H[1-6]$/.test(node.tagName)) {
          title = node;
          title.classList.add('cards-label-tile-title');
        }
        seenContent = true;
        body.append(node);
      }
    });

    // body paragraphs: hover "Read more" overlay, date line, description
    let overlay = null;
    [...body.children].forEach((el) => {
      if (el.tagName !== 'P') return;
      const text = el.textContent.trim();
      const link = el.querySelector('a[href]');
      const linkOnly = link && el.children.length === 1 && text === link.textContent.trim();
      if (linkOnly && title && media.children.length && !overlay) {
        overlay = link;
        el.remove();
      } else if (!el.children.length && DATE_RE.test(text)) {
        el.classList.add('cards-label-tile-date');
      } else if (title) {
        el.classList.add('cards-label-tile-description');
      }
    });

    if (label) {
      if (label.querySelector('a[href]')) li.classList.add('cards-label-tile-linked');
      if (media.children.length) media.prepend(label);
      else li.append(label);
    }
    if (media.children.length) {
      li.classList.add('cards-label-tile-has-media');
      if (overlay) {
        overlay.className = 'cards-label-tile-overlay';
        const text = document.createElement('span');
        text.className = 'cards-label-tile-overlay-label';
        text.append(...overlay.childNodes);
        overlay.append(text);
        media.append(overlay);
      }
      li.prepend(media);
    }
    if (body.children.length) li.append(body);
    ul.append(li);
  });
  block.replaceChildren(ul);
}
