# Spider webs

**The look is built, and so is getting caught in one** ([ARCHITECTURE.md](ARCHITECTURE.md), “Caught in a spider’s web”). Joshua, December 28, 2026: "can we procedurally make realistic spider webs that look good, different patterns, and could cause the player to get stuck?" He saw the pictures on December 29 and wanted them in the game: the black widow and her tangle since v3.0.88. The other three patterns wait for those who spin them. To see one in the game's real world: `node scripts/webs.mjs <folder> wheel|tangle|loose|funnel [dew] [torn]`.

## What there is

**A web is a graph**: knots, and threads from knot to knot (`webs/contract.ts`). It follows from a seed and from what stands at its place, so it is the same on every phone and on the server, and no two are alike. A thread's number is its name for good. Everything goes by that graph and nothing else.

It is built in the order the spider builds it (`wheel.ts`, `tangle.ts`, `loose.ts`, `funnel.ts`), and then pulled tight (`net.ts`, `tight.ts`): every knot comes to where its threads hold one another. That is why a frame is bent inward at each spoke, and why a web gives in the right places when somebody hangs in it.

| Pattern | Whose | How it is made | How big, cm |
|---|---|---|---|
| wheel | *Argiope appensa*, the garden spider of Hawaiʻi | frame, 27 to 34 spokes, a hub with a free zone round it, one sticky spiral with more turns below than above, up to four white zigzags | 34 to 48 across |
| tangle | *Latrodectus*, the black widow | long threads from stone to stone, a close sheet on them, a tent of wool against the stone, and 20 to 34 feet straight down to the ground, sticky on their last 9 mm only | 13 to 20 across, 5 to 9 over the ground |
| loose | *Pholcus*, the cellar spider | long dry threads every which way, some of them a flat dome | 18 to 28 across |
| funnel | Agelenidae, the grass spiders | a close dry sheet, more cloth than threads (`Web.cloth`), with a tube at its edge whose mouth nothing runs over, and trip threads over it | 18 to 28 across |

**A place that suits** (`places.ts`): from a spot in the air it is felt in all directions what is near, on the same surfaces an ant walks on. A wheel wants a gap between plants; a tangle hangs beside or under stone or wood, with the ground on its open side; a loose one wants a corner. Most spots don't do.

**The look** (`WebView.ts`): one mesh and one draw for a whole web (two more for the cloth of a sheet with a funnel, `ClothView.ts`). A thread is never thinner than a dot of the screen, only fainter. It shines where sun, thread and eye stand right, so of a wheel always just a band, with the colours at its edges; what carries the web can be followed from end to end. Dew (0 to 1) sits on it as drops with the sky in them. It gives in the wind, hangs through a little, and a torn thread hangs from where it still holds. Far off every second thread goes and the others get stronger, and each is drawn with half as many triangles: a wheel takes 19,600 of them near by, 9,500 at three metres and 7,900 at six, and side by side nobody sees where that begins. At 8 to 14 times its width all of it goes.

## In the world

**Whose web hangs where** (`Spinners.ts`). Every spider that lives in a web (`spinners` in `data/webs.json`) has its seat as any animal has, and looks for a place round its home: at the rocks and trunks near by it is felt from outside what hangs over and what stands beside it (`seeks` in `places.ts`), on a ground that knows only what nobody can carry off (`SpinGround.ts`). So the same web hangs at the same place on every phone, whatever lies about there. **No place, no web and no spider**: of the homes of black widows that were tried, 16 of 17 had one on rocky ground, 21 of 23 in the forest, 7 of 9 at the start, 4 of 7 on the beach and 2 of 7 in grassland. A web may hang up to 8 m from the home of its seat: whoever wants to know whether a spider is there asks for its web, never how far off its home is.

**All of that in small steps** (`steps.ts`): looking for a place, building and pulling tight stop after every small piece and go on in the next frame, 1.2 ms in each, and 14 ms while the world is loading. However it is cut up, the same web comes out. A place is looked for from 12.5 m on, a web is built from 9.5 m on, awake from 6.5 m on, and drawn from 15 times its width on.

**As it is just now** (`WebsView.ts`). The picture follows the web's `Snare` and changes nothing in it. A thread that tears swings down; one that holds somebody runs to her and thins out as it is bitten through; a foot that has let go of the ground goes up with her. What the rest of the web gives to that is worked out for the eye alone, ten rounds in a frame (`Yielding.ts`). The knots lie in a small picture that the chip reads, so a web that moves costs some kilobytes in a frame. Every jolt runs through it as a wave (`swaying.ts`).

**For all rules a web stands still.** The wind, a jolt or somebody's weight have it somewhere else in the picture, by some millimetres; its spider, whoever hangs in it and what is put by go along with that (`WebsView.sways`), for the eye alone.

**Silk round somebody** (`BundlesView.ts`): strands round whoever still pulls at them, more of them with every throw, and a closed bundle for what hangs there for later, under a thread by two of its own. One draw for all of them.

**What she knows of one.** The crosshair on a thread within 40 cm says whose web it is, a closer look opens its card (what sort, how wide, how much of it is torn, who is caught in it), and her Antenna Sense lights up its threads as far as her feelers reach, those with glue the most. For her signals a web is the spot it hangs at.

**Dew** (`dew.ts`) comes in the last hours of a still, clear night and is gone by the middle of the morning. A strong trade wind, 25 km/h and more, keeps it away altogether, and of the mornings of the game's own weather one in three has hardly any; rain hangs its drops in it within minutes. Nobody sticks any less for it.

## What it costs

| | Threads | Triangles | Made, node here | Somebody hangs in it |
|---|---|---|---|---|
| wheel | 2,300 to 3,100 | 18,000 to 25,000 | 25 to 80 ms | 20 to 46 ms |
| tangle | 1,200 to 1,400 | 9,500 to 11,000 | 15 to 60 ms | 14 ms |
| loose | 700 to 1,200 | 5,000 to 10,000 | 5 to 23 ms | 11 ms |
| funnel | 1,600 to 1,900 | 12,500 to 15,000 | 7 to 20 ms | 9 ms |

Measured on a busy two-core machine, so the higher numbers are too high. Which threads thirty bodies touch: 0.02 ms. A phone should make one in 15 to 40 ms (a guess: nobody has tried), in pieces of less than 2 ms. To find a black widow's place takes 13 to 70 ms in about forty pieces. Drawing three webs takes 0.01 ms of a frame while nothing moves in them, and 0.5 to 1.4 ms while somebody hangs in one; how far a web has moved at one spot, 0.002 to 0.05 ms.

In the running game, in a browser on the same machine (its own code only; what the chip takes of a phone nobody has measured): on the way through 28 m of new country in twenty seconds, faster than any ant, 150 to 160 of 1200 frames had something to look for or to build, in most of them no more than 2 ms of it, 8 in the worst. To make a web ready to be drawn, once for each when she comes into sight of it, took 3.2 ms of one frame in the middle of 48 times, 0.7 at the least and 10 at the most; five others were at work on the machine. With three webs near, and with six of which four were drawn: under 0.1 ms in 95 of 100 frames. While she hung in one: under 0.4 ms. A widow's web was 8,700 of the 200,000 triangles of the picture.

## How the rest goes by this graph

- **Touching** (`touching.ts`, there already): which threads a body touches, where on each, and whether there is glue at that spot. It goes by the web as it was built.
- **Held** (`snare.ts`, there already). A sticky thread that touches her holds her, a dry one only bends. The more threads, the slower; from some number on she is caught.
- **Hanging in it** (`hung` in `tight.ts`, there already): whoever hangs is one more knot, and the threads that hold her go to her and on. A grown Worker weighs 0.2 where a spoke pulls 1.3.
- **The black widow's foot**: its glued end comes off the ground and the thread draws itself together with whoever sticks to it (`loose`). How high it lifts whom is a rule of the game (`lifts` in `data/webs.json`): one to three cm, the lighter the higher, and nobody over 3 mg. By the pulls as they are here, one foot lifts a quarter of a grown Worker two cm high, but a whole one only in 18 of 100 feet; the real ones are said to lift ants. Whether her weight or the pull of a foot is wrong here nobody has checked.
- **Tearing** is a list of thread numbers, and the only thing to be told and saved (`state.ts`, there already): nothing for a web that is whole. No number for "durability".
- **The spider notices** (`felt.ts`, there already): a jolt runs from the thread that was touched to the web's heart, along threads, weaker with every knot and every cm. In a wheel all spokes lead there, so she knows at once from where.
- **Walking** (`ways.ts`, and `hunters/mind/Climb.ts` for her body): she goes from knot to knot on dry threads, never on the spiral, and round by a stone only when it saves her a way. Her feet ask `ways.ts` for the nearest whole thread as well (`hunters/threads.ts`).
- **Mending**: a widow mends thread by thread, and so does everybody else so far; a real garden spider takes down her spiral and makes it anew every night. A web nobody lives in loses threads over days.
- **Not there yet**: wet threads that hold less; silk to harvest (whoever takes a thread tears it).

## Where the numbers come from

A web search found these, but showed only titles, and nobody here has read them. The numbers are what is commonly known of these spiders; before anybody relies on one it is to be checked here.

- *Argiope appensa*: "Orb-web design of garden spider Argiope appensa" (researchgate.net/publication/286122733); Kerr 1993, on its white zigzags on Guam (scholarspace.manoa.hawaii.edu/items/6e59b74f-a712-4886-acd3-622742f307a6); en.wikipedia.org/wiki/Argiope_appensa. Its relatives: *A. trifasciata* (doi.org/10.17582/journal.pjz/2017.49.3.855.860), *A. aurantia* (Witt 1969, "The Orb-Web during the Life of …", drpeterwitt.com). Why the hub is above the middle: Zschokke & Nakata (doi.org/10.1007/s00114-009-0609-7).
- *Latrodectus*: Sergi and others 2020, the web of *L. hesperus* (preferencefunctions.org); on the feet, sciencedirect.com S094420060400073X and PMC8631074; webs of its family, Benjamin & Zschokke (doi.org/10.1023/A:1021175507377).
- *Pholcus*: monaconatureencyclopedia.com/pholcus-phalangioides, en.wikipedia.org/wiki/Pholcidae. Grass spiders: mdc.mo.gov (field guide, grass spiders), en.wikipedia.org/wiki/Agelenidae. How thick silk is: PMC6937294.
