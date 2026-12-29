import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
export { Button as Action } from "@astryxdesign/core/Button";
export function Frame({ children }) {
  return <Theme theme={neutralTheme}>{children}</Theme>;
}
