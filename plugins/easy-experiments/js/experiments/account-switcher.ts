import { getStore } from '@valenced/discord/flux';
import { getModules } from '@valenced/modules/finders';
import { withProps } from '@valenced/modules/finders/filters';
import { after } from '@valenced/patcher';

const patches: (() => void)[] = [];
let multiAccountStore: object | undefined;
let multiAccounts: any;

// this isnt really an experiment since they removed it
export function patchAccounts() {
  getModules(withProps('getCanUseMultiAccountMobile'), exports => {
    multiAccounts = exports;
    patches.push(
      after(multiAccounts, 'getCanUseMultiAccountMobile', () => true),
    );
  });

  getStore('MultiAccountStore', store => {
    multiAccountStore = store;
    Object.defineProperty(store, 'canUseMultiAccountNotifications', {
      get: () => true,
      configurable: true,
    });
  });
};

export function unpatchAccounts() {
  for (const unpatch of patches) unpatch();
  if (multiAccountStore) {
    (multiAccountStore as Record<string, unknown>).canUseMultiAccountNotifications = undefined;
  };
};
