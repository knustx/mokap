import os
from typing import Optional

import cv2
import requests
import torch
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from ultralytics import YOLO


# --- CONFIGURATION ---
load_dotenv()

YOLO_BASE_URL = os.getenv(
    "YOLO_BASE_URL",
    "https://huggingface.co/Ultralytics/YOLO11/resolve/main/",
)
YOLO_MODEL = os.getenv("YOLO_MODEL", "yolo11x-pose.pt")

MODEL_NAME = YOLO_MODEL
MODEL_URL = f"{YOLO_BASE_URL.rstrip('/')}/{MODEL_NAME}"


# --- 1. FORCE GPU & DOWNLOAD MODEL ---
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
print("\n🚀 SYSTEM CHECK:")
print(f"   - Processing Device: {DEVICE.upper()}")
if DEVICE == "cuda":
    print(f"   - GPU: {torch.cuda.get_device_name(0)}")


def _ensure_model_downloaded() -> None:
    """Ensure the YOLO model weights are available locally.

    This mirrors the original behavior from main.py, downloading the
    model from Hugging Face once if it is not already present.
    """

    if os.path.exists(MODEL_NAME):
        return

    print(f"   - Model '{MODEL_NAME}' not found locally.")
    print(f"   - Downloading from Hugging Face: {MODEL_URL}")

    try:
        response = requests.get(MODEL_URL, stream=True)
        response.raise_for_status()
        with open(MODEL_NAME, "wb") as f:
            total_downloaded = 0
            for chunk in response.iter_content(chunk_size=1024 * 1024):  # 1MB chunks
                if not chunk:
                    continue
                f.write(chunk)
                total_downloaded += len(chunk)
                print(
                    f"     ...downloaded {total_downloaded // (1024 * 1024)} MB",
                    end="\r",
                )
        print("\n   - ✅ Download complete.")
    except Exception as e:  # pragma: no cover - catastrophic failure path
        print(f"\n   - ❌ Download failed: {e}")
        print(
            f"   - Please manually download {MODEL_NAME} from HuggingFace and place it in this folder."
        )
        raise


def _load_model() -> YOLO:
    """Load the YOLO model onto the configured device.

    Separated into its own function to make the logic reusable and
    easier to test/migrate later.
    """

    print(f"   - Loading {MODEL_NAME} into memory...")
    try:
        model = YOLO(MODEL_NAME)
        model.to(DEVICE)
        print("   - ✅ Model loaded successfully.")
        return model
    except Exception as e:  # pragma: no cover - catastrophic failure path
        print(f"   - ❌ Error loading model: {e}")
        print("     (Make sure you have 'pip install --upgrade ultralytics')")
        raise


def _create_fastapi_app(model: YOLO) -> FastAPI:
    """Create and configure the FastAPI application.

    This contains all of the previous application logic that lived
    in main.py, including routes and shared state.
    """

    app = FastAPI()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    state = {
        "is_recording": False,
        "camera_index": 0,
        "frame_width": None,
        "frame_height": None,
        "yolo_config": {
            "base_url": YOLO_BASE_URL,
            "model": MODEL_NAME,
        },
    }

    class CameraConfig(BaseModel):
        camera_index: int = 0
        frame_width: Optional[int] = None
        frame_height: Optional[int] = None

    class YoloConfig(BaseModel):
        base_url: str
        model: str

    @app.get("/config/yolo", response_model=YoloConfig)
    def get_yolo_config() -> YoloConfig:
        return YoloConfig(**state["yolo_config"])

    @app.post("/config/yolo", response_model=YoloConfig)
    def update_yolo_config(config: YoloConfig) -> YoloConfig:
        nonlocal model
        global MODEL_NAME, MODEL_URL

        state["yolo_config"] = config.dict()
        MODEL_NAME = config.model
        MODEL_URL = f"{config.base_url.rstrip('/')}/{MODEL_NAME}"

        _ensure_model_downloaded()
        model = _load_model()

        return config

    def get_frames():
        cap = cv2.VideoCapture(state["camera_index"])

        # Optional: apply user-configured resolution if provided
        if state.get("frame_width"):
            cap.set(cv2.CAP_PROP_FRAME_WIDTH, state["frame_width"])
        if state.get("frame_height"):
            cap.set(cv2.CAP_PROP_FRAME_HEIGHT, state["frame_height"])

        while True:
            success, frame = cap.read()
            if not success:
                break

            # --- YOLO11 INFERENCE ---
            results = model(
                frame,
                device=DEVICE,
                conf=0.5,  # Confidence threshold
                iou=0.7,  # NMS threshold
                verbose=False,
            )

            # Plot results directly onto the frame
            annotated_frame = results[0].plot(kpt_radius=5)

            if state["is_recording"]:
                cv2.circle(annotated_frame, (50, 50), 20, (0, 0, 255), -1)
                cv2.putText(
                    annotated_frame,
                    "REC",
                    (80, 60),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    1,
                    (0, 0, 255),
                    2,
                )

            ret, buffer = cv2.imencode(".jpg", annotated_frame)
            frame_bytes = buffer.tobytes()

            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + frame_bytes + b"\r\n"
            )

        cap.release()

    @app.get("/stream")
    def video_feed():
        return StreamingResponse(
            get_frames(),
            media_type="multipart/x-mixed-replace; boundary=frame",
        )

    @app.post("/config/camera")
    def update_camera_config(config: CameraConfig):
        """Update backend camera settings from the frontend."""

        state["camera_index"] = config.camera_index
        state["frame_width"] = config.frame_width
        state["frame_height"] = config.frame_height

        return {
            "camera_index": state["camera_index"],
            "frame_width": state["frame_width"],
            "frame_height": state["frame_height"],
        }

    @app.post("/record/toggle")
    def toggle_recording():
        state["is_recording"] = not state["is_recording"]
        return {"status": "STARTED" if state["is_recording"] else "STOPPED"}

    return app


# Create the shared app instance for library users who just want an ASGI app.
_ensure_model_downloaded()
_model = _load_model()
app = _create_fastapi_app(_model)


def create_app() -> FastAPI:
    """Return the FastAPI application instance.

    This is the main entrypoint for external users of the library.
    """

    return app
