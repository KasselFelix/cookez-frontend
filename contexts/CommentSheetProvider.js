// CommentSheetProvider — draws the sheet of the comments once, over every
// screen (components/recipe/CommentSheet.js).
//
//   const commentSheet = useCommentSheet();
//   commentSheet.current?.write({ recipeId, onPublished });
//
// Drawn by a screen, it would go away with it, along with the text being
// written and the answer to the one just sent.

import React, { createContext, useContext, useRef } from 'react';
import { useSelector } from 'react-redux';

import CommentSheet from '../components/recipe/CommentSheet';

const CommentSheetContext = createContext({ current: null });

/** @returns {{ current: object | null }} the ref of CommentSheet */
export function useCommentSheet() {
  return useContext(CommentSheetContext);
}

export default function CommentSheetProvider({ children }) {
  const sheet = useRef(null);
  const token = useSelector((state) => state.user.value?.token ?? null);

  return (
    <CommentSheetContext.Provider value={sheet}>
      {children}
      {/* A new sheet for each session: the texts of an account are not for the
          next one, and a call that a refused session abandons never answers. */}
      <CommentSheet key={token} ref={sheet} />
    </CommentSheetContext.Provider>
  );
}
