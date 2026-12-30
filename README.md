# Valheim Construct

Design a Valheim building in the browser, see where it would collapse, and get the shopping list before spending the iron.

## Use

Open <https://bborbe.github.io/valheim-construct/>, or download the repository and open `index.html` (`make open`), which also works offline.

The example files are in [`buildings/`](buildings): download one and open it in the app.

- Change the tower with the sliders. The 3D model, stability and materials update at once.
- Drag to turn, wheel to zoom, right-drag to move, hover to see a piece's support value.
- Tick **Edit pieces** to build freely, starting from a design, a file or **Clear all**. Click places a piece against the one under the mouse, right-click removes one, `R` turns by 22.5 degrees, Cmd/Ctrl+Z undoes. Pieces that would break turn red.
- **Copy link** copies the address, which always holds the building and every setting of the panel. Opening it shows the same thing. Nothing is stored on a server.
- **Save file** downloads the building. **Open file**, or dropping a file on the page, loads one.

Built-in designs: a house without iron (12x12 m stone base, 10x10 m walls), an open shelter (base, pillars and roof only), a pillar tower as high as stone and wood allow and a round tower with sliders. The file format holds any building.

## Building file

`<name>.valheim.json`, examples in `buildings/`:

```json
{
  "format": "valheim-building",
  "version": 1,
  "name": "Island tower",
  "pieces": [
    ["ironPole", 7.464, 1, -2, 90]
  ]
}
```

A piece is `[kind, x, y, z, turn]`: its centre in metres, with `y` up and the ground at 0, and its turn in degrees. The kinds are listed in `KINDS` in `model.js`. An optional `tower` object records the slider settings that produced the file.

## Support rules

Taken from `WearNTear.UpdateSupport` and `GetMaterialProperties` of the installed game, December 2026:

- A piece touching the ground has its material's maximum support.
- Otherwise it gets the best value a touching piece offers: `support * (1 - loss * distance)`, where distance is between the two centres plus 0.1 m. The loss blends from sideways to upward with the angle.
- Two supports 100 degrees or more apart are averaged, using the upward loss only.
- Below its material's minimum a piece breaks. Weight does not matter.

| Material | Max | Min | Loss up per m | Loss sideways per m |
|---|---|---|---|---|
| Wood | 100 | 10 | 1/8 | 1/5 |
| Core wood | 140 | 10 | 1/10 | 1/6 |
| Stone | 1000 | 100 | 1/8 | 1 |
| Iron-reinforced wood | 1500 | 20 | 1/13 | 1/13 |

## Limits

- Only the finished building is checked, not the order of building it. A stone ceiling tile that rests on nothing below holds only once both sides are in place, so put a temporary pillar under it.
- Pieces are plain boxes, and contact is a 0.1 m tolerance. Not yet checked against a building in the game.
- No stairs, doors or uneven ground. Roof pieces are drawn sloped, but their support uses the box around them.
- Stone floors are taken as 1 m thick. Costs of the thatch roof and the 2x1 wood wall are assumptions.
- Recipe costs come from community databases. The core wood cost of the 2 m log pole and beam is an assumption.

## Develop

`make test` runs the model tests (Node 20 or newer, no packages). Every merge to `master` deploys `index.html` and `model.js` to GitHub Pages.

## License

BSD 2-Clause, see [LICENSE](LICENSE).

This is an unofficial fan project. It is not affiliated with or endorsed by Iron Gate or Coffee Stain, and it contains no game files. Valheim is a trademark of its owner.
