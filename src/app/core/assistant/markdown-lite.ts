/**
 * Renderizador mínimo e seguro para as respostas do assistente.
 *
 * Todo o texto é escapado ANTES de qualquer conversão; depois só geramos um
 * conjunto fechado de tags (p, br, strong, em, code, ul, ol, li, table...).
 * Nenhum HTML vindo da API chega ao DOM.
 */

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** Negrito, itálico e código em uma linha já escapada. */
function inline(text: string): string {
  return text
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1<em>$2</em>');
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const ORDERED = /^\s*\d+[.)]\s+(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const HEADING = /^\s*#{1,6}\s+(.*)$/;

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => inline(cell.trim()));
}

export function renderMarkdownLite(source: string): string {
  const lines = escapeHtml(source.replace(/\r\n?/g, '\n')).split('\n');
  const html: string[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) html.push(`<p>${paragraph.map(inline).join('<br>')}</p>`);
    paragraph = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      flushParagraph();
      i++;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      flushParagraph();
      html.push(`<p><strong>${inline(heading[1])}</strong></p>`);
      i++;
      continue;
    }

    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_DIVIDER.test(lines[i + 1])) {
      flushParagraph();
      const head = cells(line);
      i += 2;
      const body: string[][] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i])) body.push(cells(lines[i++]));
      html.push(
        '<div class="md-table"><table><thead><tr>' +
          head.map((cell) => `<th>${cell}</th>`).join('') +
          '</tr></thead><tbody>' +
          body.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('') +
          '</tbody></table></div>',
      );
      continue;
    }

    const listKind = BULLET.test(line) ? 'ul' : ORDERED.test(line) ? 'ol' : null;
    if (listKind) {
      flushParagraph();
      const pattern = listKind === 'ul' ? BULLET : ORDERED;
      const items: string[] = [];
      while (i < lines.length) {
        const match = pattern.exec(lines[i]);
        if (match) {
          items.push(inline(match[1]));
        } else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) {
          // continuação indentada do item anterior
          items[items.length - 1] += `<br>${inline(lines[i].trim())}`;
        } else {
          break;
        }
        i++;
      }
      html.push(`<${listKind}>${items.map((item) => `<li>${item}</li>`).join('')}</${listKind}>`);
      continue;
    }

    paragraph.push(line);
    i++;
  }

  flushParagraph();
  return html.join('');
}
