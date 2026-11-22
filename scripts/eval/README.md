# Weighed-meal accuracy test (NUTRYOS photo logging)

Answers one question with numbers: **when the app is shown a photo of a meal, how close are the foods, weights and calories to what was really on the plate?** It can also compare two versions of the vision prompt on the same photos.

## What you do (about 3 minutes per meal)
1. Put the plate on a kitchen scale. Weigh each food **separately, cooked/as served**, and write the grams down (zero the scale between foods, or weigh the empty plate first). For packaged foods, copy kcal per 100 g from the label.
2. Take the photo the way you normally would for the app (overhead, whole plate in frame). Same lighting you eat in.
3. Copy `meals/example.manifest.json` to `meals/manifest.json` and add the meal: an id, the photo path (put photos in `meals/photos/`), and the weighed items. Aim for **30 meals** for a result worth trusting; 10 is a rough first look.
   Shortcut, no JSON editing: `node scripts/eval/add_meal.mjs --photo ~/Pictures/dinner.jpg --item "chicken breast, grilled=150" --item "protein bar=60@390" --note "overhead, daylight"` (copies the photo into `meals/photos/` and appends the meal; `name=grams`, or `name=grams@kcalPer100g` for labelled food).

## Run it
```
node scripts/eval/run_eval.mjs                      # old (the app's current prompt) vs anchorfree vs size, scored against your weights
node scripts/eval/run_eval.mjs --runs 3             # repeat each answer 3 times to see the run-to-run spread
node scripts/eval/run_eval.mjs --variants old,size,plate-ref,anchorfree,fewshot   # any prompts in prompts/ (first line '#mode: size' = count x size answers)
node scripts/eval/run_eval.mjs --manifest scripts/eval/meals/fixtures.manifest.json --no-truth   # prompt comparison on stock photos (NOT an accuracy result)
```
Needs Ollama running locally with `qwen2.5vl:3b` (the model the app's local path uses) and `ffmpeg`. Reports land in `scripts/eval/out/` (not committed).

## What the numbers mean
- **Item recall**: of the foods you weighed, how many the model named. **Item precision**: of the foods it named, how many were really there.
- **Gram error**: for each food it found, (its grams - your grams) / your grams. Mean *absolute* error says how far off; the *lean* says whether it over- or under-estimates.
- **Meal kcal error**: total calories from its items versus total from your weighed items, both worked out with the app's own NZ/AU food table (or your label kcal), so the error reflects what it saw and how much, not the food table.
- A food that is not in the table makes that meal's kcal figure "not scored" instead of guessing.

## Honest limits
- It measures the **local Ollama path**. The cloud (Gemini) path and the on-device path are not tested here.
- A handful of meals cannot separate a small improvement from luck. Use `--runs 3` and 30 meals before believing a difference of a few percent.
- Your photos stay on your machine: `meals/manifest.json`, `meals/photos/` and `out/` are git-ignored.
- `prompts/old.txt` is the app's current local prompt. The others are candidates: `plate-ref` (the plate/fork/hand + example-weights wording that was tried and reverted: it did not beat `old` on the diagnostics), `anchorfree` (old + a one-line plate hint), `fewshot` (example weights; worst), `size` (asks for count and small/medium/large only and turns that into grams from the food table).
