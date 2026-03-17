# Windows Native Audio Capture (WASAPI Loopback)

This directory contains the C++ source for the Windows WASAPI loopback capture binary.

## Building

Requires Visual Studio 2019+ or MSVC Build Tools.

```powershell
cl /EHsc /O2 AudioCapture.cpp /link ole32.lib /out:stenovault-audio-capture.exe
```

Or with CMake:
```powershell
cmake -B build && cmake --build build --config Release
```

## How it works

1. Initializes COM and the Windows Audio Session API (WASAPI)
2. Gets the default audio render (output) endpoint
3. Activates an audio client in loopback mode
4. Captures system audio output as PCM samples
5. Resamples to target format (16kHz, mono, 16-bit) if needed
6. Writes raw PCM data to stdout

## Permissions

No special permissions are required on Windows for WASAPI loopback capture.
