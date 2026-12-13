/**
 * Wyszukiwarka w katalogu kategorii.
 *
 * Katalog jest krótki, ale i tak szybciej jest wpisać niż szukać wzrokiem.
 * Filtrujemy listę na żywo po nazwie kategorii, nazwie działu i po słowach,
 * którymi klient naprawdę szuka. Wpisanie "pompa", "okna", "prad" albo
 * "wallbox" ma od razu pokazać to, o co chodzi.
 *
 * Działa wyłącznie na tym, co i tak jest na stronie — bez wyszukiwarki
 * wszystko pozostaje widoczne i klikalne.
 */
(function () {
  const input = document.querySelector('[data-cat-search]');
  if (!input) return;

  const groups = [...document.querySelectorAll('[data-cat-group]')];
  const empty = document.querySelector('[data-cat-empty]');
  const counter = document.querySelector('[data-cat-count]');

  // Polskie znaki sprowadzamy do podstawowych, żeby "prad" znalazł "prąd".
  const norm = (s) =>
    (s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/ł/g, 'l');

  // Liczymy kategorie, nie kafelki: ta sama kategoria bywa i w skrótach, i w dziale.
  const key = (el) => el.getAttribute('href') || el.getAttribute('data-cat-name') || '';

  function plural(n) {
    if (n === 1) return '1 pasująca kategoria';
    const d = n % 10;
    const t = n % 100;
    if (d >= 2 && d <= 4 && (t < 12 || t > 14)) return `${n} pasujące kategorie`;
    return `${n} pasujących kategorii`;
  }

  function apply() {
    const q = norm(input.value.trim());
    const found = new Set();

    groups.forEach((group) => {
      const groupName = norm(group.getAttribute('data-cat-group'));
      const groupHit = q && groupName.includes(q);
      let shown = 0;

      group.querySelectorAll('[data-cat-name]').forEach((item) => {
        const hit = !q || groupHit || norm(item.getAttribute('data-cat-name')).includes(q);
        item.hidden = !hit;
        if (hit) { shown += 1; found.add(key(item)); }
      });

      group.hidden = shown === 0;

      // Przy szukaniu rozwijamy dział, żeby trafienie nie zostało schowane.
      if (group.tagName === 'DETAILS') group.open = q ? shown > 0 : group.hasAttribute('data-open-default');
    });

    if (empty) empty.hidden = found.size > 0;
    if (counter) {
      counter.textContent = q ? plural(found.size) : '';
      counter.hidden = !q;
    }
  }

  input.addEventListener('input', apply);
  input.addEventListener('search', apply);
  apply();
})();
