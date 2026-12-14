'use strict';
/**
 * Test scenariuszy odbioru z punktu 14 specyfikacji.
 * Uruchomienie: node tests/e2e.js  (serwer musi działać na PORT, domyślnie 3000)
 */
const BASE = process.env.BASE || 'http://localhost:3000';

let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail) {
  if (ok) { pass++; results.push(`  OK   ${name}`); }
  else { fail++; results.push(`  BŁĄD ${name}${detail ? ' — ' + detail : ''}`); }
}

function session() {
  const jar = new Map();
  return {
    jar,
    async req(path, { method = 'GET', body, form, redirect = 'manual' } = {}) {
      const headers = {};
      const cookie = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
      if (cookie) headers.cookie = cookie;
      let payload;
      if (form) {
        headers['content-type'] = 'application/x-www-form-urlencoded';
        const sp = new URLSearchParams();
        for (const [k, v] of Object.entries(form)) {
          if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
          else if (v !== undefined && v !== null) sp.append(k, v);
        }
        payload = sp.toString();
      }
      else if (body) payload = body;
      const res = await fetch(BASE + path, { method, headers, body: payload, redirect });
      const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
      for (const c of setCookie) {
        const [pair] = c.split(';');
        const i = pair.indexOf('=');
        const k = pair.slice(0, i).trim();
        const v = pair.slice(i + 1).trim();
        if (v) jar.set(k, v); else jar.delete(k);
      }
      const ct = res.headers.get('content-type') || '';
      const text = ct.includes('text') || ct.includes('json') ? await res.text() : '';
      return { status: res.status, location: res.headers.get('location'), headers: res.headers, text };
    },
  };
}

async function login(email, password = 'demo1234') {
  const s = session();
  const r = await s.req('/logowanie', { method: 'POST', form: { email, password } });
  if (r.status !== 302) throw new Error(`Logowanie ${email} nie powiodło się (status ${r.status})`);
  return s;
}

/**
 * Zbiera identyfikatory z CAŁEJ listy, przechodząc po stronach.
 * Od kiedy listy są stronicowane, porównywanie pierwszych stron dwóch różnych
 * list nic nie mówi — filtr może przesunąć zlecenie na inną stronę.
 */
async function wszystkieStrony(sesja, url, wzor) {
  const ids = new Set();
  for (let strona = 1; strona <= 50; strona++) {
    const r = await sesja.req(url + (url.includes('?') ? '&' : '?') + 'strona=' + strona);
    for (const m of r.text.matchAll(wzor)) ids.add(m[1]);
    const info = r.text.match(/strona (\d+) z (\d+)/);
    if (!info || Number(info[1]) >= Number(info[2])) break;
  }
  return ids;
}

(async () => {
  console.log('\n=== SCENARIUSZE ODBIORU (pkt 14) ===\n');

  // --- Scenariusz 1: klient publikuje zlecenie, drugi klient nie ma dostępu ---
  const klient = await login('klient@platforma.test');
  const klient2 = await login('klient2@platforma.test');

  const catRes = await klient.req('/klient/nowe');
  check('Klient otwiera wybór kategorii', catRes.status === 200);

  // Kategoria "Ocieplenie ścian"
  const formPage = await klient.req('/klient/nowe?kategoria=' + encodeURIComponent(await (async () => {
    const r = await klient.req('/klient/nowe');
    const m = r.text.match(/kategoria=(\d+)">Ocieplenie ścian/);
    return m ? m[1] : '1';
  })()));
  check('Formularz dopasowuje pytania do kategorii', /Powierzchnia ścian/.test(formPage.text), 'brak pola z m² ścian');

  const fieldIds = [...formPage.text.matchAll(/name="field_(\d+)"/g)].map((m) => m[1]);
  const labelOf = (id) => {
    const m = formPage.text.match(new RegExp(`for="field_${id}">([^<]*)`));
    return m ? m[1].trim() : '';
  };
  const byLabel = {};
  fieldIds.forEach((id) => { byLabel[labelOf(id).replace(/\s*\(.*/, '')] = id; });

  const form = {
    category_id: (formPage.text.match(/name="category_id" value="(\d+)"/) || [])[1],
    title: 'Ocieplenie domu jednorodzinnego — Rybnik',
    description: 'Dom parterowy z poddaszem, ściany z pustaka. Proszę o wycenę z rusztowaniem.',
    city: 'Rybnik',
    preferred_term: 'kwiecień–maj',
    address_private: 'ul. Przykładowa 14',
    wants_materials: '1',
    materials_list: 'styropian grafitowy 15 cm, klej, siatka, tynk silikonowy',
    action: 'publish',
  };
  if (byLabel['Powierzchnia ścian']) form[`field_${byLabel['Powierzchnia ścian']}`] = '180';
  if (byLabel['Powierzchnia otworów']) form[`field_${byLabel['Powierzchnia otworów']}`] = '20';
  if (byLabel['Liczba kondygnacji']) form[`field_${byLabel['Liczba kondygnacji']}`] = '2';

  const created = await klient.req('/klient/nowe', { method: 'POST', form });
  check('Klient publikuje zlecenie', created.status === 302 && /\/klient\/zlecenia\/\d+/.test(created.location || ''), `status ${created.status}`);
  const listingId = Number((created.location || '').match(/zlecenia\/(\d+)/)[1]);

  const notifiedInfo = decodeURIComponent((created.location || '').split('ok=')[1] || '');
  check('Zlecenie wystawione, powiadomienia poszły do dopasowanych kont',
    /widoczne dla wykonawców/.test(notifiedInfo) && /dostało [1-9]/.test(notifiedInfo), notifiedInfo);

  const otherClient = await klient2.req(`/klient/zlecenia/${listingId}`);
  check('Drugi klient NIE ma dostępu do cudzego zlecenia', otherClient.status === 403, `status ${otherClient.status}`);

  // --- Scenariusz 2: obszar "Rybnik + 109 km" i powiadomienia ---
  const wykonawca = await login('wykonawca@platforma.test');
  const dash = await wykonawca.req('/wykonawca');
  check('Wykonawca ma obszar Rybnik + 109 km', /Rybnik \+ 109 km/.test(dash.text));
  check('Wykonawca widzi dopasowane zlecenie', dash.text.includes(`/wykonawca/zlecenia/${listingId}`), 'zlecenia nie ma na liście');

  const wNotif = await wykonawca.req('/powiadomienia');
  check('Wykonawca dostał powiadomienie o nowym zleceniu', /Nowe zlecenie w Twoim obszarze/.test(wNotif.text));

  const hurtownia = await login('hurtownia@platforma.test');
  const hNotif = await hurtownia.req('/powiadomienia');
  check('Hurtownia dostała powiadomienie o zapytaniu materiałowym', /Nowe zapytanie materiałowe/.test(hNotif.text));

  const hurtownia2 = await login('hurtownia2@platforma.test');
  const h2View = await hurtownia2.req(`/hurtownia/zapytania/${listingId}`);
  check('Hurtownia spoza obszaru dostaw widzi wystawione zapytanie', h2View.status === 200, `status ${h2View.status}`);

  // Zlecenie jest wystawione na platformie: widzi je każdy zarejestrowany wykonawca,
  // ale w zakładce "dopasowane do mnie" pokazują się tylko te z jego branży i obszaru.
  const dekarz = await login('dekarz@platforma.test');
  const dekarzView = await dekarz.req(`/wykonawca/zlecenia/${listingId}`);
  check('Wykonawca z innej branży widzi wystawione zlecenie', dekarzView.status === 200, `status ${dekarzView.status}`);
  check('Wykonawca nie widzi dokładnego adresu klienta', !/Przykładowa 14/.test(dekarzView.text));
  check('Wykonawca nie widzi danych kontaktowych klienta', !/601100200/.test(dekarzView.text));

  const dekarzMatched = await dekarz.req('/wykonawca');
  check('Zlecenie z innej branży NIE jest w zakładce „dopasowane do mnie”',
    !dekarzMatched.text.includes(`/wykonawca/zlecenia/${listingId}"`), 'zlecenie pokazało się jako dopasowane');
  const dekarzAll = await dekarz.req('/wykonawca?widok=wszystkie');
  check('Zlecenie jest w zakładce „wszystkie zlecenia”',
    dekarzAll.text.includes(`/wykonawca/zlecenia/${listingId}`), 'brak zlecenia na liście wszystkich');
  check('Lista wszystkich oznacza zlecenie spoza branży', /inna branża/.test(dekarzAll.text));

  const anonListing = await session().req(`/wykonawca/zlecenia/${listingId}`);
  check('Niezalogowany NIE zobaczy wystawionego zlecenia',
    anonListing.status === 302 && /logowanie/.test(anonListing.location || ''), `status ${anonListing.status}`);

  // --- Scenariusz 3: katalog, typ profilu, zaproszenie do wyceny ---
  const katalog = await klient.req('/wykonawcy?q=z%C5%82ota');
  check('Klient znajduje wykonawcę do drobnych prac', /Jacek/.test(katalog.text));
  check('Katalog pokazuje typ profilu', /Osoba prywatna/.test(katalog.text));

  const zlotaId = Number((katalog.text.match(/\/wykonawcy\/(\d+)/) || [])[1]);
  const invite = await klient.req('/klient/zaproszenia', {
    method: 'POST',
    form: { contractor_id: String(zlotaId), listing_id: String(listingId), message: 'Proszę o wycenę z rusztowaniem', back: '/klient' },
  });
  check('Klient wysyła zaproszenie do wyceny', invite.status === 302);

  const zlota = await login('zlotarak@platforma.test');
  const zNotif = await zlota.req('/powiadomienia');
  check('Zaproszony wykonawca dostał powiadomienie', /Zaproszenie do wyceny/.test(zNotif.text));
  const zView = await zlota.req(`/wykonawca/zlecenia/${listingId}`);
  check('Zaproszony wykonawca widzi zlecenie mimo innej branży', zView.status === 200, `status ${zView.status}`);

  // --- Scenariusz 4: wycena wykonawcy i równoległa wycena hurtowni ---
  const offerForm = {
    variant: ['labor_materials', 'labor_only'],
    price_min_labor_materials: '32000',
    scope_labor_materials: 'Ocieplenie 160 m² styropianem grafitowym 15 cm z tynkiem silikonowym.',
    price_min_labor_only: '14400',
    scope_labor_only: 'Sama robocizna, materiały kupuje klient.',
    estimate_type: 'orientacyjna',
    term: '3 tygodnie od akceptacji',
    valid_until: '30 dni',
    scope: 'Przygotowanie podłoża, klejenie, kołkowanie, siatka, tynk. Uprzątnięcie terenu.',
    extra_costs: 'Rusztowanie 1 200 zł, wywóz odpadów 300 zł',
    item_group: ['labor', 'material'],
    item_name: ['Ocieplenie ścian — robocizna', 'Styropian grafitowy EPS 70'],
    item_params: ['metoda lekka mokra', 'grubość 15 cm'],
    item_qty: ['160', '160'],
    item_unit: ['m²', 'm²'],
    item_waste: ['', '5'],
    item_price: ['90', '48'],
    item_assumptions: ['180 m² ścian minus 20 m² otworów', 'zapas 5% na docinki'],
    item_tbd: [],
  };
  const offerRes = await wykonawca.req(`/wykonawca/zlecenia/${listingId}/wycena`, { method: 'POST', form: offerForm });
  check('Wykonawca składa szczegółową wycenę', offerRes.status === 302 && /\/wykonawca\/oferty\/\d+/.test(offerRes.location || ''), `status ${offerRes.status}`);
  const workOfferId = Number((offerRes.location || '').match(/oferty\/(\d+)/)[1]);

  const offerView = await wykonawca.req(`/wykonawca/oferty/${workOfferId}`);
  check('Rozpiska liczy ilość do zakupu z zapasem (168 m²)', /168/.test(offerView.text), 'brak wyliczenia 160 + 5%');
  check('Rozpiska liczy wartość robocizny (14 400 zł)', /14\s?400/.test(offerView.text.replace(/&nbsp;/g, ' ')), 'brak 14 400 zł');

  const matForm = {
    item_name: ['Styropian grafitowy EPS 70 15 cm', 'Klej do styropianu', 'Siatka z włókna szklanego'],
    item_params: ['paczka 2,5 m²', 'worek 25 kg', 'rolka 50 m²'],
    item_qty: ['168', '35', '180'],
    item_unit: ['m²', 'szt.', 'm²'],
    item_price: ['46', '38', '4.5'],
    item_availability: ['z magazynu', 'z magazynu', '3 dni'],
    item_substitute: ['EPS 80 w tej samej cenie', '', ''],
    delivery_cost: '350',
    delivery_term: '3 dni robocze',
    estimate_type: 'orientacyjna',
    valid_until: '14 dni',
    availability: 'Komplet poza siatką z magazynu',
    scope: 'Materiały z dostawą pod wskazany adres, rozładunek po stronie klienta.',
  };
  const matRes = await hurtownia.req(`/hurtownia/zapytania/${listingId}/wycena`, { method: 'POST', form: matForm });
  check('Hurtownia równolegle składa wycenę materiałów', matRes.status === 302, `status ${matRes.status}`);
  const matOfferId = Number((matRes.location || '').match(/oferty\/(\d+)/)[1]);

  // Druga oferta prac — od osoby prywatnej, do porównania
  const zlotaOffer = await zlota.req(`/wykonawca/zlecenia/${listingId}/wycena`, {
    method: 'POST',
    form: {
      variant: 'labor_only', price_min_labor_only: '18000', estimate_type: 'orientacyjna',
      term: '2 tygodnie', valid_until: '14 dni', scope: 'Sama robocizna.',
      item_name: ['Robocizna'], item_qty: ['160'], item_unit: ['m²'], item_price: ['112'], item_group: ['labor'],
    },
  });
  check('Druga oferta prac przyjęta', zlotaOffer.status === 302, `status ${zlotaOffer.status}`);
  const zlotaOfferId = Number((zlotaOffer.location || '').match(/oferty\/(\d+)/)[1]);

  // --- Izolacja ofert: każdy oferent widzi tylko swoją wycenę ---
  const crossView = await hurtownia.req(`/hurtownia/oferty/${workOfferId}`);
  check('Hurtownia NIE ma dostępu do oferty wykonawcy', crossView.status === 403, `status ${crossView.status}`);
  const crossView2 = await wykonawca.req(`/wykonawca/oferty/${matOfferId}`);
  check('Wykonawca NIE ma dostępu do oferty hurtowni', crossView2.status === 403, `status ${crossView2.status}`);
  const crossView3 = await klient2.req(`/klient/oferty/${workOfferId}`);
  check('Drugi klient NIE ma dostępu do cudzej oferty', crossView3.status === 403, `status ${crossView3.status}`);

  // --- Anonimowość oferenta przed akceptacją ---
  const compare = await klient.req(`/klient/zlecenia/${listingId}/porownanie?rodzaj=work`);
  check('Porównanie ofert działa', compare.status === 200);
  check('Dane oferenta ukryte do akceptacji', !/ZIELBUD/.test(compare.text), 'nazwa firmy widoczna przed akceptacją');
  check('Porównanie oznacza najtańszą ofertę w wariancie', /najtańsza/i.test(compare.text));
  check('Porównanie pokazuje różnicę procentową', /\+\d+%/.test(compare.text));

  // --- Scenariusz 5: akceptacja, kontakt, historia, odrzucenie z powodem ---
  const accept = await klient.req(`/klient/oferty/${workOfferId}/akceptuj`, { method: 'POST', form: {} });
  check('Klient akceptuje ofertę wykonawcy', accept.status === 302, `status ${accept.status}`);

  const afterAccept = await klient.req(`/klient/oferty/${workOfferId}`);
  check('Po akceptacji klient widzi nazwę firmy', /ZIELBUD/.test(afterAccept.text));
  check('Po akceptacji klient widzi telefon oferenta', /602200300/.test(afterAccept.text), 'brak telefonu');

  const contractorSide = await wykonawca.req(`/wykonawca/oferty/${workOfferId}`);
  check('Wykonawca widzi dane kontaktowe klienta po akceptacji', /601100200/.test(contractorSide.text), 'brak telefonu klienta');
  check('Wykonawca widzi adres prac po akceptacji', /Przykładowa 14/.test(contractorSide.text));

  const wNotif2 = await wykonawca.req('/powiadomienia');
  check('Wykonawca dostał powiadomienie o wyborze', /Twoja oferta została wybrana/.test(wNotif2.text));

  const history = await klient.req('/klient/historia');
  check('Zaakceptowana wycena jest w historii z numerem', /W\/\d{4}\/\d{4}/.test(history.text));

  const rejectAll = await klient.req(`/klient/zlecenia/${listingId}/odrzuc-pozostale`, {
    method: 'POST', form: { kind: 'work', reason: 'Wybrałem inną ofertę' },
  });
  check('Klient odrzuca pozostałe oferty jednym działaniem', rejectAll.status === 302);
  const zNotif2 = await zlota.req('/powiadomienia');
  check('Odrzucony oferent dostaje decyzję i powód', /Wybrałem inną ofertę/.test(zNotif2.text));
  const zOfferView = await zlota.req(`/wykonawca/oferty/${zlotaOfferId}`);
  check('Odrzucony oferent widzi powód przy swojej ofercie', /Wybrałem inną ofertę/.test(zOfferView.text));

  // --- Scenariusz 6: osobna akceptacja hurtowni i opinie ---
  const acceptMat = await klient.req(`/klient/oferty/${matOfferId}/akceptuj`, { method: 'POST', form: {} });
  check('Klient osobno akceptuje ofertę hurtowni', acceptMat.status === 302, `status ${acceptMat.status}`);
  const matAfter = await klient.req(`/klient/oferty/${matOfferId}`);
  check('Po akceptacji widoczne dane hurtowni', /BUDMAX/.test(matAfter.text));

  const rev1 = await klient.req(`/klient/oferty/${workOfferId}/opinia`, { method: 'POST', form: { rating: '5', comment: 'Solidnie i w terminie.' } });
  check('Opinia do zaakceptowanej oferty wykonawcy', rev1.status === 302, `status ${rev1.status}`);
  const rev2 = await klient.req(`/klient/oferty/${matOfferId}/opinia`, { method: 'POST', form: { rating: '4', comment: 'Dostawa zgodnie z ustaleniami.' } });
  check('Opinia do zaakceptowanej oferty hurtowni', rev2.status === 302, `status ${rev2.status}`);
  const rev3 = await klient.req(`/klient/oferty/${workOfferId}/opinia`, { method: 'POST', form: { rating: '1', comment: 'druga opinia' } });
  check('Druga opinia do tej samej oferty jest blokowana', rev3.status === 403, `status ${rev3.status}`);
  const revOther = await klient2.req(`/klient/oferty/${matOfferId}/opinia`, { method: 'POST', form: { rating: '1' } });
  check('Opinia od obcego klienta jest blokowana', revOther.status === 403, `status ${revOther.status}`);

  const profilePage = await klient.req(`/wykonawcy/${(await klient.req('/wykonawcy?q=ZIELBUD')).text.match(/\/wykonawcy\/(\d+)/)[1]}`);
  check('Średnia ocen widoczna na profilu wykonawcy', /★ 5/.test(profilePage.text));

  // --- Scenariusz 7: bezpośredni link do chronionego zasobu ---
  const anon = session();
  const anonOffer = await anon.req(`/klient/oferty/${workOfferId}`);
  check('Niezalogowany nie wchodzi na cudzą ofertę', anonOffer.status === 302 && /logowanie/.test(anonOffer.location || ''), `status ${anonOffer.status}`);

  // Zlecenie ze zdjeciem - do testu chronionych plikow
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  );
  const fd = new FormData();
  fd.append('category_id', form.category_id);
  fd.append('title', 'Ocieplenie garażu — zdjęcia');
  fd.append('city', 'Rybnik');
  fd.append('action', 'publish');
  fd.append('photos', new Blob([png], { type: 'image/png' }), 'sciana.png');
  const withPhoto = await klient.req('/klient/nowe', { method: 'POST', body: fd });
  check('Klient publikuje zlecenie ze zdjęciem', withPhoto.status === 302, `status ${withPhoto.status}`);
  const photoListingId = Number((withPhoto.location || '').match(/zlecenia\/(\d+)/)[1]);

  const photoRow = await klient.req(`/klient/zlecenia/${photoListingId}`);
  const photoId = (photoRow.text.match(/\/zdjecie\/(\d+)/) || [])[1];
  if (photoId) {
    const p1 = await klient2.req(`/zdjecie/${photoId}`);
    check('Bezpośredni link do chronionego zdjęcia respektuje uprawnienia', p1.status === 403, `status ${p1.status}`);
    const p2 = await klient.req(`/zdjecie/${photoId}`);
    check('Właściciel zlecenia otwiera własne zdjęcie', p2.status === 200, `status ${p2.status}`);
    const p3 = await wykonawca.req(`/zdjecie/${photoId}`);
    check('Wykonawca z pasującego obszaru otwiera zdjęcie zlecenia', p3.status === 200, `status ${p3.status}`);
    const p4 = await dekarz.req(`/zdjecie/${photoId}`);
    check('Każdy zarejestrowany wykonawca otwiera zdjęcie wystawionego zlecenia', p4.status === 200, `status ${p4.status}`);
    const p6 = await klient2.req(`/zdjecie/${photoId}`);
    check('Obcy klient nadal NIE otwiera zdjęcia', p6.status === 403, `status ${p6.status}`);
    const p5 = await session().req(`/zdjecie/${photoId}`);
    check('Niezalogowany NIE otwiera chronionego zdjęcia', p5.status === 403, `status ${p5.status}`);
  } else {
    results.push('  —    Test zdjęć pominięty (ogłoszenie bez zdjęć)');
  }

  // --- Podpowiedzi przy wystawianiu zlecenia ---
  const tipsPage = await klient.req('/klient/nowe?kategoria=' + form.category_id);
  check('Formularz pokazuje sekcję „Zmierz i podaj”', /Zmierz i podaj/.test(tipsPage.text));
  check('Formularz pokazuje pytania wykonawców', /Wykonawcy zapytają o to/.test(tipsPage.text));
  check('Formularz pokazuje ostrzeżenia o ofertach', /Na co uważać przy ofertach/.test(tipsPage.text));
  check('Formularz pokazuje wzór opisu', /Wzór opisu/.test(tipsPage.text));
  check('Podpowiedź jest konkretna dla ocieplenia', /rusztowanie/i.test(tipsPage.text));
  check('Miernik kompletności jest na stronie', /Kompletność ogłoszenia/.test(tipsPage.text));

  // Podkategoria bez własnych podpowiedzi dziedziczy po kategorii nadrzędnej
  const catsPage = await klient.req('/klient/nowe');
  const stropyId = (catsPage.text.match(/kategoria=(\d+)">Stropy/) || [])[1];
  if (stropyId) {
    const inherited = await klient.req('/klient/nowe?kategoria=' + stropyId);
    check('Podkategoria dziedziczy podpowiedzi po kategorii nadrzędnej',
      /Podpowiedzi ogólne dla kategorii/.test(inherited.text) && /Zmierz i podaj/.test(inherited.text));
  }

  // --- Podgląd zasięgu przed publikacją ---
  const reach = await klient.req(`/klient/zasieg?kategoria=${form.category_id}&miasto=Rybnik`);
  let reachData = {};
  try { reachData = JSON.parse(reach.text); } catch {}
  check('Podgląd zasięgu liczy wykonawców i hurtownie',
    reachData.ready === true && reachData.contractors >= 1 && reachData.wholesalers >= 1,
    JSON.stringify(reachData));
  const reachFar = await klient.req(`/klient/zasieg?kategoria=${form.category_id}&miasto=Gda%C5%84sk`);
  let farData = {};
  try { farData = JSON.parse(reachFar.text); } catch {}
  check('Zasięg nie łapie wykonawców z drugiego końca Polski', farData.contractors === 0, JSON.stringify(farData));
  const reachAsContractor = await wykonawca.req(`/klient/zasieg?kategoria=${form.category_id}&miasto=Rybnik`);
  check('Wykonawca nie ma dostępu do podglądu zasięgu klienta', reachAsContractor.status === 403, `status ${reachAsContractor.status}`);

  // --- Administrator zarządza podpowiedziami ---
  const admin = await login('admin@platforma.test');
  const tipsAdmin = await admin.req('/admin/podpowiedzi?kategoria=' + form.category_id);
  check('Administrator otwiera panel podpowiedzi', tipsAdmin.status === 200, `status ${tipsAdmin.status}`);
  const addTip = await admin.req('/admin/podpowiedzi', {
    method: 'POST',
    form: { category_id: form.category_id, tip_type: 'measure', text: 'Testowa podpowiedź z panelu administratora' },
  });
  check('Administrator dodaje podpowiedź', addTip.status === 302, `status ${addTip.status}`);
  const afterTip = await klient.req('/klient/nowe?kategoria=' + form.category_id);
  check('Nowa podpowiedź widoczna u klienta', /Testowa podpowiedź z panelu administratora/.test(afterTip.text));
  const tipAsClient = await klient.req('/admin/podpowiedzi');
  check('Klient nie ma dostępu do panelu podpowiedzi', tipAsClient.status === 403, `status ${tipAsClient.status}`);

  // Sprzątamy po sobie, żeby kolejne uruchomienia nie zaśmiecały bazy demonstracyjnej.
  let removed = { status: 0 };
  for (let guard = 0; guard < 10; guard += 1) {
    const panel = await admin.req('/admin/podpowiedzi?kategoria=' + form.category_id);
    const at = panel.text.indexOf('Testowa podpowiedź z panelu administratora');
    if (at === -1) break;
    const id = (panel.text.slice(at).match(/\/admin\/podpowiedzi\/(\d+)\/usun/) || [])[1];
    if (!id) break;
    removed = await admin.req(`/admin/podpowiedzi/${id}/usun`, { method: 'POST', form: {} });
  }
  check('Administrator usuwa podpowiedź', removed.status === 302, `status ${removed.status}`);
  const afterRemove = await klient.req('/klient/nowe?kategoria=' + form.category_id);
  check('Usunięta podpowiedź znika klientowi',
    !/Testowa podpowiedź z panelu administratora/.test(afterRemove.text));

  // Role: klient nie wchodzi do panelu wykonawcy i odwrotnie
  const roleCheck1 = await klient.req('/wykonawca');
  check('Klient nie ma dostępu do panelu wykonawcy', roleCheck1.status === 403, `status ${roleCheck1.status}`);
  const roleCheck2 = await wykonawca.req('/klient');
  check('Wykonawca nie ma dostępu do panelu klienta', roleCheck2.status === 403, `status ${roleCheck2.status}`);
  const roleCheck3 = await wykonawca.req('/admin');
  check('Wykonawca nie ma dostępu do panelu administratora', roleCheck3.status === 403, `status ${roleCheck3.status}`);

  // --- Nic nie blokuje wysłania: podpowiedzi są tylko pomocą ---
  // Zlecenie bez tytułu, bez opisu, bez miejscowości i bez wymiarów musi wyjść.
  const bare = await klient.req('/klient/nowe', {
    method: 'POST',
    form: { category_id: form.category_id, action: 'publish', wants_materials: '1' },
  });
  check('Puste zlecenie też się wystawia (bez tytułu i miejscowości)',
    bare.status === 302 && /\/klient\/zlecenia\/\d+/.test(bare.location || ''), `status ${bare.status}`);
  const bareId = Number((bare.location || '').match(/zlecenia\/(\d+)/)[1]);
  check('Braki wracają w adresie jako podpowiedź', /tip=/.test(bare.location || ''), bare.location);
  const bareView = await klient.req(`/klient/zlecenia/${bareId}`);
  const bareH1 = (bareView.text.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '';
  check('Pustemu zleceniu nadajemy tytuł automatycznie',
    bareView.status === 200 && bareH1.trim().length > 3, `h1: "${bareH1.trim()}"`);
  const tipShown = await klient.req(`/klient/zlecenia/${bareId}?tip=test`);
  check('Braki pokazujemy jako podpowiedź, nie jako błąd',
    /alert-tip/.test(tipShown.text) && !/alert-err/.test(tipShown.text));
  check('Brak miejscowości jest opisany, a nie pusty', /miejscowość nieokreślona/.test(bareView.text));

  // Wycena bez wariantu, bez ceny i bez rozpiski musi wyjść.
  const bareQuote = await wykonawca.req(`/wykonawca/zlecenia/${bareId}/wycena`, {
    method: 'POST',
    form: { estimate_type: 'orientacyjna', term: 'po oględzinach' },
  });
  check('Wycena bez ceny i bez rozpiski też wychodzi',
    bareQuote.status === 302 && /\/wykonawca\/oferty\/\d+/.test(bareQuote.location || ''), `status ${bareQuote.status}`);
  const bareOfferId = Number((bareQuote.location || '').match(/oferty\/(\d+)/)[1]);
  const bareOfferView = await klient.req(`/klient/oferty/${bareOfferId}`);
  check('Klient widzi „cena do ustalenia” zamiast pustki',
    bareOfferView.status === 200 && /Cena do ustalenia/.test(bareOfferView.text), `status ${bareOfferView.status}`);

  // Własna arytmetyka wykonawcy wygrywa z naszym wzorem.
  const ownMath = await dekarz.req(`/wykonawca/zlecenia/${bareId}/wycena`, {
    method: 'POST',
    form: {
      estimate_type: 'orientacyjna',
      variant: ['labor_only'],
      price_min_labor_only: '15000',
      item_name: ['Robocizna ryczałtem'],
      item_qty: ['160'],
      item_unit: ['m²'],
      item_price: ['90'],
      item_total: ['15000'],   // 160 × 90 = 14 400, ale wykonawca liczy ryczałtem
      item_waste: ['5'],
      item_buy: ['170'],       // 160 + 5% = 168, ale wykonawca kupuje pełne paczki
    },
  });
  check('Wycena z własnymi liczbami wychodzi', ownMath.status === 302, `status ${ownMath.status}`);
  const ownMathId = Number((ownMath.location || '').match(/oferty\/(\d+)/)[1]);
  const ownMathView = await klient.req(`/klient/oferty/${ownMathId}`);
  check('Wpisana wartość 15 000 zł nie została poprawiona na 14 400 zł',
    /15\s*000/.test(ownMathView.text) && !/14\s*400/.test(ownMathView.text));
  check('Wpisana ilość do zakupu 170 wygrywa z wyliczonym 168',
    /\b170\b/.test(ownMathView.text) && !/\b168\b/.test(ownMathView.text));

  // Hurtownia: sama cena łączna, bez rozpisywania pozycji.
  const bareMaterial = await hurtownia.req(`/hurtownia/zapytania/${bareId}/wycena`, {
    method: 'POST',
    form: { estimate_type: 'orientacyjna', total_price: '9800', delivery_cost: '350' },
  });
  check('Hurtownia wycenia komplet bez rozpisywania pozycji',
    bareMaterial.status === 302, `status ${bareMaterial.status}`);
  const bareMaterialId = Number((bareMaterial.location || '').match(/oferty\/(\d+)/)[1]);
  const bareMaterialView = await klient.req(`/klient/oferty/${bareMaterialId}`);
  check('Cena łączna hurtowni trafia do oferty bez pozycji',
    /10\s*150/.test(bareMaterialView.text), 'brak 9 800 + 350 zł');

  // --- Katalog obejmuje całą budowlankę, z instalacjami na czele ---
  const catalog = await klient.req('/klient/nowe');
  const departments = [
    'Budowa od podstaw', 'Dachy', 'Elewacje i ocieplenia', 'Remonty i wykończenia',
    'Instalacje i przyłącza', 'Prace wokół domu', 'Drobne prace',
  ];
  const missingDept = departments.filter((d) => !catalog.text.includes(d));
  check('Katalog pokrywa całą budowlankę — 7 działów', !missingDept.length, missingDept.join(', '));

  // Instalacje to osobne fachy, ale bez dzielenia włosa na czworo.
  const trades = ['Elektryka', 'Wod-kan i hydraulika', 'Ogrzewanie, kotły i podłogówka',
    'Pompy ciepła', 'Fotowoltaika', 'Instalacja gazowa', 'Wentylacja i klimatyzacja',
    'Teletechnika', 'Przyłącza, szamba i studnie', 'Awarie i usuwanie usterek'];
  const missingTrade = trades.filter((t) => !catalog.text.includes(t));
  check('Instalacje mają własne kategorie, nie jeden worek', !missingTrade.length, missingTrade.join(', '));

  // Katalog ma być krótki: nietypowa robota wchodzi w najbliższy dział, nie we własną kategorię.
  const catCount = new Set([...catalog.text.matchAll(/kategoria=(\d+)"/g)].map((m) => m[1])).size;
  check('Katalog jest krótki, bez bałaganu', catCount > 0 && catCount <= 60, `kategorii na stronie: ${catCount}`);

  check('Katalog ma wyszukiwarkę kategorii',
    /data-cat-search/.test(catalog.text) && /\/static\/js\/catalog-filter\.js/.test(catalog.text));
  const filterJs = await klient.req('/static/js/catalog-filter.js');
  check('Skrypt wyszukiwarki faktycznie się ładuje', filterJs.status === 200, `status ${filterJs.status}`);
  check('Katalog podpowiada najczęstsze prace na skróty', /Najczęściej wybierane/.test(catalog.text));
  // Klient szuka słowami z życia, nie nazwami z katalogu.
  const synonyms = ['hydraulik', 'kafelki', 'czyste powietrze', 'złota rączka', 'przecieka', 'wallbox'];
  const missingSyn = synonyms.filter((w) => !catalog.text.toLowerCase().includes(w));
  check('Kategorie mają słowa, którymi klient naprawdę szuka', !missingSyn.length, missingSyn.join(', '));

  // Nowe kategorie nie są puste: mają własne pytania i podpowiedzi.
  const pvId = (catalog.text.match(/kategoria=(\d+)">Fotowoltaika/) || [])[1];
  const pvForm = await klient.req('/klient/nowe?kategoria=' + pvId);
  check('Fotowoltaika pyta o zużycie prądu i moc',
    /Roczne zużycie prądu/.test(pvForm.text) && /Planowana moc instalacji/.test(pvForm.text));
  check('Fotowoltaika ma własne podpowiedzi o falowniku i kWp',
    /falownik/i.test(pvForm.text) && /kWp/.test(pvForm.text));

  const hpId = (catalog.text.match(/kategoria=(\d+)">Pompy ciepła/) || [])[1];
  const hpForm = await klient.req('/klient/nowe?kategoria=' + hpId);
  check('Pompa ciepła pyta o obecne źródło ciepła i rodzaj grzejników',
    /Co jest teraz/.test(hpForm.text) && /Rodzaj grzejników/.test(hpForm.text));

  // Podkategoria bez własnych podpowiedzi dziedziczy je po dziale instalacyjnym.
  const przylId = (catalog.text.match(/kategoria=(\d+)">Przyłącza, szamba i studnie/) || [])[1];
  const przylForm = await klient.req('/klient/nowe?kategoria=' + przylId);
  check('Podkategoria bez własnych podpowiedzi dziedziczy je po dziale',
    /Zmierz i podaj/.test(przylForm.text) && /protok/i.test(przylForm.text), `status ${przylForm.status}`);

  // --- Szablony wycen: zapisana rozpiska jako podpowiedź przy kolejnej wycenie ---
  const myOffers = await wykonawca.req('/wykonawca/oferty');
  const offerIds = [...new Set([...myOffers.text.matchAll(/\/wykonawca\/oferty\/(\d+)/g)].map((m) => m[1]))];
  // Propozycja szablonu pojawia się przy wycenie z rozpiską — takiej szukamy.
  let someOfferId = offerIds[0];
  let offerPage = await wykonawca.req(`/wykonawca/oferty/${someOfferId}`);
  for (const id of offerIds) {
    const page = await wykonawca.req(`/wykonawca/oferty/${id}`);
    if (/Zapisz tę wycenę jako szablon/.test(page.text)) { someOfferId = id; offerPage = page; break; }
  }
  check('Wykonawca dostaje propozycję zapisania wyceny jako szablon',
    /Zapisz tę wycenę jako szablon/.test(offerPage.text));
  check('Propozycja jest opisana jako podpowiedź, nie obowiązek',
    /tylko podpowiedź/.test(offerPage.text));

  const savedTpl = await wykonawca.req(`/wykonawca/oferty/${someOfferId}/szablon`, {
    method: 'POST', form: { name: 'Mój wzór ocieplenia' },
  });
  check('Zapis szablonu działa', savedTpl.status === 302, `status ${savedTpl.status}`);
  const tplList = await wykonawca.req('/wykonawca/szablony');
  check('Szablon jest na liście wykonawcy', /Mój wzór ocieplenia/.test(tplList.text));
  const tplId = (savedTpl.location || '').match(/#szablon-(\d+)/)[1];

  // Wstawienie szablonu wypełnia formularz, ale niczego nie wymusza.
  const freeListing = await wykonawca.req('/wykonawca?widok=wszystkie');
  const targetId = [...freeListing.text.matchAll(/\/wykonawca\/zlecenia\/(\d+)\/wycena/g)].map((m) => m[1])[0];
  const prefilled = await wykonawca.req(`/wykonawca/zlecenia/${targetId}/wycena?szablon=${tplId}`);
  check('Szablon wypełnia formularz wyceny',
    /Wstawiono szablon/.test(prefilled.text) && /name="item_name" value="[^"]+"/.test(prefilled.text),
    `status ${prefilled.status}`);
  check('Wstawiony szablon można zignorować',
    /Zacznij od pustego formularza/.test(prefilled.text));

  // Wycena z szablonu wychodzi nawet po skasowaniu wszystkich liczb.
  const fromTemplate = await wykonawca.req(`/wykonawca/zlecenia/${targetId}/wycena`, {
    method: 'POST',
    form: { estimate_type: 'orientacyjna', item_name: ['Co innego niż w szablonie'], item_total: ['4321'] },
  });
  check('Wycena wysłana po zmianie szablonu wychodzi bez przeszkód',
    fromTemplate.status === 302, `status ${fromTemplate.status}`);

  // Cudzy szablon nie istnieje dla innego wykonawcy.
  const foreignTpl = await dekarz.req(`/wykonawca/zlecenia/${targetId}/wycena?szablon=${tplId}`);
  check('Wykonawca nie wstawi cudzego szablonu',
    foreignTpl.status === 200 && !/Wstawiono szablon/.test(foreignTpl.text), `status ${foreignTpl.status}`);
  const foreignList = await dekarz.req('/wykonawca/szablony');
  check('Cudzy szablon nie jest widoczny na liście', !/Mój wzór ocieplenia/.test(foreignList.text));

  const removedTpl = await wykonawca.req(`/wykonawca/szablony/${tplId}/usun`, { method: 'POST', form: {} });
  check('Szablon da się usunąć', removedTpl.status === 302, `status ${removedTpl.status}`);
  const afterTplRemove = await wykonawca.req('/wykonawca/szablony');
  check('Usunięty szablon znika z listy', !/Mój wzór ocieplenia/.test(afterTplRemove.text));

  // --- Tablica zleceń działa jak giełda: wyszukiwarka po treści ---
  const found = await wykonawca.req('/wykonawca?widok=wszystkie&szukaj=' + encodeURIComponent('ocieplenie'));
  check('Wyszukiwarka znajduje zlecenia po treści',
    found.status === 200 && /wykonawca\/zlecenia\//.test(found.text), `status ${found.status}`);
  const notFound = await wykonawca.req('/wykonawca?widok=wszystkie&szukaj=' + encodeURIComponent('kajakarstwo'));
  check('Wyszukiwarka bez trafień tłumaczy, czego brakuje',
    /Nic nie pasuje do/.test(notFound.text));

  // --- Język: liczebniki odmienione, zero wycen powiedziane po ludzku ---
  const pl = require('../src/lib/plural');
  check('Odmiana liczebników: 1 zdjęcie, 2 zdjęcia, 5 zdjęć',
    pl.photos(1) === '1 zdjęcie' && pl.photos(2) === '2 zdjęcia' && pl.photos(5) === '5 zdjęć');
  check('Odmiana łapie wyjątek 12–14 i setki',
    pl.photos(12) === '12 zdjęć' && pl.photos(22) === '22 zdjęcia' && pl.photos(112) === '112 zdjęć');
  check('Odmiana wycen: 1 wycena, 3 wyceny, 7 wycen',
    pl.offers(1) === '1 wycena' && pl.offers(3) === '3 wyceny' && pl.offers(7) === '7 wycen');

  const boardWyk = await wykonawca.req('/wykonawca?widok=wszystkie');
  check('Nigdzie nie ma „1 zdjęć” na tablicy wykonawcy', !/1 zdjęć/.test(boardWyk.text));
  check('Zlecenie w tej samej miejscowości opisujemy „na miejscu”, nie „0 km”',
    !/0 km/.test(boardWyk.text), 'ktoś pokazuje 0 km');

  const panelKl = await klient.req('/klient');
  check('Nigdzie nie ma „1 zdjęć” w panelu klienta', !/1 zdjęć/.test(panelKl.text));
  check('Zlecenie bez wycen mówi, że czeka, zamiast pokazywać zero',
    /Czeka na wyceny/.test(panelKl.text) && !/Wyceny prac: 0/.test(panelKl.text));

  // --- Filtr „ukryj to, co już wyceniłem” ---
  const LINK_ZLECENIA = /\/wykonawca\/zlecenia\/(\d+)"/g;
  const wszystkie = await wykonawca.req('/wykonawca?widok=wszystkie');
  const tylkoNowe = await wykonawca.req('/wykonawca?widok=wszystkie&nowe=1');
  // Porównujemy pełne listy, nie pierwsze strony.
  const idsWszystkie = await wszystkieStrony(wykonawca, '/wykonawca?widok=wszystkie', LINK_ZLECENIA);
  const idsNowe = await wszystkieStrony(wykonawca, '/wykonawca?widok=wszystkie&nowe=1', LINK_ZLECENIA);
  check('Filtr „ukryj wycenione” jest na tablicy', /nowe=1/.test(wszystkie.text));
  check('Filtr odsiewa zlecenia z moją wyceną',
    idsNowe.size < idsWszystkie.size && [...idsNowe].every((i) => idsWszystkie.has(i)),
    `wszystkie ${idsWszystkie.size}, po filtrze ${idsNowe.size}`);
  let wycenioneNaStronach = false;
  for (let strona = 1; strona <= 50; strona++) {
    const r = await wykonawca.req(`/wykonawca?widok=wszystkie&nowe=1&strona=${strona}`);
    if (/Już wyceniłeś/.test(r.text)) wycenioneNaStronach = true;
    const info = r.text.match(/strona (\d+) z (\d+)/);
    if (!info || Number(info[1]) >= Number(info[2])) break;
  }
  check('Po filtrze nie zostaje ani jedno „Już wyceniłeś” — na żadnej stronie', !wycenioneNaStronach);
  check('Filtr nie gubi się przy wyszukiwaniu',
    /name="nowe" value="1"/.test(tylkoNowe.text), 'brak ukrytego pola w wyszukiwarce');

  // --- Wycofanie wyceny (status „withdrawn” wreszcie osiągalny) ---
  // Wykonawca składa świeżą wycenę do wolnego zlecenia, po czym ją wycofuje.
  // Świeże zlecenie, żeby wycofanie nie zależało od tego, co zostało po innych testach.
  const freshRes = await klient.req('/klient/nowe', {
    method: 'POST',
    form: { category_id: form.category_id, title: 'Zlecenie do wycofania wyceny', city: 'Rybnik',
            description: 'Zlecenie testowe na potrzeby wycofania wyceny.', action: 'publish' },
  });
  const wolneId = freshRes.status === 302 ? Number((freshRes.location || '').match(/zlecenia\/(\d+)/)[1]) : null;
  if (wolneId) {
    const made = await wykonawca.req(`/wykonawca/zlecenia/${wolneId}/wycena`, {
      method: 'POST',
      form: { variant: 'labor_only', price_min_labor_only: '5000', term: '2 tygodnie' },
    });
    const newOfferId = Number((made.location || '').match(/oferty\/(\d+)/)[1]);
    const before = await wykonawca.req(`/wykonawca/oferty/${newOfferId}`);
    check('Wykonawca widzi możliwość wycofania czekającej wyceny', /Wycofaj wycenę/.test(before.text));

    const out = await wykonawca.req(`/wykonawca/oferty/${newOfferId}/wycofaj`, {
      method: 'POST', form: { reason: 'Brak wolnego terminu w tym sezonie' },
    });
    check('Wycofanie przechodzi', out.status === 302, `status ${out.status}`);
    const after = await wykonawca.req(`/wykonawca/oferty/${newOfferId}`);
    check('Wycena jest oznaczona jako wycofana', /Wycofana/.test(after.text));
    check('Powód wycofania jest zapisany', /Brak wolnego terminu/.test(after.text));
    check('Wycofanej wyceny nie da się wycofać drugi raz', !/Wycofaj wycenę/.test(after.text));

    const klientWidzi = await klient.req(`/klient/zlecenia/${wolneId}`);
    check('Klient widzi, że wykonawca się wycofał', /wycofał tę wycenę/.test(klientWidzi.text));
    const proba = await klient.req(`/klient/oferty/${newOfferId}/akceptuj`, { method: 'POST', form: {} });
    const poProbie = await klient.req(`/klient/oferty/${newOfferId}`);
    check('Klient nie zaakceptuje wycofanej wyceny',
      proba.status === 302 && !/Oferta zaakceptowana/.test(poProbie.text) && /Wycofana/.test(poProbie.text));

    const obcy = await dekarz.req(`/wykonawca/oferty/${newOfferId}/wycofaj`, { method: 'POST', form: {} });
    check('Cudzej wyceny nie wycofasz', obcy.status === 404, `status ${obcy.status}`);

    const znowu = await wykonawca.req(`/wykonawca/zlecenia/${wolneId}/wycena`);
    check('Po wycofaniu wykonawca może złożyć nową wycenę', znowu.status === 200, `status ${znowu.status}`);
  } else {
    results.push('  —    Test wycofania pominięty (brak wolnego zlecenia)');
  }

  const przyjeta = await wykonawca.req('/wykonawca/oferty/1');
  check('Zaakceptowanej wyceny nie wycofuje się jednym kliknięciem',
    !/Wycofaj wycenę/.test(przyjeta.text) || !/Zaakceptowana/.test(przyjeta.text));

  // Hurtownia wycofuje tak samo jak wykonawca — ten sam mechanizm, inna rola.
  const mojeHurt = await hurtownia.req('/hurtownia/wyceny');
  const hurtIds = [...new Set([...mojeHurt.text.matchAll(/\/hurtownia\/oferty\/(\d+)/g)].map((m) => m[1]))];
  let hurtPending = null;
  for (const id of hurtIds) {
    const page = await hurtownia.req(`/hurtownia/oferty/${id}`);
    if (/Wycofaj wycenę/.test(page.text)) { hurtPending = id; break; }
  }
  if (hurtPending) {
    const out = await hurtownia.req(`/hurtownia/oferty/${hurtPending}/wycofaj`, {
      method: 'POST', form: { reason: 'Towar niedostępny u producenta' },
    });
    check('Hurtownia też wycofa swoją wycenę', out.status === 302, `status ${out.status}`);
    const after = await hurtownia.req(`/hurtownia/oferty/${hurtPending}`);
    check('Wycena hurtowni jest wycofana z powodem',
      /Wycofana/.test(after.text) && /Towar niedostępny/.test(after.text));
  } else {
    results.push('  —    Test wycofania u hurtowni pominięty (brak wyceny czekającej na decyzję)');
  }

  // --- Wycofanie zlecenia przez klienta (odpowiednik wycofania wyceny) ---
  const doWycofania = await klient.req('/klient/nowe', {
    method: 'POST',
    form: { category_id: form.category_id, title: 'Zlecenie do wycofania', city: 'Rybnik',
            description: 'Zlecenie testowe na potrzeby wycofania.', action: 'publish' },
  });
  const cancelId = Number((doWycofania.location || '').match(/zlecenia\/(\d+)/)[1]);

  // Wykonawca zdąży złożyć wycenę — ma dostać powiadomienie o wycofaniu.
  await wykonawca.req(`/wykonawca/zlecenia/${cancelId}/wycena`, {
    method: 'POST', form: { variant: 'labor_only', price_min_labor_only: '3000' },
  });

  const przedWycof = await klient.req(`/klient/zlecenia/${cancelId}`);
  check('Klient widzi możliwość wycofania zlecenia', /Wycofaj zlecenie/.test(przedWycof.text));

  const naTablicy = await wykonawca.req('/wykonawca?widok=wszystkie');
  check('Zlecenie jest na tablicy, zanim je wycofamy', naTablicy.text.includes(`/wykonawca/zlecenia/${cancelId}"`));

  const wycofane = await klient.req(`/klient/zlecenia/${cancelId}/wycofaj`, {
    method: 'POST', form: { reason: 'Przekładam remont na przyszły rok' },
  });
  check('Wycofanie zlecenia przechodzi', wycofane.status === 302, `status ${wycofane.status}`);
  check('Klient dowiaduje się, że wykonawcy zostali powiadomieni',
    /Powiadomiliśmy/.test(decodeURIComponent(wycofane.location || '')));

  const poWycof = await klient.req(`/klient/zlecenia/${cancelId}`);
  check('Zlecenie jest oznaczone jako wycofane', /To zlecenie jest wycofane/.test(poWycof.text));
  check('Wycofanego zlecenia nie wycofasz drugi raz', !/Wycofaj zlecenie/.test(poWycof.text));

  const zniklo = await wykonawca.req('/wykonawca?widok=wszystkie');
  check('Wycofane zlecenie znika z tablicy wykonawców',
    !zniklo.text.includes(`/wykonawca/zlecenia/${cancelId}"`));
  // Wykonawca, ktory zdazyl zlozyc wycene, widzi zlecenie dalej - ale wie, co sie stalo
  // i nie wyceni go drugi raz.
  const wejscie = await wykonawca.req(`/wykonawca/zlecenia/${cancelId}`);
  check('Wykonawca z wyceną widzi, że klient wycofał zlecenie',
    wejscie.status === 200 && /Klient wycofał to zlecenie/.test(wejscie.text), `status ${wejscie.status}`);
  check('Na wycofanym zleceniu nie ma już przycisku wyceny', !/Złóż wycenę/.test(wejscie.text));
  const proboWycenic = await wykonawca.req(`/wykonawca/zlecenia/${cancelId}/wycena`);
  check('Wycofanego zlecenia nie da się wycenić',
    proboWycenic.status === 302 && /nie da się go już wycenić/.test(decodeURIComponent(proboWycenic.location || '')),
    `status ${proboWycenic.status}`);
  const obcyWykonawca = await dekarz.req(`/wykonawca/zlecenia/${cancelId}`);
  check('Wykonawca bez wyceny nie wejdzie w wycofane zlecenie',
    obcyWykonawca.status === 403, `status ${obcyWykonawca.status}`);

  const powiadomienia = await wykonawca.req('/powiadomienia');
  check('Wykonawca dostał powiadomienie o wycofaniu', /wycofał zlecenie/i.test(powiadomienia.text));

  const przywrocone = await klient.req(`/klient/zlecenia/${cancelId}/przywroc`, { method: 'POST', form: {} });
  check('Przywrócenie zlecenia przechodzi', przywrocone.status === 302, `status ${przywrocone.status}`);
  const znowuNaTablicy = await wykonawca.req('/wykonawca?widok=wszystkie');
  check('Przywrócone zlecenie wraca na tablicę',
    znowuNaTablicy.text.includes(`/wykonawca/zlecenia/${cancelId}"`));

  const obcyWycofuje = await klient2.req(`/klient/zlecenia/${cancelId}/wycofaj`, { method: 'POST', form: {} });
  check('Cudzego zlecenia nie wycofasz', obcyWycofuje.status === 403, `status ${obcyWycofuje.status}`);

  // Zlecenie z juz wybranym wykonawcą: szukamy takiego, ktore przeszlo w 'work_closed'.
  const historia = await klient.req('/klient');
  const zamknieteId = (historia.text.match(/zlecenia\/(\d+)">[^<]*<\/a>[\s\S]{0,200}?Wykonawca wybrany/) || [])[1];
  if (zamknieteId) {
    const zWykonawca = await klient.req(`/klient/zlecenia/${zamknieteId}/wycofaj`, { method: 'POST', form: {} });
    check('Zlecenia z wybranym wykonawcą nie wycofuje się jednym kliknięciem',
      /Dogadajcie się/.test(decodeURIComponent(zWykonawca.location || '')), zWykonawca.location || '');
  } else {
    results.push('  —    Test zlecenia z wybranym wykonawcą pominięty (brak takiego w bazie)');
  }

  // --- Zgłoszenia do moderacji: panel administratora wreszcie ma skąd je brać ---
  // Opinie wystawił klient #1, więc zgłasza je ktoś inny — autor swojej nie zgłasza.
  const profilWyk = await klient2.req('/wykonawcy/4');
  const zglosForm = /name="target_type" value="review"/.test(profilWyk.text);
  check('Przy opinii jest możliwość zgłoszenia', zglosForm, 'brak formularza zgłoszenia');

  const reviewId = (profilWyk.text.match(/name="target_id" value="(\d+)"/) || [])[1];
  const zgloszenie = await klient2.req('/zglos', {
    method: 'POST',
    form: { target_type: 'review', target_id: reviewId, back: '/wykonawcy/4', reason: 'Opinia wygląda na nieprawdziwą' },
  });
  check('Zgłoszenie opinii przechodzi', zgloszenie.status === 302, `status ${zgloszenie.status}`);
  check('Zgłaszający dostaje potwierdzenie',
    /Administrator sprawdzi/.test(decodeURIComponent(zgloszenie.location || '')));

  const znowu = await klient2.req('/zglos', {
    method: 'POST', form: { target_type: 'review', target_id: reviewId, back: '/wykonawcy/4', reason: 'To samo' },
  });
  check('Drugie zgłoszenie tego samego nie mnoży wpisów',
    /już do nas trafiło/.test(decodeURIComponent(znowu.location || '')));

  const bezSensu = await klient2.req('/zglos', {
    method: 'POST', form: { target_type: 'cokolwiek', target_id: '7', back: '/wykonawcy/4' },
  });
  check('Zgłoszenie nieznanego typu jest odrzucane',
    /Nie wiemy, czego dotyczy/.test(decodeURIComponent(bezSensu.location || '')));

  const anonim = await session().req('/zglos', {
    method: 'POST', form: { target_type: 'review', target_id: reviewId, back: '/wykonawcy/4' },
  });
  check('Niezalogowany nie zgłosi nic', (anonim.location || '').includes('/logowanie'), anonim.location || '');

  const moderacja = await admin.req('/admin/moderacja');
  check('Zgłoszenie widać w panelu moderacji', /Opinia wygląda na nieprawdziwą/.test(moderacja.text));
  check('Panel pokazuje, kto zgłosił', /Zgłosił/.test(moderacja.text));

  const reportId = (moderacja.text.match(/moderacja\/zgloszenie\/(\d+)/) || [])[1];
  const zalatwione = await admin.req(`/admin/moderacja/zgloszenie/${reportId}`, {
    method: 'POST', form: { decyzja: 'zalatw' },
  });
  check('Administrator zamyka zgłoszenie', zalatwione.status === 302, `status ${zalatwione.status}`);
  const poZamknieciu = await admin.req('/admin/moderacja');
  check('Zamknięte zgłoszenie znika z listy otwartych',
    !new RegExp(`moderacja/zgloszenie/${reportId}"`).test(poZamknieciu.text));

  const obcyAdmin = await klient2.req(`/admin/moderacja/zgloszenie/${reportId}`, { method: 'POST', form: {} });
  check('Klient nie zamknie zgłoszenia', obcyAdmin.status === 403 || (obcyAdmin.location || '').includes('/logowanie'),
    `status ${obcyAdmin.status}`);

  // --- „Tego nie chcę”: wykonawca ukrywa zlecenie ze swojej listy ---
  // Zaczynamy od czystego stanu — poprzednie przebiegi mogły coś zostawić ukryte.
  for (let i = 0; i < 20; i++) {
    const lista = await wykonawca.req('/wykonawca?widok=ukryte');
    const zostalo = [...new Set([...lista.text.matchAll(/\/wykonawca\/zlecenia\/(\d+)"/g)].map((m) => m[1]))];
    if (!zostalo.length) break;
    await wykonawca.req(`/wykonawca/zlecenia/${zostalo[0]}/odkryj`, { method: 'POST', form: {} });
  }

  const tablicaPrzed = await wykonawca.req('/wykonawca?widok=wszystkie');
  const doUkryciaId = [...tablicaPrzed.text.matchAll(/\/wykonawca\/zlecenia\/(\d+)"/g)].map((m) => m[1])[0];
  check('Jest co ukrywać', !!doUkryciaId);
  check('Na karcie zlecenia jest przycisk ukrycia', /Nie interesuje mnie/.test(tablicaPrzed.text));

  const ukryte = await wykonawca.req(`/wykonawca/zlecenia/${doUkryciaId}/ukryj`, {
    method: 'POST', form: { back: '/wykonawca?widok=wszystkie' },
  });
  check('Ukrycie przechodzi', ukryte.status === 302, `status ${ukryte.status}`);
  check('Wykonawca dowiaduje się, gdzie szukać ukrytych',
    /Ukryte/.test(decodeURIComponent(ukryte.location || '')));
  check('Po ukryciu widać licznik ukrytych',
    /Ukryte przeze mnie \(1\)/.test((await wykonawca.req('/wykonawca?widok=wszystkie')).text));

  const tablicaPo = await wykonawca.req('/wykonawca?widok=wszystkie');
  check('Ukryte zlecenie znika z tablicy',
    !tablicaPo.text.includes(`/wykonawca/zlecenia/${doUkryciaId}"`));
  const dopasowanePo = await wykonawca.req('/wykonawca');
  check('Ukryte zlecenie znika też z „Dopasowanych do mnie”',
    !dopasowanePo.text.includes(`/wykonawca/zlecenia/${doUkryciaId}"`));

  const listaUkrytych = await wykonawca.req('/wykonawca?widok=ukryte');
  check('Ukryte zlecenie jest na liście ukrytych',
    listaUkrytych.text.includes(`/wykonawca/zlecenia/${doUkryciaId}"`));
  check('Na liście ukrytych nie proponujemy wyceny, tylko przywrócenie',
    /Przywróć/.test(listaUkrytych.text));
  check('Lista ukrytych tłumaczy, że ukrycie widzi tylko wykonawca',
    /ukrycie działa tylko u Ciebie/i.test(listaUkrytych.text));

  // Ukrycie jest osobiste: drugi wykonawca widzi zlecenie normalnie.
  const uKolegi = await dekarz.req('/wykonawca?widok=wszystkie');
  check('Ukrycie u jednego wykonawcy nie chowa zlecenia innym',
    uKolegi.text.includes(`/wykonawca/zlecenia/${doUkryciaId}"`));
  const uKlienta = await klient.req(`/klient/zlecenia/${doUkryciaId}`);
  check('Klient nie widzi, że ktoś ukrył jego zlecenie',
    uKlienta.status === 200 && !/ukry/i.test(uKlienta.text), `status ${uKlienta.status}`);

  // Ukryte zlecenie nadal można otworzyć z linku — z adnotacją.
  const zLinku = await wykonawca.req(`/wykonawca/zlecenia/${doUkryciaId}`);
  check('Ukryte zlecenie otwarte z linku mówi, że jest ukryte',
    zLinku.status === 200 && /To zlecenie masz ukryte/.test(zLinku.text), `status ${zLinku.status}`);

  const przywrocone2 = await wykonawca.req(`/wykonawca/zlecenia/${doUkryciaId}/odkryj`, {
    method: 'POST', form: { back: '/wykonawca?widok=wszystkie' },
  });
  check('Przywrócenie przechodzi', przywrocone2.status === 302, `status ${przywrocone2.status}`);
  const tablicaZnowu = await wykonawca.req('/wykonawca?widok=wszystkie');
  check('Przywrócone zlecenie wraca na tablicę',
    tablicaZnowu.text.includes(`/wykonawca/zlecenia/${doUkryciaId}"`));
  check('Link do ukrytych znika, gdy nie ma nic ukrytego', !/widok=ukryte/.test(tablicaZnowu.text));

  // Hurtownia ma to samo.
  const zapytaniaPrzed = await hurtownia.req('/hurtownia?widok=wszystkie');
  const zapId = [...zapytaniaPrzed.text.matchAll(/\/hurtownia\/zapytania\/(\d+)"/g)].map((m) => m[1])[0];
  if (zapId) {
    await hurtownia.req(`/hurtownia/zapytania/${zapId}/ukryj`, { method: 'POST', form: {} });
    const zapytaniaPo = await hurtownia.req('/hurtownia?widok=wszystkie');
    check('Hurtownia też ukryje zapytanie', !zapytaniaPo.text.includes(`/hurtownia/zapytania/${zapId}"`));
    const ukryteHurt = await hurtownia.req('/hurtownia?widok=ukryte');
    check('Ukryte zapytanie jest na liście ukrytych hurtowni',
      ukryteHurt.text.includes(`/hurtownia/zapytania/${zapId}"`));
    await hurtownia.req(`/hurtownia/zapytania/${zapId}/odkryj`, { method: 'POST', form: {} });
    const wrocilo = await hurtownia.req('/hurtownia?widok=wszystkie');
    check('Zapytanie hurtowni wraca po przywróceniu', wrocilo.text.includes(`/hurtownia/zapytania/${zapId}"`));
  } else {
    results.push('  —    Test ukrywania u hurtowni pominięty (brak zapytań)');
  }

  // --- Odporność: limity długości, ograniczenie prób logowania, nagłówki ---
  const pl2 = require('../src/lib/text');
  check('Tekst dłuższy niż limit jest przycinany, nie odrzucany',
    pl2.clip('x'.repeat(5000), 160).length === 160 && pl2.clip('  ', 10) === null);

  const dlugi = 'A'.repeat(50000);
  const przyciete = await klient.req('/klient/nowe', {
    method: 'POST',
    form: { category_id: form.category_id, title: dlugi, city: 'Rybnik', description: dlugi, action: 'publish' },
  });
  check('Zlecenie z gigantycznym tytułem wychodzi (nic nie blokuje)', przyciete.status === 302,
    `status ${przyciete.status}`);
  const dlugiId = Number((przyciete.location || '').match(/zlecenia\/(\d+)/)[1]);
  const dlugaStrona = await klient.req(`/klient/zlecenia/${dlugiId}`);
  const tytulZeStrony = (dlugaStrona.text.match(/<title>([^<]*)<\/title>/) || ['', ''])[1];
  check('Tytuł w bazie jest przycięty do rozsądnej długości',
    dlugaStrona.status === 200 && tytulZeStrony.length < 300, `długość tytułu: ${tytulZeStrony.length}`);
  const panelZDlugim = await klient.req('/klient');
  check('Panel z takim zleceniem nadal się otwiera', panelZDlugim.status === 200, `status ${panelZDlugim.status}`);
  await klient.req(`/klient/zlecenia/${dlugiId}/wycofaj`, { method: 'POST', form: {} });

  // Treść użytkownika nigdy nie trafia do HTML jako kod.
  const zlosliwy = await klient.req('/klient/nowe', {
    method: 'POST',
    form: { category_id: form.category_id, title: 'Test <img src=x onerror=alert(1)>', city: 'Rybnik',
            description: '<script>alert(2)</script>', action: 'publish' },
  });
  const xssId = Number((zlosliwy.location || '').match(/zlecenia\/(\d+)/)[1]);
  const xssStrona = await klient.req(`/klient/zlecenia/${xssId}`);
  check('Znacznik <img> z treści użytkownika jest zescapowany',
    !/<img src=x onerror/.test(xssStrona.text) && /&lt;img/.test(xssStrona.text));
  check('Znacznik <script> z treści użytkownika jest zescapowany',
    !/<script>alert\(2\)/.test(xssStrona.text));
  const xssTablica = await wykonawca.req('/wykonawca?widok=wszystkie');
  check('To samo na tablicy wykonawcy', !/<img src=x onerror/.test(xssTablica.text));
  await klient.req(`/klient/zlecenia/${xssId}/wycofaj`, { method: 'POST', form: {} });

  // Ujemna cena: nie blokujemy wysłania, ale mówimy wykonawcy, co klient zobaczy.
  const doCeny = await klient.req('/klient/nowe', {
    method: 'POST',
    form: { category_id: form.category_id, title: 'Zlecenie do testu ceny', city: 'Rybnik', action: 'publish' },
  });
  const cenaId = Number((doCeny.location || '').match(/zlecenia\/(\d+)/)[1]);
  const ujemna = await wykonawca.req(`/wykonawca/zlecenia/${cenaId}/wycena`, {
    method: 'POST', form: { variant: 'labor_only', price_min_labor_only: '-5000', term: '1 tydzień' },
  });
  check('Wycena z ujemną ceną i tak wychodzi', ujemna.status === 302, `status ${ujemna.status}`);
  check('Ale wykonawca dostaje podpowiedź o minusie',
    /ujemna/.test(decodeURIComponent(ujemna.location || '')), ujemna.location || '');
  const zZerem = await wykonawca.req(`/wykonawca/zlecenia/${cenaId}/wycena?aktualizacja=1`, {
    method: 'POST', form: { variant: 'labor_only', price_min_labor_only: '99000000', term: '1 tydzień' },
  });
  check('Cena z przypadkowym zerem też dostaje podpowiedź',
    /rząd wielkości/.test(decodeURIComponent(zZerem.location || '')), zZerem.location || '');
  await klient.req(`/klient/zlecenia/${cenaId}/wycofaj`, { method: 'POST', form: {} });

  // Zgadywanie hasła: pierwsze pomyłki przechodzą, seria zostaje wstrzymana.
  const ofiara = `nieistniejace-${Date.now()}@platforma.test`;
  let kody = [];
  for (let i = 0; i < 8; i++) {
    const r = await session().req('/logowanie', { method: 'POST', form: { email: ofiara, password: 'zle' + i } });
    kody.push(r.status);
  }
  check('Pierwsze pomyłki przy logowaniu przechodzą normalnie', kody.slice(0, 5).every((c) => c === 401), kody.join(','));
  check('Seria prób logowania zostaje wstrzymana', kody.includes(429), kody.join(','));

  // Nagłówki bezpieczeństwa.
  const naglowki = await session().req('/');
  const csp = naglowki.headers.get('content-security-policy') || '';
  check('Polityka CSP nie dopuszcza skryptów w atrybutach', /script-src 'self'/.test(csp) && !/script-src[^;]*unsafe-inline/.test(csp), csp);
  check('Strony nie da się osadzić w ramce', naglowki.headers.get('x-frame-options') === 'DENY');
  check('Przeglądarka nie zgaduje typu pliku', naglowki.headers.get('x-content-type-options') === 'nosniff');
  // Strony bez treści pisanej przez użytkowników — tam każde „onclick” byłoby nasze.
  // (Panelu klienta nie bierzemy: są w nim tytuły zleceń z tego testu.)
  const czysteStrony = [naglowki.text,
    (await session().req('/jak-to-dziala')).text,
    (await session().req('/regulamin')).text,
    (await wykonawca.req('/wykonawca/profil')).text,
    (await wykonawca.req('/wykonawca/szablony')).text];
  check('W widokach nie ma skryptów w atrybutach',
    czysteStrony.every((t) => !/ on(click|submit|change|input|error)=/.test(t)));
  check('Zachowania interfejsu siedzą w osobnym pliku',
    /\/static\/js\/ui\.js/.test(naglowki.text));

  // --- Stronicowanie długich list ---
  // Bez tego cała lista szła w jednym HTML-u: przy pięciuset zleceniach 770 kB
  // na tablicy wykonawcy i 2 MB w katalogu. Ten blok pilnuje, żeby to nie wróciło.
  // Ile pozycji jest dziś na liście: albo z podsumowania stronicowania, albo
  // z liczby kart na jedynej stronie. Dzięki temu test można puścić dwa razy.
  const ileNaLiscie = (tekst, wzorLinku) => {
    const zPagera = tekst.match(/\d+–\d+ z (\d+)/);
    if (zPagera) return Number(zPagera[1]);
    return new Set([...tekst.matchAll(wzorLinku)].map((m) => m[1])).size;
  };
  // Liczymy po tablicy wykonawcy, nie po panelu klienta: wykonawca widzi tylko
  // zlecenia otwarte, a wcześniejsze testy część z nich pozamykały i wycofały.
  // To ostrzejszy warunek — gdy wystarczy jemu, wystarczy i klientowi.
  const przedStron = (await wykonawca.req('/wykonawca?widok=wszystkie')).text;
  const otwarte = ileNaLiscie(przedStron, /\/wykonawca\/zlecenia\/(\d+)"/g);
  // Dosypujemy tyle zleceń, żeby na pewno zrobiły się przynajmniej dwie strony.
  const doDosypania = Math.max(0, 25 - otwarte);
  for (let i = 0; i < doDosypania; i++) {
    await klient.req('/klient/nowe', {
      method: 'POST',
      form: { category_id: form.category_id, title: `Zlecenie stronicujące nr ${i + 1}`,
              city: 'Rybnik', description: 'Zlecenie testowe do sprawdzenia stronicowania.', action: 'publish' },
    });
  }

  const kl1 = await klient.req('/klient');
  const kl2 = await klient.req('/klient?strona=2');
  const linkiZlecen = (t) => new Set([...t.matchAll(/\/klient\/zlecenia\/(\d+)"/g)].map((m) => m[1]));
  const a1 = linkiZlecen(kl1.text);
  const a2 = linkiZlecen(kl2.text);
  check('Panel klienta dzieli zlecenia na strony', /strona 1 z [2-9]/.test(kl1.text), 'brak stronicowania');
  check('Pierwsza strona pokazuje 20 zleceń', a1.size === 20, `${a1.size}`);
  check('Druga strona pokazuje inne zlecenia', a2.size > 0 && [...a1].every((id) => !a2.has(id)), `${a1.size}/${a2.size}`);
  check('Strony nie gubią ani nie dublują zleceń',
    /1–20 z \d+/.test(kl1.text) && /21–\d+ z \d+/.test(kl2.text), 'zły zakres');

  const klZaDaleko = await klient.req('/klient?strona=999');
  check('Numer strony poza zakresem wraca na ostatnią', klZaDaleko.status === 200 && !/strona 999/.test(klZaDaleko.text),
    `status ${klZaDaleko.status}`);
  const klBzdura = await klient.req('/klient?strona=abc');
  check('Bzdura w numerze strony nie wywala listy',
    klBzdura.status === 200 && /strona 1 z/.test(klBzdura.text), `status ${klBzdura.status}`);

  const wyk1 = await wykonawca.req('/wykonawca?widok=wszystkie');
  const wyk2 = await wykonawca.req('/wykonawca?widok=wszystkie&strona=2');
  const w1 = new Set([...wyk1.text.matchAll(/\/wykonawca\/zlecenia\/(\d+)"/g)].map((m) => m[1]));
  const w2 = new Set([...wyk2.text.matchAll(/\/wykonawca\/zlecenia\/(\d+)"/g)].map((m) => m[1]));
  check('Tablica wykonawcy też jest stronicowana', /strona 1 z [2-9]/.test(wyk1.text), 'brak stronicowania');
  check('Druga strona tablicy to inne zlecenia', w2.size > 0 && [...w1].every((id) => !w2.has(id)), `${w1.size}/${w2.size}`);
  check('Link do następnej strony nie gubi filtra widoku',
    /widok=wszystkie&amp;strona=2/.test(wyk1.text), 'filtr wypadł z linku');

  const zFiltrem = await wykonawca.req('/wykonawca?widok=wszystkie&miasto=Rybnik&strona=2');
  check('Filtr i numer strony działają razem', zFiltrem.status === 200, `status ${zFiltrem.status}`);

  // Rozmiar strony: to jest właściwy powód stronicowania.
  check('Tablica wykonawcy mieści się w rozsądnym rozmiarze', wyk1.text.length < 300 * 1024,
    `${Math.round(wyk1.text.length / 1024)} kB`);
  const katalogDlaKlienta = await klient.req('/wykonawcy');
  check('Katalog wykonawców nie puchnie od listy zleceń klienta', katalogDlaKlienta.text.length < 300 * 1024,
    `${Math.round(katalogDlaKlienta.text.length / 1024)} kB`);
  check('Formularz zaproszenia ma ograniczoną listę zleceń',
    (katalogDlaKlienta.text.match(/<option value="\d+">#/g) || []).length <= 15 * 80,
    `${(katalogDlaKlienta.text.match(/<option value="\d+">#/g) || []).length} opcji`);

  // --- Bezpieczeństwo konta przy dostępie z wielu urządzeń ---
  // Platforma ma chodzić też z telefonu spoza domu, więc musi dać się
  // wylogować wszędzie naraz i nie może rozdawać ciasteczka bez zabezpieczeń.
  const konto = await klient.req('/konto');
  check('Strona bezpieczeństwa konta działa', konto.status === 200, `status ${konto.status}`);
  check('Strona konta pokazuje zalogowane urządzenia', /urządze(nie|nia|ń)|zalogowany tylko tutaj/.test(konto.text), 'brak informacji');
  const kontoAnonim = await session().req('/konto');
  check('Niezalogowany nie wejdzie na stronę konta', kontoAnonim.status === 302, `status ${kontoAnonim.status}`);

  // Dwa równoległe logowania na to samo konto — jedno wylogowanie ma zdjąć oba.
  const telefon = await login('klient@platforma.test');
  const laptop = await login('klient@platforma.test');
  check('To samo konto może być zalogowane na dwóch urządzeniach',
    (await telefon.req('/klient')).status === 200 && (await laptop.req('/klient')).status === 200);
  const kontoDwa = await telefon.req('/konto');
  // Uwaga na odmianę: 2 „urządzenia”, ale 7 „urządzeń” — regex musi objąć obie formy.
  check('Strona konta liczy oba urządzenia', /[2-9]\d* urządze(nia|ń)/.test(kontoDwa.text),
    `status ${kontoDwa.status}; ` + (kontoDwa.text.match(/zalogowanych <strong>[^<]+|zalogowany tylko tutaj/) || ['nic nie znalazłem'])[0]);

  const wszedzie = await telefon.req('/wyloguj-wszedzie', { method: 'POST', form: {} });
  check('Wylogowanie wszędzie przechodzi', wszedzie.status === 302, `status ${wszedzie.status}`);
  check('Urządzenie, z którego kliknięto, jest wylogowane', (await telefon.req('/klient')).status === 302);
  check('Drugie urządzenie też zostało wylogowane', (await laptop.req('/klient')).status === 302);

  // Ciasteczko sesyjne: po http bez `Secure` (inaczej nie dałoby się pracować
  // lokalnie), ale zawsze HttpOnly i SameSite.
  const swieze = session();
  const logowanie = await swieze.req('/logowanie', { method: 'POST', form: { email: 'klient@platforma.test', password: 'demo1234' } });
  const ciastko = logowanie.headers.get('set-cookie') || '';
  check('Ciasteczko sesji jest niedostępne dla skryptów', /HttpOnly/i.test(ciastko), ciastko);
  check('Ciasteczko sesji nie jedzie z obcych stron', /SameSite=Lax/i.test(ciastko), ciastko);
  check('Po http nie wymuszamy HTTPS-a na siłę', !logowanie.headers.get('strict-transport-security'), 'HSTS po http');

  console.log(results.join('\n'));
  console.log(`\n=== WYNIK: ${pass} przeszło, ${fail} nie przeszło ===\n`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('Test przerwany:', e); process.exit(2); });
