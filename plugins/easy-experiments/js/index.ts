import { patchAccounts, unpatchAccounts } from './experiments/account-switcher';
import { getModules } from '@valenced/modules/finders';
import { withProps } from '@valenced/modules/finders/filters'
import { Platform } from "react-native";
import SettingsComponent from './settings';
import { DefaultSettings } from './shared';
import type { Settings } from './shared';

const experimentLib = [
  overrideExperiment,
];

declare module '@valenced/plugins/types' {
	interface UnscopedPluginApi {
	  experiments: typeof experimentLib
	}
}

export default plugin<{ jsonStorage: Settings }>({
  jsonStorage: { load: true, default: DefaultSettings },
  async start({ cleanup, jsonStorage, decorate }) {
    if (jsonStorage.cache?.accountSwitcher ?? DefaultSettings.accountSwitcher) {
      patchAccounts();
    };
    if ((jsonStorage.cache?.animatedKeyboard ?? DefaultSettings.animatedKeyboard) && Platform.OS == "android") {
      overrideExperiment("2025-08-animated-keyboard-android", 1);
    };

    cleanup(
      jsonStorage.subscribe(update => {
        if (update.animatedKeyboard !== undefined && Platform.OS == "android") {
          overrideExperiment("2025-08-animated-keyboard-android", update.animatedKeyboard ? 1 : null);
        };
      }),
    );

    decorate(plugin => {
      plugin.api.unscoped.experiments = experimentLib;
		})
  },
  async stop() {
    unpatchAccounts();
    if (Platform.OS == "android") {
      overrideExperiment("2025-08-animated-keyboard-android", null);
    };
  },
  SettingsComponent,
});

export function overrideExperiment(experiment:string, override:number|null) {
  getModules(withProps('overrideBucket'), exports => {
    exports.overrideBucket("apex", experiment, override)
  });
};
