export default `
.page { display: flex; flex-direction: column; gap: calc(10 * var(--px)); height: 100%; padding: calc(10 * var(--px)); }
.board {
  --square: calc(40 * var(--px));
  flex: 1;
  min-height: 0;
  border: 1px solid var(--line);
  border-radius: calc(6 * var(--px));
  background:
    linear-gradient(var(--line) 1px, transparent 1px) 0 0 / var(--square) var(--square),
    linear-gradient(90deg, var(--line) 1px, transparent 1px) 0 0 / var(--square) var(--square);
}
`;
