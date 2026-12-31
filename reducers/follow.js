import { createSlice } from '@reduxjs/toolkit';

// Which accounts the user follows. A dedicated slice, so that every screen
// says the same (hooks/useIsFollowing.js reads it). A press shows at once: it
// waits in `pendingByUsername` until the API answers, and a refusal leaves
// what was known before it, even if the list came meanwhile.
const initialState = {
  value: {
    // { [username]: boolean }, as the server confirmed it.
    followingByUsername: {},
    // { [username]: boolean }, asked for and not answered yet.
    pendingByUsername: {},
    // Whether the accounts followed were read from the server, in this session.
    isKnown: false,
  },
};

const followSlice = createSlice({
  name: 'follow',
  initialState,
  reducers: {
    // The usernames followed, as the server had them when it was asked. What it
    // confirmed since is more recent: it wins.
    setFollowing: (state, action) => {
      const followed = Object.fromEntries(action.payload.map((username) => [username, true]));
      state.value.followingByUsername = { ...followed, ...state.value.followingByUsername };
      state.value.isKnown = true;
    },

    // Call this *before* the API request.
    setFollowOptimistic: (state, action) => {
      const { username, value } = action.payload;
      state.value.pendingByUsername[username] = value;
    },

    // Once the API answered: `ok` when it did what was asked.
    commitFollow: (state, action) => {
      const { username, ok, value } = action.payload;
      if (ok) state.value.followingByUsername[username] = value;
      // Pressed again meanwhile: that other request has its own answer.
      if (state.value.pendingByUsername[username] === value) {
        delete state.value.pendingByUsername[username];
      }
    },

    clearFollow: () => initialState,
  },
});

export const { setFollowing, setFollowOptimistic, commitFollow, clearFollow } = followSlice.actions;

export default followSlice.reducer;
