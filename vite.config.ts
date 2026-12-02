import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import vinext from "vinext";
import { defineConfig, type Plugin } from "vite";

const WORKERD_REACT_DEV_EVAL_MSG =
  "eval() is not supported in this environment. React requires eval() in development mode";

function patchReactServerDomEvalProbe(code: string, id: string): string | null {
  if (!id.includes("react-server-dom") || !code.includes(WORKERD_REACT_DEV_EVAL_MSG)) {
    return null;
  }
  const patched = code.replace('(0, eval)("null")', "void 0");
  return patched === code ? null : patched;
}

/**
 * Silences React's one-time `checkEvalAvailabilityOnceDev()` probe inside
 * `react-server-dom-webpack` edge dev bundles when running `ssr` inside local
 * Cloudflare `workerd` isolates (which intentionally disallow `eval()`).
 * React's stack-reconstruction helpers already wrap `(0, eval)` in `try/catch`
 * and gracefully fall back when `eval` throws.
 */
function silenceWorkerdReactDevEvalWarning(): Plugin {
  return {
    name: "workerd-react-dev-eval-probe",
    apply: "serve",
    enforce: "pre",
    transform(code, id) {
      const next = patchReactServerDomEvalProbe(code, id);
      return next ? { code: next, map: null } : null;
    },
  };
}

const rolldownEvalProbePlugin = {
  name: "workerd-react-dev-eval-probe-rolldown",
  transform(code: string, id: string) {
    const next = patchReactServerDomEvalProbe(code, id);
    return next ? { code: next, map: null } : null;
  },
};

export default defineConfig({
  plugins: [
    silenceWorkerdReactDevEvalWarning(),
    tailwindcss(),
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
  optimizeDeps: {
    rolldownOptions: {
      plugins: [rolldownEvalProbePlugin],
    },
  },
  environments: {
    ssr: {
      optimizeDeps: {
        rolldownOptions: {
          plugins: [rolldownEvalProbePlugin],
        },
      },
    },
    rsc: {
      optimizeDeps: {
        rolldownOptions: {
          plugins: [rolldownEvalProbePlugin],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
    },
  },
});
