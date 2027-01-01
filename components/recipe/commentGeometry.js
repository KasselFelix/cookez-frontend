// Sizes shared by a comment (CommentCard), the line that links it to its
// replies (CommentThread) and the one that links a recipe to my reviews
// (CommentPost): the line starts under the photo of the main comment
// and curves towards the middle of each reply's photo.
export const MAIN = { photo: 40, gap: 12, top: 16 };
export const REPLY = { photo: 28, gap: 10, top: 8 };
/** The line is as wide as this, under the middle of a main photo. */
export const LINE = 2;
export const LINE_LEFT = MAIN.photo / 2 - LINE / 2;
/** What it leaves free next to a photo. */
export const LINE_GAP = 4;
