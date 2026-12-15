/* @refresh reload */
import "@fontsource-variable/google-sans-flex";
import "@fontsource/roboto-mono/400.css";
import "./styles.css";

import { render } from "solid-js/web";

import App from "./App.tsx";
import { startAuth } from "./lib/auth.ts";

void startAuth();
render(() => <App />, document.getElementById("root")!);
