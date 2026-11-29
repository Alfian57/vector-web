"""Compare the server tensor with vector-ai's PyTorch transform when its source is available."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/compare-plant-ai-preprocessing.py IMAGE_PATH")

    web_root = Path(__file__).resolve().parents[1]
    vector_ai_root = Path(os.environ.get("VECTOR_AI_SOURCE_DIR", web_root.parent / "vector-ai")).resolve()
    image_path = Path(sys.argv[1]).resolve()
    if not image_path.is_file():
        raise SystemExit(f"Image not found: {image_path}")

    with tempfile.TemporaryDirectory(prefix="vektor-ai-preprocess-") as temporary:
        tensor_path = Path(temporary) / "server-tensor.float32"
        subprocess.run(
            ["bun", "scripts/dump-plant-ai-tensor.ts", str(image_path), str(tensor_path)],
            cwd=web_root,
            check=True,
        )

        sys.path.insert(0, str(vector_ai_root / "src"))
        from dataset import build_transforms  # pylint: disable=import-outside-toplevel

        label_maps = json.loads(
            (web_root / "models" / "plant-disease" / "label_maps.json").read_text(encoding="utf-8")
        )
        image_size = int(label_maps["img_size"])
        _, eval_transform = build_transforms(image_size)
        with Image.open(image_path) as source:
            expected = eval_transform(ImageOps.exif_transpose(source).convert("RGB")).numpy().astype(np.float32).reshape(-1)
        actual = np.fromfile(tensor_path, dtype=np.float32)
        if actual.shape != expected.shape:
            raise SystemExit(f"Tensor shape mismatch: server={actual.shape}, pytorch={expected.shape}")

        difference = np.abs(actual - expected)
        summary = {
            "image": image_path.name,
            "tensorElements": int(actual.size),
            "maxAbsError": float(difference.max(initial=0.0)),
            "p99AbsError": float(np.quantile(difference, 0.99)),
            "meanAbsError": float(difference.mean()),
            "exactElementAgreement": float(np.mean(actual == expected)),
        }
        print(json.dumps(summary, indent=2))
        maximum = os.environ.get("PLANT_AI_PREPROCESS_MAX_ABS_ERROR")
        if maximum is not None and summary["maxAbsError"] > float(maximum):
            raise SystemExit(f"Preprocessing differs more than PLANT_AI_PREPROCESS_MAX_ABS_ERROR={maximum}")


if __name__ == "__main__":
    main()
