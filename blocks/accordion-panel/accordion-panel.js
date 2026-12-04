/*
 * Accordion Panel
 * Each row is one collapsible item: cell 1 = label (optional icon, bold lead-in + text),
 * cell 2 = body (text, lists, links, images). Options: dark, light, grey, blue.
 */
import { createOptimizedPicture } from '../../scripts/aem.js';

function optimizeImages(root) {
  root.querySelectorAll('picture > img').forEach((img) => {
    const url = new URL(img.src, window.location.href);
    if (url.origin !== window.location.origin || /\.svg$/i.test(url.pathname)) return;
    img.closest('picture').replaceWith(createOptimizedPicture(img.src, img.alt, false, [{ width: '750' }]));
  });
}

export default function decorate(block) {
  const items = [];
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length || (!row.textContent.trim() && !row.querySelector('picture, img'))) {
      row.remove();
      return;
    }

    const [labelCell, ...bodyCells] = cells;
    const summary = document.createElement('summary');
    summary.className = 'accordion-panel-item-label';

    // optional leading icon in label cell
    const icon = labelCell.querySelector('picture, img');
    if (icon) {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'accordion-panel-item-icon';
      iconWrap.append(icon.closest('picture') || icon);
      summary.append(iconWrap);
    }
    const title = document.createElement('span');
    title.className = 'accordion-panel-item-title';
    // flatten single paragraph wrappers so summary stays inline-friendly
    const nodes = labelCell.children.length === 1 && labelCell.firstElementChild.tagName === 'P'
      ? [...labelCell.firstElementChild.childNodes]
      : [...labelCell.childNodes];
    title.append(...nodes);
    summary.append(title);

    const body = document.createElement('div');
    body.className = 'accordion-panel-item-body';
    bodyCells.forEach((cell) => body.append(...cell.childNodes));

    const details = document.createElement('details');
    details.className = 'accordion-panel-item';
    details.append(summary);
    if (body.textContent.trim() || body.querySelector('picture, img, iframe')) {
      details.append(body);
    } else {
      details.classList.add('accordion-panel-item-empty');
    }
    items.push(details);
  });

  block.replaceChildren(...items);
  optimizeImages(block);
}
