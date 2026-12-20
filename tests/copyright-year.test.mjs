import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const read = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

test('only pages with a copyright footer load the shared year script', async () => {
    for (const page of ['index', 'pro-stats', 'whats-new', 'status']) {
        const html = await read(`${page}.html`);
        assert.match(html, /<footer\b[\s\S]*&copy; <span data-copyright-year>2026<\/span> FC Clubs App\.[\s\S]*<\/footer>/);
        assert.match(html, /<script type="module" src="\/src\/copyright-year\.js"><\/script>/);
    }
    for (const page of ['privacy', 'terms']) {
        assert.doesNotMatch(await read(`${page}.html`), /copyright-year/);
    }
});

test('the first year stays fixed on a fresh page or a restored tab', async () => {
    const source = await read('src/copyright-year.js');
    let now = new Date(2026, 11, 31, 23, 59, 59);

    function loadPage() {
        const span = { textContent: '2026' };
        const document = new EventTarget();
        const window = new EventTarget();
        document.querySelector = selector => {
            assert.equal(selector, 'footer [data-copyright-year]');
            return span;
        };
        runInNewContext(source, { document, window, Date: function () { return now; } });
        return { span, document, window };
    }

    const page = loadPage();
    assert.equal(page.span.textContent, '2026');

    now = new Date(2027, 0, 1);
    assert.equal(loadPage().span.textContent, '2026–2027');
    page.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(page.span.textContent, '2026–2027');

    now = new Date(2028, 0, 1);
    page.window.dispatchEvent(new Event('pageshow'));
    assert.equal(page.span.textContent, '2026–2028');
});
