import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { initializeWasm } from '../src/SSRuntimeManager.js';
import { DirectInternalPlayer } from '../src/DirectInternalPlayer.js';
import { CONVERTER_WASM, RUNTIME_WASM, convert, sdkProject, textures } from './real-runtime.js';

// The events of the frame play() starts on wait until playback moves, so a
// character can be shown and kept waiting without a sound or a signal. Boots the
// real runtime, which holds them, and ticks it the way the renderers do: a
// player that is not ticking is not updated, and a held one is not asked.

const OVERALL = sdkProject('overall');

describe.skipIf(!existsSync(RUNTIME_WASM) || !existsSync(CONVERTER_WASM) || !existsSync(OVERALL))(
    'the events of the start frame',
    () => {
        beforeAll(async () => {
            await initializeWasm(readFileSync(RUNTIME_WASM));
        });

        async function load(pack: string) {
            const player = new DirectInternalPlayer(textures);
            player.bindResource((await convert(OVERALL)).get(`${pack}.ssab`)!);
            await player.prepareResources();
            player.setAnimation(player.animationNames[0]);
            /** One renderer tick; the frames whose events it reported. */
            const tick = (deltaMs = 0): number[] => {
                if (!player.isTicking) return [];
                const held = player.isHeld;
                player.update(deltaMs);
                if (held) return [];
                const manager = player.runtimeManager;
                return manager.capturePassedEvents().map(e => manager.getEventsOf(e)!.frameIndex());
            };
            const dt = 1000 / player.getFrameRate();
            // The first frame past the head that has events.
            player.setLoopCount(1);
            player.play();
            let keyed = 0;
            for (let i = 0; i < 1000 && keyed === 0; i++) keyed = tick(dt).find(f => f > 0) ?? 0;
            expect(keyed, `${pack} keys events past frame 0`).toBeGreaterThan(0);
            player.setLoopCount(-1);
            return { player, tick, dt, keyed };
        }

        describe.each(['UserData', 'Signal', 'Sound'])('%s', pack => {
            it('wait through a pause() straight after play(), and come once after resume()', async () => {
                const { player, tick, dt, keyed } = await load(pack);
                player.play(keyed);
                player.pause();
                for (let i = 0; i < 3; i++) expect(tick(dt)).toEqual([]);
                expect(player.getFrameNo()).toBe(keyed);

                player.resume();
                expect(tick()).toEqual([keyed]);
                // Where play() starts is no seek, so its sounds play, held or not.
                expect(player.isSeekLanding(keyed)).toBe(false);
                expect(tick()).toEqual([]);

                // Once reported, a later pause does not bring them back.
                player.pause();
                tick(dt);
                player.resume();
                expect(tick()).toEqual([]);
                player.destroy();
            }, 60_000);

            it('do not come after a stop() straight after play(); the next play() brings its own', async () => {
                const { player, tick, dt, keyed } = await load(pack);
                player.play(keyed);
                player.stop();
                for (let i = 0; i < 3; i++) expect(tick(dt)).toEqual([]);
                player.resume();
                expect(tick(dt)).toEqual([]);

                player.play(keyed);
                expect(tick()).toEqual([keyed]);
                expect(tick()).toEqual([]);
                player.destroy();
            }, 60_000);

            it('give way to a seek made while they wait, which is reported once', async () => {
                const { player, tick, keyed } = await load(pack);
                player.play();
                player.pause();
                player.setFrameNo(keyed);
                expect(tick()).toEqual([]);
                player.resume();
                expect(tick()).toEqual([keyed]);
                expect(tick()).toEqual([]);
                player.destroy();
            }, 60_000);
        });

        it('are not left over for an animation set up again while they wait', async () => {
            const { player, tick, dt, keyed } = await load('Signal');
            player.play(keyed);
            player.pause();
            player.bindResource((await convert(OVERALL)).get('Signal.ssab')!);
            await player.prepareResources();
            player.setAnimation(player.animationNames[0]);
            player.resume();
            expect(tick(dt)).toEqual([]);

            player.play(keyed);
            player.pause();
            expect(tick(dt)).toEqual([]);
            player.resume();
            expect(tick()).toEqual([keyed]);
            expect(tick()).toEqual([]);
            player.destroy();
        }, 60_000);
    },
);
