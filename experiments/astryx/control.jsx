export { Fragment as Frame } from "react";
export function Action({ label, onClick }) {
  return (
    <button type="button" onClick={onClick}>
      {label}
    </button>
  );
}
