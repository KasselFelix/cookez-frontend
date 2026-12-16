import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import SettingsScreen from '../../screens/SettingsScreen';
import { makeUserState } from '../factories/user';
import { renderWithProviders } from '../helpers/renderWithProviders';

// The Reanimated test mock has no LinearTransition, and these rows are unrelated.
jest.mock('../../components/profile/ExpandableSettingsRow', () => () => null);

const profileCalls = () =>
  global.fetch.mock.calls.filter(([url]) => String(url).includes('/users/profile'));

async function openModal() {
  await renderWithProviders(
    <SettingsScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />,
    {
      preloadedState: {
        user: makeUserState({ settings: { allergy: ['soy', 'kiwi'] } }),
      },
    },
  );
  await act(async () => {
    await fireEvent.press(screen.getByText('Allergies'));
  });
}

describe('SettingsScreen, allergies modal', () => {
  const realFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn(async () => ({
      json: async () => ({ result: true, updated: {} }),
    }));
  });

  afterEach(() => {
    global.fetch = realFetch;
  });

  it('shows stored keys as chips and the rest as free text', async () => {
    await openModal();
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(1);
    expect(screen.getByLabelText(/Other allergies|Autres allergies/).props.value).toBe('kiwi');
  });

  it('saves the chips and the free text in one list', async () => {
    await openModal();
    await fireEvent.press(screen.getAllByRole('checkbox', { checked: false })[0]);
    await fireEvent.changeText(
      screen.getByLabelText(/Other allergies|Autres allergies/),
      'kiwi, ananas',
    );
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /^(Save|Enregistrer)$/ }));
    });

    await waitFor(() => expect(profileCalls()).toHaveLength(1));
    const body = JSON.parse(profileCalls()[0][1].body);
    expect(body.settings.allergy).toEqual(['soy', 'gluten', 'kiwi', 'ananas']);
  });

  async function saveWith(answer) {
    global.fetch = jest.fn(async () => ({
      json: async () => ({ result: true, updated: {}, ...answer }),
    }));
    await openModal();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /^(Save|Enregistrer)$/ }));
    });
    return screen.findByTestId('settings-modal-message');
  }

  it('says which terms hide recipes, without calling them unknown', async () => {
    const notice = await saveWith({ matchedAllergies: ['kiwi'], unrecognizedAllergies: [] });
    expect(notice).toHaveTextContent(/Allergies saved/);
    expect(notice).toHaveTextContent(/Recipes that contain kiwi will be hidden/);
    expect(notice).not.toHaveTextContent(/Unrecognized|No ingredient/);
    // Saved: only Close is left, until the user has read it.
    expect(screen.queryByRole('button', { name: /^(Save|Enregistrer)$/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^(Close|Fermer)$/ }));
    expect(screen.queryByTestId('settings-modal-message')).toBeNull();
  });

  it('warns about the terms no ingredient carries, beside the ones that hide recipes', async () => {
    const warning = await saveWith({
      matchedAllergies: ['kiwi', 'ananas'],
      unrecognizedAllergies: ['fraise'],
    });
    expect(warning).toHaveTextContent(/Unrecognized terms/);
    expect(warning).toHaveTextContent(/No ingredient has this name: fraise\./);
    expect(warning).toHaveTextContent(/Recipes that contain kiwi, ananas will be hidden/);
  });

  it('warns about unknown terms inside the modal, which stays open until Close', async () => {
    // An API that predates matchedAllergies sends the unknown terms alone.
    const warning = await saveWith({ unrecognizedAllergies: ['kiwi'] });
    expect(warning).toHaveTextContent(/kiwi/);
    // Saved: only Close is left, and the modal is still there.
    expect(screen.queryByRole('button', { name: /^(Save|Enregistrer)$/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^(Close|Fermer)$/ }));
    expect(screen.queryByTestId('settings-modal-message')).toBeNull();
    expect(screen.queryByLabelText(/Other allergies|Autres allergies/)).toBeNull();
  });

  it('closes the modal when every term is known', async () => {
    await openModal();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /^(Save|Enregistrer)$/ }));
    });

    await waitFor(() => expect(profileCalls()).toHaveLength(1));
    expect(screen.queryByTestId('settings-modal-message')).toBeNull();
    expect(screen.queryByLabelText(/Other allergies|Autres allergies/)).toBeNull();
  });

  describe('suggestions for the term being typed', () => {
    const catalog = { ana: ['pineapple', 'pineapple juice'], kiwi: ['kiwi', 'frozen kiwi'] };

    beforeEach(() => {
      global.fetch = jest.fn(async (url) => {
        const match = String(url).match(/\/ingredients\/search\?q=([^&]*)/);
        const names = match ? (catalog[decodeURIComponent(match[1])] ?? []) : [];
        return {
          ok: true,
          status: 200,
          json: async () =>
            match
              ? { result: true, ingredients: names.map((name, i) => ({ _id: `id${i}`, name })) }
              : { result: true, updated: {} },
        };
      });
    });

    const field = () => screen.getByLabelText(/Other allergies|Autres allergies/);

    it('suggests the catalog names an alias stands for, and picks one', async () => {
      await openModal();
      await fireEvent.changeText(field(), 'kiwi, ana');

      expect(await screen.findByTestId('allergy-suggestions')).toBeTruthy();
      const searches = global.fetch.mock.calls.filter(([url]) => String(url).includes('search'));
      expect(searches.map(([url]) => url)).toEqual([expect.stringContaining('q=ana&')]);

      await fireEvent.press(screen.getByRole('button', { name: 'Choose pineapple' }));
      expect(field().props.value).toBe('kiwi, pineapple, ');
      expect(screen.queryByTestId('allergy-suggestions')).toBeNull();
    });

    it('scrolls the suggestions into view as they appear', async () => {
      const { ScrollView } = require('react-native');
      const scrollToEnd = jest.spyOn(ScrollView.prototype, 'scrollToEnd');
      await openModal();
      await fireEvent.changeText(field(), 'kiwi, ana');
      const suggestions = await screen.findByTestId('allergy-suggestions');
      expect(scrollToEnd).not.toHaveBeenCalled();

      await fireEvent(suggestions, 'layout', { nativeEvent: { layout: { height: 120 } } });
      expect(scrollToEnd).toHaveBeenCalledWith({ animated: true });
      scrollToEnd.mockRestore();
    });

    it('says when no ingredient carries the term', async () => {
      await openModal();
      await fireEvent.changeText(field(), 'fraise');
      expect(await screen.findByTestId('allergy-suggestions-none')).toHaveTextContent(/fraise/);
    });

    it('never calls a term unknown when the search fails', async () => {
      global.fetch.mockImplementation(async (url) =>
        String(url).includes('/ingredients/search')
          ? { ok: false, status: 502, json: async () => ({ result: false }) }
          : { ok: true, status: 200, json: async () => ({ result: true, updated: {} }) },
      );
      await openModal();
      await fireEvent.changeText(field(), 'peanut');
      await waitFor(() =>
        expect(global.fetch.mock.calls.some(([url]) => String(url).includes('q=peanut'))).toBe(
          true,
        ),
      );
      await act(async () => {});
      expect(screen.queryByTestId('allergy-suggestions-none')).toBeNull();
      expect(screen.queryByTestId('allergy-suggestions')).toBeNull();
    });

    it('suggests nothing for a term that already is an ingredient name', async () => {
      await openModal();
      await fireEvent.changeText(field(), 'kiwi');
      await waitFor(() =>
        expect(global.fetch.mock.calls.some(([url]) => String(url).includes('q=kiwi'))).toBe(true),
      );
      expect(screen.queryByTestId('allergy-suggestions')).toBeNull();
      expect(screen.queryByTestId('allergy-suggestions-none')).toBeNull();
    });
  });

  it('lets no ScrollView above the modal take the first tap to dismiss the keyboard', async () => {
    // A <Modal> stays a child of its parent in the React tree: a ScrollView
    // above it with the default keyboardShouldPersistTaps ate the tap on
    // "Save" or on a suggestion while the keyboard was open.
    await openModal();
    const blocking = [];
    for (let node = screen.getByTestId('settings-modal-save'); node; node = node.parent) {
      const persist = node.props?.keyboardShouldPersistTaps;
      if (node.type === 'RCTScrollView' && persist !== 'handled' && persist !== 'always') {
        blocking.push(persist ?? 'never');
      }
    }
    expect(blocking).toEqual([]);
  });

  it('shows a failed save inside the modal, cleared by the next edit', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('Network request failed');
    });
    await openModal();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /^(Save|Enregistrer)$/ }));
    });

    expect(await screen.findByText('Network error. Please try again.')).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText(/Other allergies|Autres allergies/),
      'kiwi, mango',
    );
    expect(screen.queryByTestId('settings-modal-message')).toBeNull();
  });
});

describe('SettingsScreen, rows not built yet', () => {
  it('shows "Coming soon" in a toast, closed by touch', async () => {
    await renderWithProviders(
      <SettingsScreen navigation={{ navigate: jest.fn(), goBack: jest.fn() }} />,
      {
        preloadedState: { user: makeUserState() },
      },
    );
    await act(async () => {
      await fireEvent.press(screen.getByText('Security & password'));
    });

    expect(screen.getByTestId('toast')).toHaveTextContent('Coming soon');
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});
