/* Formularz zlecenia: miernik kompletności, wzór opisu, kalkulator powierzchni, podgląd zasięgu. */
(function () {
  const form = document.querySelector('[data-listing-form]');
  if (!form) return;

  // ---------- Wzór opisu ----------
  const templateEl = document.querySelector('[data-template]');
  const description = document.getElementById('description');
  document.querySelectorAll('[data-template-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!templateEl || !description) return;
      const tpl = templateEl.textContent.trim();
      if (description.value.trim() && !description.value.includes(tpl.slice(0, 20))) {
        description.value = description.value.trim() + '\n\n' + tpl;
      } else {
        description.value = tpl;
      }
      description.focus();
      description.setSelectionRange(0, 0);
      update();
    });
  });

  // ---------- Kalkulator powierzchni robót ----------
  const box = document.querySelector('[data-calc]');
  const byName = (n) => form.querySelector(`[data-f="${n}"]`);
  const num = (el) => {
    if (!el || el.value === '') return null;
    const v = Number(String(el.value).replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  };
  const fmt = (v) => v.toLocaleString('pl-PL', { maximumFractionDigits: 2 });

  function calculate() {
    if (!box) return;
    const lines = [];

    const walls = num(byName('powierzchnia_scian'));
    const openings = num(byName('powierzchnia_otworow'));
    if (walls !== null) {
      const net = openings !== null ? walls - openings : walls;
      if (net > 0) {
        lines.push(
          openings !== null
            ? `Powierzchnia robót: ${fmt(walls)} m² ścian − ${fmt(openings)} m² otworów = <strong>${fmt(net)} m²</strong>`
            : `Powierzchnia robót: <strong>${fmt(walls)} m²</strong>`
        );
        lines.push(`Materiał z 5% zapasu na docinki: <strong>${fmt(Math.round(net * 1.05 * 100) / 100)} m²</strong>`);
      }
    }

    const len = num(byName('dlugosc'));
    const height = num(byName('wysokosc'));
    if (len !== null) {
      lines.push(`Długość: <strong>${fmt(len)} mb</strong>${height !== null ? ` · powierzchnia przęseł ok. <strong>${fmt(len * height)} m²</strong>` : ''}`);
      const spans = Math.ceil(len / 2.5);
      lines.push(`Orientacyjnie ok. <strong>${spans}</strong> przęseł po 2,5 m i <strong>${spans + 1}</strong> słupków`);
    }

    const area = num(byName('powierzchnia'));
    const tiles = num(byName('powierzchnia_plytek'));
    if (area !== null && tiles !== null) {
      lines.push(`Płytki z 10% zapasu (docinki, format): <strong>${fmt(Math.round(tiles * 1.1 * 100) / 100)} m²</strong>`);
    }

    const roof = num(byName('powierzchnia_polaci'));
    if (roof !== null) {
      lines.push(`Pokrycie z 8% zapasu: <strong>${fmt(Math.round(roof * 1.08 * 100) / 100)} m²</strong>`);
    }

    if (lines.length) {
      box.innerHTML = '<strong>Wyliczenia pomocnicze</strong><br>' + lines.join('<br>') +
        '<div class="small muted" style="margin-top:.4rem">Orientacyjnie, do sprawdzenia przez wykonawcę. Nie trafia do ogłoszenia.</div>';
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  // ---------- Podgląd zasięgu ----------
  const citySelect = document.querySelector('[data-city]');
  const reach = document.querySelector('[data-reach]');
  const reachText = document.querySelector('[data-reach-text]');
  const categoryId = form.querySelector('[name="category_id"]').value;

  async function loadReach() {
    if (!citySelect || !reach || !citySelect.value) { if (reach) reach.hidden = true; return; }
    try {
      const r = await fetch(`/klient/zasieg?kategoria=${encodeURIComponent(categoryId)}&miasto=${encodeURIComponent(citySelect.value)}`);
      const data = await r.json();
      if (!data.ready) { reach.hidden = true; return; }
      const odmiana = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
      const base = 'Zlecenie będzie widoczne dla wszystkich zarejestrowanych wykonawców. ';
      reachText.textContent =
        data.contractors === 0 && data.wholesalers === 0
          ? base + `Nikt w okolicy ${data.city} nie ma jeszcze ustawionego pasującego obszaru, więc powiadomienia nie pójdą — zlecenie i tak zobaczą na liście.`
          : base +
            `Powiadomienie o nim dostanie od razu ${data.contractors} ${odmiana(data.contractors, 'wykonawca', 'wykonawców', 'wykonawców')}` +
            ` i ${data.wholesalers} ${odmiana(data.wholesalers, 'hurtownia', 'hurtownie', 'hurtowni')} z okolicy ${data.city}.`;
      reach.hidden = false;
    } catch {
      reach.hidden = true;
    }
  }

  // ---------- Miernik kompletności ----------
  const fill = document.querySelector('[data-meter-fill]');
  const value = document.querySelector('[data-meter-value]');
  const hint = document.querySelector('[data-meter-hint]');

  function update() {
    const title = form.querySelector('[data-score="title"]');
    const desc = form.querySelector('[data-score="description"]');
    const city = form.querySelector('[data-score="city"]');
    const term = form.querySelector('[data-score="term"]');
    const dims = [...form.querySelectorAll('[data-score="dimension"]')];
    const photos = [...form.querySelectorAll('[data-score="photos"]')];
    const measurement = document.getElementById('needs_measurement');

    const filledDims = dims.filter((d) => d.value && String(d.value).trim() !== '').length;
    const hasPhotos = photos.some((p) => p.files && p.files.length > 0);

    const checks = [
      { ok: title && title.value.trim().length >= 5, weight: 15, label: 'tytuł' },
      { ok: desc && desc.value.trim().length >= 80, weight: 25, label: 'dłuższy opis (min. 80 znaków)' },
      { ok: city && city.value !== '', weight: 15, label: 'miejscowość' },
      { ok: hasPhotos, weight: 20, label: 'zdjęcia' },
      {
        ok: dims.length === 0 || filledDims >= Math.min(2, dims.length) || (measurement && measurement.checked),
        weight: 15,
        label: 'wymiary albo zaznaczenie „potrzebuję pomiaru”',
      },
      { ok: term && term.value.trim() !== '', weight: 10, label: 'preferowany termin' },
    ];

    const score = checks.reduce((a, c) => a + (c.ok ? c.weight : 0), 0);
    const missing = checks.filter((c) => !c.ok).map((c) => c.label);

    if (fill) {
      fill.style.width = score + '%';
      fill.className = 'meter-fill ' + (score >= 85 ? 'meter-good' : score >= 55 ? 'meter-mid' : 'meter-low');
    }
    if (value) value.textContent = score + '%';
    if (hint) {
      // Miernik nigdy nie blokuje wystawienia - to wskazowka, nie warunek.
      hint.textContent =
        score >= 85
          ? 'Komplet. Takie ogłoszenie dostanie konkretne wyceny zamiast samych widełek.'
          : 'Wystawisz je już teraz. Dokładniejsze wyceny dostaniesz, gdy dodasz: ' +
            missing.slice(0, 2).join(', ') + '.';
    }

    const descHint = document.querySelector('[data-desc-hint]');
    if (descHint && desc) {
      const n = desc.value.trim().length;
      descHint.textContent =
        n === 0 ? 'Dobry opis to ok. 300 znaków. Wzór obok wypełnisz w minutę.'
        : n < 80 ? `${n} znaków — dopisz jeszcze kilka zdań, wykonawcy nie lubią zgadywać.`
        : `${n} znaków — w sam raz.`;
    }

    calculate();
  }

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  if (citySelect) citySelect.addEventListener('change', loadReach);
  update();
  loadReach();
})();
