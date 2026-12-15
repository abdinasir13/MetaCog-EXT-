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

4. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
5. Select **Load unpacked** and choose the `dist` folder inside `metacog`.
6. Open a new tab. It says "Your task graph will appear here". If Chrome asks whether to keep the change, choose **Keep it**.

After changing the code, run `pnpm run build` again and select the reload button on the extension's card.

## Run the checks

Download the test browser once:

```sh
pnpm exec playwright install --no-shell chromium
```

Then run:

```sh
pnpm run check
pnpm run build
pnpm run test:e2e
```

`check` runs formatting, lint, types, and unit tests. `test:e2e` tests the built extension in Chromium.

When a browser test fails, its trace is saved in `test-results/`. In CI, download it from the failed run's page within 7 days.
