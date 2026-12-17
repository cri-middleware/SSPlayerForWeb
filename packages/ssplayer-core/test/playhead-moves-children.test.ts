import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { initializeWasm } from '../src/SSRuntimeManager.js';
import { DirectInternalPlayer } from '../src/DirectInternalPlayer.js';
import { CONVERTER_WASM, RUNTIME_WASM, convert, sdkProject, textures } from './real-runtime.js';

// Nothing ticks a stopped or finished player, so whichever call moves its
// playhead has to take the synced instances and effects along, as setFrameNo()
// does. While playing, the next tick does it. Boots the real runtime, on the
// SDK's own fixtures.

const OVERALL = sdkProject('overall');
const FROM = 20;
const TO = 5;

async function load(name: string): Promise<DirectInternalPlayer> {
    const packs = await convert(OVERALL);
    const player = new DirectInternalPlayer(textures);
    player.setInstancePackProvider(pack => packs.get(`${pack}.ssab`));
    player.bindResource(packs.get(`${name}.ssab`)!);
    await player.prepareResources();
    player.setAnimation('anime_1');
    return player;
}

/** What a renderer would draw of the children: each instance, then each effect's particles. */
function picture(player: DirectInternalPlayer): unknown[] {
    player.runtimeManager.getFrameData(player.getDrawFrame());
    const instances = player.runtimeManager.getInstanceParts().map(p => {
        const child = player.getInstanceChild(p.partIndex)!;
        return [child.visible, child.player.getFrameNo()];
    });
    const effects = player.runtimeManager.getEffectParts().map(({ partIndex }) => {
        const plan = player.getEffectDrawPlan(partIndex);
        return plan ? Array.from(plan.bb!.bytes()).join() : null;
    });
    return [...instances, ...effects];
}

const STATES: Record<string, (player: DirectInternalPlayer) => void> = {
    paused: player => player.pause(),
    stopped: player => player.stop(),
    finished: player => {
        player.setLoopCount(1);
        player.play();
        for (let i = 0; i < 1000 && player.isPlaying; i++) player.update(1000 / player.getFrameRate());
        expect(player.isFinished).toBe(true);
    },
};

/** The calls that lay an animation on track 0, which stands at its head. */
const SWITCHES: Record<string, (player: DirectInternalPlayer) => void> = {
    'setTrackAnimation(0)': player => player.setTrackAnimation(0, 'anime_1'),
    'crossfade(0)': player => player.crossfade(0, 'anime_1', 200),
};

const MOVES: Record<string, (player: DirectInternalPlayer) => unknown> = {
    'setTrackFrame(0)': player => player.setTrackFrame(0, TO),
    "setSourceFrame() on track 0's main source": player => player.setSourceFrame(player.getTrackMainSource(0)!, TO),
    'setAnimationSection()': player => expect(player.setAnimationSection(TO, -1)).toBe(true),
    'setAnimationSectionByLabel()': player => expect(player.setAnimationSectionByLabel('_start', '_end', TO)).toBe(true),
};

describe.skipIf(!existsSync(RUNTIME_WASM) || !existsSync(CONVERTER_WASM) || !existsSync(OVERALL))(
    'moving the playhead takes the synced children along',
    () => {
        beforeAll(async () => {
            await initializeWasm(readFileSync(RUNTIME_WASM));
        });
        afterEach(() => {
            vi.restoreAllMocks();
        });

        /** A player played to FROM and put in `state`; 'playing' leaves it playing. */
        async function standing(pack: string, state: string): Promise<DirectInternalPlayer> {
            const player = await load(pack);
            player.play();
            for (let i = 0; i < FROM; i++) player.update(1000 / player.getFrameRate());
            STATES[state]?.(player);
            return player;
        }

        describe.each(Object.keys(STATES))('%s', state => {
            it.each(Object.keys(MOVES))('%s', async move => {
                for (const pack of ['Instance', 'Effect']) {
                    const reference = await standing(pack, state);
                    const before = picture(reference);
                    reference.setFrameNo(TO);
                    const expected = picture(reference);
                    // Fixture sanity: the move shows.
                    expect(expected, pack).not.toEqual(before);

                    const player = await standing(pack, state);
                    const playing = player.isPlaying;
                    MOVES[move](player);
                    expect(player.getFrameNo()).toBe(TO);
                    expect(picture(player), pack).toEqual(expected);

                    // It only moves: nothing starts, and no time passes after it.
                    expect(player.isPlaying).toBe(playing);
                    for (let i = 0; i < 10; i++) player.update(1000 / player.getFrameRate());
                    expect(picture(player), pack).toEqual(expected);
                    player.destroy();
                    reference.destroy();
                }
            }, 60_000);

            it.each(Object.keys(SWITCHES))('%s', async name => {
                for (const pack of ['Instance', 'Effect']) {
                    const reference = await standing(pack, state);
                    const before = picture(reference);
                    reference.setFrameNo(0);
                    const expected = picture(reference);
                    expect(expected, pack).not.toEqual(before);

                    const player = await standing(pack, state);
                    SWITCHES[name](player);
                    // The clock still runs after the end, so this one plays the
                    // animation laid there, and its next tick takes the children.
                    expect(player.isPlaying).toBe(state !== 'stopped');
                    if (state === 'finished') player.update(0);
                    expect(player.getFrameNo()).toBe(0);
                    expect(picture(player), pack).toEqual(expected);
                    if (state !== 'finished') {
                        for (let i = 0; i < 10; i++) player.update(1000 / player.getFrameRate());
                        expect(picture(player), pack).toEqual(expected);
                    }
                    player.destroy();
                    reference.destroy();
                }
            }, 60_000);

            it('steps the slots with no time, so an independent child stays where it is', async () => {
                for (const move of Object.values(MOVES)) {
                    const player = await standing('Instance', state);
                    const child = player.getInstanceChild(player.findPartIndex('INDEP_LOOP_INFINIT'))!;
                    const at = child.player.getFrameNo();
                    expect(at).toBeGreaterThan(0);
                    const step = vi.spyOn(Object.getPrototypeOf(child.slot.raw), 'step');
                    move(player);
                    expect(step).toHaveBeenCalled();
                    for (const call of step.mock.calls) expect(call[3]).toBe(0);
                    expect(child.player.getFrameNo()).toBe(at);
                    step.mockRestore();
                    player.destroy();
                }
            }, 60_000);

            it('leaves the children alone when the section is refused', async () => {
                const player = await standing('Instance', state);
                const before = picture(player);
                const frame = player.getFrameNo();
                const child = player.getInstanceChild(player.findPartIndex('INDEP_LOOP_INFINIT'))!;
                const step = vi.spyOn(Object.getPrototypeOf(child.slot.raw), 'step');
                vi.spyOn(console, 'warn').mockImplementation(() => {});
                expect(player.setAnimationSection(10, 5)).toBe(false);
                expect(player.setAnimationSectionByLabel('_start', '_start', 10, 5)).toBe(false);
                expect(player.setAnimationSectionByLabel('no such label', '_end')).toBe(false);
                expect(step).not.toHaveBeenCalled();
                expect(player.getFrameNo()).toBe(frame);
                expect(picture(player)).toEqual(before);
                player.destroy();
            }, 60_000);
        });

        describe('while playing', () => {
            it.each(Object.entries({ ...MOVES, ...SWITCHES }))('%s leaves the children to the next tick', async (_, move) => {
                const player = await load('Instance');
                player.play();
                const child = player.getInstanceChild(player.findPartIndex('INDEP_LOOP_INFINIT'))!;
                const step = vi.spyOn(Object.getPrototypeOf(child.slot.raw), 'step');
                move(player);
                expect(step).not.toHaveBeenCalled();
                player.update(1000 / player.getFrameRate());
                expect(step).toHaveBeenCalled();
                player.destroy();
            }, 60_000);

            // No tick comes after the stop, which has to do it instead.
            it.each(Object.entries({ ...MOVES, ...SWITCHES }))('%s, then stop() before the next tick', async (name, move) => {
                for (const pack of ['Instance', 'Effect']) {
                    const reference = await standing(pack, 'stopped');
                    const before = picture(reference);
                    reference.setFrameNo(name in SWITCHES ? 0 : TO);
                    const expected = picture(reference);
                    expect(expected, pack).not.toEqual(before);

                    const player = await standing(pack, 'playing');
                    const independent = pack === 'Instance'
                        ? player.getInstanceChild(player.findPartIndex('INDEP_LOOP_INFINIT'))!.player : null;
                    const at = independent?.getFrameNo();
                    move(player);
                    player.stop();
                    expect(player.getFrameNo()).toBe(reference.getFrameNo());
                    expect(picture(player), pack).toEqual(expected);
                    expect(independent?.getFrameNo()).toBe(at);
                    player.destroy();
                    reference.destroy();
                }
            }, 60_000);

            it('starts an independent child no earlier than play() alone does', async () => {
                const firstTicks = async (move?: (player: DirectInternalPlayer) => void) => {
                    const player = await load('Instance');
                    const child = player.getInstanceChild(player.findPartIndex('INDEP_LOOP_INFINIT'))!;
                    player.play();
                    move?.(player);
                    const frames: number[] = [];
                    for (let i = 0; i < 5; i++) {
                        player.update(1000 / player.getFrameRate());
                        frames.push(child.player.getFrameNo());
                    }
                    player.destroy();
                    return frames;
                };
                const expected = await firstTicks();
                expect(expected.at(-1)).toBeGreaterThan(0);
                for (const [name, move] of Object.entries(SWITCHES)) expect(await firstTicks(move), name).toEqual(expected);
                expect(await firstTicks(player => player.setAnimationSection(0, -1))).toEqual(expected);
            }, 60_000);
        });

        it('leaves them alone when another track or source is moved', async () => {
            const player = await standing('Instance', 'stopped');
            player.setTrackAnimation(1, 'anime_1');
            const added = player.addTrackSource(0, 'anime_1', 0.5);
            const before = picture(player);
            player.setTrackFrame(1, TO);
            player.setSourceFrame(player.getTrackMainSource(1)!, TO);
            player.setSourceFrame(added, TO);
            player.crossfade(1, 'anime_1', 200);
            expect(picture(player)).toEqual(before);
            player.destroy();
        }, 60_000);
    },
);
