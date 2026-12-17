# 🪙 Coin Hunters — AI Game Lab

## Aktualna wersja — solo i multiplayer

Gra wymaga serwera **Node.js 24**. Wspólne pokoje i lista obecności działają
przez Express i Socket.IO.

### Uruchomienie lokalne

```sh
npm ci
npm start
```

Otwórz `http://localhost:3000`, wpisz pseudonim (1–24 znaki) i kliknij **Dołącz**.
Wybierz **Solo** albo **Multiplayer**. Aby przetestować wspólną grę lokalnie,
otwórz drugą kartę lub okno i dołącz do tego samego pokoju pod innym nickiem.

### Gra z innymi

W zakładce **Multiplayer** utwórz pokój lub wybierz go z listy. Lista pokazuje
tryb, etap i zajęte miejsca (maksymalnie 8). W poczekalni wybierz postać i
kliknij **Gotowy**. Start następuje, gdy wszyscy zgłoszą gotowość. Gospodarz
w poczekalni może zmienić tryb lub usunąć gracza. Po jego wyjściu funkcję
przejmuje osoba najdłużej obecna w pokoju.

- **Kooperacja:** pokonajcie razem pięć fal po 6, 8, 10, 12 i 14 zombie.
  Przytrzymaj **E** przez 3 sekundy blisko pokonanego kolegi, żeby go uratować.
  Jest na to 30 sekund. Jeśli wszyscy padną, przegrywacie. Monety i zakupy
  należą do zbierającego. Między falami korzystajcie ze sklepu i portalu.
  Wróćcie na ziemię i zgłoście gotowość do następnej fali. Gracze dołączający
  w trakcie walki obserwują do końca fali.
- **Zwiedzanie:** odkrywajcie ziemię i niebo bez zombie i limitu czasu.
  Skrzynie otwiera się raz na pokój, ich nagrodę dostaje otwierający.
  Portal działa cały czas, a sklep jest zawsze czynny.
- **Czerwoni kontra niebiescy:** do startu potrzeba co najmniej 2 osób.
  Serwer losuje możliwie równe drużyny. Każdy ma 5 serc i miotacz groszku.
  Wygrywa ostatnia drużyna przy życiu. Po 5 minutach meczu obie walczące
  drużyny remisują. Przy planszy widać listę eliminacji z nickami obu graczy.
  Po rundzie plansza i wynik pozostają widoczne. Ocalali mogą się nadal
  poruszać, a pokonani obserwują do rewanżu. Ostrzał kończy się wraz z rundą.

**Komunikaty** służą do wysyłania gotowych wiadomości do pokoju. **Menu**
zwalnia sterowanie, a rozgrywka toczy się dalej. Wyjście lub wykrycie rozłączenia
usuwa gracza i jego postęp z pokoju. Po ponownym połączeniu wybierz pokój z listy.
W solo pauza zatrzymuje grę, a rozpoczęta rozgrywka działa także po utracie
połączenia.

Pokoje są publiczne i działają w pamięci jednego procesu. Pusty pokój znika,
a restart serwera kończy wszystkie rozgrywki. Nicki mogą się powtarzać i nie są
zapisywane po odświeżeniu. GitHub Pages i otwarcie samego `index.html` bez
serwera nie obsługują rozgrywek tej wersji.

### Render Web Service — pierwsze wdrożenie

Konfiguracja `render.yaml` tworzy jedną bezpłatną usługę Node.js we Frankfurcie:
budowanie `npm ci`, start `npm start`, kontrola zdrowia `/health`.
Serwer korzysta z `PORT` dostarczonego przez Render i nasłuchuje na `0.0.0.0`.
Frontend oraz Socket.IO działają pod tym samym adresem, bez dodatkowego hostingu
i bez konfigurowania adresu backendu w przeglądarce.

1. Wypchnij zmiany na wybraną gałąź repozytorium GitHub.
2. Na swoim koncie Render wybierz **New → Blueprint**, połącz repozytorium
   `kubaru555/coin-hunters` i wybierz gałąź zawierającą `render.yaml`.
3. Sprawdź plan **Free** i zatwierdź utworzenie usługi.
4. Po udanym wdrożeniu otwórz adres HTTPS pokazany przez Render. Ścieżka
   `/health` powinna zwracać `{"status":"ok"}`.
5. Na dwóch komputerach w różnych sieciach otwórz jeden pokój, rozpocznij grę
   i sprawdź wspólny ruch oraz to, że wyjście jednej osoby nie zatrzymuje świata.

Adres Render jest docelowym adresem tej wersji; GitHub Pages nie łączy się
z zewnętrznym backendem. Publiczne wdrożenie wymaga wykonania powyższych kroków
na koncie Render i weryfikacji nadanego adresu.

Bezpłatna usługa usypia po 15 minutach bez ruchu; wybudzenie może trwać około minuty.
Komunikat o łączeniu pozostaje wtedy widoczny, a klient ponawia połączenie.
Pokoje i lista obecności działają w pamięci jednego procesu. Restart lub deploy
kończy pokoje; połączeni klienci odtwarzają listę obecności przy ponownym dołączeniu.
Uruchamiaj usługę jako jedną instancję.
Informacje o nickach nie są zapisywane w logach aplikacji ani bazie danych.
Nicki i postacie widzą wszystkie dołączone osoby — używaj pseudonimów.

### Dźwięki 8-bit

Gra ma krótkie efekty retro: strzały (inne dla każdej broni), trafienia zombie,
utratę serca, monety, pełne i puste skrzynie, portale, zakupy, początek i koniec
fali oraz zwycięstwo i przegraną. Nie ma muzyki w tle ani odgłosów innych graczy.
Dźwięki generuje przeglądarka, bez pobierania plików audio.

Obok **Pauzy** są przełącznik **Dźwięk** i suwak **Głośność**. Domyślna głośność
to 25%; ustawienia są zapamiętywane lokalnie, jeśli przeglądarka na to pozwala.
Audio uruchamia się dopiero po interakcji, np. kliknięciu **Rozpocznij grę**.
Pauza, wyciszenie i opuszczenie okna lub karty zatrzymują aktywne efekty;
po powrocie nie ma zaległych sygnałów. Brak obsługi audio nie blokuje gry.

### Sprawdzenie

```sh
npm test
```

Testy obejmują istniejącą symulację gry, blokadę startu, wpisywanie nicku,
klienta obecności, ponowne łączenie, pokoje z maksymalnie ośmioma klientami
Socket.IO, symulację trzech trybów, walidację, limity i ścieżki HTTP. Testy automatyczne działają
lokalnie; test dwóch komputerów w różnych sieciach trzeba wykonać po publikacji.
`GET /health` służy do monitorowania działania usługi; aplikacja nie zapisuje postępów.

## Solo: obrona parku przed zombie

Obecna wersja zawiera pięć fal zombie, cztery biomy i sześć obrotowych skinów (w tym pingwina i cocker spaniela „Portos król” w koronie), strzelanie,
zbieranie monet pyskiem i sklep w istniejącej chatce. Uruchom serwer zgodnie
z instrukcją powyżej, dołącz przez nick i kliknij **Rozpocznij grę**.

- **WASD / strzałki:** ruch. **Mysz:** celowanie całym zwierzakiem.
- **Przytrzymany lewy przycisk myszy:** strzelanie co 0,3 sekundy, bez limitu amunicji.
- **Przytrzymane E:** zbieranie pobliskich złotych monet z kością. Każda leci do pyska i daje **+1**.
- **Pauza:** przycisk nad planszą. Przełączenie okna lub karty też wstrzymuje grę; wróć przyciskiem **Wznów grę**.

Każdy zombie zostawia jedną monetę. Masz pięć serc, a po fali odzyskujesz jedno
(maksymalnie pięć). W przerwie zbierz łupy i wróć do chatki w lesie
na północnym zachodzie mapy — wskazuje ją strzałka **SKLEP**. Wejdź przez drzwi od południa; sklep pojawi
się pod planszą. Kup broń lub rozpocznij kolejną falę bez zakupu.

| Broń | Cena | Obrażenia |
| --- | ---: | ---: |
| Miotacz groszku | Darmowy | 1 |
| Wyrzutnia kości | 6 monet | 2 |
| Wyrzutnia złotych kości | 14 monet | 3 |

Fale mają kolejno 6, 8, 10, 12 i 14 zombie o 3–7 punktach życia i prędkości
45–65 pikseli na sekundę. Zebranie wszystkich monet pozwala kupić pierwsze
ulepszenie po fali 1, a złotą wyrzutnię po fali 3. Piąta fala kończy grę zwycięstwem.
Przegrana i nowa gra zerują monety oraz zakupy. Postęp nie jest zapisywany.


## Cztery biomy i niebo

Ziemia ma **1920 × 1536 pikseli**, czyli trzykrotnie większą powierzchnię niż wcześniej.
Las leży na północnym zachodzie, zima na północnym wschodzie, dżungla na południowym
zachodzie, a pustynia na południowym wschodzie. HUD pokazuje aktualny region.
Plansza ma 960 × 512 pikseli i pokazuje dwa razy większy obszar mapy niż wcześniej.
Na mniejszych ekranach dopasowuje się do szerokości okna.
Ścieżki łączą regiony; kamienie, pnie, krzaki i ściany blokują ruch oraz pociski,
a drobne patyki i rośliny są ozdobami.

Wybierz jedną z sześciu postaci na ekranie startowym, potem kliknij **Rozpocznij grę**.
Wybór znika i jest zablokowany do końca rozgrywki, także podczas pauzy. Przycisk
ponownej gry wraca najpierw do wyboru postaci.

W każdym biomie wędruje siedem spokojnych zwierząt: po trzy osobniki dwóch gatunków
i jeden dodatkowy zwierzak. Las: sarny, króliki i wilk; dżungla: małpy, papugi
i jaguar; pustynia: wielbłądy, jaszczurki i skorpion; zima: pingwiny, lisy polarne
i niedźwiedź polarny. Zwierzęta pozostają w swoim biomie, nie blokują gracza,
nie walczą i nie dają monet.

Na pustyni jest sześć domków. Wejdź drzwiami od południa — dach odsłoni wnętrze.
Przy skrzyni **naciśnij E** (z odległości do 48 pikseli, bez ściany po drodze).
Dokładnie trzy skrzynie są puste, pozostałe dają po 1–3 monety. Zawartość jest
losowana raz na nową grę. Każdą skrzynię można otworzyć tylko raz.

Portal przy sklepie w lesie prowadzi do małej wyspy w niebie. Stań blisko i
**naciśnij E**. Działa podczas fal i przerw. Na wyspie są trzy ptaki i skrzynia
z trzema monetami, dostępna raz na rozgrywkę. Portal powrotny prowadzi pod sklep.
Podczas pobytu w niebie ziemskie zwierzęta, zombie, pociski i łupy czekają;
po powrocie walka trwa dalej. Zdrowie, pieniądze i broń są wspólne.
Przytrzymanie E nadal zbiera monety, ale skrzynie i portale wymagają nowego naciśnięcia.

Dane światów i terenu są w `js/world.js`, zwierzęta w `js/animals.js`,
a skrzynie i portale w `js/interactions.js`. Grę uruchamiamy teraz przez serwer
Node.js. Postęp nie jest zapisywany po zamknięciu strony.

Logika rozszerzenia znajduje się w `js/navigation.js` (geometria i drogi),
`js/enemies.js`, `js/combat.js`, `js/loot.js` i `js/waves.js` (fale, sklep i interfejs).
Parametry broni i fal można zmieniać w `js/config.js`.

**Sprawdzenie dla prowadzącego:** mając Node.js, uruchom
`node --test tests/game.test.cjs`. Testy nie wymagają pakietów i używają prawdziwych
skryptów gry z atrapą DOM/Canvas: sprawdzają drogi i kolizje, obrażenia, monety,
pauzę, zakupy, pięć fal oraz restart. Wygląd i sterowanie należy też sprawdzić
w przeglądarce. Lokalny podgląd z backendem: `npm start`,
następnie `http://localhost:3000`; zatrzymanie serwera: `Ctrl+C`.

Poniżej pozostaje opis projektu edukacyjnego oraz materiały kursowe, które opisują także wcześniejszą wersję statyczną.

**Przeglądarkowa gra 2D tworzona podczas zdalnych warsztatów programowania dla dzieci w wieku około 11 lat.**

Coin Hunters to projekt edukacyjny, w którym uczestnicy **projektują, uruchamiają, testują i rozwijają własną grę**, a następnie wspólnie grają online. Kurs łączy doświadczenie wyniesione ze **Scratcha i Tynkera**, podstawy JavaScriptu oraz świadome korzystanie ze sztucznej inteligencji (*vibe coding*).

> **Najważniejsza zasada:** AI pomaga tworzyć kod, ale to dzieci decydują, jak ma działać gra, testują efekty i uczą się rozumieć wprowadzane zmiany.

## 🎮 Gra — pomysł i zasady

Gracze poruszają się po dwuwymiarowej planszy z widokiem z góry, zbierają monety i rywalizują o punkty. Rozgrywka ma być prosta do zrozumienia, dynamiczna i łatwa do rozbudowywania.

**Podstawowa wersja (MVP):**
- Sterowanie postacią klawiszami **WASD** lub **strzałkami**.
- Plansza z przeszkodami i obsługą kolizji.
- Monety pojawiające się na planszy i zwiększające wynik.
- Licznik czasu, koniec rundy i ekran rezultatów.
- Możliwość restartu i rozegrania kolejnej rundy.

**Pomysły na rozwój:**
- Różne rodzaje monet, skrzynie skarbów i ukryte przejścia.
- Bonusy: przyspieszenie, tarcza, magnes na monety.
- Pułapki, ruchome przeszkody i własne mapy.
- Personalizowane kolory lub wygląd postaci.
- Tryby gry: zbieranie skarbów, berek, drużyny, przetrwanie.
- **Multiplayer online:** prywatne pokoje z kodem, 2–8 graczy, wspólna punktacja i rewanże.

> Lista pomysłów jest inspiracją, nie sztywną specyfikacją. Uczestnicy współdecydują o rozwoju gry.

## 🎯 Cele edukacyjne

Kurs jest skierowany do osób, które poznały już proste reguły i zdarzenia w Scratchu lub Tynkerze, ale **nie muszą znać JavaScriptu**.

Po kursie uczestnik powinien potrafić:
1. Wyjaśnić, czym różnią się **HTML**, **CSS** i **JavaScript**.
2. Rozpoznać podstawowe elementy kodu: **zmienne, warunki, funkcje, zdarzenia, pętle**.
3. Samodzielnie zmienić prosty fragment logiki gry i sprawdzić rezultat.
4. Podzielić pomysł na małe zadania i opisać oczekiwane zachowanie.
5. Przygotować zrozumiałą prośbę do AI oraz ocenić, czy wynik działa prawidłowo.
6. Znaleźć prosty błąd, użyć konsoli przeglądarki i przetestować poprawkę.
7. Zrozumieć podstawową ideę multiplayera: **przeglądarka ↔ serwer ↔ inni gracze**.
8. Współpracować przy rozwijaniu wspólnego projektu i szanować pomysły innych.

**Metoda:** krótkie wprowadzenie → małe zadanie → próba z AI → test → wyjaśnienie kodu → wspólna zabawa. Nie uczymy się przez bezrefleksyjne kopiowanie długich skryptów.

### Współpraca na Padlecie

Na wspólnej tablicy uczestnicy mogą zgłaszać pomysły na monety, plansze i zasady gry oraz rozwijać propozycje innych. Na zajęciach wspólnie wybieramy pomysł, który chcemy przetestować w grze. [Coin Hunters – pomysły na Padlecie](https://padlet.com/kubaru/coin-hunters-pomys-y-s025e4e6b6zduw05o01g)

## 📅 Ramowy plan: 10 zajęć po 60–90 minut

| Zajęcia | Temat | Efekt widoczny dla dziecka |
| --- | --- | --- |
| 1 | Poznajemy projekt, HTML i JavaScript; pierwsze uruchomienie | Postać na planszy i podstawowe sterowanie |
| 2 | Zmienne, współrzędne i zdarzenia klawiatury | Zmiana szybkości i wyglądu postaci |
| 3 | Warunki, kolizje, monety i punktacja | Można zbierać skarby i zdobywać punkty |
| 4 | Funkcje, czas rundy i ekran wyniku | Pierwsza pełna gra jednoosobowa |
| 5 | Vibe coding: pomysł → prompt → zmiana → test | Własny bonus lub przeszkoda |
| 6 | Debugowanie i bezpieczne eksperymenty | Samodzielne poprawianie błędów i cofanie zmian |
| 7 | Czym jest serwer? Wprowadzenie do multiplayera | Dwóch graczy widzi się w jednym pokoju |
| 8 | Synchronizacja gry i uczciwa punktacja | Wspólne monety, wyniki i proste zasady sieciowe |
| 9 | Projektowanie nowych map i testy zespołowe | Wspólna wersja gry gotowa do turnieju |
| 10 | Publikacja, prezentacja pomysłów i turniej | Rozgrywka online z całą grupą |

Plan jest elastyczny: część sieciowa jest bardziej wymagająca, więc **prowadzący przygotowuje wcześniej działający szkielet serwera i komunikacji**, a uczestnicy rozwijają zrozumiałe fragmenty gry. Jeśli grupa potrzebuje więcej czasu, priorytetem pozostaje grywalna wersja lokalna.

## 🧰 Stack techniczny

| Obszar | Technologia | Dlaczego? |
| --- | --- | --- |
| Struktura i wygląd | **HTML5 + CSS** | Podstawy tworzenia stron, łatwo zobaczyć rezultat |
| Logika gry | **JavaScript** | Działa w przeglądarce, czytelny na poziomie prostych zadań |
| Grafika 2D | **Canvas 2D** | Bez zewnętrznego silnika na starcie |
| Edytor | **Visual Studio Code** | Dostępny na laptopach uczestników |
| Kod źródłowy | **Git + GitHub** | Wersjonowanie przez prowadzącego; kopie lokalne dla dzieci |
| Hosting wersji przeglądarkowej | **GitHub Pages** | Prosta publikacja statycznych plików przez HTTPS |
| Multiplayer — etap późniejszy | **Node.js + Socket.IO (WebSocket)** | Wspólne pokoje, synchronizacja i zasady gry |
| Hosting backendu — etap późniejszy | Usługa obsługująca stale działający proces Node.js i WebSockety | Serwer gry dostępny dla uczestników przez internet |

**Wersja startowa nie wymaga** konta GitHub dziecka, StackBlitz, Node.js ani instalowania pakietów. Można ją uruchomić lokalnie, otwierając `index.html` w przeglądarce. Jeśli później pojawią się moduły ES, pobieranie plików przez `fetch()` lub inne funkcje ograniczane dla `file://`, skorzystamy z lokalnego serwera HTTP (np. Live Server w VS Code).

**Ważne:** GitHub Pages hostuje tylko frontend (HTML, CSS, JavaScript, grafiki). **Nie uruchamia backendu multiplayer**. Serwer Node.js będzie wdrożony oddzielnie, a przeglądarki połączą się z nim przez bezpieczne **WSS**.

### Struktura projektu

Kod jest podzielony według odpowiedzialności:

```text
coin-hunters/
├── index.html           # struktura strony i wybór zwierzaka
├── css/
│   └── style.css        # wygląd strony
├── js/
│   ├── config.js        # plansza, parametry i stan gracza
│   ├── world.js         # położenia obiektów i przeszkody
│   ├── drawing.js       # wspólne funkcje rysowania
│   ├── map.js           # grafika mapy i dach chatki
│   ├── skins.js         # rysowanie i wybór zwierzaka
│   ├── input.js         # obsługa klawiatury
│   ├── player.js        # ruch postaci i kolizje
│   └── game.js          # kamera, rysowanie klatki i pętla gry
└── README.md
```

Skrypty są ładowane w kolejności podanej w `index.html` i współdzielą zmienne oraz funkcje. Nie używamy modułów ES, więc gra nadal działa po otwarciu `index.html` bezpośrednio w przeglądarce. Pobierając lub kopiując grę, zachowaj również foldery `css/` i `js/`.

W aktualnej wersji pokoje i symulacja multiplayer działają na serwerze Node.js.

W multiplayerze **serwer rozstrzyga o zbieraniu monet i punktacji**, a przeglądarki pokazują stan gry i wysyłają akcje graczy. To ogranicza rozbieżności i nadużycia.

## 🚀 Uruchomienie i publikacja

### Dla uczestnika — praca lokalna

1. Pobierz paczkę ZIP z wersją startową przygotowaną przez prowadzącego.
2. Rozpakuj ją do własnego folderu na laptopie.
3. Otwórz `index.html` w Chrome lub Edge.
4. Otwórz ten sam plik w VS Code, zmień drobny element i zapisz (`Ctrl+S`).
5. Odśwież stronę (`F5`) i sprawdź efekt.

Każde dziecko ma **własną kopię projektu**, dlatego może eksperymentować bez psucia gry innych osób. Przed większą zmianą warto skopiować działający plik jako wersję zapasową.

### Wersja pokazowa online

**Gra:** https://kubaru555.github.io/coin-hunters/

**Kod źródłowy:** https://github.com/kubaru555/coin-hunters

Publikacja: **GitHub → Settings → Pages → Deploy from a branch → `master` / `(root)`**.

Aktualnie publiczny link służy do oglądania i testowania opublikowanej wersji. **Nie oznacza, że każde dziecko edytuje własny kod online** — do tego używa lokalnej kopii. Kiedy dodamy multiplayer, wszyscy będą mogli dołączyć do jednego serwera poprzez opublikowaną wersję gry.

## 🤖 AI i vibe coding — jak używamy

Wykorzystujemy AI jako **asystenta projektowania, programowania i debugowania**, a nie automat wykonujący całą pracę zamiast uczestników.

### Cykl pracy z AI

1. **Wymyśl:** co konkretnie ma się zmienić w grze?
2. **Opisz:** kiedy nowa funkcja działa i jaki ma dać efekt?
3. **Poproś o małą zmianę:** najlepiej jedną funkcję na raz.
4. **Uruchom i przetestuj:** czy zachowanie jest zgodne z pomysłem?
5. **Zrozum:** które linie odpowiadają za nową mechanikę?
6. **Popraw:** samodzielnie zmień parametr lub poproś o wyjaśnienie błędu.

**Przykładowy prompt dziecka:**

> W grze Coin Hunters dodaj czerwoną monetę. Po jej zebraniu postać ma poruszać się dwa razy szybciej przez 5 sekund. Nie zmieniaj pozostałych zasad. Pokaż tylko potrzebne zmiany i wyjaśnij prostymi słowami, za co odpowiadają.

**Przykładowy prompt debugujący:**

> Po zebraniu czerwonej monety postać przyspiesza, ale już nie zwalnia. Znajdź możliwą przyczynę, zaproponuj małą poprawkę i powiedz, jak ją przetestować.

### AI a wiek uczestników

Uczestnicy mają około **11 lat**, dlatego:

- Nie wymagamy od nich samodzielnego zakładania kont w usługach AI lub serwisach programistycznych z wyższym minimalnym wiekiem.
- **Interakcję z ChatGPT prowadzi osoba dorosła**, np. przez udostępnianie ekranu i wspólne formułowanie promptów. Nie zakładamy indywidualnych kont ChatGPT dla dzieci.
- Prowadzący weryfikuje wygenerowane zmiany przed użyciem we wspólnej wersji i tłumaczy ich działanie.
- Nie podajemy AI imion i nazwisk dzieci, danych kontaktowych, haseł ani innych informacji prywatnych.
- Nie kopiujemy bez sprawdzania całych, niezrozumiałych projektów ani kodu uruchamiającego nieznane polecenia.
- AI może się mylić — **działający test jest ważniejszy niż pewnie brzmiąca odpowiedź**.

Przy doborze konkretnego narzędzia zawsze sprawdzamy jego aktualne warunki użytkowania i wymagania wiekowe.

## 🔒 Bezpieczeństwo gry online

Projekt zakłada środowisko odpowiednie dla dzieci:
- Prywatne pokoje z krótkimi kodami i możliwością usunięcia uczestnika przez prowadzącego.
- Nicki zamiast prawdziwych nazwisk; bez otwartego czatu na początek.
- Brak publicznej tabeli zawierającej dane osobowe uczestników.
- Walidacja danych z przeglądarek po stronie serwera, ograniczenie częstotliwości wiadomości i limit graczy w pokoju.
- Wspólna gra wyłącznie podczas kontrolowanych sesji na pierwszym etapie.
- Przed publicznym udostępnieniem multiplayera: testy bezpieczeństwa, zasady moderacji i podstawowa polityka retencji ewentualnych danych.

## 🗺️ Etapy rozwoju

- [x] Założenie publicznego repozytorium i konfiguracja GitHub Pages.
- [ ] **v0.1:** plansza, ruch postaci i monety.
- [ ] **v0.2:** kolizje, czas rundy i punktacja.
- [ ] **v0.3:** bonusy, mapy i proste rozszerzenia tworzone przez dzieci.
- [x] **v0.4:** wspólny serwer i publiczna lista pokoi multiplayer.
- [ ] **v1.0:** turniej online i publikacja wspólnej gry.

## 👩‍🏫 Dla prowadzącego

Przed każdą lekcją przygotuj:
- Jedną **działającą wersję startową** i prosty sposób jej przywrócenia.
- Jedno główne zadanie i opcjonalne rozszerzenie dla szybszych uczestników.
- Krótki pokaz pojęcia programistycznego, które stoi za daną funkcją.
- Gotowe przykłady dobrego promptu i błędu do wspólnego rozwiązania.
- Czas na uruchomienie, prezentację efektów i przetestowanie pomysłów grupy.

**Kryterium sukcesu:** każde dziecko może powiedzieć: *„To ja wymyśliłem tę funkcję, wiem mniej więcej, jak działa, i potrafię ją zmienić”.*

---

**Status:** projekt edukacyjny w budowie. Działają tryby solo i multiplayer.
