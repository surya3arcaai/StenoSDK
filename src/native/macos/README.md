# macOS Native Audio Capture (ScreenCaptureKit)

This directory contains the Swift source for the native macOS system audio capture binary.

## Building

Requires Xcode 14+ and macOS 13+ SDK.

```bash
swiftc -o stenovault-audio-capture AudioCapture.swift -framework ScreenCaptureKit -framework CoreMedia -framework AVFoundation
```

## How it works

1. Uses `SCShareableContent` to enumerate available audio sources
2. Creates an `SCStream` with audio-only configuration
3. Captures system audio output as PCM samples
4. Writes raw PCM data (16kHz, mono, 16-bit signed LE) to stdout
5. Parent Electron process reads stdout as a data stream

## Permissions

The app needs **Screen Recording** permission in:
System Settings > Privacy & Security > Screen Recording

The Electron app's entitlements must include `com.apple.security.audio.capture`.
