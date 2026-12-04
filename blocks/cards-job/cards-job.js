/*
 * Cards Job
 * Row per card: cell 1 = title (linked heading), cell 2 (optional) = meta.
 * Job cards: cell 2 is the location text. Promo/article cards: cell 2 starts with an image,
 * then "Tag | Date", description, "Author: Name", a CTA link and a reading-time line.
 * People cards: cell 2 holds an image, role and contact link.
 * Authors may put everything in one cell. The whole card is clickable via the first link.
 * Options: light (grid of tiles with accent bar); team (centred portrait people cards:
 * image, name, role, company, email).
 */

const onlyChild = (el, selector) => {
  const kids = [...el.children];
  return kids.length === 1 && kids[0].matches(selector)
    && el.textContent.trim() === kids[0].textContent.trim();
};

function decorateCta(p) {
  const link = p.querySelector('a[href]');
  p.classList.add('cards-job-card-cta');
  link.classList.add('cards-job-card-button');
}

function decorateAuthor(p) {
  const match = p.textContent.trim().match(/^([^:]+:)\s*(.+)$/);
  p.classList.add('cards-job-card-author');
  if (!match || p.children.length) return;
  const [, labelText, nameText] = match;
  const label = document.createElement('span');
  label.className = 'cards-job-card-author-label';
  label.textContent = labelText;
  const name = document.createElement('span');
  name.className = 'cards-job-card-author-name';
  name.textContent = nameText;
  p.replaceChildren(label, name);
}

// a date on its own ("25 Aug 2026") sits right-aligned above the title, like "Tag | Date"
const DATE_RE = /^\d{1,2}\s+[a-z]{3,9}\.?,?\s+\d{4}$/i;
const isEyebrow = (p) => p.tagName === 'P' && (p.textContent.includes('|')
  || (!p.children.length && DATE_RE.test(p.textContent.trim())));

function decorateEyebrow(p) {
  p.classList.add('cards-job-card-eyebrow');
  if (p.children.length) return;
  if (DATE_RE.test(p.textContent.trim())) {
    const date = document.createElement('span');
    date.className = 'cards-job-card-date';
    date.textContent = p.textContent.trim();
    p.replaceChildren(date);
    return;
  }
  const [tag, ...rest] = p.textContent.split('|').map((s) => s.trim());
  const tagEl = document.createElement('span');
  tagEl.className = 'cards-job-card-tag';
  tagEl.textContent = tag;
  p.replaceChildren(tagEl);
  if (rest.length) {
    const date = document.createElement('span');
    date.className = 'cards-job-card-date';
    date.textContent = rest.join(' | ');
    p.append(date);
  }
}

export default function decorate(block) {
  const team = block.classList.contains('team');
  const ul = document.createElement('ul');
  ul.className = 'cards-job-list';
  [...block.children].forEach((row) => {
    if (!row.textContent.trim() && !row.querySelector('picture, img')) return;
    const li = document.createElement('li');
    li.className = 'cards-job-card';
    const body = document.createElement('div');
    body.className = 'cards-job-card-body';
    [...row.children].forEach((cell) => {
      // bare text in a cell (e.g. a location) becomes a paragraph
      if (!cell.children.length && cell.textContent.trim()) {
        const p = document.createElement('p');
        p.textContent = cell.textContent.trim();
        body.append(p);
      } else {
        body.append(...cell.childNodes);
      }
    });

    // image: first picture moves into its own media column
    const picture = body.querySelector('picture') || body.querySelector('img');
    if (picture) {
      const media = document.createElement('div');
      media.className = 'cards-job-card-image';
      const holder = picture.closest('p');
      media.append(picture);
      if (holder && !holder.textContent.trim() && !holder.children.length) holder.remove();
      li.classList.add('cards-job-card-has-image');
      li.append(media);
    }

    // title: first heading, else first link, else first paragraph
    let title = body.querySelector('h1, h2, h3, h4, h5, h6');
    if (!title) {
      const first = body.querySelector('p, a');
      if (first) {
        title = document.createElement('h3');
        first.replaceWith(title);
        if (first.tagName === 'A') title.append(first);
        else title.append(...first.childNodes);
      }
    }
    if (title) title.classList.add('cards-job-card-title');

    // remaining content = meta
    const metas = [...body.children].filter((el) => el !== title);
    metas.forEach((el) => el.classList.add('cards-job-card-meta'));

    if (picture) {
      // promo / article card parts
      const first = metas[0];
      if (!team && first && isEyebrow(first)) {
        decorateEyebrow(first);
        title?.before(first);
      }
      let ctaFound = false;
      metas.forEach((el) => {
        if (el.tagName !== 'P' || el.classList.contains('cards-job-card-eyebrow')) return;
        const link = el.querySelector('a[href]');
        if (link && onlyChild(el, 'a') && !link.href.startsWith('mailto:') && !ctaFound) {
          decorateCta(el);
          ctaFound = true;
        } else if (ctaFound) {
          el.classList.add('cards-job-card-time');
        } else if (/^author/i.test(el.textContent.trim())) {
          decorateAuthor(el);
        }
      });
    } else if (metas.length) {
      // job-list: a trailing link-only line ("Apply now") is the card's CTA
      const last = metas[metas.length - 1];
      if (block.classList.contains('job-list') && metas.length > 1 && last.tagName === 'P'
        && last.querySelector('a[href]') && onlyChild(last, 'a')) {
        decorateCta(last);
        metas.pop();
      }
      // job-list: "Location | Job ID n" — the separator is accent-coloured in the source
      const meta = metas[metas.length - 1];
      if (block.classList.contains('job-list') && !meta.children.length
        && meta.textContent.includes('|')) {
        const parts = meta.textContent.split('|').map((s) => s.trim());
        meta.replaceChildren(parts[0]);
        parts.slice(1).forEach((part) => {
          const sep = document.createElement('span');
          sep.className = 'cards-job-card-separator';
          sep.textContent = '|';
          meta.append(' ', sep, ` ${part}`);
        });
      }
      // job card: last meta line is the location
      metas[metas.length - 1].classList.add('cards-job-card-location');
    }

    // promo/people cards only stretch a linked title; job cards fall back to any link
    const titleLink = title && title.querySelector('a[href]');
    const link = picture ? titleLink : titleLink || body.querySelector('a[href]');
    if (link) {
      li.classList.add('cards-job-card-linked');
      link.classList.add('cards-job-card-link');
    }
    li.append(body);
    ul.append(li);
  });
  block.replaceChildren(ul);
}
