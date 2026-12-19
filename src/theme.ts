import {
  Button,
  createTheme,
  Modal,
  Paper,
  type CSSVariablesResolver,
} from "@mantine/core";

const font = '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif';

export const theme = createTheme({
  primaryColor: "orange",
  primaryShade: { light: 8, dark: 5 },
  fontFamily: font,
  headings: { fontFamily: font, fontWeight: "720" },
  defaultRadius: "md",
  components: {
    Paper: Paper.extend({ defaultProps: { withBorder: true } }),
    Button: Button.extend({ defaultProps: { autoContrast: true } }),
    Modal: Modal.extend({ styles: { title: { fontWeight: 700 } } }),
  },
});

export const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  dark: {
    "--mantine-color-body": "#101113",
    "--mantine-color-default": "#1b1c1e",
    "--mantine-color-default-hover": "#27282c",
    "--mantine-color-default-border": "#393a3f",
    "--mantine-color-text": "#eeeef0",
  },
  light: {},
});
