import Foundation
import ScreenCaptureKit
import CoreMedia
import AVFoundation

/// Captures system audio via ScreenCaptureKit and writes raw PCM to stdout.
///
/// Usage: stenovault-audio-capture --sample-rate 16000 --channels 1 --bit-depth 16
///
/// Requires macOS 13.0+ and Screen Recording permission.

@available(macOS 13.0, *)
class AudioCapture: NSObject, SCStreamDelegate, SCStreamOutput {
    let sampleRate: Int
    let channels: Int
    let bitDepth: Int
    private var stream: SCStream?
    private let outputHandle = FileHandle.standardOutput

    init(sampleRate: Int, channels: Int, bitDepth: Int) {
        self.sampleRate = sampleRate
        self.channels = channels
        self.bitDepth = bitDepth
        super.init()
    }

    func start() async throws {
        // Get shareable content (requires Screen Recording permission)
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)

        guard let display = content.displays.first else {
            fputs("Error: No displays found\n", stderr)
            exit(1)
        }

        // Configure for audio-only capture
        let config = SCStreamConfiguration()
        config.capturesAudio = true
        config.excludesCurrentProcessAudio = false
        config.sampleRate = sampleRate
        config.channelCount = channels

        // We don't need video, but SCStream requires a display filter
        config.width = 2
        config.height = 2
        config.minimumFrameInterval = CMTime(value: 1, timescale: 1) // 1 fps minimum

        let filter = SCContentFilter(display: display, excludingApplications: [], exceptingWindows: [])

        stream = SCStream(filter: filter, configuration: config, delegate: self)

        try stream?.addStreamOutput(self, type: .audio, sampleHandlerQueue: .global(qos: .userInteractive))
        try await stream?.startCapture()

        fputs("Audio capture started: \(sampleRate)Hz, \(channels)ch, \(bitDepth)bit\n", stderr)
    }

    func stop() async {
        try? await stream?.stopCapture()
        stream = nil
    }

    // MARK: - SCStreamOutput

    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio else { return }
        guard let blockBuffer = CMSampleBufferGetDataBuffer(sampleBuffer) else { return }

        let length = CMBlockBufferGetDataLength(blockBuffer)
        var data = Data(count: length)

        data.withUnsafeMutableBytes { rawBufferPointer in
            if let baseAddress = rawBufferPointer.baseAddress {
                CMBlockBufferCopyDataBytes(blockBuffer, atOffset: 0, dataLength: length, destination: baseAddress)
            }
        }

        // Convert Float32 samples from ScreenCaptureKit to Int16 PCM
        let float32Samples = data.withUnsafeBytes {
            Array(UnsafeBufferPointer<Float32>(
                start: $0.baseAddress?.assumingMemoryBound(to: Float32.self),
                count: length / MemoryLayout<Float32>.size
            ))
        }

        var pcmData = Data(capacity: float32Samples.count * 2)
        for sample in float32Samples {
            let clamped = max(-1.0, min(1.0, sample))
            let int16Value = Int16(clamped * Float32(Int16.max))
            var le = int16Value.littleEndian
            pcmData.append(Data(bytes: &le, count: 2))
        }

        outputHandle.write(pcmData)
    }

    // MARK: - SCStreamDelegate

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        fputs("Stream stopped with error: \(error.localizedDescription)\n", stderr)
        exit(1)
    }
}

// MARK: - Main

func parseArg(_ args: [String], _ name: String, default defaultValue: Int) -> Int {
    if let idx = args.firstIndex(of: name), idx + 1 < args.count {
        return Int(args[idx + 1]) ?? defaultValue
    }
    return defaultValue
}

if #available(macOS 13.0, *) {
    let args = CommandLine.arguments
    let sampleRate = parseArg(args, "--sample-rate", default: 16000)
    let channels = parseArg(args, "--channels", default: 1)
    let bitDepth = parseArg(args, "--bit-depth", default: 16)

    let capture = AudioCapture(sampleRate: sampleRate, channels: channels, bitDepth: bitDepth)

    // Handle SIGTERM for graceful shutdown
    signal(SIGTERM) { _ in
        fputs("\nStopping capture...\n", stderr)
        exit(0)
    }

    signal(SIGINT) { _ in
        fputs("\nStopping capture...\n", stderr)
        exit(0)
    }

    Task {
        do {
            try await capture.start()
        } catch {
            fputs("Failed to start capture: \(error.localizedDescription)\n", stderr)
            fputs("Ensure Screen Recording permission is granted in System Settings.\n", stderr)
            exit(1)
        }
    }

    // Keep the process running
    RunLoop.main.run()
} else {
    fputs("Error: macOS 13.0 or later is required for ScreenCaptureKit.\n", stderr)
    fputs("Use BlackHole virtual audio device as a fallback.\n", stderr)
    exit(1)
}
