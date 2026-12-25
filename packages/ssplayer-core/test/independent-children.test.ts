import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initializeWasm } from '../src/SSRuntimeManager.js';
import { DirectInternalPlayer } from '../src/DirectInternalPlayer.js';
import { CONVERTER_WASM, RUNTIME_WASM, convert, sdkProject, textures } from './real-runtime.js';

// An independently played instance or effect runs on its own clock, but only
// while the top animation plays: the slot moves it by whatever time it is
// handed, so the player has to hand it 0 under a pause, a stop or the end of
// track 0. Boots the real runtime, on the SDK's own fixtures, since what moves
// a child is the runtime's slot.

const OVERALL = sdkProject('overall');

async function load(name: string): Promise<DirectInternalPlayer> {
    const packs = await convert(OVERALL);
    const player = new DirectInternalPlayer(textures);
    player.setInstancePackProvider(pack => packs.get(`${pack}.ssab`));
    player.bindResource(packs.get(`${name}.ssab`)!);
    await player.prepareResources();
    player.setAnimation('anime_1');
    return player;
}

const children = (player: DirectInternalPlayer) =>
    player.runtimeManager.getInstanceParts().map(p => player.getInstanceChild(p.partIndex)!);
const frames = (player: DirectInternalPlayer) => children(player).map(c => c.player.getFrameNo());
/** The fixture's child that loops forever on its own clock; the others end. */
const independent = (player: DirectInternalPlayer) =>
    player.getInstanceChild(player.findPartIndex('INDEP_LOOP_INFINIT'))!;

/** Every effect plan the frame draws, hashed. */
function plans(player: DirectInternalPlayer): number[] {
    player.runtimeManager.getFrameData(player.getDrawFrame());
    return player.runtimeManager.getEffectParts().map(({ partIndex }) => {
        const plan = player.getEffectDrawPlan(partIndex);
        if (!plan) return -1;
        let h = 0x811c9dc5;
        for (const byte of plan.bb!.bytes()) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
        return h;
    });
}

/** What of the children shows: each instance, then each effect's particles. */
const picture = (player: DirectInternalPlayer) => [...children(player).map(c => c.visible), ...plans(player)];

describe.skipIf(!existsSync(RUNTIME_WASM) || !existsSync(CONVERTER_WASM) || !existsSync(OVERALL))(
    'independently played children',
    () => {
        beforeAll(async () => {
            await initializeWasm(readFileSync(RUNTIME_WASM));
        });

        it.each(['Instance', 'Effect'])('%s: a play() from a listener shows its children once they are settled', async (name) => {
            const player = await load(name);
            player.play();
            player.update(0);
            const first = picture(player);

            player.setLoopCount(1);
            player.update(100_000);
            expect(player.pollPlaybackEvents().finished).toBe(true);
            player.play(); // what a finish listener does
            expect(picture(player)).not.toEqual(first);
            player.settleChildren();
            expect(picture(player)).toEqual(first);

            // Nothing is left for the next call to do over.
            player.update(1000 / player.getFrameRate());
            const moved = picture(player);
            player.settleChildren();
            expect(picture(player)).toEqual(moved);
            player.destroy();
        });

        const start = async (name = 'Instance') => {
            const player = await load(name);
            const dt = 1000 / player.getFrameRate();
            const tick = (n = 1) => { for (let i = 0; i < n; i++) player.update(dt); };
            player.play();
            return { player, tick };
        };

        it('hold under a pause and carry on from there', async () => {
            const { player, tick } = await start();
            tick(5);
            const child = independent(player);
            const running = child.player.getFrameNo();
            tick();
            const step = child.player.getFrameNo() - running;
            expect(step).toBeGreaterThan(0);

            player.pause();
            const held = frames(player);
            tick(10);
            expect(frames(player)).toEqual(held);
            // Nothing for a renderer to rebuild either.
            expect(player.childrenMoved).toBe(false);

            const at = child.player.getFrameNo();
            player.resume();
            tick();
            expect(child.player.getFrameNo() - at).toBeCloseTo(step, 3);
            player.destroy();
        }, 60_000);

        it('move on the tick the animation finishes on, and hold after it, though another track plays on', async () => {
            const { player, tick } = await start();
            player.setLoopCount(1);
            player.play();
            player.setTrackAnimation(1, 'anime_1');
            player.setTrackLoopCount(1, 0);
            tick(5);
            const child = independent(player);
            let before = NaN;
            for (let i = 0; player.isPlaying; i++) {
                expect(i).toBeLessThan(1000);
                before = child.player.getFrameNo();
                tick();
            }
            expect(player.isFinished).toBe(true);
            expect(child.player.getFrameNo()).not.toBe(before);

            const last = child.player.getFrameNo();
            expect(player.isTicking).toBe(true);
            tick(10);
            expect(child.player.getFrameNo()).toBe(last);
            player.destroy();
        }, 60_000);

        it('hold an effect under a pause', async () => {
            const { player, tick } = await start('Effect');
            tick(20);
            player.pause();
            const held = plans(player);
            expect(held.some(h => h !== -1)).toBe(true);
            tick(10);
            expect(plans(player)).toEqual(held);
            player.resume();
            tick(10);
            expect(plans(player)).not.toEqual(held);
            player.destroy();
        }, 60_000);

        // Nothing ticks an animation that has only been selected.
        describe('setAnimation() without play()', () => {
            it.each(['Instance', 'Effect'])('shows the picture play() starts from: %s', async name => {
                const reference = await start(name);
                reference.player.update(0);
                const expected = picture(reference.player);
                expect(expected.some(v => v !== false && v !== -1)).toBe(true);

                const player = await load(name);
                expect(player.isPlaying).toBe(false);
                expect(picture(player)).toEqual(expected);
                expect(frames(player)).toEqual(frames(reference.player));

                // It is only a picture: play() starts the children over, as ever.
                player.play();
                player.update(0);
                for (let i = 0; i < 30; i++) {
                    player.update(1000 / player.getFrameRate());
                    reference.player.update(1000 / player.getFrameRate());
                }
                expect(frames(player)).toEqual(frames(reference.player));
                expect(picture(player)).toEqual(picture(reference.player));
                player.destroy();
                reference.player.destroy();
            }, 60_000);

            it('shows the children whose packs arrive after it', async () => {
                const reference = await start();
                reference.player.update(0);

                const packs = await convert(OVERALL);
                const player = new DirectInternalPlayer(textures);
                player.setInstancePackProvider(pack => packs.get(`${pack}.ssab`));
                player.bindResource(packs.get('Instance.ssab')!);
                const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
                player.setAnimation('anime_1');
                await player.prepareResources();
                await new Promise(resolve => setTimeout(resolve, 0));
                warn.mockRestore();
                expect(picture(player)).toEqual(picture(reference.player));
                player.destroy();
                reference.player.destroy();
            }, 60_000);
        });

        // play() resets the slots, and a reset slot shows nothing until it steps.
        describe.each(['pause', 'stop'] as const)('%s() straight after play()', how => {
            it.each([
                ['before anything has played', 0],
                ['from the middle', 20],
                ['from the start frame', -1],
            ])('leaves the first picture up, %s', async (_, ticks) => {
                for (const name of ['Instance', 'Effect']) {
                    // What a player that goes on playing shows first.
                    const reference = await start(name);
                    reference.player.update(0);
                    const expected = picture(reference.player);
                    const expectedFrames = frames(reference.player);
                    expect(expected.some(v => v !== false && v !== -1)).toBe(true);

                    const { player, tick } = await start(name);
                    if (ticks > 0) tick(ticks);
                    if (ticks < 0) player.update(0);
                    player.play();
                    player[how]();
                    tick(3);
                    expect(picture(player), name).toEqual(expected);
                    expect(frames(player), name).toEqual(expectedFrames);
                    player.destroy();
                    reference.player.destroy();
                }
            }, 60_000);
        });
    },
);
