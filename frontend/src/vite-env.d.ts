/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** Backend API root used by Axios; defaults to /api. */
    readonly VITE_API_ROOT?: string
    /** Set to false to disable the template's fake API in production. */
    readonly VITE_ENABLE_MOCK?: string
    /** Public landing origin used for printed QR codes. */
    readonly VITE_LANDING_URL?: string
}
