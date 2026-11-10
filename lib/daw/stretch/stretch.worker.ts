import { stretchChannels } from "./wsola";

export interface StretchRequest {
    id: number;
    channels: Float32Array[];
    sampleRate: number;
    ratio: number;
}

export interface StretchResponse {
    id: number;
    channels: Float32Array[];
}

// Stretching a long file takes a while, which would freeze the page.
self.onmessage = ({ data }: MessageEvent<StretchRequest>) => {
    const channels = stretchChannels(
        data.channels,
        data.sampleRate,
        data.ratio
    );
    const response: StretchResponse = { id: data.id, channels };

    // The options form, which the DOM's typings for `self` also accept.
    self.postMessage(response, {
        transfer: channels.map(({ buffer }) => buffer as ArrayBuffer),
    });
};
