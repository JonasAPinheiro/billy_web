import { renderMarkdownLite } from './markdown-lite';

describe('renderMarkdownLite', () => {
  it('escapa HTML antes de converter o markdown', () => {
    const html = renderMarkdownLite('<img src=x onerror="alert(1)"> **ok**');

    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(html).toContain('<strong>ok</strong>');
  });

  it('converte negrito, listas e passos numerados', () => {
    const html = renderMarkdownLite('Siga:\n\n1. Abra **Lançamentos**\n2. Salve\n\n- item a\n- item b');

    expect(html).toBe(
      '<p>Siga:</p>' +
        '<ol><li>Abra <strong>Lançamentos</strong></li><li>Salve</li></ol>' +
        '<ul><li>item a</li><li>item b</li></ul>',
    );
  });

  it('converte tabelas simples', () => {
    const html = renderMarkdownLite('| Conta | Natureza |\n| --- | --- |\n| Caixa | Devedora |');

    expect(html).toContain('<th>Conta</th><th>Natureza</th>');
    expect(html).toContain('<td>Caixa</td><td>Devedora</td>');
  });

  it('mantém quebras de linha dentro do parágrafo', () => {
    expect(renderMarkdownLite('linha 1\nlinha 2')).toBe('<p>linha 1<br>linha 2</p>');
  });
});
