import torch
import cv2
import uvicorn
import os
import requests
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from ultralytics import YOLO

# --- CONFIGURATION ---
# We use the 'resolve/main' format which is the direct download link for Hugging Face
MODEL_NAME = "yolo11x-pose.pt" 
MODEL_URL = f"https://huggingface.co/Ultralytics/YOLO11/resolve/main/{MODEL_NAME}"

# --- 1. FORCE GPU & DOWNLOAD MODEL ---
DEVICE = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f"\n🚀 SYSTEM CHECK:")
print(f"   - Processing Device: {DEVICE.upper()}")
if DEVICE == 'cuda':
    print(f"   - GPU: {torch.cuda.get_device_name(0)}")

# Manual Download from Hugging Face
if not os.path.exists(MODEL_NAME):
    print(f"   - Model '{MODEL_NAME}' not found locally.")
    print(f"   - Downloading from Hugging Face: {MODEL_URL}")
    try:
        response = requests.get(MODEL_URL, stream=True)
        response.raise_for_status()
        with open(MODEL_NAME, 'wb') as f:
            total_downloaded = 0
            # Download in chunks to handle the large file size
            for chunk in response.iter_content(chunk_size=1024 * 1024): # 1MB chunks
                if chunk:
                    f.write(chunk)
                    total_downloaded += len(chunk)
                    print(f"     ...downloaded {total_downloaded // (1024*1024)} MB", end='\r')
        print(f"\n   - ✅ Download complete.")
    except Exception as e:
        print(f"\n   - ❌ Download failed: {e}")
        print(f"   - Please manually download {MODEL_NAME} from HuggingFace and place it in this folder.")
        exit() # Stop the server if we can't get the model

# --- 2. INITIALIZE YOLO11 ---
print(f"   - Loading {MODEL_NAME} into memory...")
try:
    model = YOLO(MODEL_NAME) 
    model.to(DEVICE)
    print("   - ✅ Model loaded successfully.")
except Exception as e:
    print(f"   - ❌ Error loading model: {e}")
    print("     (Make sure you have 'pip install --upgrade ultralytics')")
    exit()

# --- 3. FASTAPI SERVER ---
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

state = {
    "is_recording": False,
    "camera_index": 0
}

def get_frames():
    cap = cv2.VideoCapture(state["camera_index"])
    
    # Optional: Force higher resolution if your camera supports it
    # cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    # cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    while True:
        success, frame = cap.read()
        if not success:
            break

        # --- YOLO11 INFERENCE ---
        # conf=0.5: Confidence threshold
        # iou=0.7:  NMS threshold to remove overlapping boxes
        # verbose=False: Keep the terminal clean
        results = model(frame, device=DEVICE, conf=0.5, iou=0.7, verbose=False)
        
        # Plot results directly onto the frame
        # kpt_radius=5 makes the skeleton joints easier to see
        annotated_frame = results[0].plot(kpt_radius=5)

        if state["is_recording"]:
            cv2.circle(annotated_frame, (50, 50), 20, (0, 0, 255), -1) 
            cv2.putText(annotated_frame, "REC", (80, 60), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 255), 2)

        ret, buffer = cv2.imencode('.jpg', annotated_frame)
        frame_bytes = buffer.tobytes()
        
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

    cap.release()

@app.get("/stream")
def video_feed():
    return StreamingResponse(get_frames(), media_type="multipart/x-mixed-replace; boundary=frame")

@app.post("/record/toggle")
def toggle_recording():
    state["is_recording"] = not state["is_recording"]
    return {"status": "STARTED" if state["is_recording"] else "STOPPED"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)