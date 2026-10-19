# AnorDesk

Google kirishi va telefon–kompyuter sinxronlash sozlamalari: [yo‘riqnoma](docs/google-setup.md).

MVP modellar, Marketplace/Workspace ajratilishi va keyingi API/React chegaralari: [arxitektura](docs/mvp-architecture.md).

Bepul beta kurs yaratish → yozilish → dars/progress → savol-javob: [yo‘riqnoma](docs/free-beta-learning.md).

UI sinovi uchun 2 ta demo ustoz va 3 ta namunaviy kurs: [seed buyrug‘i](docs/demo-data.md).

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

Messenger (Django Channels/WebSocket) uchun lokal va production sozlash: [docs/messenger.md](docs/messenger.md).
