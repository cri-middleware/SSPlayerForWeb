import { expect, it } from 'vitest';
import { plugin_setting } from './plugin.builder.js';

/** The plugin as the builder holds it, with only what `getPluginTag` reads. */
function pluginWith(files: string[]): plugin_setting {
  const host = {
    pluginDir: 'plugin',
    fs: { exists: (p: string) => files.includes(p), path: { join: (...parts: string[]) => parts.join('/') } },
  };
  return Object.assign(Object.create(plugin_setting.prototype) as plugin_setting, { host });
}

it('starts the runtime and plays the imported sounds', () => {
  expect(pluginWith(['plugin/init.ks']).getPluginTag()).toBe(
    '[plugin name="ssplayer"]\n[ss_init soundsource="ssab"]\n',
  );
});

it('contributes nothing without the runtime', () => {
  expect(pluginWith([]).getPluginTag()).toBe('');
});
