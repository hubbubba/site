import nextVitals from "eslint-config-next/core-web-vitals";

const config = [
  {
    ignores: [".next/**", ".next_backup_*/**", "node_modules/**", ".venv/**"],
  },
  ...nextVitals,
];

export default config;
