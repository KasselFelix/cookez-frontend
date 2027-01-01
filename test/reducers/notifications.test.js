import reducer, { markRead } from '../../reducers/notifications';

describe('notifications slice', () => {
  // The list holds the pages loaded, the count comes from the server for all.
  it('takes off the count only those just read', () => {
    const items = [
      { _id: 'n1', read: false },
      { _id: 'n2', read: true },
    ];
    const state = { value: { items, unread: 30, hasMore: true } };
    const next = reducer(state, markRead(['n1', 'n2', 'gone']));
    expect(next.value.unread).toBe(29);
    expect(next.value.items.every(({ read }) => read)).toBe(true);
  });
});
