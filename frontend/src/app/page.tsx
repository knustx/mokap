"use client";

import { useMemo, useState } from "react";

const DEFAULT_APP_CONFIG = {
  cameraMode: "single" as const,
  cameraCount: 1,
  // Backend camera configuration
  backendCameraIndex: 0,
  backendFrameWidth: 1280,
  backendFrameHeight: 720,
  rigPreset: "mediapipe" as const,
  rigScale: "meters" as const,
  exportFormat: "json" as const,
  exportFps: 60,
  exportRootMotion: true,
};

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

type AppConfig = typeof DEFAULT_APP_CONFIG;

type BackendStatus = "idle" | "toggling" | "error";

export default function Home() {
  const [isRecording, setIsRecording] = useState(false);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("idle");
  const [configOpen, setConfigOpen] = useState(false);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);

  const statusLabel = useMemo(() => {
    if (backendStatus === "toggling") {
      return "Talking to backend...";
    }
    if (backendStatus === "error") {
      return "Backend error";
    }
    if (isRecording) {
      return "Recording pose stream";
    }
    return "Ready";
  }, [backendStatus, isRecording]);

  async function toggleRecording() {
    try {
      setBackendStatus("toggling");
      const res = await fetch(`${BACKEND_URL}/record/toggle`, {
        method: "POST",
      });

      if (!res.ok) {
        throw new Error(`Backend responded with ${res.status}`);
      }

      const data: { status?: string } = await res.json();
      const recording = data.status === "STARTED";
      setIsRecording(recording);
      setBackendStatus("idle");
    } catch (err) {
      console.error("Failed to toggle recording", err);
      setBackendStatus("error");
    }
  }

  function updateConfig<K extends keyof AppConfig>(key: K, value: AppConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  function resetConfig() {
    setConfig(DEFAULT_APP_CONFIG);
  }

  async function applyConfig() {
    // For now this also logs locally for debugging.
    // eslint-disable-next-line no-console
    console.log("Updated moKap config:", config);

    try {
      const res = await fetch(`${BACKEND_URL}/config/camera`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          camera_index: config.backendCameraIndex,
          frame_width: config.backendFrameWidth,
          frame_height: config.backendFrameHeight,
        }),
      });

      if (!res.ok) {
        throw new Error(`Backend responded with ${res.status}`);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Failed to apply backend camera config", err);
    }
  }

  return (
    <div className="h-screen bg-slate-950 text-slate-100 overflow-hidden flex flex-col">
      {/* Title Bar */}
      <header className="flex items-center justify-between h-14 px-4 md:px-6 border-b border-slate-800 bg-slate-900/90 backdrop-blur z-20">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-sky-500/40">
            <div className="w-2 h-2 rounded-full bg-white/90 animate-pulse" />
          </div>
          <div className="flex flex-col leading-tight">
            <div className="flex items-baseline gap-1">
              <span className="font-black tracking-tight text-lg">
                mo<span className="text-sky-400">Kap</span>
              </span>
              <span className="text-[0.6rem] uppercase tracking-[0.2em] text-slate-400 hidden sm:inline">
                Motion Capture Lab
              </span>
            </div>
            <span className="text-[0.65rem] text-slate-400">
              Realtime AI-driven motion capture for games, film &amp; XR
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 md:gap-4">
          <div className="flex items-center gap-2 text-xs">
            {backendStatus === "toggling" ? (
              <div className="loader border-4 border-slate-800 border-t-sky-400 rounded-full w-5 h-5 animate-spin" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
            <span className={backendStatus === "error" ? "text-red-400" : "text-slate-200"}>
              {statusLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-slate-700 bg-slate-900/60 hover:bg-slate-800/80 text-slate-200 transition-colors"
          >
            <svg
              className="w-3.5 h-3.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            <span>Config</span>
          </button>

          <button
            type="button"
            onClick={toggleRecording}
            disabled={backendStatus === "toggling"}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-md font-semibold text-xs md:text-sm tracking-wide transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              isRecording
                ? "bg-slate-700 hover:bg-slate-600"
                : "bg-rose-600 hover:bg-rose-700"
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isRecording
                  ? "bg-rose-400 animate-ping"
                  : "bg-white"
              }`}
            />
            <span>{isRecording ? "Stop Recording" : "Record Motion"}</span>
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 flex flex-col md:flex-row gap-4 p-3 md:p-4 relative h-[calc(100vh-3.5rem)]">
        {/* Input feed from backend */}
        <section className="relative panel flex-1 md:w-1/2 flex flex-col overflow-hidden rounded-xl border border-slate-800/60 bg-gradient-to-b from-slate-900/80 to-slate-950">
          <div className="absolute top-3 left-3 z-10 bg-black/60 px-2.5 py-1 rounded-full text-[0.65rem] text-slate-200 font-mono tracking-tight border border-slate-700/80 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>INPUT: BACKEND POSE STREAM</span>
          </div>
          <div className="relative w-full h-full flex items-center justify-center bg-black">
            <img
              src={`${BACKEND_URL}/stream`}
              alt="Pose stream from backend"
              className="w-full h-full object-contain"
            />
          </div>
        </section>

        {/* 3D preview placeholder */}
        <section className="relative panel flex-1 md:w-1/2 flex flex-col overflow-hidden rounded-xl border border-slate-800/60 bg-gradient-to-b from-slate-900/80 to-slate-950">
          <div className="absolute top-3 left-3 z-10 bg-black/60 px-2.5 py-1 rounded-full text-[0.65rem] text-slate-200 font-mono tracking-tight border border-slate-700/80 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
            <span>OUTPUT: 3D SKELETON (COMING SOON)</span>
          </div>
          <div className="flex flex-1 items-center justify-center text-xs text-slate-400">
            <p className="max-w-xs text-center leading-relaxed">
              Three.js-based 3D skeleton visualization will go here. For now,
              you can monitor the pose stream on the left.
            </p>
          </div>
        </section>

        {/* Config backdrop */}
        {configOpen && (
          <button
            type="button"
            aria-label="Close configuration"
            onClick={() => setConfigOpen(false)}
            className="fixed inset-0 bg-black/40 z-30"
          />
        )}

        {/* Config panel */}
        <aside
          className={`fixed right-0 top-14 h-[calc(100vh-3.5rem)] w-full sm:w-80 md:w-96 bg-slate-950/98 border-l border-slate-800/80 shadow-[0_0_40px_rgba(15,23,42,0.95)] transition-transform duration-300 z-40 flex flex-col ${
            configOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/95">
            <div className="flex flex-col">
              <span className="text-xs font-semibold tracking-wide text-slate-200">
                Capture Configuration
              </span>
              <span className="text-[0.65rem] text-slate-500">
                Rig, cameras &amp; export pipeline
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConfigOpen(false)}
              className="p-1.5 rounded-md hover:bg-slate-800/80 text-slate-300"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <form className="flex-1 overflow-y-auto px-4 py-4 space-y-6 text-xs">
            {/* Multi-camera section */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-[0.7rem] font-semibold tracking-wide text-slate-300 uppercase">
                  Multi-camera setup
                </h2>
                <span className="text-[0.6rem] text-sky-400/80 border border-sky-500/40 rounded-full px-2 py-0.5">
                  Planned
                </span>
              </div>
              <p className="text-[0.65rem] text-slate-500 mb-2">
                Design your capture volume for single or multi-camera
                tracking. Current build uses a single backend stream; additional
                cameras are for future fusion pipelines.
              </p>
              <label className="flex flex-col gap-1 mb-2">
                <span className="text-[0.65rem] text-slate-300">Mode</span>
                <select
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                  value={config.cameraMode}
                  onChange={(e) =>
                    updateConfig(
                      "cameraMode",
                      e.target.value === "multi" ? "multi" : "single",
                    )
                  }
                >
                  <option value="single">Single camera</option>
                  <option value="multi">Multi camera (experimental)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 mb-2">
                <span className="text-[0.65rem] text-slate-300">
                  Expected cameras in rig
                </span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={config.cameraCount}
                  onChange={(e) =>
                    updateConfig(
                      "cameraCount",
                      Math.max(1, Math.min(8, Number(e.target.value) || 1)),
                    )
                  }
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
                <span className="text-[0.6rem] text-slate-500">
                  Used as a design hint for calibration UI and solver; actual
                  device selection will be implemented later.
                </span>
              </label>
              <div className="mt-3 border-t border-slate-800 pt-3 space-y-2">
                <h3 className="text-[0.65rem] font-semibold tracking-wide text-slate-300 uppercase">
                  Backend camera
                </h3>
                <label className="flex flex-col gap-1 mb-1">
                  <span className="text-[0.65rem] text-slate-300">
                    Device index
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={config.backendCameraIndex}
                    onChange={(e) =>
                      updateConfig(
                        "backendCameraIndex",
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                  <span className="text-[0.6rem] text-slate-500">
                    Index of the camera device used by the backend (OpenCV).
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.65rem] text-slate-300">
                      Width (px)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={config.backendFrameWidth}
                      onChange={(e) =>
                        updateConfig(
                          "backendFrameWidth",
                          Math.max(0, Number(e.target.value) || 0),
                        )
                      }
                      className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[0.65rem] text-slate-300">
                      Height (px)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={config.backendFrameHeight}
                      onChange={(e) =>
                        updateConfig(
                          "backendFrameHeight",
                          Math.max(0, Number(e.target.value) || 0),
                        )
                      }
                      className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                    />
                  </label>
                </div>
              </div>
            </section>

            {/* Rig section */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-[0.7rem] font-semibold tracking-wide text-slate-300 uppercase">
                  Base bone structure
                </h2>
              </div>
              <p className="text-[0.65rem] text-slate-500 mb-2">
                Choose the canonical skeleton definition that recordings should
                target. moKap will retarget raw landmarks into this rig.
              </p>
              <label className="flex flex-col gap-1 mb-2">
                <span className="text-[0.65rem] text-slate-300">Rig preset</span>
                <select
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                  value={config.rigPreset}
                  onChange={(e) =>
                    updateConfig("rigPreset", e.target.value as AppConfig["rigPreset"])
                  }
                >
                  <option value="mediapipe">MediaPipe 33 joint (default)</option>
                  <option value="unity-humanoid">Unity Humanoid-like</option>
                  <option value="ue-mannequin">Unreal Mannequin</option>
                  <option value="mixamo">Mixamo standard</option>
                  <option value="custom">Custom mapping (JSON profile)</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 mb-2">
                <span className="text-[0.65rem] text-slate-300">Scale</span>
                <select
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                  value={config.rigScale}
                  onChange={(e) =>
                    updateConfig("rigScale", e.target.value as AppConfig["rigScale"])
                  }
                >
                  <option value="meters">Meters (MediaPipe native)</option>
                  <option value="centimeters">Centimeters (UE/Unity-friendly)</option>
                </select>
              </label>
              <p className="text-[0.6rem] text-slate-500">
                Future versions can load rig profiles and joint maps per-engine;
                current build keeps internal skeleton units but tracks your
                desired target.
              </p>
            </section>

            {/* Export section */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-[0.7rem] font-semibold tracking-wide text-slate-300 uppercase">
                  Export
                </h2>
              </div>
              <p className="text-[0.65rem] text-slate-500 mb-2">
                Configure how recorded motion is exported for DCC tools and
                engines.
              </p>
              <label className="flex flex-col gap-1 mb-2">
                <span className="text-[0.65rem] text-slate-300">
                  Export format
                </span>
                <select
                  className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                  value={config.exportFormat}
                  onChange={(e) =>
                    updateConfig(
                      "exportFormat",
                      e.target.value as AppConfig["exportFormat"],
                    )
                  }
                >
                  <option value="json">JSON (raw landmarks)</option>
                  <option value="bvh">BVH (skeleton + animation)</option>
                  <option value="fbx">FBX (engine-friendly)</option>
                  <option value="gltf">glTF / GLB</option>
                  <option value="csv">CSV (per-frame values)</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.65rem] text-slate-300">Frame rate</span>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={config.exportFps}
                    onChange={(e) =>
                      updateConfig(
                        "exportFps",
                        Math.max(15, Math.min(240, Number(e.target.value) || 60)),
                      )
                    }
                    className="bg-slate-900 border border-slate-700 rounded-md px-2 py-1 text-[0.7rem] focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                </label>
                <label className="flex items-center gap-2 mt-4">
                  <input
                    type="checkbox"
                    checked={config.exportRootMotion}
                    onChange={(e) =>
                      updateConfig("exportRootMotion", e.target.checked)
                    }
                    className="w-3 h-3 text-sky-500 bg-slate-900 border-slate-700 rounded"
                  />
                  <span className="text-[0.65rem] text-slate-300">
                    Include root motion
                  </span>
                </label>
              </div>
              <p className="text-[0.6rem] text-slate-500">
                Right now only JSON export is implemented in the original
                prototype; this Next.js UI focuses on controlling recording via
                the backend.
              </p>
            </section>
          </form>

          <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between bg-slate-950/95">
            <button
              type="button"
              onClick={resetConfig}
              className="text-[0.65rem] text-slate-400 hover:text-slate-200"
            >
              Reset defaults
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={applyConfig}
                className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-[0.7rem] font-semibold text-white"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="px-3 py-1.5 rounded-md border border-slate-700 text-[0.7rem] text-slate-200 hover:bg-slate-800/80"
              >
                Close
              </button>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
