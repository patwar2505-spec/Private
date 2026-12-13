/* Dynamiczna rozpiska pozycji w formularzu wyceny. */
(function () {
  function renumber(tbody) {
    [...tbody.querySelectorAll('tr')].forEach((tr, i) => {
      const tbd = tr.querySelector('input[name="item_tbd"]');
      if (tbd) tbd.value = String(i);
      const nr = tr.querySelector('[data-nr]');
      if (nr) nr.textContent = String(i + 1);
    });
  }

  const fmtPln = (v) =>
    v.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 });

  function readNum(el) {
    if (!el || el.value === '') return null;
    const v = Number(String(el.value).replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  }

  /**
   * Kalkulator tylko PODPOWIADA. Wyliczone liczby trafiają do placeholdera pola
   * "Do zakupu" i "Wartość" — jeśli wystawiający wpisał tam własną liczbę,
   * nie ruszamy jej. Jego arytmetyka jest ważniejsza od naszej.
   */
  function recalc(tr) {
    const qty = readNum(tr.querySelector('[name="item_qty"]'));
    const waste = readNum(tr.querySelector('[name="item_waste"]'));
    const price = readNum(tr.querySelector('[name="item_price"]'));

    const buyField = tr.querySelector('[data-buy]');
    if (buyField) {
      const suggested = qty !== null && waste !== null ? Math.round(qty * (1 + waste / 100) * 100) / 100 : null;
      buyField.placeholder = suggested !== null ? String(suggested).replace('.', ',') : '—';
    }
    const totalField = tr.querySelector('[data-total]');
    if (totalField) {
      const suggested = qty !== null && price !== null ? Math.round(qty * price * 100) / 100 : null;
      totalField.placeholder = suggested !== null ? String(suggested).replace('.', ',') : '—';
    }

    // Suma liczy to, co faktycznie pójdzie do bazy: wpisana wartość albo podpowiedź.
    const sum = [...tr.closest('tbody').querySelectorAll('tr')].reduce((acc, row) => {
      const typed = readNum(row.querySelector('[data-total]'));
      if (typed !== null) return acc + typed;
      const q = readNum(row.querySelector('[name="item_qty"]'));
      const p = readNum(row.querySelector('[name="item_price"]'));
      return q !== null && p !== null ? acc + q * p : acc;
    }, 0);
    const sumCell = document.querySelector('[data-sum]');
    if (sumCell) sumCell.textContent = sum > 0 ? fmtPln(sum) : '—';
  }

  document.addEventListener('input', (e) => {
    const tr = e.target.closest && e.target.closest('tr[data-item-row]');
    if (tr) recalc(tr);
  });

  document.addEventListener('click', (e) => {
    const addBtn = e.target.closest && e.target.closest('[data-add-row]');
    if (addBtn) {
      e.preventDefault();
      const tbody = document.querySelector('[data-items]');
      const template = tbody.querySelector('tr[data-item-row]');
      const clone = template.cloneNode(true);
      clone.querySelectorAll('input').forEach((i) => { if (i.type !== 'checkbox') i.value = ''; else i.checked = false; });
      clone.querySelectorAll('[data-buy],[data-total]').forEach((c) => { c.placeholder = '—'; });
      tbody.appendChild(clone);
      renumber(tbody);
      return;
    }
    const delBtn = e.target.closest && e.target.closest('[data-del-row]');
    if (delBtn) {
      e.preventDefault();
      const tbody = document.querySelector('[data-items]');
      const rows = tbody.querySelectorAll('tr[data-item-row]');
      if (rows.length > 1) {
        delBtn.closest('tr').remove();
        renumber(tbody);
      }
    }
  });

  // Pola ceny pokazują się tylko dla zaznaczonych wariantów
  document.addEventListener('change', (e) => {
    if (e.target.name === 'variant') {
      const box = document.querySelector(`[data-variant-box="${e.target.value}"]`);
      if (box) box.style.display = e.target.checked ? 'block' : 'none';
    }
    if (e.target.name && e.target.name.startsWith('range_')) {
      const max = document.querySelector(`[data-max="${e.target.name.replace('range_', '')}"]`);
      if (max) max.style.display = e.target.checked ? 'block' : 'none';
    }
  });
})();
