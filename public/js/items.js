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

  function recalc(tr) {
    const num = (sel) => {
      const el = tr.querySelector(sel);
      if (!el || el.value === '') return null;
      const v = Number(el.value);
      return Number.isFinite(v) ? v : null;
    };
    const qty = num('[name="item_qty"]');
    const waste = num('[name="item_waste"]');
    const price = num('[name="item_price"]');
    const buyCell = tr.querySelector('[data-buy]');
    const totalCell = tr.querySelector('[data-total]');
    if (buyCell) {
      buyCell.textContent = qty !== null && waste !== null
        ? (Math.round(qty * (1 + waste / 100) * 100) / 100).toLocaleString('pl-PL')
        : '—';
    }
    if (totalCell) {
      totalCell.textContent = qty !== null && price !== null
        ? (Math.round(qty * price * 100) / 100).toLocaleString('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 })
        : '—';
    }
    const sum = [...tr.closest('tbody').querySelectorAll('tr')].reduce((acc, row) => {
      const q = row.querySelector('[name="item_qty"]');
      const p = row.querySelector('[name="item_price"]');
      if (!q || !p || q.value === '' || p.value === '') return acc;
      return acc + Number(q.value) * Number(p.value);
    }, 0);
    const sumCell = document.querySelector('[data-sum]');
    if (sumCell) {
      sumCell.textContent = sum > 0
        ? sum.toLocaleString('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 })
        : '—';
    }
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
      clone.querySelectorAll('[data-buy],[data-total]').forEach((c) => { c.textContent = '—'; });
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
