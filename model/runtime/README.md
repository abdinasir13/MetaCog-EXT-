# The on-device model's runtime

The extension reads text with the gte-small model. It runs the model with [ONNX Runtime](https://github.com/microsoft/onnxruntime) 1.31.1, built with only the operators this model uses. With the official build, the extension took up to 678 MB of memory with 300 tabs. The spec allows 300 MB.

| File | Holds |
|---|---|
| `gte-small.ort` | The model that `pnpm install` downloads, converted to the format this build reads. Its license is in [model/LICENSE](../LICENSE) |
| `ort-wasm-simd-threaded.wasm` | The runtime |
| `runtime.mjs` | The official `onnxruntime-web` script, joined with the script that loads the `.wasm` file. Background code in Chrome can't load that second script by itself. It also reads the model where it is, instead of copying it |
| `runtime.d.mts` | The types, taken from `onnxruntime-web` |
| `operators.config` | The operators and number types in the build |
| `build.py` | The script that makes all of the above, except the types |
| `LICENSE`, `ThirdPartyNotices.txt` | ONNX Runtime's license and the licenses of the code inside it. The extension ships both |

The tests in `tests/model-comparison/` and the accuracy check use the official `onnxruntime-web` and the downloaded model, not these files.

## Rebuild it

Rebuild it when the model changes or `onnxruntime-web` is updated. Dependabot can't update these files. You need Linux, Git, Python 3.13, CMake, Ninja, about 10 GB of disk space, and about 15 minutes.

1. Run `pnpm install` in this repo.
2. In an empty folder outside this repo, get the source and the Python packages. Use the version of `onnxruntime-web` in [package.json](../../package.json):

   ```sh
   git clone --depth 1 --branch v1.31.1 https://github.com/microsoft/onnxruntime source
   git -C source submodule update --init --depth 1 cmake/external/emsdk
   python3 -m venv python
   source python/bin/activate
   pip install flatbuffers==26.12.11 numpy==2.6.0 onnx==1.24.0 onnxruntime==1.32.0
   ```

3. Run the script from there, with the source folder as its argument:

   ```sh
   python <path to this repo>/model/runtime/build.py source
   ```

4. Follow "Check before done" in [CLAUDE.md](../../CLAUDE.md), with the accuracy check and the speed test. One unit test checks that this build and the official one give the same numbers.
