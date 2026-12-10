# Coin Hunters 3D — AI Game Lab

Pełna gra 3D w przeglądarce: Babylon.js, TypeScript, Havok oraz Recast Navigation V2.
Gałąź `3d` rozwija osobną wersję gry. Dawna instrukcja i materiały kursowe są w
[lekcje/README-2d.md](lekcje/README-2d.md). Pliki `js/` i `css/` zachowano jako
historyczne materiały 2D; nowa gra korzysta wyłącznie z modułów `src/`.

## Uruchomienie

Wymagany Node.js 24 i npm. Zainstaluj zależności: `npm ci`.

- `npm run dev` — backend na porcie 3000 i Vite na 5173; otwórz `http://localhost:5173`.
- `npm run build` — kontrola TypeScript i produkcyjny frontend w `dist/`.
- `npm start` — backend i gotowy frontend pod `http://localhost:3000`; wcześniej wykonaj build.
- `npm test` — automatyczny build oraz testy zasad, fizyki, nawigacji, audio, klienta obecności i serwera.
- `npm run test:browser` — testy Edge na komputerze oraz emulowane sterowanie dotykowe.
- `npm run check` — kontrola typów.

Do testów przeglądarkowych domyślnie wymagany jest zainstalowany Microsoft Edge.
Na innym systemie zmień `channel` w konfiguracji Playwright na zainstalowaną przeglądarkę.
Testy uruchamiają własny backend i Vite. Porty 3000 i 5173 powinny być wolne.
Domyślnie używają dostępnej karty graficznej; `SOFTWARE_RENDERER=1` wymusza
SwiftShader. Raport pomiaru zapisuje rzeczywisty renderer i wersję przeglądarki.
Nie otwieraj `index.html` bezpośrednio; GitHub Pages nie uruchamia backendu.

## Jak grać

Wybierz bohatera, wpisz nick w panelu Gracze online i kliknij Dołącz. Po potwierdzeniu
połączenia oraz przygotowaniu świata odblokuje się Rozpocznij grę. Każda sesja ma
własny świat; lista obecności nie oznacza wspólnej walki online.

Komputer: WASD lub strzałki poruszają względem kamery, mysz obraca widok,
przytrzymany LPM strzela, spacja wykonuje pojedynczy skok, Escape pauzuje.
Kamera swobodnie okrąża bohatera bez obracania stojącej postaci. W ruchu bohater
zwraca się w kierunku biegu, więc przy biegu w stronę kamery widać jego twarz.
V płynnie zmienia widok na przód/tył, C wraca za plecy, a kółko myszy zmienia
odległość. PPM lub strzelanie przełącza na bliższy kadr znad ramienia; postać
zwraca się wtedy w kierunku celowania. Przeszkody nadal przybliżają kamerę.
E otwiera pobliską skrzynię lub uruchamia portal; przytrzymanie E zbiera monety.
Gra przechwytuje mysz po kliknięciu startu/wznowienia. Jeśli przeglądarka tego
nie umożliwi, widok obraca się przy przytrzymanym prawym przycisku myszy.

Telefon: graj poziomo. Lewy drążek steruje ruchem; przeciąganie prawego obszaru
obraca widok. Osobne przyciski obsługują strzał, skok i akcję E. Można jednocześnie
poruszać się, celować i strzelać. Przytrzymaj Akcja, aby zbierać monety.
Przycisk „Przód / tył” pozwala obejrzeć twarz bohatera i wrócić za jego plecy.
Obrót do pionu i opuszczenie karty pauzują; powrót wymaga świadomego wznowienia.

## Zawartość i zasady

Inspiracje kamery: niezależny obrót wokół postaci z
[Cinemachine FreeLook](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/FreeLookCameras.html)
oraz rozdzielenie ruchu postaci, kamery i animacji w
[szablonie Third Person Unreal Engine](https://dev.epicgames.com/documentation/en-us/unreal-engine/third-person-template-in-unreal-engine).
Są to wzorce zachowania; gra pozostaje w Babylon.js.

Ziemia ma 48 × 38,4 jednostki (40 dawnych pikseli = 1 jednostka). Las leży na
północnym zachodzie, zima na północnym wschodzie, dżungla na południowym zachodzie,
a pustynia na południowym wschodzie. W biomach są pagórki, przez obniżenie terenu
prowadzi most, a dwa domki na pustyni mają dostępne dachy z rampami. Zombie mogą
wejść po rampach. Nie skaczą. Dach znika wizualnie po wejściu do wnętrza, zachowując kolizję.

Dostępni bohaterowie: Wilk, Pan Kaczor w stroju dinozaura, Misiu w garniturze,
Dinozaur w stroju słonia, Portos król i Pingwin. Modele oraz proste animacje
powstają z brył, bez pobierania zewnętrznych modeli. W każdym biomie wędruje
siedem spokojnych zwierząt, a na wyspie trzy ptaki. Nie blokują i nie walczą.

Wilk i Portos mają wydłużone sylwetki oraz cztery animowane łapy, pracujące
naprzemiennie parami po przekątnej. Ich wyrzutnia jest mocowana do uprzęży.
Pozostałe postacie poruszają nogami i rękami/skrzydłami: pingwin się kołysze,
kaczor drepcze, a miś i dinozaur biegną na dwóch nogach. Ruch ma płynne wejście
i zatrzymanie oraz osobne pozy skoku i celowania. Animowane są również ogony,
uszy, trąba i mruganie. Drobne elementy sztywne są łączone według materiału
i stawu, aby ograniczyć koszt renderowania detali.

Pięć fal zawiera 6, 8, 10, 12 i 14 zombie. Gracz ma pięć serc i odzyskuje jedno
po ukończeniu fali, maksymalnie do pięciu. Każdy zombie zostawia jedną monetę.
Każda fala zawiera po połowie dwóch rodzajów zombie:

- [Nr 1 — Gapcio](docs/concepts/zombie-classic.png): chudy, z dużą przekrzywioną głową,
  nierównymi oczami, jednym zębem, pasiastą koszulką, fioletową kurtką i różnymi butami.
  Drepcze niesymetrycznie, z jedną ręką uniesioną wyżej.
- [Nr 4 — Osiłek](docs/concepts/zombie-brute.png): mała głowa między szerokimi barkami,
  olbrzymie przedramiona i pięści, fioletowe ogrodniczki z żółtą łatą, bose stopy
  oraz ciężki, kołyszący chód.

Fale 1–5 mają odpowiednio po 3, 4, 5, 6 i 7 osobników każdego rodzaju.
Zdrowie i prędkość rosną wraz z falą, a każdy typ ma własne modyfikatory:
Gapcio porusza się o 25% szybciej i ma o 1 punkt życia mniej od bazowych parametrów
fali; Osiłek jest o 25% wolniejszy i ma o 2 punkty życia więcej. Każdy nadal
zostawia jedną monetę. Gracz może wyprzedzić nawet najszybszego Gapcia.

| Fala | Życie Gapcia | Życie Osiłka |
| --- | ---: | ---: |
| 1 | 2 | 5 |
| 2 | 3 | 6 |
| 3 | 4 | 7 |
| 4 | 5 | 8 |
| 5 | 6 | 9 |

Z każdej broni Gapcio wymaga mniej trafień niż Osiłek z tej samej fali.
Modele są proceduralne; ilustracje są referencjami, a nie teksturami gry.
Wypadnięcie poza mapę odbiera serce i przenosi na ostatnie bezpieczne podłoże;
utrata ostatniego serca kończy grę. Zwykłe zeskoki nie powodują obrażeń.

| Broń | Cena | Obrażenia |
| --- | ---: | ---: |
| Miotacz groszku | 0 | 1 |
| Wyrzutnia kości | 6 | 2 |
| Wyrzutnia złotych kości | 14 | 3 |

Strzały nie zużywają amunicji i padają co 0,3 s. Celownik wyznacza punkt w
przestrzeni, a pocisk wylatuje z lufy. Ściany przy lufie i różnice wysokości mają
znaczenie; nie można trafić przeciwnika przez strop. Sklep w leśnej chatce otwiera
się w przerwie między falami i pauzuje świat. Zamknięcie sklepu lub uruchomienie
kolejnej fali przywraca sterowanie. W przerwie drogę wskazuje wskaźnik SKLEP.

Na pustyni są skrzynie w sześciu domkach: dokładnie trzy puste, trzy z 1–3 monetami.
Portal przy sklepie prowadzi do osobnej wyspy w niebie ze skrzynią z trzema monetami.
Podczas pobytu w niebie zombie, pociski, łupy i zwierzęta na ziemi czekają. Zdrowie,
broń i pieniądze są wspólne. Nowa gra zeruje postęp; nie zapisujemy rozgrywki.

Dźwięki 8-bit generuje Web Audio, bez muzyki i plików audio. Domyślna głośność
wynosi 25%; ustawienia są lokalnie zapamiętywane. Brak audio nie blokuje gry.

## Wymagania i wydajność

Wymagane WebGL 2, akceleracja sprzętowa oraz WebAssembly SIMD. Havok wymaga na
iPhone iOS 16.4 lub nowszego. Uruchomienie fizyki jest sprawdzane przed startem;
brak zgodności albo błąd pobierania pokazuje komunikat i blokuje rozpoczęcie gry.

Dostępne jakości: Standardowa i Niska. Telefony startują na Niskiej. Dłuższy spadek
FPS wyłącza cienie i obniża rozdzielczość obrazu, zachowując stały krok symulacji 60 Hz.
Cel: 60 FPS na laptopie i co najmniej 30 FPS na telefonie w piątej fali. Cel wymaga
pomiaru na rzeczywistym sprzęcie; emulacja dotyku i programowy renderer tego nie potwierdzają.

Weryfikacja z 10 grudnia 2026 po zróżnicowaniu zdrowia i prędkości zombie nr 1 i 4: build i kontrola TypeScript
poprawne; 35 testów logiki/backendu/fizyki/animacji oraz 6 wybranych scenariuszy
przeglądarkowych na komputerze i w emulacji dotyku zakończyło się powodzeniem.
Sprawdzono modyfikatory i równy podział obu typów w każdej z pięciu fal, liczbę
trafień dla każdej broni oraz możliwość ucieczki. W przeglądarce porównano
rzeczywistą drogę przebytą przez oba typy w tym samym czasie; sprawdzono też
trafienia, monety i wygraną.
Na Lenovo 81SX z GeForce GTX 1660 Ti, Edge 158.0.4370.61 w trybie headless,
piąta fala (14 zombie), jakość standardowa i viewport 1280 × 900 dały próbkę 100 FPS.
Sterowanie dotykowe sprawdzono przy emulacji 915 × 412 na tej samej karcie;
to nie jest pomiar telefonu. Fizyczny Android i iPhone nie były dostępne w tej
sesji, więc gesty, audio i cel 30 FPS na tych urządzeniach wymagają potwierdzenia.

Lista obecności działa jak wcześniej: nick 1–24 znaki, sześć identyfikatorów postaci,
ponowne dołączenie po reconnect, osobna sesja dla każdej karty. Utrata połączenia
nie zatrzymuje rozpoczętej gry, ale blokuje rozpoczęcie nowej do ponownego dołączenia.

## Publikacja osobnej wersji na Render

`render.yaml` opisuje osobną usługę `coin-hunters-3d`, gałąź `3d`, region Frankfurt,
Node.js 24, build `npm ci && npm run build`, start `npm start`, health check `/health`.

1. Wypchnij gałąź `3d` do GitHub.
2. W Render utwórz NOWY Blueprint z repozytorium i gałęzi `3d`; nie zmieniaj
   istniejącej usługi wersji 2D. Sprawdź nazwę `coin-hunters-3d` i plan Free.
3. Po wdrożeniu sprawdź `/health`, ładowanie gry oraz dołączenie z dwóch urządzeń.
4. Na fizycznym Androidzie i iPhonie sprawdź orientację, jednoczesne gesty, audio
   i piątą falę. Zapisz model urządzenia, wersję systemu/przeglądarki i FPS z HUD.

Frontend, biblioteki i WASM są serwowane z tego samego hosta. Serwer publikuje tylko
`dist/index.html`, `dist/assets/`, Socket.IO i `/health`; źródła, konfiguracje, `.git`,
`.env` i `node_modules` nie są udostępniane. Stan obecności pozostaje w pamięci
jednego procesu. Bezpłatna usługa może usypiać; klient ponawia połączenie.
Sama konfiguracja nie tworzy ani nie publikuje usługi na koncie Render.

## Struktura nowej gry

- `src/config.ts`, `src/rules.ts` — dane i zasady bez zależności od renderowania.
- `src/world.ts`, `src/navigation.ts` — geometria, fizyka statyczna, biomy i drogi.
- `src/models.ts` — proceduralne modele i animacje.
- `src/characters.ts`, `src/camera.ts` — szczegółowe postacie, przeguby i niezależny kierunek ciała.
- `src/zombie.ts` — model i animacja zombie Osiłka, wariant 4.
- `src/zombie-classic.ts` — model i animacja Gapcia, wariant 1.
- `src/input.ts` — mysz, klawiatura, dotyk, pauza i orientacja.
- `src/game.ts` — kontroler, kamera, walka, łupy i przełączanie świata.
- `src/main.ts` — start i interfejs DOM; `src/audio.js`, `src/presence.js` — przeniesione usługi.

Wersja produkcyjna nie udostępnia obiektu debugowania. Tylko Vite dev i tryb test
mają `window.__game`, używany przez testy integracyjne.
