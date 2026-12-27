# Fresh heroes and the hero gallery: where this stands (2026-12-27)

Unfinished work, saved as it was when it stopped. Nothing here is live. It sits on top of `claude/moving-town-hero` (PR 36).

## What was decided
- Every Farmhouse site opens on motion, not a photo. The opening should make an owner say "Damn, that's cool."
- Each site gets its own hero, written fresh. Finished heroes are saved to a gallery so people can pick another one.
- Verdict on the four starter scenes: **swarm** and **shield** are good and are the bar for fresh ones. **Lighthouse** is out. **Town** has cooled, so it should not be the default.

## What works
- `src/farmhouse-hero.js`: the brief for the model, code checks, a try-out in a real browser at computer and phone size, a score from a vision model (8 of 10 passes), one repair, then a fall back to a gallery scene.
- `farmhouse/hero/engine.js`: the shared base a fresh scene runs on, without access to the page.
- `test/farmhouse-hero.test.js`: its first six tests passed on their last run, including the browser one, which used the shield scene as a stand-in for a fresh hero.

## What is not done or not known
- No model has ever written a hero through this. Quality and cost are unmeasured.
- Budget: the $0.50 site limit is probably too small. The step holds back $0.12 for later checks and reserves the full price of 24,000 output tokens. At $15 per million output tokens that is about $0.36 plus the prompt. If it does not fit, the step skips itself.
- `FARMHOUSE_HERO_MODEL` is not set anywhere. Without it the step does nothing.
- The gallery picker (the "Change hero" button on /farmhouse and `POST /api/farmhouse/<id>/hero`) is written, but its test was stopped before a result was seen, and the dialog has never been opened in a browser. It is for admins only. Customers cannot pick yet.
- The full test suite and the sample site builds were not run on this version.
- The verdict above is not applied. The lighthouse and the town are still dealt to sites. The change belongs in `GALLERY` and `sceneFor` in `src/farmhouse-scene.js`, and tests there expect three different scenes per partner.
- Only a site's first design gets a fresh hero. The two extra designs use gallery scenes.
- No scene has been checked by the author on a real graphics card or phone.
