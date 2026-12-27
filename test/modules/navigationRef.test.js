// navigationRef: a navigation from outside any screen waits for the container
// to be ready, since an action before that only logs an error.
import { navigationRef, onNavigationReady, whenNavigationReady } from '../../modules/navigationRef';
import { expectPending } from '../helpers/pending';

describe('whenNavigationReady', () => {
  it('waits for onReady while no container is ready', async () => {
    expect(navigationRef.isReady()).toBe(false);
    const first = whenNavigationReady();
    const second = whenNavigationReady();
    await expectPending(first);

    onNavigationReady();

    await expect(first).resolves.toBeUndefined();
    await expect(second).resolves.toBeUndefined();
  });
});
