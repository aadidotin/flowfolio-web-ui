/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend API, without the version, e.g. http://localhost:8000/api (paths add /v1) */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
