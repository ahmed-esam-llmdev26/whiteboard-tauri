export type Recording = {
    id: string;
    name: string;
    createdAt: number;
    duration: number;
    mime: string;
    blob: Blob;
};

let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let startedAt = 0;
let audioContext: AudioContext | null = null;
let mic: MediaStream | null = null;
let frame = 0;

export function isRecording(): boolean {
    return recorder !== null;
}

export function recordingSeconds(): number {
    return startedAt ? (performance.now() - startedAt) / 1000 : 0;
}

/** Records the board canvas, and the microphone too when the browser allows it. */
export async function startRecording(canvas: HTMLCanvasElement, withVoice: boolean): Promise<{ voice: boolean }> {
    // The board canvas is transparent where nothing is drawn, and a captured canvas shows that as
    // black. Copy each frame onto a white stage canvas so the recording looks like the board.
    const stage = document.createElement('canvas');
    stage.width = canvas.width;
    stage.height = canvas.height;
    const stageContext = stage.getContext('2d');
    const paintFrame = () => {
        if (!stageContext) return;
        if (stage.width !== canvas.width || stage.height !== canvas.height) {
            stage.width = canvas.width;
            stage.height = canvas.height;
        }
        stageContext.fillStyle = '#ffffff';
        stageContext.fillRect(0, 0, stage.width, stage.height);
        stageContext.drawImage(canvas, 0, 0);
        frame = requestAnimationFrame(paintFrame);
    };
    paintFrame();
    const video = stage.captureStream(30);
    let stream: MediaStream = video;
    let voice = false;
    if (withVoice) {
        try {
            mic = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioContext = new AudioContext();
            const destination = audioContext.createMediaStreamDestination();
            audioContext.createMediaStreamSource(mic).connect(destination);
            stream = new MediaStream([...video.getVideoTracks(), ...destination.stream.getAudioTracks()]);
            voice = true;
        } catch {
            stream = video;
        }
    }
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
            ? 'video/webm;codecs=vp8,opus'
            : 'video/webm';
    chunks = [];
    recorder = new MediaRecorder(stream, { mimeType: mime });
    recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
    recorder.start(1000);
    startedAt = performance.now();
    return { voice };
}

export function stopRecording(name: string): Promise<Recording> {
    const active = recorder;
    const duration = recordingSeconds();
    recorder = null;
    startedAt = 0;
    return new Promise((resolve, reject) => {
        if (!active) { reject(new Error('Not recording')); return; }
        active.onstop = () => {
            const blob = new Blob(chunks, { type: active.mimeType || 'video/webm' });
            cancelAnimationFrame(frame);
            mic?.getTracks().forEach((track) => track.stop());
            void audioContext?.close();
            mic = null;
            audioContext = null;
            resolve({ id: crypto.randomUUID(), name, createdAt: Date.now(), duration, mime: blob.type, blob });
        };
        active.stop();
    });
}
