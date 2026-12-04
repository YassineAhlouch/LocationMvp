const apiRoot = (import.meta.env.VITE_API_ROOT ?? '/api').replace(/\/+$/, '')

export type AppConfig = {
    apiPrefix: string
    authenticatedEntryPath: string
    unAuthenticatedEntryPath: string
    locale: string
    accessTokenPersistStrategy: 'localStorage' | 'sessionStorage' | 'cookies'
    enableMock: boolean
    activeNavTranslation: boolean
}

const appConfig: AppConfig = {
    apiPrefix: apiRoot,
    authenticatedEntryPath: '/apps/dashboard',
    unAuthenticatedEntryPath: '/sign-in',
    // French is the agency's working language; English and Arabic remain
    // selectable from the header switcher.
    locale: 'fr',
    accessTokenPersistStrategy: 'localStorage',
    enableMock: import.meta.env.VITE_ENABLE_MOCK !== 'false',
    activeNavTranslation: true,
}

export default appConfig
