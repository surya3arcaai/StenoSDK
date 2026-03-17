/**
 * WASAPI Loopback Audio Capture for Windows
 *
 * Captures system audio output via WASAPI loopback mode and writes
 * raw PCM data (16kHz, mono, 16-bit signed LE) to stdout.
 *
 * Usage: stenovault-audio-capture.exe --sample-rate 16000 --channels 1 --bit-depth 16 --loopback
 *
 * Build: cl /EHsc /O2 AudioCapture.cpp /link ole32.lib
 */

#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <functiondiscoverykeys_devpkey.h>
#include <fcntl.h>
#include <io.h>
#include <stdio.h>
#include <signal.h>

#pragma comment(lib, "ole32.lib")

static volatile bool g_running = true;

void signalHandler(int) {
    g_running = false;
}

int parseArg(int argc, char* argv[], const char* name, int defaultValue) {
    for (int i = 1; i < argc - 1; i++) {
        if (strcmp(argv[i], name) == 0) {
            return atoi(argv[i + 1]);
        }
    }
    return defaultValue;
}

int main(int argc, char* argv[]) {
    signal(SIGTERM, signalHandler);
    signal(SIGINT, signalHandler);

    // Set stdout to binary mode
    _setmode(_fileno(stdout), _O_BINARY);

    int targetSampleRate = parseArg(argc, argv, "--sample-rate", 16000);
    int targetChannels = parseArg(argc, argv, "--channels", 1);
    int targetBitDepth = parseArg(argc, argv, "--bit-depth", 16);

    HRESULT hr;

    // Initialize COM
    hr = CoInitializeEx(NULL, COINIT_MULTITHREADED);
    if (FAILED(hr)) {
        fprintf(stderr, "Error: COM initialization failed (0x%08lx)\n", hr);
        return 1;
    }

    // Get default audio endpoint (render = output device)
    IMMDeviceEnumerator* pEnumerator = NULL;
    hr = CoCreateInstance(
        __uuidof(MMDeviceEnumerator), NULL, CLSCTX_ALL,
        __uuidof(IMMDeviceEnumerator), (void**)&pEnumerator
    );
    if (FAILED(hr)) {
        fprintf(stderr, "Error: Failed to create device enumerator (0x%08lx)\n", hr);
        CoUninitialize();
        return 1;
    }

    IMMDevice* pDevice = NULL;
    hr = pEnumerator->GetDefaultAudioEndpoint(eRender, eConsole, &pDevice);
    if (FAILED(hr)) {
        fprintf(stderr, "Error: No default audio output device found (0x%08lx)\n", hr);
        pEnumerator->Release();
        CoUninitialize();
        return 1;
    }

    // Activate audio client
    IAudioClient* pAudioClient = NULL;
    hr = pDevice->Activate(__uuidof(IAudioClient), CLSCTX_ALL, NULL, (void**)&pAudioClient);
    if (FAILED(hr)) {
        fprintf(stderr, "Error: Failed to activate audio client (0x%08lx)\n", hr);
        pDevice->Release();
        pEnumerator->Release();
        CoUninitialize();
        return 1;
    }

    // Get mix format
    WAVEFORMATEX* pwfx = NULL;
    hr = pAudioClient->GetMixFormat(&pwfx);
    if (FAILED(hr)) {
        fprintf(stderr, "Error: Failed to get mix format (0x%08lx)\n", hr);
        pAudioClient->Release();
        pDevice->Release();
        pEnumerator->Release();
        CoUninitialize();
        return 1;
    }

    fprintf(stderr, "Device format: %d Hz, %d channels, %d bits\n",
            pwfx->nSamplesPerSec, pwfx->nChannels, pwfx->wBitsPerSample);
    fprintf(stderr, "Target format: %d Hz, %d channels, %d bits\n",
            targetSampleRate, targetChannels, targetBitDepth);

    // Initialize in loopback mode
    REFERENCE_TIME hnsRequestedDuration = 10000000; // 1 second buffer
    hr = pAudioClient->Initialize(
        AUDCLNT_SHAREMODE_SHARED,
        AUDCLNT_STREAMFLAGS_LOOPBACK,
        hnsRequestedDuration, 0, pwfx, NULL
    );
    if (FAILED(hr)) {
        fprintf(stderr, "Error: Failed to initialize audio client in loopback mode (0x%08lx)\n", hr);
        CoTaskMemFree(pwfx);
        pAudioClient->Release();
        pDevice->Release();
        pEnumerator->Release();
        CoUninitialize();
        return 1;
    }

    // Get capture client
    IAudioCaptureClient* pCaptureClient = NULL;
    hr = pAudioClient->GetService(__uuidof(IAudioCaptureClient), (void**)&pCaptureClient);
    if (FAILED(hr)) {
        fprintf(stderr, "Error: Failed to get capture client (0x%08lx)\n", hr);
        CoTaskMemFree(pwfx);
        pAudioClient->Release();
        pDevice->Release();
        pEnumerator->Release();
        CoUninitialize();
        return 1;
    }

    // Start capture
    hr = pAudioClient->Start();
    if (FAILED(hr)) {
        fprintf(stderr, "Error: Failed to start capture (0x%08lx)\n", hr);
        pCaptureClient->Release();
        CoTaskMemFree(pwfx);
        pAudioClient->Release();
        pDevice->Release();
        pEnumerator->Release();
        CoUninitialize();
        return 1;
    }

    fprintf(stderr, "WASAPI loopback capture started\n");

    // Capture loop
    while (g_running) {
        Sleep(10); // ~100 callbacks per second

        UINT32 packetLength = 0;
        hr = pCaptureClient->GetNextPacketSize(&packetLength);
        if (FAILED(hr)) break;

        while (packetLength > 0 && g_running) {
            BYTE* pData = NULL;
            UINT32 numFramesAvailable = 0;
            DWORD flags = 0;

            hr = pCaptureClient->GetBuffer(&pData, &numFramesAvailable, &flags, NULL, NULL);
            if (FAILED(hr)) break;

            if (!(flags & AUDCLNT_BUFFERFLAGS_SILENT) && pData != NULL) {
                // Convert float32 to int16 and downsample if needed
                // Source format from WASAPI is typically float32
                int srcChannels = pwfx->nChannels;
                int srcSampleRate = pwfx->nSamplesPerSec;
                int bytesPerSrcSample = pwfx->wBitsPerSample / 8;
                bool srcIsFloat = (pwfx->wFormatTag == WAVE_FORMAT_IEEE_FLOAT) ||
                    (pwfx->wFormatTag == WAVE_FORMAT_EXTENSIBLE &&
                     bytesPerSrcSample == 4);

                // Simple conversion: take every Nth frame for downsampling
                int ratio = srcSampleRate / targetSampleRate;
                if (ratio < 1) ratio = 1;

                for (UINT32 i = 0; i < numFramesAvailable; i += ratio) {
                    float sample = 0.0f;

                    if (srcIsFloat) {
                        float* floatData = (float*)pData;
                        // Mix all source channels to mono
                        for (int ch = 0; ch < srcChannels && ch < 8; ch++) {
                            sample += floatData[i * srcChannels + ch];
                        }
                        sample /= srcChannels;
                    } else {
                        // 16-bit PCM source
                        short* shortData = (short*)pData;
                        for (int ch = 0; ch < srcChannels && ch < 8; ch++) {
                            sample += shortData[i * srcChannels + ch] / 32768.0f;
                        }
                        sample /= srcChannels;
                    }

                    // Clamp and convert to int16
                    if (sample > 1.0f) sample = 1.0f;
                    if (sample < -1.0f) sample = -1.0f;
                    short int16Sample = (short)(sample * 32767.0f);

                    fwrite(&int16Sample, sizeof(short), 1, stdout);
                }
                fflush(stdout);
            }

            hr = pCaptureClient->ReleaseBuffer(numFramesAvailable);
            if (FAILED(hr)) break;

            hr = pCaptureClient->GetNextPacketSize(&packetLength);
            if (FAILED(hr)) break;
        }
    }

    fprintf(stderr, "Stopping capture...\n");

    // Cleanup
    pAudioClient->Stop();
    pCaptureClient->Release();
    CoTaskMemFree(pwfx);
    pAudioClient->Release();
    pDevice->Release();
    pEnumerator->Release();
    CoUninitialize();

    return 0;
}
