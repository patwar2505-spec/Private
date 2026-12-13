/**
 * Drobne zachowania interfejsu, wyniesione z atrybutów onclick do osobnego pliku.
 *
 * Dzięki temu strona może mieć politykę CSP bez „unsafe-inline” dla skryptów:
 * przeglądarka wykonuje wyłącznie kod z naszych plików, więc nawet gdyby kiedyś
 * gdzieś wyciekła niezescapowana treść użytkownika, nie uruchomi się jako skrypt.
 */
(function () {
  // Menu na telefonie
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-nav-toggle]');
    if (!t) return;
    const nav = document.getElementById(t.getAttribute('data-nav-toggle'));
    if (nav) nav.classList.toggle('open');
  });

  // Wydruk oferty
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-print]')) window.print();
  });

  // Potwierdzenie przy działaniach, których nie cofnie się jednym kliknięciem
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-confirm]');
    if (!btn) return;
    if (!window.confirm(btn.getAttribute('data-confirm'))) e.preventDefault();
  });

  // Formularze, które służą tylko do filtrowania na miejscu — Enter ma nic nie wysyłać
  document.addEventListener('submit', (e) => {
    if (e.target.matches('[data-no-submit]')) e.preventDefault();
  });
})();
