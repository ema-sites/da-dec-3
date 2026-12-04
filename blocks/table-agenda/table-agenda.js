/*
 * Table Agenda block
 * Event agenda: each authored row is one agenda item.
 * Cells: [time] | [session title / description / speakers] | ...additional cells
 * Rows with a single cell become full-width rows (e.g. a day or break heading).
 * Option "header" (unknown tokens ignored) treats the first row as column headers.
 */
export default function decorate(block) {
  const hasHeader = block.classList.contains('header');
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const tbody = document.createElement('tbody');
  const rows = [...block.children].filter((row) => row.textContent.trim() || row.querySelector('img, picture'));
  const maxCols = rows.reduce((max, row) => Math.max(max, row.children.length), 1);

  rows.forEach((row, i) => {
    const tr = document.createElement('tr');
    const isHead = hasHeader && i === 0;
    const cells = [...row.children];
    if (!cells.length) return;
    cells.forEach((cell, c) => {
      const td = document.createElement(isHead ? 'th' : 'td');
      if (isHead) td.setAttribute('scope', 'col');
      if (!isHead && c === 0 && cells.length > 1) td.className = 'table-agenda-time';
      else if (!isHead && c === 1) td.className = 'table-agenda-session';
      while (cell.firstChild) td.append(cell.firstChild);
      if (cells.length === 1 && maxCols > 1) {
        td.colSpan = maxCols;
        tr.classList.add('table-agenda-full');
      }
      tr.append(td);
    });
    if (isHead) thead.append(tr);
    else tbody.append(tr);
  });

  if (thead.children.length) table.append(thead);
  table.append(tbody);
  block.replaceChildren(table);
}
