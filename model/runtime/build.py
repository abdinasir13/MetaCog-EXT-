import os
import shutil
import subprocess
import sys
from pathlib import Path

import onnxruntime

here = Path(__file__).resolve().parent
repo = here.parent.parent
source = Path(sys.argv[1]).resolve()
build = source.parent / "build"
models = source.parent / "models"
operators = here / "operators.config"
glue_name = "ort-wasm-simd-threaded"


def convert_model():
    models.mkdir(exist_ok=True)
    converted = models / "gte-small.ort"
    options = onnxruntime.SessionOptions()
    options.graph_optimization_level = (
        onnxruntime.GraphOptimizationLevel.ORT_ENABLE_EXTENDED
    )
    options.optimized_model_filepath = str(converted)
    options.add_session_config_entry("session.save_model_format", "ORT")
    onnxruntime.InferenceSession(
        str(repo / "model/gte-small/model_quantized.onnx"),
        options,
        providers=["CPUExecutionProvider"],
    )
    shutil.copyfile(converted, here / converted.name)


def list_operators():
    run(
        "tools/python/create_reduced_build_config.py",
        *["-f", "ORT", "-t", str(models), str(operators)],
    )
    lines = operators.read_text().splitlines(keepends=True)
    operators.write_text("".join(line for line in lines if not line.startswith("#")))


def build_runtime():
    root = ["--allow_running_as_root"] if os.name == "posix" and os.getuid() == 0 else []
    run(
        "tools/ci_build/build.py",
        *["--build_dir", str(build), "--config", "Release"],
        *["--build_wasm", "--target", "onnxruntime_webassembly"],
        *["--enable_wasm_simd", "--enable_wasm_threads"],
        *["--disable_wasm_exception_catching", "--disable_rtti"],
        *["--minimal_build", "extended"],
        *["--include_ops_by_config", str(operators)],
        *["--enable_reduced_operator_type_support"],
        *["--skip_tests", "--skip_submodule_sync", "--parallel"],
        *["--cmake_generator", "Ninja", *root],
    )
    wasm = f"{glue_name}.wasm"
    shutil.copyfile(build / "Release" / wasm, here / wasm)
    (here / wasm).chmod(0o644)


def join_scripts():
    glue = (build / "Release" / f"{glue_name}.mjs").read_text()
    glue, _ = split_once(glue, "export default ortWasmThreaded;")
    script = (repo / "node_modules/onnxruntime-web/dist/ort.wasm.min.mjs").read_text()
    script, _ = split_once(script, "//# sourceMappingURL=")
    script = always_use(glue_function="ortWasmThreaded", script=script)
    script = read_model_in_place(script)
    (here / "runtime.mjs").write_text(f"{script.rstrip()}\n{glue.rstrip()}\n")


def always_use(glue_function, script):
    find_glue = "cn=void 0,mn=async(e,t,n,o)=>{"
    return f"{find_glue}return[void 0,{glue_function}];".join(
        split_once(script, find_glue)
    )


def read_model_in_place(script):
    options = "let t=e.extra.session;"
    script = f'{options}t.use_ort_model_bytes_for_initializers="1",'.join(
        split_once(script, options)
    )
    return "finally{".join(split_once(script, "finally{r._free(n),"))


def run(script, *arguments):
    subprocess.run([sys.executable, script, *arguments], cwd=source, check=True)


def split_once(text, separator):
    parts = text.split(separator)
    if len(parts) != 2:
        sys.exit(f"Expected {separator!r} once, found it {len(parts) - 1} times")
    return parts


convert_model()
list_operators()
build_runtime()
join_scripts()
for notice in ["LICENSE", "ThirdPartyNotices.txt"]:
    shutil.copyfile(source / notice, here / notice)
