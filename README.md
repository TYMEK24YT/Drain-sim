# Drain Sim

A first-person game about pumping water out of flooded places. It runs in the browser, and the water really flows: it pours down stairs, breaks through dams, carries leaves into drains and pushes cars around.

![The dam bursts above the village](docs/burst.jpg)

| | |
| --- | --- |
| ![Downtown](docs/street.jpg) | ![Lake with boats](docs/boat.jpg) |
| ![Tsunami harbour](docs/tsunami.jpg) | ![Flooded metro line](docs/metro.jpg) |
| ![Sinking ship](docs/ship.jpg) | ![Under water](docs/underwater.jpg) |

*Po polsku: [niżej](#po-polsku).*

## Play

You need Chrome, Edge or Firefox and a graphics card that can run WebGL 2. A dedicated card is recommended.

- **One file:** build it (below) or take `DrainSim` from the latest run in the Actions tab, then open `DrainSim.html`. It works offline.
- **From the sources:**

```
npm install
npm start        # open http://127.0.0.1:8124
npm run build    # writes DrainSim.html
```

On Windows laptops with two graphics cards `play.bat` opens the built game on the faster one.

## What is in it

- **18 places:** a five-station metro line, a three-level underground car park, a drowned valley, a harbour hit by a tsunami, a car park, a house, a water park, a riverside town, a river, a castle moat, downtown with traffic, a dark garage, a metro station, a sinking ship, a broken dam, a dam that bursts in ten minutes, a lake with boats and a sandbox
- **Sound:** made live from thousands of ringing bubbles, with distance, direction and an echo indoors
- **Sewers with a limit:** drains alone are not enough, a full network throws the water back until you start its pumping station
- **Water:** shallow water simulation on the GPU, fine ripples around the player, drops and streams, reflections, refraction, caustics, a proper view from under the surface
- **Tools:** shovels, buckets, squeegee, vacuum, rake, four kinds of pumps, sandbags, flood barriers, leaf blower, freezer, jackhammer, sponges, portable drains, explosives
- **Cars, motorboats, jet skis, an amphibious car and a giant duck** that make waves and get stuck in them
- **People** who walk, run from the water, call for help and can be rescued
- **Sandbox:** a tablet (Q) that creates water, tsunamis, vehicles, people, houses and everything else
- **Level editor:** shape the ground, pour water, place objects, test, export to a file
- **Command console** (`` ` `` or `/`) with 35 commands
- **34 languages** in the box. The rest are translated on the player's computer by the browser's own translator (Chrome 138 or newer), if it supports them

## Controls

| Key | What it does |
| --- | --- |
| W S A D, Space, C, Shift | move, jump, dive, run |
| Left and right mouse button | use the tool, and the other way round |
| 1–9 or the wheel | choose a tool |
| E | unclog, repair, open, pick up, rescue, get into a vehicle |
| Q, T | tablet and turning things (sandbox, editor) |
| G | fly (sandbox, or turned on in Admin) |
| V, L, F, R, H | vehicle camera, flashlight, full screen, restart, hide texts |

## Help

Translations, places, things and fixes are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) shows how to add each of them.

Most translations have not been checked by native speakers yet. If something sounds wrong, please correct `locales/<code>.json`.

## Po polsku

Gra z widokiem z oczu, w której wypompowujesz wodę z zalanych miejsc. Woda naprawdę płynie: leci po schodach, przerywa tamy, niesie liście do kratek i spycha auta.

- **Jak zagrać:** `npm install`, potem `npm run build` i otwórz `DrainSim.html`. Na laptopie z dwiema kartami graficznymi użyj `play.bat`, który uruchamia grę na mocniejszej.
- **Piaskownica:** wybierz „Plac zabaw z wodą” albo „Jezioro z łodziami” i naciśnij Q.
- **Edytor map:** zakładka Edytor w menu.
- **Admin:** pieniądze, latanie, pogoda i komendy (klawisz `` ` ``).

## Licence

[MIT](LICENSE). The built file contains [three.js](https://threejs.org) (MIT) and the [Figtree](https://github.com/erikdkennedy/figtree) font (SIL Open Font License 1.1). All models, textures and sounds are made by code in this repository.
