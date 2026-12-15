import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
export default defineConfig([
  ...nextVitals,
  {
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "import/no-anonymous-default-export": "off",
      "react/forbid-elements": [
        "error",
        {
          forbid: ["select", "option", "optgroup", "datalist"].map((element) => ({
            element,
            message:
              "Usa SelectField de @/components/ui/SelectField para todas las listas desplegables.",
          })),
        },
      ],
    },
  },
  {
    files: ["src/**/*.{js,jsx,ts,tsx}"],
    ignores: ["src/components/ui/SelectField.js"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "react-select", message: "Usa el componente compartido SelectField." }],
          patterns: ["react-select/*"],
        },
      ],
    },
  },
  globalIgnores([".next/**", "coverage/**", "reports/**", "node_modules/**", "public/**"]),
]);
