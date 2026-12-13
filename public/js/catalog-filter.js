/**
 * Wyszukiwarka w katalogu kategorii.
 *
 * Branża budowlana to ponad sto rodzajów prac. Zamiast zmuszać do przewijania
 * całej listy, filtrujemy ją na żywo po nazwie kategorii i działu. Wpisanie
 * "pompa", "okna" albo "prad" ma od razu pokazać to, czego klient szuka.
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

  function apply() {
    const q = norm(input.value.trim());
    let visible = 0;

    groups.forEach((group) => {
      const groupName = norm(group.getAttribute('data-cat-group'));
      const groupHit = q && groupName.includes(q);
      let shown = 0;

      group.querySelectorAll('[data-cat-name]').forEach((item) => {
        const hit = !q || groupHit || norm(item.getAttribute('data-cat-name')).includes(q);
        item.hidden = !hit;
        if (hit) shown += 1;
      });

      group.hidden = shown === 0;
      visible += shown;

      // Przy szukaniu rozwijamy dział, żeby trafienie nie zostało schowane.
      if (group.tagName === 'DETAILS') group.open = q ? shown > 0 : group.hasAttribute('data-open-default');
    });

    if (empty) empty.hidden = visible > 0;
    if (counter) {
      counter.textContent = q ? `${visible} pasujących` : '';
      counter.hidden = !q;
    }
  }

  input.addEventListener('input', apply);
  input.addEventListener('search', apply);
  apply();
})();
