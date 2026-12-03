let audioContext: AudioContext | null = null

const getAudioContext = () => {
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') {
        return null
    }

    if (!audioContext || audioContext.state === 'closed') {
        try {
            audioContext = new AudioContext()
        } catch {
            audioContext = null
        }
    }

    return audioContext
}

const resumeAudioContext = (context: AudioContext) => {
    if (context.state !== 'suspended') {
        return
    }

    void context.resume().catch(() => undefined)
}

/**
 * Browsers only let audio start after a user gesture. Create and resume the
 * context on the first interaction so the chime is ready when it is needed.
 */
export const primeNotificationSound = () => {
    if (typeof document === 'undefined') {
        return
    }

    const unlock = () => {
        const context = getAudioContext()
        if (context) {
            resumeAudioContext(context)
        }
        document.removeEventListener('pointerdown', unlock)
        document.removeEventListener('keydown', unlock)
    }

    document.addEventListener('pointerdown', unlock)
    document.addEventListener('keydown', unlock)

    return () => {
        document.removeEventListener('pointerdown', unlock)
        document.removeEventListener('keydown', unlock)
    }
}

const playTone = (
    context: AudioContext,
    frequency: number,
    delay: number,
) => {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const startAt = context.currentTime + delay

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, startAt)

    gain.gain.setValueAtTime(0.0001, startAt)
    gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.18)

    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(startAt)
    oscillator.stop(startAt + 0.2)
}

/** A short, two-note chime for a newly arrived in-app notification. */
export const playNotificationSound = async () => {
    const context = getAudioContext()

    if (!context) {
        return
    }

    if (context.state === 'suspended') {
        try {
            await context.resume()
        } catch {
            return
        }
    }

    if (context.state !== 'running') {
        return
    }

    playTone(context, 880, 0)
    playTone(context, 1174.66, 0.12)
}
