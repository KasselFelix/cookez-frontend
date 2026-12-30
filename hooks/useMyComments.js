import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector, useStore } from 'react-redux';

import { useToast } from '../contexts/ToastProvider';
import useT from '../i18n/useT';
import { fetchCommentsBy } from '../modules/commentsApi';
import { setMyComments } from '../reducers/comment';

// A guest wrote none.
const NONE = [];

/**
 * What the user wrote, for the comments tab: loaded each time the tab is
 * opened or come back to, without a sign while there is a list to show. A list
 * on screen stays there when a load fails, and a toast says so.
 *
 * @returns {{
 *   comments: object[] | null,
 *   hasFailed: boolean,
 *   isRefreshing: boolean,
 *   refresh: () => Promise<void>,
 *   retry: () => Promise<void>,
 *   reload: () => Promise<boolean | null>,
 * }} `comments`: null until they are loaded; `hasFailed`: there is nothing to
 *   show, and `retry` asks again; `refresh`: by pulling the list down;
 *   `reload`: without a sign
 */
export default function useMyComments() {
  const store = useStore();
  const username = useSelector((state) => state.user.value?.username ?? null);
  const loaded = useSelector((state) => state.comment.value);
  const mine = loaded?.username === username ? loaded.comments : null;
  const comments = username ? mine : NONE;
  const { show: showToast } = useToast();
  const t = useT();

  // The account whose first load failed.
  const [failedFor, setFailedFor] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const lastRequest = useRef(0);
  const isHere = useRef(false);

  // null: out of date, another load was asked for since or the account left.
  const reload = useCallback(async () => {
    if (!username) return null;
    lastRequest.current += 1;
    const request = lastRequest.current;
    const data = await fetchCommentsBy(username).catch((error) => {
      console.error('fetchCommentsBy failed:', error?.message);
      return null;
    });
    if (request !== lastRequest.current) return null;
    if (store.getState().user.value?.username !== username) return null;
    if (data?.result !== true) return false;
    store.dispatch(setMyComments({ username, comments: data.commentsByAuthor }));
    setFailedFor(null);
    return true;
  }, [store, username]);

  const tellFailure = useCallback(() => {
    // Come back to, the tab loads again.
    if (!isHere.current) return;
    if (store.getState().comment.value?.username !== username) setFailedFor(username);
    else showToast({ type: 'error', message: t('commentHub.reloadFailed') });
  }, [store, username, showToast, t]);

  useFocusEffect(
    useCallback(() => {
      isHere.current = true;
      reload().then((isLoaded) => {
        if (isLoaded === false) tellFailure();
      });
      return () => {
        isHere.current = false;
      };
    }, [reload, tellFailure]),
  );

  const refresh = async () => {
    setIsRefreshing(true);
    const isLoaded = await reload();
    setIsRefreshing(false);
    if (isLoaded === false) tellFailure();
  };

  const retry = async () => {
    setFailedFor(null);
    if ((await reload()) === false) tellFailure();
  };

  const hasFailed = comments === null && failedFor === username;
  return { comments, hasFailed, isRefreshing, refresh, retry, reload };
}
