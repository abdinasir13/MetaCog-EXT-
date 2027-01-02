# MetaCog

A Chromium extension that shows open tabs as a graph, grouped into tasks by meaning. [The spec](docs/product-spec-v1.md) says what it does and in what order it's built.

## Load the extension

1. Install [Git](https://git-scm.com/downloads) and [Node 24.24.0](https://nodejs.org/dist/v24.24.0/).
2. Install pnpm:

   ```sh
   npm install --global pnpm@11.2.2
   ```

3. Get the code and build it. The repo is private, so Git may ask you to sign in to GitHub:

   ```sh
   git clone https://github.com/abdinasir13/MetaCog-EXT-.git metacog
   cd metacog
   pnpm install
   pnpm run build
   ```

   `pnpm install` also downloads the 35 MB on-device model from Hugging Face into `model/gte-small/`, and stops if a file isn't the expected one. To download it again, delete that folder and run `pnpm run download-model`.

4. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
5. Select **Load unpacked** and choose the `dist` folder inside `metacog`.
6. Open a new tab. It shows a node for each open tab. With no other tabs open, the graph is empty. If Chrome asks whether to keep the change, choose **Keep it**.

## Use the graph

- **Mouse:** point at a node to see its full title, and click it to go to that tab.
- **Keyboard:** from the address bar, press F6 until the page has focus, then Tab to enter the graph. That took three presses of F6 in Chromium on Windows. Move with the arrow keys, and press Enter or Space to go to the tab.

## After changing the code

Run `pnpm run build` again and select the reload button on the extension's card.

## Run the checks

Download the test browser once:

```sh
pnpm exec playwright install --no-shell chromium
```

Then run:

```sh
pnpm run check
pnpm run check:accuracy
pnpm run build
pnpm run test:e2e
```

`pnpm install` also sets up a pre-commit hook. It checks formatting and lint on staged files, and types across the project when code is staged. If one fails, the commit is refused.

`check` runs formatting, lint, the lint canary, types, and unit tests. `check:accuracy` groups the made-up sessions with the on-device model, and fails if accuracy is below 65%. `test:e2e` tests the built extension in Chromium.

`pnpm run bench` times the graph with 300 open tabs. It tests the built extension too, so build first. Results count only on the reference computer (spec section 5). Close other apps first, so they don't slow it down.

When a browser test fails, its trace is saved in `test-results/`. In CI, download it from the failed run's page within 7 days.
