import { useEffect } from 'react'
import { useThemeStore } from '@/store/themeStore'
import presetThemeSchemaConfig from '@/configs/preset-theme-schema.config'

export type ThemeVariables = Record<
    'primary' | 'primaryDeep' | 'primaryMild' | 'primarySubtle' | 'muted',
    string
>

export interface MappedTheme {
    [key: string]: string
}

export const mapTheme = (variables: ThemeVariables): MappedTheme => {
    return {
        '--primary': variables.primary || '',
        '--primary-deep': variables.primaryDeep || '',
        '--primary-mild': variables.primaryMild || '',
        '--primary-subtle': variables.primarySubtle || '',
        '--muted': variables.muted || '',
    }
}

const prefersDarkMode = () =>
    window.matchMedia('(prefers-color-scheme: dark)').matches

function useThemeSchema() {
    const themeSchema = useThemeStore((state) => state.themeSchema)
    const mode = useThemeStore((state) => state.mode)

    const applyTheme = (theme: string): void => {
        // `mode` can be "system"; resolve it the same way the rest of the UI
        // does, otherwise selecting a colour scheme while on System mode
        // silently applies nothing.
        const resolvedMode =
            mode === 'system' ? (prefersDarkMode() ? 'dark' : 'light') : mode

        const variables = presetThemeSchemaConfig[theme]?.[resolvedMode]

        if (variables) {
            const themeObject = mapTheme(variables)
            if (!themeObject) return

            const root = document.documentElement

            Object.keys(themeObject).forEach((property) => {
                if (property === 'name') {
                    return
                }

                root.style.setProperty(property, themeObject[property])
            })
        }
    }

    useEffect(() => {
        if (themeSchema) {
            applyTheme(themeSchema)
        }

        if (mode !== 'system') {
            return
        }

        // Keep the selected colour scheme in sync with the OS preference while
        // the user is on System mode.
        const query = window.matchMedia('(prefers-color-scheme: dark)')
        const handleChange = () => {
            if (themeSchema) {
                applyTheme(themeSchema)
            }
        }

        query.addEventListener('change', handleChange)

        return () => query.removeEventListener('change', handleChange)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [themeSchema, mode])
}

export default useThemeSchema
