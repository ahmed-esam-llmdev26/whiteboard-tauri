/** Records a short voice note for one object. Audio only, nothing leaves the device. */
let recorder: MediaRecorder | null = null;
let stream: MediaStream | null = null;
let chunks: Blob[] = [];
let startedAt = 0;

export function isVoiceRecording(): boolean {
    return recorder !== null;
}

export async function startVoiceNote(): Promise<boolean> {
    if (recorder) return true;
    try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        chunks = [];
        startedAt = Date.now();
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        recorder.start();
        return true;
    } catch {
        stopVoiceTracks();
        recorder = null;
        return false;
    }
}

function stopVoiceTracks() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
}

export function stopVoiceNote(): Promise<{ blob: Blob; mime: string; duration: number } | null> {
    const active = recorder;
    if (!active) return Promise.resolve(null);
    const duration = Math.max(0.2, (Date.now() - startedAt) / 1000);
    return new Promise((resolve) => {
        active.onstop = () => {
            const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
            chunks = [];
            recorder = null;
            stopVoiceTracks();
            resolve({ blob, mime: blob.type, duration });
        };
        active.stop();
    });
}
