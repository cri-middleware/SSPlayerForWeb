import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SSWebAudioManager } from '../src/SSWebAudioManager.js';

// What a name plays once a second pack has brought a sound under it. A decoded
// buffer is faked as the text it was decoded from.

describe('SSWebAudioManager, across packs', () => {
    let played: string[];
    const close = vi.fn(async () => {});
    let decodeAudioData: ReturnType<typeof vi.fn<(encoded: ArrayBuffer) => Promise<{ duration: number; text: string }>>>;
    const text = (encoded: ArrayBuffer): string => new TextDecoder().decode(encoded);
    const bytes = (content: string): Uint8Array => new TextEncoder().encode(content);

    beforeEach(() => {
        played = [];
        close.mockClear();
        decodeAudioData = vi.fn(async (encoded: ArrayBuffer) => ({ duration: 1, text: text(encoded) }));
        vi.stubGlobal('window', {
            AudioContext: class {
                state = 'running';
                currentTime = 0;
                close = close;
                decodeAudioData = decodeAudioData;
                createBufferSource() {
                    const source = {
                        buffer: null as { text: string } | null,
                        connect: () => {},
                        disconnect: () => {},
                        stop: () => {},
                        start: () => { played.push(source.buffer!.text); },
                    };
                    return source;
                }
            },
        });
        vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, arrayBuffer: async () => bytes(url).buffer })));
    });

    afterEach(() => vi.unstubAllGlobals());

    it('plays the file of the pack loaded last', async () => {
        const manager = new SSWebAudioManager();
        await manager.preload([{ name: 'voice', path: 'a/voice.mp3' }]);
        manager.play('voice');
        await manager.preload([{ name: 'voice', path: 'b/voice.mp3' }]);
        manager.play('voice');
        expect(played).toEqual(['a/voice.mp3', 'b/voice.mp3']);
    });

    it('tells embedded sounds apart by their bytes, though the path is the same', async () => {
        const manager = new SSWebAudioManager();
        await manager.preload([{ name: 'voice', path: 'voice.mp3', bytes: bytes('one') }]);
        await manager.preload([{ name: 'voice', path: 'voice.mp3', bytes: bytes('two') }]);
        manager.play('voice');
        expect(played).toEqual(['two']);
        expect(fetch).not.toHaveBeenCalled();
    });

    it('decodes once for the players that bring the same sound', async () => {
        const manager = new SSWebAudioManager();
        for (let i = 0; i < 3; i++) {
            await manager.preload([
                { name: 'step', path: 'a/step.mp3' },
                { name: 'hit', path: 'a/hit.mp3', bytes: bytes('hit') },
            ]);
        }
        expect(decodeAudioData).toHaveBeenCalledTimes(2);
    });

    it('keeps the later pack\'s sound when the earlier one finishes decoding after it', async () => {
        const manager = new SSWebAudioManager();
        let finishFirst = (): void => {};
        decodeAudioData.mockImplementationOnce((encoded) => new Promise((resolve) => {
            const first = { duration: 1, text: text(encoded) };
            finishFirst = () => resolve(first);
        }));
        const first = manager.preload([{ name: 'voice', path: 'voice.mp3', bytes: bytes('one') }]);
        await manager.preload([{ name: 'voice', path: 'voice.mp3', bytes: bytes('two') }]);
        finishFirst();
        await first;
        manager.play('voice');
        expect(played).toEqual(['two']);
    });

    it('gives its context back when closed, and plays nothing afterwards', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const manager = new SSWebAudioManager();
        await manager.preload([{ name: 'voice', path: 'a/voice.mp3' }]);
        // A sound still on its way: the browser refuses to decode on a closed context.
        decodeAudioData.mockRejectedValueOnce(new Error('closed'));
        const loading = manager.preload([{ name: 'late', path: 'a/late.mp3' }]);

        manager.close();
        manager.close();
        await loading;

        expect(close).toHaveBeenCalledOnce();
        expect(manager.play('voice')).toBeNull();
        expect(manager.play('late')).toBeNull();
        expect(played).toEqual([]);
        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });
});
